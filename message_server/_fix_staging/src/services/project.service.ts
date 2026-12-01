import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { IProject } from "../types/model.types";
import { ProjectModel } from "../models/project.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findProject = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IProject>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  session?: ClientSession;
}) => {
  try {
    const project = await ProjectModel.findOne(query).populate(populate).lean();
    return project;
  } catch (error: any) {
    console.log("Error while finding project", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllProjects = async ({
  query,
  populate = [],
  select = "",
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IProject>;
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
    const projects = await ProjectModel.find(query)
      .populate(populate)
      .sort(sort)
      .select(select)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return projects;
  } catch (error: any) {
    console.log("Error while finding all projects", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countProjects = async ({
  query,
}: {
  query: FilterQuery<IProject>;
}) => {
  try {
    const count = await ProjectModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting projects", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctProjectData = async ({
  query,
  distinct,
}: {
  query: FilterQuery<IProject>;
  distinct: string;
}) => {
  try {
    const data = await ProjectModel.find(query).distinct(distinct);
    return data;
  } catch (error: any) {
    console.log("Error while dataing project", error);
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

export const updateProject = async ({
  query,
  update,
}: {
  query: FilterQuery<IProject>;
  update: Partial<IProject> & UpdateOperators<IProject>;
}) => {
  try {
    const updatedProject = await ProjectModel.findOneAndUpdate(query, update, {
      returnDocument: "after", // ✅ replaces { new: true }
    });
    return updatedProject;
  } catch (error: any) {
    console.log("Error while updating project", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createProject = async (project: IProject) => {
  try {
    const newProject = await ProjectModel.create(project);
    return newProject;
  } catch (error: any) {
    console.log("Error while creating project", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteProject = async ({
  query,
}: {
  query: FilterQuery<IProject>;
}) => {
  try {
    const result = await ProjectModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting project", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllProjects = async ({
  query,
}: {
  query: FilterQuery<IProject>;
}) => {
  try {
    const result = await ProjectModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all projects", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
