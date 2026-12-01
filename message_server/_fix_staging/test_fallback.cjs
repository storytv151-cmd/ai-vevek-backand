// Tests the credit fallback against the staged dist in _fix_staging (dist/server.js stubbed).
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const E = process.env;
const D = path.join(__dirname, "dist");
const OpenAI = require("openai").default;
const Anthropic = require("@anthropic-ai/sdk").default;
const { GoogleGenAI } = require("@google/genai");
const stub = {
  OPEN_AI_PROVIDER: new OpenAI({ apiKey: E.OPENAI_API_KEY, timeout: 180000, maxRetries: 1 }),
  GROK_AI_PROVIDER: new OpenAI({ apiKey: E.GROK_API_KEY, baseURL: "https://api.x.ai/v1" }),
  KIMI_AI_PROVIDER: new OpenAI({ apiKey: E.KIMI_AI_API_KEY, baseURL: "https://api.moonshot.ai/v1" }),
  DEEPSEEK_AI_PROVIDER: new OpenAI({ apiKey: E.DEEPSEEK_API_KEY, baseURL: "https://api.deepseek.com" }),
  CLAUDE_AI_PROVIDER: new Anthropic({ apiKey: E.CLAUDE_API_KEY }),
  GEMINI_AI_PROVIDER: new GoogleGenAI({ apiKey: E.GEMINI_API_KEY }),
};
const sp = require.resolve(path.join(D, "server.js"));
require.cache[sp] = { id: sp, filename: sp, loaded: true, exports: stub };
const mongoose = require("mongoose");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? "  " + x : ""}`); };

(async () => {
  await mongoose.connect(E.DB_URL);
  const a = require(path.join(D, "utility/modelAvailability.js"));
  const chat = require(path.join(D, "utility/chat.utility.js"));

  ok("402 is a credit error", a.isCreditError({ status: 402 }));
  ok("DeepSeek Insufficient Balance", a.isCreditError({ message: "402 Insufficient Balance (request_id: x)" }));
  ok("Gemini depleted text", a.isCreditError(new Error('{"error":{"code":402,"message":"Your prepayment credits are depleted."}}')));
  ok("OpenAI insufficient_quota", a.isCreditError({ status: 429, code: "insufficient_quota" }));
  ok("plain rate limit is not credit", !a.isCreditError({ status: 429, message: "Rate limit reached" }));

  // Gemini is really out of credit right now
  let gemErr = null;
  try {
    await stub.GEMINI_AI_PROVIDER.models.generateContent({ model: "gemini-2.5-flash", contents: "Say OK" });
  } catch (e) { gemErr = e; }
  ok("Gemini refuses (out of credit)", gemErr && a.isModelUnavailableError(gemErr), String(gemErr?.status));
  if (gemErr) a.markModelUnavailable("gemini-2.5-flash", gemErr);
  ok("Gemini chat with files -> gpt-4.1-mini", (await a.resolveChatModel("gemini-2.5-flash", { needsFiles: true })) === "gpt-4.1-mini");
  ok("Gemini text chat -> gpt-5-nano", (await a.resolveChatModel("gemini-2.5-flash")) === "gpt-5-nano");
  ok("other Gemini models also skipped", (await a.resolveChatModel("gemini-2.5-pro")) === "gpt-5-nano");

  ok("DeepSeek fine while it has balance", (await a.resolveChatModel("deepseek-reasoner")) === "deepseek-reasoner");
  a.markModelUnavailable("deepseek-reasoner", { status: 402, message: "Insufficient Balance" });
  ok("DeepSeek out of balance -> gpt-5-nano", (await a.resolveChatModel("deepseek-reasoner")) === "gpt-5-nano");
  ok("deepseek-chat skipped too", (await a.resolveChatModel("deepseek-chat")) === "gpt-5-nano");

  ok("Claude (bad key) -> gpt-5-nano", (await a.resolveChatModel("claude-3-5-haiku-20241022")) === "gpt-5-nano");
  ok("retired Kimi still -> kimi-k2.6", (await a.resolveChatModel("moonshot-v1-32k")) === "kimi-k2.6");
  ok("GPT untouched", (await a.resolveChatModel("gpt-5-nano")) === "gpt-5-nano");

  // OpenAI out of credit too: text goes to the remaining providers (none here: Gemini and DeepSeek are down)
  a.markModelUnavailable("gpt-5-nano", { status: 429, code: "insufficient_quota" });
  const none = await a.resolveChatModel("gpt-4o");
  ok("nothing left -> requested model is tried", none === "gpt-4o", none);

  // gpt-4.1-mini really reads a user photo (the fallback for chats with files)
  const msg = await mongoose.connection.db.collection("messages").findOne(
    { role: "USER", imageUrl: { $elemMatch: { $regex: "\\.(jpe?g|png|webp)$", $options: "i" } } },
    { sort: { createdAt: -1 }, projection: { imageUrl: 1 } }
  );
  const img = msg && msg.imageUrl.find((u) => /\.(jpe?g|png|webp)$/i.test(u));
  if (img) {
    const s = await chat.generateChatResponseForStream({
      history: [], systemPrompt: "Be brief.", imageUrl: [`${E.BASE_URL}/${img}`], metadata: {}, lastResId: "",
      model: "gpt-4.1-mini", latestMessage: "In five words or fewer, what is in this image?",
    });
    let text = "";
    for await (const c of s.stream) text += chat.extractTextFromChunk({ chunk: c }) || "";
    ok("gpt-4.1-mini reads an attached photo", text.trim().length > 0, JSON.stringify(text.slice(0, 60)));
  } else {
    ok("found a photo to test with", false);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  await mongoose.disconnect();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(2); });
