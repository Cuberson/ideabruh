import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_PROMPT_TEMPLATES } from '../prompts/templates';
import type { PromptTemplate, StrategyId } from '../types/ideation';

interface VentureForgeDB extends DBSchema {
  promptTemplates: {
    key: StrategyId;
    value: PromptTemplate;
  };
}

const DB_NAME = 'ventureforge-db';
const DB_VERSION = 1;
const STORE_NAME = 'promptTemplates';

let dbPromise: Promise<IDBPDatabase<VentureForgeDB>> | null = null;

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

async function getDb(): Promise<IDBPDatabase<VentureForgeDB> | null> {
  if (!hasIndexedDb()) {
    return null;
  }
  if (!dbPromise) {
    dbPromise = openDB<VentureForgeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getCachedPromptTemplates(): Promise<PromptTemplate[]> {
  try {
    const db = await getDb();
    if (!db) {
      return [...DEFAULT_PROMPT_TEMPLATES];
    }

    const existing = await db.getAll(STORE_NAME);
    if (existing.length === DEFAULT_PROMPT_TEMPLATES.length) {
      return existing;
    }

    const tx = db.transaction(STORE_NAME, 'readwrite');
    for (const tpl of DEFAULT_PROMPT_TEMPLATES) {
      const current = await tx.store.get(tpl.id);
      if (!current) {
        await tx.store.put({ ...tpl, updatedAt: Date.now() });
      }
    }
    await tx.done;

    return await db.getAll(STORE_NAME);
  } catch {
    return [...DEFAULT_PROMPT_TEMPLATES];
  }
}

export async function updateCachedPromptTemplate(
  template: PromptTemplate,
): Promise<PromptTemplate[]> {
  const updated: PromptTemplate = {
    ...template,
    version: template.version + 1,
    updatedAt: Date.now(),
  };

  try {
    const db = await getDb();
    if (db) {
      await db.put(STORE_NAME, updated);
      return await db.getAll(STORE_NAME);
    }
  } catch {
    // Fallback to defaults if IndexedDB is blocked
  }

  return DEFAULT_PROMPT_TEMPLATES.map((item) =>
    item.id === updated.id ? updated : item,
  );
}

export async function resetCachedPromptTemplates(): Promise<PromptTemplate[]> {
  const fresh = DEFAULT_PROMPT_TEMPLATES.map((tpl) => ({
    ...tpl,
    updatedAt: Date.now(),
  }));

  try {
    const db = await getDb();
    if (db) {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      await tx.store.clear();
      for (const tpl of fresh) {
        await tx.store.put(tpl);
      }
      await tx.done;
      return await db.getAll(STORE_NAME);
    }
  } catch {
    // Fallback to defaults if IndexedDB is blocked
  }

  return fresh;
}
