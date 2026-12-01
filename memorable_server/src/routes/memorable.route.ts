import express from "express";
import { validateJWT } from "../middlewares/validateJWT";
import {
  createMemoryController,
  manuallyCreateReminderController,
  getAllReminderDataController,
  searchReminderDataController,
  getReminderDataByMonthController,
  deleteReminderController,
  updateReminderController,
  deleteTodoController,
  updateTodoController,
  getTodosDataController,
  manuallyCreateTodoController,
  getDashbordDetailsController,
  getMessageOfmemoryController,
  updateTodoTitleController,
  deleteAllTodosController,
  removeTodoDescriptionController,
  reorderTodoTitleController,
  reorderTodoDescriptionController,
} from "../controllers/memorable.controller";

export const memorable_router = express.Router();

memorable_router.use(validateJWT);

// Create a new memory with ai (reminder or todo)
memorable_router.post("/", createMemoryController);
memorable_router.get("/get-messages", getMessageOfmemoryController);

// reminder routes
memorable_router.post("/manual/reminder", manuallyCreateReminderController);
memorable_router.get("/reminder/dashboard", getDashbordDetailsController);
memorable_router.get("/all-reminder", getAllReminderDataController);
memorable_router.get("/reminder/search", searchReminderDataController);
memorable_router.get(
  "/reminder/:month/:year",
  getReminderDataByMonthController
);
memorable_router.patch("/reminder/:id", updateReminderController);
memorable_router.delete("/reminder/:id", deleteReminderController);

// Todo routes
memorable_router.post("/manual/todo", manuallyCreateTodoController);
memorable_router.patch(
  "/todo/remove/description",
  removeTodoDescriptionController
);
memorable_router.get("/todo", getTodosDataController);
memorable_router.patch("/todo/title", updateTodoTitleController);
memorable_router.patch("/todo/reorder", reorderTodoDescriptionController);
memorable_router.patch("/todo/reorder/titles", reorderTodoTitleController);
memorable_router.patch("/todo/:id", updateTodoController);
memorable_router.delete("/todo/:id", deleteTodoController);
memorable_router.delete("/todo/all/:title", deleteAllTodosController);
