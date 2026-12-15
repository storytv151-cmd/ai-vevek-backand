// A video provider: start a prediction, ask how it is doing, cancel it.

export type VideoSubmitInput = {
  model: string;
  prompt: string; // final prompt, safety suffix included
  image?: string; // public URL or data URI; absent for text-to-video
  durationSec: number;
  aspectRatio: string;
  resolution: string;
};

export type VideoPrediction = {
  id: string;
  pollUrl?: string;
};

export type VideoPollResult = {
  status: "starting" | "processing" | "succeeded" | "failed" | "canceled";
  outputUrl?: string; // mp4, when succeeded
  error?: string; // provider's reason, when failed
};

export interface VideoProvider {
  name: "gemini" | "mock";
  submit(input: VideoSubmitInput): Promise<VideoPrediction>;
  poll(prediction: VideoPrediction): Promise<VideoPollResult>;
  cancel(prediction: VideoPrediction): Promise<void>;
  // Downloads the finished video, when the provider's link needs credentials. Otherwise a plain GET is used.
  download?(url: string): Promise<Buffer>;
}

// A provider call that failed. `retryable` = the provider answered and it is safe and useful to try the
// whole call again later (429, 5xx). `ambiguous` = no answer arrived, so the call may have gone through.
export class ProviderError extends Error {
  status?: number;
  retryable: boolean;
  ambiguous: boolean;

  constructor(message: string, opts: { status?: number; retryable?: boolean; ambiguous?: boolean } = {}) {
    super(message);
    this.status = opts.status;
    this.retryable = Boolean(opts.retryable);
    this.ambiguous = Boolean(opts.ambiguous);
  }
}
