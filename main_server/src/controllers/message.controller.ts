import axios from "axios";
import { redisClientDuplicate } from "../utility/startServer";
import http from "http";
require("dotenv").config();

export const createMessageController = async (req: any, res: any) => {
  // console.log("getting data for create message :", data);

  console.log("token:", req.headers["authorization"]);

  let response = await axios.post(
    `${process.env.MESSAGE_PORT}/message/create`,
    req.body,
    {
      headers: {
        Authorization: req.headers["authorization"],
        "Content-Type": "application/json",
      },
      responseType: "stream",
    }
  );

  // set headers for SSE
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  // Pipe the SSE stream from message server -> client
  response.data.on("data", (chunk: Buffer) => {
    res.write(chunk);
  });

  response.data.on("end", () => {
    res.end();
  });

  response.data.on("error", (err: any) => {
    console.error("Stream error:", err);
    res.end();
  });
};

export const createMessageWithHttpController = async (req: any, res: any) => {
  // 🔥 disable timeouts
  req.setTimeout(0);
  res.setTimeout(0);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const options = {
    hostname: "localhost",
    port: process.env.MESSAGE_PORT_1,
    path: "/message/create-redis",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: req.headers["authorization"] || "",
      Connection: "keep-alive",
    },
  };

  const proxyReq = http.request(options, (proxyRes) => {
    proxyRes.setTimeout(0);

    proxyRes.on("data", (chunk) => {
      if (!res.writableEnded) {
        res.write(chunk);
      }
    });

    proxyRes.on("end", () => {
      if (!res.writableEnded) {
        res.end();
      }
    });
  });

  proxyReq.setTimeout(0);

  proxyReq.on("error", (err) => {
    console.error("Proxy error:", err);
    if (!res.writableEnded) res.end();
  });

  // 🔥 handle client disconnect
  req.on("close", () => {
    proxyReq.destroy();
  });

  proxyReq.write(JSON.stringify(req.body));
  proxyReq.end();
};

// export const createMessageWithHttpController = async (req: any, res: any) => {
//   const options = {
//     hostname: "localhost",
//     port: process.env.MESSAGE_PORT_1,
//     path: "/message/create-redis",
//     method: "POST",
//     headers: {
//       "Content-Type": "application/json",
//       Authorization: req.headers["authorization"] || "",
//     },
//   };

//   const proxyReq = http.request(options, (proxyRes) => {
//     res.setHeader("Content-Type", "text/event-stream");
//     res.setHeader("Cache-Control", "no-cache");
//     res.setHeader("Connection", "keep-alive");

//     proxyRes.on("data", (chunk) => {
//       res.write(chunk); // pipe chunks directly to client
//     });

//     proxyRes.on("end", () => {
//       res.end();
//     });
//   });

//   proxyReq.on("error", (err) => {
//     console.error("Proxy error:", err);
//     res.status(500).json({ error: "Stream proxy failed" });
//   });

//   proxyReq.write(JSON.stringify(req.body));
//   proxyReq.end();
// };

// const clients: Map<string, Set<any>> = new Map();

// redisClientDuplicate.pSubscribe("chat_sessions-*", (message, channel) => {
//   const sessionId = channel.split("chat_sessions-")[1];
//   const sessionClients = clients.get(sessionId) || new Set();
//   for (const res of sessionClients) {
//     res.write(`data: ${message}\n\n`);
//   }
// });

// fast response with redis pubsub and SSE ( http )

export const createMessageWithRedisController = async (req: any, res: any) => {
  const { sessionId } = req.body;
  const channel = `chat_sessions-${sessionId}`;
  let isSubscribed = false;
  let isResponseEnded = false;

  const safeEnd = () => {
    if (!isResponseEnded) {
      isResponseEnded = true;
      res.end();
    }
  };

  const cleanup = async () => {
    if (isSubscribed) {
      try {
        await redisClientDuplicate.unsubscribe(channel);
        isSubscribed = false;
      } catch (err) {
        console.error("Cleanup unsubscribe error:", err);
      }
    }
    safeEnd();
  };

  try {
    if (!sessionId) {
      return res.status(400).json({ error: "sessionId is required" });
    }

    /* ⭐ 1️⃣ Disable request & socket timeout */
    req.setTimeout(0);
    res.setTimeout(0);
    req.socket.setTimeout(0);
    res.socket.setTimeout(0);

    /* ⭐ 2️⃣ SSE headers */
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    /* ⭐ 3️⃣ Redis subscription */
    await redisClientDuplicate.subscribe(channel, async (data: string) => {
      if (isResponseEnded) return;

      try {
        res.write(`data: ${data}\n\n`);

        if (data.startsWith("{")) {
          const msg = JSON.parse(data);
          if (msg?.done === true) {
            await cleanup();
          }
        }
      } catch (err) {
        console.error("SSE write error:", err);
        await cleanup();
      }
    });

    isSubscribed = true;

    /* ⭐ 4️⃣ Proxy request with VERY HIGH timeout */
    const proxyReq = http.request(
      {
        hostname: "localhost",
        port: process.env.MESSAGE_PORT_1,
        path: "/message/create",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: req.headers["authorization"] || "",
        },
        timeout: 0, // ⭐ NEVER timeout proxy request
      },
      (proxyRes) => {
        console.log("Proxy response status:", proxyRes.statusCode);

        if (proxyRes.statusCode !== 200) {
          if (!isResponseEnded) {
            res.write(
              `data: ${JSON.stringify({
                error: "Failed to create message",
                code: proxyRes.statusCode,
              })}\n\n`
            );
          }
          cleanup();
        }

        proxyRes.on("data", () => {});
        proxyRes.on("end", () => {
          console.log("Proxy response complete");
        });
      }
    );

    proxyReq.on("error", async (err) => {
      console.error("Proxy request error:", err);
      if (!isResponseEnded) {
        res.write(
          `data: ${JSON.stringify({
            error: "Service unavailable",
            message: err.message,
          })}\n\n`
        );
      }
      await cleanup();
    });

    proxyReq.write(JSON.stringify(req.body));
    proxyReq.end();

    /* ⭐ 5️⃣ Client disconnect cleanup */
    req.on("close", async () => {
      console.log("Client disconnected");
      await cleanup();
    });
  } catch (error: any) {
    console.error("Controller error:", error);
    await cleanup();
  }
};

