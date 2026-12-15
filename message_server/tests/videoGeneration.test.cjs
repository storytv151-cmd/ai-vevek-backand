// Video generation: credits, idempotency, worker resume, provider failure/timeout, and no prompt leaks.
// Run with: npm test   (needs mongod on the PATH, or MONGO_TEST_URL)
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

process.env.JWT_SECRET = "test-secret";
process.env.NODE_ENV = "test";
process.env.CREDITS_PER_VIDEO_GENERATION = "2";
process.env.VIDEO_POLL_INTERVAL_MS = "1";
process.env.GEMINI_VIDEO_API_KEY = "test-gemini-key";
delete process.env.VIDEO_GENERATION_ENABLED;
process.env.VIDEO_STARTER_CREDITS = "0"; // most tests set balances themselves

require("express-async-errors"); // as server.ts does: async route errors reach the error handler
const { load, startMongo, freePort, PNG, fakeProvider, installFakes } = require("./helpers.cjs");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const express = require("express");

const { GenerationModel } = load("models/generation.model.js");
const { Template } = load("models/template.model.js");
const { videoDeps } = load("services/videoGeneration/deps.js");
const service = load("services/videoGeneration/generation.service.js");
const credits = load("services/videoGeneration/credits.js");
const worker = load("services/videoGeneration/worker.js");
const queue = load("services/videoGeneration/queue.js");
const { createGeminiVideoProvider } = load("services/videoGeneration/providers/gemini.js");
const { createGenerationRouter } = load("routes/generation.route.js");
const { APIError } = load("errors/apiError.js");

const COST = 2;
const TEMPLATE_PROMPT = "SECRET_TEMPLATE_PROMPT_do_not_leak";
const USER_PROMPT = "SECRET_USER_PROMPT_do_not_leak";

let mongo, provider, fakes, templateId;
const users = () => mongoose.connection.collection("users");
const newUser = async (videoCredits) => {
  const _id = new mongoose.Types.ObjectId();
  await users().insertOne({ _id, firstName: "Test", ...(videoCredits === undefined ? {} : { videoCredits }) });
  return _id;
};
const balance = async (id) => (await users().findOne({ _id: id })).videoCredits;
const submit = (userId, body = { prompt: USER_PROMPT }, file = null) => service.submitVideoGeneration({ userId, body, file });
const runJobOnce = async () => {
  const job = await queue.claimVideoJob("test-worker");
  assert.ok(job, "a job should be waiting");
  await worker.runVideoJob(job, "test-worker");
  return job;
};
const makeDue = (id) => mongoose.connection.collection("video-generations").updateOne({ _id: id }, { $set: { runAt: new Date(0) } });

test.before(async () => {
  mongo = await startMongo();
  await mongoose.connect(mongo.url);
  await GenerationModel.init();
  templateId = (await Template.create({ title: "Dance", prompt: TEMPLATE_PROMPT, url: "t.jpg", type: "video" }))._id;
});
test.after(async () => {
  await mongoose.connection.dropDatabase().catch(() => {});
  await mongoose.disconnect();
  await mongo.stop();
});
test.beforeEach(async () => {
  provider = fakeProvider();
  fakes = installFakes(videoDeps, provider);
  await mongoose.connection.collection("video-generations").deleteMany({});
});

// ---------------------------------------------------------------- credits

test("submit deducts the credit cost and records cost, provider and tier", async () => {
  const user = await newUser(5);
  const { generation, replayed } = await submit(user);
  assert.equal(replayed, false);
  assert.equal(await balance(user), 5 - COST);
  assert.equal(generation.status, "queued");
  assert.equal(generation.creditCost, COST);
  assert.equal(generation.costUsd, 0.35);
  assert.equal(generation.provider, "gemini");
  assert.equal(generation.providerModel, "gemini-omni-1.2-flash");
  assert.equal(generation.tier, "standard");
  assert.equal(generation.durationSec, 5);
  assert.ok(await queue.hasVideoJob(generation._id), "the job id is the generation id");
});

test("not enough credits: 402, nothing charged, no generation, no job", async () => {
  const user = await newUser(COST - 1);
  await assert.rejects(submit(user), (e) => e.code === "INSUFFICIENT_CREDITS" && e.statusCode === 402);
  assert.equal(await balance(user), COST - 1);
  assert.equal(await GenerationModel.countDocuments({ userId: user }), 0);
  const noBalanceField = await newUser(undefined);
  await assert.rejects(submit(noBalanceField), (e) => e.code === "INSUFFICIENT_CREDITS");
});

test("starter credits: granted once on first use, never again, and not to guests by default", async () => {
  process.env.VIDEO_STARTER_CREDITS = "5";
  try {
    const fresh = await newUser(undefined);
    // Simultaneous first requests: the grant happens once, so 5 credits buy two videos (2 each), not more.
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => submit(fresh)));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 2);
    assert.equal(await balance(fresh), 1);
    await users().updateOne({ _id: fresh }, { $set: { videoCredits: 0 } });
    await assert.rejects(submit(fresh), (e) => e.code === "INSUFFICIENT_CREDITS");
    assert.equal(await balance(fresh), 0, "a user who spent everything is not topped up again");

    const existing = await newUser(1);
    await assert.rejects(submit(existing), (e) => e.code === "INSUFFICIENT_CREDITS");
    assert.equal(await balance(existing), 1, "an existing balance is left alone");

    const guest = await newUser(undefined);
    await users().updateOne({ _id: guest }, { $set: { isGuestLogin: true } });
    await assert.rejects(submit(guest), (e) => e.code === "INSUFFICIENT_CREDITS");
    process.env.VIDEO_STARTER_CREDITS_FOR_GUESTS = "true";
    assert.equal((await submit(guest)).replayed, false);
    assert.equal(await balance(guest), 5 - COST);
  } finally {
    process.env.VIDEO_STARTER_CREDITS = "0";
    delete process.env.VIDEO_STARTER_CREDITS_FOR_GUESTS;
  }
});

