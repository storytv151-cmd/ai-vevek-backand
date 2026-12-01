"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchGPTsController = exports.giveRatingAndReviewController = exports.deleteAllGptsForUsersController = exports.deleteGptByIdForUsersController = exports.updateGptByIdForUsersController = exports.getGptByIdForUsersController = exports.getAllGptsForUsersController = exports.getAllCategoriesNamesController = exports.createGptsForUsersController = void 0;
const http_status_codes_1 = require("http-status-codes");
const GPTs_service_1 = require("../../services/GPTs.service");
const ratingsAndReviews_service_1 = require("../../services/ratingsAndReviews.service");
const ratingsAndReviews_model_1 = require("../../models/ratingsAndReviews.model");
const GPTs_model_1 = require("../../models/GPTs.model");
const mongoose_1 = require("mongoose");
const isObjectId = (v) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Server-managed fields can't come from the request (ratings, counters, owner, Mongo operators).
const PROTECTED_GPT_FIELDS = ["_id", "userId", "ratings", "reviewCount", "ranking", "conversationCount", "createdAt", "updatedAt", "__v"];
const gptPayload = (body) => {
    const out = {};
    for (const [k, v] of Object.entries(body || {})) {
        if (k.startsWith("$") || PROTECTED_GPT_FIELDS.includes(k))
            continue;
        out[k] = v;
    }
    return out;
};
// A GPT's instructions and knowledge files are its creator's work: only the owner gets them back.
// (Chats with the GPT still use them on the server.)
const forViewer = (gpt, userId) => {
    if (!gpt || String(gpt.userId) === String(userId))
        return gpt;
    // Empty values rather than missing fields, so clients that expect them still parse the GPT.
    return { ...gpt, instructions: "", knowledgeFiles: [] };
};
const readPaging = (req) => ({
    page: Math.max(1, Math.floor(Number(req.query.page)) || 1),
    limit: Math.min(Math.max(0, Math.floor(Number(req.query.limit)) || 0), 200),
});
const createGptsForUsersController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const payload = req.body;
        // const { category } = await parseForChoosingCategory({ gpt: payload });
        let gpts = await (0, GPTs_service_1.createGPTs)({ ...gptPayload(payload), userId: user._id });
        res
            .status(http_status_codes_1.StatusCodes.CREATED)
            .json({ data: gpts, message: "GPTs created for users" });
    }
    catch (error) {
        console.log("Error while creating GPTs for users", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Error while creating GPTs for users" });
    }
};
exports.createGptsForUsersController = createGptsForUsersController;
const getAllCategoriesNamesController = async (req, res) => {
    try {
        const categories = await (0, GPTs_service_1.distinctGPTs)({
            query: {},
            field: "category",
        });
        res.status(http_status_codes_1.StatusCodes.OK).json({
            data: categories.filter((cat) => cat),
            message: "Fetched all category names",
        });
    }
    catch (error) {
        console.log("Error while fetching all category names", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Error while fetching all category names" });
    }
};
exports.getAllCategoriesNamesController = getAllCategoriesNamesController;
const getAllGptsForUsersController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const { page, limit } = readPaging(req);
        const type = typeof req.query.type === "string" ? req.query.type : "All";
        let data = await (0, GPTs_service_1.findAllGPTs)({
            query: type !== "All" ? { category: type } : {},
            sort: { createdAt: -1 },
            page,
            limit,
        });
        // isRattingAndReview = this user has already reviewed the GPT.
        const reviewed = await (0, ratingsAndReviews_service_1.findAllRatingsAndReviews)({
            query: { userId: user._id, gptId: { $in: data.map((g) => g._id) } },
        });
        const reviewedIds = new Set((reviewed || []).map((r) => r.gptId.toString()));
        data = data.map((gpt) => ({ ...forViewer(gpt, user._id), isRattingAndReview: reviewedIds.has(gpt._id.toString()) }));
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data, message: "Fetched all GPTs for users" });
    }
    catch (error) {
        console.log("Error while fetching all GPTs for users", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Error while fetching all GPTs for users" });
    }
};
exports.getAllGptsForUsersController = getAllGptsForUsersController;
const getGptByIdForUsersController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const gptId = req.params.id;
        const data = isObjectId(gptId) ? await (0, GPTs_service_1.findGPTs)({ query: { _id: gptId } }) : null;
        if (!data) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "GPT not found" });
        }
        let getRettingAndReview = await (0, ratingsAndReviews_service_1.findRatingAndReview)({ query: { gptId, userId: user._id } });
        data.isRattingAndReview = Boolean(getRettingAndReview);
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data: forViewer(data, user._id), message: `Fetched GPT with ID: ${gptId}` });
    }
    catch (error) {
        console.log("Error while fetching GPT by ID for users", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Error while fetching GPT by ID for users" });
    }
};
exports.getGptByIdForUsersController = getGptByIdForUsersController;
const updateGptByIdForUsersController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const gptId = req.params.id;
        const checkGpt = isObjectId(gptId)
            ? await (0, GPTs_service_1.findGPTs)({ query: { _id: gptId, userId: user._id } })
            : null;
        if (!checkGpt) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "GPT not found" });
        }
        const updatedGpts = await GPTs_model_1.GPTsModel.findOneAndUpdate({ _id: gptId, userId: user._id }, { $set: gptPayload(req.body) }, { returnDocument: "after", runValidators: true }).lean();
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data: updatedGpts, message: `Updated GPT ${updatedGpts.name}` });
    }
    catch (error) {
        console.log("Error while updating GPT by ID for users", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Error while updating GPT by ID for users" });
    }
};
exports.updateGptByIdForUsersController = updateGptByIdForUsersController;
const deleteGptByIdForUsersController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const gptId = req.params.id;
        if (!/^[a-f0-9]{24}$/i.test(String(gptId))) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ message: "GPT not found" });
        }
        const checkGpt = await (0, GPTs_service_1.findGPTs)({
            query: { _id: gptId, userId: user._id },
        });
        if (!checkGpt) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "GPT not found" });
        }
        await (0, GPTs_service_1.deleteGPTs)({ query: { _id: gptId, userId: user._id } });
        await ratingsAndReviews_model_1.RatingsAndReviewsModel.deleteMany({ gptId: checkGpt._id });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: `Deleted GPT : ${checkGpt.name}` });
    }
    catch (error) {
        console.log("Error while deleting GPT by ID for users", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Error while deleting GPT by ID for users" });
    }
};
exports.deleteGptByIdForUsersController = deleteGptByIdForUsersController;
const deleteAllGptsForUsersController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const ownGpts = await (0, GPTs_service_1.findAllGPTs)({ query: { userId: user._id }, select: "_id" });
        await (0, GPTs_service_1.deleteAllGPTs)({ query: { userId: user._id } });
        await ratingsAndReviews_model_1.RatingsAndReviewsModel.deleteMany({ gptId: { $in: ownGpts.map((g) => g._id) } });
        // Logic to delete all GPTs for users
        res.status(http_status_codes_1.StatusCodes.OK).json({ message: "Deleted all GPTs for users" });
    }
    catch (error) {
        console.log("Error while deleting all GPTs for users", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Error while deleting all GPTs for users" });
    }
};
exports.deleteAllGptsForUsersController = deleteAllGptsForUsersController;
const giveRatingAndReviewController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const { gptId, review } = req.body;
        const rating = Number(req.body.rating);
        if (!isObjectId(String(gptId ?? "")) || !Number.isFinite(rating) || rating < 1 || rating > 5 || typeof review !== "string" || review.trim() === "") {
            return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({
                message: "gptId, rating (1-5) and review are required fields",
            });
        }
        const gpt = await (0, GPTs_service_1.findGPTs)({
            query: { _id: gptId },
        });
        if (!gpt) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "GPT not found" });
        }
        if (String(gpt.userId) === String(user._id)) {
            return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({ message: "You can't review your own GPT" });
        }
        // One review per user and GPT: a second submission updates the first.
        const result = await ratingsAndReviews_model_1.RatingsAndReviewsModel.findOneAndUpdate({ userId: user._id, gptId }, { $set: { rating, review: review.slice(0, 2000) } }, { upsert: true, returnDocument: "after", includeResultMetadata: true, runValidators: true });
        // Recompute the GPT's average rating and review count from the reviews themselves.
        const [stats] = await ratingsAndReviews_model_1.RatingsAndReviewsModel.aggregate([
            { $match: { gptId: new mongoose_1.Types.ObjectId(String(gptId)) } },
            { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
        ]);
        await (0, GPTs_service_1.updateGPTs)({
            query: { _id: gptId },
            update: {
                $set: {
                    ratings: stats ? Math.round(stats.avg * 10) / 10 : 0,
                    reviewCount: stats ? stats.count : 0,
                },
            },
        });
        res.status(http_status_codes_1.StatusCodes.CREATED).json({
            data: result?.value ?? result,
            message: "Rating and review submitted successfully",
        });
        return;
    }
    catch (error) {
        console.log("Error while submitting rating and review", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Error while submitting rating and review" });
    }
};
exports.giveRatingAndReviewController = giveRatingAndReviewController;
const searchGPTsController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const query = typeof req.query.query === "string" ? req.query.query : "";
        const words = query
            .split(/\s+/)
            .map((w) => w.trim().slice(0, 50))
            .filter(Boolean)
            .slice(0, 10);
        if (words.length === 0) {
            return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({
                message: "Search term is required",
            });
        }
        const results = await (0, GPTs_service_1.findAllGPTs)({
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
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data: results.map((g) => forViewer(g, user._id)), message: "Search results" });
    }
    catch (error) {
        console.log("Error while searching GPTs", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Error while searching GPTs" });
    }
};
exports.searchGPTsController = searchGPTsController;
//# sourceMappingURL=GPTs.controller.js.map