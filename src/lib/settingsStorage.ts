import type { ModelSettings, ThemeMode } from '../types/ideation';

export const SETTINGS_STORAGE_KEY = 'ventureforge_model_settings_v1';
export const THEME_STORAGE_KEY = 'ventureforge_theme_v1';
export const SCAN_PERMISSION_STORAGE_KEY = 'ventureforge_scan_permission_v1';

export const DEFAULT_MODEL_SETTINGS: ModelSettings = {
  endpoint: 'http://localhost:11434',
  model: 'llama3.1:8b-instruct-q4_K_M',
  openrouterModel: 'meta-llama/llama-3.1-8b-instruct:free',
  temperature: 0.7,
  timeoutMs: 120_000,
  providerMode: 'auto',
};

export function loadModelSettings(): ModelSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_MODEL_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_MODEL_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<ModelSettings>;
    return {
      endpoint:
        typeof parsed.endpoint === 'string' && parsed.endpoint.trim()
          ? parsed.endpoint.trim()
          : DEFAULT_MODEL_SETTINGS.endpoint,
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : DEFAULT_MODEL_SETTINGS.model,
      openrouterModel:
        typeof parsed.openrouterModel === 'string' && parsed.openrouterModel.trim()
          ? parsed.openrouterModel.trim()
          : DEFAULT_MODEL_SETTINGS.openrouterModel,
      temperature:
        typeof parsed.temperature === 'number' &&
        parsed.temperature >= 0 &&
        parsed.temperature <= 1.5
          ? parsed.temperature
          : DEFAULT_MODEL_SETTINGS.temperature,
      timeoutMs:
        typeof parsed.timeoutMs === 'number' && parsed.timeoutMs >= 5000
          ? parsed.timeoutMs
          : DEFAULT_MODEL_SETTINGS.timeoutMs,
      providerMode:
        parsed.providerMode === 'ollama-only' ||
        parsed.providerMode === 'openrouter' ||
        parsed.providerMode === 'auto'
          ? parsed.providerMode
          : DEFAULT_MODEL_SETTINGS.providerMode,
    };
  } catch {
    return { ...DEFAULT_MODEL_SETTINGS };
  }
}

export function saveModelSettings(settings: ModelSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadScanPermission(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }
  try {
    return window.localStorage.getItem(SCAN_PERMISSION_STORAGE_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function saveScanPermission(granted: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    if (granted) {
      window.localStorage.setItem(SCAN_PERMISSION_STORAGE_KEY, 'granted');
    } else {
      window.localStorage.removeItem(SCAN_PERMISSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadThemeMode(): ThemeMode {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'light';
  }
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function saveThemeMode(theme: ThemeMode): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota errors
  }
}

export function applyThemeClass(theme: ThemeMode): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}