test("concurrent submits can never spend more credits than the balance", async () => {
  const user = await newUser(COST * 3);
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => submit(user)));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 3);
  assert.ok(results.filter((r) => r.status === "rejected").every((r) => r.reason.code === "INSUFFICIENT_CREDITS"));
  assert.equal(await balance(user), 0);
});

test("a failed generation is refunded exactly once, however often failure is reported", async () => {
  const user = await newUser(10);
  const { generation } = await submit(user);
  assert.equal(await balance(user), 10 - COST);
  await Promise.all(Array.from({ length: 8 }, () => service.markGenerationFailed(generation._id, "failed", "detail")));
  await credits.refundGenerationOnce(generation._id);
  await service.markGenerationFailed(generation._id, "failed again");
  assert.equal(await balance(user), 10);
  const g = await GenerationModel.findById(generation._id).lean();
  assert.equal(g.status, "failed");
  assert.equal(g.creditsRefunded, true);
});

test("a successful generation is never refunded", async () => {
  const user = await newUser(10);
  const { generation } = await submit(user);
  await runJobOnce();
  assert.equal((await GenerationModel.findById(generation._id).lean()).status, "succeeded");
  await service.markGenerationFailed(generation._id, "late failure report");
  assert.equal((await GenerationModel.findById(generation._id).lean()).status, "succeeded");
  assert.equal(await credits.refundGenerationOnce(generation._id), false);
  assert.equal(await balance(user), 10 - COST);
});

test("if the job cannot be queued the generation fails and the credits come back", async () => {
  const user = await newUser(10);
  videoDeps.enqueue = async () => { throw new Error("queue down"); };
  await assert.rejects(submit(user), (e) => e.code === "QUEUE_UNAVAILABLE" && e.statusCode === 503);
  assert.equal(await balance(user), 10);
  const g = await GenerationModel.findOne({ userId: user }).lean();
  assert.equal(g.status, "failed");
  assert.equal(g.creditsRefunded, true);
});

// ---------------------------------------------------------------- idempotency

test("the same idempotencyKey returns the same generation and charges once", async () => {
  const user = await newUser(10);
  const body = { prompt: USER_PROMPT, idempotencyKey: "key-12345678" };
  const first = await submit(user, body);
  const second = await submit(user, body);
  assert.equal(first.replayed, false);
  assert.equal(second.replayed, true);
  assert.equal(String(second.generation._id), String(first.generation._id));
  assert.equal(await balance(user), 10 - COST);
  assert.equal(await GenerationModel.countDocuments({ userId: user }), 1);
});

test("the same idempotencyKey sent at the same moment still makes one generation and one charge", async () => {
  const user = await newUser(20);
  const body = { prompt: USER_PROMPT, idempotencyKey: "race-key-0001" };
  const results = await Promise.all(Array.from({ length: 6 }, () => submit(user, body)));
  assert.equal(new Set(results.map((r) => String(r.generation._id))).size, 1);
  assert.equal(results.filter((r) => !r.replayed).length, 1);
  assert.equal(await GenerationModel.countDocuments({ userId: user }), 1);
  assert.equal(await balance(user), 20 - COST);
});

test("the same idempotencyKey from another user is a different generation", async () => {
  const a = await newUser(10);
  const b = await newUser(10);
  const body = { prompt: USER_PROMPT, idempotencyKey: "shared-key-01" };
  const ga = await submit(a, body);
  const gb = await submit(b, body);
  assert.notEqual(String(ga.generation._id), String(gb.generation._id));
  assert.equal(gb.replayed, false);
});

// ---------------------------------------------------------------- worker

test("worker: submit, save the prediction before polling, succeed, store our own copy, push", async () => {
  const user = await newUser(10);
  await mongoose.connection.collection("fcmtokens").insertOne({ userId: user, fcmToken: "fcm-token-1" });
  let savedBeforePoll = null;
  provider = fakeProvider({
    poll: async (n) => {
      if (n === 1) savedBeforePoll = await GenerationModel.findOne({ userId: user }).lean();
      return n < 3 ? { status: "processing" } : { status: "succeeded", outputUrl: ["https://provider.test/out.mp4"][0] };
    },
  });
  fakes = installFakes(videoDeps, provider);
  const { generation } = await submit(user, {}, { buffer: PNG });
  await runJobOnce();

  assert.equal(savedBeforePoll.providerPredictionId, "pred_1");
  assert.equal(savedBeforePoll.status, "processing");
  const g = await GenerationModel.findById(generation._id).lean();
  assert.equal(g.status, "succeeded");
  assert.ok(fakes.stored.has(g.outputKey), "the mp4 is in our storage");
  assert.equal(provider.calls.submit, 1);
  assert.equal(provider.submitInputs[0].image, `https://cdn.test/${g.sourceImageKey}`);
  assert.match(provider.submitInputs[0].prompt, /, family friendly, fully clothed, non-explicit$/);
  assert.equal(fakes.published.length, 1);
  assert.equal(fakes.published[0].channel, "notification-sender-server");
  assert.equal(fakes.published[0].payload.fcmToken, "fcm-token-1");
  assert.equal(await queue.hasVideoJob(generation._id), false);
  assert.equal(await balance(user), 10 - COST);
});

