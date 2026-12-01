import express, { Request, Response } from "express";
import {
  createMemorableController,
  getAllMemorableMessagesController,
  getAllMemorableController,
  getMonthWiseMemorableController,
  createManualReminderController,
  createManualTodoListController,
  deleteReminderController,
  deleteTodoListController,
  getAllTodoListController,
  updateReminderController,
  getReminderDashboardController,
  updateTodoListController,
  getSearchReminderController,
  updateTodoListTitleController,
  deleteAllTodosController,
  removeDescriptionTodoListController,
  reorderTodoTitleController,
} from "../controllers/memorable.controller";

export const memorableRouter = express.Router();

memorableRouter.post("/create", async (req: Request, res: Response) => {
  console.log("Creating memorable:", req.body);
  createMemorableController(req, res);
});

memorableRouter.get("/messages", async (req: Request, res: Response) => {
  console.log("Fetching all memorable messages");
  getAllMemorableMessagesController(req, res);
});

/** Reminder Routes **/
memorableRouter.post(
  "/manual/reminder",
  async (req: Request, res: Response) => {
    console.log("Creating manual reminder:", req.body);
    createManualReminderController(req, res);
  }
);

memorableRouter.delete("/reminder/:id", async (req: Request, res: Response) => {
  console.log("Deleting reminder with ID:", req.params.id);
  deleteReminderController(req, res);
});

memorableRouter.get(
  "/reminder/dashboard",
  async (req: Request, res: Response) => {
    console.log("Fetching reminder dashboard");
    getReminderDashboardController(req, res);
  }
);

memorableRouter.get("/all-reminder", async (req: Request, res: Response) => {
  console.log("Fetching all memorable");
  getAllMemorableController(req, res);
});

memorableRouter.get("/reminder/search", async (req: Request, res: Response) => {
  console.log("Searching reminders with query:", req.query);
  getSearchReminderController(req, res);
});

memorableRouter.patch("/reminder/:id", async (req: Request, res: Response) => {
  console.log("Updating reminder with ID:", req.params.id);
  updateReminderController(req, res);
});

/** Todo Routes **/
memorableRouter.post("/manual/todo", async (req: Request, res: Response) => {
  console.log("Creating manual todo:", req.body);
  createManualTodoListController(req, res);
});

memorableRouter.patch(
  "/todo/remove/description",
  async (req: Request, res: Response) => {
    console.log("Updating todo title");
    removeDescriptionTodoListController(req, res);
  }
);
memorableRouter.get("/todo", async (req: Request, res: Response) => {
  console.log("Fetching all todo items");
  getAllTodoListController(req, res);
});

memorableRouter.patch("/todo/title", async (req: Request, res: Response) => {
  console.log("Updating todo title");
  updateTodoListTitleController(req, res);
});
memorableRouter.patch("/todo/reorder", async (req: Request, res: Response) => {
  console.log("Updating todo title");
  reorderTodoTitleController(req, res);
});

memorableRouter.delete("/todo/:id", async (req: Request, res: Response) => {
  console.log("Deleting todo with ID:", req.params.id);
  deleteTodoListController(req, res);
});

memorableRouter.patch("/todo/:id", async (req: Request, res: Response) => {
  console.log("Updating todo with ID:", req.params.id);
  updateTodoListController(req, res);
});

/** General Memorable Routes **/
memorableRouter.get("/:month/:year", async (req: Request, res: Response) => {
  console.log("Fetching month-wise memorable");
  getMonthWiseMemorableController(req, res);
});
