import { createOpenAI } from '@ai-sdk/openai';
import { Output, jsonSchema, streamText } from 'ai';
import { outputJsonSchema, type IntelligenceOutput } from '../intelligence';

export const INTELLIGENCE_MODEL = process.env['GENESIS_AI_MODEL'] || 'gpt-4.1-mini';

export class GatewayError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * Provider-neutral structured AI call.
 * The OpenAI-compatible provider can be replaced without changing Genesis domain logic.
 * Credentials are read only on the server and are never exposed to browser code.
 */
export async function runStructured<T = IntelligenceOutput>(
  instructions: string,
  userText: string,
  signal?: AbortSignal,
  schema: object = outputJsonSchema,
): Promise<T> {
  const apiKey = process.env['OPENAI_API_KEY'];
  if (!apiKey) {
    throw new GatewayError(503, 'AI není nakonfigurována. Na serveru chybí OPENAI_API_KEY.');
  }

  const provider = createOpenAI({ apiKey });
  let failure: unknown;
  const result = streamText({
    model: provider.responses(INTELLIGENCE_MODEL),
    system: instructions,
    messages: [{ role: 'user', content: userText }],
    output: Output.object({ schema: jsonSchema<T>(schema as never) }),
    maxRetries: 0,
    ...(signal ? { abortSignal: signal } : {}),
    onError: ({ error }) => {
      failure = error;
    },
    providerOptions: {
      openai: {
        store: false,
      },
    },
  });

  try {
    return (await result.output) as T;
  } catch (error) {
    const err = (failure ?? error) as { statusCode?: number; message?: string };
    const status = err.statusCode ?? 500;
    const message =
      status === 401 || status === 403
        ? 'AI poskytovatel odmítl přístup. Zkontrolujte serverový API klíč.'
        : status === 429
          ? 'AI poskytovatel je momentálně přetížený nebo je překročen limit.'
          : 'AI analýzu se nepodařilo dokončit.';
    console.error('Genesis AI provider error', status, err.message);
    throw new GatewayError(status, message);
  }
}