test("worker retry resumes the saved prediction and never submits a second time", async () => {
  const user = await newUser(10);
  provider = fakeProvider({
    poll: async (n) => {
      if (n === 1) throw new Error("network blip while polling");
      return { status: "succeeded", outputUrl: "https://provider.test/out.mp4" };
    },
  });
  fakes = installFakes(videoDeps, provider);
  const { generation } = await submit(user);

  await runJobOnce(); // attempt 1: submitted, poll fails -> retry scheduled
  let g = await GenerationModel.findById(generation._id).lean();
  assert.equal(g.status, "processing");
  assert.equal(g.providerPredictionId, "pred_1");
  assert.ok(await queue.hasVideoJob(generation._id));

  await makeDue(generation._id);
  const second = await runJobOnce(); // attempt 2: resumes
  assert.equal(second.attempts, 2);
  g = await GenerationModel.findById(generation._id).lean();
  assert.equal(g.status, "succeeded");
  assert.equal(g.providerPredictionId, "pred_1");
  assert.equal(provider.calls.submit, 1, "exactly one provider submit for the generation");
  assert.equal(await balance(user), 10 - COST);
});

test("a retry after an interrupted submit fails the generation instead of submitting twice", async () => {
  const user = await newUser(10);
  const { generation } = await submit(user);
  // An earlier attempt died between calling the provider and saving the prediction id.
  await GenerationModel.updateOne({ _id: generation._id }, { $set: { submitStartedAt: new Date() } });
  await runJobOnce();
  assert.equal(provider.calls.submit, 0);
  const g = await GenerationModel.findById(generation._id).lean();
  assert.equal(g.status, "failed");
  assert.equal(await balance(user), 10);
});

test("a generation already in a final state is skipped", async () => {
  const user = await newUser(10);
  const { generation } = await submit(user);
  for (const status of ["succeeded", "failed", "canceled"]) {
    await GenerationModel.updateOne({ _id: generation._id }, { $set: { status } });
    await worker.processGeneration(generation._id);
  }
  assert.deepEqual(provider.calls, { submit: 0, poll: 0, cancel: 0 });
  assert.equal(fakes.downloads, 0);
});

test("a submit refused with 429/5xx is retried later (it was not accepted), still one accepted submit", async () => {
  const { ProviderError } = load("services/videoGeneration/providers/types.js");
  const user = await newUser(10);
  provider = fakeProvider({
    submit: async (n) => {
      if (n === 1) throw new ProviderError("Gemini submit failed: 503", { status: 503, retryable: true });
      return { id: "pred_ok" };
    },
  });
  fakes = installFakes(videoDeps, provider);
  const { generation } = await submit(user);
  await runJobOnce();
  assert.equal((await GenerationModel.findById(generation._id).lean()).status, "queued");
  await makeDue(generation._id);
  await runJobOnce();
  const g = await GenerationModel.findById(generation._id).lean();
  assert.equal(g.status, "succeeded");
  assert.equal(g.providerPredictionId, "pred_ok");
});

test("a submit that got no answer is not retried (it may have been accepted): failed and refunded", async () => {
  const { ProviderError } = load("services/videoGeneration/providers/types.js");
  const user = await newUser(10);
  provider = fakeProvider({ submit: async () => { throw new ProviderError("timeout", { retryable: true, ambiguous: true }); } });
  fakes = installFakes(videoDeps, provider);
  const { generation } = await submit(user);
  await runJobOnce();
  assert.equal(provider.calls.submit, 1);
  assert.equal((await GenerationModel.findById(generation._id).lean()).status, "failed");
  assert.equal(await balance(user), 10);
});

// ---------------------------------------------------------------- provider failure and timeout

test("provider failure: failed with a user-safe message, refunded once, no push", async () => {
  const user = await newUser(10);
  provider = fakeProvider({ poll: async () => ({ status: "failed", error: "Traceback: CUDA out of memory at node gpu-17" }) });
  fakes = installFakes(videoDeps, provider);
  const { generation } = await submit(user);
  await runJobOnce();
  const g = await GenerationModel.findById(generation._id).lean();
  assert.equal(g.status, "failed");
  assert.doesNotMatch(g.errorMessage, /CUDA|Traceback|gpu/);
  assert.match(g.errorDetail, /CUDA out of memory/);
  assert.equal(await balance(user), 10);
  assert.equal(fakes.published.length, 0);
  assert.equal(await queue.hasVideoJob(generation._id), false);
  assert.equal(service.serializeGeneration(g).outputUrl, null);
});

test("provider safety block gets its own user message", async () => {
  const user = await newUser(10);
  provider = fakeProvider({ poll: async () => ({ status: "failed", error: "Output flagged as sensitive (E005)" }) });
  fakes = installFakes(videoDeps, provider);
  const { generation } = await submit(user);
  await runJobOnce();
  assert.match((await GenerationModel.findById(generation._id).lean()).errorMessage, /safety filter/);
});

test("timeout: the prediction is cancelled, the generation fails and is refunded", async () => {
  const user = await newUser(10);
  provider = fakeProvider({ poll: async () => ({ status: "processing" }) });
  fakes = installFakes(videoDeps, provider);
  const { generation } = await submit(user);
  process.env.VIDEO_TIMEOUT_MS = "30";
  videoDeps.sleep = (ms) => new Promise((r) => setTimeout(r, 10));
  try {
    await runJobOnce();
  } finally {
    delete process.env.VIDEO_TIMEOUT_MS;
  }
  const g = await GenerationModel.findById(generation._id).lean();
  assert.equal(g.status, "failed");
  assert.match(g.errorMessage, /too long/);
  assert.equal(provider.calls.cancel, 1);
  assert.equal(provider.calls.submit, 1);
  assert.equal(await balance(user), 10);
});

