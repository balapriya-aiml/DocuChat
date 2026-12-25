import { GoogleGenAI } from '@google/genai';
import { ALLOWED_MODEL_IDS, EMBEDDING_MODEL } from './config.ts';

let sharedClient: GoogleGenAI | null = null;
let lastApiKey: string | undefined;

const EMBEDDING_TIMEOUT_MS = 30_000;
const GENERATION_TIMEOUT_MS = 60_000;

export class GeminiTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiTimeoutError';
  }
}

export function isGeminiKeyConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets.'
    );
  }
  if (!sharedClient || lastApiKey !== apiKey) {
    sharedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: GENERATION_TIMEOUT_MS,
      },
    });
    lastApiKey = apiKey;
  }
  return sharedClient;
}

export function getGeminiHttpStatus(err: unknown): number {
  if (err instanceof GeminiTimeoutError) return 504;
  const raw = err instanceof Error ? err.message : String(err);
  if (/timed? ?out|ETIMEDOUT|AbortError/i.test(raw)) return 504;
  if (/RESOURCE_EXHAUSTED|\b429\b|quota/i.test(raw)) return 429;
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED|\b403\b|not configured/i.test(raw)) {
    return 502;
  }
  if (/NOT_FOUND|\b404\b/i.test(raw)) return 502;
  return 500;
}

export function formatGeminiError(err: unknown): string {
  if (err instanceof GeminiTimeoutError) {
    return err.message;
  }
  const raw = err instanceof Error ? err.message : String(err);
  if (/timed? ?out|ETIMEDOUT|AbortError/i.test(raw)) {
    return 'The request to the Gemini API timed out. Please try again in a moment.';
  }
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED|\b403\b/i.test(raw)) {
    return 'Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.';
  }
  if (/RESOURCE_EXHAUSTED|\b429\b|quota/i.test(raw)) {
    return 'Gemini API rate limit or quota exceeded. Wait a moment and try again, or check your billing plan in Settings > Secrets.';
  }
  if (/NOT_FOUND|\b404\b/i.test(raw)) {
    return `Requested Gemini model was not found (${raw}). Please select a supported model in Settings.`;
  }
  return raw || 'An unexpected Gemini API error occurred.';
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new GeminiTimeoutError(`${label} timed out after ${Math.round(timeoutMs / 1000)} seconds.`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt < maxAttempts) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      attempt += 1;
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeout = err instanceof GeminiTimeoutError || /timed? ?out|ETIMEDOUT|AbortError/i.test(msg);
      const isRetryable =
        !isTimeout && /\b429\b|RESOURCE_EXHAUSTED|\b503\b|\b500\b|UNAVAILABLE|fetch failed/i.test(msg);
      if (!isRetryable || attempt >= maxAttempts) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

/**
 * Generates one embedding vector per text chunk using Gemini Embedding API (`gemini-embedding-2`).
 * Calls embedContent per chunk with bounded concurrency because `gemini-embedding-2` combines
 * array entries passed in a single `contents` call into one multimodal embedding.
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const ai = getGeminiClient();
  const concurrency = 4;
  const results: number[][] = new Array(texts.length);

  for (let i = 0; i < texts.length; i += concurrency) {
    const slice = texts.slice(i, i + concurrency);
    await Promise.all(
      slice.map(async (text, offset) => {
        const response = await withRetry(() =>
          withTimeout(
            ai.models.embedContent({
              model: EMBEDDING_MODEL,
              contents: text,
            }),
            EMBEDDING_TIMEOUT_MS,
            'Gemini embedding request'
          )
        );
        const values = response.embeddings?.[0]?.values;
        if (!Array.isArray(values) || values.length === 0) {
          throw new Error('Received an empty embedding vector from the Gemini Embedding API.');
        }
        results[i + offset] = values;
      })
    );
  }

  return results;
}

export async function generateSingleEmbedding(text: string): Promise<number[]> {
  const vectors = await generateEmbeddings([text]);
  if (!vectors[0]) {
    throw new Error('Failed to generate query embedding.');
  }
  return vectors[0];
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function generateGroundedAnswer(params: {
  model: string;
  systemInstruction: string;
  prompt: string;
}): Promise<string> {
  const ai = getGeminiClient();
  const model = ALLOWED_MODEL_IDS.has(params.model) ? params.model : 'gemini-helium';

  const interaction = await withRetry(() =>
    withTimeout(
      ai.interactions.create({
        model,
        system_instruction: params.systemInstruction,
        input: params.prompt,
        store: false,
      }),
      GENERATION_TIMEOUT_MS,
      'Gemini answer generation'
    )
  );

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The Gemini model returned an empty response.');
  }
  return text;
}
