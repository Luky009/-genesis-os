import { createOpenAI } from "@ai-sdk/openai";
import { Output, jsonSchema, streamText } from "ai";
import { outputJsonSchema, type IntelligenceOutput } from "../intelligence";

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

/**
 * Free OpenRouter models tried in order when AI_MODEL is not set
 * (verified against GET https://openrouter.ai/api/v1/models on 2026-12-18).
 * At most these three attempts are made per request.
 */
export const OPENROUTER_FREE_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "z-ai/glm-5.3:free",
] as const;

const DEFAULT_HTTP_REFERER = "https://genesis-os-mocha.vercel.app";
const DEFAULT_APP_NAME = "Genesis OS";
const MAX_MODEL_ATTEMPTS = 3;

export class GatewayError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface AiGatewayConfig {
  apiKey: string;
  /** Undefined means the provider SDK default (api.openai.com). */
  baseURL: string | undefined;
  mode: "responses" | "chat";
  /**
   * Models to try in order. An explicitly configured AI_MODEL is the only
   * entry (no silent fallback); the default OpenRouter setup lists the
   * free models above.
   */
  models: string[];
  headers: Record<string, string>;
  isOpenRouter: boolean;
}

type Env = Record<string, string | undefined>;

function trimmed(env: Env, name: string): string | undefined {
  return env[name]?.trim() || undefined;
}

function isOpenRouterBaseURL(baseURL: string | undefined): boolean {
  if (!baseURL) return false;
  try {
    const { hostname } = new URL(baseURL);
    return hostname === "openrouter.ai" || hostname.endsWith(".openrouter.ai");
  } catch {
    return false;
  }
}

function detectOpenRouter(env: Env): boolean {
  const apiKey = trimmed(env, "AI_API_KEY") ?? trimmed(env, "OPENAI_API_KEY");
  return apiKey?.startsWith("sk-or-") === true || isOpenRouterBaseURL(trimmed(env, "AI_BASE_URL"));
}

/**
 * Resolve the AI provider configuration from the environment.
 *
 * Explicit env vars always win. When the key looks like an OpenRouter key
 * (sk-or-…) or AI_BASE_URL points at OpenRouter, the missing pieces default
 * to the OpenRouter chat-completions endpoint and a free model, so setting
 * only AI_API_KEY is enough. A plain OpenAI setup keeps the previous
 * behaviour: responses mode, SDK default base URL, AI_MODEL required.
 */
export function resolveAiGatewayConfig(env: Env = process.env): AiGatewayConfig {
  const apiKey = trimmed(env, "AI_API_KEY") ?? trimmed(env, "OPENAI_API_KEY");
  const explicitModel = trimmed(env, "AI_MODEL");
  const explicitBaseURL = trimmed(env, "AI_BASE_URL");
  const explicitMode = trimmed(env, "AI_API_MODE")?.toLowerCase();
  const isOpenRouter = detectOpenRouter(env);

  if (explicitMode !== undefined && explicitMode !== "responses" && explicitMode !== "chat") {
    throw new GatewayError(500, "Neplatný režim AI_API_MODE. Použijte responses nebo chat.");
  }
  if (!apiKey) {
    throw new GatewayError(503, "AI není nakonfigurována. Nastavte AI_API_KEY na serveru.");
  }
  if (!explicitModel && !isOpenRouter) {
    throw new GatewayError(
      503,
      "AI není nakonfigurována. Nastavte AI_MODEL na serveru, nebo použijte OpenRouter klíč (stačí samotný AI_API_KEY).",
    );
  }

  const headers: Record<string, string> = {};
  const referer =
    trimmed(env, "AI_HTTP_REFERER") ?? (isOpenRouter ? DEFAULT_HTTP_REFERER : undefined);
  const appName = trimmed(env, "AI_APP_NAME") ?? (isOpenRouter ? DEFAULT_APP_NAME : undefined);
  if (referer) headers["HTTP-Referer"] = referer;
  if (appName) headers["X-Title"] = appName;

  return {
    apiKey,
    baseURL: explicitBaseURL ?? (isOpenRouter ? OPENROUTER_BASE_URL : undefined),
    mode: explicitMode ?? (isOpenRouter ? "chat" : "responses"),
    models: explicitModel ? [explicitModel] : [...OPENROUTER_FREE_MODELS],
    headers,
    isOpenRouter,
  };
}

