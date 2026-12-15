import mongoose, { Types } from "mongoose";
import { GenerationModel } from "../../models/generation.model";
import { videoConfig } from "./config";

// Video credits are the `videoCredits` number on the user document (collection "users", owned by
// user_server; this service shares the database). Every change is a single atomic update.

const users = () => mongoose.connection.collection("users");
const oid = (id: any) => new Types.ObjectId(String(id));

// Hook for keeping the cached user (Redis "user:<id>") in step; set by the server at startup.
export const creditHooks: { onBalanceChanged: (userId: string) => Promise<void> | void } = {
  onBalanceChanged: () => undefined,
};

const changed = (userId: any) =>
  Promise.resolve(creditHooks.onBalanceChanged(String(userId))).catch((e) =>
    console.log("[video-gen] could not refresh the cached user:", e?.message)
  );

// First use: a user who never had a balance gets the starter credits, once. "Never had a balance" is part
// of the update filter, so repeated or simultaneous requests cannot grant them twice.
export const ensureStarterCredits = async (userId: any) => {
  const { starterCredits, starterCreditsForGuests } = videoConfig();
  if (starterCredits <= 0) return;
  const r = await users().updateOne(
    {
      _id: oid(userId),
      videoCredits: { $exists: false },
      ...(starterCreditsForGuests ? {} : { isGuestLogin: { $ne: true } }),
    },
    { $set: { videoCredits: starterCredits } }
  );
  if (r.modifiedCount === 1) await changed(userId);
};

// Takes `cost` credits only if the balance covers it. False = not enough credits (nothing changed).
export const deductCredits = async (userId: any, cost: number): Promise<boolean> => {
  if (cost <= 0) return true;
  const r = await users().updateOne(
    { _id: oid(userId), videoCredits: { $gte: cost } },
    { $inc: { videoCredits: -cost } }
  );
  if (r.modifiedCount === 1) await changed(userId);
  return r.modifiedCount === 1;
};

export const addCredits = async (userId: any, amount: number) => {
  if (amount <= 0) return;
  await users().updateOne({ _id: oid(userId) }, { $inc: { videoCredits: amount } });
  await changed(userId);
};

export const getCreditBalance = async (userId: any): Promise<number> => {
  const u = await users().findOne({ _id: oid(userId) }, { projection: { videoCredits: 1 } });
  return Number(u?.videoCredits) || 0;
};

// True for the accounts listed in VIDEO_UNLIMITED_EMAILS. The email is read from the user document
// itself (not from the token or a cache), and compared exactly, ignoring case.
export const isUnlimitedUser = async (userId: any): Promise<boolean> => {
  const { unlimitedEmails } = videoConfig();
  if (unlimitedEmails.length === 0) return false;
  const u = await users().findOne({ _id: oid(userId) }, { projection: { email: 1 } });
  const email = typeof u?.email === "string" ? u.email.trim().toLowerCase() : "";
  return email !== "" && unlimitedEmails.includes(email);
};

// The balance the user can spend on their next video: their balance, or, if they never had one, the
// starter credits they will get on first use.
export const getAvailableCredits = async (userId: any): Promise<number> => {
  const u = await users().findOne({ _id: oid(userId) }, { projection: { videoCredits: 1, isGuestLogin: 1 } });
  if (!u) return 0;
  if (typeof u.videoCredits === "number") return u.videoCredits;
  const { starterCredits, starterCreditsForGuests } = videoConfig();
  return u.isGuestLogin === true && !starterCreditsForGuests ? 0 : starterCredits;
};

// Gives a failed generation's credits back exactly once: the creditsRefunded flag is part of the update
// filter, so of any number of concurrent or repeated calls only one finds the document and refunds.
// A generation that is not failed (queued, processing, succeeded) is never refunded.
export const refundGenerationOnce = async (generationId: any): Promise<boolean> => {
  const g: any = await GenerationModel.findOneAndUpdate(
    { _id: oid(generationId), status: { $in: ["failed", "canceled"] }, creditsRefunded: false, creditCost: { $gt: 0 } },
    { $set: { creditsRefunded: true } },
    { new: false }
  ).lean();
  if (!g) return false;
  await addCredits(g.userId, g.creditCost);
  console.log(`[video-gen] refunded ${g.creditCost} credit(s) generation=${g._id} user=${g.userId}`);
  return true;
};
