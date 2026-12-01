import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { IModelTracking } from "../types/model.types";
import { ModelTrackingModel } from "../models/modelTracking.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findModelTracking = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IModelTracking>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    return await ModelTrackingModel.findOne(query).populate(populate).lean();
  } catch (error: any) {
    console.log("Error finding model tracking", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllModelTracking = async ({
  query,
  populate = [],
  select = "",
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IModelTracking>;
  select?: string;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  sort?: { [key: string]: SortOrder };
  page?: number;
  limit?: number;
}) => {
  try {
    return await ModelTrackingModel.find(query)
      .populate(populate)
      .select(select)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
  } catch (error: any) {
    console.log("Error finding model trackings", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createModelTracking = async (payload: IModelTracking) => {
  try {
    return await ModelTrackingModel.create(payload);
  } catch (error: any) {
    console.log("Error creating model tracking", error);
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

export const updateModelTracking = async ({
  query,
  update,
}: {
  query: FilterQuery<IModelTracking>;
  update: Partial<IModelTracking> & UpdateOperators<IModelTracking>;
}) => {
  try {
    return await ModelTrackingModel.findOneAndUpdate(query, update, {
      returnDocument: "after",
    });
  } catch (error: any) {
    console.log("Error updating model tracking", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Daily reset: every user's counters, not just the first matching document.
export const resetAllModelTracking = async () => {
  try {
    return await ModelTrackingModel.updateMany({}, { $set: { count: 0 } });
  } catch (error: any) {
    console.log("Error resetting model tracking", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteModelTracking = async ({
  query,
}: {
  query: FilterQuery<IModelTracking>;
}) => {
  try {
    return await ModelTrackingModel.deleteOne(query);
  } catch (error: any) {
    console.log("Error deleting model tracking", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllModelTracking = async ({
  query,
}: {
  query: FilterQuery<IModelTracking>;
}) => {
  try {
    return await ModelTrackingModel.deleteMany(query);
  } catch (error: any) {
    console.log("Error deleting model tracking records", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
