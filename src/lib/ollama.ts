import { parseOllamaNdjsonLine } from './ideaParser';
import { streamOpenRouterClient } from './openrouter';
import type { ModelSettings, ProviderMode } from '../types/ideation';

export interface GenerateRequestPayload {
  model: string;
  openrouterModel: string;
  prompt: string;
  endpoint: string;
  temperature: number;
  providerMode: ProviderMode;
  timeoutMs: number;
}

export interface StreamGenerateResult {
  rawResponse: string;
  providerUsed: 'ollama' | 'openrouter' | 'gemini-fallback';
  durationMs: number;
}

export interface StreamGenerateCallbacks {
  onToken?: (token: string, accumulated: string) => void;
  signal?: AbortSignal;
  sessionOpenRouterKey?: string | null;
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

async function readNdjsonStream(
  body: ReadableStream<Uint8Array>,
  onToken?: (token: string, accumulated: string) => void,
): Promise<string> {
  const reader = body.getReader();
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
        onToken?.(chunk.response, accumulated);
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
      onToken?.(tailChunk.response, accumulated);
    }
  }

  return accumulated;
}

async function streamDirectClientFallback(
  prompt: string,
  settings: ModelSettings,
  callbacks: StreamGenerateCallbacks,
  startedAt: number,
): Promise<StreamGenerateResult> {
  // Static hosting (e.g., GitHub Pages) fallback: try OpenRouter if session key exists, else local Ollama directly
  if (
    (settings.providerMode === 'openrouter' || settings.providerMode === 'auto') &&
    callbacks.sessionOpenRouterKey
  ) {
    const rawResponse = await streamOpenRouterClient({
      apiKey: callbacks.sessionOpenRouterKey,
      model: settings.openrouterModel,
      prompt,
      temperature: settings.temperature,
      signal: callbacks.signal,
      onToken: callbacks.onToken,
    });
    return {
      rawResponse,
      providerUsed: 'openrouter',
      durationMs: Date.now() - startedAt,
    };
  }

  if (settings.providerMode === 'openrouter') {
    throw new Error(
      'OpenRouter requires OPENROUTER_API_KEY configured on the server or loaded via Settings > Local Folder Scan.',
    );
  }

  const cleanEndpoint = settings.endpoint.replace(/\/+$/, '');
  const ollamaRes = await fetch(`${cleanEndpoint}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: settings.model,
      prompt,
      stream: true,
      options: { temperature: settings.temperature },
    }),
    signal: callbacks.signal,
  });

  if (!ollamaRes.ok || !ollamaRes.body) {
    throw new Error(
      `Direct connection to local Ollama (${cleanEndpoint}) failed. Ensure Ollama is running with OLLAMA_ORIGINS="*" or load a project .env with OPENROUTER_API_KEY in Settings.`,
    );
  }

  const rawResponse = await readNdjsonStream(ollamaRes.body, callbacks.onToken);
  return {
    rawResponse,
    providerUsed: 'ollama',
    durationMs: Date.now() - startedAt,
  };
}

export async function streamGenerateIdeas(
  prompt: string,
  settings: ModelSettings,
  callbacks: StreamGenerateCallbacks = {},
): Promise<StreamGenerateResult> {
  const startedAt = Date.now();
  const payload: GenerateRequestPayload = {
    model: settings.model,
    openrouterModel: settings.openrouterModel,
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
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (callbacks.sessionOpenRouterKey) {
        headers['X-OpenRouter-Key'] = callbacks.sessionOpenRouterKey;
      }

      const response = await fetch('/api/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...payload,
          stream: true,
        }),
        signal: controller.signal,
      });

      // Static deployment (e.g. GitHub Pages) has no /api/generate route
      if (response.status === 404 || response.status === 405) {
        clearTimeout(timeoutId);
        callbacks.signal?.removeEventListener('abort', onExternalAbort);
        return await streamDirectClientFallback(prompt, settings, callbacks, startedAt);
      }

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
      const providerUsed: StreamGenerateResult['providerUsed'] =
        headerProvider === 'ollama'
          ? 'ollama'
          : headerProvider === 'openrouter'
            ? 'openrouter'
            : 'gemini-fallback';

      const accumulated = await readNdjsonStream(response.body, callbacks.onToken);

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
  openrouterConfigured: boolean;
  staticHost: boolean;
}> {
  const params = new URLSearchParams({ endpoint });
  try {
    const response = await fetch(`/api/health?${params.toString()}`);
    if (!response.ok) {
      return {
        ollamaReachable: false,
        geminiConfigured: false,
        openrouterConfigured: false,
        staticHost: response.status === 404,
      };
    }
    const data = (await response.json()) as {
      ollamaReachable: boolean;
      geminiConfigured: boolean;
      openrouterConfigured?: boolean;
    };
    return {
      ollamaReachable: data.ollamaReachable,
      geminiConfigured: data.geminiConfigured,
      openrouterConfigured: Boolean(data.openrouterConfigured),
      staticHost: false,
    };
  } catch {
    return {
      ollamaReachable: false,
      geminiConfigured: false,
      openrouterConfigured: false,
      staticHost: true,
    };
  }
}
