import { parseOllamaNdjsonLine } from './ideaParser';
import type { ModelSettings, ProviderMode } from '../types/ideation';

export interface GenerateRequestPayload {
  model: string;
  prompt: string;
  endpoint: string;
  temperature: number;
  providerMode: ProviderMode;
  timeoutMs: number;
}

export interface StreamGenerateResult {
  rawResponse: string;
  providerUsed: 'ollama' | 'gemini-fallback';
  durationMs: number;
}

export interface StreamGenerateCallbacks {
  onToken?: (token: string, accumulated: string) => void;
  signal?: AbortSignal;
}

const MAX_RETRIES = 2;
const BASE_BACKOFF_MS = 600;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Request aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Request aborted', 'AbortError'));
      },
      { once: true },
    );
  });
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 504;
}

export async function streamGenerateIdeas(
  prompt: string,
  settings: ModelSettings,
  callbacks: StreamGenerateCallbacks = {},
): Promise<StreamGenerateResult> {
  const startedAt = Date.now();
  const payload: GenerateRequestPayload = {
    model: settings.model,
    prompt,
    endpoint: settings.endpoint,
    temperature: settings.temperature,
    providerMode: settings.providerMode,
    timeoutMs: settings.timeoutMs,
  };

  let lastError: Error = new Error('Idea generation failed.');

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), settings.timeoutMs);

    const onExternalAbort = () => controller.abort();
    callbacks.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...payload,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorDetail = `Generation request failed (${response.status}).`;
        try {
          const body = (await response.json()) as { error?: string };
          if (body.error) {
            errorDetail = body.error;
          }
        } catch {
          // Ignore non-JSON error bodies
        }

        if (isRetryableStatus(response.status) && attempt < MAX_RETRIES) {
          lastError = new Error(errorDetail);
          clearTimeout(timeoutId);
          callbacks.signal?.removeEventListener('abort', onExternalAbort);
          await sleep(BASE_BACKOFF_MS * Math.pow(2, attempt), callbacks.signal);
          continue;
        }

        throw new Error(errorDetail);
      }

      if (!response.body) {
        throw new Error('Streaming response body was unavailable.');
      }

      const headerProvider = response.headers.get('X-LLM-Provider');
      const providerUsed: 'ollama' | 'gemini-fallback' =
        headerProvider === 'ollama' ? 'ollama' : 'gemini-fallback';

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const chunk = parseOllamaNdjsonLine(line);
          if (!chunk) {
            continue;
          }
          if (chunk.error) {
            throw new Error(chunk.error);
          }
          if (chunk.response) {
            accumulated += chunk.response;
            callbacks.onToken?.(chunk.response, accumulated);
          }
        }
      }

      if (buffer.trim()) {
        const tailChunk = parseOllamaNdjsonLine(buffer);
        if (tailChunk?.error) {
          throw new Error(tailChunk.error);
        }
        if (tailChunk?.response) {
          accumulated += tailChunk.response;
          callbacks.onToken?.(tailChunk.response, accumulated);
        }
      }

      clearTimeout(timeoutId);
      callbacks.signal?.removeEventListener('abort', onExternalAbort);

      return {
        rawResponse: accumulated,
        providerUsed,
        durationMs: Date.now() - startedAt,
      };
    } catch (err) {
      clearTimeout(timeoutId);
      callbacks.signal?.removeEventListener('abort', onExternalAbort);

      if (err instanceof DOMException && err.name === 'AbortError') {
        if (callbacks.signal?.aborted) {
          throw new Error('Generation cancelled.');
        }
        lastError = new Error(`Generation timed out after ${Math.round(settings.timeoutMs / 1000)}s.`);
      } else {
        lastError = err instanceof Error ? err : new Error('Unexpected streaming error.');
      }

      const isNetworkError =
        lastError.message.includes('fetch') || lastError.message.includes('network');
      if (isNetworkError && attempt < MAX_RETRIES && !callbacks.signal?.aborted) {
        await sleep(BASE_BACKOFF_MS * Math.pow(2, attempt), callbacks.signal);
        continue;
      }

      throw lastError;
    }
  }

  throw lastError;
}

export async function checkBackendHealth(endpoint: string): Promise<{
  ollamaReachable: boolean;
  geminiConfigured: boolean;
}> {
  const params = new URLSearchParams({ endpoint });
  const response = await fetch(`/api/health?${params.toString()}`);
  if (!response.ok) {
    return { ollamaReachable: false, geminiConfigured: false };
  }
  return (await response.json()) as {
    ollamaReachable: boolean;
    geminiConfigured: boolean;
  };
}
