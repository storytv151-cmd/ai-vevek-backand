import mongoose, { Types } from "mongoose";
import { VIDEO_QUEUE_NAME, videoConfig } from "./config";

// The "video-generations" job queue. It is a MongoDB collection, not a Redis queue: the jobs then live in
// the same database as the generations, survive restarts, and need no extra package (BullMQ requires a
// newer Redis client than this project uses).
//
// One job per generation, and the job id IS the generation id, so adding the same generation twice is a
// no-op. A worker claims a job by taking a lock that it keeps renewing; if the worker dies, the lock
// runs out and the job is claimed again (a retry).

export type VideoJob = {
  _id: Types.ObjectId; // = generation id
  status: "waiting" | "active";
  attempts: number;
  maxAttempts: number;
  runAt: Date;
  lockedBy: string | null;
  lockedUntil: Date | null;
  lastError: string | null;
  createdAt: Date;
};

export const JOB_LOCK_MS = 60000;
const jobs = () => mongoose.connection.collection<VideoJob>(VIDEO_QUEUE_NAME);
const oid = (id: any) => new Types.ObjectId(String(id));

export const ensureQueueIndexes = () => jobs().createIndex({ status: 1, runAt: 1 });

export const enqueueVideoJob = async (generationId: any) => {
  const now = new Date();
  await jobs().updateOne(
    { _id: oid(generationId) },
    {
      $setOnInsert: {
        status: "waiting",
        attempts: 0,
        maxAttempts: videoConfig().maxAttempts,
        runAt: now,
        lockedBy: null,
        lockedUntil: null,
        lastError: null,
        createdAt: now,
      },
    },
    { upsert: true }
  );
};

// Takes the next job that is due, or one whose worker stopped renewing its lock. Counts as an attempt.
export const claimVideoJob = async (workerId: string, lockMs = JOB_LOCK_MS): Promise<VideoJob | null> => {
  const now = new Date();
  const job = await jobs().findOneAndUpdate(
    {
      $or: [
        { status: "waiting", runAt: { $lte: now } },
        { status: "active", lockedUntil: { $lt: now } },
      ],
    },
    {
      $set: { status: "active", lockedBy: workerId, lockedUntil: new Date(now.getTime() + lockMs) },
      $inc: { attempts: 1 },
    },
    { sort: { runAt: 1 }, returnDocument: "after" }
  );
  return (job as any) || null;
};

// False = the lock was lost (another worker has the job now).
export const renewVideoJobLock = async (generationId: any, workerId: string, lockMs = JOB_LOCK_MS) => {
  const r = await jobs().updateOne(
    { _id: oid(generationId), status: "active", lockedBy: workerId },
    { $set: { lockedUntil: new Date(Date.now() + lockMs) } }
  );
  return r.matchedCount === 1;
};

export const completeVideoJob = async (generationId: any, workerId: string) => {
  await jobs().deleteOne({ _id: oid(generationId), lockedBy: workerId });
};

// Back to waiting; tried again after 10 s, 20 s, 40 s, ... (at most 2 minutes).
export const retryVideoJobLater = async (job: VideoJob, workerId: string, error: string) => {
  const delayMs = Math.min(10000 * 2 ** Math.max(0, job.attempts - 1), 120000);
  await jobs().updateOne(
    { _id: job._id, lockedBy: workerId },
    {
      $set: {
        status: "waiting",
        runAt: new Date(Date.now() + delayMs),
        lockedBy: null,
        lockedUntil: null,
        lastError: String(error).slice(0, 1000),
      },
    }
  );
  return delayMs;
};

export const hasVideoJob = async (generationId: any) => (await jobs().countDocuments({ _id: oid(generationId) })) > 0;
