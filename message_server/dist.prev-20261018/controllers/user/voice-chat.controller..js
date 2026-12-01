"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.transcribeAudio = exports.webSocketVoiceAiController = void 0;
const url_1 = require("url");
const buffer_1 = require("buffer");
const ws_1 = __importDefault(require("ws"));
const ws_2 = require("ws");
const server_1 = require("../../server");
const openai_1 = require("openai");
const genJWT_1 = require("../../utility/genJWT");
const webSocketVoiceAiController = async (server) => {
    const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
    const OPENAI_WS_URL = process.env.OPENAI_WS_URL;
    // 50 MB per frame: about 3.5 minutes of 24 kHz audio in the app's JSON frame (the ws default is 100 MB).
    const wss = new ws_2.WebSocketServer({ server, path: "/ws/voice-ai", maxPayload: 50 * 1024 * 1024 });
    // Every connection opens a paid OpenAI Realtime session: a few per user at most.
    const MAX_VOICE_SESSIONS_PER_USER = 2;
    const voiceSessions = new Map();
    // let int = 0;
    wss.on("connection", async (clientSocket, req) => {
        console.log("Client connected.---->>>");
        const rawQuery = (0, url_1.parse)(req.url, true).query;
        const query = new URLSearchParams(Object.entries(rawQuery).reduce((acc, [key, value]) => {
            acc[key] = Array.isArray(value) ? value[0] : value ?? "";
            return acc;
        }, {}));
        const roomId = query.get("id");
        // Every connection opens a paid OpenAI Realtime session: require a valid login token
        // (?token=<jwt> or an Authorization header).
        const token = (query.get("token") || String(req.headers["authorization"] || "")).replace(/^Bearer\s+/i, "");
        let authUser = null;
        try {
            authUser = token ? (0, genJWT_1.verifyJWT)(token) : null;
        }
        catch {
            authUser = null;
        }
        if (!authUser) {
            clientSocket.close(4001, "Unauthorized");
            return;
        }
        const voiceUserId = String(authUser.id || authUser._id || "");
        const openSessions = voiceSessions.get(voiceUserId) || 0;
        if (openSessions >= MAX_VOICE_SESSIONS_PER_USER) {
            clientSocket.close(4029, "Too many voice sessions");
            return;
        }
        voiceSessions.set(voiceUserId, openSessions + 1);
        console.log("Connected user:", roomId);
        // A client that drops off the network never sends "close": ping it, and drop it if it stops answering
        // (which also closes its OpenAI session).
        let clientAlive = true;
        clientSocket.on("pong", () => {
            clientAlive = true;
        });
        const heartbeat = setInterval(() => {
            if (!clientAlive) {
                clientSocket.terminate();
                return;
            }
            clientAlive = false;
            try {
                clientSocket.ping();
            }
            catch {
                // already closing
            }
        }, 30000);
        // if (!roomId) {
        //   console.log("Missing roomId. Closing connection.");
        //   clientSocket.close(4000, "Missing id");
        //   return;
        // }
        // let checkRoom = await getChatRoomById(roomId);
        // if (!checkRoom) {
        //   console.log("Room not found. Closing connection.");
        //   clientSocket.close(4001, "Session not found");
        //   return;
        // }
        //model=gpt-4o-realtime-preview-2024-12-17
        const openAiSocket = new ws_1.default(`${OPENAI_WS_URL}?model=gpt-4o-mini-realtime-preview-2024-12-17`, {
            headers: {
                Authorization: `Bearer ${OPENAI_API_KEY}`,
                "OpenAI-Beta": "realtime=v1",
            },
        });
        // console.log("Connecting to OpenAI WebSocket API...", openAiSocket);
        // let audioChunks = [];
        // let delta = "";
        openAiSocket.on("open", () => {
            console.log("Connected to OpenAI WebSocket API.");
        });
        let identifyKey = `${roomId}_${Math.floor(100000 + Math.random() * 900000)}`;
        let responseIdentifier = "";
        let redisKey = `voiceData_${roomId}`;
        openAiSocket.on("message", async (message) => {
            // console.log("Received from OpenAI:", message);
            const data = JSON.parse(message.toString());
            // if (data.type === "session.created") {
            //   console.log("Session created:", data.session);
            //   let updateSessionEvent = {
            //     type: "session.update",
            //     session: {
            //       id: data.session.id,
            //       // voice: "sage",
            //       instructions:
            //         "You are cheerful and helpful. Your voice is so sweet and warm.",
            //       // modalities: ["text"],
            //       modalities: ["audio", "text"],
            //       input_audio_transcription: {
            //         model: "whisper-1",
            //       },
            //     },
            //   };
            //   openAiSocket.send(JSON.stringify(updateSessionEvent));
            // }
            if (data.type === "conversation.item.created" &&
                data.previous_item_id !== null &&
                data.previous_item_id === identifyKey) {
                console.log("Conversation item created:====>>>", data.item.id);
                responseIdentifier = data.item.id;
                // redisKey = data.item.id + "_" + roomId;
            }
            // console.log(
            //   "Response Identifier:-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=>>>",
            //   responseIdentifier
            // );
            if (responseIdentifier != "" && data.type === "response.done") {
                // console.log("Response done for item:", responseIdentifier);
                // if (audioChunks.length > 0) {
                //   // const finalBuffer = Buffer.concat(audioChunks);
                //   // // Step 2: Create WAV header
                //   // const wavHeader = createWavHeader(finalBuffer.length, 24000);
                //   // // Step 3: Concatenate WAV header + PCM16 data
                //   // const wavBuffer = Buffer.concat([wavHeader, finalBuffer]);
                //   // fs.writeFileSync(`outputAudio/output_${int}.wav`, wavBuffer); // Save the audio file in the outputAudio directory
                //   // audioChunks = []; // Clear the audio chunks for the next response
                //   // console.log(`Audio saved as output${int}.wav`);
                //   // int++;
                //   // const wavData = wav.encode([new Int16Array(finalBuffer.buffer)], {
                //   //   sampleRate: 16000,
                //   //   channels: 1,
                //   // });
                //   // fs.writeFileSync("output.wav", wavData);
                //   // console.log("Audio saved as output.wav")
                //   // ;
                //   console.log("Sending final audio to client........");
                //   // clientSocket.send(
                //   //   JSON.stringify({
                //   //     type: "response.audio.delta",
                //   //     event_id: "event_Bpr4L3v1iPDSIvebuRnNK",
                //   //     response_id: "resp_Bpr4KqBxJcbmGCoiCpeOS",
                //   //     item_id: "item_Bpr4KwFqlCvnqvLFfGXzY",
                //   //     output_index: 0,
                //   //     content_index: 0,
                //   //     delta: delta,
                //   //   })
                //   // );
                //   // delta = ""; // Reset delta for the next response
                // }
                if (data.response?.output?.length > 0 &&
                    data.response?.output[0]?.id == responseIdentifier) {
                    // if (redisKey.includes(responseIdentifier)) {
                    console.log("[OpenAI Incoming]  :-", data.response.output[0].content[0]);
                    console.log("\n\n Time is ------->>>>", new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
                    let content = data.response.output[0].content[0];
                    // clientSocket.send(content.toString());
                    //   const botChatpayload: any = {
                    //     roomId: roomId,
                    //     sender: "BOT",
                    //     message: content.transcript,
                    //     userId: checkRoom.user.toString(),
                    //     thumbnail: "",
                    //     createdAt: new Date(),
                    //     updatedAt: new Date(),
                    //   };
                    //   await redisChatStoreWithMainKey(redisKey, botChatpayload);
                    //   await shadowKeyWithExpireTime(`voiceShadow_${redisKey}`, 3600); // 1 hour
                    //   let getData = await getChatMessagesfromRedis(redisKey);
                    //   if (getData && getData.length == 2) {
                    //     // console.log("getData:------------------->", getData);
                    //     if (checkRoom.title == "New Chat") {
                    //       console.log("Generating new chat room title...");
                    //       let aiAns =
                    //         getData[0].message +
                    //         content.transcript +
                    //         `  ------->>>    Generate a concise and relevant session title based on the following conversation between a user and AI. The title should reflect the main topic of discussion while maintaining clarity. Ensure the title is in the same language as the conversation. and title should be at least 5 to 7 words long.`;
                    //       // console.log("aiAns---->>>", aiAns);
                    //       //and also give me response in this language what i send language code ${user.userLanguageCode}
                    //       // const model = GEMINI_AI_PROVIDER.getGenerativeModel({
                    //       //   model: "gemini-1.5-flash",
                    //       // });
                    //       // const title = await model.generateContent({
                    //       //   contents: [{ role: "user", parts: [{ text: aiAns }] }],
                    //       // });
                    //       let chatCompletion =
                    //         await OPEN_AI_PROVIDER.chat.completions.create({
                    //           user: "",
                    //           messages: [{ role: "user", content: aiAns }],
                    //           model: "gpt-4o-mini",
                    //           max_tokens: 4000,
                    //           stream: false,
                    //         });
                    //       // let newChatRoomTitle = title.response.text();
                    //       let newChatRoomTitle = chatCompletion.choices[0].message.content;
                    //       // console.log("newChatRoomTitle", newChatRoomTitle);
                    //       // if (textResponse !== "Hello! How can I assist you today?") {
                    //       checkRoom.title = newChatRoomTitle;
                    //       // console.log("chatRoom.title", newChatRoomTitle);
                    //       let roomData: any = await updateChatRoomById(
                    //         new ChatRoom(checkRoom)
                    //       );
                    //       delete roomData.message;
                    //       roomData.message = "";
                    //       roomData.isFavourite = false;
                    //       // console.log("roomData---=-=-=-", roomData);
                    //       io.to(checkRoom.user.toString()).emit("create-chatroom", [
                    //         {
                    //           ...roomData,
                    //         },
                    //       ]);
                    //       // }
                    //     }
                    //   }
                    // }
                }
            }
            // if (data.type === "response.audio.delta" && data.delta) {
            //   // clientSocket.send(data.delta.toString());
            //   const audioBuffer = Buffer.from(data.delta, "base64");
            //   audioChunks.push(audioBuffer);
            //   // clientSocket.send(
            //   //   JSON.stringify({
            //   //     type: "response.audio.delta",
            //   //     event_id: "event_Bpr4L3v1iPDSIvebuRnNK",
            //   //     response_id: "resp_Bpr4KqBxJcbmGCoiCpeOS",
            //   //     item_id: "item_Bpr4KwFqlCvnqvLFfGXzY",
            //   //     output_index: 0,
            //   //     content_index: 0,
            //   //     delta: data.delta,
            //   //   })
            //   // );
            //   // delta += data.delta;
            // }
            if (data.type === "response.error" || data.type === "error") {
                console.error("Error in response:", data);
                clientSocket.send(JSON.stringify({
                    ...data,
                }));
            }
            // let l = JSON.parse(message.toString());
            // if (
            //   l &&
            //   l.response &&
            //   l.response.output &&
            //   l.response.output[0]?.content
            // ) {
            //   console.log("Response content:----", l.response.output[0]);
            //   console.log("Response content:", l.response.output[0].content);
            // }
            // console.log("Sending to client:");
            if (clientSocket.readyState === ws_1.default.OPEN) {
                clientSocket.send(message.toString());
            }
        });
        openAiSocket.on("close", () => {
            console.log("OpenAI WebSocket closed.");
            if (clientSocket.readyState === ws_1.default.OPEN)
                clientSocket.close(1011, "Upstream closed");
            // Save final audio
        });
        openAiSocket.on("error", (error) => {
            console.error("OpenAI WebSocket error:", error);
            // clientSocket.close();
        });
        // A bad frame (invalid JSON, missing audio) must only fail this message, never the whole server.
        clientSocket.on("message", (message) => {
            handleClientMessage(message).catch((error) => console.log("Voice message failed:", error?.message));
        });
        const handleClientMessage = async (message) => {
            // console.log("Received from client:", message.toString());
            let wsPayload = JSON.parse(message.toString());
            // Only well-formed audio frames. `buffer` (base64 audio) is what goes to OpenAI; a crafted
            // transcriptBuffer such as {"length": 500000000} must never be turned into a Buffer.
            const transcript = wsPayload?.transcriptBuffer;
            if (!(Array.isArray(transcript) || typeof transcript === "string") ||
                transcript.length === 0 ||
                typeof wsPayload?.buffer !== "string" ||
                wsPayload.buffer.length === 0) {
                return;
            }
            //   if (wsPayload.isUpdateSession) {
            //     console.log(
            //       "Updating session with new voice and instructions.",
            //       wsPayload
            //     );
            //     // Update session with new voice and instructions
            //     let updateSessionEvent = {
            //       type: "session.update",
            //       session: {
            //         voice: wsPayload.voice,
            //         instructions:
            //           "You are cheerful and helpful. Your voice is so sweet and warm.",
            //         modalities: ["audio", "text"],
            //       },
            //     };
            //     openAiSocket.send(JSON.stringify(updateSessionEvent));
            //     return;
            //   }
            //   if (wsPayload.isConnectionClose) {
            //     console.log("Closing connection for roomId:", wsPayload);
            //     // let redisKey = `voiceData_${wsPayload.roomId}`;
            //     // if (wsPayload.doesConversationHappen) {
            //     //   await shadowKeyWithExpireTime(`voiceShadow_${redisKey}`, 1); // 1 seconds
            //     // } else {
            //     //   await deleteChatMessagesfromRedis(redisKey);
            //     //   await deleteChatRoomByID(wsPayload.roomId);
            //     // }
            //     return;
            //   }
            // let transcriptBuffer = await convertPCMBase64ToAudio(
            //   wsPayload.buffer,
            //   "wav"
            // );
            // A Whisper transcription used to run here on every utterance: it was paid for, logged the user's
            // words, and its result was never used.
            // const userChatpayload: any = {
            //   roomId: roomId,
            //   sender: "USER",
            //   message: "[No transcription available]",
            //   userId: checkRoom.user.toString(),
            //   thumbnail: "",
            //   createdAt: new Date(),
            //   updatedAt: new Date(),
            //   // };
            //   const userChatpayload: any = {
            //     roomId: roomId,
            //     sender: "USER",
            //     message:
            //       userInputText.length > 0
            //         ? userInputText.includes("www.zeoranger.co.uk")
            //           ? "hello"
            //           : userInputText
            //         : "[No transcription available]",
            //     userId: checkRoom.user.toString(),
            //     thumbnail: "",
            //     createdAt: new Date(),
            //     updatedAt: new Date(),
            //   };
            //   await redisChatStoreWithMainKey(redisKey, userChatpayload);
            //   await shadowKeyWithExpireTime(`voiceShadow_${redisKey}`, 3600); // 1 hour
            // console.log("Sending user input to OpenAI...", wsPayload.buffer);
            // for (const e of sendDataFunction) {
            //   clientSocket.send(JSON.stringify(e));
            // }
            // return;
            // A new item id per utterance (ids must be unique within the OpenAI session; the reply is matched to it).
            identifyKey = `${String(roomId).slice(0, 20)}_${Date.now().toString(36)}`;
            const createConversationEvent = {
                type: "conversation.item.create",
                item: {
                    id: identifyKey,
                    type: "message",
                    role: "user",
                    content: [
                        {
                            type: "input_audio",
                            // media_type:
                            //   "audio/raw;encoding=signed-integer;bits=16;rate=24000;channels=1",
                            // audio: buffer, // audioBase64,
                            audio: wsPayload.buffer, // audioBase64,
                            // audio: audioBase64, // audioBase64,
                        },
                    ],
                },
            };
            // const createConversationEvent = {
            //   type: "conversation.item.create",
            //   item: {
            //     id: identifyKey,
            //     type: "message",
            //     role: "user",
            //     content: [
            //       {
            //         type: "input_text",
            //         text: wsPayload.userInputText,
            //       },
            //     ],
            //   },
            // };
            // console.log(
            //   "Sending to OpenAI:",
            //   JSON.stringify(createConversationEvent)
            // );
            if (openAiSocket.readyState === ws_1.default.OPEN) {
                console.log("Sending conversation item to OpenAI...");
                openAiSocket.send(JSON.stringify(createConversationEvent));
            }
            const createResponseEvent = {
                event_id: `event_response_1234567890_${Date.now()}`,
                type: "response.create",
                response: {
                    // modalities: ["text"],
                    modalities: ["text", "audio"],
                    instructions: "You are cheerful and helpful.Your voice is so sweet and warm.",
                },
            };
            if (openAiSocket.readyState === ws_1.default.OPEN) {
                openAiSocket.send(JSON.stringify(createResponseEvent));
            }
        };
        clientSocket.on("close", () => {
            console.log("Client disconnected. from roomId:", roomId);
            clearInterval(heartbeat);
            const left = (voiceSessions.get(voiceUserId) || 1) - 1;
            if (left > 0)
                voiceSessions.set(voiceUserId, left);
            else
                voiceSessions.delete(voiceUserId);
            openAiSocket.close();
        });
        clientSocket.on("error", (error) => {
            console.error("Client WebSocket error:", error);
        });
    });
    console.log(`WebSocket server running on ws://localhost:${process.env.WEB_SOCKET_PORT}/ws/voice-ai`);
    function createWavHeader(dataSize, sampleRate) {
        const header = buffer_1.Buffer.alloc(44);
        // "RIFF" chunk descriptor
        header.write("RIFF", 0);
        header.writeUInt32LE(36 + dataSize, 4); // File size
        header.write("WAVE", 8);
        // "fmt " sub-chunk
        header.write("fmt ", 12);
        header.writeUInt32LE(16, 16); // Sub-chunk size (16 for PCM)
        header.writeUInt16LE(1, 20); // Audio format (1 = PCM)
        header.writeUInt16LE(1, 22); // Number of channels (1 = mono)
        header.writeUInt32LE(sampleRate, 24); // Sample rate
        header.writeUInt32LE(sampleRate * 2, 28); // Byte rate (SampleRate * NumChannels * BitsPerSample/8)
        header.writeUInt16LE(2, 32); // Block align (NumChannels * BitsPerSample/8)
        header.writeUInt16LE(16, 34); // Bits per sample
        // "data" sub-chunk
        header.write("data", 36);
        header.writeUInt32LE(dataSize, 40); // Data size
        return header;
    }
};
exports.webSocketVoiceAiController = webSocketVoiceAiController;
const transcribeAudio = async ({ data, audioFormat, }) => {
    try {
        // const cleanedBase64 = data.replace(/^data:audio\/\w+;base64,/, "");
        // const buffer = Buffer.from(data, "base64");
        // const buffer = Buffer.from(data);
        const buffer = buffer_1.Buffer.from(Uint8Array.from(data));
        // console.log("-=-=-=-=-=-=-", buffer.slice(0, 12).toString()); // should start with "RIFF....WAVE"
        // // fs.writeFileSync("test.wav", data);
        // fs.writeFileSync("test.m4a", buffer);
        // console.log("Audio format:", audioFormat);
        const file = await (0, openai_1.toFile)(buffer, "audio.wav", {
            type: `audio/wav`,
        });
        const transcription = await server_1.OPEN_AI_PROVIDER.audio.transcriptions.create({
            file: file,
            model: "whisper-1",
            language: "en",
        });
        // console.log("Transcription response:", transcription, "================");
        // const audioFile = new File([buffer], `audio.${audioFormat}`, {
        //   type: `audio/${audioFormat}`,
        // });
        // // // let audioBuffer = bufferToStream(buffer as Buffer);
        // const transcription = await OPEN_AI_PROVIDER.audio.transcriptions.create({
        //   // file: fs.createReadStream(data),
        //   file: audioFile,
        //   model: "whisper-1",
        //   // response_format: "text",
        //   response_format: "json",
        // });
        // console.log("Transcribed Text:", transcription.text);
        return transcription.text;
    }
    catch (error) {
        console.log("gotttt error", error);
        return "[No transcription available]";
        // console.error(
        //   "Transcription error:",
        //   error.response?.data || error.message,
        //   "1321312312312312312321"
        // );
    }
};
exports.transcribeAudio = transcribeAudio;
//# sourceMappingURL=voice-chat.controller..js.map