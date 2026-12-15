import axios, { AxiosRequestConfig } from "axios";
import { ProviderError, VideoPollResult, VideoPrediction, VideoProvider, VideoSubmitInput } from "./types";

// Gemini API video generation (Gemini Omni Flash) through the Interactions API, in background mode:
//   POST /v1beta/interactions {background: true}   -> { id, status: "in_progress" }
//   GET  /v1beta/interactions/{id}                  -> status in_progress | completed | failed | cancelled | ...
//   POST /v1beta/interactions/{id}/cancel
// The finished video is a Files API link that needs the API key and expires after about two days, so the
// worker downloads it (through `download`, which adds the key) and keeps its own copy.
// Checked against the live API on 2026-12-15 (Veo in the Gemini API was shut down on 2026-10-22).

const API = "https://generativelanguage.googleapis.com/v1beta";
const SUBMIT_TIMEOUT_MS = 30000;
const POLL_TIMEOUT_MS = 30000; // a poll echoes the input photo back, so it can be a few MB
const RETRIES = 3;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const toProviderError = (error: any, what: string) => {
  const status = error?.response?.status;
  if (status) {
    const body = error.response.data;
    const detail = body?.error?.message || (typeof body === "string" ? body : "");
    return new ProviderError(`Gemini ${what} failed: ${status} ${String(detail).slice(0, 500)}`, {
      status,
      retryable: status === 429 || status >= 500,
    });
  }
  // No HTTP answer (timeout, reset): the request may or may not have reached Gemini.
  return new ProviderError(`Gemini ${what} got no answer: ${error?.code || ""} ${error?.message || error}`, {
    retryable: true,
    ambiguous: true,
  });
};

export const createGeminiVideoProvider = (
  apiKey: string,
  opts: { retryDelayMs?: number; baseUrl?: string; fetchImage?: (url: string) => Promise<{ data: Buffer; mimeType: string }> } = {}
): VideoProvider => {
  const base = (opts.baseUrl || API).replace(/\/+$/, "");
  const apiOrigin = new URL(base).origin;
  const retryDelayMs = opts.retryDelayMs ?? 1000;
  const headers = { "x-goog-api-key": apiKey, "Content-Type": "application/json" };

  const call = async (config: AxiosRequestConfig, what: string, retries = RETRIES) => {
    let last: ProviderError;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return (await axios.request({ maxBodyLength: Infinity, maxContentLength: Infinity, ...config })).data;
      } catch (error) {
        last = toProviderError(error, what);
        if (!last.retryable || attempt === retries) break;
        await sleep(retryDelayMs * 2 ** attempt);
      }
    }
    throw last;
  };

  // Our photo, as the inline base64 image the API takes.
  const fetchImage =
    opts.fetchImage ||
    (async (url: string) => {
      const res = await axios.get(url, { responseType: "arraybuffer", timeout: 30000 });
      return { data: Buffer.from(res.data), mimeType: String(res.headers["content-type"] || "image/jpeg").split(";")[0] };
    });
  const imagePart = async (image: string) => {
    const dataUri = /^data:([^;,]+);base64,(.*)$/s.exec(image);
    if (dataUri) return { type: "image", data: dataUri[2], mime_type: dataUri[1] };
    try {
      const { data, mimeType } = await fetchImage(image);
      return { type: "image", data: data.toString("base64"), mime_type: mimeType };
    } catch (error: any) {
      // Nothing was sent to Gemini yet: safe to try again later.
      throw new ProviderError(`could not read the source photo: ${error?.message}`, { retryable: true });
    }
  };

  return {
    name: "gemini",

    async submit(input: VideoSubmitInput) {
      const parts: any[] = [];
      if (input.image) parts.push(await imagePart(input.image));
      parts.push({ type: "text", text: input.prompt });
      const body = {
        model: input.model,
        background: true,
        input: parts,
        response_format: {
          type: "video",
          aspect_ratio: input.aspectRatio,
          resolution: input.resolution,
          duration: `${input.durationSec}s`,
          delivery: "uri",
        },
      };
      // No automatic retry of the submit: a retried POST could start a second paid video.
      const data = await call({ method: "POST", url: `${base}/interactions`, headers, data: body, timeout: SUBMIT_TIMEOUT_MS }, "submit", 0);
      if (!data?.id) throw new ProviderError("Gemini submit returned no interaction id");
      return { id: String(data.id) };
    },

    async poll(prediction: VideoPrediction): Promise<VideoPollResult> {
      const data = await call(
        { method: "GET", url: `${base}/interactions/${encodeURIComponent(prediction.id)}`, headers, timeout: POLL_TIMEOUT_MS },
        "poll"
      );
      const status = String(data?.status || "");
      const errorText = Array.isArray(data?.errors)
        ? data.errors.map((e: any) => [e?.code, e?.message].filter(Boolean).join(": ")).join("; ").slice(0, 1000)
        : undefined;
      if (status === "in_progress") return { status: "processing" };
      if (status === "completed") {
        const video = (data.steps || [])
          .filter((s: any) => s?.type === "model_output")
          .flatMap((s: any) => s.content || [])
          .find((c: any) => c?.type === "video" && typeof c.uri === "string" && c.uri);
        if (video) return { status: "succeeded", outputUrl: video.uri };
        // Finished without a video: most likely a content filter.
        const text = (data.steps || []).flatMap((s: any) => s.content || []).map((c: any) => c?.text).filter(Boolean).join(" ");
        return { status: "failed", error: `completed without a video (possibly blocked by a safety filter) ${errorText || text || ""}`.trim() };
      }
      if (status === "cancelled") return { status: "canceled", error: errorText };
      // failed, incomplete, requires_action, requires_continuation, or anything new: no video will come.
      return { status: "failed", error: `${status || "unknown status"}${errorText ? `: ${errorText}` : ""}` };
    },

    async cancel(prediction: VideoPrediction) {
      await call(
        { method: "POST", url: `${base}/interactions/${encodeURIComponent(prediction.id)}/cancel`, headers, timeout: POLL_TIMEOUT_MS },
        "cancel"
      );
    },

    // The output link needs the API key; the key is only ever sent to the Gemini API host.
    async download(url: string) {
      if (new URL(url).origin !== apiOrigin) throw new ProviderError(`refusing to send the API key to ${new URL(url).host}`);
      const data = await call(
        { method: "GET", url, headers: { "x-goog-api-key": apiKey }, responseType: "arraybuffer", timeout: 120000, maxContentLength: 200 * 1024 * 1024 },
        "download"
      );
      const buffer = Buffer.from(data);
      if (buffer.length === 0) throw new ProviderError("Gemini returned an empty video file", { retryable: true });
      return buffer;
    },
  };
};
