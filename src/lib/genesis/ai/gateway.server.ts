import { createOpenAI } from '@ai-sdk/openai';
import { Output, jsonSchema, streamText } from 'ai';
import { createLovableAiGatewayRunIdFetch } from './run-id.server';
import { outputJsonSchema, type IntelligenceOutput } from '../intelligence';

export const INTELLIGENCE_MODEL = 'openai/gpt-6.1-sol';
export class GatewayError extends Error { constructor(public status: number, message: string) { super(message); } }

/** One streamed Responses call through Lovable AI Gateway, consumed server-side into the strict schema. */
export async function runStructured<T = IntelligenceOutput>(instructions: string, userText: string, signal?: AbortSignal, schema: object = outputJsonSchema): Promise<T> {
  const apiKey = process.env['LOVABLE_API_KEY'];
  if (!apiKey) throw new GatewayError(401, 'AI není na serveru nakonfigurována.');
  const runIdFetch = createLovableAiGatewayRunIdFetch();
  const provider = createOpenAI({ baseURL: 'https://ai.gateway.lovable.dev/v1', apiKey, headers: { 'Lovable-API-Key': apiKey, 'X-Lovable-AIG-SDK': 'vercel-ai-sdk' }, fetch: runIdFetch.fetch });
  let failure: unknown;
  const result = streamText({
    model: provider.responses(INTELLIGENCE_MODEL),
    system: instructions,
    messages: [{ role: 'user', content: userText }],
    output: Output.object({ schema: jsonSchema<T>(schema as never) }),
    maxRetries: 0,
    ...(signal ? { abortSignal: signal } : {}),
    onError: ({ error }) => { failure = error; },
    providerOptions: { openai: { forceReasoning: true, reasoningEffort: 'low', reasoningSummary: 'auto', store: false, include: ['reasoning.encrypted_content'] } },
  });
  try { return await result.output as T; }
  catch (e) {
    const err = (failure ?? e) as { statusCode?: number; message?: string };
    const status = err.statusCode ?? 500;
    const msg = status === 402 ? 'Došly AI kredity pracovního prostoru (Nastavení → Plans & credits).' : status === 429 ? 'AI je momentálně přetížená, zkuste to za chvíli.' : status === 403 ? 'Přístup k AI byl odmítnut.' : 'AI analýzu se nepodařilo dokončit.';
    console.error('intelligence gateway error', status, err.message);
    throw new GatewayError(status, msg);
  }
}