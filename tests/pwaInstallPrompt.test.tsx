// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PwaInstallBanner } from "@/components/PwaInstallBanner";
import {
  __resetPwaInstallForTests,
  initPwaInstallCapture,
  type BeforeInstallPromptEvent,
} from "@/lib/pwaInstall";

const ROOT = path.resolve(__dirname, "..");

describe("PWA Install Prompt (global capture + PwaInstallBanner + Vercel headers)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    });
    __resetPwaInstallForTests();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    __resetPwaInstallForTests();
  });

  it("capture beforeinstallprompt dès le démarrage, affiche la bannière sur le site et déclenche le dialogue natif", async () => {
    initPwaInstallCapture();

    const promptMock = vi.fn().mockResolvedValue(undefined);
    const fakeEvent = new Event("beforeinstallprompt", { cancelable: true }) as BeforeInstallPromptEvent;
    Object.defineProperty(fakeEvent, "prompt", { value: promptMock });
    Object.defineProperty(fakeEvent, "userChoice", {
      value: Promise.resolve({ outcome: "accepted" }),
    });

    // L'événement arrive avant même que le composant ne soit monté (ex. navigation)
    window.dispatchEvent(fakeEvent);
    expect(fakeEvent.defaultPrevented).toBe(true);

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <PwaInstallBanner />
      </MemoryRouter>
    );

    // Délai de grâce avant affichage
    expect(screen.queryByRole("region", { name: /Installer l'application DawJang/i })).toBeNull();
    act(() => {
      vi.advanceTimersByTime(2100);
    });

    expect(screen.getByRole("region", { name: /Installer l'application DawJang/i })).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Installer/i }));
      await Promise.resolve();
    });

    expect(promptMock).toHaveBeenCalledTimes(1);
    // Une fois acceptée, la bannière disparaît
    expect(screen.queryByRole("region", { name: /Installer l'application DawJang/i })).toBeNull();
  });

  it("se masque automatiquement sur /auth et /examen-blanc, et mémorise la fermeture", () => {
    initPwaInstallCapture();
    const fakeEvent = new Event("beforeinstallprompt", { cancelable: true }) as BeforeInstallPromptEvent;
    Object.defineProperty(fakeEvent, "prompt", { value: vi.fn().mockResolvedValue(undefined) });
    Object.defineProperty(fakeEvent, "userChoice", {
      value: Promise.resolve({ outcome: "dismissed" }),
    });
    window.dispatchEvent(fakeEvent);

    const { unmount } = render(
      <MemoryRouter initialEntries={["/examen-blanc"]}>
        <PwaInstallBanner />
      </MemoryRouter>
    );
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.queryByRole("region", { name: /Installer l'application DawJang/i })).toBeNull();
    unmount();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <PwaInstallBanner />
      </MemoryRouter>
    );
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByRole("region", { name: /Installer l'application DawJang/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Fermer la proposition d'installation/i }));
    expect(screen.queryByRole("region", { name: /Installer l'application DawJang/i })).toBeNull();
    expect(localStorage.getItem("dawjang_pwa_install_dismissed_until")).toBeTruthy();
  });

  it("configure les en-têtes Vercel pour /sw.js et /manifest.webmanifest et n'a pas de balise manifest dupliquée dans index.html", () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
    const headerSources = (vercel.headers || []).map((h: { source: string }) => h.source);
    expect(headerSources).toContain("/sw.js");
    expect(headerSources).toContain("/manifest.webmanifest");

    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    expect(html).not.toContain('rel="manifest"');
  });
});
