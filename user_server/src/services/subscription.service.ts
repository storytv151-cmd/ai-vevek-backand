import { ClientSession, FilterQuery, UpdateQuery, Types } from "mongoose";
import { subscriptionModel } from "../models/subscription.model"; // Adjust the path as needed
import { APIError } from "../errors/apiError"; // Adjust the path as needed
import { StatusCodes } from "http-status-codes";
import { Isubscription } from "../types/model.types"; // Adjust the path as needed

// Create a new subscription
export const createSubscription = async (
  subscriptionData: Isubscription,
  session?: ClientSession
) => {
  try {
    const newSubscription = await subscriptionModel.create([subscriptionData], {
      session,
    });
    return newSubscription[0];
  } catch (error) {
    console.log("Error while creating subscription", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Find a single subscription by query
export const findSubscription = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<Isubscription>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const subscription = await subscriptionModel
      .findOne(query)
      .populate(populate)
      .lean();
    return subscription;
  } catch (error) {
    console.log("Error while finding subscription", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Find all subscriptions with pagination and sorting
export const findAllSubscriptions = async ({
  query,
  populate = [],
  sort = { createdAt: -1 },
  page = 1,
  limit = 10,
}: {
  query: FilterQuery<Isubscription>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  sort?: { [key: string]: 1 | -1 };
  page?: number;
  limit?: number;
}) => {
  try {
    const subscriptions = await subscriptionModel
      .find(query)
      .populate(populate)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return subscriptions;
  } catch (error) {
    console.log("Error while finding all subscriptions", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Update a subscription
export const updateSubscription = async ({
  query,
  update,
  session,
}: {
  query: FilterQuery<Isubscription>;
  update: UpdateQuery<Isubscription>;
  session?: ClientSession;
}) => {
  try {
    const updatedSubscription = await subscriptionModel.findOneAndUpdate(
      query,
      update,
      { new: true, session }
    );
    return updatedSubscription;
  } catch (error) {
    console.log("Error while updating subscription", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Delete a single subscription
export const deleteSubscription = async ({
  query,
  session,
}: {
  query: FilterQuery<Isubscription>;
  session?: ClientSession;
}) => {
  try {
    const result = await subscriptionModel
      .deleteOne(query)
      .session(session || null);
    return result;
  } catch (error) {
    console.log("Error while deleting subscription", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Delete multiple subscriptions
export const deleteAllSubscriptions = async ({
  query,
  session,
}: {
  query: FilterQuery<Isubscription>;
  session?: ClientSession;
}) => {
  try {
    const result = await subscriptionModel
      .deleteMany(query)
      .session(session || null);
    return result;
  } catch (error) {
    console.log("Error while deleting all subscriptions", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
