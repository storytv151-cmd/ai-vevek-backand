// Test helpers: a throwaway MongoDB, the compiled feature modules, and fakes for everything outside Mongo.
// Tests run against the compiled output in .test-build (see "npm test").
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const BUILD = path.join(__dirname, "..", ".test-build");
const load = (p) => require(path.join(BUILD, p));

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

const waitForPort = async (port, ms = 20000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const ok = await new Promise((resolve) => {
      const c = net.connect(port, "127.0.0.1");
      c.on("connect", () => { c.destroy(); resolve(true); });
      c.on("error", () => resolve(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`nothing listening on port ${port}`);
};

// MONGO_TEST_URL uses an existing server; otherwise a private mongod is started in a temp folder.
const startMongo = async () => {
  if (process.env.MONGO_TEST_URL) return { url: process.env.MONGO_TEST_URL, stop: async () => {} };
  const port = await freePort();
  const dbpath = fs.mkdtempSync(path.join(os.tmpdir(), "videogen-test-mongo-"));
  const proc = spawn("mongod", ["--dbpath", dbpath, "--port", String(port), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" });
  const failed = new Promise((_, reject) => proc.on("error", (e) => reject(new Error(`could not start mongod (${e.message}); install MongoDB or set MONGO_TEST_URL`))));
  await Promise.race([waitForPort(port), failed]);
  return {
    url: `mongodb://127.0.0.1:${port}/videogen_test`,
    stop: async () => {
      proc.kill("SIGTERM");
      await new Promise((r) => proc.on("exit", r));
      fs.rmSync(dbpath, { recursive: true, force: true });
    },
  };
};

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);

// A provider whose every answer the test controls, and which counts what was asked of it.
const fakeProvider = (script = {}) => {
  const p = {
    name: "replicate",
    calls: { submit: 0, poll: 0, cancel: 0 },
    submitInputs: [],
    async submit(input) {
      p.calls.submit++;
      p.submitInputs.push(input);
      if (script.submit) return script.submit(p.calls.submit, input);
      return { id: `pred_${p.calls.submit}`, pollUrl: `https://api.replicate.com/v1/predictions/pred_${p.calls.submit}` };
    },
    async poll(prediction) {
      p.calls.poll++;
      if (script.poll) return script.poll(p.calls.poll, prediction);
      return { status: "succeeded", outputUrl: "https://provider.test/out.mp4" };
    },
    async cancel() {
      p.calls.cancel++;
    },
  };
  return p;
};

// Replaces storage, queue-independent services and Redis-backed pieces with in-memory fakes.
const installFakes = (videoDeps, provider) => {
  const state = { stored: new Map(), published: [], submitCount: 1, downloads: 0 };
  videoDeps.getProvider = () => provider;
  videoDeps.enqueue = load("services/videoGeneration/queue.js").enqueueVideoJob;
  videoDeps.getStorage = () => ({
    name: "s3",
    put: async (key, body) => { state.stored.set(key, body); },
    publicUrl: (key) => `https://cdn.test/${key}`,
    imageInputForProvider: async (key) => `https://cdn.test/${key}`,
  });
  videoDeps.countSubmit = async () => ({ count: state.submitCount, resetInSec: 42 });
  videoDeps.publish = async (channel, payload) => { state.published.push({ channel, payload: JSON.parse(payload) }); };
  videoDeps.download = async () => { state.downloads++; return Buffer.from("mp4-bytes"); };
  videoDeps.sleep = async () => {};
  return state;
};

module.exports = { load, startMongo, freePort, PNG, fakeProvider, installFakes };