test("an error that keeps coming back fails the generation after the last attempt and refunds once", async () => {
  const user = await newUser(10);
  provider = fakeProvider({ poll: async () => { throw new Error("poll keeps failing"); } });
  fakes = installFakes(videoDeps, provider);
  const { generation } = await submit(user);
  const max = (await mongoose.connection.collection("video-generations").findOne({ _id: generation._id })).maxAttempts;
  for (let i = 1; i <= max; i++) {
    await makeDue(generation._id);
    await runJobOnce();
    const g = await GenerationModel.findById(generation._id).lean();
    assert.equal(g.status, i < max ? "processing" : "failed", `after attempt ${i}`);
  }
  assert.equal(provider.calls.submit, 1);
  assert.equal(await balance(user), 10);
  assert.equal(await queue.hasVideoJob(generation._id), false);
});

test("a job whose worker died is claimed again once its lock runs out", async () => {
  const user = await newUser(10);
  const { generation } = await submit(user);
  const first = await queue.claimVideoJob("dead-worker", 1); // 1 ms lock, never renewed
  assert.equal(String(first._id), String(generation._id));
  await new Promise((r) => setTimeout(r, 20));
  const again = await queue.claimVideoJob("live-worker");
  assert.equal(String(again._id), String(generation._id));
  assert.equal(again.attempts, 2);
  assert.equal(await queue.claimVideoJob("third-worker"), null, "a held lock is respected");
});

// ---------------------------------------------------------------- Gemini HTTP client

