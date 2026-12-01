import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { IMessage } from "../types/model.types";
import { MessageModel } from "../models/message.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findMessage = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IMessage>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  session?: ClientSession;
}) => {
  try {
    const message = await MessageModel.findOne(query).populate(populate).lean();
    return message;
  } catch (error: any) {
    console.log("Error while finding message", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllMessages = async ({
  query,
  populate = [],
  select = "",
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IMessage>;
  select?: string;
  populate?: {
    path: string;
    select?: string;
    populate?: {
      path: string;
      select?: string;
      populate?: { path: string; select?: string };
    };
  }[];
  sort?: { [key: string]: SortOrder };
  page?: number;
  limit?: number;
}) => {
  try {
    const messages = await MessageModel.find(query)
      .populate(populate)
      .sort(sort)
      .select(select)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return messages;
  } catch (error: any) {
    console.log("Error while finding all messages", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctMessageData = async ({
  query,
  distinct,
}: {
  query: FilterQuery<IMessage>;
  distinct: string;
}) => {
  try {
    const data = await MessageModel.find(query)
      // .sort({ createdAt: -1 })
      .distinct(distinct);
    return data;
  } catch (error: any) {
    console.log("Error while distincting message data", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countMessages = async ({
  query,
}: {
  query: FilterQuery<IMessage>;
}) => {
  try {
    const count = await MessageModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting messages", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

type UpdateOperators<T> = {
  $set?: Partial<T>;
  $inc?: Partial<Record<keyof T, number>>;
  $push?: Partial<Record<keyof T, any>>;
  $pull?: Partial<Record<keyof T, any>>;
  $unset?: Partial<Record<keyof T, any>>;
};

export const updateMessage = async ({
  query,
  update,
}: {
  query: FilterQuery<IMessage>;
  update: Partial<IMessage> & UpdateOperators<IMessage>;
}) => {
  try {
    const updatedMessage = await MessageModel.findOneAndUpdate(query, update, {
      returnDocument: "after", // ✅ replaces { new: true }
    });
    return updatedMessage;
  } catch (error: any) {
    console.log("Error while updating message", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createMessage = async (message: IMessage) => {
  try {
    const newMessage = await MessageModel.create(message);
    return newMessage;
  } catch (error: any) {
    console.log("Error while creating message", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Turns a Redis cache entry into a Message document.
const toMessageDoc = (m: any) => {
  const doc: any = { ...m };
  delete doc.isMessageStored;
  if (doc.thought && !doc.thoughts) doc.thoughts = doc.thought; // payload key is "thought", schema field is "thoughts"
  delete doc.thought;
  if (doc.webUrls != null && !Array.isArray(doc.webUrls)) doc.webUrls = doc.webUrls ? [doc.webUrls] : [];
  if (doc.imageUrl != null && !Array.isArray(doc.imageUrl)) doc.imageUrl = doc.imageUrl ? [doc.imageUrl] : [];
  return doc;
};

// Saves a batch from the Redis write-behind cache. Every doc must carry its _id, so a retry after a
// partial insert skips what is already saved (E11000) instead of inserting it again. A doc that fails
// validation is logged and skipped, so one bad message can't block the rest of the session forever.
export const saveMessagesIdempotent = async (messages: any[]) => {
  const valid: any[] = [];
  for (const m of messages) {
    const doc = new MessageModel(toMessageDoc(m));
    const invalid = doc.validateSync();
    if (invalid) {
      console.log(`Skipping invalid message ${m?._id} of session ${m?.sessionId}:`, invalid.message);
      continue;
    }
    valid.push(doc.toObject());
  }
  if (valid.length === 0) return 0;
  try {
    const result = await MessageModel.bulkWrite(
      // timestamps: false keeps the cached createdAt (message order) instead of stamping "now".
      valid.map((doc) => ({
        replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true, timestamps: false },
      })) as any,
      { ordered: false }
    );
    return (result.upsertedCount || 0) + (result.modifiedCount || 0);
  } catch (error: any) {
    const writeErrors = error?.writeErrors || error?.result?.result?.writeErrors || [];
    // With per-document errors decide on all of them (error.code is only the first one's code).
    const onlyDuplicates =
      writeErrors.length > 0
        ? writeErrors.every((e: any) => (e?.code ?? e?.err?.code) === 11000)
        : error?.code === 11000;
    if (onlyDuplicates) return valid.length - writeErrors.length;
    throw error;
  }
};

export const deleteMessage = async ({
  query,
}: {
  query: FilterQuery<IMessage>;
}) => {
  try {
    const result = await MessageModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting message", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllMessages = async ({
  query,
}: {
  query: FilterQuery<IMessage>;
}) => {
  try {
    const result = await MessageModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all messages", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
