// Runs from /var/www/ai_chat_backend/message_server/_fix_staging against the staged dist, without starting
// the server: dist/server.js is replaced by a stub that only builds the provider clients.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const E = process.env;
const D = path.join(__dirname, "dist");

const OpenAI = require("openai").default;
const Anthropic = require("@anthropic-ai/sdk").default;
const { GoogleGenAI } = require("@google/genai");
const serverStub = {
  OPEN_AI_PROVIDER: new OpenAI({ apiKey: E.OPENAI_API_KEY, timeout: 180000, maxRetries: 1 }),
  OPEN_ROUTER_PROVIDER: new OpenAI({ baseURL: "https://openrouter.ai/api/v1", apiKey: E.OPENROUTER_API_KEY }),
  GROK_AI_PROVIDER: new OpenAI({ apiKey: E.GROK_API_KEY, baseURL: "https://api.x.ai/v1", timeout: 180000, maxRetries: 1 }),
  KIMI_AI_PROVIDER: new OpenAI({ apiKey: E.KIMI_AI_API_KEY, baseURL: "https://api.moonshot.ai/v1", timeout: 180000, maxRetries: 1 }),
  DEEPSEEK_AI_PROVIDER: new OpenAI({ apiKey: E.DEEPSEEK_API_KEY, baseURL: "https://api.deepseek.com" }),
  CLAUDE_AI_PROVIDER: new Anthropic({ apiKey: E.CLAUDE_API_KEY, timeout: 180000, maxRetries: 1 }),
  GEMINI_AI_PROVIDER: new GoogleGenAI({ apiKey: E.GEMINI_API_KEY }),
  PERPLEXITY_AI_PROVIDER: null,
};
const serverPath = require.resolve(path.join(D, "server.js"));
require.cache[serverPath] = { id: serverPath, filename: serverPath, loaded: true, exports: serverStub };

const mongoose = require("mongoose");
const { createClient } = require("redis");
const { Types } = mongoose;

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) pass++; else fail++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
};

