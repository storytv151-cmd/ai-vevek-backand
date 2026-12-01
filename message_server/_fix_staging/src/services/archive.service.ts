import { FilterQuery, SortOrder, Types } from "mongoose";
import { IArchivedSession } from "../types/model.types";
import { ArchiveModel } from "../models/archive.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export const findArchive = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IArchivedSession>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const archive = await ArchiveModel.findOne(query).populate(populate).lean();
    return archive;
  } catch (error: any) {
    console.log("Error while finding archive", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllArchives = async ({
  query,
  populate = [],
  select = "",
  sort = { createdAt: -1 },
  page = 1,
  limit = 0,
}: {
  query: FilterQuery<IArchivedSession>;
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
    const archives = await ArchiveModel.find(query)
      .populate(populate)
      .sort(sort)
      .select(select)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return archives;
  } catch (error: any) {
    console.log("Error while finding all archives", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const distinctArchiveData = async ({
  query,
  distinct,
}: {
  query: FilterQuery<IArchivedSession>;
  distinct: string;
}) => {
  try {
    const data = await ArchiveModel.find(query).distinct(distinct);
    return data;
  } catch (error: any) {
    console.log("Error while getting distinct archive data", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const countArchives = async ({
  query,
}: {
  query: FilterQuery<IArchivedSession>;
}) => {
  try {
    const count = await ArchiveModel.countDocuments(query);
    return count;
  } catch (error: any) {
    console.log("Error while counting archives", error);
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

export const updateArchive = async ({
  query,
  update,
}: {
  query: FilterQuery<IArchivedSession>;
  update: Partial<IArchivedSession> & UpdateOperators<IArchivedSession>;
}) => {
  try {
    const updatedArchive = await ArchiveModel.findOneAndUpdate(query, update, {
      returnDocument: "after",
    });
    return updatedArchive;
  } catch (error: any) {
    console.log("Error while updating archive", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createArchive = async (archive: IArchivedSession) => {
  try {
    const newArchive = await ArchiveModel.create(archive);
    return newArchive;
  } catch (error: any) {
    console.log("Error while creating archive", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteArchive = async ({
  query,
}: {
  query: FilterQuery<IArchivedSession>;
}) => {
  try {
    const result = await ArchiveModel.deleteOne(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting archive", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllArchives = async ({
  query,
}: {
  query: FilterQuery<IArchivedSession>;
}) => {
  try {
    const result = await ArchiveModel.deleteMany(query);
    return result;
  } catch (error: any) {
    console.log("Error while deleting all archives", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

type QueryOpts = {
  userId: string;
  name?: string; // search term for title
  page?: number;
  limit?: number;
};

export async function getArchivedSessionsFlat(opts: QueryOpts) {
  const { userId, name, page = 1, limit = 10 } = opts;
  const pageNum = Math.max(1, page);
  const pageSize = Math.max(0, limit); // allow 0 to mean "no pagination"

  const pipeline: any[] = [];

  // find archive document for the user
  pipeline.push({
    $match: { userId: new Types.ObjectId(userId) },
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
  const facetStage: any = {
    $facet: {
      metadata: [{ $count: "total" }],
      data: [],
    },
  };

  if (pageSize > 0) {
    facetStage.$facet.data.push(
      { $skip: (pageNum - 1) * pageSize },
      { $limit: pageSize }
    );
  } else {
    // no pagination => return all
    facetStage.$facet.data.push({ $limit: Number.MAX_SAFE_INTEGER });
  }

  pipeline.push(facetStage);

  const aggResult = await ArchiveModel.aggregate(pipeline).exec();
  const sessions = aggResult?.[0]?.data ?? [];

  return sessions;
}
