import express from "express";
import { getAllAiModelsController } from "../controllers/user/model.controller";
import { validateJWT } from "../middlewares/validateJWT";

const ai_model_list_router = express.Router();

ai_model_list_router.get("/all", validateJWT, getAllAiModelsController);

export { ai_model_list_router };
