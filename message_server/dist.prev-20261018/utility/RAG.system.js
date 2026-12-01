"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTextForAiFromProject = exports.storeEmbeddingChunksForPDF = exports.storeEmbeddingChunksAndText = void 0;
const axios_1 = __importDefault(require("axios"));
const GPTs_service_1 = require("../services/GPTs.service");
const message_service_1 = require("../services/message.service");
const redis_service_1 = require("../services/redis.service");
const session_service_1 = require("../services/session.service");
const embedding_1 = require("./embedding");
const PG_service_1 = require("../services/PG.service");
const chat_utility_1 = require("./chat.utility");
const collerctionAllMessagesAndMerge = async (sessionId, userId) => {
    // Only the user's own session can be copied into their project.
    let session = await (0, session_service_1.findSession)({ query: { _id: sessionId, userId } });
    if (!session)
        return [];
    let key = `chat:${sessionId}:${session.userId.toString()}`;
    let systemPrompt = "You are a helpful assistant.";
    // The Redis cache (when present) already holds the DB history plus unsaved messages, oldest first.
    let allMessages = (await (0, redis_service_1.keyExists)(key))
        ? (await (0, redis_service_1.getChatMessages)(key)) || []
        : await (0, message_service_1.findAllMessages)({ query: { sessionId }, sort: { createdAt: 1 } });
    if (session.newsId && session.newsId.toString() !== "") {
        let news = null;
        try {
            const fetchNews = await axios_1.default.get(`http://localhost:5005/news/internal/details/${session.newsId}`, { timeout: 10000 });
            news = fetchNews.data;
        }
        catch (error) {
            console.log("Could not load news for project chunks:", error?.message);
        }
        if (news) {
            systemPrompt = `
        You are an intelligent assistant that answers user questions. Below is a JSON object containing detailed information about a specific news article. If the user’s question is directly related to this news article, you must only answer using the information available inside the provided news data — do not add any outside information or assumptions. If the user asks a question unrelated to the news, respond normally without using the news data.

Here is the news data:
${JSON.stringify(news)}

If a user asks anything about this news, answer in full detail using only this data. If not related, respond normally.
`;
        }
    }
    if (session.gptId && session.gptId.toString() !== "") {
        let getGPTs = await (0, GPTs_service_1.findGPTs)({ query: { _id: session.gptId } });
        // Someone else's GPT instructions stay private: project memory only gets the GPT's name.
        if (getGPTs?.instructions) {
            systemPrompt =
                String(getGPTs.userId) === String(userId) ? getGPTs.instructions : `Chat with the GPT "${getGPTs.name}".`;
        }
    }
    let formateData = [
        `sessionTitle: ${session.title} \nsystemPrompt: ${systemPrompt} \nstart messages:`,
    ];
    allMessages.filter((msg) => msg?.role).forEach((msg) => {
        formateData.push(`${msg.role.toLocaleLowerCase() === "user" ? "User" : "Assistant"}: ${msg.message}`);
    });
    return formateData;
};
const storeEmbeddingChunksAndText = async ({ projectId, sessionId, userId, }) => {
    let text = await collerctionAllMessagesAndMerge(sessionId, userId);
    for (const chunk of text) {
        let embedResponse = await (0, embedding_1.generateEmbedding)(chunk);
        // await createEmbeddingChunk({
        //   projectId: new Types.ObjectId(projectId),
        //   sessionId: new Types.ObjectId(sessionId),
        //   text: chunk,
        //   embedding: embedResponse[0],
        // });
        await (0, PG_service_1.createChunk)({
            projectId,
            sessionId,
            pdfUrl: null,
            content: chunk,
            embedding: embedResponse[0],
        });
    }
    return true;
};
exports.storeEmbeddingChunksAndText = storeEmbeddingChunksAndText;
const storeEmbeddingChunksForPDF = async ({ projectId, pdf_url, }) => {
    try {
        // Fetch and process PDF content here (not implemented in this snippet)
        // const pdfTextChunks = await fileToText(pdf_url);
        const pdfTextChunks = await (0, embedding_1.extractTextFromMultiMedia)(pdf_url);
        if (Array.isArray(pdfTextChunks)) {
            for (const chunk of pdfTextChunks) {
                if (!String(chunk || "").trim())
                    continue; // empty pages can't be embedded
                let embedResponse = await (0, embedding_1.generateEmbedding)(chunk);
                await (0, PG_service_1.createChunk)({
                    projectId,
                    sessionId: null,
                    pdfUrl: pdf_url,
                    content: chunk,
                    embedding: embedResponse[0],
                });
            }
        }
        else {
            let embedResponse = await (0, embedding_1.generateEmbedding)(pdfTextChunks);
            await (0, PG_service_1.createChunk)({
                projectId,
                sessionId: null,
                pdfUrl: pdf_url,
                content: pdfTextChunks,
                embedding: embedResponse[0],
            });
        }
        // for (const chunk of pdfTextChunks) {
        //   console.log(chunk);
        //   let embedResponse = await generateEmbedding(chunk);
        //   console.log("Embedding PDF chunk:", chunk);
        //   console.log("Embedding response:", embedResponse);
        //   // await createEmbeddingChunk({
        //   //   projectId: new Types.ObjectId(projectId),
        //   //   pdf_url: pdf_url,
        //   //   text: chunk,
        //   //   embedding: embedResponse[0],
        //   // });
        //   await createChunk({
        //     projectId,
        //     sessionId: null,
        //     pdfUrl: pdf_url,
        //     content: chunk,
        //     embedding: embedResponse[0],
        //   });
        // }
        return true;
    }
    catch (error) {
        // Start the fallback from scratch: pages saved before the failure would otherwise be stored twice.
        await (0, PG_service_1.deleteChunksByPdfUrl)({ pdfUrl: pdf_url, projectId }).catch(() => undefined);
        let { data, media_type } = await (0, chat_utility_1.imageUrlToBase64)(pdf_url);
        let getTextResp = await (0, chat_utility_1.extractTextFromImageBuffer)(data, media_type);
        if (Array.isArray(getTextResp)) {
            for (const chunk of getTextResp) {
                let embedResponse = await (0, embedding_1.generateEmbedding)(chunk);
                await (0, PG_service_1.createChunk)({
                    projectId,
                    sessionId: null,
                    pdfUrl: pdf_url,
                    content: chunk,
                    embedding: embedResponse[0],
                });
            }
        }
        else {
            let embedResponse = await (0, embedding_1.generateEmbedding)(getTextResp);
            await (0, PG_service_1.createChunk)({
                projectId,
                sessionId: null,
                pdfUrl: pdf_url,
                content: getTextResp,
                embedding: embedResponse[0],
            });
        }
    }
};
exports.storeEmbeddingChunksForPDF = storeEmbeddingChunksForPDF;
const getTextForAiFromProject = async ({ userText, projectId, topK = 3, }) => {
    // An attachment-only message has no text to search with, and a knowledge-store outage must not stop
    // the chat: both answer without project context.
    let matchedChunks = [];
    if (String(userText || "").trim()) {
        try {
            const embedResponse = await (0, embedding_1.generateEmbedding)(userText);
            const userEmbedding = embedResponse[0]; // number[]
            matchedChunks = await (0, PG_service_1.searchChunksByProject)({
                projectId,
                embedding: userEmbedding,
                limit: topK,
                minSimilarity: 0.6,
            });
        }
        catch (error) {
            console.log("Project knowledge search failed, answering without it:", error?.message);
        }
    }
    if (!matchedChunks || matchedChunks.length === 0) {
        return `
You are an AI assistant.
User question: ${userText}
`;
    }
    const contextText = matchedChunks
        .map((r) => r.content.replace(/^(Assistant|User):\s*/i, ""))
        .join("\n\n");
    return `
You are an AI assistant. Use the following context to answer the user's question:

${contextText}

User question: ${userText}
`;
};
exports.getTextForAiFromProject = getTextForAiFromProject;
// export const getTextForAiFromProject = async ({
//   userText,
//   projectId,
//   topK = 3,
// }: {
//   userText: string;
//   projectId: string;
//   topK?: number;
// }) => {
//   const embedResponse = await generateEmbedding(userText);
//   const userEmbedding = embedResponse[0];
//   await createEmbeddingChunk({
//     projectId: new Types.ObjectId(projectId),
//     text: userText,
//     embedding: userEmbedding,
//   });
//   const embeddingChunks = await findAllEmbeddingChunks({
//     query: { projectId: new Types.ObjectId(projectId) },
//   });
//   if (!embeddingChunks || embeddingChunks.length === 0) return "";
//   // 1. Calculate cosine similarity
//   const similarities = embeddingChunks.map((chunk) => ({
//     chunk,
//     score: calculateCosineSimilarity(userEmbedding, chunk.embedding),
//   }));
//   console.log(
//     "Similarities:",
//     similarities.map((s) => s.score)
//   );
//   // 2. Sort descending
//   similarities.sort((a, b) => b.score - a.score);
//   // 3. Filter based on threshold (>= 0.60)
//   const threshold = 0.6;
//   const filtered = similarities.filter((s) => s.score >= threshold);
//   // 4. If filtered has results, use them, else fallback to just top K
//   const selectedChunks =
//     filtered.length > 0 ? filtered.slice(0, topK) : similarities.slice(0, topK);
//   // 5. Extract text
//   const contextText = selectedChunks
//     .map((s) => s.chunk.text.replace(/^(Assistant|User):\s*/i, ""))
//     .join("\n\n");
//   console.log("Selected context text for RAG:", contextText);
//   return `
// You are an AI assistant. Use the following context to answer the user's question:
// ${contextText}
// User question: ${userText}
// `;
// };
//# sourceMappingURL=RAG.system.js.map