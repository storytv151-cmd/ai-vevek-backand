"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isModelUnavailableError = exports.FALLBACK_CHAT_MODEL = void 0;
exports.markModelUnavailable = markModelUnavailable;
exports.resolveChatModel = resolveChatModel;
const server_1 = require("../server");
// Providers retire models and API keys get revoked; a chat on such a model can only fail. Each model is
// checked with its provider (free metadata calls, cached) and swapped for a working one when it's gone.
exports.FALLBACK_CHAT_MODEL = "gemini-2.5-flash";
const OK_TTL_MS = 30 * 60 * 1000;
const BAD_TTL_MS = 5 * 60 * 1000;
const CHECK_TIMEOUT_MS = 4000;
// Same-provider replacements for retired model names.
const SUBSTITUTES = [
    [/^(kimi|moonshot)/i, "kimi-k2.6"],
    [/^grok-2/i, "grok-4-1-fast-non-reasoning"],
    [/^claude-3/i, "claude-haiku-4-5-20251001"],
];
const cache = new Map();
let kimiModels = null;
const providerOf = (model) => /kimi|moonshot/i.test(model)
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
async function check(model) {
    try {
        switch (providerOf(model)) {
            case "openai":
                await server_1.OPEN_AI_PROVIDER.models.retrieve(model);
                break;
            case "xai":
                await server_1.GROK_AI_PROVIDER.models.retrieve(model);
                break;
            case "anthropic":
                await server_1.CLAUDE_AI_PROVIDER.models.retrieve(model);
                break;
            case "gemini":
                await server_1.GEMINI_AI_PROVIDER.models.get({ model });
                break;
            case "kimi": {
                // Moonshot only lists models; old names are not served any more.
                if (!kimiModels || Date.now() - kimiModels.at > OK_TTL_MS) {
                    const list = await server_1.KIMI_AI_PROVIDER.models.list();
                    kimiModels = { ids: (list?.data || []).map((m) => m.id), at: Date.now() };
                }
                if (!kimiModels.ids.includes(model))
                    return { ok: false, reason: "retired" };
                break;
            }
            default:
                // DeepSeek and Perplexity have no cheap check: the request itself decides.
                return { ok: true };
        }
        return { ok: true };
    }
    catch (error) {
        const status = error?.status ?? error?.code;
        if ([401, 403].includes(status))
            return { ok: false, reason: "API key rejected" };
        if (status === 404)
            return { ok: false, reason: "retired" };
        // Network trouble or a provider hiccup: let the real request decide.
        return { ok: true };
    }
}
async function availability(model) {
    const cached = cache.get(model);
    if (cached && Date.now() - cached.at < (cached.ttl ?? (cached.ok ? OK_TTL_MS : BAD_TTL_MS)))
        return cached;
    const result = await Promise.race([
        check(model),
        new Promise((resolve) => setTimeout(() => resolve({ ok: true }), CHECK_TIMEOUT_MS)),
    ]);
    const entry = { ...result, at: Date.now() };
    cache.set(model, entry);
    return entry;
}
// A chat request itself was refused because of the model or the key (some models are listed by the
// provider but can't be used, e.g. gpt-5-chat-latest).
const isModelUnavailableError = (error) => [401, 403, 404].includes(error?.status) || error?.code === "model_not_found";
exports.isModelUnavailableError = isModelUnavailableError;
function markModelUnavailable(model, reason) {
    cache.set(model, { ok: false, reason, at: Date.now(), ttl: 6 * 60 * 60 * 1000 });
}
// The model to really use for a chat: the requested one, a same-provider replacement, or the fallback.
async function resolveChatModel(model) {
    const requested = await availability(model);
    if (requested.ok)
        return model;
    const substitute = SUBSTITUTES.find(([pattern]) => pattern.test(model))?.[1];
    if (substitute && substitute !== model && (await availability(substitute)).ok) {
        console.log(`Model ${model} unavailable (${requested.reason}), using ${substitute}`);
        return substitute;
    }
    console.log(`Model ${model} unavailable (${requested.reason}), using ${exports.FALLBACK_CHAT_MODEL}`);
    return exports.FALLBACK_CHAT_MODEL;
}
//# sourceMappingURL=modelAvailability.js.map