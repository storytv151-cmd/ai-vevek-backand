import axios, { AxiosRequestConfig } from "axios";
import { ProviderError, VideoPollResult, VideoPrediction, VideoProvider, VideoSubmitInput } from "./types";

const API = "https://api.replicate.com/v1";
const SUBMIT_TIMEOUT_MS = 30000;
const POLL_TIMEOUT_MS = 15000;
const RETRIES = 3;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const toProviderError = (error: any, what: string) => {
  const status = error?.response?.status;
  const body = error?.response?.data;
  const detail = typeof body === "string" ? body : body?.detail || body?.title || body?.error || "";
  if (status) {
    return new ProviderError(`Replicate ${what} failed: ${status} ${String(detail).slice(0, 500)}`, {
      status,
      retryable: status === 429 || status >= 500,
    });
  }
  // No HTTP answer (timeout, reset): the request may or may not have reached Replicate.
  return new ProviderError(`Replicate ${what} got no answer: ${error?.code || ""} ${error?.message || error}`, {
    retryable: true,
    ambiguous: true,
  });
};

// One HTTP call with the given timeout and up to RETRIES retries on timeouts, 429 and 5xx.
const call = async (config: AxiosRequestConfig, what: string, retryDelayMs: number) => {
  let last: ProviderError;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      return (await axios.request(config)).data;
    } catch (error) {
      last = toProviderError(error, what);
      if (!last.retryable || attempt === RETRIES) break;
      await sleep(retryDelayMs * 2 ** attempt);
    }
  }
  throw last;
};

export const createReplicateProvider = (token: string, opts: { retryDelayMs?: number; baseUrl?: string } = {}): VideoProvider => {
  const base = (opts.baseUrl || API).replace(/\/+$/, "");
  const retryDelayMs = opts.retryDelayMs ?? 1000;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  // The token only ever goes to the API host, whatever poll URL was stored.
  const pollUrlOf = (p: VideoPrediction) =>
    p.pollUrl && p.pollUrl.startsWith(`${base}/`) ? p.pollUrl : `${base}/predictions/${encodeURIComponent(p.id)}`;

  return {
    name: "replicate",

    async submit(input: VideoSubmitInput) {
      const body: any = {
        input: {
          prompt: input.prompt,
          duration: input.durationSec,
          aspect_ratio: input.aspectRatio,
          resolution: input.resolution,
          camera_fixed: false,
        },
      };
      if (input.image) body.input.image = input.image;
      if (input.negativePrompt) body.input.negative_prompt = input.negativePrompt;
      if (input.safetyChecker !== undefined) body.input.enable_safety_checker = input.safetyChecker;
      const data = await call(
        { method: "POST", url: `${base}/models/${input.model}/predictions`, headers, data: body, timeout: SUBMIT_TIMEOUT_MS, maxBodyLength: Infinity },
        "submit",
        retryDelayMs
      );
      if (!data?.id) throw new ProviderError("Replicate submit returned no prediction id");
      return { id: String(data.id), pollUrl: data?.urls?.get ? String(data.urls.get) : undefined };
    },

    async poll(prediction: VideoPrediction): Promise<VideoPollResult> {
      const data = await call({ method: "GET", url: pollUrlOf(prediction), headers, timeout: POLL_TIMEOUT_MS }, "poll", retryDelayMs);
      const status = String(data?.status || "");
      if (status === "succeeded") {
        const out = Array.isArray(data.output) ? data.output.find((o: any) => typeof o === "string") : data.output;
        if (typeof out !== "string" || !out) return { status: "failed", error: "Replicate succeeded without an output URL" };
        return { status: "succeeded", outputUrl: out };
      }
      if (status === "failed" || status === "canceled") {
        return { status, error: data?.error ? String(data.error).slice(0, 1000) : undefined };
      }
      return { status: status === "starting" ? "starting" : "processing" };
    },

    async cancel(prediction: VideoPrediction) {
      await call(
        { method: "POST", url: `${base}/predictions/${encodeURIComponent(prediction.id)}/cancel`, headers, timeout: POLL_TIMEOUT_MS },
        "cancel",
        retryDelayMs
      );
    },
  };
};
