import { Response } from "express";
import { Request } from "../../types/request.types";
import { StatusCodes } from "http-status-codes";
import { findAllAiModels } from "../../services/aiModelList.service";

export const getAllAiModelsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const models = await findAllAiModels({ query: {} });

    res
      .status(StatusCodes.OK)
      .json({ data: models, message: "AI models fetched successfully" });
  } catch (error) {
    console.error("Error while fetching AI models", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Something went wrong" });
  }
};
