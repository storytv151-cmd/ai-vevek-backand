// Regenerates session titles that are really whole AI replies (> 80 chars). Runs from _fix_staging.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const E = process.env;
const D = path.join(__dirname, "dist");
const OpenAI = require("openai").default;
const serverPath = require.resolve(path.join(D, "server.js"));
require.cache[serverPath] = { id: serverPath, filename: serverPath, loaded: true, exports: { OPEN_AI_PROVIDER: new OpenAI({ apiKey: E.OPENAI_API_KEY, timeout: 60000, maxRetries: 1 }) } };
const mongoose = require("mongoose");
const { createClient } = require("redis");
(async () => {
  await mongoose.connect(E.DB_URL);
  const redis = createClient({ url: E.REDIS_URL }); await redis.connect();
  const chat = require(path.join(D, "utility/chat.utility.js"));
  const db = mongoose.connection.db;
  const sessions = await db.collection("sessions").find({ $expr: { $gt: [{ $strLenCP: { $ifNull: ["$title", ""] } }, 80] } }, { projection: { title: 1, userId: 1 } }).toArray();
  console.log("long titles:", sessions.length);
  const backup = [];
  for (const s of sessions) {
    let msgs = await db.collection("messages").find({ sessionId: s._id }).sort({ createdAt: 1 }).limit(4).toArray();
    if (msgs.length === 0) {
      const raw = await redis.hGet(`chat:${s._id}:${s.userId}`, "message");
      msgs = raw ? JSON.parse(raw).slice(0, 4) : [];
    }
    const user = msgs.find((m) => m.role === "USER");
    const bot = msgs.find((m) => m.role === "BOT");
    let title = await chat.generatingTitle({ message: user?.message || "", reply: bot?.message || s.title });
    if (title === "New Chat") title = chat.cleanTitle(user?.message || s.title) || "New Chat";
    backup.push({ _id: String(s._id), old: s.title, new: title });
    await db.collection("sessions").updateOne({ _id: s._id }, { $set: { title } });
    console.log(String(s._id), `${String(s.title).length} chars ->`, JSON.stringify(title));
  }
  require("fs").writeFileSync("/root/ai_message_cleanup/title_backup_20261012.json", JSON.stringify(backup));
  await redis.quit(); await mongoose.disconnect();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
