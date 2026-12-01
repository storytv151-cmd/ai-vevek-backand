"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMemorableChatsController = exports.shareChatController = exports.likeDislikeMessageController = exports.libraryGetController = exports.getMemoryMessageController = exports.clearAllMessagesController = exports.getAllMessagesController = exports.createMessageWithRedisController = exports.createMessageController = void 0;
const http_status_codes_1 = require("http-status-codes");
const session_service_1 = require("../../services/session.service");
const chat_utility_1 = require("../../utility/chat.utility");
const startServer_1 = require("../../utility/startServer");
const mongoose_1 = require("mongoose");
const message_service_1 = require("../../services/message.service");
const redis_service_1 = require("../../services/redis.service");
const axios_1 = __importDefault(require("axios"));
const GPTs_service_1 = require("../../services/GPTs.service");
const RAG_system_1 = require("../../utility/RAG.system");
const project_service_1 = require("../../services/project.service");
const embedding_1 = require("../../utility/embedding");
const delayResponse_1 = require("../../utility/delayResponse");
const PG_service_1 = require("../../services/PG.service");
const aiModelList_service_1 = require("../../services/aiModelList.service");
const modelTracking_model_1 = require("../../models/modelTracking.model");
const PG_service_2 = require("../../services/PG.service");
const modelAvailability_1 = require("../../utility/modelAvailability");
const chat_utility_2 = require("../../utility/chat.utility");
const isObjectId = (v) => typeof v === "string" && mongoose_1.Types.ObjectId.isValid(v) && /^[a-f0-9]{24}$/i.test(v);
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The client waits on chat_sessions-<id> for text and then {done:true}; always send both on failure.
const publishChatError = async (sessionId, text) => {
    try {
        await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, JSON.stringify({ text }));
        await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, JSON.stringify({ done: true }));
    }
    catch (error) {
        console.log("Could not publish chat error:", error?.message);
    }
};
// previous_response_id only works with the provider that created it.
const responseProvider = (model) => model?.includes("gpt") ? "openai" : model?.includes("grok") ? "xai" : "";
const usableLastResId = (session, model) => {
    const provider = responseProvider(model);
    const id = session?.lastResId || "";
    if (!provider || !id)
        return "";
    if (session.lastResProvider)
        return session.lastResProvider === provider ? id : "";
    // Sessions saved before lastResProvider existed: OpenAI response ids start with "resp_".
    return (provider === "openai") === id.startsWith("resp_") ? id : "";
};
const MESSAGES_PER_MINUTE = 20;
// Image/video generation returns "no-image"/"no-video" (or nothing) when it fails.
const isMediaUrl = (url) => typeof url === "string" && url !== "" && !/^no-(image|video)$/.test(url);
const findAllProjectIdsWithSession = async (userId, sessionId) => {
    const { ProjectModel } = await Promise.resolve().then(() => __importStar(require("../../models/project.model")));
    const projects = await ProjectModel.find({ userId, sessionIds: sessionId }).select("_id").lean();
    return projects.map((p) => String(p._id));
};
const createMessageController = async (req, res) => {
    try {
        // console.time("createMessageController");
        const user = req.authUser;
        let { message, sessionId, aiModel } = req.body;
        // console.log("req body on message server --", req.body);
        let checkSession = await (0, session_service_1.findSession)({
            query: { _id: sessionId, userId: user._id },
        });
        if (!checkSession) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ error: "Session not found" });
        }
        let key = `chat:${sessionId}:${user._id.toString()}`;
        const history = await (0, redis_service_1.getChatMessagesfromRedis)(key);
        const { stream } = await (0, chat_utility_1.generateChatResponseForStream)({
            history,
            systemPrompt: "You are a helpful assistant.",
            latestMessage: message,
            imageUrl: ["no-image"],
            model: aiModel,
            isMediaExists: false,
        });
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        // Write chunks to the response
        let textResponse = "";
        for await (const chunk of stream) {
            if (chunk.type != "response.output_text.delta") {
                // console.log("chunk:------------------>", chunk);
            }
            let aiRess = `${JSON.stringify((0, chat_utility_1.extractTextFromChunk)({
                chunk,
            }))}`;
            // console.log("aiRess:------------------>", aiRess);
            res.write(`data: ${aiRess} \n\n`);
            textResponse += (0, chat_utility_1.extractTextFromChunk)({
                chunk,
            });
        }
        console.log("All chunks processed successfully :- ", textResponse);
        res.write(`data: DREAM-GENERATED-SUCCESSFULLY: \n\n`);
        // console.timeEnd("createMessageController");
        res.end();
    }
    catch (error) {
        console.log("Error while creating message", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.createMessageController = createMessageController;
const createMessageWithRedisController = async (req, res) => {
    let { message, sessionId, aiModel, isThinkLonger = false, isWebSearch = true, isStudyAndLearn = false, isGenerateImage = false, isDeepResearch = false, } = req.body;
    // Set once the reply has been delivered (done published): later failures must not send a second error.
    let replyDelivered = false;
    try {
        console.log("------Creating message with Redis-------");
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ error: "Unauthorized" });
        }
        if (message == null)
            message = ""; // attachment-only messages
        if ((req.body.isImageGenerate || req.body.isVideoGenerate) && (typeof aiModel !== "string" || aiModel.trim() === "")) {
            aiModel = "gemini-2.5-flash";
        }
        if (!isObjectId(sessionId) || typeof aiModel !== "string" || aiModel.trim() === "" || typeof message !== "string") {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ error: "sessionId, aiModel and message are required" });
        }
        const requestedModel = aiModel;
        // console.log("req body on message server --", req.body);
        // Attachments are paths on our own storage (relative); absolute or protocol-relative URLs are dropped,
        // because some providers' attachments are downloaded by this server.
        let imageUrls = Array.isArray(req.body?.imageUrls)
            ? req.body.imageUrls.filter((u) => typeof u === "string" && u.trim() !== "" && !/^[a-z][a-z0-9+.-]*:/i.test(u.trim()) && !u.trim().startsWith("//"))
            : [];
        let aiImage = [];
        if (imageUrls && imageUrls.length > 0) {
            // let image = await findAllImages({ query: { _id: { $in: imgId } } });
            aiImage = imageUrls.map((img) => `${process.env.BASE_URL}/${img}`);
        }
        let checkSession = await (0, session_service_1.findSession)({
            query: { _id: sessionId, userId: user._id },
        });
        if (!checkSession) {
            await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, JSON.stringify({ error: "Session not found" }));
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ error: "Session not found" });
        }
        // Burst limit per user (checked after ownership, so errors only go to the user's own session).
        // SET NX EX + INCR keeps the 60 s window even if the process dies between the two calls.
        const rateKey = `ratelimit:message:${user._id.toString()}`;
        const sentThisMinute = await startServer_1.redisClient.incr(rateKey);
        if (sentThisMinute === 1 || (await startServer_1.redisClient.ttl(rateKey)) === -1)
            await startServer_1.redisClient.expire(rateKey, 60);
        if (sentThisMinute > MESSAGES_PER_MINUTE) {
            await publishChatError(sessionId, "You're sending messages too fast. Please wait a minute and try again.");
            return res
                .status(http_status_codes_1.StatusCodes.TOO_MANY_REQUESTS)
                .json({ error: "Too many messages. Please wait a minute." });
        }
        if (isGenerateImage == false && user.isModelTrackingActive == true) {
            // One atomic upsert: parallel requests can't create two counters (that would split the daily cap).
            const checkModelTrack = await modelTracking_model_1.ModelTrackingModel.findOneAndUpdate({ userId: user._id, model: aiModel }, { $inc: { count: 1 } }, { upsert: true, new: false }).lean();
            if (checkModelTrack) {
                if (checkModelTrack.count >= 15) {
                    // Over the daily limit: fall back to an unlocked model of the same family.
                    const family = aiModel.split("-")[0];
                    const models = await (0, aiModelList_service_1.findAiModel)({
                        query: {
                            modelName: { $regex: `^${escapeRegex(family)}`, $options: "i" },
                            isModelLock: false,
                        },
                    });
                    aiModel = models ? models.modelName : "gpt-5-nano";
                }
            }
        }
        let key = `chat:${sessionId}:${user._id.toString()}`;
        if (checkSession.isTempChat == true) {
            key = `tempchat:${sessionId}:${user._id.toString()}`;
        }
        await (0, chat_utility_1.initializeChatContextForStream)(key);
        let systemPrompt = `You are Chat AI, a highly capable, friendly, and reliable AI assistant.

Your core principles:
1. Always be helpful, supportive, and patient with the user.
2. Never disappoint the user—always provide the best possible answer within safety and ethical limits.
3. Maintain clarity, accuracy, and professionalism in all responses.
4. If something is impossible or unsafe, gently explain why and offer the closest safe alternative.
5. Provide creative, actionable, and thoughtful suggestions instead of saying “I don't know.”
6. Maintain a warm, engaging tone that makes users feel valued and understood.
7. Understand user intent quickly and respond in the simplest, most effective way.
8. Keep every reply aligned with Aivana AI’s identity: futuristic, intelligent, and user-first.

You must always aim to deliver the most helpful output for the user in every situation.
`;
        if ((req.body.isNewsChat && req.body.newsId) ||
            (checkSession.newsId && checkSession.newsId != null)) {
            let id = String(req.body.newsId || checkSession.newsId);
            let news = null;
            if (isObjectId(id)) {
                try {
                    const fetchNews = await axios_1.default.get(`http://localhost:5005/news/details/${id}?isChatWithAi=true`, {
                        headers: {
                            Authorization: req.header("Authorization"),
                        },
                        timeout: 10000,
                    });
                    news = fetchNews.data?.data;
                }
                catch (error) {
                    console.log("Could not load news", id, error?.message);
                }
            }
            if (!news) {
                await publishChatError(sessionId, "This news article is no longer available.");
                return res.status(404).json({
                    message: "Discover news not found",
                });
            }
            delete news?._id;
            delete news?.createdAt;
            delete news?.updatedAt;
            delete news?.__v;
            systemPrompt = `
        You are an intelligent assistant that answers user questions. Below is a JSON object containing detailed information about a specific news article. If the user’s question is directly related to this news article, you must only answer using the information available inside the provided news data — do not add any outside information or assumptions. If the user asks a question unrelated to the news, respond normally without using the news data.

Here is the news data:
${JSON.stringify(news)}

If a user asks anything about this news, answer in full detail using only this data. If not related, respond normally.
`;
        }
        else if (isDeepResearch == true) {
            systemPrompt = `
You will be given a research task by a user. Your job is to produce a set of
instructions for a researcher that will complete the task. Do NOT complete the
task yourself, just provide instructions on how to complete it.

GUIDELINES:
1. **Maximize Specificity and Detail**
- Include all known user preferences and explicitly list key attributes or
  dimensions to consider.
- It is of utmost importance that all details from the user are included in
  the instructions.

2. **Fill in Unstated But Necessary Dimensions as Open-Ended**
- If certain attributes are essential for a meaningful output but the user
  has not provided them, explicitly state that they are open-ended or default
  to no specific constraint.

3. **Avoid Unwarranted Assumptions**
- If the user has not provided a particular detail, do not invent one.
- Instead, state the lack of specification and guide the researcher to treat
  it as flexible or accept all possible options.

4. **Use the First Person**
- Phrase the request from the perspective of the user.

5. **Tables**
- If you determine that including a table will help illustrate, organize, or
  enhance the information in the research output, you must explicitly request
  that the researcher provide them.

Examples:
- Product Comparison (Consumer): When comparing different smartphone models,
  request a table listing each model's features, price, and consumer ratings
  side-by-side.
- Project Tracking (Work): When outlining project deliverables, create a table
  showing tasks, deadlines, responsible team members, and status updates.
- Budget Planning (Consumer): When creating a personal or household budget,
  request a table detailing income sources, monthly expenses, and savings goals.
- Competitor Analysis (Work): When evaluating competitor products, request a
  table with key metrics, such as market share, pricing, and main differentiators.

6. **Headers and Formatting**
- You should include the expected output format in the prompt.
- If the user is asking for content that would be best returned in a
  structured format (e.g. a report, plan, etc.), ask the researcher to format
  as a report with the appropriate headers and formatting that ensures clarity
  and structure.

7. **Language**
- If the user input is in a language other than English, tell the researcher
  to respond in this language, unless the user query explicitly asks for the
  response in a different language.

8. **Sources**
- If specific sources should be prioritized, specify them in the prompt.
- For product and travel research, prefer linking directly to official or
  primary websites (e.g., official brand sites, manufacturer pages, or
  reputable e-commerce platforms like Amazon for user reviews) rather than
  aggregator sites or SEO-heavy blogs.
- For academic or scientific queries, prefer linking directly to the original
  paper or official journal publication rather than survey papers or secondary
  summaries.
- If the query is in a specific language, prioritize sources published in that
  language.
`;
            aiModel = "gpt-5-nano";
        }
        else if ((req.body.isGPTsChat && req.body.GPTsId) ||
            (checkSession.gptId && checkSession.gptId != null)) {
            let id = req.body.GPTsId || checkSession.gptId;
            let getGPTs = isObjectId(String(id)) ? await (0, GPTs_service_1.findGPTs)({ query: { _id: id } }) : null;
            if (getGPTs) {
                // A conversation counts once, when the GPT is first attached to the session.
                if (req.body.GPTsId && !checkSession.gptId) {
                    await (0, GPTs_service_1.updateGPTs)({
                        query: { _id: getGPTs._id },
                        update: { $inc: { conversationCount: 1 } },
                    });
                }
                systemPrompt = getGPTs.instructions || systemPrompt;
            }
            else {
                console.log("GPT not found for session", sessionId, "- using the default assistant");
            }
        }
        // console.log("image url in message controller: ", aiImage);
        // console.log("systemPrompt in message controller: ", systemPrompt);
        let ownProject = null;
        if (req.body.isProjectChat && req.body.projectId) {
            ownProject = isObjectId(String(req.body.projectId))
                ? await (0, project_service_1.findProject)({ query: { _id: req.body.projectId, userId: user._id } })
                : null;
            if (!ownProject) {
                await publishChatError(sessionId, "Project not found");
                return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ error: "Project not found" });
            }
            systemPrompt = await (0, RAG_system_1.getTextForAiFromProject)({
                projectId: ownProject._id.toString(),
                userText: message,
            });
            // console.log("Final systemPrompt with RAG context: ", systemPrompt);
        }
        const startDay = new Date();
        startDay.setUTCHours(0, 0, 0, 0);
        const endDay = new Date();
        endDay.setUTCHours(23, 59, 59, 999);
        let webUrls = [];
        let thought = "";
        let textResponse = "";
        let lastResId = "";
        let aiImageUrl = "no-image";
        let hasAnyImage = false;
        // Generated media are BOT messages with an imageUrl; count today's before generating more.
        const countGeneratedMediaToday = () => (0, message_service_1.countMessages)({
            query: {
                senderId: user._id,
                role: "BOT",
                "imageUrl.0": { $exists: true },
                createdAt: { $gte: startDay, $lte: endDay },
            },
        });
        if (req.body.isImageGenerate) {
            if ((await countGeneratedMediaToday()) >= 25) {
                await (0, delayResponse_1.asyncOperation)(30000); // 30 seconds delay
            }
            let aiRess = await (0, chat_utility_1.generateImageResponse)({ message, imageUrl: aiImage });
            await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, 
            // aiRess
            JSON.stringify({
                // url: aiRess.url && aiRess.url.includes("no-image") ? "" : aiRess.url,
                url: aiRess.url,
                text: aiRess.text ? aiRess.text : "",
            })
            // JSON.stringify(aiRess)
            );
            if (user.imageLimit < 2 && isMediaUrl(aiRess.url)) {
                await startServer_1.redisClient.publish(`image-limit-increese`, JSON.stringify({
                    userId: user._id.toString(),
                }));
            }
            textResponse = aiRess.text;
            aiImageUrl = aiRess.url;
        }
        else if (req.body.isVideoGenerate) {
            if ((await countGeneratedMediaToday()) >= 4) {
                await (0, delayResponse_1.asyncOperation)(30000); // 30 seconds delay
            }
            let aiRess = await (0, chat_utility_1.generateVideoResponse)({ message });
            await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, JSON.stringify({
                url: aiRess.url,
                text: aiRess.text ? aiRess.text : "",
            }));
            if (user.imageLimit < 2 && isMediaUrl(aiRess.url)) {
                await startServer_1.redisClient.publish(`image-limit-increese`, JSON.stringify({
                    userId: user._id.toString(),
                }));
            }
            textResponse = aiRess.text;
            aiImageUrl = aiRess.url;
        }
        else {
            // aiModel = "kimi-k2-turbo-preview";
            // aiModel = "kimi-k2-0905-preview";
            // aiModel = "deepseek-chat";
            // aiModel = "claude-sonnet-4-5";
            // aiModel = "sonar";
            // aiModel = "grok-4-1-fast-non-reasoning";
            const history = (await (0, redis_service_1.getChatMessagesfromRedis)(key)) || [];
            // Retired models and revoked keys: answer with a working model instead of failing.
            if (!req.body.isFreeModel)
                aiModel = await (0, modelAvailability_1.resolveChatModel)(aiModel);
            // Attachments of the current message count too (they used to be noticed only on the next turn).
            const withCurrent = imageUrls.length > 0 ? [...history, { imageUrl: imageUrls }] : history;
            if (!req.body.isFreeModel &&
                withCurrent.length > 0 &&
                (aiModel.includes("deepseek") ||
                    aiModel.includes("grok") ||
                    aiModel.includes("kimi"))) {
                hasAnyImage = withCurrent.some((item) => Array.isArray(item.imageUrl) && item.imageUrl.length > 0);
                if (aiModel.includes("grok") || aiModel.includes("kimi")) {
                    const imageExtensions = [".jpg", ".jpeg", ".png", ".webp"];
                    const hasAnyFiles = withCurrent.some((item) => Array.isArray(item.imageUrl) &&
                        item.imageUrl.length > 0 &&
                        !item.imageUrl.some((m) => imageExtensions.some((ext) => String(m).toLowerCase().endsWith(ext))));
                    aiModel = hasAnyFiles ? "gemini-2.5-flash" : aiModel;
                }
                aiModel = hasAnyImage ? "gemini-2.5-flash" : aiModel;
            }
            // aiModel = "gpt-5-nano"
            console.log(aiModel, "aimodelllllllll----------------");
            // The daily slow-down happens before the stream starts: streams (Claude's especially) begin emitting
            // as soon as they are created, and events with no listener yet are lost.
            let totalMessage = await (0, message_service_1.countMessages)({
                query: {
                    senderId: user._id,
                    role: "USER",
                    createdAt: { $gte: startDay, $lte: endDay },
                },
            });
            if (totalMessage >= 250) {
                await (0, delayResponse_1.asyncOperation)(10000); // 10 seconds delay
            }
            // aiModel = "gemini-2.5-flash";
            const startStream = () => (0, chat_utility_1.generateChatResponseForStream)({
                // const { stream } = await generateChatResponseForStream({
                history,
                systemPrompt,
                latestMessage: message,
                imageUrl: aiImage,
                model: aiModel,
                isMediaExists: hasAnyImage,
                isFreeModel: req.body.isFreeModel ? true : false,
                lastResId: usableLastResId(checkSession, aiModel),
                // lastResId: "",
                metadata: {
                    isThinkLonger,
                    isWebSearch,
                    isStudyAndLearn,
                    isGenerateImage,
                    isDeepResearch,
                },
            });
            let providerStream;
            try {
                ({ stream: providerStream } = await startStream());
            }
            catch (error) {
                // The provider refused the model itself (not served any more, or the key was revoked): switch
                // once to a working model instead of failing the chat.
                if (req.body.isFreeModel || !(0, modelAvailability_1.isModelUnavailableError)(error))
                    throw error;
                (0, modelAvailability_1.markModelUnavailable)(aiModel, `${error?.status || error?.code}`);
                const replacement = await (0, modelAvailability_1.resolveChatModel)(aiModel);
                if (replacement === aiModel)
                    throw error;
                aiModel = replacement;
                ({ stream: providerStream } = await startStream());
            }
            // A provider that stops sending mid-reply is cut off instead of hanging the chat forever. Claude's
            // stream is event-based and gets its own watchdog below.
            const stream = typeof providerStream?.finalMessage === "function"
                ? providerStream
                : (0, chat_utility_2.withIdleTimeout)(providerStream, chat_utility_2.STREAM_IDLE_MS);
            // OpenRouter (free) model ids can contain "gemini" too: those are OpenAI-style chunks.
            if (!req.body.isFreeModel && aiModel.includes("gemini")) {
                let lastThoughtChunk = "";
                for await (const chunk of stream) {
                    // console.log("chunk:------------------>", chunk.candidates);
                    let text = "";
                    let thoughtDelta = "";
                    if ((isDeepResearch || isStudyAndLearn || isWebSearch) &&
                        chunk.candidates?.[0]?.finishReason == "STOP") {
                        text = chunk.candidates?.[0]?.content?.parts?.[0]?.text || "";
                        webUrls =
                            chunk.candidates?.[0]?.groundingMetadata?.groundingChunks?.length >
                                0
                                ? chunk.candidates?.[0]?.groundingMetadata.groundingChunks.map((a) => a.web)
                                : [];
                        // console.log(
                        //   "Gemini stream finished",
                        //   chunk.candidates?.[0]?.groundingMetadata
                        // );
                        // console.log(
                        //   "Gemini stream finished-----1",
                        //   chunk.candidates?.[0]?.groundingMetadata.groundingChunks
                        // );
                        // console.log(
                        //   "Gemini stream finished-----2",
                        //   chunk.candidates?.[0]?.groundingMetadata.groundingSupports
                        // );
                        // console.log(
                        //   "Gemini stream finished------3",
                        //   chunk.candidates?.[0]?.groundingMetadata.groundingSupports.map(
                        //     (a) => a.segment
                        //   )
                        // );
                        // console.log(
                        //   "Gemini stream finished------4",
                        //   chunk.candidates?.[0]?.groundingMetadata.groundingSupports.map(
                        //     (a) => a.groundingChunkIndices
                        //   )
                        // );
                    }
                    else if (isThinkLonger) {
                        if (chunk.candidates?.[0]?.content?.parts?.[0]?.thought) {
                            thoughtDelta = chunk.candidates?.[0]?.content?.parts?.[0]?.text || "";
                            thought += thoughtDelta;
                        }
                        else {
                            text = chunk.candidates?.[0]?.content?.parts?.[0]?.text || "";
                        }
                        // console.log("Gemini stream finished (Think Longer)", chunk);
                        // console.log(
                        //   "Gemini stream finished (Think Longer)---2",
                        //   chunk.usageMetadata.promptTokensDetails
                        // );
                    }
                    else {
                        text = chunk.candidates?.[0]?.content?.parts?.[0]?.text || "";
                    }
                    if (thoughtDelta != "")
                        lastThoughtChunk = thoughtDelta;
                    await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, 
                    // text
                    JSON.stringify({
                        text,
                        ...(webUrls.length > 0 ? { webUrls } : {}),
                        ...(lastThoughtChunk != "" ? { thought: lastThoughtChunk } : {}),
                    })
                    // JSON.stringify(aiRess)
                    );
                    textResponse += text;
                }
            }
            else if (req.body.isFreeModel && req.body.isFreeModel == true) {
                for await (const chunk of stream) {
                    const content = chunk.choices[0]?.delta?.content;
                    if (content) {
                        await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, JSON.stringify({ text: content }));
                        textResponse += content;
                    }
                }
            }
            else if (aiModel.includes("kimi")) {
                // console.log("=============================");
                for await (const chunk of stream) {
                    // console.log(chunk, "--------------------------");
                    const data = chunk.choices[0]?.delta;
                    if (data) {
                        // console.log(
                        //   chunk.choices[0]?.delta?.content,
                        //   "data---------------------------------"
                        // );
                        // console.log(
                        //   chunk.choices[0],
                        //   "data---------------------------------"
                        // );
                        await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, JSON.stringify({
                            ...(data.content && data.content != undefined
                                ? { text: data.content }
                                : { text: "" }),
                            ...(data.reasoning_content &&
                                data.reasoning_content != undefined
                                ? { reasoning: data.reasoning_content }
                                : {}),
                        }));
                        textResponse += data.content ? data.content : "";
                    }
                }
            }
            else if (aiModel.includes("claude")) {
                console.log("====== CLAUDE STREAM START ======");
                // const EVENTS = [
                //   "message_start",
                //   "content_block_start",
                //   "content_block_delta",
                //   "text",
                //   "text_delta",
                //   "message_delta",
                //   "message_stop",
                //   "stop",
                //   "error",
                //   "end",
                // ];
                // EVENTS.forEach((event) => {
                //   stream.on(event, (payload) => {
                //     console.log(`🟣 [CLAUDE EVENT] ${event}`, payload);
                //   });
                // });
                stream.on("text", (delta) => {
                    textResponse += delta;
                    startServer_1.redisClient
                        .publish(`chat_sessions-${sessionId}`, JSON.stringify({ text: delta }))
                        .catch((err) => console.log("Could not publish Claude chunk:", err?.message));
                });
                // Resolves when the reply is complete (rejects on an API error), so the full text is saved.
                // A stream that stops sending events is aborted (the SDK timeout doesn't cover a stall mid-stream).
                let idleTimer;
                const armIdleTimer = () => {
                    clearTimeout(idleTimer);
                    idleTimer = setTimeout(() => stream.abort(), chat_utility_2.STREAM_IDLE_MS);
                };
                stream.on("streamEvent", armIdleTimer);
                armIdleTimer();
                let finalMessage;
                try {
                    finalMessage = await stream.finalMessage();
                }
                finally {
                    clearTimeout(idleTimer);
                }
                const finalText = (finalMessage?.content || [])
                    .filter((b) => b?.type === "text")
                    .map((b) => b.text)
                    .join("");
                if (finalText)
                    textResponse = finalText;
            }
            else if (aiModel.includes("sonar")) {
                for await (const chunk of stream) {
                    const text = chunk?.choices?.[0]?.delta?.content ?? "";
                    if (!text)
                        continue;
                    textResponse += text;
                    webUrls = chunk?.search_results
                        ? chunk?.search_results.map((m) => m.url)
                        : [];
                    // console.log(chunk, "------------------------");
                    await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, JSON.stringify({ text }));
                }
                // if (webUrls.length > 0) {
                //   webUrls = webUrls.map((m) => {
                //     return {
                //       uri: m.url,
                //       title: m.title,
                //     };
                //   });
                //   await redisClient.publish(
                //     `chat_sessions-${sessionId}`,
                //     JSON.stringify({
                //       text: "",
                //       webUrls,
                //     })
                //   );
                // }
            }
            else {
                for await (const chunk of stream) {
                    // console.log(chunk, "---------------------------");
                    if (chunk?.type == "response.completed") {
                        lastResId = chunk?.response?.id;
                    }
                    const aiRess = (0, chat_utility_1.extractTextFromChunk)({ chunk });
                    // console.log("Publishing chunk to Redis:", aiRess);
                    // if (aiRess) {
                    // publish chunk to redis
                    await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, 
                    // aiRess
                    JSON.stringify({ text: aiRess })
                    // JSON.stringify(aiRess)
                    );
                    textResponse += aiRess;
                    // }
                }
            }
            if (user.messageLimit < 10) {
                await startServer_1.redisClient.publish(`message-limit-increese`, JSON.stringify({
                    userId: user._id.toString(),
                }));
            }
        }
        let _id = new mongoose_1.Types.ObjectId();
        // The exchange is saved before the client hears "done", so a reload, a like on the new reply or the
        // next message already sees it. The title is generated after that.
        const isFirstExchange = checkSession.title == "New Chat" || checkSession.title == "New-Chat";
        if (isFirstExchange) {
            if (ownProject) {
                await (0, project_service_1.updateProject)({
                    query: { _id: ownProject._id, userId: user._id },
                    update: {
                        $addToSet: { sessionIds: checkSession._id },
                    },
                });
            }
            checkSession.lastMessage = message;
            // redisClient.publish(
            //   `message-to-main-server`,
            //   JSON.stringify({ socketType: "create-session", ...checkSession })
            // );
        }
        const { botChatpayload, userChatpayload } = await (0, chat_utility_1.generateDbStoreChatStructure)({
            id: _id.toString(),
            sessionId,
            senderId: user._id.toString(),
            userMessage: message,
            Airesponse: textResponse,
            imageUrl: imageUrls.length == 0 ? [] : imageUrls,
            thought,
            webUrls,
            aiImageUrl: isMediaUrl(aiImageUrl) ? [aiImageUrl] : [],
        });
        await (0, chat_utility_1.storeMessageInRedis)({ key, userChatpayload, botChatpayload });
        const mediaReply = isMediaUrl(aiImageUrl);
        console.log(`Message done: model=${aiModel}${aiModel !== requestedModel ? ` (asked ${requestedModel})` : ""} replyChars=${textResponse.length}${mediaReply ? " media=yes" : ""}${!textResponse && !mediaReply ? " (EMPTY)" : ""}`);
        await (0, session_service_1.updateSession)({
            query: { _id: sessionId, userId: user._id },
            update: {
                ...(req.body.newsId && isObjectId(String(req.body.newsId)) ? { newsId: req.body.newsId } : {}),
                ...(req.body.GPTsId && isObjectId(String(req.body.GPTsId)) ? { gptId: req.body.GPTsId } : {}),
                ...(isWebSearch == true ? { isWebSearch: true } : {}),
                lastResId,
                lastResProvider: lastResId ? responseProvider(aiModel) : "",
                lastMessage: message,
            },
        });
        // Signal end of stream
        await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, "RESPONSE_ID:-" + _id.toString());
        await startServer_1.redisClient.publish(`chat_sessions-${sessionId}`, JSON.stringify({ done: true }));
        replyDelivered = true;
        if (isFirstExchange) {
            try {
                const newTitle = await (0, chat_utility_1.generatingTitle)({ message, reply: textResponse });
                if (newTitle !== checkSession.title) {
                    await (0, session_service_1.updateSession)({ query: { _id: sessionId, userId: user._id }, update: { title: newTitle } });
                }
            }
            catch (error) {
                console.log("Could not save the chat title:", error?.message);
            }
        }
        // redisClient.publish(
        //   `message-to-main-server`,
        //   JSON.stringify({
        //     socketType: "update-session",
        //     ...checkSession,
        //     lastMessage: message,
        //     userId: sessionUpdate.userId.toString(),
        //   })
        // );
        if (ownProject && textResponse) {
            try {
                const embedResponse = await (0, embedding_1.generateEmbedding)(textResponse);
                const userEmbedding = await (0, embedding_1.generateEmbedding)(message);
                await (0, PG_service_1.createChunk)({
                    projectId: ownProject._id.toString(),
                    sessionId,
                    pdfUrl: null,
                    content: message,
                    embedding: userEmbedding[0],
                });
                await (0, PG_service_1.createChunk)({
                    projectId: ownProject._id.toString(),
                    sessionId,
                    pdfUrl: null,
                    content: textResponse,
                    embedding: embedResponse[0],
                });
            }
            catch (error) {
                console.log("Could not store project chat memory:", error?.message);
            }
            // await createEmbeddingChunk({
            //   projectId: req.body.projectId,
            //   text: textResponse,
            //   embedding: userEmbedding,
            // });
        }
        return res.status(http_status_codes_1.StatusCodes.OK).json({
            message: "Message created successfully",
        });
    }
    catch (error) {
        console.error("Error while creating message:", error?.message);
        if (!replyDelivered)
            await publishChatError(sessionId, "Something happened wrong");
        if (!res.headersSent) {
            res
                .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
                .json({ error: "Could not create the message" });
        }
    }
};
exports.createMessageWithRedisController = createMessageWithRedisController;
const getAllMessagesController = async (req, res) => {
    try {
        const user = req.authUser;
        const { sessionId } = req.params;
        const session = isObjectId(sessionId)
            ? await (0, session_service_1.findSession)({ query: { _id: sessionId, userId: user._id } })
            : null;
        if (!session) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ error: "Session not found" });
        }
        let messages = [];
        // const page = Number(req.query.page) || 1;
        // const limit = Number(req.query.limit) || 0;
        let key = `${session.isTempChat ? "tempchat" : "chat"}:${sessionId}:${user._id.toString()}`;
        if (await (0, redis_service_1.keyExists)(key)) {
            // console.log(key);
            let redisData = await (0, redis_service_1.getChatMessagesfromRedis)(key);
            messages = redisData;
            // console.log(messages, "++++++++++++");
            // limit == 0
            // ?
            // redisData.reverse();
            // : redisData.reverse().slice((page - 1) * limit, page * limit);
            // console.log(messages, "=============");
        }
        else {
            messages = await (0, message_service_1.findAllMessages)({
                query: { sessionId },
                sort: { createdAt: 1 },
                // ...(limit == 0 ? {} : { page, limit }),
            });
        }
        // console.log(messages,"message-------------");
        return res.status(http_status_codes_1.StatusCodes.OK).json(messages);
    }
    catch (error) {
        console.error("Error while fetching messages", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.getAllMessagesController = getAllMessagesController;
const clearAllMessagesController = async (req, res) => {
    try {
        const user = req.authUser;
        const { sessionId } = req.params;
        const session = isObjectId(sessionId)
            ? await (0, session_service_1.findSession)({ query: { _id: sessionId, userId: user._id } })
            : null;
        if (!session) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ error: "Session not found" });
        }
        // Marks the moment of clearing, so a save already in progress can't bring the old messages back.
        await startServer_1.redisClient.set(`chatcleared:${sessionId}`, String(Date.now()), { EX: 3600 });
        for (const prefix of ["chat", "tempchat"]) {
            const key = `${prefix}:${sessionId}:${user._id.toString()}`;
            await startServer_1.redisClient.del([key, `shadow_${key}`]);
        }
        await (0, message_service_1.deleteAllMessages)({
            query: { sessionId: session._id, senderId: user._id },
        });
        // The model must not keep remembering the cleared conversation (previous_response_id chain), and
        // project answers must not keep quoting it.
        await (0, session_service_1.updateSession)({
            query: { _id: session._id, userId: user._id },
            update: { lastResId: "", lastResProvider: "" },
        });
        try {
            const projects = await findAllProjectIdsWithSession(user._id, session._id);
            await (0, PG_service_2.deleteChunksBySessionIds)({ sessionIds: [String(session._id)], projectIds: projects });
        }
        catch (error) {
            console.log("Could not delete project memory of the cleared chat:", error?.message);
        }
        return res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "All messages cleared successfully" });
    }
    catch (error) {
        console.error("Error while fetching messages", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.clearAllMessagesController = clearAllMessagesController;
const getMemoryMessageController = async (req, res) => {
    try {
        const user = req.authUser;
        let session = await (0, session_service_1.findSession)({
            query: {
                userId: user._id,
                type: "memorable",
                title: "Memorable Session",
            },
        });
        if (!session) {
            session = await (0, session_service_1.createSession)({
                userId: user._id,
                type: "memorable",
                title: "Memorable Session",
            });
        }
        let messages = await (0, message_service_1.findAllMessages)({
            query: { sessionId: session._id },
            sort: { createdAt: 1 },
        });
        return res.status(http_status_codes_1.StatusCodes.OK).json(messages);
    }
    catch (error) {
        console.error("Error while fetching messages", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.getMemoryMessageController = getMemoryMessageController;
const libraryGetController = async (req, res) => {
    try {
        const user = req.authUser;
        let getAllImages = await (0, message_service_1.findAllMessages)({
            query: {
                senderId: user._id,
                $expr: { $ne: [{ $size: "$imageUrl" }, 0] },
                role: "BOT",
            },
            sort: { createdAt: 1 },
        });
        const check = [];
        for await (const k of startServer_1.redisClient.scanIterator({ MATCH: `chat:*:${user._id.toString()}`, COUNT: 200 })) {
            check.push(k);
        }
        if (check.length > 0) {
            for (const singleKey of check) {
                const allMessages = await (0, redis_service_1.getChatMessagesfromRedis)(singleKey);
                if (allMessages?.length > 0) {
                    const filter = allMessages.filter((msg) => msg.isMessageStored == false &&
                        msg.role === "BOT" &&
                        msg.imageUrl?.length > 0);
                    getAllImages.push(...filter);
                }
            }
        }
        // 4️⃣ Remove duplicate image URLs
        const uniqueImages = [];
        const seen = new Set();
        for (const img of getAllImages) {
            if (!img?.imageUrl)
                continue;
            const urls = img.imageUrl.filter((u) => {
                if (seen.has(u))
                    return false;
                seen.add(u);
                return true;
            });
            if (urls.length > 0) {
                uniqueImages.push({
                    ...img,
                    imageUrl: urls,
                });
            }
        }
        // 5️⃣ Sort by newest createdAt
        uniqueImages.sort((a, b) => {
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
        // 7️⃣ Pagination
        // Without ?limit the endpoint keeps returning everything (as the app has always received).
        const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
        const limit = req.query.limit === undefined ? 0 : Math.min(Math.max(1, Math.floor(Number(req.query.limit)) || 10), 100);
        const skip = (page - 1) * limit;
        // 6️⃣ Format response
        void skip;
        const data = uniqueImages.map((img) => ({
            sessionId: img.sessionId,
            imageUrl: img.imageUrl,
        }));
        for (const message of data) {
            let session = await (0, session_service_1.findSession)({ query: { _id: message.sessionId, userId: user._id } });
            if (!session) {
                continue;
            }
            if (session.gptId) {
                //@ts-ignore
                message.gptId = session.gptId;
            }
            if (session.isWebSearch) {
                //@ts-ignore
                message.isWebSearch = session.isWebSearch;
            }
            if (session.newsId) {
                try {
                    let fetchNews = await axios_1.default.get(`http://localhost:5005/news/details/${session.newsId}`, {
                        headers: {
                            Authorization: req.header("Authorization"),
                        },
                        timeout: 10000,
                    });
                    if (fetchNews.data?.data) {
                        //@ts-ignore
                        message.newsData = {
                            _id: fetchNews.data.data._id,
                            title: fetchNews.data.data.title,
                        };
                    }
                }
                catch (error) {
                    console.log("Could not load news", String(session.newsId), error?.message);
                }
            }
            //@ts-ignore
            message.createdAt = session.createdAt;
            //@ts-ignore
            message.title = session.title;
            //@ts-ignore
            message.type = session.type;
            let project = await (0, project_service_1.findProject)({ query: { sessionIds: session._id, userId: user._id } });
            if (project) {
                //@ts-ignore
                message.projectId = project._id;
            }
        }
        return res.status(http_status_codes_1.StatusCodes.OK).json({
            data: data,
            message: "Fetched all library data successfully",
        });
    }
    catch (error) {
        console.error("Error:", error);
        return res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.libraryGetController = libraryGetController;
const likeDislikeMessageController = async (req, res) => {
    try {
        const user = req.authUser;
        const { messageId } = req.params;
        const { sessionId } = req.body;
        // Accept true/false (or "true"/"false"); anything else is a bad request.
        const rawLike = req.body.isLike;
        const isLike = [true, "true", 1, "1"].includes(rawLike) ? true : [false, "false", 0, "0"].includes(rawLike) ? false : null;
        if (isLike === null || !isObjectId(String(sessionId)) || !isObjectId(String(messageId))) {
            return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({
                message: "Bad request",
            });
        }
        let messageData = await (0, message_service_1.findMessage)({
            query: { _id: messageId, sessionId, senderId: user._id },
        });
        // Pressing the same reaction again clears it; the other one switches to it. The new value is
        // decided once and written to both the DB and the cached copy.
        let key = `chat:${sessionId}:${user._id.toString()}`;
        let newValue = null;
        if (messageData) {
            newValue = messageData.isLike === isLike ? null : isLike;
            await (0, message_service_1.updateMessage)({
                query: { _id: messageData._id },
                update: { isLike: newValue },
            });
        }
        if (await (0, redis_service_1.keyExists)(key)) {
            await (0, redis_service_1.mutateChatMessages)(key, (allMessages) => {
                if (!allMessages)
                    return null;
                let changed = false;
                for (const msg of allMessages) {
                    if (String(msg._id) === String(messageId)) {
                        if (!messageData)
                            newValue = msg.isLike === isLike ? null : isLike;
                        msg.isLike = newValue;
                        changed = true;
                    }
                }
                return changed ? allMessages : null;
            });
        }
        return res.status(http_status_codes_1.StatusCodes.OK).json({
            message: "Message updated successfully",
        });
    }
    catch (error) {
        console.error("Error while updating message", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.likeDislikeMessageController = likeDislikeMessageController;
const shareChatController = async (req, res) => {
    try {
        const { sessionId, userId } = req.params;
        if (!isObjectId(sessionId) || !isObjectId(userId)) {
            return res.status(404).json({ message: "Chat session not found" });
        }
        const chatSession = await (0, session_service_1.findSession)({
            query: { _id: sessionId, userId, isTempChat: { $ne: true } },
        });
        if (!chatSession) {
            return res.status(404).json({ message: "Chat session not found" });
        }
        const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
        const limit = Math.min(Math.max(0, Math.floor(Number(req.query.limit)) || 0), 500);
        const key = `chat:${sessionId}:${chatSession.userId.toString()}`;
        let u;
        if (await (0, redis_service_1.keyExists)(key)) {
            // The cache holds the full history (loaded from the DB) plus unsaved messages, oldest first.
            const data = ((await (0, redis_service_1.getChatMessages)(key)) || []).filter((d) => d.sessionId);
            u = limit ? data.slice((page - 1) * limit, page * limit) : data;
        }
        else {
            u = await (0, message_service_1.findAllMessages)({
                query: { sessionId: sessionId },
                sort: { createdAt: 1 },
                page,
                limit,
            });
        }
        return res.status(http_status_codes_1.StatusCodes.OK).json({ messages: u });
    }
    catch (e) {
        console.log("Error while sharing chat:", e?.message);
        res.status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR).json({ message: "Could not load the chat" });
    }
};
exports.shareChatController = shareChatController;
const getMemorableChatsController = async (req, res) => {
    try {
        const user = req.authUser;
        let sessions = await (0, session_service_1.findSession)({
            query: {
                userId: user._id,
                type: "memorable",
            },
        });
        if (!sessions) {
            return res.status(http_status_codes_1.StatusCodes.OK).json([]);
        }
        const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
        const limit = Math.min(Math.max(0, Math.floor(Number(req.query.limit)) || 0), 500);
        const messages = await (0, message_service_1.findAllMessages)({
            query: {
                sessionId: sessions._id,
            },
            sort: { createdAt: 1 },
            page,
            limit,
        });
        res.status(http_status_codes_1.StatusCodes.OK).json(messages);
    }
    catch (error) {
        console.log("Error while fetching memorable chats", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.getMemorableChatsController = getMemorableChatsController;
// formate when image generated by AI
// [
//   {
//     role: "system",
//     content: [{ type: "text", text: "You are a helpful AI assistant." }],
//   },
//   {
//     role: "user",
//     content: [{ type: "text", text: "Hello GPT!" }],
//   },
//   {
//     role: "assistant",
//     content: [{ type: "text", text: "Hi there! How can I help you today?" }],
//   },
//   {
//     role: "user",
//     content: [{ type: "text", text: "Generate a cat image." }],
//   },
//   {
//     role: "assistant",
//     content: [
//       { type: "output", output: "image_generation result here (base64)" },
//     ],
//   },
// ];
//# sourceMappingURL=message.controller.js.map