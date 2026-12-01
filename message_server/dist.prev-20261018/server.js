"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PERPLEXITY_AI_PROVIDER = exports.CLAUDE_AI_PROVIDER = exports.DEEPSEEK_AI_PROVIDER = exports.KIMI_AI_PROVIDER = exports.GEMINI_AI_PROVIDER = exports.GROK_AI_PROVIDER = exports.OPEN_ROUTER_PROVIDER = exports.OPEN_AI_PROVIDER = void 0;
// Env vars and async-error patching must load before any module that registers routes.
require("dotenv/config");
require("express-async-errors");
const path_1 = __importDefault(require("path"));
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const startServer_1 = require("./utility/startServer");
const routes_1 = require("./routes");
const apiError_1 = require("./errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const errorMiddleware_1 = require("./middlewares/errorMiddleware");
const stroreChatsToDB_1 = require("./utility/stroreChatsToDB");
const openai_1 = __importDefault(require("openai"));
const genai_1 = require("@google/genai");
const node_cron_1 = __importDefault(require("node-cron"));
const app = (0, express_1.default)();
const web_socket_app = (0, express_1.default)();
const port = Number(process.env.PORT) || 3001;
// Bounded waits for every AI provider: the SDK default (10 min, 2 retries) can hold a chat for 30 min.
const PROVIDER_TIMEOUT_MS = 180000;
exports.OPEN_AI_PROVIDER = new openai_1.default({
    apiKey: process.env.OPENAI_API_KEY,
    timeout: PROVIDER_TIMEOUT_MS,
    maxRetries: 1,
});
exports.OPEN_ROUTER_PROVIDER = new openai_1.default({
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: process.env.OPENROUTER_API_KEY,
    timeout: PROVIDER_TIMEOUT_MS,
    maxRetries: 1,
});
exports.GROK_AI_PROVIDER = new openai_1.default({
    apiKey: process.env.GROK_API_KEY,
    timeout: PROVIDER_TIMEOUT_MS,
    maxRetries: 1,
    // baseURL: "https://api.x.ai/v1/images/generations",
    baseURL: "https://api.x.ai/v1",
});
exports.GEMINI_AI_PROVIDER = new genai_1.GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
});
exports.KIMI_AI_PROVIDER = new openai_1.default({
    apiKey: process.env.KIMI_AI_API_KEY,
    timeout: PROVIDER_TIMEOUT_MS,
    maxRetries: 1,
    baseURL: "https://api.moonshot.ai/v1",
});
exports.DEEPSEEK_AI_PROVIDER = new openai_1.default({
    apiKey: process.env.DEEPSEEK_API_KEY,
    timeout: PROVIDER_TIMEOUT_MS,
    maxRetries: 1,
    baseURL: "https://api.deepseek.com",
});
const sdk_1 = __importDefault(require("@anthropic-ai/sdk"));
const perplexity_ai_1 = __importDefault(require("@perplexity-ai/perplexity_ai"));
const modelTracking_service_1 = require("./services/modelTracking.service");
const voice_chat_controller_1 = require("./controllers/user/voice-chat.controller.");
// export const CLAUDE_AI_PROVIDER = new OpenAI({
//   apiKey: process.env.CLAUDE_API_KEY, // Your Claude API key
//   baseURL: "https://api.anthropic.com/v1/", // Claude API endpoint
// });
exports.CLAUDE_AI_PROVIDER = new sdk_1.default({
    apiKey: process.env.CLAUDE_API_KEY, // Your Claude API key
    timeout: PROVIDER_TIMEOUT_MS,
    maxRetries: 1,
    // baseURL: "https://api.anthropic.com/v1/", // Claude API endpoint
});
exports.PERPLEXITY_AI_PROVIDER = new perplexity_ai_1.default({
    apiKey: process.env.PERPLEXITY_API_KEY, // Your Claude API key
    // baseURL: "https://api.anthropic.com/v1/", // Claude API endpoint
});
const cronExpression = "0 0 * * *";
node_cron_1.default.schedule(cronExpression, async () => {
    try {
        await (0, modelTracking_service_1.resetAllModelTracking)();
    }
    catch (error) {
        console.log("Error while resetting model tracking:", error?.message);
    }
});
// FOR PARSING REQUEST BODY
// Long pasted messages are fine (the default 100 kB limit answered them with an error).
app.use(express_1.default.json({ limit: "2mb" }));
app.use(express_1.default.urlencoded({ extended: false, limit: "2mb" }));
// Requests in progress, so a restart can let running chats finish first.
let requestsInFlight = 0;
app.use((_req, res, next) => {
    requestsInFlight++;
    let counted = true;
    res.on("close", () => {
        if (counted)
            requestsInFlight--;
        counted = false;
    });
    next();
});
app.use((0, cors_1.default)({
    origin: true,
    credentials: true,
    exposedHeaders: "x-auth-token",
}));
app.set("view engine", "ejs");
app.set("views", path_1.default.join(__dirname, "views"));
app.use(express_1.default.static(path_1.default.join(__dirname, "./public")));
// FOR LOGGING REQUESTS TO DEBUG
app.use((req, _, next) => {
    const info = req.method +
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
        const v = req.query[k];
        if (Array.isArray(v))
            req.query[k] = typeof v[0] === "string" ? v[0] : undefined;
        else if (v !== null && typeof v === "object")
            delete req.query[k];
    }
    next();
});
// FOR ROUTES
app.use(routes_1.rootRouter);
// FOR INVALID PATHS
app.all("*", (req, _) => {
    throw new apiError_1.APIError(http_status_codes_1.StatusCodes.NOT_FOUND, `Requested URL ${req.path} not found`);
});
// CENTRAL ERROR MIDDLEWARE
app.use(errorMiddleware_1.errorMiddleware);
const http = require("http").createServer(web_socket_app);
http.listen(process.env.WEB_SOCKET_PORT, () => {
    console.log(`Socket-Server running on port ${process.env.WEB_SOCKET_PORT}`);
});
(0, startServer_1.startServer)(app, port)
    .then(async () => {
    await (0, stroreChatsToDB_1.ListenToRedisEvents)();
    (0, stroreChatsToDB_1.startChatFlushSweeper)();
    (0, voice_chat_controller_1.webSocketVoiceAiController)(http);
})
    .catch((error) => {
    console.error("Startup failed:", error?.message);
    process.exit(1);
});
// pm2 restart/stop: stop taking requests, let running chats finish (up to 30 s), then exit.
let shuttingDown = false;
const shutdown = async (signal) => {
    if (shuttingDown)
        return;
    shuttingDown = true;
    console.log(`${signal}: waiting for ${requestsInFlight} request(s) before exiting`);
    startServer_1.httpServer?.close();
    const deadline = Date.now() + 30000;
    while (requestsInFlight > 0 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 250));
    }
    process.exit(0);
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
// A rejected promise must not take the whole chat server down; a real exception exits so pm2 restarts it.
process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason?.message || reason);
});
process.on("uncaughtException", (error) => {
    console.error("Uncaught exception, exiting so pm2 restarts the server:", error);
    process.exit(1);
});
//# sourceMappingURL=server.js.map