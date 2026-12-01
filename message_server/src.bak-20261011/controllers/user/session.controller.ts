import { Response } from "express";
import { Request } from "../../types/request.types";
import { StatusCodes } from "http-status-codes";
import {
  createSession,
  findAllSessions,
  deleteSession,
  findSession,
  updateSession,
} from "../../services/session.service";
import {
  distinctProjectData,
  findProject,
  updateProject,
} from "../../services/project.service";
import { deleteMessage } from "../../services/message.service";
import {
  createArchive,
  findArchive,
  updateArchive,
} from "../../services/archive.service";
import axios from "axios";

export const createSessionController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    // console.log(user);

    let payload = req.body;
    const session = await createSession({ ...payload, userId: user._id });
    res.status(StatusCodes.CREATED).json(session);
  } catch (error) {
    console.log("Error while creating session", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const getAllSessionsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    let allIds = await distinctProjectData({
      query: { userId: user._id },
      distinct: "sessionIds",
    });

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 0;

    let archive = await findArchive({ query: { userId: user._id } });
    const sessions = await findAllSessions({
      query: {
        _id: { $nin: [...allIds, ...(archive ? archive.sessionId : [])] },
        userId: user._id,
        type: { $ne: "memorable" },
      },
      // populate: [{ path: "newsId", select: "title" }],
      page,
      limit,
    });
    for (const s of sessions) {
      if (s.newsId == null || !s.newsId) {
        continue;
      }
      let fetchNews = await axios.get(
        `http://localhost:5005/news/details/${s.newsId}`,
        {
          headers: {
            Authorization: req.header("Authorization"),
          },
        }
      );
      console.log(fetchNews.data);

      delete s.newsId;
      //@ts-ignore
      s.newsData = {
        _id: fetchNews.data.data._id,
        title: fetchNews.data.data.title,
      };
    }
    res.status(StatusCodes.OK).json(sessions);
  } catch (error) {
    console.log("Error while fetching all sessions", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const updateSessionController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const sessionId = req.params.sessionId;

    const checkSession = await findSession({
      query: { _id: sessionId, userId: user._id },
    });

    if (!checkSession) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Session not found" });
    }

    let payload = req.body;

    const session = await updateSession({
      query: { _id: sessionId, userId: user._id },
      update: payload,
    });
    res.status(StatusCodes.OK).json(session);
  } catch (error) {
    console.log("Error while updating the session", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const deleteSessionController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const sessionId = req.params.sessionId;

    const checkSession = await findSession({
      query: { _id: sessionId, userId: user._id },
    });
    if (!checkSession) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Session not found" });
    }

    await deleteMessage({ query: { senderId: sessionId } });
    await deleteSession({
      query: { _id: sessionId, userId: user._id },
    });

    res
      .status(StatusCodes.OK)
      .json({ message: "Session deleted successfully." });

    let checkProject = await findProject({ query: { sessionIds: sessionId } });
    if (checkProject) {
      await updateProject({
        query: { _id: checkProject._id },
        update: { $pull: { sessionIds: sessionId } },
      });
    }
  } catch (error) {
    console.log("Error while deleting the session", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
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
    });

    if (allSession.length === 0) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Chat history is already cleared" });
    }

    for (const session of allSession) {
      await deleteMessage({ query: { senderId: session._id } });
      await deleteSession({
        query: { _id: session._id, userId: user._id },
      });

      let checkProject = await findProject({
        query: { sessionIds: session._id },
      });

      if (checkProject) {
        await updateProject({
          query: { _id: checkProject._id },
          update: { $pull: { sessionIds: session._id } },
        });
      }
    }

    res
      .status(StatusCodes.OK)
      .json({ message: "Session deleted successfully." });
  } catch (error) {
    console.log("Error while deleting the session", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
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

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 0;

    let archivedSessions = await findArchive({
      query: { userId: user._id },
      populate: [
        {
          path: "sessionId",
          select: "title type newsId gptId isWebSearch createdAt",
        },
      ],
    });

    if (!archivedSessions) {
      return res.status(StatusCodes.OK).json({
        data: [],
        message: "Archived sessions fetched successfully.",
      });
    }
    let paginationData: any = archivedSessions.sessionId.reverse();
    if (limit > 0) {
      paginationData = archivedSessions.sessionId.slice(
        (page - 1) * limit,
        page * limit
      );
    }

    for (const s of paginationData) {
      if (s.newsId == null || !s.newsId) {
        continue;
      }
      let fetchNews = await axios.get(
        `http://localhost:5005/news/details/${s.newsId}`,
        {
          headers: {
            Authorization: req.header("Authorization"),
          },
        }
      );
      console.log(fetchNews.data);

      delete s.newsId;
      //@ts-ignore
      s.newsData = {
        _id: fetchNews.data.data._id,
        title: fetchNews.data.data.title,
      };
    }

    res.status(StatusCodes.OK).json({
      data: paginationData,
      message: "Archived sessions fetched successfully.",
    });
  } catch (error) {
    console.log("Error while fetching archived sessions", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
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

    let checkArchive = await findArchive({ query: { userId: user._id } });
    if (checkArchive) {
      await updateArchive({
        query: { userId: user._id },
        update: { $push: { sessionId: sessionId } },
      });
    } else {
      await createArchive({ userId: user._id, sessionId: [sessionId] });
    }

    res
      .status(StatusCodes.CREATED)
      .json({ message: "Session archived successfully." });
  } catch (error) {
    console.log("Error while creating session", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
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
    console.log("Error while creating session", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const searchSessionsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const searchText = req.query.q as string;

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 0;

    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "User not authenticated" });
    }

    function escapeRegExp(str: string) {
      return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // Escapes special characters
    }

    const words = searchText.split(" ");

    const archiveSessions = await findArchive({ query: { userId: user._id } });

    const sessions = await findAllSessions({
      query: {
        ...(archiveSessions && archiveSessions.sessionId.length > 0
          ? { _id: { $nin: archiveSessions.sessionId } }
          : {}),
        userId: user._id,
        type: { $ne: "memorable" },
        $or: [
          // { title: { $regex: searchText, $options: "i" } },
          // { description: { $regex: searchText, $options: "i" } },
          {
            title: {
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

      page,
      limit,
    });

    res.status(StatusCodes.OK).json({
      data: sessions,
      message: "Sessions fetched successfully.",
    });
  } catch (error) {
    console.log("Error while searching sessions", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const searchArchivedSessionsController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    const searchText = req.query.q as string;

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 0;

    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "User not authenticated" });
    }

    function escapeRegExp(str: string) {
      return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // Escapes special characters
    }

    const words = searchText.split(" ");

    const archiveSessions = await findArchive({ query: { userId: user._id } });
    if (!archiveSessions) {
      return res.status(StatusCodes.OK).json({
        data: [],
        message: "Sessions fetched successfully.",
      });
    }

    const sessions = await findAllSessions({
      query: {
        userId: user._id,
        _id: { $in: archiveSessions.sessionId },
        type: { $ne: "memorable" },
        $or: [
          // { title: { $regex: searchText, $options: "i" } },
          // { description: { $regex: searchText, $options: "i" } },
          {
            title: {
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
      select: "title type newsId gptId isWebSearch createdAt",
      page,
      limit,
    });

    for (const s of sessions) {
      if (s.newsId == null || !s.newsId) {
        continue;
      }
      let fetchNews = await axios.get(
        `http://localhost:5005/news/details/${s.newsId}`,
        {
          headers: {
            Authorization: req.header("Authorization"),
          },
        }
      );
      console.log(fetchNews.data);

      delete s.newsId;
      //@ts-ignore
      s.newsData = {
        _id: fetchNews.data.data._id,
        title: fetchNews.data.data.title,
      };
    }

    res.status(StatusCodes.OK).json({
      data: sessions,
      message: "Sessions fetched successfully.",
    });
  } catch (error) {
    console.log("Error while searching sessions", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};
