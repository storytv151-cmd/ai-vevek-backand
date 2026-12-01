import { Response } from "express";
import { Request } from "../types/request.types";
import { StatusCodes } from "http-status-codes";
import { DateTime } from "luxon";
import {
  createMemorable,
  findAllMemorables,
  deleteMemorable,
  updateMemorable,
  findMemorable,
  countMemorables,
} from "../services/memorable.service";
import { redisClient, redisClientDuplicate } from "../utility/startServer";
import {
  createTodo,
  findAllTodos,
  findTodo,
  deleteTodo,
  updateTodo,
  updateManyTodo,
  bulkOparation,
  countTodos,
  deleteAllTodos,
} from "../services/todo.service";
import { getDateFilter } from "../utility/dateFilter";
import axios from "axios";
import { setMemoryTimeOnRedis } from "../services/redis.service";

export const createMemoryController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;

    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const payload = req.body;

    // Optimization 1: Only fetch data when AI call is needed
    // Quick check first
    const needsContext = /\b(list|my|show|all|today|tomorrow)\b/i.test(
      payload.message
    );

    let contextData = "";
    if (needsContext) {
      const [allTodoData, allReminderData] = await Promise.all([
        findAllTodos({ query: { userId: user._id }, limit: 10 }), // Limit results
        findAllMemorables({ query: { userId: user._id }, limit: 10 }),
      ]);

      // Optimization 2: Send minimal context (not full objects)
      const todoSummary = allTodoData
        .map((t) => `title:${t.title}` + `list:${t.description}`)
        .join(", ");
      const reminderSummary = allReminderData
        .map((r) => `${r.content} at ${r.utcTime}`)
        .join(", ");

      contextData = `------Todos: ${todoSummary}. Reminders: ${reminderSummary}`;
    }

    // Publish to message server
    await redisClient.publish(
      "send-message-to-message-server",
      JSON.stringify({
        userId: user._id,
        message: payload.message,
        previousHistoy: contextData,
        time: payload.time,
      })
    );

    // Wait for response
    const response = await new Promise<any>((resolve, reject) => {
      const channel = "receive-message-from-message-server";

      const handler = (message: string) => {
        try {
          const parsed = JSON.parse(message);
          redisClientDuplicate.unsubscribe(channel).catch(console.error);
          resolve(parsed);
        } catch (err) {
          reject(err);
        }
      };

      redisClientDuplicate.subscribe(channel, handler).catch(reject);

      setTimeout(() => {
        redisClientDuplicate.unsubscribe(channel).catch(console.error);
        reject(new Error("Message server timeout"));
      }, 30000);
    });

    // Optimization 3: Batch limit updates
    if (user.memorableLimit < 3) {
      // Don't await - fire and forget
      redisClient
        .publish(
          `memorable-limit-increese`,
          JSON.stringify({ userId: user._id.toString() })
        )
        .catch(console.error);
    }

    // FIXED LOGIC: Handle response types correctly
    // 1. If it's just a casual response (no action), return early
    // 2. If it's a todo with title OR reminder that needs action, continue

    console.log(response, "res------------");

    const isCasualChat =
      response.isJustResponse === true &&
      !response.scheduleType &&
      !response.title;

    const isAskingForClarification =
      response.isJustResponse === true &&
      response.scheduleType === "reminder" &&
      !response.datetime;

    if (isCasualChat || isAskingForClarification) {
      return res.status(StatusCodes.OK).json({
        data: response.message,
        message: "Message sent successfully",
      });
    }

    // Validate datetime if schedule
    if (response.isSchedule && response.datetime) {
      const targetTime = DateTime.fromISO(response.datetime)
        .toJSDate()
        .getTime();
      const now = Date.now();
      const ttlSeconds = Math.floor((targetTime - now) / 1000);

      if (ttlSeconds <= 0) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          message: "Time already passed",
        });
      }
    }

    // Create reminder or todo
    if (response.scheduleType === "reminder" && response.datetime) {
      await createMemorable({
        userId: user._id,
        content: response.task,
        utcTime: response.datetime,
        category: response.category || "",
        type: response.type || { recurringType: "one-time", value: "daily" },
        expiryTime: response.datetime,
      });

      const key = `memory:${user._id.toString()}:${response.datetime}`;
      await setMemoryTimeOnRedis(key, response.datetime);
    } else if (response.scheduleType === "to-do" && response.title) {
      // Create todo even if isJustResponse is true

      let checkData = await findTodo({
        query: { userId: user._id, title: response.title },
      });
      if (checkData) {
        let finalData = [
          ...new Set([...checkData.description, ...response.description]),
        ];
        await updateTodo({
          query: { _id: checkData._id },
          update: { description: finalData },
        });
      } else {
        await createTodo({
          userId: user._id,
          title: response.title,
          description: Array.isArray(response.description)
            ? response.description
            : [],
          status: "pending",
        });
      }
    }

    return res.status(StatusCodes.OK).json({
      data: response.message,
      message: "Message sent successfully",
    });
  } catch (error) {
    console.error("Error creating memory:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to create memory" });
  }
};

