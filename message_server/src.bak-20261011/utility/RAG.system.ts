import axios from "axios";
import { findGPTs } from "../services/GPTs.service";
import { findAllMessages } from "../services/message.service";
import { getChatMessages, keyExists } from "../services/redis.service";
import { findSession } from "../services/session.service";
import {
  calculateCosineSimilarity,
  extractTextFromMultiMedia,
  fileToText,
  generateEmbedding,
} from "./embedding";
// import {
//   createEmbeddingChunk,
//   findAllEmbeddingChunks,
// } from "../services/embeddingChunk.service";
import { Types } from "mongoose";
import {
  createChunk,
  findAllChunksByProject,
  searchChunksByProject,
} from "../services/PG.service";
import { extractTextFromImageBuffer, imageUrlToBase64 } from "./chat.utility";

const collerctionAllMessagesAndMerge = async (sessionId: string) => {
  let session = await findSession({ query: { _id: sessionId } });

  let allMessages = await findAllMessages({ query: { sessionId } });

  let key = `chat:${sessionId}:${session.userId.toString()}`;

  let systemPrompt = "You are a helpful assistant.";
  if (await keyExists(key)) {
    let getAllMessage = await getChatMessages(key);
    allMessages = [...getAllMessage, ...allMessages];
  }

  if (session.newsId && session.newsId.toString() !== "") {
    let fetchNews = await axios.get(
      `http://localhost:5005/news/internal/details/${session.newsId}`
    );

    let news = fetchNews.data;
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
    let getGPTs = await findGPTs({ query: { _id: session.gptId } });

    systemPrompt = getGPTs.instructions;
  }

  let formateData = [
    `sessionTitle: ${session.title} \nsystemPrompt: ${systemPrompt} \nstart messages:`,
  ];

  allMessages.forEach((msg) => {
    formateData.push(
      `${msg.role.toLocaleLowerCase() === "user" ? "User" : "Assistant"}: ${
        msg.message
      }`
    );
  });

  return formateData;
};

export const storeEmbeddingChunksAndText = async ({
  projectId,
  sessionId,
}: {
  projectId: string;
  sessionId: string;
}) => {
  let text = await collerctionAllMessagesAndMerge(sessionId);

  for (const chunk of text) {
    let embedResponse = await generateEmbedding(chunk);
    console.log("Embedding text:", chunk);
    console.log("Embedding response:", embedResponse);

    // await createEmbeddingChunk({
    //   projectId: new Types.ObjectId(projectId),
    //   sessionId: new Types.ObjectId(sessionId),
    //   text: chunk,
    //   embedding: embedResponse[0],
    // });

    await createChunk({
      projectId,
      sessionId,
      pdfUrl: null,
      content: chunk,
      embedding: embedResponse[0],
    });
  }

  let getData = await findAllChunksByProject({ projectId, limit: 1000 });
  console.log(getData, "getData-----------------");

  return true;
};

export const storeEmbeddingChunksForPDF = async ({
  projectId,
  pdf_url,
}: {
  projectId: string;
  pdf_url: string;
}) => {
  console.log("Storing embedding chunks for PDF:", pdf_url);
  try {
    // Fetch and process PDF content here (not implemented in this snippet)
    // const pdfTextChunks = await fileToText(pdf_url);
    const pdfTextChunks = await extractTextFromMultiMedia(pdf_url);
    console.log("Text Chunks:", pdfTextChunks.length);
    if (Array.isArray(pdfTextChunks)) {
      for (const chunk of pdfTextChunks) {
        console.log(chunk, "-=-=-=-=-=-=-=-=-=-");

        let embedResponse = await generateEmbedding(chunk);
        console.log("Embedding PDF chunk:-=-=-=", chunk);
        console.log("Embedding response:-=-=-=-", embedResponse);

        await createChunk({
          projectId,
          sessionId: null,
          pdfUrl: pdf_url,
          content: chunk,
          embedding: embedResponse[0],
        });
      }
    } else {
      let embedResponse = await generateEmbedding(pdfTextChunks);
      console.log("Embedding PDF chunk:2132321", pdfTextChunks);
      console.log("Embedding response:154546", embedResponse);

      await createChunk({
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
  } catch (error) {
    let { data, media_type } = await imageUrlToBase64(pdf_url);
    let getTextResp = await extractTextFromImageBuffer(data, media_type);
    console.log(getTextResp, "--------------------------------");
    if (Array.isArray(getTextResp)) {
      for (const chunk of getTextResp) {
        console.log(chunk, "-=-=-=-=-=-=-=-=-=-");

        let embedResponse = await generateEmbedding(chunk);
        console.log("Embedding PDF chunk:-=-=-=", chunk);
        console.log("Embedding response:-=-=-=-", embedResponse);

        await createChunk({
          projectId,
          sessionId: null,
          pdfUrl: pdf_url,
          content: chunk,
          embedding: embedResponse[0],
        });
      }
    } else {
      let embedResponse = await generateEmbedding(getTextResp);
      console.log("Embedding PDF chunk:2132321", getTextResp);
      console.log("Embedding response:154546", embedResponse);

      await createChunk({
        projectId,
        sessionId: null,
        pdfUrl: pdf_url,
        content: getTextResp,
        embedding: embedResponse[0],
      });
    }
  }
};

export const getTextForAiFromProject = async ({
  userText,
  projectId,
  topK = 3,
}: {
  userText: string;
  projectId: string;
  topK?: number;
}) => {
  const embedResponse = await generateEmbedding(userText);
  const userEmbedding = embedResponse[0]; // number[]

  await createChunk({
    projectId,
    sessionId: null,
    pdfUrl: null,
    content: userText,
    embedding: embedResponse[0],
  });

  const matchedChunks = await searchChunksByProject({
    projectId,
    embedding: userEmbedding,
    limit: topK,
    minSimilarity: 0.6,
  });

  console.log(matchedChunks, "-------------");

  if (!matchedChunks || matchedChunks.length === 0) {
    console.log("nooooo matchhhhhhhhhhhhhh");

    return `
You are an AI assistant.
User question: ${userText}
`;
  }

  const contextText = matchedChunks
    .map((r) => r.content.replace(/^(Assistant|User):\s*/i, ""))
    .join("\n\n");

  console.log(contextText, "contextText-----------");

  return `
You are an AI assistant. Use the following context to answer the user's question:

${contextText}

User question: ${userText}
`;
};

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
