import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { IMemorable } from "../types/model.types";
import { MemorableModel } from "../models/memorable.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findMemorable = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IMemorable>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  session?: ClientSession;
}) => {
  try {
    const memorable = await MemorableModel.findOne(query)
      .populate(populate)
      .lean();
    return memorable;
  } catch (error: any) {
    console.log("Error while finding memorable", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllMemorables = async ({
  query,
  populate = [],
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IMemorable>;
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
    const memorables = await MemorableModel.find(query)
      .populate(populate)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return memorables;
  } catch (error: any) {
    console.log("Error while finding all memorables", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countMemorables = async ({
  query,
}: {
  query: FilterQuery<IMemorable>;
}) => {
  try {
    const count = await MemorableModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting memorables", error);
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

export const updateMemorable = async ({
  query,
  update,
}: {
  query: FilterQuery<IMemorable>;
  update: Partial<IMemorable> & UpdateOperators<IMemorable>;
}) => {
  try {
    const updatedMemorable = await MemorableModel.findOneAndUpdate(
      query,
      update,
      { returnDocument: "after" } // ✅ replaces { new: true }
    );
    return updatedMemorable;
  } catch (error: any) {
    console.log("Error while updating memorable", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createMemorable = async (memorable: IMemorable) => {
  try {
    const newMemorable = await MemorableModel.create(memorable);
    return newMemorable;
  } catch (error: any) {
    console.log("Error while creating memorable", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteMemorable = async ({
  query,
}: {
  query: FilterQuery<IMemorable>;
}) => {
  try {
    const result = await MemorableModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting memorable", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllMemorables = async ({
  query,
}: {
  query: FilterQuery<IMemorable>;
}) => {
  try {
    const result = await MemorableModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all memorables", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
