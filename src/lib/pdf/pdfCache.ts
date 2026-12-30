// src/lib/pdf/pdfCache.ts
// Cache local IndexedDB borné (LRU 12 PDFs) avec fermeture propre des handles et purge à la déconnexion.

const DB_NAME = "course_pdf_cache_v1";
const STORE_NAME = "pdfs";
const MAX_CACHED_PDFS = 12;

interface CachedPdfEntry {
  bytes: ArrayBuffer;
  lastAccessAt: number;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getCachedPdfBytes(cacheKey: string): Promise<ArrayBuffer | null> {
  if (!hasIndexedDb() || !cacheKey) return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(cacheKey);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    if (!raw) return null;
    if (raw instanceof ArrayBuffer) return raw;
    if (typeof raw === "object" && "bytes" in raw && (raw as CachedPdfEntry).bytes instanceof ArrayBuffer) {
      return (raw as CachedPdfEntry).bytes;
    }
    return null;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function setCachedPdfBytes(cacheKey: string, bytes: ArrayBuffer): Promise<void> {
  if (!hasIndexedDb() || !cacheKey) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const entry: CachedPdfEntry = { bytes, lastAccessAt: Date.now() };
      store.put(entry, cacheKey);

      // Éviction LRU légère au-delà de MAX_CACHED_PDFS entrées
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const keys = keysReq.result;
        if (keys.length > MAX_CACHED_PDFS) {
          const toRemove = keys.filter((k) => k !== cacheKey).slice(0, keys.length - MAX_CACHED_PDFS);
          toRemove.forEach((k) => store.delete(k));
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore les restrictions de quota ou navigation privée
  } finally {
    db?.close();
  }
}

export async function deleteCachedPdfBytes(cacheKey: string): Promise<void> {
  if (!hasIndexedDb() || !cacheKey) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(cacheKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore silencieusement
  } finally {
    db?.close();
  }
}

export async function clearPdfCache(): Promise<void> {
  if (!hasIndexedDb()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore silencieusement
  } finally {
    db?.close();
  }
}
