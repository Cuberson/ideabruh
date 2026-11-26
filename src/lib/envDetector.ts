import type {
  DetectedApiKey,
  DetectedProgram,
  EnvironmentScanResult,
} from '../types/ideation';

export interface ParsedDotEnvKeys {
  detectedProviders: Array<DetectedApiKey['provider']>;
  openrouterKey: string | null;
}

const KNOWN_KEY_NAMES: Array<{
  envName: string;
  provider: DetectedApiKey['provider'];
}> = [
  { envName: 'OPENROUTER_API_KEY', provider: 'openrouter' },
  { envName: 'GEMINI_API_KEY', provider: 'gemini' },
  { envName: 'OPENAI_API_KEY', provider: 'openai' },
  { envName: 'ANTHROPIC_API_KEY', provider: 'anthropic' },
];

const PLACEHOLDER_TOKENS = new Set([
  'MY_GEMINI_API_KEY',
  'MY_OPENROUTER_API_KEY',
  'YOUR_API_KEY',
  'CHANGEME',
  'REPLACE_ME',
]);

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function parseDotEnvKeys(content: string): ParsedDotEnvKeys {
  const detectedProviders: Array<DetectedApiKey['provider']> = [];
  let openrouterKey: string | null = null;

  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim().replace(/^export\s+/, '');
    const value = stripWrappingQuotes(line.slice(eqIndex + 1));
    if (!value || PLACEHOLDER_TOKENS.has(value)) {
      continue;
    }

    const matched = KNOWN_KEY_NAMES.find((item) => item.envName === key);
    if (matched) {
      if (!detectedProviders.includes(matched.provider)) {
        detectedProviders.push(matched.provider);
      }
      if (matched.provider === 'openrouter') {
        openrouterKey = value;
      }
    }
  }

  return { detectedProviders, openrouterKey };
}

export function isModelArtifactFilename(filename: string): boolean {
  const lower = filename.toLowerCase();
  return (
    lower.endsWith('.gguf') ||
    lower.endsWith('.safetensors') ||
    lower.endsWith('.bin') ||
    lower === 'modelfile'
  );
}

