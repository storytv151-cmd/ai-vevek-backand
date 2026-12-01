import { Response } from "express";
import { Request } from "../../types/request.types";
import { StatusCodes } from "http-status-codes";
import {
  createSession,
  findAllSessions,
  findSession,
  updateSession,
} from "../../services/session.service";
import { distinctProjectData } from "../../services/project.service";
import { findArchive, updateArchive } from "../../services/archive.service";
import { ArchiveModel } from "../../models/archive.model";
import { deleteSessionsCompletely } from "../../utility/sessionCleanup";
import axios from "axios";
import { redisClient } from "../../utility/startServer";

const isObjectId = (v: any) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);

// page >= 1; limit 0 means "all" (as before) but an explicit limit is capped.
const readPaging = (req: Request) => ({
  page: Math.max(1, Math.floor(Number(req.query.page)) || 1),
  limit: Math.min(Math.max(0, Math.floor(Number(req.query.limit)) || 0), 200),
});

// true/false, also when sent as "true"/"false"; anything else is ignored.
const asBool = (v: any) => (v === true || v === "true" ? true : v === false || v === "false" ? false : undefined);

// Fields a client may set on its own session (everything else is server-managed).
const sessionFields = (body: any, { forCreate }: { forCreate: boolean }) => {
  const out: any = {};
  if (typeof body?.title === "string") out.title = body.title.slice(0, 300);
  if (typeof body?.type === "string" && body.type !== "memorable") out.type = body.type;
  if (isObjectId(String(body?.newsId ?? ""))) out.newsId = body.newsId;
  if (isObjectId(String(body?.gptId ?? ""))) out.gptId = body.gptId;
  const isWebSearch = asBool(body?.isWebSearch);
  if (isWebSearch !== undefined) out.isWebSearch = isWebSearch;
  const isTempChat = asBool(body?.isTempChat);
  if (forCreate && isTempChat !== undefined) out.isTempChat = isTempChat;
  // A temporary chat can be kept (turned into a normal one), not the other way round.
  if (!forCreate && isTempChat === false) out.isTempChat = false;
  return out;
};

// Adds {newsData: {_id, title}} for sessions linked to a news article; a missing article is skipped.
const attachNewsData = async (sessions: any[], authorization: string) => {
  for (const s of sessions) {
    if (s?.newsId == null || !s.newsId) continue;
    try {
      const fetchNews = await axios.get(`http://localhost:5005/news/details/${s.newsId}`, {
        headers: { Authorization: authorization },
        timeout: 10000,
      });
      if (fetchNews.data?.data) {
        delete s.newsId;
        s.newsData = {
          _id: fetchNews.data.data._id,
          title: fetchNews.data.data.title,
        };
      }
    } catch (error) {
      console.log("Could not load news", String(s.newsId), error?.message);
    }
  }
};

const searchWords = (q: any) =>
  (typeof q === "string" ? q : "")
    .split(/\s+/)
    .map((w) => w.trim().slice(0, 50))
    .filter(Boolean)
    .slice(0, 10);

function escapeRegExp(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // Escapes special characters
}

export const createSessionController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const session = await createSession({ ...sessionFields(req.body, { forCreate: true }), userId: user._id });
    res.status(StatusCodes.CREATED).json(session);
  } catch (error) {
    console.log("Error while creating session", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not create the session" });
  }
};

export const getAllSessionsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    let allIds = await distinctProjectData({
      query: { userId: user._id },
      distinct: "sessionIds",
    });

    const { page, limit } = readPaging(req);

    let archive = await findArchive({ query: { userId: user._id } });
    const sessions = await findAllSessions({
      query: {
        _id: { $nin: [...allIds, ...(archive ? archive.sessionId : [])] },
        userId: user._id,
        type: { $ne: "memorable" },
        isTempChat: { $ne: true },
      },
      // populate: [{ path: "newsId", select: "title" }],
      page,
      limit,
    });
    await attachNewsData(sessions, req.header("Authorization"));
    res.status(StatusCodes.OK).json(sessions);
  } catch (error) {
    console.log("Error while fetching all sessions", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not load sessions" });
  }
};

export const updateSessionController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const sessionId = req.params.sessionId;
    if (!isObjectId(sessionId)) {
      return res.status(StatusCodes.NOT_FOUND).json({ error: "Session not found" });
    }

    // The memory session (reminders, todos) is found by its type and title: it can't be edited as a chat.
    const checkSession = await findSession({
      query: { _id: sessionId, userId: user._id, type: { $ne: "memorable" } },
    });

    if (!checkSession) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Session not found" });
    }

    // Only client-editable fields; userId, lastResId, etc. can't be changed through this endpoint.
    const fields = sessionFields(req.body, { forCreate: false });
    const session = await updateSession({
      query: { _id: sessionId, userId: user._id },
      update: { $set: fields } as any,
    });
    // Keeping a temporary chat: move its cached messages to the normal cache so they get saved.
    if (checkSession.isTempChat && fields.isTempChat === false) {
      const tempKey = `tempchat:${sessionId}:${user._id.toString()}`;
      const chatKey = `chat:${sessionId}:${user._id.toString()}`;
      if (await redisClient.exists(tempKey)) {
        await redisClient.renameNX(tempKey, chatKey).catch(() => undefined);
        await redisClient.del(`shadow_${tempKey}`);
        await redisClient.set(`shadow_${chatKey}`, "1", { EX: 3600 });
      }
    }
    res.status(StatusCodes.OK).json(session);
  } catch (error) {
    console.log("Error while updating the session", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not update the session" });
  }
};

