import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { IDislike } from "../types/model.types";
import { DislikeModel } from "../models/dislike.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findDislike = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IDislike>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const dislike = await DislikeModel.findOne(query).populate(populate).lean();
    return dislike;
  } catch (error: any) {
    console.log("Error while finding dislike", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllDislikes = async ({
  query,
  populate = [],
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IDislike>;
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
    const dislikes = await DislikeModel.find(query)
      .populate(populate)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return dislikes;
  } catch (error: any) {
    console.log("Error while finding all dislikes", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countDislikes = async ({
  query,
}: {
  query: FilterQuery<IDislike>;
}) => {
  try {
    const count = await DislikeModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting dislikes", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctDislikeData = async ({
  query,
  distinct,
}: {
  query: FilterQuery<IDislike>;
  distinct: string;
}) => {
  try {
    const data = await DislikeModel.find(query).distinct(distinct);
    return data;
  } catch (error: any) {
    console.log("Error while getting distinct dislike data", error);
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

export const updateDislike = async ({
  query,
  update,
}: {
  query: FilterQuery<IDislike>;
  update: Partial<IDislike> & UpdateOperators<IDislike>;
}) => {
  try {
    const updatedDislike = await DislikeModel.findOneAndUpdate(query, update, {
      returnDocument: "after",
    });
    return updatedDislike;
  } catch (error: any) {
    console.log("Error while updating dislike", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const updateManyDislikes = async ({
  query,
  update,
}: {
  query: FilterQuery<IDislike>;
  update: Partial<IDislike> & UpdateOperators<IDislike>;
}) => {
  try {
    const updatedDislikes = await DislikeModel.updateMany(query, update);
    return updatedDislikes;
  } catch (error: any) {
    console.log("Error while updating many dislikes", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createDislike = async (dislike: IDislike) => {
  try {
    const newDislike = await DislikeModel.create(dislike);
    return newDislike;
  } catch (error: any) {
    console.log("Error while creating dislike", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteDislike = async ({
  query,
}: {
  query: FilterQuery<IDislike>;
}) => {
  try {
    const result = await DislikeModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting dislike", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllDislikes = async ({
  query,
}: {
  query: FilterQuery<IDislike>;
}) => {
  try {
    const result = await DislikeModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all dislikes", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
