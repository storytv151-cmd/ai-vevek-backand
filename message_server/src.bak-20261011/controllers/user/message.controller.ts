import { Response, text } from "express";
import { Request } from "../../types/request.types";
import { StatusCodes } from "http-status-codes";
import {
  createSession,
  findSession,
  updateSession,
} from "../../services/session.service";
import {
  extractTextFromChunk,
  generateChatResponseForStream,
  generateDbStoreChatStructure,
  generateImageResponse,
  generateVideoResponse,
  generatingTitle,
  initializeChatContextForStream,
  storeMessageInRedis,
} from "../../utility/chat.utility";
import { redisClient } from "../../utility/startServer";
import { Types } from "mongoose";
import { findAllImages, findImage } from "../../services/image.service";
import {
  countMessages,
  deleteAllMessages,
  distinctMessageData,
  findAllMessages,
  findMessage,
  updateMessage,
} from "../../services/message.service";
import {
  getChatMessages,
  getChatMessagesfromRedis,
  keyExists,
} from "../../services/redis.service";
import axios from "axios";
import { findGPTs, updateGPTs } from "../../services/GPTs.service";
import { getTextForAiFromProject } from "../../utility/RAG.system";
import { findProject, updateProject } from "../../services/project.service";
import { generateEmbedding } from "../../utility/embedding";
import { createEmbeddingChunk } from "../../services/embeddingChunk.service";
import { asyncOperation } from "../../utility/delayResponse";
import { createChunk } from "../../services/PG.service";
import { title } from "process";
import {
  createModelTracking,
  findModelTracking,
  updateModelTracking,
} from "../../services/modelTracking.service";
import { findAiModel } from "../../services/aiModelList.service";

