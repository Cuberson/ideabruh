export const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

export interface OpenRouterParsedChunk {
  content: string;
  done: boolean;
  error?: string;
}

export function parseOpenRouterSseLine(line: string): OpenRouterParsedChunk | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith(':')) {
    return null;
  }

  if (!trimmed.startsWith('data:')) {
    return null;
  }

  const payload = trimmed.slice(5).trim();
  if (payload === '[DONE]') {
    return { content: '', done: true };
  }

  try {
    const parsed: unknown = JSON.parse(payload);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    const record = parsed as {
      error?: { message?: string };
      choices?: Array<{
        delta?: { content?: string };
        message?: { content?: string };
        finish_reason?: string | null;
      }>;
    };

    if (record.error?.message) {
      return {
        content: '',
        done: true,
        error: record.error.message,
      };
    }

    const choice = record.choices?.[0];
    const content = choice?.delta?.content ?? choice?.message?.content ?? '';
    const done = Boolean(choice?.finish_reason);

    return {
      content,
      done,
    };
  } catch {
    return null;
  }
}

export interface StreamOpenRouterOptions {
  apiKey: string;
  model: string;
  prompt: string;
  temperature: number;
  signal?: AbortSignal;
  onToken?: (token: string, accumulated: string) => void;
}

export async function streamOpenRouterClient(
  options: StreamOpenRouterOptions,
): Promise<string> {
  const response = await fetch(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${options.apiKey}`,
      'X-Title': 'VentureForge',
    },
    body: JSON.stringify({
      model: options.model,
      stream: true,
      temperature: options.temperature,
      messages: [
        {
          role: 'system',
          content:
            'You are a crisp, pragmatic startup product strategist. Follow the exact markdown section template requested by the user without preamble.',
        },
        {
          role: 'user',
          content: options.prompt,
        },
      ],
    }),
    signal: options.signal,
  });

  if (!response.ok) {
    let message = `OpenRouter request failed (${response.status}).`;
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      if (errBody.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Ignore non-JSON errors
    }
    throw new Error(message);
  }

  if (!response.body) {
    throw new Error('OpenRouter response stream unavailable.');
  }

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
      const chunk = parseOpenRouterSseLine(line);
      if (!chunk) {
        continue;
      }
      if (chunk.error) {
        throw new Error(chunk.error);
      }
      if (chunk.content) {
        accumulated += chunk.content;
        options.onToken?.(chunk.content, accumulated);
      }
    }
  }

  return accumulated;
}
