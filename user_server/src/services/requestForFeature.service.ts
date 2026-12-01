import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { IRequestForFeature } from "../types/model.types";
import { RequestForFeatureModel } from "../models/requestForFeature.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findFeatureRequest = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IRequestForFeature>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const request = await RequestForFeatureModel.findOne(query)
      .populate(populate)
      .lean();
    return request;
  } catch (error: any) {
    console.log("Error while finding feature request", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllFeatureRequests = async ({
  query,
  populate = [],
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IRequestForFeature>;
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
    const requests = await RequestForFeatureModel.find(query)
      .populate(populate)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return requests;
  } catch (error: any) {
    console.log("Error while finding all feature requests", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countFeatureRequests = async ({
  query,
}: {
  query: FilterQuery<IRequestForFeature>;
}) => {
  try {
    const count = await RequestForFeatureModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting feature requests", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctFeatureRequestData = async ({
  query,
  distinct,
}: {
  query: FilterQuery<IRequestForFeature>;
  distinct: string;
}) => {
  try {
    const data = await RequestForFeatureModel.find(query).distinct(distinct);
    return data;
  } catch (error: any) {
    console.log("Error while getting distinct feature request data", error);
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

export const updateFeatureRequest = async ({
  query,
  update,
  session,
}: {
  query: FilterQuery<IRequestForFeature>;
  update: Partial<IRequestForFeature> & UpdateOperators<IRequestForFeature>;
  session?: ClientSession;
}) => {
  try {
    const updated = await RequestForFeatureModel.findOneAndUpdate(
      query,
      update,
      {
        returnDocument: "after",
        session,
      }
    );
    return updated;
  } catch (error: any) {
    console.log("Error while updating feature request", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const updateManyFeatureRequests = async ({
  query,
  update,
  session,
}: {
  query: FilterQuery<IRequestForFeature>;
  update: Partial<IRequestForFeature> & UpdateOperators<IRequestForFeature>;
  session?: ClientSession;
}) => {
  try {
    const updated = await RequestForFeatureModel.updateMany(query, update, {
      session,
    });
    return updated;
  } catch (error: any) {
    console.log("Error while updating many feature requests", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createFeatureRequest = async (
  payload: IRequestForFeature,
  session?: ClientSession
) => {
  try {
    const created = await RequestForFeatureModel.create([payload], { session });
    return Array.isArray(created) ? created[0] : created;
  } catch (error: any) {
    console.log("Error while creating feature request", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteFeatureRequest = async ({
  query,
  session,
}: {
  query: FilterQuery<IRequestForFeature>;
  session?: ClientSession;
}) => {
  try {
    const result = await RequestForFeatureModel.deleteOne(query).session(
      session as any
    );
    return result;
  } catch (error: any) {
    console.log("Error while deleting feature request", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllFeatureRequests = async ({
  query,
  session,
}: {
  query: FilterQuery<IRequestForFeature>;
  session?: ClientSession;
}) => {
  try {
    const result = await RequestForFeatureModel.deleteMany(query).session(
      session as any
    );
    return result;
  } catch (error: any) {
    console.log("Error while deleting all feature requests", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