test("Gemini client: background submit, photo inline, poll states, cancel, keyed download", async () => {
  const seen = [];
  let pollReply = { status: "in_progress" };
  let submitReply = { status: 200, body: { id: "int_1", status: "in_progress" } };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString();
      seen.push({ method: req.method, url: req.url, key: req.headers["x-goog-api-key"], body: raw ? JSON.parse(raw) : null });
      if (req.method === "POST" && req.url === "/v1beta/interactions") {
        res.statusCode = submitReply.status;
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(submitReply.body));
      }
      if (req.method === "GET" && req.url === "/v1beta/interactions/int_1") {
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(pollReply));
      }
      if (req.method === "POST" && req.url === "/v1beta/interactions/int_1/cancel") return res.end("{}");
      if (req.method === "GET" && req.url.startsWith("/v1beta/files/f1:download")) {
        if (req.headers["x-goog-api-key"] !== "g_secret") { res.statusCode = 403; return res.end(); }
        return res.end(Buffer.from("MP4DATA"));
      }
      res.statusCode = 404; res.end("{}");
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/v1beta`;
  const client = createGeminiVideoProvider("g_secret", {
    baseUrl: base,
    retryDelayMs: 1,
    fetchImage: async (url) => { assert.equal(url, "https://cdn.test/a.jpg"); return { data: Buffer.from("JPEGBYTES"), mimeType: "image/jpeg" }; },
  });
  try {
    // Photo to video: background mode, photo inline as base64, then the prompt.
    const prediction = await client.submit({ model: "gemini-omni-1.2-flash", prompt: "p, family friendly", image: "https://cdn.test/a.jpg", durationSec: 5, aspectRatio: "9:16", resolution: "720p" });
    assert.deepEqual(prediction, { id: "int_1" });
    const sent = seen[seen.length - 1];
    assert.equal(sent.key, "g_secret");
    assert.equal(sent.body.model, "gemini-omni-1.2-flash");
    assert.equal(sent.body.background, true);
    assert.deepEqual(sent.body.input, [
      { type: "image", data: Buffer.from("JPEGBYTES").toString("base64"), mime_type: "image/jpeg" },
      { type: "text", text: "p, family friendly" },
    ]);
    assert.deepEqual(sent.body.response_format, { type: "video", aspect_ratio: "9:16", resolution: "720p", duration: "5s", delivery: "uri" });

    // Text to video: no image part. A data URI photo is passed through without a download.
    await client.submit({ model: "m", prompt: "only text", durationSec: 5, aspectRatio: "16:9", resolution: "720p" });
    assert.deepEqual(seen[seen.length - 1].body.input, [{ type: "text", text: "only text" }]);
    await client.submit({ model: "m", prompt: "x", image: "data:image/png;base64,QUJD", durationSec: 5, aspectRatio: "16:9", resolution: "720p" });
    assert.deepEqual(seen[seen.length - 1].body.input[0], { type: "image", data: "QUJD", mime_type: "image/png" });

    // A refused submit is not retried automatically (a retried POST could start a second paid video).
    const before = seen.length;
    submitReply = { status: 503, body: { error: { message: "overloaded" } } };
    await assert.rejects(client.submit({ model: "m", prompt: "x", durationSec: 5, aspectRatio: "16:9", resolution: "720p" }), (e) => e.status === 503 && e.retryable && !e.ambiguous);
    assert.equal(seen.length, before + 1);
    submitReply = { status: 400, body: { error: { message: "bad aspect" } } };
    await assert.rejects(client.submit({ model: "m", prompt: "x", durationSec: 5, aspectRatio: "16:9", resolution: "720p" }), (e) => e.status === 400 && !e.retryable);

    // Poll states.
    assert.deepEqual(await client.poll(prediction), { status: "processing" });
    pollReply = { status: "completed", steps: [{ type: "user_input", content: [{ type: "image", data: "huge" }] }, { type: "thought" }, { type: "model_output", content: [{ type: "video", mime_type: "video/mp4", uri: `${base}/files/f1:download?alt=media` }] }] };
    assert.deepEqual(await client.poll(prediction), { status: "succeeded", outputUrl: `${base}/files/f1:download?alt=media` });
    pollReply = { status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: "I can't make that." }] }] };
    const blocked = await client.poll(prediction);
    assert.equal(blocked.status, "failed");
    assert.match(blocked.error, /safety filter/);
    pollReply = { status: "failed", errors: [{ code: "RESOURCE_EXHAUSTED", message: "quota" }] };
    assert.deepEqual(await client.poll(prediction), { status: "failed", error: "failed: RESOURCE_EXHAUSTED: quota" });
    pollReply = { status: "cancelled" };
    assert.equal((await client.poll(prediction)).status, "canceled");
    pollReply = { status: "incomplete" };
    assert.equal((await client.poll(prediction)).status, "failed");

    await client.cancel(prediction);
    assert.equal(seen[seen.length - 1].url, "/v1beta/interactions/int_1/cancel");

    // Download sends the key, and only to the API host.
    assert.equal((await client.download(`${base}/files/f1:download?alt=media`)).toString(), "MP4DATA");
    await assert.rejects(client.download("https://evil.test/files/f1:download?alt=media"), /refusing to send the API key/);
  } finally {
    server.close();
  }
});

test("worker downloads through the provider when it has its own download", async () => {
  const user = await newUser(10);
  provider = fakeProvider();
  provider.downloaded = [];
  provider.download = async (url) => { provider.downloaded.push(url); return Buffer.from("keyed-mp4"); };
  fakes = installFakes(videoDeps, provider);
  const { generation } = await submit(user);
  await runJobOnce();
  const g = await GenerationModel.findById(generation._id).lean();
  assert.equal(g.status, "succeeded");
  assert.deepEqual(provider.downloaded, ["https://provider.test/out.mp4"]);
  assert.equal(fakes.downloads, 0, "the plain download was not used");
  assert.equal(fakes.stored.get(g.outputKey).toString(), "keyed-mp4");
});

// ---------------------------------------------------------------- HTTP API

test("HTTP API: rules, envelope, owner-only access, limits, and prompts never in any response", async (t) => {
  // Stand-in for the app's validateJWT (which needs Redis and the user service): same contract, a JWT in
  // the Authorization header, req.authUser on success, an APIError 401 otherwise.
  const owner = await newUser(40);
  const other = await newUser(40);
  const tokenOf = (id) => jwt.sign({ id: String(id) }, process.env.JWT_SECRET);
  const auth = (req, _res, next) => {
    try {
      req.authUser = { _id: jwt.verify(req.header("Authorization") || "", process.env.JWT_SECRET).id, userRole: "USER" };
      next();
    } catch {
      next(new APIError(401, "Token is Expired or Invalid. Login Again"));
    }
  };

  const app = express();
  app.use(express.json());
  app.use("/v1/generations", createGenerationRouter(auth));
  const port = await freePort();
  const server = await new Promise((r) => { const s = app.listen(port, "127.0.0.1", () => r(s)); });
  t.after(() => server.close());
  const base = `http://127.0.0.1:${port}/v1/generations`;

  const bodies = [];
  const call = async (method, path, { token, form, json } = {}) => {
    const headers = token ? { Authorization: token } : {};
    let body;
    if (form) {
      body = new FormData();
      for (const [k, v] of Object.entries(form)) {
        if (v instanceof Buffer) body.append(k, new Blob([v], { type: "image/png" }), "photo.png");
        else body.append(k, v);
      }
    } else if (json) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(json);
    }
    const res = await fetch(base + path, { method, headers, body });
    const text = await res.text();
    bodies.push(text);
    return { status: res.status, headers: res.headers, json: JSON.parse(text) };
  };
  const tok = tokenOf(owner);

  // auth
  assert.equal((await call("POST", "/video", { form: { prompt: USER_PROMPT } })).status, 401);
  assert.equal((await call("GET", "/")).json.status, "error");

  // validation rules
  let r = await call("POST", "/video", { token: tok, form: {} });
  assert.equal(r.status, 400); assert.equal(r.json.error.code, "VALIDATION_ERROR");
  r = await call("POST", "/video", { token: tok, form: { templateId: String(templateId) } });
  assert.equal(r.status, 400); assert.equal(r.json.error.code, "PHOTO_REQUIRED");
  r = await call("POST", "/video", { token: tok, form: { templateId: String(new mongoose.Types.ObjectId()), image: PNG } });
  assert.equal(r.status, 404); assert.equal(r.json.error.code, "TEMPLATE_NOT_FOUND");
  for (const forbidden of [{ model: "x/expensive" }, { tier: "pro" }, { creditCost: "0" }, { cost: "0" }, { provider: "mock" }, { somethingElse: "1" }]) {
    r = await call("POST", "/video", { token: tok, form: { prompt: USER_PROMPT, ...forbidden } });
    assert.equal(r.status, 400, `unknown field ${Object.keys(forbidden)[0]} is rejected`);
    assert.equal(r.json.error.code, "VALIDATION_ERROR");
  }
  r = await call("POST", "/video", { token: tok, form: { prompt: "x".repeat(2001) } });
  assert.equal(r.status, 400);
  for (const aspectRatio of ["4:3", "1:1"]) {
    r = await call("POST", "/video", { token: tok, form: { prompt: USER_PROMPT, aspectRatio } });
    assert.equal(r.status, 400, `aspectRatio ${aspectRatio} is rejected`);
  }
  r = await call("POST", "/video", { token: tok, form: { prompt: USER_PROMPT, idempotencyKey: "short" } });
  assert.equal(r.status, 400);
  r = await call("POST", "/video", { token: tok, form: { prompt: USER_PROMPT, durationSec: "10" } });
  assert.equal(r.status, 400);
  r = await call("POST", "/video", { token: tok, form: { image: Buffer.from("this is not an image at all") } });
  assert.equal(r.status, 400);
  assert.equal(await balance(owner), 40, "nothing was charged for rejected requests");

  // the three ways to ask for a video
  const template = await call("POST", "/video", { token: tok, form: { templateId: String(templateId), image: PNG, aspectRatio: "9:16", idempotencyKey: "http-key-0001" } });
  assert.equal(template.status, 202);
  assert.equal(template.json.status, "success");
  assert.deepEqual(Object.keys(template.json.data).sort(), ["aspectRatio", "createdAt", "creditCost", "durationSec", "errorMessage", "estimatedSeconds", "id", "kind", "outputUrl", "pollAfterMs", "status", "templateId", "thumbnailUrl"].sort());
  assert.equal(template.json.data.kind, "video");
  assert.equal(template.json.data.status, "queued");
  assert.equal(template.json.data.templateId, String(templateId));
  assert.equal(template.json.data.pollAfterMs, 4000);
  assert.equal(template.json.data.estimatedSeconds, 120);
  assert.equal(template.json.data.aspectRatio, "9:16");
  assert.ok(template.json.data.thumbnailUrl);

  const replay = await call("POST", "/video", { token: tok, form: { templateId: String(templateId), image: PNG, idempotencyKey: "http-key-0001" } });
  assert.equal(replay.status, 200);
  assert.equal(replay.json.data.id, template.json.data.id);

  const text = await call("POST", "/video", { token: tok, json: { prompt: USER_PROMPT } });
  assert.equal(text.status, 202);
  const photo = await call("POST", "/video", { token: tok, form: { image: PNG } });
  assert.equal(photo.status, 202);
  assert.equal(await balance(owner), 40 - 3 * COST);

  // server-side prompts went to the provider, with the safety suffix
  await runJobOnce(); await runJobOnce(); await runJobOnce();
  const prompts = provider.submitInputs.map((i) => i.prompt);
  assert.ok(prompts.includes(`${TEMPLATE_PROMPT}, family friendly, fully clothed, non-explicit`));
  assert.ok(prompts.includes(`${USER_PROMPT}, family friendly, fully clothed, non-explicit`));
  assert.ok(prompts.some((p) => p.startsWith("Bring this photo to life")));

  // read: owner only
  const got = await call("GET", `/${template.json.data.id}`, { token: tok });
  assert.equal(got.status, 200);
  assert.equal(got.json.data.status, "succeeded");
  assert.match(got.json.data.outputUrl, /^https:\/\/cdn\.test\/generations\/.+\/output\.mp4$/);
  assert.deepEqual(Object.keys(got.json.data).sort(), ["aspectRatio", "createdAt", "creditCost", "durationSec", "errorMessage", "id", "kind", "outputUrl", "status", "templateId", "thumbnailUrl"].sort());
  const stranger = await call("GET", `/${template.json.data.id}`, { token: tokenOf(other) });
  assert.equal(stranger.status, 404);
  assert.equal(stranger.json.error.code, "GENERATION_NOT_FOUND");
  assert.equal((await call("GET", "/not-an-id", { token: tok })).status, 404);

  // a failed one, to see its response too
  provider.poll = async () => ({ status: "failed", error: `model error echoing ${USER_PROMPT}` });
  const failing = await call("POST", "/video", { token: tok, json: { prompt: USER_PROMPT } });
  await runJobOnce();
  const failed = await call("GET", `/${failing.json.data.id}`, { token: tok });
  assert.equal(failed.json.data.status, "failed");
  assert.ok(failed.json.data.errorMessage);

  // history: newest first, cursor pagination, only the caller's
  const page1 = await call("GET", "/?kind=video&limit=2", { token: tok });
  assert.equal(page1.json.data.items.length, 2);
  assert.equal(page1.json.data.items[0].id, failing.json.data.id);
  assert.ok(page1.json.data.nextCursor);
  const page2 = await call("GET", `/?kind=video&limit=2&cursor=${page1.json.data.nextCursor}`, { token: tok });
  assert.equal(page2.json.data.items.length, 2);
  assert.equal(page2.json.data.nextCursor, null);
  const ids = [...page1.json.data.items, ...page2.json.data.items].map((i) => i.id);
  assert.equal(new Set(ids).size, 4);
  assert.deepEqual([...ids].sort().reverse(), ids, "newest first");
  assert.equal((await call("GET", "/", { token: tokenOf(other) })).json.data.items.length, 0);
  assert.equal((await call("GET", "/?kind=image", { token: tok })).status, 400);
  assert.equal((await call("GET", "/?limit=500", { token: tok })).status, 400);

  // limits
  fakes.submitCount = 6;
  const limited = await call("POST", "/video", { token: tok, json: { prompt: USER_PROMPT } });
  assert.equal(limited.status, 429);
  assert.equal(limited.json.error.code, "RATE_LIMITED");
  assert.equal(limited.headers.get("retry-after"), "42");
  fakes.submitCount = 1;
  const filler = Array.from({ length: 20 }, () => ({ userId: other, kind: "video", status: "succeeded", mode: "text", prompt: "p", durationSec: 5, aspectRatio: "16:9", provider: "mock", providerModel: "m", tier: "standard" }));
  await GenerationModel.insertMany(filler);
  const daily = await call("POST", "/video", { token: tokenOf(other), json: { prompt: USER_PROMPT } });
  assert.equal(daily.status, 429);
  assert.equal(daily.json.error.code, "DAILY_LIMIT_REACHED");
  assert.ok(Number(daily.headers.get("retry-after")) > 0);
  assert.equal(await balance(other), 40);

  // kill switch
  process.env.VIDEO_GENERATION_ENABLED = "false";
  const off = await call("POST", "/video", { token: tok, json: { prompt: USER_PROMPT } });
  delete process.env.VIDEO_GENERATION_ENABLED;
  assert.equal(off.status, 503);
  assert.equal(off.json.error.code, "VIDEO_GENERATION_DISABLED");

  // no response, of any kind, ever carried a prompt
  // (A 400 for an unknown field names that field back to the client; the list above avoids internal names.)
  assert.ok(bodies.length > 30);
  for (const body of bodies) {
    assert.ok(!body.includes(TEMPLATE_PROMPT), "template prompt leaked");
    assert.ok(!body.includes(USER_PROMPT), "user prompt leaked");
    assert.ok(!body.includes("Bring this photo to life"), "default prompt leaked");
    assert.ok(!/"prompt"/i.test(body), "a prompt field leaked");
    assert.ok(!/providerModel|omni|costUsd|errorDetail|providerPredictionId/.test(body), "an internal field leaked");
  }
});

