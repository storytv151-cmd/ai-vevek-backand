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
import {
  storeEmbeddingChunksAndText,
  storeEmbeddingChunksForPDF,
} from "../../utility/RAG.system";
import axios from "axios";
import {
  deleteChunksByPdfUrl,
  deleteChunksByProject,
  deleteChunksBySessionId,
} from "../../services/PG.service";
import { deleteAllImages } from "../../services/image.service";
import { deleteSessionsCompletely, ownedSessionIds } from "../../utility/sessionCleanup";

const MAX_PROJECTS = 5;
const MAX_SESSIONS_PER_PROJECT = 5;
const MAX_MEDIA_PER_PROJECT = 5;

const isObjectId = (v: any) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const asStringList = (v: any): string[] =>
  (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]).filter((x) => typeof x === "string" && x.trim() !== "");
const pickText = (v: any) =>
  typeof v === "number" ? String(v) : typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
// null, "" and [] mean "not provided" (clients send the whole form when only renaming).
const isAbsent = (v: any) => v == null || v === "" || (Array.isArray(v) && v.length === 0);

export const createProjectController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const title = pickText(req.body.title);
    const svg = pickText(req.body.svg);
    const svgColour = pickText(req.body.svgColour);
    if (!title || !svg || !svgColour) {
      return res.status(StatusCodes.BAD_REQUEST).json({ message: "title, svg and svgColour are required" });
    }

    let checkProject = await findProject({
      query: { title, userId: user._id },
    });
    if (checkProject) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "A project with this title already exists." });
    }

    let totalProject = await countProjects({ query: { userId: user._id } });

    if (totalProject >= MAX_PROJECTS) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({
          message: "Project limit reached. Delete one to create a new project.",
        });
    }

    // Only the user's own chats can be attached.
    const sessionIds = (await ownedSessionIds(user._id, req.body.sessionIds)).slice(0, MAX_SESSIONS_PER_PROJECT);
    const pdfUrls = [...new Set(asStringList(req.body.pdf_urls ?? req.body.pdf_url))].slice(0, MAX_MEDIA_PER_PROJECT);

    const project = await createProject({ title, svg, svgColour, sessionIds, pdf_urls: pdfUrls, userId: user._id } as any);
    res
      .status(StatusCodes.CREATED)
      .json({ data: project, message: "Project created successfully" });

    // Chats and files given at creation become project knowledge too (only updates used to do this).
    const projectId = String(project._id);
    for (const sessionId of sessionIds) {
      await storeEmbeddingChunksAndText({ projectId, sessionId, userId: String(user._id) }).catch((error) =>
        console.log("Could not add a chat to the project knowledge:", error?.message)
      );
    }
    for (const e of pdfUrls) {
      await storeEmbeddingChunksForPDF({ projectId, pdf_url: `${process.env.BASE_URL}/${e}` }).catch((error) =>
        console.log("Could not add a file to the project knowledge:", error?.message)
      );
    }
  } catch (error) {
    console.log("Error while creating Project", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Could not create the project" });
  }
};

export const getAllProjectsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;

    const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
    const limit = Math.min(Math.max(0, Math.floor(Number(req.query.limit)) || 0), 100);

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
        try {
          let fetchNews = await axios.get(
            //@ts-ignore
            `http://localhost:5005/news/details/${s.newsId}`,
            {
              headers: {
                Authorization: req.header("Authorization"),
              },
              timeout: 10000,
            }
          );
          if (fetchNews.data?.data) {
            //@ts-ignore
            delete s.newsId;
            //@ts-ignore
            s.newsData = {
              _id: fetchNews.data.data._id,
              title: fetchNews.data.data.title,
            };
          }
        } catch (error) {
          //@ts-ignore
          console.log("Could not load news", String(s.newsId), error?.message);
        }
      }
    }
    res
      .status(StatusCodes.OK)
      .json({ data: projects, message: "Projects fetched successfully" });
  } catch (error) {
    console.log("Error while fetching all Projects", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Could not load projects" });
  }
};

