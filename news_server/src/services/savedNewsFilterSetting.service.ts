import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { ISavedNewsFilterSetting } from "../types/model.types";
import { SavedNewsFilterSettingModel } from "../models/savedNewsFilterSetting.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findSavedNewsFilterSetting = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<ISavedNewsFilterSetting>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const result = await SavedNewsFilterSettingModel.findOne(query)
      .populate(populate)
      .lean();
    return result;
  } catch (error: any) {
    console.log("Error while finding saved news filter setting", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllSavedNewsFilterSettings = async ({
  query,
  populate = [],
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<ISavedNewsFilterSetting>;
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
    const results = await SavedNewsFilterSettingModel.find(query)
      .populate(populate)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return results;
  } catch (error: any) {
    console.log("Error while finding all saved news filter settings", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countSavedNewsFilterSettings = async ({
  query,
}: {
  query: FilterQuery<ISavedNewsFilterSetting>;
}) => {
  try {
    const count = await SavedNewsFilterSettingModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting saved news filter settings", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctSavedNewsFilterSettingData = async ({
  query,
  distinct,
}: {
  query: FilterQuery<ISavedNewsFilterSetting>;
  distinct: string;
}) => {
  try {
    const data = await SavedNewsFilterSettingModel.find(query).distinct(
      distinct
    );
    return data;
  } catch (error: any) {
    console.log(
      "Error while getting distinct saved news filter setting data",
      error
    );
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

export const updateSavedNewsFilterSetting = async ({
  query,
  update,
}: {
  query: FilterQuery<ISavedNewsFilterSetting>;
  update: Partial<ISavedNewsFilterSetting> &
    UpdateOperators<ISavedNewsFilterSetting>;
}) => {
  try {
    const updated = await SavedNewsFilterSettingModel.findOneAndUpdate(
      query,
      update,
      {
        returnDocument: "after",
      }
    );
    return updated;
  } catch (error: any) {
    console.log("Error while updating saved news filter setting", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const updateManySavedNewsFilterSettings = async ({
  query,
  update,
}: {
  query: FilterQuery<ISavedNewsFilterSetting>;
  update: Partial<ISavedNewsFilterSetting> &
    UpdateOperators<ISavedNewsFilterSetting>;
}) => {
  try {
    const updated = await SavedNewsFilterSettingModel.updateMany(query, update);
    return updated;
  } catch (error: any) {
    console.log("Error while updating many saved news filter settings", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createSavedNewsFilterSetting = async (
  data: ISavedNewsFilterSetting
) => {
  try {
    const created = await SavedNewsFilterSettingModel.create(data);
    return created;
  } catch (error: any) {
    console.log("Error while creating saved news filter setting", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteSavedNewsFilterSetting = async ({
  query,
}: {
  query: FilterQuery<ISavedNewsFilterSetting>;
}) => {
  try {
    const result = await SavedNewsFilterSettingModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting saved news filter setting", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllSavedNewsFilterSettings = async ({
  query,
}: {
  query: FilterQuery<ISavedNewsFilterSetting>;
}) => {
  try {
    const result = await SavedNewsFilterSettingModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all saved news filter settings", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