// ---------------------------------------------------------------- /v1 login check

test("/v1 auth: Bearer and bare tokens both work; each 401 cause has its own reason", async (t) => {
  const { validateV1Auth, v1AuthDeps, tokenFromHeader } = load("middlewares/validateV1Auth.js");
  const user = await newUser(4);
  const gone = new mongoose.Types.ObjectId();
  let lookupFails = false;
  v1AuthDeps.findUser = async (id) => {
    if (lookupFails) throw new Error("redis down");
    return id === String(user) ? { _id: id, userRole: "USER" } : null;
  };

  const app = express();
  app.use(express.json());
  app.use("/v1/generations", createGenerationRouter(validateV1Auth)); // the real middleware, as in production
  const port = await freePort();
  const server = await new Promise((r) => { const s = app.listen(port, "127.0.0.1", () => r(s)); });
  t.after(() => server.close());
  const get = async (path, authorization) => {
    const res = await fetch(`http://127.0.0.1:${port}/v1/generations${path}`, { headers: authorization === undefined ? {} : { Authorization: authorization } });
    return { status: res.status, json: await res.json() };
  };

  // The login endpoints sign { id } with JWT_SECRET and no expiry.
  const token = jwt.sign({ id: String(user) }, process.env.JWT_SECRET);
  for (const header of [token, `Bearer ${token}`, `bearer ${token}`, `Bearer   ${token}  `]) {
    const r = await get("/?kind=video&limit=1", header);
    assert.equal(r.status, 200, `accepted: ${header.slice(0, 9)}...`);
    assert.deepEqual(r.json, { status: "success", data: { items: [], nextCursor: null } });
  }

  const cases = [
    [undefined, "TOKEN_MISSING", "Token Not Found. Unauthorized Request. Login Again"],
    ["", "TOKEN_MISSING", "Token Not Found. Unauthorized Request. Login Again"],
    [jwt.sign({ id: String(user) }, process.env.JWT_SECRET, { expiresIn: -10 }), "TOKEN_EXPIRED", "Token is Expired. Login Again"],
    [`Bearer ${jwt.sign({ id: String(user) }, process.env.JWT_SECRET, { expiresIn: -10 })}`, "TOKEN_EXPIRED", "Token is Expired. Login Again"],
    [jwt.sign({ id: String(user) }, "another-secret"), "TOKEN_INVALID", "Token is Invalid. Login Again"],
    ["Bearer not.a.jwt", "TOKEN_INVALID", "Token is Invalid. Login Again"],
    ["garbage", "TOKEN_INVALID", "Token is Invalid. Login Again"],
    [`Token ${token}`, "TOKEN_INVALID", "Token is Invalid. Login Again"],
    [jwt.sign({ sub: "no-id-claim" }, process.env.JWT_SECRET), "TOKEN_INVALID", "Token is Invalid. Login Again"],
    [`Bearer ${jwt.sign({ id: String(gone) }, process.env.JWT_SECRET)}`, "USER_NOT_FOUND", "User not found for this token. Login Again"],
  ];
  for (const [header, reason, message] of cases) {
    const r = await get("/", header);
    assert.equal(r.status, 401, reason);
    assert.deepEqual(r.json, { status: "error", error: { code: "UNAUTHORIZED", reason, message } });
  }

  // Redis / user service down is not a 401: the app must not log the user out for it.
  lookupFails = true;
  const down = await get("/", `Bearer ${token}`);
  lookupFails = false;
  assert.equal(down.status, 503);
  assert.equal(down.json.error.code, "SERVICE_UNAVAILABLE");

  // Multipart create with a Bearer token (what the app sends first).
  const form = new FormData();
  form.append("image", new Blob([PNG], { type: "image/png" }), "photo.png");
  form.append("aspectRatio", "9:16");
  const created = await fetch(`http://127.0.0.1:${port}/v1/generations/video`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  assert.equal(created.status, 202);
  assert.equal(await balance(user), 4 - COST);

  // The config endpoint: balance and price before creating.
  const config = await get("/config", `Bearer ${token}`);
  assert.equal(config.status, 200);
  assert.equal(config.json.data.creditBalance, 4 - COST);
  assert.equal(config.json.data.creditCost, COST);
  assert.equal(config.json.data.enabled, true);
  assert.deepEqual(config.json.data.aspectRatios, ["16:9", "9:16"]);
  assert.equal(config.json.data.durationSec, 5);
  assert.equal((await get("/config")).status, 401);

  assert.deepEqual(tokenFromHeader("Bearer abc"), { token: "abc", scheme: "bearer" });
  assert.deepEqual(tokenFromHeader("abc"), { token: "abc", scheme: "bare" });
});

test("config shows the starter credits a new user will get, and none for guests", async () => {
  const credits2 = load("services/videoGeneration/credits.js");
  process.env.VIDEO_STARTER_CREDITS = "3";
  try {
    const fresh = await newUser(undefined);
    assert.equal(await credits2.getAvailableCredits(fresh), 3);
    const guest = await newUser(undefined);
    await users().updateOne({ _id: guest }, { $set: { isGuestLogin: true } });
    assert.equal(await credits2.getAvailableCredits(guest), 0);
    assert.equal(await credits2.getAvailableCredits(await newUser(0)), 0);
    assert.equal(await credits2.getAvailableCredits(await newUser(7)), 7);
  } finally {
    process.env.VIDEO_STARTER_CREDITS = "0";
  }
});

// ---------------------------------------------------------------- unlimited accounts

test("VIDEO_UNLIMITED_EMAILS: that account pays no credits and has no daily limit; nobody else is affected", async (t) => {
  const { validateV1Auth, v1AuthDeps } = load("middlewares/validateV1Auth.js");
  const credits3 = load("services/videoGeneration/credits.js");
  process.env.VIDEO_UNLIMITED_EMAILS = " Review.Account@Example.com , second@example.com";
  process.env.VIDEO_STARTER_CREDITS = "3";
  t.after(() => { delete process.env.VIDEO_UNLIMITED_EMAILS; process.env.VIDEO_STARTER_CREDITS = "0"; });

  const vip = await newUser(undefined); // no balance at all
  await users().updateOne({ _id: vip }, { $set: { email: "review.account@example.com" } });
  const lookalike = await newUser(0);
  await users().updateOne({ _id: lookalike }, { $set: { email: "review.account@example.com.evil.test" } });
  const prefix = await newUser(0);
  await users().updateOne({ _id: prefix }, { $set: { email: "xreview.account@example.com" } });
  const noEmail = await newUser(0);

  assert.equal(await credits3.isUnlimitedUser(vip), true);
  for (const other of [lookalike, prefix, noEmail]) {
    assert.equal(await credits3.isUnlimitedUser(other), false);
    await assert.rejects(submit(other), (e) => e.code === "INSUFFICIENT_CREDITS");
  }

  // Past the daily limit already, and with no credits: still accepted, free, and nothing is granted or charged.
  const filler = Array.from({ length: 25 }, () => ({ userId: vip, kind: "video", status: "succeeded", mode: "text", prompt: "p", durationSec: 5, aspectRatio: "16:9", provider: "mock", providerModel: "m", tier: "standard" }));
  await GenerationModel.insertMany(filler);
  for (let i = 0; i < 3; i++) {
    const { generation } = await submit(vip);
    assert.equal(generation.creditCost, 0);
    assert.equal(generation.costUsd, 0.35, "the provider cost is still recorded");
  }
  assert.equal(await balance(vip), undefined, "no balance was created or touched");

  // A failed video of an unlimited account refunds nothing (it cost nothing).
  const { generation: failing } = await submit(vip);
  await service.markGenerationFailed(failing._id, "failed");
  assert.equal(await balance(vip), undefined);

  // The per-minute limit still applies to it.
  fakes.submitCount = 6;
  await assert.rejects(submit(vip), (e) => e.code === "RATE_LIMITED");
  fakes.submitCount = 1;

  // Config tells the app.
  v1AuthDeps.findUser = async (id) => ({ _id: id, userRole: "USER" });
  const app = express();
  app.use("/v1/generations", createGenerationRouter(validateV1Auth));
  const port = await freePort();
  const server = await new Promise((r) => { const s = app.listen(port, "127.0.0.1", () => r(s)); });
  t.after(() => server.close());
  const config = async (id) => (await (await fetch(`http://127.0.0.1:${port}/v1/generations/config`, { headers: { Authorization: `Bearer ${jwt.sign({ id: String(id) }, process.env.JWT_SECRET)}` } })).json()).data;
  const vipConfig = await config(vip);
  assert.equal(vipConfig.unlimited, true);
  assert.equal(vipConfig.creditCost, 0);
  assert.equal(vipConfig.limits.videosPerDay, null);
  const otherConfig = await config(lookalike);
  assert.equal(otherConfig.unlimited, false);
  assert.equal(otherConfig.creditCost, COST);
  assert.equal(otherConfig.limits.videosPerDay, 20);

  // With the setting empty, nobody is unlimited.
  delete process.env.VIDEO_UNLIMITED_EMAILS;
  assert.equal(await credits3.isUnlimitedUser(vip), false);
});