async function fetchJsonWithTimeout(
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

export async function probeBrowserLocalRuntimes(
  ollamaEndpoint = 'http://localhost:11434',
): Promise<DetectedProgram[]> {
  const cleanOllama = ollamaEndpoint.replace(/\/+$/, '');
  const results: DetectedProgram[] = [];

  // 1. Ollama (/api/tags)
  const ollamaJson = (await fetchJsonWithTimeout(`${cleanOllama}/api/tags`)) as {
    models?: Array<{ name?: string; model?: string }>;
  } | null;
  const ollamaModels = Array.isArray(ollamaJson?.models)
    ? ollamaJson.models
        .map((m) => m.name ?? m.model ?? '')
        .filter((name): name is string => Boolean(name))
    : [];

  results.push({
    id: 'ollama',
    name: 'Ollama',
    installed: Boolean(ollamaJson),
    running: Boolean(ollamaJson),
    endpoint: cleanOllama,
    models: ollamaModels,
    source: 'runtime',
  });

  // 2. LM Studio (http://localhost:1234/v1/models)
  const lmsJson = (await fetchJsonWithTimeout('http://localhost:1234/v1/models')) as {
    data?: Array<{ id?: string }>;
  } | null;
  const lmsModels = Array.isArray(lmsJson?.data)
    ? lmsJson.data
        .map((m) => m.id ?? '')
        .filter((id): id is string => Boolean(id))
    : [];

  results.push({
    id: 'lm-studio',
    name: 'LM Studio',
    installed: Boolean(lmsJson),
    running: Boolean(lmsJson),
    endpoint: 'http://localhost:1234',
    models: lmsModels,
    source: 'runtime',
  });

  // 3. LocalAI / llama.cpp OpenAI-compatible server (http://localhost:8080/v1/models)
  const localAiJson = (await fetchJsonWithTimeout('http://localhost:8080/v1/models')) as {
    data?: Array<{ id?: string }>;
  } | null;
  const localAiModels = Array.isArray(localAiJson?.data)
    ? localAiJson.data
        .map((m) => m.id ?? '')
        .filter((id): id is string => Boolean(id))
    : [];

  results.push({
    id: 'localai',
    name: 'LocalAI / llama.cpp Server',
    installed: Boolean(localAiJson),
    running: Boolean(localAiJson),
    endpoint: 'http://localhost:8080',
    models: localAiModels,
    source: 'runtime',
  });

  return results;
}

export async function runEnvironmentScan(
  ollamaEndpoint: string,
): Promise<EnvironmentScanResult> {
  const params = new URLSearchParams({ endpoint: ollamaEndpoint });
  let serverResult: EnvironmentScanResult | null = null;

  try {
    const response = await fetch(`/api/detect?${params.toString()}`);
    if (response.ok) {
      serverResult = (await response.json()) as EnvironmentScanResult;
    }
  } catch {
    serverResult = null;
  }

  if (serverResult) {
    return serverResult;
  }

  const browserPrograms = await probeBrowserLocalRuntimes(ollamaEndpoint);

  return {
    scannedAt: new Date().toISOString(),
    backendAvailable: false,
    programs: browserPrograms,
    apiKeys: KNOWN_KEY_NAMES.map((item) => ({
      provider: item.provider,
      envName: item.envName,
      detected: false,
      source: 'none',
    })),
    localModelFiles: [],
  };
}

export interface FolderScanOutput {
  detectedProviders: Array<DetectedApiKey['provider']>;
  openrouterKey: string | null;
  localModelFiles: string[];
}

export async function scanSelectedFiles(files: FileList | File[]): Promise<FolderScanOutput> {
  const fileArray = Array.from(files);
  const detectedProviders = new Set<DetectedApiKey['provider']>();
  const localModelFiles: string[] = [];
  let openrouterKey: string | null = null;

  for (const file of fileArray) {
    const name = file.name.toLowerCase();
    if (isModelArtifactFilename(file.name)) {
      localModelFiles.push(file.webkitRelativePath || file.name);
      continue;
    }

    if (
      (name === '.env' ||
        name === '.env.local' ||
        name === '.env.development' ||
        name === '.env.production') &&
      file.size <= 128 * 1024
    ) {
      const content = await file.text();
      const parsed = parseDotEnvKeys(content);
      for (const provider of parsed.detectedProviders) {
        detectedProviders.add(provider);
      }
      if (parsed.openrouterKey) {
        openrouterKey = parsed.openrouterKey;
      }
    }
  }

  return {
    detectedProviders: Array.from(detectedProviders),
    openrouterKey,
    localModelFiles: localModelFiles.slice(0, 50),
  };
}

interface DirectoryEntryHandle {
  kind: 'file' | 'directory';
  name: string;
  getFile?: () => Promise<File>;
  values?: () => AsyncIterable<DirectoryEntryHandle>;
}

export async function scanDirectoryPicker(): Promise<FolderScanOutput | null> {
  const picker = (
    window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<DirectoryEntryHandle>;
    }
  ).showDirectoryPicker;

  if (typeof picker !== 'function') {
    return null;
  }

  const rootHandle = await picker({ mode: 'read' });
  const collectedFiles: File[] = [];

  async function walk(handle: DirectoryEntryHandle, depth: number): Promise<void> {
    if (depth > 2 || !handle.values) {
      return;
    }
    for await (const entry of handle.values()) {
      if (entry.kind === 'file' && entry.getFile) {
        const lower = entry.name.toLowerCase();
        if (
          lower.startsWith('.env') ||
          isModelArtifactFilename(entry.name)
        ) {
          collectedFiles.push(await entry.getFile());
        }
      } else if (
        entry.kind === 'directory' &&
        !entry.name.startsWith('node_modules') &&
        !entry.name.startsWith('.git')
      ) {
        await walk(entry, depth + 1);
      }
    }
  }

  await walk(rootHandle, 0);
  return await scanSelectedFiles(collectedFiles);
}
