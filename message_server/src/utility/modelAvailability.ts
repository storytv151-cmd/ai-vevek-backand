import {
  CLAUDE_AI_PROVIDER,
  GEMINI_AI_PROVIDER,
  GROK_AI_PROVIDER,
  KIMI_AI_PROVIDER,
  OPEN_AI_PROVIDER,
} from "../server";

// Providers retire models, revoke API keys and run out of prepaid credit; a chat sent there can only fail.
// Each model is checked with its provider (free metadata calls, cached), a provider that answered "no
// credit" is skipped for a while, and the chat goes to the first working model of another provider.

const OK_TTL_MS = 30 * 60 * 1000;
const BAD_TTL_MS = 5 * 60 * 1000;
const CREDIT_RETRY_MS = 10 * 60 * 1000; // a topped-up account is used again within 10 minutes
const CHECK_TIMEOUT_MS = 4000;

// Same-provider replacements for retired model names.
const SUBSTITUTES: [RegExp, string][] = [
  [/^(kimi|moonshot)/i, "kimi-k2.6"],
  [/^grok-2/i, "grok-4-1-fast-non-reasoning"],
  [/^claude-3/i, "claude-haiku-4-5-20251001"],
];

// Where a chat goes when its own provider can't answer, in this order. Chats with photos or files need a
// model that reads them.
const FALLBACKS_TEXT = ["gpt-5-nano", "gemini-2.5-flash", "deepseek-reasoner"];
const FALLBACKS_FILES = ["gpt-4.1-mini", "gemini-2.5-flash"];

type Availability = { ok: boolean; reason?: string; at: number; ttl?: number };
const cache = new Map<string, Availability>();
const providerDown = new Map<string, { reason: string; until: number }>();
let kimiModels: { ids: string[]; at: number } | null = null;

export const providerOf = (model: string) =>
  /kimi|moonshot/i.test(model)
    ? "kimi"
    : /claude/i.test(model)
      ? "anthropic"
      : /grok/i.test(model)
        ? "xai"
        : /gpt|^o\d/i.test(model)
          ? "openai"
          : /gemini|gemma/i.test(model)
            ? "gemini"
            : /deepseek/i.test(model)
              ? "deepseek"
              : /sonar/i.test(model)
                ? "perplexity"
                : "";

async function check(model: string): Promise<{ ok: boolean; reason?: string }> {
  try {
    switch (providerOf(model)) {
      case "openai":
        await OPEN_AI_PROVIDER.models.retrieve(model);
        break;
      case "xai":
        await GROK_AI_PROVIDER.models.retrieve(model);
        break;
      case "anthropic":
        await CLAUDE_AI_PROVIDER.models.retrieve(model);
        break;
      case "gemini":
        await GEMINI_AI_PROVIDER.models.get({ model });
        break;
      case "kimi": {
        // Moonshot only lists models; old names are not served any more.
        if (!kimiModels || Date.now() - kimiModels.at > OK_TTL_MS) {
          const list: any = await KIMI_AI_PROVIDER.models.list();
          kimiModels = { ids: (list?.data || []).map((m: any) => m.id), at: Date.now() };
        }
        if (!kimiModels.ids.includes(model)) return { ok: false, reason: "retired" };
        break;
      }
      default:
        // DeepSeek and Perplexity have no cheap check: the request itself decides.
        return { ok: true };
    }
    return { ok: true };
  } catch (error) {
    const status = error?.status ?? error?.code;
    if ([401, 403].includes(status)) return { ok: false, reason: "API key rejected" };
    if (status === 404) return { ok: false, reason: "retired" };
    // Network trouble or a provider hiccup: let the real request decide.
    return { ok: true };
  }
}

async function availability(model: string): Promise<Availability> {
  const down = providerDown.get(providerOf(model));
  if (down && Date.now() < down.until) return { ok: false, reason: down.reason, at: Date.now() };

  const cached = cache.get(model);
  if (cached && Date.now() - cached.at < (cached.ttl ?? (cached.ok ? OK_TTL_MS : BAD_TTL_MS))) return cached;
  const result = await Promise.race([
    check(model),
    new Promise<{ ok: boolean }>((resolve) => setTimeout(() => resolve({ ok: true }), CHECK_TIMEOUT_MS)),
  ]);
  const entry = { ...result, at: Date.now() };
  cache.set(model, entry);
  return entry;
}

// The account behind a provider has no prepaid credit or balance left (Gemini: 402 "prepayment credits are
// depleted", DeepSeek: 402 "Insufficient Balance", OpenAI: 429 insufficient_quota).
export const isCreditError = (error: any) =>
  error?.status === 402 ||
  /insufficient[_ ](quota|balance)|credits? (are )?depleted|no credits remaining|credit balance is too low/i.test(
    `${error?.code || ""} ${error?.type || ""} ${error?.message || ""}`
  );

// A chat request itself was refused because of the model, the key or the account's credit (some models are
// listed by the provider but can't be used, e.g. gpt-5-chat-latest).
export const isModelUnavailableError = (error: any) =>
  [401, 403, 404].includes(error?.status) || error?.code === "model_not_found" || isCreditError(error);

// After a refused chat request: no credit takes the whole provider out for a while, anything else only
// that model.
export function markModelUnavailable(model: string, error: any) {
  const provider = providerOf(model);
  if (isCreditError(error) && provider) {
    providerDown.set(provider, { reason: "out of credit", until: Date.now() + CREDIT_RETRY_MS });
    console.log(`Provider ${provider} is out of credit: using other providers for the next 10 minutes`);
    return;
  }
  cache.set(model, { ok: false, reason: `${error?.status || error?.code || "refused"}`, at: Date.now(), ttl: 6 * 60 * 60 * 1000 });
}

// The model to really use for a chat: the requested one, a same-provider replacement, or the first working
// model of another provider. When nothing else answers, the requested model is tried anyway.
export async function resolveChatModel(model: string, { needsFiles = false }: { needsFiles?: boolean } = {}): Promise<string> {
  const requested = await availability(model);
  if (requested.ok) return model;

  const substitute = SUBSTITUTES.find(([pattern]) => pattern.test(model))?.[1];
  if (substitute && substitute !== model && (await availability(substitute)).ok) {
    console.log(`Model ${model} unavailable (${requested.reason}), using ${substitute}`);
    return substitute;
  }
  const failedProvider = providerOf(model);
  for (const candidate of needsFiles ? FALLBACKS_FILES : FALLBACKS_TEXT) {
    if (candidate === model || providerOf(candidate) === failedProvider) continue;
    if ((await availability(candidate)).ok) {
      console.log(`Model ${model} unavailable (${requested.reason}), using ${candidate}`);
      return candidate;
    }
  }
  console.log(`Model ${model} unavailable (${requested.reason}) and no other provider is available`);
  return model;
}
