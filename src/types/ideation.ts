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
  providerUsed: 'ollama' | 'gemini-fallback';
  durationMs: number;
}

export type ProviderMode = 'auto' | 'ollama-only';

export type ThemeMode = 'light' | 'dark';

export interface ModelSettings {
  endpoint: string;
  model: string;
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
