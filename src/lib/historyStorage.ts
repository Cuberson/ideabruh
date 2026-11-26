import type { GenerationSession } from '../types/ideation';

export const HISTORY_STORAGE_KEY = 'ventureforge_generation_history_v1';
export const MAX_HISTORY_ITEMS = 20;
export const HISTORY_PAGE_SIZE = 5;

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getBrowserStorage(): StorageAdapter | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

export function loadHistory(storage: StorageAdapter | null = getBrowserStorage()): GenerationSession[] {
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.slice(0, MAX_HISTORY_ITEMS) as GenerationSession[];
  } catch {
    return [];
  }
}

export function saveHistorySession(
  session: GenerationSession,
  storage: StorageAdapter | null = getBrowserStorage(),
): GenerationSession[] {
  const existing = loadHistory(storage).filter((item) => item.id !== session.id);
  const next = [session, ...existing].slice(0, MAX_HISTORY_ITEMS);
  if (storage) {
    try {
      storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors cleanly
    }
  }
  return next;
}

export function deleteHistorySession(
  sessionId: string,
  storage: StorageAdapter | null = getBrowserStorage(),
): GenerationSession[] {
  const next = loadHistory(storage).filter((item) => item.id !== sessionId);
  if (storage) {
    try {
      storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors cleanly
    }
  }
  return next;
}

export function clearHistory(storage: StorageAdapter | null = getBrowserStorage()): GenerationSession[] {
  if (storage) {
    try {
      storage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore storage errors cleanly
    }
  }
  return [];
}

export function paginateHistory(
  sessions: readonly GenerationSession[],
  page: number,
  pageSize: number = HISTORY_PAGE_SIZE,
): {
  items: GenerationSession[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
} {
  const totalItems = sessions.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: sessions.slice(start, start + pageSize),
    currentPage: safePage,
    totalPages,
    totalItems,
  };
}
