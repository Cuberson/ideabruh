import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const PORT = 3000;
const DEFAULT_OLLAMA_ENDPOINT = process.env.OLLAMA_URL || 'http://localhost:11434';
const DEFAULT_MODEL = 'llama3.1:8b-instruct-q4_K_M';
const ENABLE_PRO_TIER = process.env.ENABLE_PRO_TIER === 'true';

interface GenerateBody {
  model?: string;
  prompt?: string;
  endpoint?: string;
  temperature?: number;
  providerMode?: 'auto' | 'ollama-only';
  timeoutMs?: number;
}

function normalizeOllamaUrl(endpoint?: string): string {
  const candidate = (endpoint || DEFAULT_OLLAMA_ENDPOINT).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return DEFAULT_OLLAMA_ENDPOINT;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_OLLAMA_ENDPOINT;
  }
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractReadableErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? 'Unknown error');
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed.error === 'string') {
      return extractReadableErrorMessage(parsed.error);
    }
    if (parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
      return extractReadableErrorMessage(parsed.error.message);
    }
    if (typeof parsed.message === 'string') {
      return parsed.message;
    }
  } catch {
    // Raw text is not JSON
  }
  return raw;
}

async function fetchOllamaWithRetry(
  ollamaUrl: string,
  payload: Record<string, unknown>,
  timeoutMs: number,
  maxRetries: number,
): Promise<globalThis.Response> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${ollamaUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (response.status >= 500 && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
        continue;
      }

      return response;
    } catch (error) {
      clearTimeout(timer);
      lastError = error;

      const code =
        typeof error === 'object' && error !== null && 'cause' in error
          ? String((error as { cause?: { code?: string } }).cause?.code ?? '')
          : '';

      if (code === 'ECONNREFUSED' && attempt === 0 && maxRetries === 0) {
        throw error;
      }

      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
        continue;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to connect to Ollama');
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (req: Request, res: Response) => {
    const endpoint = typeof req.query.endpoint === 'string' ? req.query.endpoint : undefined;
    const ollamaUrl = normalizeOllamaUrl(endpoint);
    let ollamaReachable = false;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const ping = await fetch(`${ollamaUrl}/api/tags`, { signal: controller.signal });
      clearTimeout(timer);
      ollamaReachable = ping.ok;
    } catch {
      ollamaReachable = false;
    }

    res.json({
      ok: true,
      ollamaReachable,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/generate', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as GenerateBody;
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : DEFAULT_MODEL;
    const ollamaUrl = normalizeOllamaUrl(body.endpoint);
    const temperature =
      typeof body.temperature === 'number' && body.temperature >= 0 && body.temperature <= 1.5
        ? body.temperature
        : 0.7;
    const providerMode = body.providerMode === 'ollama-only' ? 'ollama-only' : 'auto';
    const timeoutMs =
      typeof body.timeoutMs === 'number' && body.timeoutMs >= 5000 ? body.timeoutMs : 120_000;

    try {
      const ollamaResponse = await fetchOllamaWithRetry(
        ollamaUrl,
        {
          model,
          prompt,
          stream: true,
          options: {
            temperature,
          },
        },
        providerMode === 'auto' ? Math.min(timeoutMs, 2500) : timeoutMs,
        providerMode === 'ollama-only' ? 2 : 0,
      );

      if (ollamaResponse.ok && ollamaResponse.body) {
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-LLM-Provider', 'ollama');

        const reader = ollamaResponse.body.getReader();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              break;
            }
            if (value) {
              res.write(Buffer.from(value));
            }
          }
          res.end();
        } catch (streamErr) {
          if (!res.headersSent) {
            res.status(502).json({
              error: extractReadableErrorMessage(streamErr),
            });
          } else {
            res.end();
          }
        }
        return;
      }

      if (providerMode === 'ollama-only') {
        const text = await ollamaResponse.text();
        res.status(ollamaResponse.status || 502).json({
          error: text || `Ollama returned status ${ollamaResponse.status}.`,
        });
        return;
      }
    } catch (ollamaErr) {
      if (providerMode === 'ollama-only') {
        res.status(503).json({
          error: `Unable to reach local Ollama at ${ollamaUrl}. Start Ollama with "ollama serve" and ensure "${model}" is pulled, or switch Execution Mode to Auto in Settings.`,
          detail: extractReadableErrorMessage(ollamaErr),
        });
        return;
      }
    }

    // Fallback to server-side Gemini stream when in Auto mode and local Ollama is unreachable
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: `Local Ollama at ${ollamaUrl} is unreachable and server Gemini fallback is not configured.`,
      });
      return;
    }

    const fallbackModels: Array<{ name: string; thinkingLevel: ThinkingLevel }> = [
      { name: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
      { name: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    ];

    let lastGeminiError: unknown = null;

    for (let idx = 0; idx < fallbackModels.length; idx += 1) {
      const candidate = fallbackModels[idx];
      try {
        const stream = await ai.models.generateContentStream({
          model: candidate.name,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a crisp, pragmatic startup product strategist. Follow the exact markdown section template requested by the user without preamble.',
            thinkingConfig: {
              thinkingLevel: candidate.thinkingLevel,
            },
          },
        });

        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-LLM-Provider', 'gemini-fallback');

        for await (const chunk of stream) {
          const text = chunk.text ?? '';
          if (text) {
            const line = JSON.stringify({
              model,
              created_at: new Date().toISOString(),
              response: text,
              done: false,
            });
            res.write(`${line}\n`);
          }
        }

        const finalLine = JSON.stringify({
          model,
          created_at: new Date().toISOString(),
          response: '',
          done: true,
        });
        res.write(`${finalLine}\n`);
        res.end();
        return;
      } catch (geminiErr) {
        lastGeminiError = geminiErr;
        if (res.headersSent) {
          const errorLine = JSON.stringify({
            error: extractReadableErrorMessage(geminiErr),
            done: true,
          });
          res.write(`${errorLine}\n`);
          res.end();
          return;
        }
        if (idx < fallbackModels.length - 1) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
    }

    res.status(503).json({
      error: extractReadableErrorMessage(lastGeminiError),
    });
  });

  app.post('/api/checkout', (_req: Request, res: Response) => {
    if (!ENABLE_PRO_TIER) {
      res.status(404).json({ error: 'Pro tier Stripe checkout is disabled by feature flag.' });
      return;
    }
    res.status(501).json({
      error: 'Stripe Checkout Session test-mode scaffold ready. Configure STRIPE_SECRET_KEY to enable.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VentureForge server listening on http://localhost:${PORT}`);
  });
}

void startServer();
