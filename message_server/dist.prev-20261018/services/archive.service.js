"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllArchives = exports.deleteArchive = exports.createArchive = exports.updateArchive = exports.countArchives = exports.distinctArchiveData = exports.findAllArchives = exports.findArchive = void 0;
exports.getArchivedSessionsFlat = getArchivedSessionsFlat;
const mongoose_1 = require("mongoose");
const archive_model_1 = require("../models/archive.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findArchive = async ({ query, populate = [], }) => {
    try {
        const archive = await archive_model_1.ArchiveModel.findOne(query).populate(populate).lean();
        return archive;
    }
    catch (error) {
        console.log("Error while finding archive", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findArchive = findArchive;
const findAllArchives = async ({ query, populate = [], select = "", sort = { createdAt: -1 }, page = 1, limit = 0, }) => {
    try {
        const archives = await archive_model_1.ArchiveModel.find(query)
            .populate(populate)
            .sort(sort)
            .select(select)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
        return archives;
    }
    catch (error) {
        console.log("Error while finding all archives", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllArchives = findAllArchives;
const distinctArchiveData = async ({ query, distinct, }) => {
    try {
        const data = await archive_model_1.ArchiveModel.find(query).distinct(distinct);
        return data;
    }
    catch (error) {
        console.log("Error while getting distinct archive data", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.distinctArchiveData = distinctArchiveData;
const countArchives = async ({ query, }) => {
    try {
        const count = await archive_model_1.ArchiveModel.countDocuments(query);
        return count;
    }
    catch (error) {
        console.log("Error while counting archives", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.countArchives = countArchives;
const updateArchive = async ({ query, update, }) => {
    try {
        const updatedArchive = await archive_model_1.ArchiveModel.findOneAndUpdate(query, update, {
            returnDocument: "after",
        });
        return updatedArchive;
    }
    catch (error) {
        console.log("Error while updating archive", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateArchive = updateArchive;
const createArchive = async (archive) => {
    try {
        const newArchive = await archive_model_1.ArchiveModel.create(archive);
        return newArchive;
    }
    catch (error) {
        console.log("Error while creating archive", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createArchive = createArchive;
const deleteArchive = async ({ query, }) => {
    try {
        const result = await archive_model_1.ArchiveModel.deleteOne(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting archive", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteArchive = deleteArchive;
const deleteAllArchives = async ({ query, }) => {
    try {
        const result = await archive_model_1.ArchiveModel.deleteMany(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting all archives", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllArchives = deleteAllArchives;
async function getArchivedSessionsFlat(opts) {
    const { userId, name, page = 1, limit = 10 } = opts;
    const pageNum = Math.max(1, page);
    const pageSize = Math.max(0, limit); // allow 0 to mean "no pagination"
    const pipeline = [];
    // find archive document for the user
    pipeline.push({
        $match: { userId: new mongoose_1.Types.ObjectId(userId) },
    });
    // lookup sessions referenced in sessionId, optionally filter by title
    pipeline.push({
        $lookup: {
            from: "sessions", // ensure this matches your actual sessions collection name
            let: { sessionIds: "$sessionId" },
            pipeline: [
                {
                    $match: {
                        $expr: { $in: ["$_id", "$$sessionIds"] },
                    },
                },
                // title filter if provided
                ...(name
                    ? [
                        {
                            $match: {
                                title: { $regex: name, $options: "i" },
                            },
                        },
                    ]
                    : []),
                // project the session fields you want to return (match your session model)
                {
                    $project: {
                        _id: 1,
                        userId: 1,
                        title: 1,
                    },
                },
            ],
            as: "matchedSessions",
        },
    });
    // unwind matchedSessions to get a flat list (one document per session)
    pipeline.push({
        $unwind: { path: "$matchedSessions", preserveNullAndEmptyArrays: false },
    });
    // replace root with session doc so pipeline outputs session documents
    pipeline.push({ $replaceRoot: { newRoot: "$matchedSessions" } });
    // sort sessions (by updatedAt desc; change if needed)
    pipeline.push({ $sort: { updatedAt: -1 } });
    // Facet to get total + data with pagination
    const facetStage = {
        $facet: {
            metadata: [{ $count: "total" }],
            data: [],
        },
    };
    if (pageSize > 0) {
        facetStage.$facet.data.push({ $skip: (pageNum - 1) * pageSize }, { $limit: pageSize });
    }
    else {
        // no pagination => return all
        facetStage.$facet.data.push({ $limit: Number.MAX_SAFE_INTEGER });
    }
    pipeline.push(facetStage);
    const aggResult = await archive_model_1.ArchiveModel.aggregate(pipeline).exec();
    const sessions = aggResult?.[0]?.data ?? [];
    return sessions;
}
//# sourceMappingURL=archive.service.js.map