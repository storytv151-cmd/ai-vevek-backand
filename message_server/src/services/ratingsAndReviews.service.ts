import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { IRatingsAndReviews } from "../types/model.types";
import { RatingsAndReviewsModel } from "../models/ratingsAndReviews.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findRatingAndReview = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IRatingsAndReviews>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  session?: ClientSession;
}) => {
  try {
    const doc = await RatingsAndReviewsModel.findOne(query)
      .populate(populate)
      .lean();
    return doc;
  } catch (error: any) {
    console.log("Error while finding rating/review", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllRatingsAndReviews = async ({
  query,
  populate = [],
  select = "",
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IRatingsAndReviews>;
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
    const docs = await RatingsAndReviewsModel.find(query)
      .populate(populate)
      .sort(sort)
      .select(select)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return docs;
  } catch (error: any) {
    console.log("Error while finding all ratings/reviews", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countRatingsAndReviews = async ({
  query,
}: {
  query: FilterQuery<IRatingsAndReviews>;
}) => {
  try {
    const count = await RatingsAndReviewsModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting ratings/reviews", error);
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

export const updateRatingAndReview = async ({
  query,
  update,
}: {
  query: FilterQuery<IRatingsAndReviews>;
  update: Partial<IRatingsAndReviews> & UpdateOperators<IRatingsAndReviews>;
}) => {
  try {
    const updatedDoc = await RatingsAndReviewsModel.findOneAndUpdate(
      query,
      update,
      { returnDocument: "after" }
    );
    return updatedDoc;
  } catch (error: any) {
    console.log("Error while updating rating/review", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createRatingAndReview = async (
  ratingAndReview: IRatingsAndReviews
) => {
  try {
    const newDoc = await RatingsAndReviewsModel.create(ratingAndReview);
    return newDoc;
  } catch (error: any) {
    console.log("Error while creating rating/review", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteRatingAndReview = async ({
  query,
}: {
  query: FilterQuery<IRatingsAndReviews>;
}) => {
  try {
    const result = await RatingsAndReviewsModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting rating/review", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllRatingsAndReviews = async ({
  query,
}: {
  query: FilterQuery<IRatingsAndReviews>;
}) => {
  try {
    const result = await RatingsAndReviewsModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all ratings/reviews", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
