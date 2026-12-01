import { Response } from "express";
import { Request } from "../../types/request.types";
import { StatusCodes } from "http-status-codes";
import {
  createProject,
  findAllProjects,
  deleteProject,
  findProject,
  updateProject,
  countProjects,
} from "../../services/project.service";
import { deleteAllSessions } from "../../services/session.service";
import { deleteAllMessages } from "../../services/message.service";
import {
  storeEmbeddingChunksAndText,
  storeEmbeddingChunksForPDF,
} from "../../utility/RAG.system";
import { deleteAllEmbeddingChunks } from "../../services/embeddingChunk.service";
import axios from "axios";
import {
  deleteChunksByPdfUrl,
  deleteChunksByProject,
  deleteChunksBySessionId,
} from "../../services/PG.service";
import { deleteAllImages } from "../../services/image.service";

export const createProjectController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    // console.log(user);

    let payload = req.body;

    let checkProject = await findProject({
      query: { title: payload.title, userId: user._id },
    });
    if (checkProject) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "A project with this title already exists." });
    }

    let totalProject = await countProjects({ query: { userId: user._id } });

    if (totalProject >= 5) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({
          message: "Project limit reached. Delete one to create a new project.",
        });
    }

    const project = await createProject({ ...payload, userId: user._id });
    res
      .status(StatusCodes.CREATED)
      .json({ data: project, message: "Project created successfully" });
  } catch (error) {
    console.log("Error while creating Project", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: error.message });
  }
};

export const getAllProjectsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 0;

    const projects = await findAllProjects({
      query: { userId: user._id },
      populate: [
        {
          path: "sessionIds",
          select: "title type newsId gptId createdAt isWebSearch",
        },
      ],
      page,
      limit,
    });
    for (const p of projects) {
      for (const s of p.sessionIds) {
        //@ts-ignore
        if (s.newsId == null || !s.newsId) {
          continue;
        }
        let fetchNews = await axios.get(
          //@ts-ignore
          `http://localhost:5005/news/details/${s.newsId}`,
          {
            headers: {
              Authorization: req.header("Authorization"),
            },
          }
        );
        console.log(fetchNews.data);

        //@ts-ignore
        delete s.newsId;
        //@ts-ignore
        s.newsData = {
          _id: fetchNews.data.data._id,
          title: fetchNews.data.data.title,
        };
      }
    }
    projects.map((m) => {
      return { ...m, sessionIds: m.sessionIds.reverse() };
    });
    res
      .status(StatusCodes.OK)
      .json({ data: projects, message: "Projects fetched successfully" });
  } catch (error) {
    console.log("Error while fetching all Projects", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: error.message });
  }
};

export const updateProjectController = async (req: Request, res: Response) => {
  const projectId = req.params.projectId;
  let payload = req.body;
  try {
    const user = req.authUser;
    const checkProject = await findProject({
      query: { _id: projectId, userId: user._id },
    });
    if (!checkProject) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Project not found" });
    }
    if (payload.pdf_url && payload.pdf_url.length <= 0) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "Media not found" });
    }

    const alreadyExists = checkProject.sessionIds
      .map(String)
      .includes(payload.sessionIds);

    if (alreadyExists) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "Session already exists in the project" });
    }

    if (
      payload.pdf_url &&
      checkProject.pdf_urls.length + payload.pdf_url.length > 5
    ) {
      await deleteAllImages({ query: { url: { $in: payload.pdf_url } } });
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "Maximum of 5 Media allowed per project" });
    }

    const project = await updateProject({
      query: { _id: projectId },
      update: {
        ...(payload.title ? { title: payload.title } : {}),
        ...(payload.svg ? { svg: payload.svg } : {}),
        ...(payload.svgColour ? { svgColour: payload.svgColour } : {}),
        ...(payload.sessionIds
          ? { $push: { sessionIds: payload.sessionIds } }
          : {}),
        ...(payload.pdf_url ? { $push: { pdf_urls: payload.pdf_url } } : {}),
      },
    });

    res
      .status(StatusCodes.OK)
      .json({ data: project, message: "Project updated successfully" });

    if (payload.sessionIds) {
      await storeEmbeddingChunksAndText({
        projectId,
        sessionId: payload.sessionIds,
      });
    }

    if (payload.pdf_url) {
      for (const e of payload.pdf_url) {
        await storeEmbeddingChunksForPDF({
          projectId,
          pdf_url: `${process.env.BASE_URL}/${e}`,
        });
      }
    }
    return;
  } catch (error) {
    console.log("Error while updating Project", error);
    await updateProject({
      query: { _id: projectId },
      update: {
        ...(payload.sessionIds
          ? { $pull: { sessionIds: payload.sessionIds } }
          : {}),
        ...(payload.pdf_url ? { $pull: { pdf_urls: payload.pdf_url } } : {}),
      },
    });
    for (const pdf_url of payload.pdf_url) {
      await deleteChunksByPdfUrl({ pdfUrl: pdf_url });
    }

    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: error.message });
  }
};

