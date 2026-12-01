import { Response } from "express";
import { Request } from "../../types/request.types";
import { StatusCodes } from "http-status-codes";
import {
  createTemplateData,
  findAllTemplates,
  countTemplates,
} from "../../services/template.service";

export const createTemplateController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const { title, prompt, url, type } = req.body;

    if (!title || !prompt || !url || !type) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "All fields are required (title, prompt, url, type)" });
    }

    const template = await createTemplateData({ title, prompt, url, type });

    res
      .status(StatusCodes.CREATED)
      .json({ data: template, message: "Template created successfully" });
  } catch (error: any) {
    console.error("Error while creating template", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: error.message });
  }
};

export const getTemplatesController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const type = req.query.type as string;

    const query: any = {};
    if (type && type !== "all") {
      query.type = type;
    }

    const templates = await findAllTemplates({ query, page, limit });
    const totalCount = await countTemplates({ query });

    res.status(StatusCodes.OK).json({
      data: {
        templates,
        totalCount,
        currentPage: page,
        totalPages: limit > 0 ? Math.ceil(totalCount / limit) : 1,
      },
      message: "Templates fetched successfully",
    });
  } catch (error: any) {
    console.error("Error while fetching templates", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: error.message });
  }
};