// export const createMessageWithRedisController = async (req: any, res: any) => {
//   const { sessionId } = req.body;
//   const channel = `chat_sessions-${sessionId}`;
//   let isSubscribed = false;
//   let isResponseEnded = false;

//   const safeEnd = () => {
//     if (!isResponseEnded) console.log("isResponseEnded-------------");
//     {
//       isResponseEnded = true;
//       res.end();
//     }
//   };

//   const cleanup = async () => {
//     if (isSubscribed) {
//       try {
//         await redisClientDuplicate.unsubscribe(channel);
//         isSubscribed = false;
//       } catch (err) {
//         console.error("Cleanup unsubscribe error:", err);
//       }
//     }
//     safeEnd();
//   };

//   try {
//     if (!sessionId) {
//       return res.status(400).json({ error: "sessionId is required" });
//     }

//     // Set SSE headers
//     req.setTimeout(0);
//     res.setTimeout(0);
//     res.setHeader("Content-Type", "text/event-stream");
//     res.setHeader("Cache-Control", "no-cache");
//     res.setHeader("Connection", "keep-alive");
//     res.flushHeaders(); // Send headers immediately

//     // Subscribe to Redis
//     await redisClientDuplicate.subscribe(channel, async (data: string) => {
//       if (isResponseEnded) return;
//       try {
//         // Always stream raw data first
//         res.write(`data: ${data}\n\n`);

//         let msg: any = null;

//         // Try parsing JSON safely
//         if (data.startsWith("{")) {
//           msg = JSON.parse(data);
//         }

//         // Handle DONE signal
//         if (msg?.done) {
//           await cleanup();
//           return;
//         }

//         // OPTIONAL: handle legacy plain-text end markers
//         // if (data.startsWith("RESPONSE_ID")) {
//         //   await cleanup();
//         //   return;
//         // }
//       } catch (err) {
//         console.error("Error writing to stream:", err);
//         await cleanup();
//       }
//       // try {
//       //   const msg = JSON.parse(data);
//       //   if (msg.done) {
//       //     await cleanup();
//       //   }
//       //   res.write(`data: ${data}\n\n`);
//       //   console.log(msg, "-=-=-=-=-=-=-=-=-");

//       //   if (data.includes("RESPONSE_ID")) {
//       //     await cleanup();
//       //   }
//       // } catch (err) {
//       //   console.error("Error writing to stream:", err);
//       //   await cleanup();
//       // }
//     });
//     isSubscribed = true;

//     // Proxy request to message service
//     const options = {
//       hostname: "localhost",
//       port: process.env.MESSAGE_PORT_1,
//       path: "/message/create",
//       method: "POST",
//       headers: {
//         "Content-Type": "application/json",
//         Authorization: req.headers["authorization"] || "",
//       },
//       timeout: 30000, // 30 second timeout
//     };

//     const proxyReq = http.request(options, (proxyRes) => {
//       console.log("Proxy response status:", proxyRes.statusCode);

//       if (proxyRes.statusCode !== 200) {
//         console.error("Message service error:", proxyRes.statusCode);
//         // Send error via SSE
//         if (!isResponseEnded) {
//           res.write(
//             `data: ${JSON.stringify({
//               error: "Failed to create message",
//               code: proxyRes.statusCode,
//             })}\n\n`
//           );
//         }
//         cleanup();
//       }

//       // Consume response data
//       proxyRes.on("data", () => {});
//       proxyRes.on("end", () => {
//         console.log("Proxy response complete");
//       });
//     });

//     proxyReq.on("error", async (err) => {
//       console.error("Proxy request error:", err);
//       // Send error via SSE if stream is still open
//       if (!isResponseEnded) {
//         res.write(
//           `data: ${JSON.stringify({
//             error: "Service unavailable",
//             message: err.message,
//           })}\n\n`
//         );
//       }
//       await cleanup();
//     });

