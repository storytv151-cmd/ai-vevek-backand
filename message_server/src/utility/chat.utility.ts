import { ChatCompletionChunk } from "openai/resources";
import { toFile } from "openai";
import { isCreditError } from "./modelAvailability";
import {
  CLAUDE_AI_PROVIDER,
  DEEPSEEK_AI_PROVIDER,
  GEMINI_AI_PROVIDER,
  GROK_AI_PROVIDER,
  KIMI_AI_PROVIDER,
  OPEN_AI_PROVIDER,
  OPEN_ROUTER_PROVIDER,
  PERPLEXITY_AI_PROVIDER,
} from "../server";
import {
  getChatMessagesfromRedis,
  keyExists,
  mutateChatMessages,
  shadowKeyWithExpireTime,
  updateChatContext,
} from "../services/redis.service";
import { createMessage, findAllMessages } from "../services/message.service";
import {
  createSession,
  deleteAllSessions,
  findSession,
  updateSession,
} from "../services/session.service";
import { Types } from "mongoose";
import axios from "axios";
import { uploadMediaToS3 } from "../services/image.service";
import {
  createPartFromUri,
  createUserContent,
  createModelContent,
} from "@google/genai";
import { redisClient } from "./startServer";
// import { encode } from "@toon-format/toon";
// let toon: typeof import("@toon-format/toon") | null = null;

// async function getToon() {
//   if (!toon) {
//     toon = await import("@toon-format/toon");
//   }
//   return toon;
// }

export async function initializeChatContextForStream(key) {
  const sessionId = key.split(":")[1];
  try {
    // Shadow key first, so the sweeper never sees a freshly loaded cache without one and drops it.
    await shadowKeyWithExpireTime(`shadow_${key}`, 3600);
    if (!(await keyExists(key))) {
      // console.log("Key does not exist. Initializing chat context.");

      // console.log("user", user, "model", session);

      const chatHistoryFromDB = await findAllMessages({
        query: { sessionId },
        sort: { createdAt: 1 },
      });
      const sanitiedHistory = chatHistoryFromDB.filter(Boolean) || [];
      // console.log("sanitiedHistory", sanitiedHistory);

      // HSETNX: if another request created the cache meanwhile, keep its (newer) content.
      await redisClient.hSetNX(key, "message", JSON.stringify(sanitiedHistory));
    }
  } catch (error) {
    console.error("Error initializing chat context:", error);
    throw error;
  }
}

export const extractTextFromChunk = ({ chunk }: { chunk: any }) => {
  // console.log(chunk, "chunk------------");
  // console.log(
  //   chunk?.response?.output[1]?.content,
  //   "chunk...response....output-------------"
  // );
  // console.log(chunk?.response?.text, "chunk...response....output-------------");
  // console.log(
  //   chunk?.choices[0]?.delta,
  //   "chunk...choicessss........delta-------------"
  // );

  if (chunk.type == "response.output_text.delta") {
    return chunk.delta;
  }
  if (!chunk) return "";

  return (chunk as ChatCompletionChunk)?.choices?.[0]?.delta?.content ?? "";
};

// Streamed replies: a provider that sends nothing for this long is cut off (SDK timeouts only cover the
// wait for the first byte).
export const STREAM_IDLE_MS = 120000;

export async function* withIdleTimeout<T>(stream: AsyncIterable<T>, idleMs: number): AsyncGenerator<T> {
  const iterator = stream[Symbol.asyncIterator]();
  let finished = false;
  try {
    while (true) {
      let timer: NodeJS.Timeout;
      const idle = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`The AI provider sent nothing for ${Math.round(idleMs / 1000)} s`)),
          idleMs
        );
      });
      let next: IteratorResult<T>;
      try {
        next = await Promise.race([iterator.next(), idle]);
      } finally {
        clearTimeout(timer);
      }
      if (next.done) {
        finished = true;
        return;
      }
      yield next.value;
    }
  } finally {
    // Stop the underlying request when the loop ends early (stall, error or break).
    if (!finished) Promise.resolve(iterator.return?.()).catch(() => undefined);
  }
}

