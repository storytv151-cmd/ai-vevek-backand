// An error the API answers with: { status: "error", error: { code, message } }.
export class GenerationError extends Error {
  statusCode: number;
  code: string;
  retryAfterSec?: number;

  constructor(statusCode: number, code: string, message: string, retryAfterSec?: number) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

// A job error that retrying cannot fix (or must not retry, e.g. it could submit to the provider twice).
// `userMessage` is safe to show; `message` is the internal detail for the logs.
export class FinalJobError extends Error {
  userMessage: string;

  constructor(userMessage: string, detail?: string) {
    super(detail || userMessage);
    this.userMessage = userMessage;
  }
}