/** Primary configured model name, for display in intelligence results. */
export const INTELLIGENCE_MODEL =
  trimmed(process.env, "AI_MODEL") ??
  (detectOpenRouter(process.env) ? OPENROUTER_FREE_MODELS[0] : "unconfigured");

function extractStatusCode(error: unknown): number | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
    const candidate = current as { statusCode?: unknown; status?: unknown; cause?: unknown };
    if (typeof candidate.statusCode === "number") return candidate.statusCode;
    if (typeof candidate.status === "number") return candidate.status;
    current = candidate.cause;
  }
  return undefined;
}

/** Model-level failures where another free model may succeed. */
function isFallbackStatus(status: number | undefined): boolean {
  return (
    status === 404 || status === 429 || (status !== undefined && status >= 500 && status <= 599)
  );
}

function toGatewayError(error: unknown): GatewayError {
  const err = error as { message?: string } | null;
  const status = extractStatusCode(error) ?? 500;
  const message =
    status === 402
      ? "Poskytovatel AI odmítl požadavek kvůli kvótě nebo fakturaci."
      : status === 429
        ? "AI je momentálně přetížená, zkuste to za chvíli."
        : status === 403
          ? "Poskytovatel AI odmítl přístup."
          : "AI analýzu se nepodařilo dokončit.";
  console.error("intelligence provider error", status, err?.message);
  return new GatewayError(status, message);
}

/** OpenAI-compatible provider call, consumed server-side into the strict Genesis output schema. */
export async function runStructured<T = IntelligenceOutput>(
  instructions: string,
  userText: string,
  signal?: AbortSignal,
  schema: object = outputJsonSchema,
): Promise<T> {
  const config = resolveAiGatewayConfig();
  const provider = createOpenAI({
    ...(config.baseURL ? { baseURL: config.baseURL } : {}),
    apiKey: config.apiKey,
    ...(Object.keys(config.headers).length ? { headers: config.headers } : {}),
  });

  const models = config.models.slice(0, MAX_MODEL_ATTEMPTS);
  let lastError: unknown;
  for (const [index, modelName] of models.entries()) {
    const model = config.mode === "chat" ? provider.chat(modelName) : provider.responses(modelName);
    let failure: unknown;
    const result = streamText({
      model,
      system: instructions,
      messages: [{ role: "user", content: userText }],
      output: Output.object({ schema: jsonSchema<T>(schema as never) }),
      maxRetries: 0,
      ...(signal ? { abortSignal: signal } : {}),
      onError: ({ error }) => {
        failure = error;
      },
      ...(config.mode === "responses"
        ? {
            providerOptions: {
              openai: {
                forceReasoning: true,
                reasoningEffort: "low",
                reasoningSummary: "auto",
                store: false,
                include: ["reasoning.encrypted_content"],
              },
            },
          }
        : {}),
    });

    try {
      const output = (await result.output) as T;
      if (index > 0) console.info("intelligence fallback model succeeded", modelName);
      return output;
    } catch (error) {
      lastError = failure ?? error;
      const aborted =
        signal?.aborted === true || (lastError as { name?: string } | null)?.name === "AbortError";
      const status = extractStatusCode(lastError);
      if (aborted || index === models.length - 1 || !isFallbackStatus(status)) break;
      console.warn(
        "intelligence model failed, trying fallback",
        modelName,
        status,
        "next:",
        models[index + 1],
      );
    }
  }
  throw toGatewayError(lastError);
}