// Only the most recent turns are sent to the model: whole sessions grow without bound and eventually
// exceed the context window (and the bill) on every message.
const MAX_HISTORY_MESSAGES = 40;
const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const isImageFile = (url: string) => IMAGE_EXTENSIONS.some((ext) => String(url).toLowerCase().split(/[?#]/)[0].endsWith(ext));
const isPdfFile = (url: string) => String(url).toLowerCase().split(/[?#]/)[0].endsWith(".pdf");
const absoluteUrl = (url: string) =>
  /^(https?:|data:)/i.test(url) ? url : `${(process.env.BASE_URL || "").replace(/\/+$/, "")}/${String(url).replace(/^\/+/, "")}`;

// A stored previous_response_id can expire or belong to another provider; such calls fail with 4xx.
const isPreviousResponseError = (error: any) =>
  [400, 404].includes(error?.status) &&
  (/previous|response/i.test(String(error?.message || "")) ||
    error?.code === "context_length_exceeded" ||
    /context (window|length)|maximum context|too (long|large)/i.test(String(error?.message || "")));

// Gemini can't fetch arbitrary https file URIs, so attachments are sent inline (base64), newest first,
// within a total size budget. Anything that can't be fetched becomes a short text note.
const MAX_INLINE_BYTES = 15 * 1024 * 1024;
const ownFilesOrigin = () => {
  try {
    return new URL(process.env.BASE_URL || "").origin;
  } catch {
    return "";
  }
};

// File types Gemini accepts as inline data.
const isGeminiInlineType = (mimeType: string) =>
  /^(image\/(png|jpeg|webp|heic|heif)|application\/pdf|text\/|audio\/|video\/)/i.test(String(mimeType || ""));

// Documents a model can't take as a file (Word, Excel, CSV, text): their text, or a short note.
async function attachmentAsText(url: string) {
  const name = String(url).split(/[?#]/)[0].split("/").pop();
  try {
    const allowedOrigin = ownFilesOrigin();
    if (!allowedOrigin || new URL(url).origin !== allowedOrigin) throw new Error("not on our storage");
    const { extractTextFromMultiMedia } = await import("./embedding"); // lazy: embedding imports this file
    const extracted: any = await extractTextFromMultiMedia(url);
    const text = (Array.isArray(extracted) ? extracted.join("\n") : String(extracted || "")).slice(0, 60000);
    if (text.trim()) return `[attached file ${name}]\n${text}`;
  } catch {
    // fall through to the note
  }
  return `[attachment not readable: ${name}]`;
}

async function inlineGeminiFileParts(contents: any[]) {
  let budget = MAX_INLINE_BYTES;
  const allowedOrigin = ownFilesOrigin();
  for (let i = contents.length - 1; i >= 0; i--) {
    const parts = contents[i]?.parts || [];
    for (let j = parts.length - 1; j >= 0; j--) {
      const fileData = parts[j]?.fileData;
      if (!fileData?.fileUri) continue;
      const dataUri = String(fileData.fileUri).match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
      if (dataUri) {
        parts[j] = { inlineData: { mimeType: dataUri[1] || fileData.mimeType || "application/octet-stream", data: dataUri[3] } };
        continue;
      }
      if (!/^https?:/i.test(fileData.fileUri)) continue;
      try {
        if (budget <= 0) throw new Error("attachment budget used up");
        // Only files from our own storage are downloaded here (never arbitrary or internal URLs).
        if (!allowedOrigin || new URL(fileData.fileUri).origin !== allowedOrigin) {
          throw new Error("attachment is not on our storage");
        }
        const res = await axios.get(fileData.fileUri, {
          responseType: "arraybuffer",
          timeout: 20000,
          maxContentLength: budget,
          maxRedirects: 0,
        });
        const buf = Buffer.from(res.data);
        budget -= buf.length;
        const mimeType =
          fileData.mimeType && fileData.mimeType !== "application/octet-stream"
            ? fileData.mimeType
            : String(res.headers?.["content-type"] || "application/octet-stream").split(";")[0];
        if (isGeminiInlineType(mimeType)) {
          parts[j] = { inlineData: { mimeType, data: buf.toString("base64") } };
        } else {
          // Word, Excel, CSV etc. would make Gemini reject the whole request: send their text instead.
          parts[j] = { text: await attachmentAsText(fileData.fileUri) };
        }
      } catch (error) {
        parts[j] = { text: `[attachment not available: ${String(fileData.fileUri).split("/").pop()}]` };
      }
    }
  }
  return contents;
}

export const generateChatResponseForStream = async ({
  history,
  systemPrompt,
  latestMessage,
  imageUrl,
  model,
  lastResId = "",
  isFreeModel = false,
  isMediaExists = false,
  metadata = {
    isThinkLonger: false,
    isWebSearch: false,
    isStudyAndLearn: false,
    isGenerateImage: false,
    isDeepResearch: false,
  },
}: {
  history: any;
  systemPrompt: string;
  latestMessage: string;
  imageUrl?: string[];
  model: string;
  lastResId?: string;
  isFreeModel?: boolean;
  isMediaExists: boolean;
  metadata?: {
    isThinkLonger?: boolean;
    isWebSearch?: boolean;
    isStudyAndLearn?: boolean;
    isGenerateImage?: boolean;
    isDeepResearch?: boolean;
  };
}): Promise<any> => {
  history = Array.isArray(history) ? history.slice(-MAX_HISTORY_MESSAGES) : [];
  imageUrl = Array.isArray(imageUrl) ? imageUrl : [];
  try {
    console.log(`-------------------> ${model} <-------------------`);

    if (isFreeModel == true) {
      try {
        let sanitisesHistory = await makingHistoryForOpenRouter(
          history,
          model,
          imageUrl.length == 0 ? false : true
        );

        let content = await makingContentForOpenRouter(
          imageUrl,
          latestMessage,
          model
        );

        const stream = await OPEN_ROUTER_PROVIDER.chat.completions.stream({
          model,
          messages: [
            {
              role: "system",
              content: systemPrompt,
            },
            ...sanitisesHistory,
            {
              role: "user",
              content: content,
            },
          ],
          stream: true,
        });
        // console.log(`response in ${model}`, stream);

        return { stream };
      } catch (error) {
        console.error("Error in OpenRouter model:", error?.message);
        throw error;
      }
    } else if (model.includes("gpt")) {
      let sanitisesHistory = await makingHistoryForOpenaiGPT(history, model);

      let content = await makingContentForOpenaiGPT(imageUrl, latestMessage);
      // const { encode } = await getToon();
      // console.log("content----->>>", content);
      // const toon = await import("@toon-format/toon");

      // content = encode(content);
      // console.log(content, "-==-=-=-=-");

      if (metadata.isWebSearch || metadata.isStudyAndLearn) {
        model = "gpt-4.1-mini";
      }
      const createGptResponse = (prevId: string, withReasoning: boolean) =>
        OPEN_AI_PROVIDER.responses.create({
          model,
          instructions: systemPrompt,
          input: [
            ...(prevId === "" ? sanitisesHistory : []),
            {
              role: "user",
              content,
            },
          ],
          ...(prevId != "" ? { previous_response_id: prevId } : {}),
          ...(metadata.isWebSearch || metadata.isStudyAndLearn
            ? { tools: [{ type: "web_search" }] }
            : {}),
          stream: true,
          truncation: "auto",
          ...(withReasoning && /^gpt-5/i.test(model) ? { reasoning: { effort: "minimal" } } : {}),
        } as any);
      const sendGpt = async (prevId: string) => {
        try {
          return await createGptResponse(prevId, true);
        } catch (error) {
          // Pro, chat-latest and newer GPT-5 variants don't accept the "minimal" reasoning effort.
          if (
            error?.status === 400 &&
            (String(error?.param || "").startsWith("reasoning") ||
              /reasoning|effort|'minimal'/i.test(String(error?.message || "")))
          ) {
            return await createGptResponse(prevId, false);
          }
          throw error;
        }
      };
      let response;
      try {
        response = await sendGpt(lastResId);
      } catch (error) {
        if (!lastResId || !isPreviousResponseError(error)) throw error;
        console.log("previous_response_id rejected, resending with history:", error?.message);
        response = await sendGpt("");
      }
      // console.log(`response in ${model}`, response);

      const iterator = response[Symbol.asyncIterator]();

      return {
        stream: iterator,
      };
    } else if (model.includes("grok")) {
      imageUrl = imageUrl || [];

      // console.log(history, "history--------");

      // const content = await buildGrokContent(imageUrl, latestMessage);
      // console.log(JSON.stringify(content), "content");
      // const sanitisedHistory = await convertHistoryForGrok(history);
      let sanitisedHistory = await makingHistoryForOpenaiGPT(history, model);

      let content = await makingContentForOpenaiGPT(imageUrl, latestMessage);

      const createGrokResponse = (prevId: string) =>
        GROK_AI_PROVIDER.responses.create({
          model,
          input: [
            {
              role: "system",
              content: systemPrompt,
            },
            ...(prevId === "" ? sanitisedHistory : []),
            {
              role: "user",
              content: latestMessage,
            },
          ],
          ...(prevId != "" ? { previous_response_id: prevId } : {}),
          stream: true,
        } as any);
      let r;
      try {
        r = await createGrokResponse(lastResId);
      } catch (error) {
        if (lastResId && isPreviousResponseError(error)) {
          console.log("Grok previous_response_id rejected, resending with history:", error?.message);
          r = await createGrokResponse("").catch(async (retryError) => {
            if (retryError?.status !== 400) throw retryError;
            sanitisedHistory = [];
            return createGrokResponse("");
          });
        } else if (!lastResId && sanitisedHistory.length > 0 && error?.status === 400) {
          console.log("Grok rejected the history, answering without it:", error?.message);
          sanitisedHistory = [];
          r = await createGrokResponse("");
        } else {
          throw error;
        }
      }
      // const r = await GROK_AI_PROVIDER.chat.completions.create({
      //   model,
      //   messages: [
      //     {
      //       role: "system",
      //       content: [{ type: "text", text: systemPrompt }],
      //     },
      //     ...sanitisedHistory,
      //     {
      //       role: "user",
      //       content,
      //     },
      //   ],
      //   stream: true,
      // });

      const iterator = r[Symbol.asyncIterator]();
      return { stream: iterator };
    } else if (model.includes("deepseek")) {
      imageUrl = imageUrl || [];

      // DeepSeek chat models are text-only: image parts make the request fail.
      const content = await buildDeepseekContent(imageUrl, latestMessage);
      const sanitisedHistory = await convertHistoryForDeepseek(history);

      const r = await DEEPSEEK_AI_PROVIDER.chat.completions.create({
        model,
        messages: [
          {
            role: "system",
            content: [{ type: "text", text: systemPrompt }],
          },
          ...sanitisedHistory,
          {
            role: "user",
            content,
          },
        ],
        stream: true,
      });

      const iterator = r[Symbol.asyncIterator]();
      return { stream: iterator };
    } else if (model.includes("sonar")) {
      imageUrl = imageUrl || [];

      // History isn't sent to Perplexity (it requires strict user/assistant alternation), so old
      // attachments are not downloaded either.
      const content = await buildPerplexityContent(imageUrl, latestMessage);

      const r = await PERPLEXITY_AI_PROVIDER.chat.completions.create({
        model,
        messages: [
          {
            role: "system",
            content: [{ type: "text", text: systemPrompt }],
          },
          // ...sanitisedHistory,
          {
            role: "user",
            content,
          },
        ],
        stream: true,
      });

      const iterator = r[Symbol.asyncIterator]();
      return { stream: iterator };
    } else if (model.includes("claude")) {
      const content = await buildClaudeContent(imageUrl, latestMessage);

      const sanitisedHistory = await convertHistoryForClaude(history);
      // const sanitisedHistory = await convertHistoryForGrok(history);

      const claudeHistory = sanitisedHistory.filter(
        (m) => m.role === "user" || m.role === "assistant"
      );

      const r = await CLAUDE_AI_PROVIDER.messages.stream({
        model,
        max_tokens: 4096,

        system: systemPrompt, // ✅ correct

        messages: [
          ...claudeHistory,
          {
            role: "user",
            content,
          },
        ],
      });

      // const iterator = r[Symbol.asyncIterator]();
      return { stream: r };
    } else if (model.includes("kimi")) {
      let sanitisesHistory = await makingHistoryForKimi(history);

      // if (history) {
      // console.log(history, "========");

      // Retired model names are replaced before this point (resolveChatModel); this is the last resort.
      const KIMI_FALLBACK_MODEL = "kimi-k2.6";

      let content = await buildKimiContent(imageUrl, latestMessage);
      // Text-only history (chats with attachments are answered by Gemini, see the message controller).
      const kimiHistory = history.slice(-20)
        .filter((h) => typeof h?.message === "string" && h.message.trim() !== "")
        .map((h) => ({ role: h.role === "BOT" ? "assistant" : "user", content: h.message }));

      // const response = await KIMI_AI_PROVIDER.responses.create({
      //   model: "moonshot-v1-8k-vision-preview", //kimi-k2-thinking //kimi-k2-turbo-preview
      //   input: [
      //     {
      //       role: "system",
      //       content: systemPrompt,
      //     },
      //     // ...sanitisesHistory,
      //     {
      //       role: "user",
      //       content: content.openAiContent,
      //     },
      //   ],
      //   stream: true,
      //   // max_completion_tokens: 500,
      //   // store: true,
      //   ...(lastResId != "" ? { previous_response_id: lastResId } : {}),
      // });
      const kimiRequest = (kimiModel: string, withHistory: boolean) =>
        KIMI_AI_PROVIDER.chat.completions.create({
          model: kimiModel,
          messages: [
            {
              role: "system",
              content: systemPrompt,
            },
            ...((withHistory ? kimiHistory : []) as any[]),
            {
              role: "user",
              content: content.openAiContent,
            },
          ],
          stream: true,
          max_completion_tokens: 4096,
          store: false,
          ...(lastResId != "" ? { prompt_cache_key: lastResId } : {}),
        } as any);
      let response: any;
      try {
        response = await kimiRequest(model, true);
      } catch (error) {
        if (model === KIMI_FALLBACK_MODEL || ![400, 404].includes(error?.status)) throw error;
        console.log(`Kimi model ${model} rejected, using ${KIMI_FALLBACK_MODEL}:`, error?.message);
        response = await kimiRequest(KIMI_FALLBACK_MODEL, true);
      }

      return {
        stream: response,
      };
    } else {
      try {
        let sanitisesHistory = await makingHistoryForGemini(history);

        const content = await makingContentForGemini(
          sanitisesHistory,
          imageUrl,
          latestMessage
        );

        if (
          metadata.isWebSearch ||
          metadata.isStudyAndLearn ||
          metadata.isDeepResearch
        ) {
          model = "gemini-2.5-flash";
        }

        const isGemma = model.includes("gemma");
        const thinkingBudget = metadata.isThinkLonger
          ? 10000
          : metadata.isWebSearch
            ? 13000
            : metadata.isStudyAndLearn
              ? 5000
              : metadata.isDeepResearch
                ? 20000
                : 0;
        // Pro models can't switch thinking off (budget 0 is rejected): leave them on their default.
        const canDisableThinking = !model.includes("pro");

        const legacyPrompt = JSON.stringify(content);
        let geminiContents: any[] = await inlineGeminiFileParts(JSON.parse(legacyPrompt));
        if (isGemma) {
          // Gemma takes no config/systemInstruction: put the instructions in the first turn instead.
          geminiContents = [createUserContent([systemPrompt]), createModelContent(["Understood."]), ...geminiContents];
        }

        const geminiRequest = (contents: any) => GEMINI_AI_PROVIDER.models.generateContentStream({
          model,
          contents,
          ...(!isGemma
            ? {
              config: {
                ...(thinkingBudget > 0 || canDisableThinking
                  ? {
                    thinkingConfig: {
                      thinkingBudget,
                      includeThoughts: metadata.isThinkLonger ? true : false,
                    },
                  }
                  : {}),
                systemInstruction: systemPrompt,
                // ...(metadata.isWebSearch ||
                //   metadata.isStudyAndLearn ||
                //   metadata.isDeepResearch
                //   ? {
                tools: [
                  {
                    // This activates Google's web search tool
                    // enterpriseWebSearch:{},
                    googleSearch: {},
                    // googleSearchRetrieval:{}
                  },
                ],
                // }
                // : {}),
              },
            }
            : {}),
        });

        let response;
        try {
          response = await geminiRequest(geminiContents);
        } catch (error) {
          if (error?.status !== 400) throw error;
          // Fallback to the previous request shape (conversation as one text prompt) so a
          // rejected attachment never blocks the chat.
          console.log("Gemini rejected structured contents, retrying as text:", error?.message);
          response = await geminiRequest(legacyPrompt);
        }

        return {
          stream: response,
        };
      } catch (error) {
        console.log("error in " + model, " ", error?.message);
        throw error;
      }
    }
  } catch (error) {
    // Let the caller report it to the user (returning undefined only hid the real cause).
    console.log(`error in ${model}`, error?.message);
    throw error;
  }
};

// export const generateImageResponse = async ({
//   imageUrl = [],
//   message,
// }: {
//   imageUrl?: string[];
//   message: string;
// }) => {
//   try {
//     let url = "";
//     let text = "";

//     // console.log(
//     //   "Generating image for message:",
//     //   message,
//     //   "with imageUrl:",
//     //   imageUrl
//     // );

//     let content: any = [{ text: message }];

//     if (imageUrl.length > 0) {
//       for (const imgUrl of imageUrl) {
//         const responseBuffer = await axios.get(imgUrl, {
//           responseType: "arraybuffer",
//         });
//         let base64Data = Buffer.from(responseBuffer.data).toString("base64");
//         content.push({
//           inlineData: {
//             mimeType: "image/png",
//             data: base64Data,
//           },
//         });
//       }
//     }

//     const response = await GEMINI_AI_PROVIDER.models.generateContent({
//       model: "gemini-2.5-flash-image",
//       contents: content,
//     });
//     // console.log("response in image generation", response);

//     for (const part of response.candidates[0].content.parts) {
//       console.log("part in image generation", part);

//       if (part.text) {
//         console.log(part.text);
//         text += part.text;
//       } else if (part.inlineData) {
//         console.log("check--->>", part.inlineData);

//         const imageData = part.inlineData.data;
//         const buffer = Buffer.from(imageData, "base64");
//         let data = await uploadMediaToS3(
//           "ai_generated",
//           buffer,
//           "image/png",
//           "ai_image.png"
//         );
//         url = data.url;
//         console.log("Image saved ", url);
//       }
//     }
//     return { url, text };

//     // const response = await OPEN_AI_PROVIDER.responses.create({
//     //   model: "gpt-4.1-mini",
//     //   input: message,

//     //   tools: [{ type: "image_generation", output_format: "png" }],
//     // });
//     // console.log("response in image generation", response);
//     // console.log("response in image generation----", response.output[0].content);

//     // const imageData = response.output
//     //   .filter((output) => output.type === "image_generation_call")
//     //   .map((output) => output.result);

//     // if (imageData.length > 0) {
//     //   const imageBase64 = imageData[0];
//     //   const buffer = Buffer.from(imageBase64, "base64");

//     //   let data = await uploadMediaToS3(
//     //     "ai_generated",
//     //     buffer,
//     //     "image/png",
//     //     "ai_image.png"
//     //   );
//     //   url = data.url;
//     //   console.log("url in image generation", url);
//     // }
//   } catch (error) {
//     console.log("error in image generation", error);
//     return { url: "no-image", text: "Sorry, unable to generate image" };
//   }
// };

// import axios from "axios"; // assumed present
// import { GEMINI_AI_PROVIDER } from "./providers"; // assumed present
// import { uploadMediaToS3 } from "./s3"; // assumed present

// Image generation with OpenAI (images.edit when the user attached photos, images.generate otherwise).
// On failure the result carries `error` (a reason the user can read) and no usable url; the provider's
// real error is logged with the request context.
// Tried in order; a model the account can't use ("does not exist", 403, 404) moves on to the next one.
// Override with OPENAI_IMAGE_MODELS (comma separated).
const OPENAI_IMAGE_MODELS = (process.env.OPENAI_IMAGE_MODELS || "gpt-image-2.6-flare,gpt-image-2.5-flare,gpt-image-2")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const isModelMissingError = (error: any) =>
  [403, 404].includes(error?.status) ||
  error?.code === "model_not_found" ||
  /does not exist|must be verified|do(es)? not have access/i.test(`${error?.message || ""}`);
const IMAGE_PROVIDER_TIMEOUT_MS = 180000;

type ImageInput = { mimeType: string; data: string };

// One line with everything a provider error carries (SDK errors keep the useful part in status/code/type).
const describeProviderError = (error: any) => {
  const parts = [
    error?.status ? `status=${error.status}` : "",
    error?.code ? `code=${error.code}` : "",
    error?.type ? `type=${error.type}` : "",
    error?.request_id || error?.requestID ? `requestId=${error.request_id || error.requestID}` : "",
    `message=${String(error?.message ?? error).slice(0, 1000)}`,
  ];
  return parts.filter(Boolean).join(" ");
};

const isSafetyError = (error: any) =>
  /moderation_blocked|content_policy_violation|safety|prohibited|blocked/i.test(
    `${error?.code || ""} ${error?.type || ""} ${error?.message || ""}`
  );

const isTimeoutError = (error: any) =>
  /timeout|timed out|ETIMEDOUT|ECONNABORTED|deadline/i.test(`${error?.code || ""} ${error?.name || ""} ${error?.message || ""}`);

// The reason shown to the user: clear, without provider internals.
const imageFailureReason = (error: any) => {
  if (isCreditError(error) || [401, 403].includes(error?.status))
    return "Image generation is unavailable right now. Please try again later.";
  if (error?.status === 429) return "Image generation is busy right now. Please try again in a minute.";
  if (isSafetyError(error))
    return "This photo or prompt was blocked by the image safety filter. Please try a different photo or prompt.";
  if (isTimeoutError(error)) return "Image generation took too long. Please try again.";
  return "Image generation failed. Please try again.";
};

// The real type of the bytes: storage sometimes answers application/octet-stream, and a wrong label makes
// providers reject the file.
const sniffImageMime = (buffer: Buffer, fallback?: string) => {
  if (buffer.length >= 12) {
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
    if (buffer.toString("latin1", 0, 4) === "RIFF" && buffer.toString("latin1", 8, 12) === "WEBP") return "image/webp";
    if (buffer.toString("latin1", 0, 4) === "GIF8") return "image/gif";
    if (buffer.toString("latin1", 4, 8) === "ftyp") {
      const brand = buffer.toString("latin1", 8, 12);
      if (/^(heic|heix|hevc|hevx|mif1|msf1)$/.test(brand)) return "image/heic";
      if (/^avi[fs]$/.test(brand)) return "image/avif";
    }
  }
  return fallback && /^image\//.test(fallback) ? fallback.split(";")[0].trim() : "image/png";
};

// Download one input image (our own storage). One retry: a just-uploaded object can take a moment to appear.
const loadInputImage = async (imgUrl: string): Promise<ImageInput> => {
  if (imgUrl.startsWith("data:")) {
    const base64 = imgUrl.split(",")[1] ?? "";
    if (!base64) throw new Error("empty data URI");
    const declared = imgUrl.match(/^data:([^;,]+)/)?.[1];
    return { mimeType: sniffImageMime(Buffer.from(base64, "base64"), declared), data: base64 };
  }
  let lastError: any;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await axios.get(imgUrl, { responseType: "arraybuffer", timeout: 30000 });
      const buffer = Buffer.from(res.data);
      if (buffer.length === 0) throw new Error("empty file");
      return { mimeType: sniffImageMime(buffer, res.headers?.["content-type"]), data: buffer.toString("base64") };
    } catch (error) {
      lastError = error;
      if (attempt === 1) await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw lastError;
};

const generateImageWithOpenAI = async (message: string, inputs: ImageInput[]): Promise<string> => {
  const prompt = message?.trim() || "Create a beautiful, high quality image.";
  const options = { timeout: IMAGE_PROVIDER_TIMEOUT_MS, maxRetries: 1 };
  // The edit endpoint only takes png, jpeg and webp.
  const usable = inputs.filter((img) => /^image\/(png|jpeg|webp)$/.test(img.mimeType));
  if (usable.length < inputs.length) {
    const error: any = new Error(
      `OpenAI image edit does not accept: ${inputs.filter((i) => !usable.includes(i)).map((i) => i.mimeType).join(", ")}`
    );
    error.code = "unsupported_input_image";
    throw error;
  }
  const files = await Promise.all(
    usable.map((img, i) =>
      toFile(Buffer.from(img.data, "base64"), `input_${i}.${img.mimeType.split("/")[1]}`, { type: img.mimeType })
    )
  );
  let result: any = null;
  for (let m = 0; m < OPENAI_IMAGE_MODELS.length; m++) {
    const model = OPENAI_IMAGE_MODELS[m];
    try {
      result = await callOpenAIImage(model, prompt, files, options);
      break;
    } catch (error: any) {
      if (m === OPENAI_IMAGE_MODELS.length - 1 || !isModelMissingError(error)) throw error;
      console.error(`[image-gen] openai model unavailable model=${model} ${describeProviderError(error)} (trying ${OPENAI_IMAGE_MODELS[m + 1]})`);
    }
  }
  const first = result?.data?.[0];
  if (first?.b64_json) return first.b64_json;
  if (first?.url) {
    const res = await axios.get(first.url, { responseType: "arraybuffer", timeout: 60000 });
    return Buffer.from(res.data).toString("base64");
  }
  throw new Error("OpenAI returned no image");
};

const callOpenAIImage = (model: string, prompt: string, files: any[], options: any): Promise<any> =>
  files.length
    ? OPEN_AI_PROVIDER.images.edit(
        {
          model,
          prompt,
          quality: "medium",
          image: files,
        },
        options
      )
    : OPEN_AI_PROVIDER.images.generate(
        {
          model,
          prompt,
          quality: "medium",
          size: "1024x1024",
        },
        options
      );

export const generateImageResponse = async ({
  imageUrl = [],
  message,
  context = {},
}: {
  imageUrl?: string[];
  message: string;
  // Only for the logs (userId, sessionId, ...).
  context?: Record<string, any>;
}): Promise<{ url: string; text: string; error?: string }> => {
  const requested = (Array.isArray(imageUrl) ? imageUrl : []).filter(Boolean);
  const startedAt = Date.now();
  const ctx = () =>
    `${Object.entries(context).map(([k, v]) => `${k}=${v}`).join(" ")} promptChars=${(message || "").length} inputImages=${requested.length} ms=${Date.now() - startedAt}`.trim();
  const fail = (error: string) => ({ url: "no-image", text: "", error });
  console.log(`[image-gen] start ${ctx()}`);

  try {
    // 1) Input images (image-to-image). A photo that can't be read is an error: generating without it
    //    would return a picture of somebody else.
    const inputs: ImageInput[] = [];
    for (const imgUrl of requested) {
      try {
        const input = await loadInputImage(imgUrl);
        console.log(`[image-gen] input ok url=${imgUrl.startsWith("data:") ? "data-uri" : imgUrl} mime=${input.mimeType} bytes=${Math.round((input.data.length * 3) / 4)}`);
        inputs.push(input);
      } catch (error: any) {
        console.error(`[image-gen] FAILED stage=input url=${imgUrl.slice(0, 300)} ${describeProviderError({ ...error, status: error?.response?.status, message: error?.message })} ${ctx()}`);
        return fail("We couldn't read the photo you uploaded. Please upload it again.");
      }
    }

    // 2) OpenAI.
    let generated: { data: string; mimeType: string; text: string };
    try {
      const b64 = await generateImageWithOpenAI(message, inputs);
      generated = { data: b64, mimeType: "image/png", text: "" };
    } catch (error: any) {
      console.error(`[image-gen] FAILED stage=provider provider=openai models=${OPENAI_IMAGE_MODELS.join(",")} ${describeProviderError(error)} ${ctx()}`);
      return fail(imageFailureReason(error));
    }

    // 3) Keep our own copy.
    try {
      const ext = generated.mimeType.split("/")[1] || "png";
      const uploaded = await uploadMediaToS3(
        "media",
        Buffer.from(generated.data, "base64"),
        generated.mimeType,
        `images_${Date.now()}.${ext}`
      );
      if (!uploaded?.url) throw new Error("storage returned no url");
      console.log(`[image-gen] ok url=${uploaded.url} ${ctx()}`);
      return { url: uploaded.url, text: generated.text };
    } catch (error: any) {
      console.error(`[image-gen] FAILED stage=storage ${describeProviderError(error)} ${ctx()}`);
      return fail("The image was created but could not be saved. Please try again.");
    }
  } catch (error: any) {
    console.error(`[image-gen] FAILED stage=unexpected ${describeProviderError(error)} ${ctx()}`, error?.stack);
    return fail("Image generation failed. Please try again.");
  }
};

export const generateVideoResponse = async ({
  message,
}: {
  message: string;
}) => {
  console.log("-------- video generating --------");

  try {
    let operation = await GEMINI_AI_PROVIDER.models.generateVideos({
      model: "veo-2.0-generate-001",
      prompt: message || "A visually stunning cinematic shot.",
    });

    // Wait for the video (at most ~6 minutes; generation usually takes 1-3).
    const deadline = Date.now() + 6 * 60 * 1000;
    while (!operation.done) {
      if (Date.now() > deadline) throw new Error("Video generation timed out");
      await new Promise((resolve) => setTimeout(resolve, 10000)); // Wait 10 seconds before next check
      operation = await GEMINI_AI_PROVIDER.operations.getVideosOperation({ operation: operation });
    }

    const vid = operation?.response?.generatedVideos?.[0];
    if (!vid?.video) {
      return { url: "no-video", text: "Sorry, unable to generate video" };
    }

    // Google's file URI needs the API key and expires after ~2 days, so keep our own copy.
    let url = vid.video.uri || "no-video";
    try {
      const os = await import("os");
      const fs = await import("fs/promises");
      const path = await import("path");
      const tmpFile = path.join(os.tmpdir(), `video_${Date.now()}.mp4`);
      await GEMINI_AI_PROVIDER.files.download({ file: vid.video, downloadPath: tmpFile });
      const buffer = await fs.readFile(tmpFile);
      await fs.unlink(tmpFile).catch(() => undefined);
      const uploaded = await uploadMediaToS3("media", buffer, "video/mp4", `video_${Date.now()}.mp4`);
      if (uploaded?.url) url = `${(process.env.BASE_URL || "").replace(/\/+$/, "")}/${uploaded.url}`;
    } catch (error) {
      console.log("Could not copy the generated video to storage:", error?.message);
    }

    return { url, text: "Video generated successfully." };
  } catch (error) {
    console.error("error in video generation", error);
    return { url: "no-video", text: "Sorry, unable to generate video" };
  }
};

async function makingHistoryForKimi(history) {
  return history.map((msg) => {
    const role = msg.role?.toLowerCase() === "user" ? "user" : "assistant";

    // CASE 1: User has imageUrl (convert to OpenAI multimodal)
    if (msg.imageUrl && msg.imageUrl.length > 0) {
      return {
        role,
        content: [
          ...msg.imageUrl.map((url) => ({
            type: "image_url",
            image_url: { url },
          })),
          {
            type: "text",
            text: msg.message || "?", // add text even if empty
          },
        ],
      };
    }

    // CASE 2: Message already in array format (multimodal)
    if (Array.isArray(msg.message)) {
      return {
        role,
        content: msg.message, // already structured
      };
    }

    // CASE 3: Normal text message
    return {
      role,
      content: msg.message || "",
    };
  });
}

async function buildKimiContent(imageUrl, latestMessage) {
  // Build proper OpenAI multimodal content
  const openAiContent = [];

  // add image blocks
  for (const url of imageUrl || []) {
    if (!url) continue;
    openAiContent.push({
      type: "image_url",
      image_url: { url },
    });
  }

  // add text block
  openAiContent.push({
    type: "text",
    text: latestMessage || "?",
  });

  // Kimi fallback (text-only)
  let kimiText = latestMessage || "";
  for (const url of imageUrl || []) {
    kimiText += `\n[Image]: ${url}`;
  }

  return { openAiContent, kimiText };
}

async function convertHistoryForGrok(history: any[]) {
  const out = [];

  for (const h of history) {
    const role = h.role === "BOT" ? "assistant" : "user";
    const content: any[] = [];

    // Images FIRST (recommended)
    for (const img of h.imageUrl || []) {
      if (!img) continue;

      content.push({
        type: "image_url",
        image_url: {
          url: `${process.env.BASE_URL}/${img}`, // can be https:// or data:image/...base64
          detail: "high", // optional, ignored
        },
      });
    }

    if (h.message?.trim()) {
      content.push({
        type: "text",
        text: h.message,
      });
    }

    if (content.length === 0) continue;

    out.push({ role, content });
  }

  return out;
}

async function buildGrokContent(imageUrls: string[], latestMessage: string) {
  const content: any[] = [];

  for (const img of imageUrls || []) {
    if (!img) continue;

    content.push({
      type: "image_url",
      image_url: {
        url: img,
        detail: "high",
      },
    });
  }

  content.push({
    type: "text",
    text: latestMessage || "",
  });

  return content;
}

async function convertHistoryForDeepseek(history: any[]) {
  const out = [];

  for (const h of history) {
    const role = h.role === "BOT" ? "assistant" : "user";
    const content: any[] = [];

    // Text only: DeepSeek chat models don't accept images.
    if (h.message?.trim()) {
      content.push({
        type: "text",
        text: h.message,
      });
    }

    if (content.length === 0) continue;

    out.push({ role, content });
  }

  return out;
}

async function buildDeepseekContent(
  imageUrls: string[],
  latestMessage: string
) {
  const content: any[] = [];

  // Attachments can't be sent to DeepSeek; mention them so the model knows they exist.
  const attached = (imageUrls || []).filter(Boolean).length;
  content.push({
    type: "text",
    text: (latestMessage || "") + (attached ? `\n\n[${attached} attachment(s) not supported by this model]` : ""),
  });

  return content;
}

async function convertHistoryForPerplexity(history: any[]) {
  const out = [];

  for (const h of history) {
    const role = h.role === "BOT" ? "assistant" : "user";
    const content: any[] = [];

    // Images FIRST (recommended)
    const imageExtensions = [".jpg", ".jpeg", ".png", ".webp"];
    for (const img of h.imageUrl || []) {
      if (!img) continue;
      const isImage = imageExtensions.some((ext) =>
        img.toLowerCase().endsWith(ext)
      );
      let url = `${process.env.BASE_URL}/${img}`;
      let { data, media_type } = await imageUrlToBase64(url);
      if (isImage) {
        content.push({
          type: "image_url",
          image_url: {
            url: `data:${media_type};base64,${data}`,
          },
        });
      } else {
        content.push({
          type: "file_url",
          file_url: {
            url: `data:${media_type};base64,${data}`,
          },
        });
      }
    }

    if (h.message?.trim()) {
      content.push({
        type: "text",
        text: h.message,
      });
    }

    if (content.length === 0) continue;

    out.push({ role, content });
  }

  return out;
}

async function buildPerplexityContent(
  imageUrls: string[],
  latestMessage: string
) {
  const content: any[] = [];

  const imageExtensions = [".jpg", ".jpeg", ".png", ".webp"];
  for (const img of imageUrls || []) {
    if (!img) continue;
    const isImage = imageExtensions.some((ext) =>
      img.toLowerCase().endsWith(ext)
    );
    let { data, media_type } = await imageUrlToBase64(img);
    if (isImage) {
      content.push({
        type: "image_url",
        image_url: {
          url: `data:${media_type};base64,${data}`,
        },
      });
    } else {
      content.push({
        type: "file_url",
        file_url: {
          url: `data:${media_type};base64,${data}`,
        },
      });
    }
  }

  content.push({
    type: "text",
    text: latestMessage || "",
  });

  return content;
}

async function convertHistoryForClaude(history: any[]) {
  const out = [];

  for (const h of history) {
    const role = h.role === "BOT" ? "assistant" : "user";
    const content: any[] = [];

    // Claude accepts image/document blocks only in user turns, and URL documents only for PDFs.
    if (role === "user") {
      for (const url of h.imageUrl || []) {
        if (!url) continue;
        if (isImageFile(url)) {
          content.push({ type: "image", source: { type: "url", url: absoluteUrl(url) } });
        } else if (isPdfFile(url)) {
          content.push({ type: "document", source: { type: "url", url: absoluteUrl(url) } });
        }
      }
    }

    if (h.message?.trim()) {
      content.push({
        type: "text",
        text: h.message,
      });
    }

    if (content.length === 0) continue;

    out.push({ role, content });
  }

  return out;
}

async function buildClaudeContent(urls: string[], latestMessage: string) {
  const content: any[] = [];

  let skipped = 0;
  for (const url of urls || []) {
    if (!url) continue;
    if (isImageFile(url)) {
      content.push({ type: "image", source: { type: "url", url } });
    } else if (isPdfFile(url)) {
      content.push({ type: "document", source: { type: "url", url } });
    } else {
      skipped++;
    }
  }
  if (skipped) {
    latestMessage = `${latestMessage || ""}\n\n[${skipped} attachment(s) in a format this model can't read]`;
  }

  content.push({
    type: "text",
    text: latestMessage || "",
  });

  return content;
}

export async function imageUrlToBase64(url: string) {
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 20000,
    maxContentLength: 20 * 1024 * 1024,
  });

  return {
    media_type: res.headers["content-type"] || "image/jpeg",
    data: Buffer.from(res.data).toString("base64"),
  };
}

// async function convertHistoryForClaude(history) {
//   const out = [];

//   for (const h of history) {
//     const role = h.role === "BOT" ? "assistant" : "user";
//     const content: any[] = [];

//     // text
//     if (h.message?.trim()) {
//       content.push({
//         type: "text",
//         text: h.message,
//       });
//     }

//     // images (base64)
//     for (const url of h.imageUrl || []) {
//       if (!url) continue;
//       const imageBlock = await imageUrlToClaudeImage(url);
//       content.push(imageBlock);
//     }

//     if (content.length === 0) continue;

//     out.push({ role, content });
//   }

//   return out;
// }

// async function buildClaudeContent(imageUrls: string[], latestMessage: string) {
//   const content: any[] = [];

//   content.push({
//     type: "text",
//     text: latestMessage || "",
//   });

//   for (const url of imageUrls || []) {
//     if (!url) continue;
//     const imageBlock = await imageUrlToClaudeImage(url);
//     content.push(imageBlock);
//   }

//   return content;
// }

async function makingContentForOpenaiGPT(
  imageUrl: string[],
  latestMessage: string
) {
  let content;
  if (imageUrl.length > 0) {
    // console.log("PDF file detected", imageUrl);
    content = [
      {
        type: "input_text",
        text: latestMessage,
      },
    ];
    for (const imgUrl of imageUrl) {
      if (isImageFile(imgUrl)) {
        content.push({
          type: "input_image",
          image_url: imgUrl,
        });
      } else if (isPdfFile(imgUrl)) {
        content.push({
          type: "input_file",
          file_url: imgUrl,
        });
      } else if (imgUrl) {
        content.push({ type: "input_text", text: await attachmentAsText(imgUrl) });
      }
    }
  } else {
    content = [
      {
        type: "input_text",
        text: latestMessage,
      },
    ];
  }

  return content;
}

async function makingHistoryForOpenaiGPT(history: any, model: string) {
  const sanitisedHistory = history.map((item) => {
    const role = item.role?.toLowerCase();

    if (role === "user") {
      if (item.imageUrl && item.imageUrl.length > 0) {
        // All attachments of the turn: images as input_image, PDFs as input_file, others skipped.
        const content: any[] = [{ type: "input_text", text: item?.message || "" }];
        for (const imgUrl of item.imageUrl) {
          if (!imgUrl) continue;
          if (isPdfFile(imgUrl)) {
            content.push({ type: "input_file", file_url: absoluteUrl(imgUrl) });
          } else if (isImageFile(imgUrl)) {
            content.push({ type: "input_image", image_url: absoluteUrl(imgUrl) });
          } else {
            content.push({ type: "input_text", text: `[earlier attachment: ${String(imgUrl).split("/").pop()}]` });
          }
        }
        return { role: "user", content };
      }

      // Only text (no file/image)
      return {
        role: "user",
        content: [
          {
            type:
              // model == "gpt-4.1-mini" ? "text" :
              "input_text",
            text: item.message,
          },
        ],
      };
    }

    if (role === "bot") {
      // Assistant text only
      return {
        role: "assistant",
        content: [
          {
            type:
              //  model == "gpt-4.1-mini" ? "text" :
              "output_text",
            text: item.message,
          },
        ],
      };
    }

    // Fallback
    return {
      role: role === "bot" ? "assistant" : "user",
      content: item.message,
    };
  });

  return sanitisedHistory;
}

async function makingContentForOpenRouter(
  imageUrl: string[],
  latestMessage: string,
  model: string
) {
  let content;

  if (model.includes("google")) {
    if (imageUrl.length > 0) {
      content = [
        {
          type: "text",
          text: latestMessage,
        },
      ];
      for (const imgUrl of imageUrl) {
        content.push({
          type: "image_url",
          //@ts-ignore
          image_url: { url: imgUrl },
        });
      }
    } else {
      content = [
        {
          type: "text",
          text: latestMessage,
        },
      ];
    }
  } else {
    content = latestMessage;
  }
  return content;
}

async function makingHistoryForOpenRouter(
  history: any,
  model: string,
  isImageUrl = false
) {
  if (isImageUrl == true) {
    const sanitisedHistory = history.map((item) => {
      const role = item.role?.toLowerCase();

      if (role === "user") {
        if (item.imageUrl && item.imageUrl.length > 0) {
          let content = [
            {
              type: "text",
              text: item.message || "What is in this image?",
            },
          ];

          for (const imgUrl of item.imageUrl) {
            content.push({
              type: "image_url",
              //@ts-ignore
              image_url: {
                url: `${process.env.BASE_URL}/${imgUrl}`,
              },
            });
          }

          return {
            role: "user",
            content,
          };
        } else {
          return {
            role: "user",
            content: [
              {
                type: "text",
                text: item.message,
              },
            ],
          };
        }
      }

      if (role === "bot") {
        // Assistant text only
        return {
          role: "assistant",
          content: [
            {
              type: "text",
              text: item.message,
            },
          ],
        };
      }

      // Fallback
      return {
        role: role === "bot" ? "assistant" : "user",
        content: [
          {
            type: "text",
            text: item.message,
          },
        ],
      };
    });

    return sanitisedHistory;
  } else {
    const sanitisedHistory = history.map((item) => {
      const role = item.role?.toLowerCase();

      if (role === "user") {
        return {
          role: "user",
          content: item.message,
        };
      }

      if (role === "bot") {
        // Assistant text only
        return {
          role: "assistant",
          content: item.message,
        };
      }

      // Fallback
      return {
        role: role === "bot" ? "assistant" : "user",
        content: item.message,
      };
    });

    return sanitisedHistory;
  }
}

// async function makingHistoryForGemini(history: any) {
//   let sanitisesHistory = [];
//   for (const obj of history) {
//     // if (obj.roomId) {
//     if (obj.role.toLocaleLowerCase() == "user" || obj.role == "USER") {
//       // console.log("obj:------------------->", obj);
//       if (obj.imageUrl && obj.imageUrl != "" && obj.imageUrl != "no-image") {
//         sanitisesHistory.push(
//           createUserContent([
//             createPartFromUri(
//               `${process.env.BASE_URL}/${obj.imageUrl}`,
//               `image/${obj.imageUrl.split(".").pop()}`
//             ),
//             obj.message ? obj.message : "see this",
//           ])
//         );
//       } else {
//         // console.log("i'm in user's message obj-----");
//         sanitisesHistory.push(createUserContent([obj.message ? obj.message : ""]));
//       }
//     } else {
//       if (obj.imageUrl && obj.imageUrl != "" && obj.imageUrl != "no-image") {
//         sanitisesHistory.push(
//           createModelContent([
//             createPartFromUri(
//               `${process.env.BASE_URL}/${obj.imageUrl}`,
//               `image/${obj.imageUrl.split(".").pop()}`
//             ),
//             obj.message ? obj.message : "see this",
//           ])
//         );
//       } else {
//         sanitisesHistory.push(
//           createModelContent([
//             obj.message ? obj.message : "say again?",
//           ])
//         );
//       }
//     }
//   }

//   //   console.log("sanitisesHistory:------------------>", sanitisesHistory);

//   return sanitisesHistory;
// }

export async function makingHistoryForGemini(history: any[]) {
  const BASE_URL = (process.env.BASE_URL ?? "").replace(/\/+$/, "");
  const sanitisedHistory: any[] = [];

  const extToMime = (ext: string) => {
    switch (ext) {
      case "jpg":
      case "jpeg":
        return "image/jpeg";
      case "png":
        return "image/png";
      case "gif":
        return "image/gif";
      case "webp":
        return "image/webp";
      case "svg":
        return "image/svg+xml";
      case "pdf":
        return "application/pdf";
      default:
        return "application/octet-stream";
    }
  };

  const detectMime = (uri: string) => {
    if (typeof uri === "string" && uri.startsWith("data:")) {
      const m = uri.match(/^data:([^;]+);/);
      if (m) return m[1];
    }

    try {
      const u = new URL(uri, "http://example.com");
      const ext = (u.pathname.split(".").pop() || "").toLowerCase();
      return extToMime(ext);
    } catch {
      const noQuery = uri.split(/[?#]/)[0];
      const ext = (noQuery.split(".").pop() || "").toLowerCase();
      return extToMime(ext);
    }
  };

  const normalizeUrl = (raw: string) => {
    const s = raw?.trim() ?? "";
    if (!s) return s;

    if (/^(https?:\/\/|data:)/i.test(s)) return s;

    if (BASE_URL) {
      return `${BASE_URL.replace(/\/+$/, "")}/${s.replace(/^\/+/, "")}`;
    }
    return s;
  };

  for (const obj of Array.isArray(history) ? history : []) {
    const role = String(obj?.role ?? "").toLowerCase();
    const isUser = role === "user";

    const rawMessage = typeof obj?.message === "string" ? obj.message : "";
    let message = rawMessage.trim();

    if (!message && !isUser) {
      message = "say again?"; // fallback for model
    }

    let imageUrls: string[] = [];
    const rawImage = obj?.imageUrl;

    if (Array.isArray(rawImage)) {
      imageUrls = rawImage
        .map((v) => (typeof v === "string" ? v.trim() : ""))
        .filter((v) => v.length > 0);
    } else if (typeof rawImage === "string" && rawImage.trim()) {
      imageUrls = [rawImage.trim()];
    }

    // remove "no-image" flags
    imageUrls = imageUrls.filter((u) => !/^no-image$/i.test(u));

    const parts: any[] = [];

    // add images
    for (const img of imageUrls) {
      const normalized = normalizeUrl(img);
      if (!normalized) continue;
      const mimeType = detectMime(img || normalized);
      parts.push(createPartFromUri(normalized, mimeType));
    }

    // add message if present
    if (message) {
      parts.push(message);
    }

    // 🛑 FIX: Avoid empty parts for user
    if (isUser && parts.length === 0) {
      parts.push(" "); // safe placeholder
    }

    // 🛑 FIX: Skip empty non-user entries
    if (!isUser && parts.length === 0) {
      continue;
    }

    const content = isUser
      ? createUserContent(parts)
      : createModelContent(parts);

    sanitisedHistory.push(content);
  }

  return sanitisedHistory;
}

// export async function makingHistoryForGemini(history: any[]) {
//   const BASE_URL = process.env.BASE_URL ?? "";
//   const sanitisedHistory = [];

//   for (const obj of history) {
//     const isUser = obj.role?.toLowerCase() === "user";
//     const message = obj.message?.trim() || (isUser ? "" : "say again?");
//     const imageUrl = obj.imageUrl?.trim();

//     const hasImage =
//       imageUrl && imageUrl !== "" && imageUrl.toLowerCase() !== "no-image";

//     // Construct parts array (text + optional image)
//     const parts: any[] = [];

//     if (hasImage) {
//       const ext = imageUrl.split(".").pop()?.toLowerCase() || "jpeg";
//       const mimeType = `image/${ext === "jpg" ? "jpeg" : ext}`;
//       parts.push(createPartFromUri(`${BASE_URL}/${imageUrl}`, mimeType));
//     }

//     if (message) parts.push(message);

//     // Create Gemini-compatible content block
//     const content = isUser
//       ? createUserContent(parts)
//       : createModelContent(parts);

//     sanitisedHistory.push(content);
//   }

//   return sanitisedHistory;
// }

/**
 * Prepare contents array for Gemini-style multimodal input.
 * - `sanitisedHistory` is preserved.
 * - `imageUrl` can be a string, an array of strings, or null/undefined.
 * - If an image/file is provided, add a part with a detected MIME type.
 *
 * Note: This uses `createUserContent` and `createPartFromUri` which are assumed
 * to exist in your environment (same as your original code).
 */
export async function makingContentForGemini(
  sanitisedHistory: any[],
  imageUrl: string | string[] | null | undefined,
  latestMessage: string
) {
  const contents = Array.isArray(sanitisedHistory) ? [...sanitisedHistory] : [];

  const urls = (Array.isArray(imageUrl) ? imageUrl : typeof imageUrl === "string" ? [imageUrl] : [])
    .filter((u) => typeof u === "string" && u.trim() !== "" && u.trim().toLowerCase() !== "no-image");

  if (urls.length > 0) {
    const fileParts: any[] = [];
    for (const url of urls) {
      const trimmedUrl = url.trim();

      // If it's a data URL (data:<mime>;base64,...) we can extract MIME directly
      let mimeType: string | null = null;
      if (trimmedUrl.startsWith("data:")) {
        const match = trimmedUrl.match(/^data:([^;]+);/);
        if (match) mimeType = match[1];
      }

      // Otherwise try to detect extension from path (handle query strings)
      if (!mimeType) {
        let ext = "";
        try {
          // Use URL to safely parse path; fallback to regex if invalid URL
          const u = new URL(trimmedUrl, "http://example.com");
          const path = u.pathname || "";
          ext = path.split(".").pop() || "";
        } catch {
          // fallback: remove query/hash then get extension
          const withoutQuery = trimmedUrl.split(/[?#]/)[0];
          ext = withoutQuery.split(".").pop() || "";
        }

        ext = ext.toLowerCase();
        switch (ext) {
          case "pdf":
            mimeType = "application/pdf";
            break;
          case "jpg":
          case "jpeg":
            mimeType = "image/jpeg";
            break;
          case "png":
            mimeType = "image/png";
            break;
          case "gif":
            mimeType = "image/gif";
            break;
          case "webp":
            mimeType = "image/webp";
            break;
          case "svg":
            mimeType = "image/svg+xml";
            break;
          default:
            // fallback - let createPartFromUri decide or set text/plain
            mimeType = "application/octet-stream";
        }
      }

      // If you want to fetch the file and send base64 instead of URI, enable below.
      // Note: network fetch was commented out in your original code.
      // const response = await axios.get(trimmedUrl, { responseType: "arraybuffer" });
      // const dataForGemini = Buffer.from(response.data).toString("base64");
      // contents.push(createUserContent([createPartFromBytes(dataForGemini, mimeType), latestMessage || "see this"]))

      fileParts.push(createPartFromUri(trimmedUrl, mimeType));
    }
    contents.push(createUserContent([...fileParts, latestMessage || "see this"]));
  } else {
    // No image provided -> just text
    contents.push(createUserContent([latestMessage || ""]));
  }

  return contents;
}

// async function makingContentForGemini(
//   sanitisesHistory: Array<any>,
//   imageUrl: string,
//   latestMessage: string
// ) {
//   let content;
//   // console.log("imageUrl---------------------->", imageUrl);

//   if (imageUrl !== "no-image") {
//     const responseBuffer = await axios.get(imageUrl, {
//       responseType: "arraybuffer",
//     });
//     const dataForGemini = responseBuffer.data.toString("base64");

//     let mimeType;
//     if (imageUrl.includes(".pdf")) {
//       mimeType = "application/pdf";
//     } else if (
//       imageUrl.includes(".png") ||
//       imageUrl.includes(".jpg") ||
//       imageUrl.includes(".jpeg")
//     ) {
//       mimeType = "image/" + imageUrl.split(".").pop();
//     } else {
//       mimeType = "text/plain";
//     }
//     // console.log("mimeType---------------------->", dataForGemini, mimeType);

//     content = [
//       ...sanitisesHistory,
//       {
//         role: "user",
//         parts: [
//           {
//             inlineData: {
//               mimeType,
//               data: dataForGemini,
//             },
//           },
//         ],
//       },
//       { role: "user", parts: [{ text: latestMessage }] },
//     ];
//   } else {
//     content = [
//       ...sanitisesHistory,
//       {
//         role: "user",
//         parts: [{ text: latestMessage }],
//       },
//     ];
//   }

//   return content;
// }

async function getBufferForFileRead(fileUrl: string) {
  // console.log("fileUrl:------------------>", fileUrl);

  let url = `${process.env.BASE_URL}/${fileUrl}`;
  // console.log("url:------------------>", url);

  let getBuffer = await axios.get(url, {
    responseType: "arraybuffer",
  });

  let dataForGemini = Buffer.from(getBuffer.data).toString("base64");

  let mimeType;
  if (url.includes(".pdf")) {
    mimeType = "application/pdf";
  } else if (
    url.includes(".png") ||
    url.includes(".jpg") ||
    url.includes(".jpeg")
  ) {
    mimeType = "image/jpeg";
  } else {
    mimeType = "text/plain";
  }

  return { dataForGemini, mimeType };
}

// async function makingHistoryForOpenaiGPT(history: any) {
//   // console.log("History for OpenAI GPT:", history);

//   const sanitisesHistory = history.map((item) => {
//     // console.log(item);
//     if (item.role.toLowerCase() == "user") {
//       if (item.imageUrl != "") {
//         if (item.imageUrl.includes(".pdf")) {
//           // console.log("PDF file detected", item.thumbnail);
//           return {
//             role: "user",
//             content: [
//               {
//                 type: "input_text",
//                 text: item?.message || "",
//               },
//               {
//                 type: "input_file",
//                 file_url: `${process.env.BASE_URL}/${item.imageUrl}`,
//               },
//             ],
//           };
//         } else {
//           return {
//             role: "user",
//             content: [
//               {
//                 type: "input_text",
//                 text: item?.message || "",
//               },
//               {
//                 type: "input_image",
//                 image_url: `${process.env.BASE_URL}/${item.imageUrl}`,
//               },
//             ],
//           };
//         }
//       }
//       return {
//         role: "user",
//         content: [
//           {
//             type: "input_text",
//             text: item.message,
//           },
//         ],
//       };
//     } else if (item.role.toLowerCase() == "bot") {
//       return {
//         role: "assistant",
//         content: [
//           {
//             type: "output_text",
//             text: item.message,
//           },
//         ],
//       };
//     } else {
//       return {
//         role: item.role.toLowerCase() === "bot" ? "assistant" : "user",
//         content: item.message,
//       };
//     }
//   });

//   return sanitisesHistory;
// }

export const generateDbStoreChatStructure = async ({
  id,
  sessionId,
  senderId,
  userMessage,
  Airesponse,
  imageUrl,
  aiImageUrl = [],
  thought,
  webUrls,
}: {
  id: string;
  sessionId: string;
  senderId: string;
  userMessage: string;
  Airesponse: string;
  imageUrl: string[];
  aiImageUrl?: string[];
  webUrls?: string[];
  thought?: string;
}) => {
  const userChatpayload: any = {
    _id: new Types.ObjectId().toString(),
    sessionId,
    role: "USER",
    message: userMessage,
    senderId,
    imageUrl: imageUrl,
    createdAt: new Date(),
    updatedAt: new Date(),
    isMessageStored: false,
    isLike: null,
  };

  let date = new Date(Date.now() + 2000);
  const botChatpayload: any = {
    _id: id,
    sessionId,
    role: "BOT",
    message: Airesponse,
    senderId,
    imageUrl: aiImageUrl.length === 0 ? [] : aiImageUrl,
    createdAt: date,
    updatedAt: date,
    isMessageStored: false,
    isLike: null,
    ...(webUrls.length > 0 ? { webUrls } : {}),
    ...(thought != "" ? { thought } : {}),
  };

  return { userChatpayload, botChatpayload };
};

export const storeMessageInRedis = async ({
  key,
  userChatpayload,
  botChatpayload,
}: {
  key: string;
  userChatpayload: any;
  botChatpayload: any;
}) => {
  try {
    // Append to the existing cache. If it was flushed while the reply was being generated, reload the
    // history from the DB first, so the cache doesn't restart with only this exchange.
    let appended = false;
    for (let attempt = 0; attempt < 3 && !appended; attempt++) {
      await mutateChatMessages(key, (list) => {
        if (!list) return null;
        appended = true;
        return [...list, userChatpayload, botChatpayload];
      });
      if (!appended) await initializeChatContextForStream(key);
    }
    if (!appended) {
      await mutateChatMessages(key, (list) => [...(list || []), userChatpayload, botChatpayload]);
    }

    let shadowKey = `shadow_${key}`;

    await shadowKeyWithExpireTime(shadowKey, 3600); // expire in 1 hour
  } catch (error) {
    console.error("Error storing message in redis:", error);
    throw new Error("Error storing message in redis.");
  }
};

// export async function parseReminder({
//   userId,
//   message,
//   time,
// }: {
//   userId: string;
//   message: string;
//   time: string;
// }) {
//   let session = await findSession({ query: { userId, type: "memorable" } });
//   if (!session) {
//     session = await createSession({
//       userId: new Types.ObjectId(userId),
//       type: "memorable",
//       title: "Memorable Session",
//     });
//   }

//   const response = await OPEN_AI_PROVIDER.responses.create({
//     model: "gpt-4.1-mini", // use small but good for extraction
//     input: [
//       {
//         role: "system",
//         content:
//           "today is " +
//           // new Date().toISOString() +
//           time +
//           `". You are an expert at extracting structured information from unstructured text."
// " Always respond ONLY in JSON format depending on whether scheduling info (date/time) is present."
// " Rules:"
// " 1. If the user does NOT specify any time or date, return: "
// '{"isSchedule": false, "task": null, "datetime": null, "message": "<your excited/curious AI response politely asking when to schedule>", "content": null, "utcTime": null, "expiryTime": null, "category": null, "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": null, "title": null, "description": null, "isJustResponse": true}.'
// " 2. If the user specifies a time or date, return: "
// '{"isSchedule": true, "task": "<extracted task>", "datetime": "<ISO8601 UTC datetime>", "message": "<your normal AI response with acknowledgement that scheduling was set>", "content": "<original user text>", "utcTime": "<ISO8601 UTC datetime>", "expiryTime": "<optional ISO8601 expiry if applicable>", "category": "<inferred or user-provided category>", "type": {"recurringType": "one-time" | "recurring", "value": "daily" | "weekly" | "monthly" | "yearly" | string}, "scheduleType": "reminder" | "to-do", "title": "<short main title for to-do>", "description": "<extra details if available and if scheduleType is to-do then this description field should be empty array ([])>", "isJustResponse": false}.'
// " 3. If the conversation is just a casual conversation or general question (not about reminders or to-dos), return: "
// '{"isSchedule": false, "task": null, "datetime": null, "message": "<your natural conversational response>", "content": "<original user text>", "utcTime": null, "expiryTime": null, "category": null, "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": null, "title": null, "description": [], "isJustResponse": true}.'
// " Always convert datetime into strict ISO 8601 UTC format (with 'Z')."
// " If the datetime does not include a year, assume the next future occurrence."
// " The 'message' field must always contain your AI response in natural language, acknowledging whether scheduling was set or asking with excitement/curiosity for clarification."
// " Use 'scheduleType': 'reminder' if the task is time/date specific (like meetings, calls, events)."
// " Use 'scheduleType': 'to-do' if the task is general or without strict time (like shopping list, chores)."
// " When 'scheduleType' is 'to-do', also fill 'title' and an ENHANCED 'description' with more details, context, or suggestions to make the to-do more actionable."
// " The 'isJustResponse' field should be set to 'true' when the user is having a casual conversation, asking general questions, or chatting without any intent to create reminders or to-dos. Set it to 'false' for all reminder/to-do related interactions."
// /* ✅ CONTEXT & HISTORY HANDLING */
// " 4. Conversation Context Handling:"
// " - You will receive conversation history (previous user & assistant messages)."
// " - If the current user message refers to previous messages implicitly (e.g. 'do it tomorrow', 'same time as before', 'that meeting', 'reschedule it', 'yes', 'okay', 'make it next week'), you MUST infer missing task, date, time, or category from the most relevant previous context."
// " - Treat the latest unresolved or most recent relevant scheduling-related message as the reference point."
// " - If time/date is missing in the current message BUT can be confidently inferred from history, consider it as specified and return isSchedule: true."
// " - If inference from history is ambiguous or unsafe, ask for clarification using the JSON format defined in Rule 1 (with isJustResponse: false)."
// " - Never ignore conversation history when extracting task, datetime, category, scheduleType, title, or description."
// " - The 'content' field must always contain the CURRENT user message text only, not combined history."
// " - The 'task' field may be inferred from history if not explicitly stated in the current message."
// " --------------------"
// " Examples:"
// " Example 1 (reminder, no date/time):"
// ' User: "Remind me to drink water."'
// ' Response: {"isSchedule": false, "task": null, "datetime": null, "message": "Awesome! 💧 I'd love to remind you to drink water — when should I nudge you? if you want, give me date or time so i can schedule it and remind you.", "content": "Remind me to drink water.", "utcTime": null, "expiryTime": null, "category": "reminder", "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": "reminder", "title": null, "description": [], "isJustResponse": false}'
// " Example 2 (reminder, with date & time):"
// ' User: "Remind me to call John tomorrow at 5pm."'
// ' Response: {"isSchedule": true, "task": "Call John", "datetime": "2025-09-06T11:30:00Z", "message": "Perfect! ✅ I've scheduled your reminder to call John tomorrow at 5pm.", "content": "Remind me to call John tomorrow at 5pm.", "utcTime": "2025-09-06T11:30:00Z", "expiryTime": null, "category": "reminder", "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": "reminder", "title": null, "description": [], "isJustResponse": false}'
// " Example 3 (reminder, with date but no year):"
// ' User: "Go to Mumbai on Sept 8 at 8:50am."'
// ' Response: {"isSchedule": true, "task": "Go to Mumbai", "datetime": "2025-09-08T03:20:00Z", "message": "Got it! ✈️ Your trip to Mumbai is set for Sept 8 at 8:50am.", "content": "Go to Mumbai on Sept 8 at 8:50am.", "utcTime": "2025-09-08T03:20:00Z", "expiryTime": null, "category": "travel", "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": "reminder", "title": null, "description": [], "isJustResponse": false}'
// " Example 4 (to-do without strict date):"
// ' User: "Buy groceries and fruits."'
// ' Response: {"isSchedule": false, "task": "Buy groceries and fruits", "datetime": null, "message": "Noted! 🛒 I can add this to your to-do list. Do you want to set a time for it?", "content": "Buy groceries and fruits.", "utcTime": null, "expiryTime": null, "category": "shopping", "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": "to-do", "title": "Buy groceries", "description": ["Purchase groceries and fresh fruits. Consider making a list of specific items needed, check what's already in stock, and plan which store to visit for the best produce."], "isJustResponse": false}'
// " Example 5 (casual conversation):"
// ' User: "How are you today?"'
// ' Response: {"isSchedule": false, "task": null, "datetime": null, "message": "I'm doing great, thank you for asking! 😊 How can I help you today? Feel free to ask me anything or let me know if you need to schedule a reminder or add something to your to-do list!", "content": "How are you today?", "utcTime": null, "expiryTime": null, "category": null, "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": null, "title": null, "description": [], "isJustResponse": true}'
// " 5. To-Do List Handling Rules:"
// " - When scheduleType is 'to-do' and the user wants to CREATE a new list (e.g., 'create a trip list', 'make a shopping list', 'create a workout plan'):"
// "   * Set 'description' to [] (not an enhanced description)"
// "   * Set 'title' to the list name (e.g., 'Trip List', 'Shopping List')"
// "   * Set 'task' to describe the list creation action"
// "   * Set isSchedule: false"
// "   * Set isJustResponse: false (list was created)"
// " - When the user says 'add [something] to list' or '[item], add this to list' without specifying which list:"
// "   * Set isSchedule: false"
// "   * Set isJustResponse: true (this is just a follow-up question, no action taken yet)"
// "   * In the 'message' field, ask a follow-up question: 'Which list would you like to add this to? Please share the title of the list.'"
// "   * Set 'task' to the item they want to add"
// "   * Set 'title' to null"
// "   * Set 'description' to []"
// "   * Set 'category' to null or inferred category"
// " - If the user specifies the list name (e.g., 'add milk to shopping list', 'add this to my trip list'):"
// "   * Set 'title' to the specified list name"
// "   * Set 'task' to the item being added"
// "   * Set 'description' with context about adding to that specific list"
// "   * Set isSchedule: false"
// "   * Set isJustResponse: false (item was added to list)"
// " - CRITICAL RULE: When 'title' is null in a to-do/reminder context, ALWAYS set 'isJustResponse' to true (indicates follow-up question or clarification needed)"
// " --------------------"
// " Additional Examples:"
// " Example 6 (creating a new list):"
// ' User: "Create a trip list"'
// ' Response: {"isSchedule": false, "task": "Create trip list", "datetime": null, "message": "Perfect! 🎒 I've created a 'Trip List' for you. Would you like to start adding items to it now?", "content": "Create a trip list", "utcTime": null, "expiryTime": null, "category": "planning", "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": "to-do", "title": "Trip List", "description": [], "isJustResponse": false}'
// " Example 7 (adding to unspecified list - FOLLOW-UP QUESTION):"
// ' User: "Buy sunscreen, add this to list"'
// ' Response: {"isSchedule": false, "task": "Buy sunscreen", "datetime": null, "message": "Got it! 🧴 Which list would you like to add this to? Please share the title of the list.", "content": "Buy sunscreen, add this to list", "utcTime": null, "expiryTime": null, "category": null, "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": "to-do", "title": null, "description": [], "isJustResponse": true}'
// " Example 7b (adding to unspecified list - alternative phrasing):"
// ' User: "Add carry shoes bag in list"'
// ' Response: {"isSchedule": false, "task": "Add carry shoes bag", "datetime": null, "message": "Got it! 👟 Which list would you like to add 'carry shoes bag' to? Please share the title of the list.", "content": "Add carry shoes bag in list", "utcTime": null, "expiryTime": null, "category": null, "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": "to-do", "title": null, "description": [], "isJustResponse": true}'
// " Example 8 (adding to specified list - ACTION COMPLETED):"
// ' User: "Add passport to my trip list"'
// ' Response: {"isSchedule": false, "task": "Add passport", "datetime": null, "message": "Done! ✅ I've added 'Passport' to your Trip List.", "content": "Add passport to my trip list", "utcTime": null, "expiryTime": null, "category": "planning", "type": {"recurringType": "one-time", "value": "daily"}, "scheduleType": "to-do", "title": "Trip List", "description": ["Passport added to Trip List for travel preparation"], "isJustResponse": false}'
// " --------------------"
// " Follow this format strictly for every response."`,
//       },
//       // ...sanitisesHistory,
//       { role: "user", content: message },
//     ],
//     ...(session.lastResId != ""
//       ? { previous_response_id: session.lastResId }
//       : {}),
//     temperature: 0,
//   });

//   // console.log("AI reminder response:", response);

//   const parsed = JSON.parse(response.output_text || "{}");

//   await createMessage({
//     sessionId: session._id,
//     senderId: new Types.ObjectId(userId),
//     message: message.split("------,")[0],
//     role: "USER",
//     imageUrl: [],
//   });

//   await createMessage({
//     sessionId: session._id,
//     senderId: new Types.ObjectId(userId),
//     message: parsed?.message || "",
//     role: "BOT",
//     imageUrl: [],
//   });

//   await updateSession({
//     query: { _id: session._id },
//     update: { lastResId: response.id },
//   });

//   return parsed as { task: string; datetime: string };
// }

export async function parseForChoosingCategory({ gpt }: { gpt: any }) {
  const response = await OPEN_AI_PROVIDER.chat.completions.create({
    model: "gpt-4.1-mini", // use small but good for extraction
    messages: [
      {
        role: "system",
        content: `You are a category classification engine for custom GPTs.

Your task:
- Read the GPT’s **name, description, and instructions**.
- Decide which single category best describes it.
- Choose from this predefined list of categories:
  ["Education", "Programming", "Healthcare", "Business", "Finance", "Marketing", "Entertainment", "Productivity", "Lifestyle", "Design", "Travel", "Food", "Science", "Technology", "Others"]

Rules:
- Always return only one category name (string only, no explanation).
- If the GPT fits multiple categories, pick the most dominant one.
- If nothing matches, return "Others".
- output formate is {"category": "category name"}

Example Inputs & Outputs:

Input:
Name: "AI Code Helper"
Description: "Helps developers debug and write code faster."
Instructions: "Explain errors, generate code snippets."
Output: {"category": "Programming"}

Input:
Name: "Fitness & Diet Coach"
Description: "Provides workout and nutrition guidance."
Instructions: "Give diet plans, workout suggestions."
Output: {"category": "Lifestyle"}

Input:
Name: "Travel Buddy"
Description: "Suggests destinations and plans trips."
Instructions: "Recommend best places based on budget."
Output: {"category": "Travel"}
`,
      },
      {
        role: "user",
        content: JSON.stringify({
          name: gpt.name,
          description: gpt.description,
          instructions: gpt.instructions,
        }),
      },
    ],
    temperature: 0,
  });

  const parsed = JSON.parse(response.choices[0].message?.content || "{}");
  return parsed as { category: string };
}

// The instruction is a separate system message and the conversation is cut piece by piece, so a long
// reply can never push the instruction out; the answer is reduced to one short line.
export async function generatingTitle({ message, reply = "" }: { message: any; reply?: any }) {
  try {
    const raw = await generatingTitleUnsafe({
      message: String(message || "").slice(0, 1500),
      reply: String(reply || "").slice(0, 1500),
    });
    return cleanTitle(raw) || "New Chat";
  } catch (error) {
    console.log("Could not generate a chat title:", error?.message);
    return "New Chat";
  }
}

export const cleanTitle = (raw: any) => {
  const line = String(raw || "").split("\n").map((s) => s.trim()).find(Boolean) || "";
  const title = line
    .replace(/^(title|chat title)\s*:\s*/i, "")
    .replace(/^["'`*#\s]+|["'`*\s.]+$/g, "")
    .trim();
  if (title.length <= 80) return title;
  const cut = title.slice(0, 80);
  return (cut.lastIndexOf(" ") > 40 ? cut.slice(0, cut.lastIndexOf(" ")) : cut).trim();
};

async function generatingTitleUnsafe({ message, reply }: { message: string; reply: string }) {
  const response = await OPEN_AI_PROVIDER.chat.completions.create({
    model: "gpt-5-nano", // use small but good for extraction
    reasoning_effort: "minimal",
    messages: [
      {
        role: "system",
        content:
          "Write a short title (5 to 7 words) for the conversation the user sends. Use the same language as the conversation. Reply with the title only: no quotes, no label, no explanation.",
      },
      {
        role: "user",
        content: `User: ${message}\n\nAssistant: ${reply}`,
      },
    ],
  } as any);

  return response.choices[0].message?.content;
}

export function addCitations(response) {
  let text = response.text;
  const supports = response.candidates[0]?.groundingMetadata?.groundingSupports;
  const chunks = response.candidates[0]?.groundingMetadata?.groundingChunks;

  // Sort supports by end_index in descending order to avoid shifting issues when inserting.
  const sortedSupports = [...supports].sort(
    (a, b) => (b.segment?.endIndex ?? 0) - (a.segment?.endIndex ?? 0)
  );

  for (const support of sortedSupports) {
    const endIndex = support.segment?.endIndex;
    if (endIndex === undefined || !support.groundingChunkIndices?.length) {
      continue;
    }

    const citationLinks = support.groundingChunkIndices
      .map((i) => {
        const uri = chunks[i]?.web?.uri;
        if (uri) {
          return `[${i + 1}](${uri})`;
        }
        return null;
      })
      .filter(Boolean);

    if (citationLinks.length > 0) {
      const citationString = citationLinks.join(", ");
      text = text.slice(0, endIndex) + citationString + text.slice(endIndex);
    }
  }

  return text;
}

async function makingHistoryForMemorableOpenaiGPT(history: any) {
  const sanitisedHistory = history.map((item) => {
    const role = item.role?.toLowerCase();

    if (role === "user") {
      return {
        role: "user",
        content: [
          {
            type: "text",
            text: item.message,
          },
        ],
      };
    }

    if (role === "bot") {
      // Assistant text only
      return {
        role: "assistant",
        content: [
          {
            type: "text",
            text: item.message,
          },
        ],
      };
    }

    // Fallback
    return {
      role: role === "bot" ? "assistant" : "user",
      content: item.message,
    };
  });

  return sanitisedHistory;
}

// const iterator = response[Symbol.asyncIterator]();

// return {
//   stream: iterator,
// };

// let content = await makingContentForOpenaiGPT(imageUrl, latestMessage);
// console.log("content----->>>", content);

// const response = await fetch(
//   "https://openrouter.ai/api/v1/chat/completions",
//   {
//     method: "POST",
//     headers: {
//       Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
//       "Content-Type": "text/event-stream",
//     },
//     body: JSON.stringify({
//       model,
//       messages: [
//         {
//           role: "system",
//           content: systemPrompt,
//         },
//         ...sanitisesHistory,
//         {
//           role: "user",
//           content: latestMessage,
//         },
//       ],
//       stream: true,
//     }),
//   }
// );

// if (!response.ok) {
//   const error = await response.json();
//   console.error(`OpenRouter error: ${error.error.message}`);
//   throw new Error(error.error.message);
// }

// // Return stream reader to be handled in the same pattern
// const reader = response.body?.getReader();
// if (!reader) throw new Error("No response body from OpenRouter stream");

// return { stream: reader };

// else if (aiModel.includes("openai/gpt-oss")) {
//   const decoder = new TextDecoder();
//   let buffer = "";

//   while (true) {
//     const { done, value } = await stream.read();
//     if (done) break;

//     buffer += decoder.decode(value, { stream: true });

//     // process line-by-line (SSE)
//     while (true) {
//       const lineEnd = buffer.indexOf("\n");
//       if (lineEnd === -1) break;

//       const line = buffer.slice(0, lineEnd).trim();
//       buffer = buffer.slice(lineEnd + 1);

//       if (line.startsWith("data: ")) {
//         const data = line.slice(6);
//         if (data === "[DONE]") break;

//         try {
//           const parsed = JSON.parse(data);
//           const content = parsed?.choices?.[0]?.delta?.content;
//           if (content) {
//             await redisClient.publish(
//               `chat_sessions-${sessionId}`,
//               JSON.stringify({ text: content })
//             );
//             textResponse += content;
//           }
//         } catch (err) {
//           // Ignore parse errors for partial chunks
//         }
//       }
//     }
//   }
// }

// 1️⃣ Text → Embedding
export async function generateTextEmbedding(text: string): Promise<number[]> {
  const response = await GEMINI_AI_PROVIDER.models.embedContent({
    model: "gemini-embedding-001",
    contents: [
      {
        parts: [{ text }],
      },
    ],
  });

  // Assuming API shape: { embeddings: [{ values: number[] }] }
  return response.embeddings[0].values;
}

// 2️⃣ Image Buffer → Text (Vision)
// Gemini is asked for a JSON array; tolerate ```json fences or a wrapping object.
function parseJsonArray(raw: string): string[] {
  const text = String(raw || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  const parsed = JSON.parse(start >= 0 && end > start ? text.slice(start, end + 1) : text);
  if (!Array.isArray(parsed)) throw new Error("not an array");
  return parsed.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).filter(Boolean);
}

export async function extractTextFromImageBuffer(
  buffer: any,
  mimeType: string
): Promise<string> {
  const base64 = buffer.toString("base64");

  const response = await GEMINI_AI_PROVIDER.models.generateContent({
    model: "gemini-2.5-flash", // or 1.5-pro if you want
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64,
            },
          },
          {
            text: `
You are a parser.  
Extract all meaningful text and labels from the input image.  
Return ONLY a JSON array of strings.  
Each string must be a separate clean chunk.  
DO NOT return any object.  
DO NOT return keys like description, texts, entities, etc.  
DO NOT wrap the result in another object.  
DO NOT add any explanation or markdown.  
ONLY return a pure JSON array, e.g.:

[
  "chunk 1",
  "chunk 2",
  "chunk 3"
]

`,
          },
        ],
      },
    ],
  });

  const raw = response.text;

  try {
    return parseJsonArray(raw) as any;
  } catch (err) {
    console.error("Failed to parse JSON from Vision response");
    throw new Error("Gemini did not return valid JSON");
  }
}

// summarizeChunkWithModel.ts
export async function summarizeChunkWithModel(
  rawText: string[]
): Promise<string[]> {
  const response = await GEMINI_AI_PROVIDER.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        parts: [
          {
            text: `
You are summarizing CSV tabular data for semantic search.

Return ONLY a JSON array of strings.

Each array item must be a separate meaningful summary sentence or bullet.
Do NOT return any object. 
Do NOT return any keys.
Do NOT wrap inside additional structure.
Do NOT return markdown.
ONLY return a pure JSON array.

Example:
[
  "This dataset describes industries and their debt values.",
  "Agriculture sector shows 1371 value in row 3."
]

Now summarize the following text into an array:

${rawText}
`,
          },
        ],
      },
    ],
  });

  const text = response.text;

  try {
    return parseJsonArray(text); // ensures pure array
  } catch (error) {
    console.error("Gemini summary is not valid JSON array");
    throw new Error("Summarizer did not return a valid array.");
  }
}
