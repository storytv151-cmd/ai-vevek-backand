import {
  CLAUDE_AI_PROVIDER,
  GEMINI_AI_PROVIDER,
  GROK_AI_PROVIDER,
  KIMI_AI_PROVIDER,
  OPEN_AI_PROVIDER,
} from "../server";

// Providers retire models and API keys get revoked; a chat on such a model can only fail. Each model is
// checked with its provider (free metadata calls, cached) and swapped for a working one when it's gone.
export const FALLBACK_CHAT_MODEL = "gemini-2.5-flash";

const OK_TTL_MS = 30 * 60 * 1000;
const BAD_TTL_MS = 5 * 60 * 1000;
const CHECK_TIMEOUT_MS = 4000;

// Same-provider replacements for retired model names.
const SUBSTITUTES: [RegExp, string][] = [
  [/^(kimi|moonshot)/i, "kimi-k2.6"],
  [/^grok-2/i, "grok-4-1-fast-non-reasoning"],
  [/^claude-3/i, "claude-haiku-4-5-20251001"],
];

type Availability = { ok: boolean; reason?: string; at: number };
const cache = new Map<string, Availability>();
let kimiModels: { ids: string[]; at: number } | null = null;

const providerOf = (model: string) =>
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
  const cached = cache.get(model);
  if (cached && Date.now() - cached.at < (cached.ok ? OK_TTL_MS : BAD_TTL_MS)) return cached;
  const result = await Promise.race([
    check(model),
    new Promise<{ ok: boolean }>((resolve) => setTimeout(() => resolve({ ok: true }), CHECK_TIMEOUT_MS)),
  ]);
  const entry = { ...result, at: Date.now() };
  cache.set(model, entry);
  return entry;
}

// The model to really use for a chat: the requested one, a same-provider replacement, or the fallback.
export async function resolveChatModel(model: string): Promise<string> {
  const requested = await availability(model);
  if (requested.ok) return model;

  const substitute = SUBSTITUTES.find(([pattern]) => pattern.test(model))?.[1];
  if (substitute && substitute !== model && (await availability(substitute)).ok) {
    console.log(`Model ${model} unavailable (${requested.reason}), using ${substitute}`);
    return substitute;
  }
  console.log(`Model ${model} unavailable (${requested.reason}), using ${FALLBACK_CHAT_MODEL}`);
  return FALLBACK_CHAT_MODEL;
}