export const updateProjectController = async (req: Request, res: Response) => {
  const projectId = req.params.projectId;
  const user = req.authUser;
  const payload = req.body || {};
  let pdfUrls = [...new Set(asStringList(payload.pdf_url))];
  let addedSessionIds: string[] = [];
  let addedPdfUrls: string[] = [];
  try {
    if (!isObjectId(projectId)) {
      return res.status(StatusCodes.NOT_FOUND).json({ message: "Project not found" });
    }
    const checkProject = await findProject({
      query: { _id: projectId, userId: user._id },
    });
    if (!checkProject) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Project not found" });
    }
    if (!isAbsent(payload.pdf_url) && pdfUrls.length <= 0) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "Media not found" });
    }

    const title = pickText(payload.title);
    if (title && title !== checkProject.title) {
      const duplicate = await findProject({ query: { title, userId: user._id, _id: { $ne: checkProject._id } } });
      if (duplicate) {
        return res.status(StatusCodes.BAD_REQUEST).json({ message: "A project with this title already exists." });
      }
    }

    if (!isAbsent(payload.sessionIds)) {
      const existing = checkProject.sessionIds.map(String);
      // The app re-sends the project's current chats (sometimes as populated objects) with every update,
      // e.g. a rename: only chats not in the project yet are additions.
      const requested = (Array.isArray(payload.sessionIds) ? payload.sessionIds : [payload.sessionIds])
        .map((s: any) => String(s && typeof s === "object" ? s._id : s ?? ""))
        .filter((id: string) => id !== "" && !existing.includes(id));
      const owned = requested.length > 0 ? await ownedSessionIds(user._id, requested) : [];
      if (requested.length > 0 && owned.length === 0) {
        return res.status(StatusCodes.NOT_FOUND).json({ message: "Session not found" });
      }
      if (existing.length + owned.length > MAX_SESSIONS_PER_PROJECT) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          message: "You’ve reached the limit of 5 chats. Please delete an existing chat to continue",
        });
      }
      addedSessionIds = owned;
    }

    // Files already in the project are not added (or counted, or deleted) again.
    pdfUrls = pdfUrls.filter((u) => !(checkProject.pdf_urls || []).includes(u));
    if (pdfUrls.length > 0 && (checkProject.pdf_urls?.length || 0) + pdfUrls.length > MAX_MEDIA_PER_PROJECT) {
      // The uploads can't be attached: remove the user's own image records for them.
      await deleteAllImages({ query: { url: { $in: pdfUrls }, user: user._id } });
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "Maximum of 5 Media allowed per project" });
    }
    addedPdfUrls = pdfUrls;

    const project = await updateProject({
      query: { _id: projectId, userId: user._id },
      update: {
        ...(title ? { title } : {}),
        ...(pickText(payload.svg) ? { svg: pickText(payload.svg) } : {}),
        ...(pickText(payload.svgColour) ? { svgColour: pickText(payload.svgColour) } : {}),
        ...(addedSessionIds.length || addedPdfUrls.length
          ? {
              $addToSet: {
                ...(addedSessionIds.length ? { sessionIds: { $each: addedSessionIds } } : {}),
                ...(addedPdfUrls.length ? { pdf_urls: { $each: addedPdfUrls } } : {}),
              },
            }
          : {}),
      } as any,
    });

    res
      .status(StatusCodes.OK)
      .json({ data: project, message: "Project updated successfully" });

    // Knowledge is built after answering (it can take a while); on failure the additions are rolled back.
    for (const sessionId of addedSessionIds) {
      await storeEmbeddingChunksAndText({ projectId, sessionId, userId: String(user._id) });
    }
    for (const e of addedPdfUrls) {
      await storeEmbeddingChunksForPDF({
        projectId,
        pdf_url: `${process.env.BASE_URL}/${e}`,
      });
    }
  } catch (error) {
    console.log("Error while updating Project", error?.message);
    try {
      if (isObjectId(projectId) && (addedSessionIds.length || addedPdfUrls.length)) {
        await updateProject({
          query: { _id: projectId, userId: user._id },
          update: {
            $pull: {
              ...(addedSessionIds.length ? { sessionIds: { $in: addedSessionIds } } : {}),
              ...(addedPdfUrls.length ? { pdf_urls: { $in: addedPdfUrls } } : {}),
            },
          } as any,
        });
        for (const sessionId of addedSessionIds) {
          await deleteChunksBySessionId({ sessionId, projectId });
        }
        for (const pdfUrl of addedPdfUrls) {
          await deleteChunksByPdfUrl({ pdfUrl, projectId });
        }
      }
    } catch (rollbackError) {
      console.log("Rollback after failed project update failed:", rollbackError?.message);
    }
    if (!res.headersSent) {
      res
        .status(StatusCodes.INTERNAL_SERVER_ERROR)
        .json({ message: "Could not update the project" });
    }
  }
};

