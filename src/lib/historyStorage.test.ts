import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearHistory,
  deleteHistorySession,
  loadHistory,
  MAX_HISTORY_ITEMS,
  paginateHistory,
  saveHistorySession,
  type StorageAdapter,
} from './historyStorage';
import type { GenerationSession } from '../types/ideation';

function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, val) => {
      store.set(key, val);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function makeSession(index: number): GenerationSession {
  return {
    id: `sess-${index}`,
    createdAt: new Date(1700000000000 + index * 1000).toISOString(),
    strategies: ['micro-niche'],
    context: `Context ${index}`,
    prompt: `Prompt ${index}`,
    rawResponse: `Response ${index}`,
    ideas: [],
    model: 'llama3.1:8b-instruct-q4_K_M',
    providerUsed: 'ollama',
    durationMs: 1200,
  };
}

test('historyStorage enforces max 20 sessions and prepends newest first', () => {
  const storage = createMemoryStorage();
  for (let i = 1; i <= 25; i += 1) {
    saveHistorySession(makeSession(i), storage);
  }

  const loaded = loadHistory(storage);
  assert.equal(loaded.length, MAX_HISTORY_ITEMS);
  assert.equal(loaded[0]?.id, 'sess-25');
  assert.equal(loaded[19]?.id, 'sess-6');
});

test('historyStorage deletes and clears sessions cleanly and paginates results', () => {
  const storage = createMemoryStorage();
  for (let i = 1; i <= 8; i += 1) {
    saveHistorySession(makeSession(i), storage);
  }

  const page1 = paginateHistory(loadHistory(storage), 1, 5);
  assert.equal(page1.items.length, 5);
  assert.equal(page1.totalPages, 2);

  const afterDelete = deleteHistorySession('sess-8', storage);
  assert.equal(afterDelete.length, 7);

  const cleared = clearHistory(storage);
  assert.equal(cleared.length, 0);
});
