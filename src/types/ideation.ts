export type StrategyId = 'micro-niche' | 'large-scale' | 'x-for-y';

export interface StrategyDefinition {
  id: StrategyId;
  label: string;
  shortLabel: string;
  descriptor: string;
  guidance: string;
  exampleAngle: string;
}

export interface PromptTemplate {
  id: StrategyId;
  version: number;
  label: string;
  systemDirective: string;
  promptSnippet: string;
  updatedAt: number;
}

export interface GeneratedIdea {
  id: string;
  strategyId: StrategyId | 'combined';
  strategyLabel: string;
  title: string;
  pitch: string;
  targetUser: string;
  features: string[];
  rawMarkdown: string;
}

export interface GenerationSession {
  id: string;
  createdAt: string;
  strategies: StrategyId[];
  context: string;
  prompt: string;
  rawResponse: string;
  ideas: GeneratedIdea[];
  model: string;
  providerUsed: 'ollama' | 'openrouter' | 'gemini-fallback';
  durationMs: number;
}

export type ProviderMode = 'auto' | 'ollama-only' | 'openrouter';

export type ThemeMode = 'light' | 'dark';

export interface ModelSettings {
  endpoint: string;
  model: string;
  openrouterModel: string;
  temperature: number;
  timeoutMs: number;
  providerMode: ProviderMode;
}

export interface OllamaNdjsonChunk {
  model?: string;
  created_at?: string;
  response?: string;
  done: boolean;
  error?: string;
}

export interface DetectedProgram {
  id: string;
  name: string;
  installed: boolean;
  running: boolean;
  endpoint?: string;
  models: string[];
  source: 'runtime' | 'cli' | 'folder';
}

export interface DetectedApiKey {
  provider: 'openrouter' | 'gemini' | 'openai' | 'anthropic';
  envName: string;
  detected: boolean;
  source: 'server-env' | 'local-folder' | 'none';
}

export interface EnvironmentScanResult {
  scannedAt: string;
  backendAvailable: boolean;
  programs: DetectedProgram[];
  apiKeys: DetectedApiKey[];
  localModelFiles: string[];
}
