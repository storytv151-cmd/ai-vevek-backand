import { FilterQuery, SortOrder, ClientSession } from "mongoose";
import { ISavedNews } from "../types/model.types";
import { SavedNewsModel } from "../models/savedNews.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findSavedNews = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<ISavedNews>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const saved = await SavedNewsModel.findOne(query).populate(populate).lean();
    return saved;
  } catch (error: any) {
    console.log("Error while finding saved news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllSavedNews = async ({
  query,
  populate = [],
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<ISavedNews>;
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
    const list = await SavedNewsModel.find(query)
      .populate(populate)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return list;
  } catch (error: any) {
    console.log("Error while finding all saved news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countSavedNews = async ({
  query,
}: {
  query: FilterQuery<ISavedNews>;
}) => {
  try {
    const count = await SavedNewsModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting saved news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctSavedNewsData = async ({
  query,
  distinct,
}: {
  query: FilterQuery<ISavedNews>;
  distinct: string;
}) => {
  try {
    const data = await SavedNewsModel.find(query).distinct(distinct);
    return data;
  } catch (error: any) {
    console.log("Error while distincting saved news", error);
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

export const updateSavedNews = async ({
  query,
  update,
  session,
}: {
  query: FilterQuery<ISavedNews>;
  update: Partial<ISavedNews> & UpdateOperators<ISavedNews>;
  session?: ClientSession;
}) => {
  try {
    const updated = await SavedNewsModel.findOneAndUpdate(query, update, {
      returnDocument: "after",
      session,
    });
    return updated;
  } catch (error: any) {
    console.log("Error while updating saved news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const updateManySavedNews = async ({
  query,
  update,
  session,
}: {
  query: FilterQuery<ISavedNews>;
  update: Partial<ISavedNews> & UpdateOperators<ISavedNews>;
  session?: ClientSession;
}) => {
  try {
    const updated = await SavedNewsModel.updateMany(query, update, { session });
    return updated;
  } catch (error: any) {
    console.log("Error while updating many saved news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createSavedNews = async (
  payload: ISavedNews,
  session?: ClientSession
) => {
  try {
    const created = await SavedNewsModel.create([payload], { session });
    // create returns an array when using create with array, so pick first
    return Array.isArray(created) ? created[0] : created;
  } catch (error: any) {
    console.log("Error while creating saved news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteSavedNews = async ({
  query,
  session,
}: {
  query: FilterQuery<ISavedNews>;
  session?: ClientSession;
}) => {
  try {
    const result = await SavedNewsModel.deleteOne(query).session(
      session as any
    );
    return result;
  } catch (error: any) {
    console.log("Error while deleting saved news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllSavedNews = async ({
  query,
  session,
}: {
  query: FilterQuery<ISavedNews>;
  session?: ClientSession;
}) => {
  try {
    const result = await SavedNewsModel.deleteMany(query).session(
      session as any
    );
    return result;
  } catch (error: any) {
    console.log("Error while deleting all saved news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
