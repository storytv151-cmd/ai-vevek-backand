// Env vars and async-error patching must load before any module that registers routes.
import "dotenv/config";
import "express-async-errors";
import path from "path";
import cors from "cors";
import express from "express";
import { startServer, httpServer } from "./utility/startServer";
import { rootRouter } from "./routes";
import { APIError } from "./errors/apiError";
import { StatusCodes } from "http-status-codes";
import { errorMiddleware } from "./middlewares/errorMiddleware";
import { ListenToRedisEvents, startChatFlushSweeper } from "./utility/stroreChatsToDB";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import cron from "node-cron";

const app = express();
const web_socket_app = express();
const port = Number(process.env.PORT) || 3001;

// Bounded waits for every AI provider: the SDK default (10 min, 2 retries) can hold a chat for 30 min.
const PROVIDER_TIMEOUT_MS = 180000;

export const OPEN_AI_PROVIDER = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  timeout: PROVIDER_TIMEOUT_MS,
  maxRetries: 1,
});
export const OPEN_ROUTER_PROVIDER = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
  timeout: PROVIDER_TIMEOUT_MS,
  maxRetries: 1,
});

export const GROK_AI_PROVIDER = new OpenAI({
  apiKey: process.env.GROK_API_KEY,
  timeout: PROVIDER_TIMEOUT_MS,
  maxRetries: 1,
  // baseURL: "https://api.x.ai/v1/images/generations",
  baseURL: "https://api.x.ai/v1",
});

export const GEMINI_AI_PROVIDER = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

export const KIMI_AI_PROVIDER = new OpenAI({
  apiKey: process.env.KIMI_AI_API_KEY,
  timeout: PROVIDER_TIMEOUT_MS,
  maxRetries: 1,
  baseURL: "https://api.moonshot.ai/v1",
});

export const DEEPSEEK_AI_PROVIDER = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  timeout: PROVIDER_TIMEOUT_MS,
  maxRetries: 1,
  baseURL: "https://api.deepseek.com",
});

import Anthropic from "@anthropic-ai/sdk";
import Perplexity from "@perplexity-ai/perplexity_ai";
import { resetAllModelTracking } from "./services/modelTracking.service";
import { webSocketVoiceAiController } from "./controllers/user/voice-chat.controller.";
import { initVideoGeneration } from "./services/videoGeneration/bootstrap";
import { videoConfig } from "./services/videoGeneration/config";
import { redisClient } from "./utility/startServer";
// export const CLAUDE_AI_PROVIDER = new OpenAI({
//   apiKey: process.env.CLAUDE_API_KEY, // Your Claude API key
//   baseURL: "https://api.anthropic.com/v1/", // Claude API endpoint
// });
export const CLAUDE_AI_PROVIDER = new Anthropic({
  apiKey: process.env.CLAUDE_API_KEY, // Your Claude API key
  timeout: PROVIDER_TIMEOUT_MS,
  maxRetries: 1,
  // baseURL: "https://api.anthropic.com/v1/", // Claude API endpoint
});
export const PERPLEXITY_AI_PROVIDER = new Perplexity({
  apiKey: process.env.PERPLEXITY_API_KEY, // Your Claude API key
  // baseURL: "https://api.anthropic.com/v1/", // Claude API endpoint
});

const cronExpression = "0 0 * * *";
cron.schedule(cronExpression, async () => {
  try {
    await resetAllModelTracking();
  } catch (error) {
    console.log("Error while resetting model tracking:", error?.message);
  }
});

// FOR PARSING REQUEST BODY
// Long pasted messages are fine (the default 100 kB limit answered them with an error).
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: false, limit: "2mb" }));

// Requests in progress, so a restart can let running chats finish first.
let requestsInFlight = 0;
app.use((_req, res, next) => {
  requestsInFlight++;
  let counted = true;
  res.on("close", () => {
    if (counted) requestsInFlight--;
    counted = false;
  });
  next();
});
app.use(
  cors({
    origin: true,
    credentials: true,
    exposedHeaders: "x-auth-token",
  })
);

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "./public")));

// FOR LOGGING REQUESTS TO DEBUG
app.use((req, _, next) => {
  const info =
    req.method +
    " " +
    req.url +
    "   " +
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  console.log("API HIT -------------->", info);
  next();
});

// Query-string values must be plain strings: qs turns ?a[$regex]=x into objects, which would reach Mongo filters.
app.use((req, _, next) => {
  for (const k of Object.keys(req.query || {})) {
    const v = (req.query as any)[k];
    if (Array.isArray(v)) (req.query as any)[k] = typeof v[0] === "string" ? v[0] : undefined;
    else if (v !== null && typeof v === "object") delete (req.query as any)[k];
  }
  next();
});

// FOR ROUTES
app.use(rootRouter);

// FOR INVALID PATHS
app.all("*", (req, _) => {
  throw new APIError(
    StatusCodes.NOT_FOUND,
    `Requested URL ${req.path} not found`
  );
});

// CENTRAL ERROR MIDDLEWARE
app.use(errorMiddleware);

const http = require("http").createServer(web_socket_app);

    http.listen(process.env.WEB_SOCKET_PORT, () => {
      console.log(
        `Socket-Server running on port ${process.env.WEB_SOCKET_PORT}`
      );
    });


startServer(app, port)
  .then(async () => {
    await ListenToRedisEvents();
    startChatFlushSweeper();
    webSocketVoiceAiController(http);
    // Video generation: indexes, cached-balance hook and (by default) the queue worker in this process.
    await initVideoGeneration(redisClient, { startWorker: videoConfig().runWorkerInApi });
  })
  .catch((error) => {
    console.error("Startup failed:", error?.message);
    process.exit(1);
  });

// pm2 restart/stop: stop taking requests, let running chats finish (up to 30 s), then exit.
let shuttingDown = false;
const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal}: waiting for ${requestsInFlight} request(s) before exiting`);
  httpServer?.close();
  const deadline = Date.now() + 30000;
  while (requestsInFlight > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  process.exit(0);
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// A rejected promise must not take the whole chat server down; a real exception exits so pm2 restarts it.
process.on("unhandledRejection", (reason: any) => {
  console.error("Unhandled promise rejection:", reason?.message || reason);
});
process.on("uncaughtException", (error) => {
  console.error("Uncaught exception, exiting so pm2 restarts the server:", error);
  process.exit(1);
});