export const deleteSessionController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const sessionId = req.params.sessionId;

    const checkSession = isObjectId(sessionId)
      ? await findSession({ query: { _id: sessionId, userId: user._id } })
      : null;
    if (!checkSession) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Session not found" });
    }

    // Messages, cached chat, project links, archive entry and project chunks go with it.
    await deleteSessionsCompletely(user._id, [sessionId]);

    res
      .status(StatusCodes.OK)
      .json({ message: "Session deleted successfully." });
  } catch (error) {
    console.log("Error while deleting the session", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not delete the session" });
  }
};

export const deleteAllSessionController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;

    let allSession = await findAllSessions({
      query: { userId: user._id, type: { $ne: "memorable" } },
      select: "_id",
    });

    if (allSession.length === 0) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Chat history is already cleared" });
    }

    await deleteSessionsCompletely(
      user._id,
      allSession.map((s) => s._id)
    );

    res
      .status(StatusCodes.OK)
      .json({ message: "Session deleted successfully." });
  } catch (error) {
    console.log("Error while deleting the session", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not delete the sessions" });
  }
};

export const getAllArchivedSessionsController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "User not authenticated" });
    }

    const { page, limit } = readPaging(req);

    let archivedSessions = await findArchive({
      query: { userId: user._id },
      populate: [
        {
          path: "sessionId",
          select: "title type newsId gptId isWebSearch createdAt userId",
        },
      ],
    });

    if (!archivedSessions) {
      return res.status(StatusCodes.OK).json({
        data: [],
        message: "Archived sessions fetched successfully.",
      });
    }
    // Newest first; entries for deleted or someone else's sessions are left out.
    let paginationData: any = [...archivedSessions.sessionId]
      .reverse()
      .filter((s: any) => s && String(s.userId) === String(user._id));
    if (limit > 0) {
      paginationData = paginationData.slice((page - 1) * limit, page * limit);
    }
    paginationData = paginationData.map((s: any) => {
      const { userId, ...rest } = s;
      return rest;
    });

    await attachNewsData(paginationData, req.header("Authorization"));

    res.status(StatusCodes.OK).json({
      data: paginationData,
      message: "Archived sessions fetched successfully.",
    });
  } catch (error) {
    console.log("Error while fetching archived sessions", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not load archived sessions" });
  }
};

export const addOnArchivedController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "User not authenticated" });
    }
    let { sessionId } = req.params as any;

    const session = isObjectId(sessionId)
      ? await findSession({ query: { _id: sessionId, userId: user._id } })
      : null;
    if (!session) {
      return res.status(StatusCodes.NOT_FOUND).json({ error: "Session not found" });
    }

    // One archive document per user, no duplicate entries (atomic, so parallel requests can't race).
    await ArchiveModel.updateOne(
      { userId: user._id },
      { $addToSet: { sessionId: session._id } },
      { upsert: true }
    );

    res
      .status(StatusCodes.CREATED)
      .json({ message: "Session archived successfully." });
  } catch (error) {
    console.log("Error while archiving session", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not archive the session" });
  }
};

export const removeFromArchivedController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "User not authenticated" });
    }
    let { sessionId } = req.params as any;
    if (!isObjectId(sessionId)) {
      return res.status(StatusCodes.NOT_FOUND).json({ error: "Session not found" });
    }

    let checkArchive = await findArchive({ query: { userId: user._id } });
    if (!checkArchive) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Archive not found" });
    }

    await updateArchive({
      query: { userId: user._id },
      update: { $pull: { sessionId: sessionId } },
    });

    res
      .status(StatusCodes.CREATED)
      .json({ message: "Session removed from archive successfully." });
  } catch (error) {
    console.log("Error while removing session from archive", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not update the archive" });
  }
};

export const searchSessionsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const { page, limit } = readPaging(req);

    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "User not authenticated" });
    }

    const words = searchWords(req.query.q);
    if (words.length === 0) {
      return res.status(StatusCodes.OK).json({ data: [], message: "Sessions fetched successfully." });
    }
    const patterns = words.map((word) => new RegExp(escapeRegExp(word), "i"));

    const archiveSessions = await findArchive({ query: { userId: user._id } });

    const sessions = await findAllSessions({
      query: {
        ...(archiveSessions && archiveSessions.sessionId.length > 0
          ? { _id: { $nin: archiveSessions.sessionId } }
          : {}),
        userId: user._id,
        type: { $ne: "memorable" },
        isTempChat: { $ne: true },
        $or: [{ title: { $in: patterns } }, { description: { $in: patterns } }],
      },

      page,
      limit: limit || 100,
    });

    res.status(StatusCodes.OK).json({
      data: sessions,
      message: "Sessions fetched successfully.",
    });
  } catch (error) {
    console.log("Error while searching sessions", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not search sessions" });
  }
};

export const searchArchivedSessionsController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    const { page, limit } = readPaging(req);

    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "User not authenticated" });
    }

    const words = searchWords(req.query.q);
    const archiveSessions = await findArchive({ query: { userId: user._id } });
    if (!archiveSessions || words.length === 0) {
      return res.status(StatusCodes.OK).json({
        data: [],
        message: "Sessions fetched successfully.",
      });
    }
    const patterns = words.map((word) => new RegExp(escapeRegExp(word), "i"));

    const sessions = await findAllSessions({
      query: {
        userId: user._id,
        _id: { $in: archiveSessions.sessionId },
        type: { $ne: "memorable" },
        $or: [{ title: { $in: patterns } }, { description: { $in: patterns } }],
      },
      select: "title type newsId gptId isWebSearch createdAt",
      page,
      limit: limit || 100,
    });

    await attachNewsData(sessions, req.header("Authorization"));

    res.status(StatusCodes.OK).json({
      data: sessions,
      message: "Sessions fetched successfully.",
    });
  } catch (error) {
    console.log("Error while searching sessions", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Could not search sessions" });
  }
};
