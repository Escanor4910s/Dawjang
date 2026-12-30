// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { Suspense } from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";

import {
  isDynamicImportError,
  loadWithChunkRetry,
  installVitePreloadErrorRecovery,
  CHUNK_RELOAD_COOLDOWN_MS,
} from "@/lib/lazyWithRetry";

const ROOT = path.resolve(__dirname, "..");

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Vite 504 Outdated Optimize Dep & stale dynamic import recovery", () => {
  it("identifie les erreurs de chargement de module dynamique (Chrome, Safari, Firefox, Vite 504)", () => {
    expect(
      isDynamicImportError(
        new TypeError(
          "Failed to fetch dynamically imported module: http://localhost:8080/src/components/quiz/ConstructeurQCM.tsx?t=1798553922488"
        )
      )
    ).toBe(true);
    expect(isDynamicImportError(new Error("Importing a module script failed."))).toBe(true);
    expect(isDynamicImportError(new Error("Outdated Optimize Dep"))).toBe(true);
    expect(isDynamicImportError(new ReferenceError("foo is not defined"))).toBe(false);
  });

  it("recharge automatiquement UNE fois sur erreur de module dynamique puis bloque toute boucle infinie dans la fenêtre de cooldown", async () => {
    const reloadSpy = vi.fn();
    const err = new TypeError(
      "Failed to fetch dynamically imported module: http://localhost:8080/src/components/quiz/ConstructeurQCM.tsx"
    );

    // 1er échec : déclenche un rechargement silencieux unique (promesse en attente)
    let settled = false;
    void loadWithChunkRetry(
      () => Promise.reject(err),
      "ConstructeurQCM",
      { reload: reloadSpy, now: () => 1_000_000 }
    ).then(() => {
      settled = true;
    });

    await waitFor(() => expect(reloadSpy).toHaveBeenCalledTimes(1));
    expect(settled).toBe(false);

    // 2e échec immédiat (dans le cooldown) : NE recharge PAS en boucle, propage l'erreur vers ErrorBoundary
    await expect(
      loadWithChunkRetry(
        () => Promise.reject(err),
        "ConstructeurQCM",
        { reload: reloadSpy, now: () => 1_000_000 + CHUNK_RELOAD_COOLDOWN_MS - 1_000 }
      )
    ).rejects.toThrow("Failed to fetch dynamically imported module");
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    // Succès ultérieur : efface le marqueur de cooldown
    const mod = await loadWithChunkRetry(
      () => Promise.resolve({ default: () => <div>OK</div> }),
      "ConstructeurQCM",
      { reload: reloadSpy, now: () => 1_000_000 + CHUNK_RELOAD_COOLDOWN_MS + 1_000 }
    );
    expect(typeof mod.default).toBe("function");
    expect(sessionStorage.getItem("dawjang:chunk-reload:ConstructeurQCM")).toBeNull();
  });

  it("ne recharge jamais sur une erreur JS ordinaire non liée aux chunks", async () => {
    const reloadSpy = vi.fn();
    await expect(
      loadWithChunkRetry(
        () => Promise.reject(new SyntaxError("Unexpected token")),
        "OtherRoute",
        { reload: reloadSpy }
      )
    ).rejects.toThrow("Unexpected token");
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  it("gère l'événement vite:preloadError avec garde-fou anti-boucle", () => {
    const reloadSpy = vi.fn();
    const cleanupListener = installVitePreloadErrorRecovery({
      reload: reloadSpy,
      now: () => 2_000_000,
    });

    const firstEvent = new Event("vite:preloadError", { cancelable: true });
    window.dispatchEvent(firstEvent);
    expect(firstEvent.defaultPrevented).toBe(true);
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    const secondEvent = new Event("vite:preloadError", { cancelable: true });
    window.dispatchEvent(secondEvent);
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    cleanupListener();
  });

  it("pré-optimise react-resizable-panels et vaul dans vite.config.ts et protège les routes lazy dans App.tsx", () => {
    const viteConfig = fs.readFileSync(path.join(ROOT, "vite.config.ts"), "utf8");
    expect(viteConfig).toContain("optimizeDeps");
    expect(viteConfig).toContain('"react-resizable-panels"');
    expect(viteConfig).toContain('"vaul"');

    const appSrc = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
    expect(appSrc).toContain("lazyWithRetry");
    expect(appSrc).toContain("installVitePreloadErrorRecovery");
    expect(appSrc).toMatch(/ConstructeurQCM\s*=\s*lazyWithRetry\(/);
  });
});
