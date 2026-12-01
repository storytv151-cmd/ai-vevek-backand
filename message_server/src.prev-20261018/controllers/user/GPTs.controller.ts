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
  findAllRatingsAndReviews,
  findRatingAndReview,
} from "../../services/ratingsAndReviews.service";
import { RatingsAndReviewsModel } from "../../models/ratingsAndReviews.model";
import { GPTsModel } from "../../models/GPTs.model";
import { Types } from "mongoose";

const isObjectId = (v: any) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const escapeRegExp = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Server-managed fields can't come from the request (ratings, counters, owner, Mongo operators).
const PROTECTED_GPT_FIELDS = ["_id", "userId", "ratings", "reviewCount", "ranking", "conversationCount", "createdAt", "updatedAt", "__v"];
const gptPayload = (body: any) => {
  const out: any = {};
  for (const [k, v] of Object.entries(body || {})) {
    if (k.startsWith("$") || PROTECTED_GPT_FIELDS.includes(k)) continue;
    out[k] = v;
  }
  return out;
};

// A GPT's instructions and knowledge files are its creator's work: only the owner gets them back.
// (Chats with the GPT still use them on the server.)
const forViewer = (gpt: any, userId: any) => {
  if (!gpt || String(gpt.userId) === String(userId)) return gpt;
  // Empty values rather than missing fields, so clients that expect them still parse the GPT.
  return { ...gpt, instructions: "", knowledgeFiles: [] };
};

const readPaging = (req: Request) => ({
  page: Math.max(1, Math.floor(Number(req.query.page)) || 1),
  limit: Math.min(Math.max(0, Math.floor(Number(req.query.limit)) || 0), 200),
});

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

    let gpts = await createGPTs({ ...gptPayload(payload), userId: user._id });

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

    const { page, limit } = readPaging(req);
    const type = typeof req.query.type === "string" ? req.query.type : "All";
    let data: any[] = await findAllGPTs({
      query: type !== "All" ? { category: type } : {},
      sort: { createdAt: -1 },
      page,
      limit,
    });

    // isRattingAndReview = this user has already reviewed the GPT.
    const reviewed = await findAllRatingsAndReviews({
      query: { userId: user._id, gptId: { $in: data.map((g) => g._id) } },
    });
    const reviewedIds = new Set((reviewed || []).map((r: any) => r.gptId.toString()));
    data = data.map((gpt) => ({ ...forViewer(gpt, user._id), isRattingAndReview: reviewedIds.has(gpt._id.toString()) }));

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

    const data = isObjectId(gptId) ? await findGPTs({ query: { _id: gptId } }) : null;
    if (!data) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "GPT not found" });
    }

    let getRettingAndReview = await findRatingAndReview({ query: { gptId, userId: user._id } });
    data.isRattingAndReview = Boolean(getRettingAndReview);

    res
      .status(StatusCodes.OK)
      .json({ data: forViewer(data, user._id), message: `Fetched GPT with ID: ${gptId}` });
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
    const checkGpt = isObjectId(gptId)
      ? await findGPTs({ query: { _id: gptId, userId: user._id } })
      : null;
    if (!checkGpt) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "GPT not found" });
    }

    const updatedGpts = await GPTsModel.findOneAndUpdate(
      { _id: gptId, userId: user._id },
      { $set: gptPayload(req.body) },
      { returnDocument: "after", runValidators: true }
    ).lean();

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
    if (!/^[a-f0-9]{24}$/i.test(String(gptId))) {
      return res.status(StatusCodes.NOT_FOUND).json({ message: "GPT not found" });
    }

    const checkGpt = await findGPTs({
      query: { _id: gptId, userId: user._id },
    });
    if (!checkGpt) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "GPT not found" });
    }

    await deleteGPTs({ query: { _id: gptId, userId: user._id } });
    await RatingsAndReviewsModel.deleteMany({ gptId: checkGpt._id });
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
    const ownGpts = await findAllGPTs({ query: { userId: user._id }, select: "_id" } as any);
    await deleteAllGPTs({ query: { userId: user._id } });
    await RatingsAndReviewsModel.deleteMany({ gptId: { $in: ownGpts.map((g: any) => g._id) } });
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

    const { gptId, review } = req.body;
    const rating = Number(req.body.rating);
    if (!isObjectId(String(gptId ?? "")) || !Number.isFinite(rating) || rating < 1 || rating > 5 || typeof review !== "string" || review.trim() === "") {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "gptId, rating (1-5) and review are required fields",
      });
    }

    const gpt = await findGPTs({
      query: { _id: gptId },
    });

    if (!gpt) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "GPT not found" });
    }
    if (String(gpt.userId) === String(user._id)) {
      return res.status(StatusCodes.BAD_REQUEST).json({ message: "You can't review your own GPT" });
    }

    // One review per user and GPT: a second submission updates the first.
    const result = await RatingsAndReviewsModel.findOneAndUpdate(
      { userId: user._id, gptId },
      { $set: { rating, review: review.slice(0, 2000) } },
      { upsert: true, returnDocument: "after", includeResultMetadata: true, runValidators: true }
    );

    // Recompute the GPT's average rating and review count from the reviews themselves.
    const [stats] = await RatingsAndReviewsModel.aggregate([
      { $match: { gptId: new Types.ObjectId(String(gptId)) } },
      { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    await updateGPTs({
      query: { _id: gptId },
      update: {
        $set: {
          ratings: stats ? Math.round(stats.avg * 10) / 10 : 0,
          reviewCount: stats ? stats.count : 0,
        },
      },
    });

    res.status(StatusCodes.CREATED).json({
      data: (result as any)?.value ?? result,
      message: "Rating and review submitted successfully",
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

    const query = typeof req.query.query === "string" ? req.query.query : "";
    const words = query
      .split(/\s+/)
      .map((w) => w.trim().slice(0, 50))
      .filter(Boolean)
      .slice(0, 10);
    if (words.length === 0) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "Search term is required",
      });
    }

    const results = await findAllGPTs({
      limit: 50,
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
      .json({ data: results.map((g: any) => forViewer(g, user._id)), message: "Search results" });
  } catch (error) {
    console.log("Error while searching GPTs", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Error while searching GPTs" });
  }
};
