import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { IEmbeddingChunk } from "../types/model.types";
import { EmbeddingChunkModel } from "../models/embeddingChunk.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findEmbeddingChunk = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IEmbeddingChunk>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  session?: ClientSession;
}) => {
  try {
    const chunk = await EmbeddingChunkModel.findOne(query)
      .populate(populate)
      .lean();
    return chunk;
  } catch (error: any) {
    console.log("Error while finding embedding chunk", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllEmbeddingChunks = async ({
  query,
  populate = [],
  select = "",
  sort = { order: 1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IEmbeddingChunk>;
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
    const chunks = await EmbeddingChunkModel.find(query)
      .populate(populate)
      .sort(sort)
      .select(select)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return chunks;
  } catch (error: any) {
    console.log("Error while finding all embedding chunks", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countEmbeddingChunks = async ({
  query,
}: {
  query: FilterQuery<IEmbeddingChunk>;
}) => {
  try {
    const count = await EmbeddingChunkModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting embedding chunks", error);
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

export const updateEmbeddingChunk = async ({
  query,
  update,
}: {
  query: FilterQuery<IEmbeddingChunk>;
  update: Partial<IEmbeddingChunk> & UpdateOperators<IEmbeddingChunk>;
}) => {
  try {
    const updated = await EmbeddingChunkModel.findOneAndUpdate(query, update, {
      returnDocument: "after",
    });
    return updated;
  } catch (error: any) {
    console.log("Error while updating embedding chunk", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createEmbeddingChunk = async (chunk: IEmbeddingChunk) => {
  try {
    const newChunk = await EmbeddingChunkModel.create(chunk);
    return newChunk;
  } catch (error: any) {
    console.log("Error while creating embedding chunk", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteEmbeddingChunk = async ({
  query,
}: {
  query: FilterQuery<IEmbeddingChunk>;
}) => {
  try {
    const result = await EmbeddingChunkModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting embedding chunk", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllEmbeddingChunks = async ({
  query,
}: {
  query: FilterQuery<IEmbeddingChunk>;
}) => {
  try {
    const result = await EmbeddingChunkModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all embedding chunks", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
