import { lazy, type ComponentType, type LazyExoticComponent } from "react";

export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;
const STORAGE_PREFIX = "dawjang:chunk-reload:";

const DYNAMIC_IMPORT_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading chunk [\w-]+ failed/i,
  /outdated optimize dep/i,
  /unable to preload css/i,
];

export interface ChunkRetryHooks {
  reload?: () => void;
  now?: () => number;
}

export function isDynamicImportError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : "";
  return DYNAMIC_IMPORT_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

function readReloadTimestamp(storageKey: string): number {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeReloadTimestamp(storageKey: string, value: number): void {
  try {
    window.sessionStorage.setItem(storageKey, String(value));
  } catch {
    // Private mode / restricted storage: continue safely
  }
}

function clearReloadTimestamp(storageKey: string): void {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // Ignore storage errors
  }
}

function triggerGuardedReload(key: string, hooks?: ChunkRetryHooks): boolean {
  if (typeof window === "undefined") return false;
  const storageKey = `${STORAGE_PREFIX}${key}`;
  const now = hooks?.now ? hooks.now() : Date.now();
  const lastReloadAt = readReloadTimestamp(storageKey);

  if (lastReloadAt > 0 && now - lastReloadAt < CHUNK_RELOAD_COOLDOWN_MS) {
    return false;
  }

  writeReloadTimestamp(storageKey, now);
  if (hooks?.reload) {
    hooks.reload();
  } else {
    window.location.reload();
  }
  return true;
}

export async function loadWithChunkRetry<TModule>(
  importer: () => Promise<TModule>,
  key: string,
  hooks?: ChunkRetryHooks
): Promise<TModule> {
  const storageKey = `${STORAGE_PREFIX}${key}`;
  try {
    const mod = await importer();
    clearReloadTimestamp(storageKey);
    return mod;
  } catch (error) {
    if (isDynamicImportError(error) && triggerGuardedReload(key, hooks)) {
      // Keep Suspense fallback active while the browser reloads fresh module URLs.
      return new Promise<TModule>(() => {});
    }
    throw error;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  key: string
): LazyExoticComponent<T> {
  return lazy(() => loadWithChunkRetry(importer, key));
}

export function installVitePreloadErrorRecovery(hooks?: ChunkRetryHooks): () => void {
  if (typeof window === "undefined") return () => {};

  const onPreloadError = (event: Event) => {
    if (triggerGuardedReload("vite-preload", hooks)) {
      event.preventDefault();
    }
  };

  window.addEventListener("vite:preloadError", onPreloadError);
  return () => window.removeEventListener("vite:preloadError", onPreloadError);
}