export const deleteProjectController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const projectId = req.params.projectId;
    if (!isObjectId(projectId)) {
      return res.status(StatusCodes.NOT_FOUND).json({ message: "Project not found" });
    }
    const checkProject = await findProject({
      query: { _id: projectId, userId: user._id },
    });
    if (!checkProject) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Project not found" });
    }

    // Deletes the project's chats (only ones the user owns) with their messages and caches.
    await deleteSessionsCompletely(user._id, checkProject.sessionIds);
    await deleteProject({ query: { _id: projectId, userId: user._id } });

    await deleteChunksByProject({ projectId });
    res
      .status(StatusCodes.OK)
      .json({ message: "Project deleted successfully" });
  } catch (error) {
    console.log("Error while deleting Project", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Could not delete the project" });
  }
};

export const addSessionsToProjectController = async (
  req: Request,
  res: Response
) => {
  const projectId = req.params.projectId;
  const user = req.authUser;
  let added: string[] = [];
  try {
    if (!isObjectId(projectId)) {
      return res.status(StatusCodes.NOT_FOUND).json({ message: "Project not found" });
    }
    const project = await findProject({
      query: { _id: projectId, userId: user._id },
    });

    if (!project) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Project not found" });
    }

    const owned = await ownedSessionIds(user._id, req.body.sessionIds);
    if (owned.length === 0) {
      return res.status(StatusCodes.NOT_FOUND).json({ message: "Session not found" });
    }

    const existing = project.sessionIds.map(String);
    if (owned.some((id) => existing.includes(id))) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "Session already exists in the project" });
    }

    if (existing.length + owned.length > MAX_SESSIONS_PER_PROJECT) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message:
          "You’ve reached the limit of 5 chats. Please delete an existing chat to continue",
      });
    }

    await updateProject({
      query: { _id: projectId, userId: user._id },
      update: { $addToSet: { sessionIds: { $each: owned } } } as any,
    });
    added = owned;

    res.status(StatusCodes.OK).json({ message: "Sessions added successfully" });
    for (const sessionId of owned) {
      await storeEmbeddingChunksAndText({ projectId, sessionId, userId: String(user._id) });
    }
  } catch (error) {
    console.log("Error while adding sessions to Project", error?.message);
    try {
      if (added.length) {
        await updateProject({
          query: { _id: projectId, userId: user._id },
          update: { $pull: { sessionIds: { $in: added } } } as any,
        });
        for (const sessionId of added) {
          await deleteChunksBySessionId({ sessionId, projectId });
        }
      }
    } catch (rollbackError) {
      console.log("Rollback after failed add-sessions failed:", rollbackError?.message);
    }
    if (!res.headersSent) {
      res
        .status(StatusCodes.INTERNAL_SERVER_ERROR)
        .json({ message: "Could not add the chat to the project" });
    }
  }
};

export const removeSessionsToProjectController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    const projectId = req.params.projectId;
    if (!isObjectId(projectId)) {
      return res.status(StatusCodes.NOT_FOUND).json({ message: "Project not found" });
    }
    const sessionIds = asStringList(req.body.sessionIds).filter(isObjectId);

    const project = await findProject({
      query: { _id: projectId, userId: user._id },
    });

    if (!project) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Project not found" });
    }

    // Only sessions that are actually in this project.
    const inProject = sessionIds.filter((id) => project.sessionIds.map(String).includes(id));
    if (inProject.length) {
      await updateProject({
        query: { _id: projectId, userId: user._id },
        update: { $pull: { sessionIds: { $in: inProject } } } as any,
      });
      for (const sessionId of inProject) {
        await deleteChunksBySessionId({ sessionId, projectId });
      }
    }

    res
      .status(StatusCodes.OK)
      .json({ message: "Sessions remove successfully" });
  } catch (error) {
    console.log("Error while removing sessions from Project", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Could not remove the chat from the project" });
  }
};

export const removePdfToProjectController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    const projectId = req.params.projectId;
    const pdfUrls = asStringList(req.body.pdf_url);
    if (!isObjectId(projectId)) {
      return res.status(StatusCodes.NOT_FOUND).json({ message: "Project not found" });
    }

    const project = await findProject({
      query: { _id: projectId, userId: user._id },
    });

    if (!project) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Project not found" });
    }

    // Only media that belong to this project.
    const inProject = pdfUrls.filter((u) => (project.pdf_urls || []).includes(u));
    if (inProject.length) {
      await updateProject({
        query: { _id: projectId, userId: user._id },
        update: { $pull: { pdf_urls: { $in: inProject } } } as any,
      });
      for (const pdfUrl of inProject) {
        await deleteChunksByPdfUrl({ pdfUrl, projectId });
      }
    }

    res
      .status(StatusCodes.OK)
      .json({ message: "Sessions remove successfully" });
  } catch (error) {
    console.log("Error while removing media from Project", error?.message);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Could not remove the media" });
  }
};
