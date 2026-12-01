import { ClientSession, FilterQuery, SortOrder, Types } from "mongoose";
import { ITodoList } from "../types/model.types";
import { TodoModel } from "../models/todo.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findTodo = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<ITodoList>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  session?: ClientSession;
}) => {
  try {
    const todo = await TodoModel.findOne(query).populate(populate).lean();
    return todo;
  } catch (error: any) {
    console.log("Error while finding todo", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllTodos = async ({
  query,
  populate = [],
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<ITodoList>;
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
    const todos = await TodoModel.find(query)
      .populate(populate)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return todos;
  } catch (error: any) {
    console.log("Error while finding all todos", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countTodos = async ({
  query,
}: {
  query: FilterQuery<ITodoList>;
}) => {
  try {
    const count = await TodoModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting todos", error);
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

export const updateTodo = async ({
  query,
  update,
}: {
  query: FilterQuery<ITodoList>;
  update: Partial<ITodoList> & UpdateOperators<ITodoList>;
}) => {
  try {
    const updatedTodo = await TodoModel.findOneAndUpdate(query, update, {
      returnDocument: "after", // ✅ replaces { new: true }
    });
    return updatedTodo;
  } catch (error: any) {
    console.log("Error while updating todo", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
export const updateManyTodo = async ({
  query,
  update,
}: {
  query: FilterQuery<ITodoList>;
  update: Partial<ITodoList> & UpdateOperators<ITodoList>;
}) => {
  try {
    const updatedTodo = await TodoModel.updateMany(query, update);
    return updatedTodo;
  } catch (error: any) {
    console.log("Error while updating todo", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const bulkOparation = async (data: any[]) => {
  try {
    await TodoModel.bulkWrite(data);

    return true;
  } catch (error) {
    console.log(" error in buk oparation...", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createTodo = async (todo: ITodoList) => {
  try {
    const newTodo = await TodoModel.create(todo);
    return newTodo;
  } catch (error: any) {
    console.log("Error while creating todo", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteTodo = async ({
  query,
}: {
  query: FilterQuery<ITodoList>;
}) => {
  try {
    const result = await TodoModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting todo", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllTodos = async ({
  query,
}: {
  query: FilterQuery<ITodoList>;
}) => {
  try {
    const result = await TodoModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all todos", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const fetchAllTodos = async ({
  userId,
  query,
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  userId: string;
  query: FilterQuery<ITodoList>;
  sort?: { [key: string]: SortOrder };
  page?: number;
  limit?: number;
}) => {
  try {
    const skip = (page - 1) * limit;

    const result = await TodoModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId), ...query } },
      {
        //@ts-ignore
        $sort: sort,
      },
      {
        $group: {
          _id: "$title",
          description: {
            $push: {
              $cond: [
                { $ne: ["$description", ""] },
                {
                  _id: "$_id",
                  description: "$description",
                  status: "$status",
                },
                "$$REMOVE",
              ],
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          title: "$_id",
          description: {
            $ifNull: ["$description", []],
          },
        },
      },
      ...(limit ? [{ $skip: skip }, { $limit: limit }] : []),
    ]);

    return result;
  } catch (error: any) {
    console.log("Error while fetching all todos", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
