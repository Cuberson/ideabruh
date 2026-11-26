import React, { createContext, useCallback, useContext, useEffect, useReducer, useState } from 'react';
import { trackEvent } from '../lib/analytics';
import {
  clearHistory,
  deleteHistorySession,
  loadHistory,
  saveHistorySession,
} from '../lib/historyStorage';
import {
  applyThemeClass,
  DEFAULT_MODEL_SETTINGS,
  loadModelSettings,
  loadScanPermission,
  loadThemeMode,
  saveModelSettings,
  saveScanPermission,
  saveThemeMode,
} from '../lib/settingsStorage';
import { INITIAL_STRATEGY_STATE, strategyReducer, type StrategyState } from '../lib/strategyReducer';
import {
  getCachedPromptTemplates,
  resetCachedPromptTemplates,
  updateCachedPromptTemplate,
} from '../lib/templateCache';
import { DEFAULT_PROMPT_TEMPLATES } from '../prompts/templates';
import type {
  EnvironmentScanResult,
  GenerationSession,
  ModelSettings,
  PromptTemplate,
  StrategyId,
  ThemeMode,
} from '../types/ideation';

interface IdeationContextValue {
  strategyState: StrategyState;
  toggleStrategy: (id: StrategyId) => void;
  toggleApplyAll: () => void;
  clearStrategyNotice: () => void;
  contextText: string;
  setContextText: (text: string) => void;
  history: GenerationSession[];
  addHistorySession: (session: GenerationSession) => void;
  removeHistorySession: (id: string) => void;
  clearAllHistory: () => void;
  settings: ModelSettings;
  updateSettings: (next: ModelSettings) => void;
  resetSettings: () => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  templates: PromptTemplate[];
  saveTemplate: (template: PromptTemplate) => Promise<void>;
  resetTemplates: () => Promise<void>;
  scanPermissionGranted: boolean;
  setScanPermissionGranted: (granted: boolean) => void;
  sessionOpenRouterKey: string | null;
  setSessionOpenRouterKey: (key: string | null) => void;
  envScanResult: EnvironmentScanResult | null;
  setEnvScanResult: (result: EnvironmentScanResult | null) => void;
}

const IdeationContext = createContext<IdeationContextValue | null>(null);

export function IdeationProvider({ children }: { children: React.ReactNode }) {
  const [strategyState, dispatch] = useReducer(strategyReducer, INITIAL_STRATEGY_STATE);
  const [contextText, setContextText] = useState<string>('');
  const [history, setHistory] = useState<GenerationSession[]>(() => loadHistory());
  const [settings, setSettings] = useState<ModelSettings>(() => loadModelSettings());
  const [theme, setThemeState] = useState<ThemeMode>(() => loadThemeMode());
  const [templates, setTemplates] = useState<PromptTemplate[]>(() => [...DEFAULT_PROMPT_TEMPLATES]);
  const [scanPermissionGranted, setScanPermissionState] = useState<boolean>(() =>
    loadScanPermission(),
  );
  // Session-only in-memory OpenRouter key (never persisted to localStorage)
  const [sessionOpenRouterKey, setSessionOpenRouterKey] = useState<string | null>(null);
  const [envScanResult, setEnvScanResult] = useState<EnvironmentScanResult | null>(null);

  useEffect(() => {
    applyThemeClass(theme);
    saveThemeMode(theme);
  }, [theme]);

  useEffect(() => {
    let mounted = true;
    void getCachedPromptTemplates().then((loaded) => {
      if (mounted && loaded.length > 0) {
        setTemplates(loaded);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const toggleStrategy = useCallback((id: StrategyId) => {
    dispatch({ type: 'TOGGLE_STRATEGY', id });
    trackEvent('strategy_changed', { strategy: id });
  }, []);

  const toggleApplyAll = useCallback(() => {
    dispatch({ type: 'TOGGLE_APPLY_ALL' });
    trackEvent('strategy_changed', { strategy: 'apply_all' });
  }, []);

  const clearStrategyNotice = useCallback(() => {
    dispatch({ type: 'CLEAR_NOTICE' });
  }, []);

  const addHistorySession = useCallback((session: GenerationSession) => {
    setHistory(saveHistorySession(session));
  }, []);

  const removeHistorySession = useCallback((id: string) => {
    setHistory(deleteHistorySession(id));
  }, []);

  const clearAllHistory = useCallback(() => {
    setHistory(clearHistory());
  }, []);

  const updateSettings = useCallback((next: ModelSettings) => {
    setSettings(next);
    saveModelSettings(next);
  }, []);

  const resetSettings = useCallback(() => {
    const defaults = { ...DEFAULT_MODEL_SETTINGS };
    setSettings(defaults);
    saveModelSettings(defaults);
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setThemeState(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const saveTemplate = useCallback(async (template: PromptTemplate) => {
    const updated = await updateCachedPromptTemplate(template);
    setTemplates(updated);
  }, []);

  const resetTemplates = useCallback(async () => {
    const reset = await resetCachedPromptTemplates();
    setTemplates(reset);
  }, []);

  const setScanPermissionGranted = useCallback((granted: boolean) => {
    setScanPermissionState(granted);
    saveScanPermission(granted);
    if (!granted) {
      setEnvScanResult(null);
      setSessionOpenRouterKey(null);
    }
  }, []);

  return (
    <IdeationContext.Provider
      value={{
        strategyState,
        toggleStrategy,
        toggleApplyAll,
        clearStrategyNotice,
        contextText,
        setContextText,
        history,
        addHistorySession,
        removeHistorySession,
        clearAllHistory,
        settings,
        updateSettings,
        resetSettings,
        theme,
        toggleTheme,
        setTheme,
        templates,
        saveTemplate,
        resetTemplates,
        scanPermissionGranted,
        setScanPermissionGranted,
        sessionOpenRouterKey,
        setSessionOpenRouterKey,
        envScanResult,
        setEnvScanResult,
      }}
    >
      {children}
    </IdeationContext.Provider>
  );
}

export function useIdeation(): IdeationContextValue {
  const ctx = useContext(IdeationContext);
  if (!ctx) {
    throw new Error('useIdeation must be used inside IdeationProvider');
  }
  return ctx;
}
