"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchGPTsController = exports.giveRatingAndReviewController = exports.deleteAllGptsForUsersController = exports.deleteGptByIdForUsersController = exports.updateGptByIdForUsersController = exports.getGptByIdForUsersController = exports.getAllGptsForUsersController = exports.getAllCategoriesNamesController = exports.createGptsForUsersController = void 0;
const http_status_codes_1 = require("http-status-codes");
const GPTs_service_1 = require("../../services/GPTs.service");
const ratingsAndReviews_service_1 = require("../../services/ratingsAndReviews.service");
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
        let gpts = await (0, GPTs_service_1.createGPTs)({ ...payload, userId: user._id });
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
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 0;
        const type = req.query.type || "All";
        const data = await (0, GPTs_service_1.findAllGPTs)({
            query: type !== "All" ? { category: type } : {},
            sort: { createdAt: -1 },
            page,
            limit,
        });
        let getRettingAndReview = await (0, ratingsAndReviews_service_1.findAllRatingsAndReviews)({ query: {} });
        if (getRettingAndReview && getRettingAndReview.length > 0) {
            data.map((gpt) => {
                return {
                    ...gpt,
                    isRattingAndReview: getRettingAndReview.find((item) => item.gptId.toString() === gpt._id.toString())
                        ? true
                        : false,
                };
            });
        }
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
        const data = await (0, GPTs_service_1.findGPTs)({ query: { _id: gptId } });
        if (!data) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "GPT not found" });
        }
        let getRettingAndReview = await (0, ratingsAndReviews_service_1.findRatingAndReview)({ query: { gptId } });
        if (getRettingAndReview) {
            data.isRattingAndReview = true;
        }
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data, message: `Fetched GPT with ID: ${gptId}` });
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
        const checkGpt = await (0, GPTs_service_1.findGPTs)({
            query: { _id: gptId, userId: user._id },
        });
        if (!checkGpt) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "GPT not found" });
        }
        const updatedGpts = await (0, GPTs_service_1.updateGPTs)({
            query: { _id: gptId },
            update: req.body,
        });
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
        const checkGpt = await (0, GPTs_service_1.findGPTs)({
            query: { _id: gptId, userId: user._id },
        });
        if (!checkGpt) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "GPT not found" });
        }
        await (0, GPTs_service_1.deleteGPTs)({ query: { _id: gptId, userId: user._id } });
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
        await (0, GPTs_service_1.deleteAllGPTs)({ query: { userId: user._id } });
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
        const { gptId, rating, review } = req.body;
        if (!gptId || !rating || !review) {
            return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({
                message: "gptId, rating and review are required fields",
            });
        }
        const existingRatingAndReview = await (0, GPTs_service_1.findGPTs)({
            query: { _id: gptId },
        });
        if (!existingRatingAndReview) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "GPT not found" });
        }
        const newRatingAndReview = await (0, ratingsAndReviews_service_1.createRatingAndReview)({
            userId: user._id,
            gptId,
            rating,
            review,
        });
        res.status(http_status_codes_1.StatusCodes.CREATED).json({
            data: newRatingAndReview,
            message: "Rating and review submitted successfully",
        });
        await (0, GPTs_service_1.updateGPTs)({
            query: { _id: gptId },
            update: { $inc: { reviewCount: 1 } },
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
        const { query } = req.query;
        if (!query) {
            return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({
                message: "Search term is required",
            });
        }
        function escapeRegExp(str) {
            return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // Escapes special characters
        }
        const words = query.split(" ");
        const results = await (0, GPTs_service_1.findAllGPTs)({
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
            .json({ data: results, message: "Search results" });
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