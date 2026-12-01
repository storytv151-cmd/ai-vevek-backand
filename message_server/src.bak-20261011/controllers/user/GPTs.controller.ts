import { Response } from "express";
import { Request } from "../../types/request.types";
import { StatusCodes } from "http-status-codes";
import {
  createGPTs,
  findAllGPTs,
  deleteAllGPTs,
  deleteGPTs,
  findGPTs,
  updateGPTs,
  distinctGPTs,
} from "../../services/GPTs.service";
import { parseForChoosingCategory } from "../../utility/chat.utility";
import {
  createRatingAndReview,
  findAllRatingsAndReviews,
  findRatingAndReview,
} from "../../services/ratingsAndReviews.service";

export const createGptsForUsersController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const payload = req.body;

    // const { category } = await parseForChoosingCategory({ gpt: payload });

    let gpts = await createGPTs({ ...payload, userId: user._id });

    res
      .status(StatusCodes.CREATED)
      .json({ data: gpts, message: "GPTs created for users" });
  } catch (error) {
    console.log("Error while creating GPTs for users", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while creating GPTs for users" });
  }
};

export const getAllCategoriesNamesController = async (
  req: Request,
  res: Response
) => {
  try {
    const categories = await distinctGPTs({
      query: {},
      field: "category",
    });
    res.status(StatusCodes.OK).json({
      data: categories.filter((cat) => cat),
      message: "Fetched all category names",
    });
  } catch (error) {
    console.log("Error while fetching all category names", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while fetching all category names" });
  }
};

export const getAllGptsForUsersController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 0;
    const type = req.query.type || "All";
    const data = await findAllGPTs({
      query: type !== "All" ? { category: type } : {},
      sort: { createdAt: -1 },
      page,
      limit,
    });

    let getRettingAndReview = await findAllRatingsAndReviews({ query: {} });
    if (getRettingAndReview && getRettingAndReview.length > 0) {
      data.map((gpt) => {
        return {
          ...gpt,
          isRattingAndReview: getRettingAndReview.find(
            (item) => item.gptId.toString() === gpt._id.toString()
          )
            ? true
            : false,
        };
      });
    }

    res
      .status(StatusCodes.OK)
      .json({ data, message: "Fetched all GPTs for users" });
  } catch (error) {
    console.log("Error while fetching all GPTs for users", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while fetching all GPTs for users" });
  }
};

export const getGptByIdForUsersController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const gptId = req.params.id;

    const data = await findGPTs({ query: { _id: gptId } });
    if (!data) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "GPT not found" });
    }

    let getRettingAndReview = await findRatingAndReview({ query: { gptId } });
    if (getRettingAndReview) {
      data.isRattingAndReview = true;
    }

    res
      .status(StatusCodes.OK)
      .json({ data, message: `Fetched GPT with ID: ${gptId}` });
  } catch (error) {
    console.log("Error while fetching GPT by ID for users", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while fetching GPT by ID for users" });
  }
};

export const updateGptByIdForUsersController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const gptId = req.params.id;
    const checkGpt = await findGPTs({
      query: { _id: gptId, userId: user._id },
    });
    if (!checkGpt) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "GPT not found" });
    }

    const updatedGpts = await updateGPTs({
      query: { _id: gptId },
      update: req.body,
    });

    res
      .status(StatusCodes.OK)
      .json({ data: updatedGpts, message: `Updated GPT ${updatedGpts.name}` });
  } catch (error) {
    console.log("Error while updating GPT by ID for users", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while updating GPT by ID for users" });
  }
};

export const deleteGptByIdForUsersController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const gptId = req.params.id;

    const checkGpt = await findGPTs({
      query: { _id: gptId, userId: user._id },
    });
    if (!checkGpt) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "GPT not found" });
    }

    await deleteGPTs({ query: { _id: gptId, userId: user._id } });
    res
      .status(StatusCodes.OK)
      .json({ message: `Deleted GPT : ${checkGpt.name}` });
  } catch (error) {
    console.log("Error while deleting GPT by ID for users", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while deleting GPT by ID for users" });
  }
};

export const deleteAllGptsForUsersController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }
    await deleteAllGPTs({ query: { userId: user._id } });
    // Logic to delete all GPTs for users
    res.status(StatusCodes.OK).json({ message: "Deleted all GPTs for users" });
  } catch (error) {
    console.log("Error while deleting all GPTs for users", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while deleting all GPTs for users" });
  }
};

export const giveRatingAndReviewController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const { gptId, rating, review } = req.body;
    if (!gptId || !rating || !review) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "gptId, rating and review are required fields",
      });
    }

    const existingRatingAndReview = await findGPTs({
      query: { _id: gptId },
    });

    if (!existingRatingAndReview) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "GPT not found" });
    }

    const newRatingAndReview = await createRatingAndReview({
      userId: user._id,
      gptId,
      rating,
      review,
    });

    res.status(StatusCodes.CREATED).json({
      data: newRatingAndReview,
      message: "Rating and review submitted successfully",
    });

    await updateGPTs({
      query: { _id: gptId },
      update: { $inc: { reviewCount: 1 } },
    });
    return;
  } catch (error) {
    console.log("Error while submitting rating and review", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while submitting rating and review" });
  }
};

export const searchGPTsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "User not authenticated" });
    }

    const { query } = req.query as any;
    if (!query) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "Search term is required",
      });
    }

    function escapeRegExp(str: string) {
      return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // Escapes special characters
    }

    const words = query.split(" ");

    const results = await findAllGPTs({
      query: {
        $or: [
          {
            name: {
              $in: words.map((word) => new RegExp(escapeRegExp(word), "i")),
            },
          },
          {
            description: {
              $in: words.map((word) => new RegExp(escapeRegExp(word), "i")),
            },
          },
        ],
      },
    });

    res
      .status(StatusCodes.OK)
      .json({ data: results, message: "Search results" });
  } catch (error) {
    console.log("Error while searching GPTs", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while searching GPTs" });
  }
};