export const deleteProjectController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const projectId = req.params.projectId;
    const checkProject = await findProject({
      query: { _id: projectId, userId: user._id },
    });
    if (!checkProject) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Project not found" });
    }

    await deleteAllMessages({
      query: { sessionId: { $in: checkProject.sessionIds } },
    });
    await deleteAllSessions({
      query: { _id: { $in: checkProject.sessionIds } },
    });
    await deleteProject({ query: { _id: projectId } });

    await deleteChunksByProject({ projectId });
    res
      .status(StatusCodes.OK)
      .json({ message: "Project deleted successfully" });
  } catch (error) {
    console.log("Error while deleting Project", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: error.message });
  }
};

export const addSessionsToProjectController = async (
  req: Request,
  res: Response
) => {
  const projectId = req.params.projectId;
  const { sessionIds } = req.body;
  try {
    const user = req.authUser;

    const project = await findProject({
      query: { _id: projectId, userId: user._id },
    });

    if (!project) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ mesage: "Project not found" });
    }

    if (project.sessionIds.length + 1 > 5) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message:
          "You’ve reached the limit of 5 chats. Please delete an existing chat to continue",
      });
    }

    const alreadyExists = project.sessionIds.map(String).includes(sessionIds);

    if (alreadyExists) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "Session already exists in the project" });
    }

    await updateProject({
      query: { _id: projectId },
      update: { $push: { sessionIds: sessionIds } },
    });

    res.status(StatusCodes.OK).json({ message: "Sessions added successfully" });
    await storeEmbeddingChunksAndText({ projectId, sessionId: sessionIds });
  } catch (error) {
    console.log("Error while adding sessions to Project", error);

    await updateProject({
      query: { _id: projectId },
      update: { $pull: { sessionIds: sessionIds } },
    });

    await deleteChunksBySessionId({ sessionId: sessionIds });
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: error.message });
  }
};

export const removeSessionsToProjectController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    const projectId = req.params.projectId;
    const { sessionIds } = req.body;

    const project = await findProject({
      query: { _id: projectId, userId: user._id },
    });

    if (!project) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Project not found" });
    }

    await updateProject({
      query: { _id: projectId },
      update: { $pull: { sessionIds: sessionIds } },
    });

    await deleteChunksBySessionId({ sessionId: sessionIds });

    res
      .status(StatusCodes.OK)
      .json({ message: "Sessions remove successfully" });
  } catch (error) {
    console.log("Error while adding sessions to Project", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: error.message });
  }
};

export const removePdfToProjectController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    const projectId = req.params.projectId;
    const { pdf_url } = req.body;

    const project = await findProject({
      query: { _id: projectId, userId: user._id },
    });

    if (!project) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Project not found" });
    }

    await updateProject({
      query: { _id: projectId },
      update: { $pull: { pdf_urls: pdf_url } },
    });

    // await deleteAllEmbeddingChunks({ query: { pdf_url: pdf_url } });

    await deleteChunksByPdfUrl({ pdfUrl: pdf_url });

    res
      .status(StatusCodes.OK)
      .json({ message: "Sessions remove successfully" });
  } catch (error) {
    console.log("Error while adding sessions to Project", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: error.message });
  }
};
