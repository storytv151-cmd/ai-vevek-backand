import { FilterQuery, SortOrder } from "mongoose";
import { ITemplate } from "../types/model.types";
import { Template } from "../models/template.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findTemplate = async ({
  query,
}: {
  query: FilterQuery<ITemplate>;
}) => {
  try {
    const template = await Template.findOne(query).lean();
    return template;
  } catch (error: any) {
    console.log("Error while finding template", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllTemplates = async ({
  query,
  sort = { createdAt: -1 },
  page = 1,
  limit = 10,
}: {
  query: FilterQuery<ITemplate>;
  sort?: { [key: string]: SortOrder };
  page?: number;
  limit?: number;
}) => {
  try {
    const skip = (Number(page) - 1) * Number(limit);
    const findQuery = Template.find(query).sort(sort).skip(skip);

    if (Number(limit) > 0) {
      findQuery.limit(Number(limit));
    }

    const templates = await findQuery.lean();
    return templates;
  } catch (error: any) {
    console.log("Error while finding all templates", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countTemplates = async ({
  query,
}: {
  query: FilterQuery<ITemplate>;
}) => {
  try {
    const count = await Template.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting templates", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createTemplateData = async (data: ITemplate) => {
  try {
    const newTemplate = await Template.create(data);
    return newTemplate;
  } catch (error: any) {
    console.log("Error while creating template", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteTemplate = async ({
  query,
}: {
  query: FilterQuery<ITemplate>;
}) => {
  try {
    const result = await Template.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting template", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
