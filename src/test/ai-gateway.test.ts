import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createOpenAI: vi.fn(),
  streamText: vi.fn(),
  chat: vi.fn((model: string) => ({ kind: "chat", model })),
  responses: vi.fn((model: string) => ({ kind: "responses", model })),
}));

vi.mock("@ai-sdk/openai", () => ({ createOpenAI: mocks.createOpenAI }));
vi.mock("ai", () => ({
  Output: { object: vi.fn((options: object) => ({ type: "object", ...options })) },
  jsonSchema: vi.fn((schema: object) => schema),
  streamText: mocks.streamText,
}));

import {
  GatewayError,
  OPENROUTER_BASE_URL,
  OPENROUTER_FREE_MODELS,
  resolveAiGatewayConfig,
  runStructured,
} from "@/lib/genesis/ai/gateway.server";

const AI_ENV_KEYS = [
  "AI_API_KEY",
  "OPENAI_API_KEY",
  "AI_MODEL",
  "AI_BASE_URL",
  "AI_API_MODE",
  "AI_HTTP_REFERER",
  "AI_APP_NAME",
] as const;

function setEnv(values: Partial<Record<(typeof AI_ENV_KEYS)[number], string>>) {
  for (const key of AI_ENV_KEYS) vi.stubEnv(key, values[key] ?? "");
}