// Optimization 4: Optional - Add rate limiting per user
const userRequestCache = new Map<string, number[]>();

export function checkRateLimit(
  userId: string,
  maxPerMinute: number = 10
): boolean {
  const now = Date.now();
  const userRequests = userRequestCache.get(userId) || [];

  // Remove requests older than 1 minute
  const recentRequests = userRequests.filter((time) => now - time < 60000);

  if (recentRequests.length >= maxPerMinute) {
    return false; // Rate limit exceeded
  }

  recentRequests.push(now);
  userRequestCache.set(userId, recentRequests);

  // Cleanup old entries
  if (userRequestCache.size > 1000) {
    const oldestAllowed = now - 60000;
    for (const [uid, times] of userRequestCache.entries()) {
      if (times.every((t) => t < oldestAllowed)) {
        userRequestCache.delete(uid);
      }
    }
  }

  return true;
}

export const getMessageOfmemoryController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;

    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const response = await axios.get(
      `http://localhost:${process.env.MESSAGE_PORT}/message/get-memory-message`,
      {
        headers: { Authorization: req.header("Authorization") },
      }
    );

    return res.status(response.status).json({
      data: response.data,
      message: "Message sent successfully",
    });
  } catch (error) {
    console.error("Error creating memory:", error);
    res.status(error?.status || 500).json({ error: "Failed to create memory" });
  }
};

// Manually create reminder - no AI, direct input
export const manuallyCreateReminderController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }
    const payload = req.body;

    let data = await createMemorable({
      userId: user._id,
      content: payload.message,
      utcTime: payload.utcTime,
      ...payload,
    });

    await redisClient.publish(
      "memorable-to-main-server",
      JSON.stringify({
        userId: user._id,
        utcTime: payload.utcTime,
      })
    );

    return res.status(StatusCodes.CREATED).json({
      data,
      message: "Memory created successfully",
    });
  } catch (error) {
    console.error("Error creating memory:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to create memory" });
  }
};

export const getDashbordDetailsController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const [
      totalReminders,
      activeReminders,
      recurringReminders,
      completedReminders,
    ] = await Promise.all([
      countMemorables({ query: { userId: user._id } }),
      countMemorables({ query: { userId: user._id, status: "active" } }),
      countMemorables({
        query: { userId: user._id, "type.recurringType": "recurring" },
      }),
      countMemorables({ query: { userId: user._id, status: "completed" } }),
    ]);

    res.status(StatusCodes.OK).json({
      data: {
        totalReminders,
        activeReminders,
        recurringReminders,
        completedReminders,
      },
      message: "Memory data fetched successfully",
    });
  } catch (error) {
    console.error("Error fetching memory data:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to fetch memory data" });
  }
};

export const getReminderDataByMonthController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }
    const { month, year } = req.params;

    const memories = await findAllMemorables({
      query: {
        userId: user._id,
        createdAt: {
          $gte: new Date(`${year}-${month}-01T00:00:00Z`),
          $lt: new Date(`${year}-${month}-01T00:00:00Z`).setMonth(
            new Date(`${year}-${month}-01T00:00:00Z`).getMonth() + 1
          ),
        },
      },
    });
    res.status(StatusCodes.OK).json({
      data: memories,
      message: "Memory data fetched successfully",
    });
  } catch (error) {
    console.error("Error fetching memory data:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to fetch memory data" });
  }
};

export const getAllReminderDataController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const filter = (req.query.filter as string) || "all";
    const sort = (req.query.sort as string) || "newest";

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;

    const memories = await findAllMemorables({
      query: {
        userId: user._id,
        ...(filter !== "all"
          ? { createdAt: { $gte: getDateFilter(filter) } }
          : {}),
      },
      ...(sort != "newest" ? { createdAt: 1 } : {}),
      page,
      limit,
    });
    res.status(StatusCodes.OK).json({
      data: memories,
      message: "All memory data fetched successfully",
    });
  } catch (error) {
    console.error("Error fetching all memory data:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to fetch all memory data" });
  }
};

export const searchReminderDataController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }
    const { query } = req.query as { query: string };

    function escapeRegExp(str: string) {
      return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // Escapes special characters
    }

    const words = query.split(" ");

    const memories = await findAllMemorables({
      query: {
        userId: user._id,
        $or: [
          {
            content: {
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

    res.status(StatusCodes.OK).json({
      data: memories,
      message: "Memory data fetched successfully",
    });
  } catch (error) {
    console.error("Error fetching memory data:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to fetch memory data" });
  }
};

export const deleteReminderController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }
    const { id } = req.params;

    const memory = await findMemorable({
      query: { _id: id, userId: user._id },
    });
    if (!memory) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Memory not found" });
    }

    await deleteMemorable({ query: { _id: id } });

    res.status(StatusCodes.OK).json({
      message: "Memory deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting memory:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to delete memory" });
  }
};