export const createMessageController = async (req: Request, res: Response) => {
  try {
    // console.time("createMessageController");
    const user = req.authUser;
    let { message, sessionId, aiModel } = req.body;
    // console.log("req body on message server --", req.body);

    let checkSession = await findSession({
      query: { _id: sessionId, userId: user._id },
    });

    if (!checkSession) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Session not found" });
    }

    let key = `chat:${sessionId}:${user._id.toString()}`;
    const history = await getChatMessagesfromRedis(key);
    const { stream } = await generateChatResponseForStream({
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
      let aiRess = `${JSON.stringify(
        extractTextFromChunk({
          chunk,
        })
      )}`;

      // console.log("aiRess:------------------>", aiRess);

      res.write(`data: ${aiRess} \n\n`);
      textResponse += extractTextFromChunk({
        chunk,
      });
    }

    console.log("All chunks processed successfully :- ", textResponse);

    res.write(`data: DREAM-GENERATED-SUCCESSFULLY: \n\n`);

    // console.timeEnd("createMessageController");

    res.end();
  } catch (error) {
    console.log("Error while creating message", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const createMessageWithRedisController = async (
  req: Request,
  res: Response
) => {
  let {
    message,
    sessionId,
    aiModel,
    isThinkLonger = false,
    isWebSearch = true,
    isStudyAndLearn = false,
    isGenerateImage = false,
    isDeepResearch = false,
  } = req.body;
  try {
    console.log("------Creating message with Redis-------");

    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "Unauthorized" });
    }

    // console.log("req body on message server --", req.body);

    let imageUrls = req.body?.imageUrls || [];

    let aiImage = [];
    if (imageUrls && imageUrls.length > 0) {
      // let image = await findAllImages({ query: { _id: { $in: imgId } } });
      aiImage = imageUrls.map((img) => `${process.env.BASE_URL}/${img}`);
    }

    let checkSession = await findSession({
      query: { _id: sessionId, userId: user._id },
    });

    if (!checkSession) {
      await redisClient.publish(
        `chat_sessions-${sessionId}`,
        JSON.stringify({ error: "Session not found" })
      );
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ error: "Session not found" });
    }

    if (isGenerateImage == false && user.isModelTrackingActive == true) {
      let checkModelTrack = await findModelTracking({
        query: { model: aiModel },
      });
      if (!checkModelTrack) {
        await createModelTracking({
          userId: user._id,
          model: aiModel,
          count: 1,
        });
      } else {
        if (checkModelTrack.count >= 15) {
          let model = aiModel.split("-")[0];
          if (aiModel.includes(model)) {
            console.log(model, "232333");

            const models = await findAiModel({
              query: {
                modelName: { $regex: model, $options: "i" },
                isModelLock: false,
              },
            });
            console.log(models, "111111111111111111111");

            aiModel = models ? models.modelName : "gpt-5-nano";
          } else {
            aiModel = "gpt-5-nano";
          }
          console.log(aiModel, "--=========-=-=-=-=-=-=-=-=-=");
        }
        await updateModelTracking({
          query: { _id: checkModelTrack._id },
          update: { $inc: { count: 1 } },
        });
      }
    }

    let key = `chat:${sessionId}:${user._id.toString()}`;
    if (checkSession.isTempChat == true) {
      key = `tempchat:${sessionId}:${user._id.toString()}`;
    }
    await initializeChatContextForStream(key);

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
    if (
      (req.body.isNewsChat && req.body.newsId) ||
      (checkSession.newsId && checkSession.newsId != null)
    ) {
      let id = req.body.newsId || checkSession.newsId;
      let fetchNews = await axios.get(
        `http://localhost:5005/news/details/${id}?isChatWithAi=true`,
        {
          headers: {
            Authorization: req.header("Authorization"),
          },
        }
      );
      // console.log("fetchNews: ", fetchNews.data);

      let news = fetchNews.data.data;

      if (!news) {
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
    } else if (isDeepResearch == true) {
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
    } else if (
      (req.body.isGPTsChat && req.body.GPTsId) ||
      (checkSession.gptId && checkSession.gptId != null)
    ) {
      let id = req.body.GPTsId || checkSession.gptId;
      let getGPTs = await findGPTs({ query: { _id: id } });

      if (req.body.GPTsId) {
        await updateGPTs({
          query: { _id: req.body.GPTsId },
          update: { $inc: { conversationCount: 1 } },
        });
      }

      systemPrompt = getGPTs.instructions;
    }

    // console.log("image url in message controller: ", aiImage);
    // console.log("systemPrompt in message controller: ", systemPrompt);

    if (req.body.isProjectChat && req.body.projectId) {
      systemPrompt = await getTextForAiFromProject({
        projectId: req.body.projectId,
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
    if (req.body.isImageGenerate) {
      let aiRess = await generateImageResponse({ message, imageUrl: aiImage });
      console.log("image generations--->>>", aiRess);

      let totalImage = await countMessages({
        query: {
          senderId: user._id,
          role: "USER",
          $expr: { $ne: [{ $size: "$imageUrl" }, 0] },
          createdAt: { $gte: startDay, $lte: endDay },
        },
      });

      if (totalImage >= 25) {
        await asyncOperation(30000); // 30 seconds delay
      }

      await redisClient.publish(
        `chat_sessions-${sessionId}`,
        // aiRess
        JSON.stringify({
          // url: aiRess.url && aiRess.url.includes("no-image") ? "" : aiRess.url,
          url: aiRess.url,
          text: aiRess.text ? aiRess.text : "",
        })
        // JSON.stringify(aiRess)
      );

      if (user.imageLimit < 2) {
        await redisClient.publish(
          `image-limit-increese`,
          JSON.stringify({
            userId: user._id.toString(),
          })
        );
      }

      textResponse = aiRess.text;
      aiImageUrl = aiRess.url;
    } else if (req.body.isVideoGenerate) {
      let aiRess = await generateVideoResponse({ message });
      console.log("video generations--->>>", aiRess);

      let totalVideo = await countMessages({
        query: {
          senderId: user._id,
          role: "USER",
          $expr: { $ne: [{ $size: "$imageUrl" }, 0] },
          createdAt: { $gte: startDay, $lte: endDay },
        },
      });

      if (totalVideo >= 4) {
        await asyncOperation(30000); // 30 seconds delay
      }

      await redisClient.publish(
        `chat_sessions-${sessionId}`,
        JSON.stringify({
          url: aiRess.url,
          text: aiRess.text ? aiRess.text : "",
        })
      );

      if (user.imageLimit < 2) {
        await redisClient.publish(
          `image-limit-increese`,
          JSON.stringify({
            userId: user._id.toString(),
          })
        );
      }

      textResponse = aiRess.text;
      aiImageUrl = aiRess.url;
    } else {
      // aiModel = "kimi-k2-turbo-preview";
      // aiModel = "kimi-k2-0905-preview";
      // aiModel = "deepseek-chat";
      // aiModel = "claude-sonnet-4-5";
      // aiModel = "sonar";
      // aiModel = "grok-4-1-fast-non-reasoning";
      const history = await getChatMessagesfromRedis(key);

      if (
        history.length > 0 &&
        (aiModel.includes("deepseek") ||
          aiModel.includes("grok") ||
          aiModel.includes("kimi"))
      ) {
        hasAnyImage = Array.isArray(history)
          ? history.some(
            (item) => Array.isArray(item.imageUrl) && item.imageUrl.length > 0
          )
          : false;

        if (aiModel.includes("grok") || aiModel.includes("kimi")) {
          const imageExtensions = [".jpg", ".jpeg", ".png", ".webp"];

          const hasAnyFiles = Array.isArray(history)
            ? history.some(
              (item) =>
                Array.isArray(item.imageUrl) &&
                item.imageUrl.length > 0 &&
                !item.imageUrl.some((m) =>
                  imageExtensions.some((ext) => m.toLowerCase().endsWith(ext))
                )
            )
            : false;

          aiModel = hasAnyFiles ? "gemini-2.5-flash" : aiModel;
        }
        aiModel = hasAnyImage ? "gemini-2.5-flash" : aiModel;
      }
      // aiModel = "gpt-5-nano"
      console.log(aiModel, "aimodelllllllll----------------");

      // aiModel = "gemini-2.5-flash";
      const { stream } = await generateChatResponseForStream({
        // const { stream } = await generateChatResponseForStream({
        history,
        systemPrompt,
        latestMessage: message,
        imageUrl: aiImage,
        model: aiModel,
        isMediaExists: hasAnyImage,
        isFreeModel: req.body.isFreeModel ? true : false,
        lastResId: checkSession.lastResId ? checkSession.lastResId : "",
        // lastResId: "",
        metadata: {
          isThinkLonger,
          isWebSearch,
          isStudyAndLearn,
          isGenerateImage,
          isDeepResearch,
        },
      });

      let totalMessage = await countMessages({
        query: {
          senderId: user._id,
          role: "USER",
          createdAt: { $gte: startDay, $lte: endDay },
        },
      });
      console.log(totalMessage, "totalMessage---------------");

      if (totalMessage >= 250) {
        await asyncOperation(10000); // 15 seconds delay
      }

      if (aiModel.includes("gemini")) {
        for await (const chunk of stream) {
          // console.log("chunk:------------------>", chunk.candidates);

          let text = "";
          if (
            (isDeepResearch || isStudyAndLearn || isWebSearch) &&
            chunk.candidates?.[0]?.finishReason == "STOP"
          ) {
            text = chunk.candidates?.[0]?.content?.parts?.[0]?.text || "";
            webUrls =
              chunk.candidates?.[0]?.groundingMetadata?.groundingChunks?.length >
                0
                ? chunk.candidates?.[0]?.groundingMetadata.groundingChunks.map(
                  (a) => a.web
                )
                : "";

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
          } else if (isThinkLonger) {
            if (chunk.candidates?.[0]?.content?.parts?.[0]?.thought) {
              thought = chunk.candidates?.[0]?.content?.parts?.[0]?.text || "";
            } else {
              text = chunk.candidates?.[0]?.content?.parts?.[0]?.text || "";
            }
            // console.log("Gemini stream finished (Think Longer)", chunk);
            console.log(
              "Gemini stream finished (Think Longer)---1",
              chunk.candidates?.[0]?.content
            );
            // console.log(
            //   "Gemini stream finished (Think Longer)---2",
            //   chunk.usageMetadata.promptTokensDetails
            // );
          } else {
            text = chunk.candidates?.[0]?.content?.parts?.[0]?.text || "";
          }

          console.log(
            "checking chunk for gemini model:------------------>",
            chunk.candidates?.[0]?.content?.parts
          );

          await redisClient.publish(
            `chat_sessions-${sessionId}`,
            // text
            JSON.stringify({
              text,
              ...(webUrls.length > 0 ? { webUrls } : {}),
              ...(thought != "" ? { thought } : {}),
            })
            // JSON.stringify(aiRess)
          );
          textResponse += text;
        }
      } else if (req.body.isFreeModel && req.body.isFreeModel == true) {
        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content;
          if (content) {
            await redisClient.publish(
              `chat_sessions-${sessionId}`,
              JSON.stringify({ text: content })
            );
            textResponse += content;
          }
        }
      } else if (aiModel.includes("kimi")) {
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

            await redisClient.publish(
              `chat_sessions-${sessionId}`,
              JSON.stringify({
                ...(data.content && data.content != undefined
                  ? { text: data.content }
                  : { text: "" }),
                ...(data.reasoning_content &&
                  data.reasoning_content != undefined
                  ? { reasoning: data.reasoning_content }
                  : {}),
              })
            );
            textResponse += data.content ? data.content : "";
          }
        }
      } else if (aiModel.includes("claude")) {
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
        stream.on("text", async (delta) => {
          console.log(delta, "CLAUDE------------");

          // if (!delta?.text) return;

          await redisClient.publish(
            `chat_sessions-${sessionId}`,
            JSON.stringify({
              text: delta,
            })
          );

          textResponse += delta;
        });
        console.log("1212121212");

        stream.on("end", async () => {
          console.log("====== CLAUDE MESSAGE STOP ======");

          await redisClient.publish(
            `chat_sessions-${sessionId}`,
            JSON.stringify({ done: true })
          );
        });
        // stream.on("stop", async () => {
        //   console.log("====== CLAUDE STREAM END ======");
        // });

        stream.on("error", (err) => {
          console.error("Claude stream error:", err);
        });
      } else if (aiModel.includes("sonar")) {
        for await (const chunk of stream) {
          const text = chunk?.choices?.[0]?.delta?.content ?? "";
          if (!text) continue;

          textResponse += text;
          webUrls = chunk?.search_results
            ? chunk?.search_results.map((m) => m.url)
            : [];

          // console.log(chunk, "------------------------");

          await redisClient.publish(
            `chat_sessions-${sessionId}`,
            JSON.stringify({ text })
          );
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
      } else {
        for await (const chunk of stream) {
          // console.log(chunk, "---------------------------");

          if (chunk?.type == "response.completed") {
            lastResId = chunk?.response?.id;
          }

          const aiRess = extractTextFromChunk({ chunk });

          // console.log("Publishing chunk to Redis:", aiRess);

          // if (aiRess) {
          // publish chunk to redis
          await redisClient.publish(
            `chat_sessions-${sessionId}`,
            // aiRess
            JSON.stringify({ text: aiRess })
            // JSON.stringify(aiRess)
          );
          textResponse += aiRess;
          // }
        }
      }

      if (user.messageLimit < 10) {
        await redisClient.publish(
          `message-limit-increese`,
          JSON.stringify({
            userId: user._id.toString(),
          })
        );
      }
    }
    let _id = new Types.ObjectId();

    // Signal end of stream
    await redisClient.publish(
      `chat_sessions-${sessionId}`,
      "RESPONSE_ID:-" + _id.toString()
    );

    if (!aiModel.includes("claude")) {
      await redisClient.publish(
        `chat_sessions-${sessionId}`,
        JSON.stringify({ done: true })
      );
    }

    console.log("final result:-->>", textResponse);

    if (checkSession.title == "New Chat" || checkSession.title == "New-Chat") {
      let aiAns =
        message +
        textResponse +
        `  ------->>>    Generate a concise and relevant session title based on the following conversation between a user and AI. The title should reflect the main topic of discussion while maintaining clarity. Ensure the title is in the same language as the conversation. and title should be at least 5 to 7 words long.`;

      checkSession.title = await generatingTitle({ message: aiAns });

      if (req.body.isProjectChat && req.body.projectId) {
        await updateProject({
          query: { _id: req.body.projectId },
          update: {
            $push: { sessionIds: checkSession._id },
          },
        });
      }

      checkSession.lastMessage = message;

      // redisClient.publish(
      //   `message-to-main-server`,
      //   JSON.stringify({ socketType: "create-session", ...checkSession })
      // );
    }

    console.log(
      "Final ai image-------:>  ",
      `${process.env.BASE_URL}/${aiImageUrl}`
    );

    const { botChatpayload, userChatpayload } =
      await generateDbStoreChatStructure({
        id: _id.toString(),
        sessionId,
        senderId: user._id.toString(),
        userMessage: message,
        Airesponse: textResponse,
        imageUrl: imageUrls.length == 0 ? [] : imageUrls,
        thought,
        webUrls,
        aiImageUrl: [...(aiImageUrl == "no-image" ? [] : [aiImageUrl])],
      });

    await storeMessageInRedis({ key, userChatpayload, botChatpayload });

    delete checkSession.userId;
    delete checkSession._id;
    delete checkSession.createdAt;
    delete checkSession.updatedAt;
    delete checkSession.__v;

    await updateSession({
      query: { _id: sessionId },
      update: {
        ...checkSession,
        ...(req.body.newsId ? { newsId: req.body.newsId } : {}),
        ...(req.body.GPTsId ? { gptId: req.body.GPTsId } : {}),
        ...(isWebSearch == true ? { isWebSearch: true } : {}),
        lastResId,
        lastMessage: message,
      },
    });

    // redisClient.publish(
    //   `message-to-main-server`,
    //   JSON.stringify({
    //     socketType: "update-session",
    //     ...checkSession,
    //     lastMessage: message,
    //     userId: sessionUpdate.userId.toString(),
    //   })
    // );

    if (req.body.isProjectChat && req.body.projectId) {
      const embedResponse = await generateEmbedding(textResponse);
      const userEmbedding = await generateEmbedding(message);

      await createChunk({
        projectId: req.body.projectI,
        sessionId,
        pdfUrl: null,
        content: message,
        embedding: userEmbedding[0],
      });
      await createChunk({
        projectId: req.body.projectI,
        sessionId,
        pdfUrl: null,
        content: textResponse,
        embedding: embedResponse[0],
      });

      // await createEmbeddingChunk({
      //   projectId: req.body.projectId,
      //   text: textResponse,
      //   embedding: userEmbedding,
      // });
    }

    console.log("All chunks processed successfully :- ", textResponse);
    // console.timeEnd("createMessageController");

    return res.status(StatusCodes.OK).json({
      message: "Message created successfully",
    });
  } catch (error: any) {
    console.error("Error while creating message", error);
    await redisClient.publish(
      `chat_sessions-${sessionId}`,
      JSON.stringify({
        text: "Something happened wrong",
      })
    );
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const getAllMessagesController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    const { sessionId } = req.params;

    let messages = [];
    // const page = Number(req.query.page) || 1;
    // const limit = Number(req.query.limit) || 0;
    let key = `chat:${sessionId}:${user._id.toString()}`;
    if (await keyExists(key)) {
      // console.log(key);
      let redisData = await getChatMessagesfromRedis(key);
      messages = redisData;
      // console.log(messages, "++++++++++++");
      // limit == 0
      // ?
      // redisData.reverse();
      // : redisData.reverse().slice((page - 1) * limit, page * limit);
      // console.log(messages, "=============");
    } else {
      messages = await findAllMessages({
        query: { sessionId },
        sort: { createdAt: 1 },
        // ...(limit == 0 ? {} : { page, limit }),
      });
      // console.log(messages, "------------");
      console.log(messages, "----------");
    }
    // console.log(messages,"message-------------");

    return res.status(StatusCodes.OK).json(messages);
  } catch (error: any) {
    console.error("Error while fetching messages", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const clearAllMessagesController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    const { sessionId } = req.params;

    let key = `chat:${sessionId}:${user._id.toString()}`;
    if (await keyExists(key)) {
      await redisClient.del(key);
      await redisClient.del(`shadow_${key}`);
    }
    await deleteAllMessages({
      query: { sessionId },
    });

    return res
      .status(StatusCodes.OK)
      .json({ message: "All messages cleared successfully" });
  } catch (error: any) {
    console.error("Error while fetching messages", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const getMemoryMessageController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;

    let session = await findSession({
      query: {
        userId: user._id,
        type: "memorable",
        title: "Memorable Session",
      },
    });

    if (!session) {
      session = await createSession({
        userId: user._id,
        type: "memorable",
        title: "Memorable Session",
      });
    }

    let messages = await findAllMessages({
      query: { sessionId: session._id },
      sort: { createdAt: 1 },
    });

    return res.status(StatusCodes.OK).json(messages);
  } catch (error: any) {
    console.error("Error while fetching messages", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const libraryGetController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;

    let getAllImages: any[] = await findAllMessages({
      query: {
        senderId: user._id,
        $expr: { $ne: [{ $size: "$imageUrl" }, 0] },
        role: "BOT",
      },
      sort: { createdAt: 1 },
    });

    const key = `chat*${user._id.toString()}`;
    const check = await redisClient.keys(key);

    if (check.length > 0) {
      for (const singleKey of check) {
        const allMessages = await getChatMessagesfromRedis(singleKey);

        if (allMessages?.length > 0) {
          const filter = allMessages.filter(
            (msg: any) =>
              msg.isMessageStored == false &&
              msg.role === "BOT" &&
              msg.imageUrl?.length > 0
          );

          getAllImages.push(...filter);
        }
      }
    }

    // 4️⃣ Remove duplicate image URLs
    const uniqueImages = [];
    const seen = new Set();

    for (const img of getAllImages) {
      if (!img?.imageUrl) continue;

      const urls = img.imageUrl.filter((u: string) => {
        if (seen.has(u)) return false;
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
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    uniqueImages.slice(skip, skip + limit);
    // 6️⃣ Format response
    const data = uniqueImages.map((img) => ({
      sessionId: img.sessionId,
      imageUrl: img.imageUrl,
    }));

    for (const message of data) {
      let session = await findSession({ query: { _id: message.sessionId } });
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
        let fetchNews = await axios.get(
          `http://localhost:5005/news/details/${session.newsId}`,
          {
            headers: {
              Authorization: req.header("Authorization"),
            },
          }
        );
        console.log(fetchNews.data);

        //@ts-ignore
        message.newsData = {
          _id: fetchNews.data.data._id,
          title: fetchNews.data.data.title,
        };
      }

      //@ts-ignore
      message.createdAt = session.createdAt;
      //@ts-ignore
      message.title = session.title;
      //@ts-ignore
      message.type = session.type;
      let project = await findProject({ query: { sessionIds: session._id } });
      if (project) {
        //@ts-ignore
        message.projectId = project._id;
      }
    }

    return res.status(StatusCodes.OK).json({
      data: data,
      message: "Fetched all library data successfully",
    });
  } catch (error: any) {
    console.error("Error:", error);
    return res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const likeDislikeMessageController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    const { messageId } = req.params;
    const { isLike, sessionId } = req.body;
    if (
      isLike == null ||
      sessionId == null ||
      sessionId == "" ||
      isLike == ""
    ) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "Bad request",
      });
    }

    let messageData = await findMessage({
      query: { _id: messageId, sessionId, senderId: user._id },
    });

    if (messageData) {
      await updateMessage({
        query: { _id: messageData._id },
        update: { isLike: messageData.isLike ? null : isLike },
      });
    } else {
      let key = `chat:${sessionId}:${user._id.toString()}`;

      if (await keyExists(key)) {
        let allMessages = await getChatMessagesfromRedis(key);
        if (allMessages && allMessages.length > 0) {
          allMessages.map((msg: any) => {
            if (msg._id == messageId) {
              msg.isLike = msg.isLike ? null : isLike;
            }
          });
          await redisClient.hSet(key, {
            message: JSON.stringify(allMessages),
          });
        }
      }
    }

    return res.status(StatusCodes.OK).json({
      message: "Message updated successfully",
    });
  } catch (error: any) {
    console.error("Error while updating message", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

export const shareChatController = async (req: Request, res: Response) => {
  try {
    const { sessionId, userId } = req.params;
    console.log("session", sessionId, "userId", userId);

    const chatSession = await findSession({
      query: { _id: sessionId, userId },
    });
    console.log("chat session :-", chatSession);

    if (!chatSession) {
      return res.status(404).json({ message: "Chat session not found" });
    }

    let page = Number(req.query.page) || 1;
    let limit = Number(req.query.limit) || 10000000000000;
    const key = `chat:${sessionId}:${chatSession.userId.toString()}`;
    let u;
    let checkKey = await keyExists(key);
    if (!checkKey) {
      u = await findAllMessages({
        query: { sessionId: sessionId },
        page,
        limit,
      });
    } else {
      let l = await getChatMessages(key);
      let data = l.filter((d) => d.sessionId);

      let paginationData = data.slice((page - 1) * limit, page * limit);

      if (paginationData.lenth < limit) {
        limit = limit - paginationData.length;
        let data = await findAllMessages({
          query: { sessionId: sessionId },
          page,
          limit,
        });

        u = [...paginationData, ...data];
      } else {
        u = paginationData;
      }
    }
    console.log("messages", u);

    return res.status(StatusCodes.OK).json({ messages: u });
  } catch (e) {
    console.log(e);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ message: e.message });
  }
};

export const getMemorableChatsController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;

    let sessions = await findSession({
      query: {
        userId: user._id,
        type: "memorable",
      },
    });

    if (!sessions) {
      return res.status(StatusCodes.OK).json([]);
    }

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 0;

    const messages = await findAllMessages({
      query: {
        sessionId: sessions._id,
      },
      sort: { createdAt: 1 },
      page,
      limit,
    });

    console.log(messages, "memorable message history-------");

    res.status(StatusCodes.OK).json(messages);
  } catch (error) {
    console.log("Error while fetching memorable chats", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: error.message });
  }
};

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
