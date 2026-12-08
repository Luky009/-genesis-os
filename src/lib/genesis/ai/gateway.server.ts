import { createOpenAI } from '@ai-sdk/openai';
import { Output, jsonSchema, streamText } from 'ai';
import { outputJsonSchema, type IntelligenceOutput } from '../intelligence';

const AI_API_MODE = process.env['AI_API_MODE']?.trim().toLowerCase() || 'responses';
export const INTELLIGENCE_MODEL = process.env['AI_MODEL']?.trim() || 'unconfigured';

export class GatewayError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** OpenAI-compatible provider call, consumed server-side into the strict Genesis output schema. */
export async function runStructured<T = IntelligenceOutput>(
  instructions: string,
  userText: string,
  signal?: AbortSignal,
  schema: object = outputJsonSchema,
): Promise<T> {
  const apiKey = process.env['AI_API_KEY']?.trim() || process.env['OPENAI_API_KEY']?.trim();
  const modelName = process.env['AI_MODEL']?.trim();
  const baseURL = process.env['AI_BASE_URL']?.trim();
  if (!apiKey || !modelName) {
    throw new GatewayError(503, 'AI není nakonfigurována. Nastavte AI_API_KEY a AI_MODEL na serveru.');
  }
  if (AI_API_MODE !== 'responses' && AI_API_MODE !== 'chat') {
    throw new GatewayError(500, 'Neplatný režim AI_API_MODE. Použijte responses nebo chat.');
  }

  const headers: Record<string, string> = {};
  const referer = process.env['AI_HTTP_REFERER']?.trim();
  const appName = process.env['AI_APP_NAME']?.trim();
  if (referer) headers['HTTP-Referer'] = referer;
  if (appName) headers['X-Title'] = appName;

  const provider = createOpenAI({
    ...(baseURL ? { baseURL } : {}),
    apiKey,
    ...(Object.keys(headers).length ? { headers } : {}),
  });
  const model = AI_API_MODE === 'chat' ? provider.chat(modelName) : provider.responses(modelName);
  let failure: unknown;
  const result = streamText({
    model,
    system: instructions,
    messages: [{ role: 'user', content: userText }],
    output: Output.object({ schema: jsonSchema<T>(schema as never) }),
    maxRetries: 0,
    ...(signal ? { abortSignal: signal } : {}),
    onError: ({ error }) => {
      failure = error;
    },
    ...(AI_API_MODE === 'responses'
      ? {
          providerOptions: {
            openai: {
              forceReasoning: true,
              reasoningEffort: 'low',
              reasoningSummary: 'auto',
              store: false,
              include: ['reasoning.encrypted_content'],
            },
          },
        }
      : {}),
  });

  try {
    return (await result.output) as T;
  } catch (error) {
    const err = (failure ?? error) as { statusCode?: number; message?: string };
    const status = err.statusCode ?? 500;
    const message =
      status === 402
        ? 'Poskytovatel AI odmítl požadavek kvůli kvótě nebo fakturaci.'
        : status === 429
          ? 'AI je momentálně přetížená, zkuste to za chvíli.'
          : status === 403
            ? 'Poskytovatel AI odmítl přístup.'
            : 'AI analýzu se nepodařilo dokončit.';
    console.error('intelligence provider error', status, err.message);
    throw new GatewayError(status, message);
  }
}
