import 'dotenv/config';
import { execFile } from 'child_process';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { OPENROUTER_API_URL, parseOpenRouterSseLine } from './src/lib/openrouter';

const execFileAsync = promisify(execFile);

const PORT = 3000;
const DEFAULT_OLLAMA_ENDPOINT = process.env.OLLAMA_URL || 'http://localhost:11434';
const DEFAULT_MODEL = 'llama3.1:8b-instruct-q4_K_M';
const DEFAULT_OPENROUTER_MODEL = 'meta-llama/llama-3.1-8b-instruct:free';
const ENABLE_PRO_TIER = process.env.ENABLE_PRO_TIER === 'true';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

interface GenerateBody {
  model?: string;
  openrouterModel?: string;
  prompt?: string;
  endpoint?: string;
  temperature?: number;
  providerMode?: 'auto' | 'ollama-only' | 'openrouter';
  timeoutMs?: number;
}

function normalizeLoopbackUrl(endpoint?: string): string {
  const candidate = (endpoint || DEFAULT_OLLAMA_ENDPOINT).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return DEFAULT_OLLAMA_ENDPOINT;
    }
    const configuredOrigin = (() => {
      try {
        return new URL(DEFAULT_OLLAMA_ENDPOINT).origin;
      } catch {
        return 'http://localhost:11434';
      }
    })();

    if (
      LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase()) ||
      parsed.origin === configuredOrigin
    ) {
      return parsed.origin;
    }
    return DEFAULT_OLLAMA_ENDPOINT;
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

async function checkBinaryInstalled(binaryName: 'ollama' | 'lms' | 'llama-server'): Promise<boolean> {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    await execFileAsync(cmd, [binaryName], { timeout: 1000 });
    return true;
  } catch {
    return false;
  }
}

async function probeLocalEndpoint(
  url: string,
  timeoutMs = 1500,
): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as unknown;
  } catch {
    clearTimeout(timer);
    return null;
  }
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

