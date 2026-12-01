import { Types } from "mongoose";
import { SessionModel } from "../models/session.model";
import { ProjectModel } from "../models/project.model";
import { ArchiveModel } from "../models/archive.model";
import { deleteAllMessages } from "../services/message.service";
import { deleteChunksBySessionIds } from "../services/PG.service";
import { redisClient } from "./startServer";

// Deletes sessions owned by userId together with everything attached to them: messages, the Redis chat
// cache (so an expiring cache can't write them back), project links, archive entries and project chunks.
export const deleteSessionsCompletely = async (userId: any, sessionIds: any[]) => {
  const ids = (sessionIds || []).map(String).filter((id) => Types.ObjectId.isValid(id));
  if (ids.length === 0) return 0;

  const owned = (await SessionModel.find({ _id: { $in: ids }, userId }).select("_id").lean()).map((s) => s._id);
  if (owned.length === 0) return 0;

  for (const id of owned) {
    for (const prefix of ["chat", "tempchat"]) {
      const key = `${prefix}:${id}:${userId}`;
      await redisClient.del([key, `shadow_${key}`]);
    }
  }
  await deleteAllMessages({ query: { sessionId: { $in: owned } } });
  await SessionModel.deleteMany({ _id: { $in: owned }, userId });

  const projects = await ProjectModel.find({ userId, sessionIds: { $in: owned } }).select("_id").lean();
  await ProjectModel.updateMany({ userId }, { $pull: { sessionIds: { $in: owned } } });
  await ArchiveModel.updateMany({ userId }, { $pull: { sessionId: { $in: owned } } });
  try {
    await deleteChunksBySessionIds({
      sessionIds: owned.map(String),
      projectIds: projects.map((p) => String(p._id)),
    });
  } catch (error) {
    console.log("Could not delete project chunks of deleted sessions:", error?.message);
  }
  return owned.length;
};

// Session ids from a request body (single id or array) that really belong to the user.
export const ownedSessionIds = async (userId: any, value: any): Promise<string[]> => {
  const ids = (Array.isArray(value) ? value : [value])
    .map((v) => String(v ?? ""))
    .filter((id) => /^[a-f0-9]{24}$/i.test(id));
  if (ids.length === 0) return [];
  const found = await SessionModel.find({ _id: { $in: ids }, userId }).select("_id").lean();
  return found.map((s) => String(s._id));
};
