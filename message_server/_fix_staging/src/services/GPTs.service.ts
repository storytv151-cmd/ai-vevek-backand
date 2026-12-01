import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { IGPTs } from "../types/model.types";
import { GPTsModel } from "../models/GPTs.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findGPTs = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IGPTs>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  session?: ClientSession;
}) => {
  try {
    const gpt = await GPTsModel.findOne(query).populate(populate).lean();
    return gpt;
  } catch (error: any) {
    console.log("Error while finding GPT", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllGPTs = async ({
  query,
  populate = [],
  select = "",
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IGPTs>;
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
    const gpts = await GPTsModel.find(query)
      .populate(populate)
      .sort(sort)
      .select(select)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return gpts;
  } catch (error: any) {
    console.log("Error while finding all GPTs", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctGPTs = async ({
  query,
  field,
}: {
  query: FilterQuery<IGPTs>;
  field: string;
}) => {
  try {
    const distinctValues = await GPTsModel.distinct(field, query);
    return distinctValues;
  } catch (error: any) {
    console.log("Error while getting distinct GPTs", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countGPTs = async ({ query }: { query: FilterQuery<IGPTs> }) => {
  try {
    const count = await GPTsModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting GPTs", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

type UpdateOperators<T> = {
  $set?: Partial<T>;
  $inc?: Partial<Record<keyof T, number>>;
  $push?: Partial<Record<keyof T, any>>;
  $pull?: Partial<Record<keyof T, any>>;
  $unset?: Partial<Record<keyof T, any>>;
  $addToSet?: Partial<Record<keyof T, any>>;
};

export const updateGPTs = async ({
  query,
  update,
}: {
  query: FilterQuery<IGPTs>;
  update: Partial<IGPTs> & UpdateOperators<IGPTs>;
}) => {
  try {
    const updatedGPT = await GPTsModel.findOneAndUpdate(query, update, {
      returnDocument: "after", // ✅ replaces { new: true }
    });
    return updatedGPT;
  } catch (error: any) {
    console.log("Error while updating GPT", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createGPTs = async (gpt: IGPTs) => {
  try {
    const newGPT = await GPTsModel.create(gpt);
    return newGPT;
  } catch (error: any) {
    console.log("Error while creating GPT", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteGPTs = async ({ query }: { query: FilterQuery<IGPTs> }) => {
  try {
    const result = await GPTsModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting GPT", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllGPTs = async ({
  query,
}: {
  query: FilterQuery<IGPTs>;
}) => {
  try {
    const result = await GPTsModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all GPTs", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