async function streamOpenRouterToResponse(
  res: Response,
  apiKey: string,
  model: string,
  prompt: string,
  temperature: number,
  timeoutMs: number,
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstream = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'X-Title': 'VentureForge',
      },
      body: JSON.stringify({
        model,
        stream: true,
        temperature,
        messages: [
          {
            role: 'system',
            content:
              'You are a crisp, pragmatic startup product strategist. Follow the exact markdown section template requested by the user without preamble.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!upstream.ok || !upstream.body) {
      const errText = await upstream.text();
      throw new Error(extractReadableErrorMessage(errText || `OpenRouter status ${upstream.status}`));
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-LLM-Provider', 'openrouter');

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const parsed = parseOpenRouterSseLine(line);
        if (!parsed) {
          continue;
        }
        if (parsed.error) {
          throw new Error(parsed.error);
        }
        if (parsed.content) {
          res.write(
            `${JSON.stringify({
              model,
              created_at: new Date().toISOString(),
              response: parsed.content,
              done: false,
            })}\n`,
          );
        }
      }
    }

    res.write(
      `${JSON.stringify({
        model,
        created_at: new Date().toISOString(),
        response: '',
        done: true,
      })}\n`,
    );
    res.end();
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (req: Request, res: Response) => {
    const endpoint = typeof req.query.endpoint === 'string' ? req.query.endpoint : undefined;
    const ollamaUrl = normalizeLoopbackUrl(endpoint);
    const tags = await probeLocalEndpoint(`${ollamaUrl}/api/tags`, 1200);

    res.json({
      ok: true,
      ollamaReachable: Boolean(tags),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      openrouterConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    });
  });

  app.get('/api/detect', async (req: Request, res: Response) => {
    const endpoint = typeof req.query.endpoint === 'string' ? req.query.endpoint : undefined;
    const ollamaUrl = normalizeLoopbackUrl(endpoint);

    const [
      ollamaBin,
      lmsBin,
      llamaBin,
      ollamaTags,
      lmsModelsJson,
      localAiModelsJson,
    ] = await Promise.all([
      checkBinaryInstalled('ollama'),
      checkBinaryInstalled('lms'),
      checkBinaryInstalled('llama-server'),
      probeLocalEndpoint(`${ollamaUrl}/api/tags`, 1200),
      probeLocalEndpoint('http://localhost:1234/v1/models', 1200),
      probeLocalEndpoint('http://localhost:8080/v1/models', 1200),
    ]);

    const ollamaModels = Array.isArray(
      (ollamaTags as { models?: Array<{ name?: string; model?: string }> } | null)?.models,
    )
      ? ((ollamaTags as { models: Array<{ name?: string; model?: string }> }).models
          .map((m) => m.name ?? m.model ?? '')
          .filter((n): n is string => Boolean(n)))
      : [];

    const lmsModels = Array.isArray(
      (lmsModelsJson as { data?: Array<{ id?: string }> } | null)?.data,
    )
      ? ((lmsModelsJson as { data: Array<{ id?: string }> }).data
          .map((m) => m.id ?? '')
          .filter((n): n is string => Boolean(n)))
      : [];

    const localAiModels = Array.isArray(
      (localAiModelsJson as { data?: Array<{ id?: string }> } | null)?.data,
    )
      ? ((localAiModelsJson as { data: Array<{ id?: string }> }).data
          .map((m) => m.id ?? '')
          .filter((n): n is string => Boolean(n)))
      : [];

    res.json({
      scannedAt: new Date().toISOString(),
      backendAvailable: true,
      programs: [
        {
          id: 'ollama',
          name: 'Ollama',
          installed: ollamaBin || Boolean(ollamaTags),
          running: Boolean(ollamaTags),
          endpoint: ollamaUrl,
          models: ollamaModels,
          source: ollamaTags ? 'runtime' : 'cli',
        },
        {
          id: 'lm-studio',
          name: 'LM Studio',
          installed: lmsBin || Boolean(lmsModelsJson),
          running: Boolean(lmsModelsJson),
          endpoint: 'http://localhost:1234',
          models: lmsModels,
          source: lmsModelsJson ? 'runtime' : 'cli',
        },
        {
          id: 'localai',
          name: 'LocalAI / llama.cpp Server',
          installed: llamaBin || Boolean(localAiModelsJson),
          running: Boolean(localAiModelsJson),
          endpoint: 'http://localhost:8080',
          models: localAiModels,
          source: localAiModelsJson ? 'runtime' : 'cli',
        },
      ],
      apiKeys: [
        {
          provider: 'openrouter',
          envName: 'OPENROUTER_API_KEY',
          detected: Boolean(process.env.OPENROUTER_API_KEY),
          source: process.env.OPENROUTER_API_KEY ? 'server-env' : 'none',
        },
        {
          provider: 'gemini',
          envName: 'GEMINI_API_KEY',
          detected: Boolean(process.env.GEMINI_API_KEY),
          source: process.env.GEMINI_API_KEY ? 'server-env' : 'none',
        },
        {
          provider: 'openai',
          envName: 'OPENAI_API_KEY',
          detected: Boolean(process.env.OPENAI_API_KEY),
          source: process.env.OPENAI_API_KEY ? 'server-env' : 'none',
        },
        {
          provider: 'anthropic',
          envName: 'ANTHROPIC_API_KEY',
          detected: Boolean(process.env.ANTHROPIC_API_KEY),
          source: process.env.ANTHROPIC_API_KEY ? 'server-env' : 'none',
        },
      ],
      localModelFiles: [],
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
    const openrouterModel =
      typeof body.openrouterModel === 'string' && body.openrouterModel.trim()
        ? body.openrouterModel.trim()
        : DEFAULT_OPENROUTER_MODEL;
    const ollamaUrl = normalizeLoopbackUrl(body.endpoint);
    const temperature =
      typeof body.temperature === 'number' && body.temperature >= 0 && body.temperature <= 1.5
        ? body.temperature
        : 0.7;
    const providerMode =
      body.providerMode === 'ollama-only'
        ? 'ollama-only'
        : body.providerMode === 'openrouter'
          ? 'openrouter'
          : 'auto';
    const timeoutMs =
      typeof body.timeoutMs === 'number' && body.timeoutMs >= 5000 ? body.timeoutMs : 120_000;

    const headerOpenRouterKey =
      typeof req.headers['x-openrouter-key'] === 'string'
        ? req.headers['x-openrouter-key'].trim()
        : '';
    const effectiveOpenRouterKey = process.env.OPENROUTER_API_KEY || headerOpenRouterKey;

    if (providerMode === 'openrouter') {
      if (!effectiveOpenRouterKey) {
        res.status(400).json({
          error:
            'OpenRouter key not detected. Configure OPENROUTER_API_KEY in server environment secrets or grant folder access to a local .env file in Settings.',
        });
        return;
      }

      try {
        await streamOpenRouterToResponse(
          res,
          effectiveOpenRouterKey,
          openrouterModel,
          prompt,
          temperature,
          timeoutMs,
        );
      } catch (orErr) {
        const message = extractReadableErrorMessage(orErr);
        if (!res.headersSent) {
          res.status(502).json({ error: message });
        } else {
          res.write(`${JSON.stringify({ error: message, done: true })}\n`);
          res.end();
        }
      }
      return;
    }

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
          error: `Unable to reach local Ollama at ${ollamaUrl}. Start Ollama with "ollama serve" and ensure "${model}" is pulled, or switch Execution Mode to Auto or OpenRouter in Settings.`,
          detail: extractReadableErrorMessage(ollamaErr),
        });
        return;
      }
    }

    // In Auto mode, if OpenRouter is configured, use OpenRouter before Gemini fallback
    if (effectiveOpenRouterKey) {
      try {
        await streamOpenRouterToResponse(
          res,
          effectiveOpenRouterKey,
          openrouterModel,
          prompt,
          temperature,
          timeoutMs,
        );
        return;
      } catch {
        // Continue to Gemini fallback if OpenRouter is unavailable
      }
    }

    // Fallback to server-side Gemini stream when in Auto mode
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: `Local Ollama at ${ollamaUrl} is unreachable and neither OpenRouter nor Gemini fallback is configured.`,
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
