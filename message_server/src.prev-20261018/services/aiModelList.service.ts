import { FilterQuery, SortOrder } from "mongoose";
import { IAiModelList } from "../types/model.types";
import { AiModelList } from "../models/aiModelList.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findAiModel = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IAiModelList>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const model = await AiModelList.findOne(query).populate(populate).lean();
    return model;
  } catch (error: any) {
    console.log("Error while finding AI model", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllAiModels = async ({
  query,
  populate = [],
  select = "",
  sort = { sequence: 1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IAiModelList>;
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
    const models = await AiModelList.find(query)
      .populate(populate)
      .sort(sort)
      .select(select)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return models;
  } catch (error: any) {
    console.log("Error while finding all AI models", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countAiModels = async ({
  query,
}: {
  query: FilterQuery<IAiModelList>;
}) => {
  try {
    const count = await AiModelList.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting AI models", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctAiModelData = async ({
  query,
  distinct,
}: {
  query: FilterQuery<IAiModelList>;
  distinct: string;
}) => {
  try {
    const data = await AiModelList.find(query).distinct(distinct);
    return data;
  } catch (error: any) {
    console.log("Error while getting distinct AI model data", error);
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

export const updateAiModel = async ({
  query,
  update,
}: {
  query: FilterQuery<IAiModelList>;
  update: Partial<IAiModelList> & UpdateOperators<IAiModelList>;
}) => {
  try {
    const updatedModel = await AiModelList.findOneAndUpdate(query, update, {
      returnDocument: "after",
    });
    return updatedModel;
  } catch (error: any) {
    console.log("Error while updating AI model", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createAiModel = async (data: IAiModelList) => {
  try {
    const newModel = await AiModelList.create(data);
    return newModel;
  } catch (error: any) {
    console.log("Error while creating AI model", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAiModel = async ({
  query,
}: {
  query: FilterQuery<IAiModelList>;
}) => {
  try {
    const result = await AiModelList.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting AI model", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllAiModels = async ({
  query,
}: {
  query: FilterQuery<IAiModelList>;
}) => {
  try {
    const result = await AiModelList.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all AI models", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