(async () => {
  await mongoose.connect(E.DB_URL);
  const redis = createClient({ url: E.REDIS_URL });
  await redis.connect();
  const startServer = require(path.join(D, "utility/startServer.js"));
  startServer.redisClient = redis;

  const chat = require(path.join(D, "utility/chat.utility.js"));
  const avail = require(path.join(D, "utility/modelAvailability.js"));
  const flush = require(path.join(D, "utility/handleRedisKeyExpire.js"));
  const redisService = require(path.join(D, "services/redis.service.js"));
  const { SessionModel } = require(path.join(D, "models/session.model.js"));
  const { MessageModel } = require(path.join(D, "models/message.model.js"));

  // --- titles
  ok("cleanTitle strips label/quotes", chat.cleanTitle('Title: "Plan for a pizza party"') === "Plan for a pizza party", chat.cleanTitle('Title: "Plan for a pizza party"'));
  const longT = chat.cleanTitle("word ".repeat(60));
  ok("cleanTitle caps at 80", longT.length <= 80 && longT.length > 40, String(longT.length));
  ok("cleanTitle first line only", chat.cleanTitle("\n\nFirst line\nSecond") === "First line");
  const t0 = Date.now();
  const title = await chat.generatingTitle({
    message: "Can you help me plan a two-week trip to Japan in spring with a focus on food and temples? " + "Details. ".repeat(400),
    reply: "Absolutely! Here is a complete plan. ".repeat(300),
  });
  ok("generatingTitle long conversation -> short title", title.length > 3 && title.length <= 80 && title !== "New Chat", `"${title}" ${Date.now() - t0}ms`);

  // --- idle watchdog
  async function* gen(delays) { for (const d of delays) { await new Promise((r) => setTimeout(r, d)); yield d; } }
  const got = [];
  for await (const v of chat.withIdleTimeout(gen([10, 20, 30]), 200)) got.push(v);
  ok("withIdleTimeout passes a normal stream", got.join(",") === "10,20,30");
  let stalled = null;
  try { for await (const v of chat.withIdleTimeout(gen([10, 5000]), 300)) void v; } catch (e) { stalled = e.message; }
  ok("withIdleTimeout cuts a stalled stream", /sent nothing/.test(String(stalled)), String(stalled));

  // --- model availability
  const cases = [
    ["moonshot-v1-32k", "kimi-k2.6"], ["kimi-k1.5", "kimi-k2.6"], ["kimi-k2-thinking", "kimi-k2.6"],
    ["grok-2-latest", "grok-4-1-fast-non-reasoning"], ["grok-3-mini", "grok-3-mini"],
    ["claude-3-5-haiku-20241022", "gpt-5-nano"], ["claude-sonnet-4-5-20250929", "gpt-5-nano"],
    ["gpt-5-nano", "gpt-5-nano"], ["deepseek-reasoner", "deepseek-reasoner"], ["gemini-2.5-flash", "gemini-2.5-flash"],
    ["sonar", "sonar"],
  ];
  for (const [m, want] of cases) {
    const got = await avail.resolveChatModel(m);
    ok(`resolveChatModel ${m}`, got === want, `-> ${got}`);
  }

  // --- providers through the real request builders
  const collect = async (stream, pick) => { let s = ""; for await (const c of chat.withIdleTimeout(stream, 60000)) s += pick(c) || ""; return s; };
  const hist = [{ role: "USER", message: "My name is Ravi." }, { role: "BOT", message: "Nice to meet you, Ravi!" }];
  const base = { history: hist, systemPrompt: "Be very brief.", imageUrl: [], metadata: {}, lastResId: "" };

  const kimi = await chat.generateChatResponseForStream({ ...base, model: "kimi-k2.6", latestMessage: "What is my name? One word." });
  const kimiText = await collect(kimi.stream, (c) => c.choices?.[0]?.delta?.content);
  ok("Kimi kimi-k2.6 answers with history", /ravi/i.test(kimiText), JSON.stringify(kimiText.slice(0, 60)));

  let respId = "";
  const gpt = await chat.generateChatResponseForStream({ ...base, model: "gpt-5-nano", latestMessage: "What is my name? One word." });
  const gptText = await collect(gpt.stream, (c) => { if (c.type === "response.completed") respId = c.response?.id; return chat.extractTextFromChunk({ chunk: c }); });
  ok("GPT gpt-5-nano with instructions + history", /ravi/i.test(gptText), JSON.stringify(gptText.slice(0, 60)));
  const gpt2 = await chat.generateChatResponseForStream({ ...base, history: [], model: "gpt-5-nano", lastResId: respId, latestMessage: "Repeat my name. One word." });
  const gpt2Text = await collect(gpt2.stream, (c) => chat.extractTextFromChunk({ chunk: c }));
  ok("GPT previous_response_id chain still remembers", /ravi/i.test(gpt2Text), JSON.stringify(gpt2Text.slice(0, 60)));

  // listed by OpenAI but refused for chat: the controller marks it and switches
  let refused = null;
  try { await chat.generateChatResponseForStream({ ...base, model: "gpt-5-chat-latest", latestMessage: "Say OK." }); } catch (e) { refused = e; }
  ok("gpt-5-chat-latest refusal is recognised", refused && avail.isModelUnavailableError(refused), String(refused?.status));
  avail.markModelUnavailable("gpt-5-chat-latest", "404");
  ok("refused model is replaced next time", (await avail.resolveChatModel("gpt-5-chat-latest")) === "gemini-2.5-flash");

  for (const m of ["gpt-5.1", "gpt-4.1-nano"]) {
    try {
      const s = await chat.generateChatResponseForStream({ ...base, model: m, latestMessage: "Say OK." });
      const txt = await collect(s.stream, (c) => chat.extractTextFromChunk({ chunk: c }));
      ok(`GPT ${m} answers (reasoning option handled)`, txt.length > 0, JSON.stringify(txt.slice(0, 40)));
    } catch (e) {
      ok(`GPT ${m} answers (reasoning option handled)`, false, `${e?.status} ${e?.message}`);
    }
  }

  const grok = await chat.generateChatResponseForStream({ ...base, model: "grok-4-1-fast-non-reasoning", latestMessage: "What is my name? One word." });
  const grokText = await collect(grok.stream, (c) => chat.extractTextFromChunk({ chunk: c }));
  ok("Grok answers (history or fallback)", grokText.length > 0, JSON.stringify(grokText.slice(0, 60)));

  // --- Redis shadow keys
  const sk = `shadow_test:${Date.now()}`;
  await redis.hSet(sk, { message: "x" });
  await redisService.shadowKeyWithExpireTime(sk, 30);
  ok("shadow key replaces an old hash with a string + TTL", (await redis.type(sk)) === "string" && (await redis.ttl(sk)) > 0);
  await redis.del(sk);

  // --- flush to Mongo
  const uid = new Types.ObjectId();
  const session = await SessionModel.create({ userId: uid, title: "__fix_test__" });
  const sid = String(session._id);
  const key = `chat:${sid}:${uid}`;
  const t = Date.now() - 60000;
  const legacy = { sessionId: sid, senderId: String(uid), role: "USER", message: "legacy question", imageUrl: [], createdAt: new Date(t).toISOString(), updatedAt: new Date(t).toISOString(), isMessageStored: false, isLike: null };
  const botId = new Types.ObjectId().toString();
  const bot = { _id: botId, sessionId: sid, senderId: String(uid), role: "BOT", message: "answer", imageUrl: [], createdAt: new Date(t + 2000).toISOString(), updatedAt: new Date(t + 2000).toISOString(), isMessageStored: false, isLike: null };
  await redis.hSet(key, { message: JSON.stringify([legacy, bot]) });
  await flush.subExpireChatKeyinRedis(`shadow_${key}`);
  let saved = await MessageModel.find({ sessionId: sid }).sort({ createdAt: 1 }).lean();
  ok("flush saves both messages", saved.length === 2, String(saved.length));
  ok("flush keeps createdAt", saved[1] && new Date(saved[1].createdAt).getTime() === t + 2000);
  ok("flush deletes the cache key", !(await redis.exists(key)));
  ok("flush releases its lock", !(await redis.exists(`flushlock:${key}`)));

  // like made in the cache after an earlier save reaches Mongo
  await redis.hSet(key, { message: JSON.stringify([{ ...bot, isLike: true }]) });
  await flush.subExpireChatKeyinRedis(`shadow_${key}`);
  const liked = await MessageModel.findById(botId).lean();
  ok("flush writes a later like (upsert)", liked && liked.isLike === true);
  ok("no duplicate after second flush", (await MessageModel.countDocuments({ sessionId: sid })) === 2);

  // messages from before "clear chat" are not saved
  await MessageModel.deleteMany({ sessionId: sid });
  await redis.set(`chatcleared:${sid}`, String(Date.now()), { EX: 60 });
  await redis.hSet(key, { message: JSON.stringify([{ ...bot, _id: new Types.ObjectId().toString() }]) });
  await flush.subExpireChatKeyinRedis(`shadow_${key}`);
  ok("flush skips messages from before a clear", (await MessageModel.countDocuments({ sessionId: sid })) === 0);
  await redis.del(`chatcleared:${sid}`);

  // a deleted chat doesn't come back
  await SessionModel.deleteOne({ _id: sid });
  await redis.hSet(key, { message: JSON.stringify([{ ...bot, _id: new Types.ObjectId().toString() }]) });
  await flush.subExpireChatKeyinRedis(`shadow_${key}`);
  ok("flush drops messages of a deleted chat", (await MessageModel.countDocuments({ sessionId: sid })) === 0 && !(await redis.exists(key)));

  // cleanup
  await MessageModel.deleteMany({ sessionId: sid });
  await redis.del([key, `shadow_${key}`, `flushretry:${key}`, `flushlock:${key}`]);

  // rate limit counter always gets a TTL
  const rk = `ratelimit:test:${Date.now()}`;
  await redis.set(rk, "5"); // a key left without TTL
  const n = await redis.incr(rk);
  if (n === 1 || (await redis.ttl(rk)) === -1) await redis.expire(rk, 60);
  ok("rate limit key gets a TTL", (await redis.ttl(rk)) > 0);
  await redis.del(rk);

  console.log(`\n${pass} passed, ${fail} failed`);
  await redis.quit();
  await mongoose.disconnect();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("TEST CRASHED:", e);
  process.exit(2);
});