function providerError(statusCode: number) {
  return Object.assign(new Error(`provider ${statusCode}`), { statusCode });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createOpenAI.mockReturnValue({ chat: mocks.chat, responses: mocks.responses });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("resolveAiGatewayConfig defaults", () => {
  it("works with only an OpenRouter AI_API_KEY", () => {
    const config = resolveAiGatewayConfig({ AI_API_KEY: "sk-or-test-key" });
    expect(config.baseURL).toBe(OPENROUTER_BASE_URL);
    expect(config.mode).toBe("chat");
    expect(config.models).toEqual([...OPENROUTER_FREE_MODELS]);
    expect(config.headers).toEqual({
      "HTTP-Referer": "https://genesis-os-mocha.vercel.app",
      "X-Title": "Genesis OS",
    });
    expect(config.isOpenRouter).toBe(true);
  });

  it("defaults from an OpenRouter AI_BASE_URL even without an sk-or key", () => {
    const config = resolveAiGatewayConfig({
      AI_API_KEY: "some-key",
      AI_BASE_URL: "https://openrouter.ai/api/v1/",
    });
    expect(config.baseURL).toBe("https://openrouter.ai/api/v1/");
    expect(config.mode).toBe("chat");
    expect(config.models).toEqual([...OPENROUTER_FREE_MODELS]);
  });

  it("explicit env vars always win over OpenRouter defaults", () => {
    const config = resolveAiGatewayConfig({
      AI_API_KEY: "sk-or-test-key",
      AI_MODEL: "custom/model",
      AI_BASE_URL: "https://example.test/v1",
      AI_API_MODE: "responses",
      AI_HTTP_REFERER: "https://example.test",
      AI_APP_NAME: "Custom App",
    });
    expect(config).toMatchObject({
      baseURL: "https://example.test/v1",
      mode: "responses",
      models: ["custom/model"],
      headers: { "HTTP-Referer": "https://example.test", "X-Title": "Custom App" },
    });
  });

  it("keeps an explicit model on OpenRouter defaults for base URL and mode, without fallback models", () => {
    const config = resolveAiGatewayConfig({ AI_API_KEY: "sk-or-test-key", AI_MODEL: "a/b:free" });
    expect(config.baseURL).toBe(OPENROUTER_BASE_URL);
    expect(config.mode).toBe("chat");
    expect(config.models).toEqual(["a/b:free"]);
  });

  it("does not regress plain OpenAI: responses mode, SDK base URL, no default headers", () => {
    const config = resolveAiGatewayConfig({ OPENAI_API_KEY: "sk-test-key", AI_MODEL: "gpt-test" });
    expect(config.baseURL).toBeUndefined();
    expect(config.mode).toBe("responses");
    expect(config.models).toEqual(["gpt-test"]);
    expect(config.headers).toEqual({});
    expect(config.isOpenRouter).toBe(false);
  });

  it("still requires a key, and a model for non-OpenRouter providers", () => {
    expect(() => resolveAiGatewayConfig({})).toThrowError(
      expect.objectContaining({ status: 503 }) as GatewayError,
    );
    expect(() => resolveAiGatewayConfig({ AI_API_KEY: "sk-test-key" })).toThrowError(
      expect.objectContaining({ status: 503 }) as GatewayError,
    );
  });

  it("rejects an invalid AI_API_MODE", () => {
    expect(() =>
      resolveAiGatewayConfig({ AI_API_KEY: "sk-or-test-key", AI_API_MODE: "bogus" }),
    ).toThrowError(expect.objectContaining({ status: 500 }) as GatewayError);
  });

  it("exposes the default free model as INTELLIGENCE_MODEL when only the key is set", async () => {
    setEnv({ AI_API_KEY: "sk-or-test-key" });
    vi.resetModules();
    const fresh = await import("@/lib/genesis/ai/gateway.server");
    expect(fresh.INTELLIGENCE_MODEL).toBe(OPENROUTER_FREE_MODELS[0]);
  });
});

describe("runStructured fallback", () => {
  it("tries the next free models on 429/404 and returns the first success", async () => {
    setEnv({ AI_API_KEY: "sk-or-test-key" });
    const outcomes = [providerError(429), providerError(404), { ok: true }];
    mocks.streamText.mockImplementation(() => {
      const outcome = outcomes.shift();
      return {
        output: outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome),
      };
    });

    await expect(runStructured("instructions", "text")).resolves.toEqual({ ok: true });

    expect(mocks.createOpenAI).toHaveBeenCalledWith({
      baseURL: OPENROUTER_BASE_URL,
      apiKey: "sk-or-test-key",
      headers: {
        "HTTP-Referer": "https://genesis-os-mocha.vercel.app",
        "X-Title": "Genesis OS",
      },
    });
    expect(mocks.chat.mock.calls.map(([model]) => model)).toEqual(
      OPENROUTER_FREE_MODELS.slice(0, 3),
    );
    expect(mocks.responses).not.toHaveBeenCalled();
    expect(mocks.streamText).toHaveBeenCalledTimes(3);
    expect(mocks.streamText.mock.calls[0]?.[0]).not.toHaveProperty("providerOptions");
  });

  it("gives up after at most five attempts on 5xx", async () => {
    setEnv({ AI_API_KEY: "sk-or-test-key" });
    mocks.streamText.mockImplementation(() => ({ output: Promise.reject(providerError(503)) }));

    await expect(runStructured("instructions", "text")).rejects.toMatchObject({ status: 503 });
    expect(mocks.streamText).toHaveBeenCalledTimes(5);
  });

  it("retries plain JSON on the same model when structured output is rejected with 400", async () => {
    setEnv({ AI_API_KEY: "sk-or-test-key" });
    const outcomes = [
      { output: Promise.reject(providerError(400)) },
      { text: Promise.resolve('```json\n{"ok":true}\n```') },
    ];
    mocks.streamText.mockImplementation(() => outcomes.shift());

    await expect(runStructured("instructions", "text")).resolves.toEqual({ ok: true });
    expect(mocks.streamText).toHaveBeenCalledTimes(2);
    expect(mocks.chat.mock.calls.map(([model]) => model)).toEqual([
      OPENROUTER_FREE_MODELS[0],
      OPENROUTER_FREE_MODELS[0],
    ]);
    expect(mocks.streamText.mock.calls[1]?.[0]).not.toHaveProperty("output");
  });

  it("falls back to the next model when plain-JSON retry also fails", async () => {
    setEnv({ AI_API_KEY: "sk-or-test-key" });
    const outcomes = [
      { output: Promise.reject(providerError(400)) },
      { text: Promise.reject(providerError(429)) },
      { output: Promise.resolve({ ok: true }) },
    ];
    mocks.streamText.mockImplementation(() => outcomes.shift());

    await expect(runStructured("instructions", "text")).resolves.toEqual({ ok: true });
    expect(mocks.chat.mock.calls.map(([model]) => model)).toEqual([
      OPENROUTER_FREE_MODELS[0],
      OPENROUTER_FREE_MODELS[0],
      OPENROUTER_FREE_MODELS[1],
    ]);
  });

  it("does not fall back on non-retryable errors", async () => {
    setEnv({ AI_API_KEY: "sk-or-test-key" });
    mocks.streamText.mockReturnValue({ output: Promise.reject(providerError(403)) });

    await expect(runStructured("instructions", "text")).rejects.toMatchObject({
      status: 403,
      message: "Poskytovatel AI odmítl přístup.",
    });
    expect(mocks.streamText).toHaveBeenCalledTimes(1);
  });

  it("does not fall back when AI_MODEL is explicit", async () => {
    setEnv({ AI_API_KEY: "sk-or-test-key", AI_MODEL: "a/b:free" });
    mocks.streamText.mockReturnValue({ output: Promise.reject(providerError(429)) });

    await expect(runStructured("instructions", "text")).rejects.toMatchObject({ status: 429 });
    expect(mocks.chat).toHaveBeenCalledTimes(1);
    expect(mocks.chat).toHaveBeenCalledWith("a/b:free");
  });

  it("does not fall back after an abort", async () => {
    setEnv({ AI_API_KEY: "sk-or-test-key" });
    const controller = new AbortController();
    controller.abort();
    mocks.streamText.mockReturnValue({ output: Promise.reject(providerError(429)) });

    await expect(runStructured("instructions", "text", controller.signal)).rejects.toMatchObject({
      status: 429,
    });
    expect(mocks.streamText).toHaveBeenCalledTimes(1);
  });

  it("uses responses mode with reasoning options for plain OpenAI", async () => {
    setEnv({ OPENAI_API_KEY: "sk-test-key", AI_MODEL: "gpt-test" });
    mocks.streamText.mockReturnValue({ output: Promise.resolve({ ok: true }) });

    await expect(runStructured("instructions", "text")).resolves.toEqual({ ok: true });

    expect(mocks.createOpenAI).toHaveBeenCalledWith({ apiKey: "sk-test-key" });
    expect(mocks.responses).toHaveBeenCalledWith("gpt-test");
    expect(mocks.chat).not.toHaveBeenCalled();
    expect(mocks.streamText.mock.calls[0]?.[0]).toMatchObject({
      providerOptions: { openai: { reasoningEffort: "low", store: false } },
    });
  });
});
