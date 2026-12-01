import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { ISession } from "../types/model.types";
import { SessionModel } from "../models/session.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findSession = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<ISession>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  session?: ClientSession;
}) => {
  try {
    const session = await SessionModel.findOne(query).populate(populate).lean();
    return session;
  } catch (error: any) {
    console.log("Error while finding session", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllSessions = async ({
  query,
  populate = [],
  select = "",
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<ISession>;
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
    const sessions = await SessionModel.find(query)
      .populate(populate)
      .select(select)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return sessions;
  } catch (error: any) {
    console.log("Error while finding all sessions", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countSessions = async ({
  query,
}: {
  query: FilterQuery<ISession>;
}) => {
  try {
    const count = await SessionModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting sessions", error);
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

export const updateSession = async ({
  query,
  update,
}: {
  query: FilterQuery<ISession>;
  update: Partial<ISession> & UpdateOperators<ISession>;
}) => {
  try {
    const updatedSession = await SessionModel.findOneAndUpdate(query, update, {
      returnDocument: "after", // ✅ replaces { new: true }
    });
    return updatedSession;
  } catch (error: any) {
    console.log("Error while updating session", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createSession = async (session: ISession) => {
  try {
    const newSession = await SessionModel.create(session);
    return newSession;
  } catch (error: any) {
    console.log("Error while creating session", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteSession = async ({
  query,
}: {
  query: FilterQuery<ISession>;
}) => {
  try {
    const result = await SessionModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting session", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllSessions = async ({
  query,
}: {
  query: FilterQuery<ISession>;
}) => {
  try {
    const result = await SessionModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all sessions", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
