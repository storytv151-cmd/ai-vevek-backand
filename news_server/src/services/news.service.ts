import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { INews } from "../types/model.types";
import { NewsModel } from "../models/news.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findNews = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<INews>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const news = await NewsModel.findOne(query).populate(populate).lean();
    return news;
  } catch (error: any) {
    console.log("Error while finding news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllNews = async ({
  query,
  populate = [],
  select = "",
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<INews>;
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
    const newsList = await NewsModel.find(query)
      .select(select)
      .populate(populate)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return newsList;
  } catch (error: any) {
    console.log("Error while finding all news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countNews = async ({ query }: { query: FilterQuery<INews> }) => {
  try {
    const count = await NewsModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctNewsData = async ({
  query,
  distinct,
}: {
  query: FilterQuery<INews>;
  distinct: string;
}) => {
  try {
    const data = await NewsModel.find(query).distinct(distinct);
    return data;
  } catch (error: any) {
    console.log("Error while dataing news", error);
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

export const updateNews = async ({
  query,
  update,
}: {
  query: FilterQuery<INews>;
  update: Partial<INews> & UpdateOperators<INews>;
}) => {
  try {
    const updatedNews = await NewsModel.findOneAndUpdate(query, update, {
      returnDocument: "after",
    });
    return updatedNews;
  } catch (error: any) {
    console.log("Error while updating news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const updateManyNews = async ({
  query,
  update,
}: {
  query: FilterQuery<INews>;
  update: Partial<INews> & UpdateOperators<INews>;
}) => {
  try {
    const updatedNews = await NewsModel.updateMany(query, update);
    return updatedNews;
  } catch (error: any) {
    console.log("Error while updating news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createNews = async (news: INews) => {
  try {
    const newNews = await NewsModel.create(news);
    return newNews;
  } catch (error: any) {
    console.log("Error while creating news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteNews = async ({ query }: { query: FilterQuery<INews> }) => {
  try {
    const result = await NewsModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllNews = async ({
  query,
}: {
  query: FilterQuery<INews>;
}) => {
  try {
    const result = await NewsModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all news", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