//     proxyReq.on("timeout", async () => {
//       console.error("Proxy request timeout");
//       proxyReq.destroy();
//       if (!isResponseEnded) {
//         res.write(`data: ${JSON.stringify({ error: "Request timeout" })}\n\n`);
//       }
//       await cleanup();
//     });

//     proxyReq.write(JSON.stringify(req.body));
//     proxyReq.end();

//     // Client disconnect handler
//     req.on("close", async () => {
//       console.log("Client disconnected");
//       await cleanup();
//     });
//   } catch (error: any) {
//     console.error("Controller error:", error);
//     await cleanup();
//   }
// };

export const getAllMessagesController = async (req: any, res: any) => {
  try {
    const { sessionId } = req.params;
    let response = await axios.get(
      `${process.env.MESSAGE_PORT}/message/${sessionId}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const messages = response.data;

    return res.status(200).json(messages);
  } catch (error) {
    console.error("Error while fetching messages", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const shareAllMessagesController = async (req: any, res: any) => {
  try {
    const { sessionId, userId } = req.params;
    let response = await axios.get(
      `${process.env.MESSAGE_PORT}/message/share/${sessionId}/${userId}`
    );

    const messages = response.data.messages;
    console.log("messagess -", messages);

    return res.status(200).render("share-chat", { messages: messages });
  } catch (error) {
    console.error("Error while fetching messages", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const removeAllMessagesController = async (req: any, res: any) => {
  try {
    const { sessionId } = req.params;
    let response = await axios.delete(
      `${process.env.MESSAGE_PORT}/message/clear-messages/${sessionId}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
      }
    );

    const messages = response.data;

    return res.status(200).json(messages);
  } catch (error) {
    console.error("Error while fetching messages", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const doLikeDislikeOnMessagesController = async (req: any, res: any) => {
  try {
    const { messageId } = req.params;
    const payload = req.body;
    let response = await axios.post(
      `${process.env.MESSAGE_PORT}/message/like-dislike/${messageId}`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
      }
    );

    const messages = response.data;

    return res.status(200).json(messages);
  } catch (error) {
    console.error("Error while fetching messages", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getAllLibraryController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.MESSAGE_PORT}/message/library`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const messages = response.data;

    return res.status(200).json(messages);
  } catch (error) {
    console.error("Error while fetching messages", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getAllMemorableChatsController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.MESSAGE_PORT}/message/get-memorable-chats`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const messages = response.data;

    return res.status(200).json(messages);
  } catch (error) {
    console.error("Error while fetching messages", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

// redis pubsub and SSE ( http ) with error handling
// export const createMessageWithRedisController = async (req: any, res: any) => {
//   const { sessionId } = req.body;
//   if (!sessionId) {
//     return res.status(400).json({ error: "sessionId is required" });
//   }

//   // set headers for SSE
//   res.setHeader("Content-Type", "text/event-stream");
//   res.setHeader("Cache-Control", "no-cache");
//   res.setHeader("Connection", "keep-alive");

//   const channel = `chat_sessions-${sessionId}`;
//   let isClosed = false;

//   const cleanup = async () => {
//     if (!isClosed) {
//       isClosed = true;
//       try {
//         await redisClientDuplicate.unsubscribe(channel);
//       } catch (err) {
//         console.error("Redis unsubscribe error:", err);
//       }
//       res.end();
//     }
//   };

//   try {
//     // subscribe to redis channel
//     await redisClientDuplicate.subscribe(channel, async (data) => {
//       try {
//         console.log("Received data from Redis:", data);

//         res.write(`data: ${data}\n\n`);

//         // Handle special event
//         if (data === "DREAM-GENERATED-SUCCESSFULLY") {
//           await cleanup();
//         }
//       } catch (err) {
//         console.error("Error handling Redis message:", err);
//         await cleanup();
//       }
//     });
//   } catch (err) {
//     console.error("Redis subscribe error:", err);
//     return cleanup();
//   }

//   try {
//     // trigger the message creation on :5002
//     const options = {
//       hostname: "localhost",
//       port: 5002,
//       path: "/message/create-redis",
//       method: "POST",
//       headers: {
//         "Content-Type": "application/json",
//         Authorization: req.headers["authorization"] || "",
//       },
//     };

//     const proxyReq = http.request(options, (proxyRes) => {
//       // Consume proxy response silently, SSE comes from Redis
//       proxyRes.on("data", () => {});
//       proxyRes.on("end", () => {});
//     });

//     proxyReq.on("error", async (err) => {
//       console.error("Proxy error:", err);
//       await cleanup();
//     });

//     proxyReq.write(JSON.stringify(req.body));
//     proxyReq.end();
//   } catch (err) {
//     console.error("HTTP trigger error:", err);
//     await cleanup();
//   }

//   // Auto-cleanup if client disconnects
//   req.on("close", async () => {
//     console.log("Client closed connection, cleaning up...");
//     await cleanup();
//   });
// };