export const updateReminderController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const { id } = req.params;
    const payload = req.body;

    const memory = await findMemorable({
      query: { _id: id, userId: user._id },
    });

    if (!memory) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Memory not found" });
    }

    await updateMemorable({ query: { _id: id }, update: payload });

    res.status(StatusCodes.OK).json({
      message: "Memory updated successfully",
    });
  } catch (error) {
    console.error("Error updating memory:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to update memory" });
  }
};

// Manually create todo - no AI, direct input
export const manuallyCreateTodoController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const payload = req.body;

    let checkData = await findTodo({ query: { title: payload.title } });
    let data;
    if (checkData) {
      data = await updateTodo({
        query: { _id: checkData._id },
        update: { $push: { description: payload.description } },
      });
    } else {
      let count = await countTodos({ query: {} });

      data = await createTodo({
        userId: user._id,
        ...payload,
        sequence: count + 1,
      });
    }

    return res.status(StatusCodes.CREATED).json({
      data,
      message: "Todo created successfully",
    });
  } catch (error) {
    console.error("Error creating todo:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to create todo" });
  }
};

export const getTodosDataController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;

    const todos = await findAllTodos({
      query: {
        userId: user._id,
      },
      page,
      limit,
    });

    res.status(StatusCodes.OK).json({
      data: todos,
      message: "Todos fetched successfully",
    });
  } catch (error) {
    console.error("Error fetching todos:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to fetch todos" });
  }
};

export const updateTodoController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const { id } = req.params;
    const payload = req.body;

    const todo = await findTodo({ query: { _id: id, userId: user._id } });
    if (!todo) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Todo not found" });
    }

    await updateTodo({ query: { _id: id }, update: payload });

    res.status(StatusCodes.OK).json({
      message: "Todo updated successfully",
    });
  } catch (error) {
    console.error("Error updating todo:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to update todo" });
  }
};

export const updateTodoTitleController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const { oldTitle, title } = req.body;
    if (!oldTitle || !title) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ error: "oldTitle and title are required" });
    }

    const todo = await findAllTodos({
      query: { title: oldTitle, userId: user._id },
    });
    if (todo.length === 0) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Todo not found" });
    }

    await updateManyTodo({
      query: { title: oldTitle, userId: user._id },
      update: { title: title },
    });

    res.status(StatusCodes.OK).json({
      message: "Todo updated successfully",
    });
  } catch (error) {
    console.error("Error updating todo:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to update todo" });
  }
};

export const reorderTodoDescriptionController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const { id, description } = req.body;
    if (!id || !description || description.length < 1) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ error: "invalid data" });
    }

    const todo = await findTodo({
      query: { _id: id, userId: user._id },
    });
    if (!todo) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Todo not found" });
    }

    let data = await updateTodo({
      query: { _id: todo._id },
      update: { $set: { description } },
    });

    res.status(StatusCodes.OK).json({
      data,
      message: "Todo updated successfully",
    });
  } catch (error) {
    console.error("Error updating todo:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to update todo" });
  }
};

export const reorderTodoTitleController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const { ids } = req.body;
    if (ids || ids.length < 1) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ error: "ids are required" });
    }

    let bulkUpdate = ids.map((id, index) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { sequence: index + 1 } },
      },
    }));

    await bulkOparation(bulkUpdate);

    res.status(StatusCodes.OK).json({
      message: "Todo updated successfully",
    });
  } catch (error) {
    console.error("Error updating todo:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to update todo" });
  }
};

export const removeTodoDescriptionController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }
    console.log("userId:", user._id);

    const { id, description } = req.body;
    if (!description || !id) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ error: "description and id are required" });
    }

    const todo = await findTodo({
      query: { _id: id, userId: user._id },
    });
    console.log(todo);

    if (!todo) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Todo not found" });
    }

    await updateTodo({
      query: { _id: id },
      update: { $pull: { description: description } },
    });

    res.status(StatusCodes.OK).json({
      message: "Todo updated successfully",
    });
  } catch (error) {
    console.error("Error updating todo:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to update todo" });
  }
};

export const deleteTodoController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const { id } = req.params;
    const todo = await findTodo({ query: { _id: id, userId: user._id } });

    if (!todo) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Todo not found" });
    }

    await deleteTodo({ query: { _id: id } });

    res.status(StatusCodes.OK).json({
      message: "Todo deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting todo:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to delete todo" });
  }
};

export const deleteAllTodosController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const title = req.params.title as string;

    await deleteAllTodos({ query: { userId: user._id, title: title } });

    res.status(StatusCodes.OK).json({
      message: "All todos deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting all todos:", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to delete all todos" });
  }
};
