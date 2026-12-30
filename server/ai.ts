import { z } from 'zod';
import { limit, Oops } from './db.js';

// If the first model is busy or has been retired, the next one answers. Change the list with GROQ_MODELS.
const models = (process.env.GROQ_MODELS ?? 'openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b').split(',').map((m) => m.trim());
const url = `${process.env.GROQ_URL ?? 'https://api.groq.com/openai/v1'}/chat/completions`;

type Message = { role: 'system' | 'user' | 'assistant'; content: string };

async function call(model: string, messages: Message[], most: number, json: boolean): Promise<string> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model, messages, max_completion_tokens: most, temperature: 0.4,
      ...(model.startsWith('openai/') ? { reasoning_effort: 'low', include_reasoning: false } : { reasoning_format: 'hidden' }),
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
  const text = (await res.json()).choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('empty answer');
  return text;
}

async function ask<T>(userId: string, messages: Message[], most: number, json: boolean, read: (text: string) => T): Promise<T> {
  if (!process.env.GROQ_API_KEY) throw new Oops(503, 'The AI is not connected yet.');
  await limit(`ai:${userId}`, 40, '1 day', 'You’ve used today’s 40 AI answers. Please come back tomorrow.');
  const until = Date.now() + 50_000;
  for (const model of models) {
    if (Date.now() > until - 5_000) break;
    try {
      return read(await call(model, messages, most, json));
    } catch (e) {
      console.error(`${model} failed:`, e instanceof Error ? e.message : e);
    }
  }
  throw new Oops(503, 'The AI is busy right now. Please try again in a minute.');
}

/** Asks for JSON and checks its shape. Anything else counts as a failure, never as an answer. */
export const askJson = <S extends z.ZodTypeAny>(userId: string, shape: S, system: string, user: string, most: number): Promise<z.output<S>> =>
  ask(userId, [{ role: 'system', content: `${system}\nAnswer with one JSON object and nothing else.` }, { role: 'user', content: user }], most, true,
    (text) => shape.parse(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))));

export const chat = (userId: string, messages: Message[]) => ask(userId, messages, 1500, false, (text) => text);
