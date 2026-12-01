import { Types } from "mongoose";
import { MessageModel } from "../models/message.model";
import { SessionModel } from "../models/session.model";
import { saveMessagesIdempotent } from "../services/message.service";
import {
  deleteChatKeyIfUnchanged,
  mutateChatMessages,
  shadowKeyWithExpireTime,
} from "../services/redis.service";
import { redisClient } from "./startServer";

const MAX_ATTEMPTS = 8;
const LOCK_SECONDS = 600;

// Releases the lock only if it is still ours (it may have expired and been taken by another flush).
const RELEASE_LOCK_SCRIPT = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

// Network/availability problems fix themselves: keep retrying those (at most hourly) instead of parking.
const isTransientError = (error: any) =>
  /Mongo(Network|ServerSelection|NotConnected|Pool)|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|timed out|topology|socket|not connected|connection/i.test(
    `${error?.name || ""} ${error?.message || ""}`
  );

// Called when shadow_chat:<session>:<user> expires (1 h after the last message): saves the unsaved
// messages cached in chat:<session>:<user> to Mongo, then drops the cache key.
export const subExpireChatKeyinRedis = async (key: string) => {
  const mainKey = key.replace("shadow_", "");
  const lockKey = `flushlock:${mainKey}`;
  const retryKey = `flushretry:${mainKey}`;

  // Only one process flushes a key at a time (every subscriber receives the same expiry event).
  const lockToken = new Types.ObjectId().toString();
  const locked = await redisClient.set(lockKey, lockToken, { NX: true, EX: LOCK_SECONDS });
  if (!locked) return;
  const [, sessionId] = mainKey.split(":");

  try {
    // Give every unsaved message a stable _id before saving, so a retry can't insert it twice.
    // Older cache entries were written without an _id; skip the ones an earlier attempt already saved.
    const legacy: any[] = [];
    let { messages, raw } = await mutateChatMessages(mainKey, (list) => {
      if (!list) return null;
      let changed = false;
      for (const m of list) {
        if (m && m.isMessageStored === false && !m._id) {
          m._id = new Types.ObjectId().toString();
          legacy.push(m);
          changed = true;
        }
      }
      return changed ? list : null;
    });
    if (!messages || raw == null) {
      await redisClient.del(retryKey);
      return;
    }

    // A chat deleted meanwhile (its reply was still streaming) must not come back as orphan messages.
    if (!(await SessionModel.exists({ _id: sessionId }))) {
      await deleteChatKeyIfUnchanged(mainKey, raw);
      await redisClient.del(retryKey);
      return;
    }

    const alreadySaved = new Set<string>();
    for (const m of legacy) {
      const exists = await MessageModel.exists({
        sessionId: m.sessionId,
        senderId: m.senderId,
        role: m.role,
        message: m.message ?? null,
        createdAt: new Date(m.createdAt),
      });
      if (exists) alreadySaved.add(m._id);
    }
    // Remember those in the cache, so a later flush doesn't insert them again under the new _id.
    if (alreadySaved.size > 0) {
      ({ messages, raw } = await mutateChatMessages(mainKey, (list) => {
        if (!list) return null;
        let changed = false;
        for (const m of list) {
          if (m && m.isMessageStored === false && alreadySaved.has(String(m._id))) {
            m.isMessageStored = true;
            changed = true;
          }
        }
        return changed ? list : null;
      }));
      if (!messages || raw == null) {
        await redisClient.del(retryKey);
        return;
      }
    }

    // Messages from before a "clear chat" are not saved (and are removed again if the clear happened
    // while they were being written).
    const clearedAt = async () => Number(await redisClient.get(`chatcleared:${sessionId}`)) || 0;
    const beforeClear = (m: any, at: number) => at > 0 && new Date(m.createdAt).getTime() <= at;
    const clearedBefore = await clearedAt();
    const unsaved = messages.filter(
      (m) =>
        m &&
        m.isMessageStored === false &&
        !alreadySaved.has(String(m._id)) &&
        !beforeClear(m, clearedBefore)
    );
    if (unsaved.length > 0) {
      await saveMessagesIdempotent(unsaved);
      const clearedAfter = await clearedAt();
      const cleared = unsaved.filter((m) => beforeClear(m, clearedAfter));
      if (cleared.length > 0) {
        await MessageModel.deleteMany({ _id: { $in: cleared.map((m) => m._id) } });
      }
    }

    // Drop the cache only if nobody appended meanwhile; otherwise the new message's own shadow key
    // flushes again later (docs saved now are skipped as duplicates then).
    await deleteChatKeyIfUnchanged(mainKey, raw);
    await redisClient.del(retryKey);
  } catch (error) {
    const attempts = await redisClient.incr(retryKey);
    await redisClient.expire(retryKey, 7 * 86400);
    if (attempts >= MAX_ATTEMPTS && !isTransientError(error)) {
      // A batch that keeps failing for a non-network reason is parked (not retried forever); it stays
      // in Redis under a unique key for manual recovery.
      await redisClient.rename(mainKey, `failedchat:${Date.now()}:${mainKey}`).catch(() => undefined);
      await redisClient.del(retryKey);
      console.log(`Giving up saving ${mainKey} after ${attempts} attempts:`, error?.message);
    } else {
      const delay = Math.min(30 * 2 ** (attempts - 1), 3600); // 30 s, 1 min, 2 min ... up to 1 h
      await shadowKeyWithExpireTime(key, delay);
      console.log(`Saving ${mainKey} failed (attempt ${attempts}), retrying in ${delay}s:`, error?.message);
    }
  } finally {
    await redisClient
      .eval(RELEASE_LOCK_SCRIPT, { keys: [lockKey], arguments: [lockToken] })
      .catch((error) => console.log("Could not release", lockKey, error?.message));
  }
};
