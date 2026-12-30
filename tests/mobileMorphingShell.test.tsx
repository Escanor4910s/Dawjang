// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { useState } from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/ui/sidebar", () => ({
  useSidebar: () => ({ setOpenMobile: vi.fn() }),
}));

vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ unreadCount: 2 }),
}));

import {
  MobileChromeProvider,
  useHideMobileBottomNav,
  useMobileChrome,
} from "@/contexts/MobileChromeContext";
import { MobileActionDock } from "@/components/mobile/MobileActionDock";
import { MobileBottomNav } from "@/components/mobile/MobileBottomNav";
import { MobileMorphDock } from "@/components/mobile/MobileMorphDock";
import { MobileCourseBottomSheet } from "@/components/viewer/MobileCourseBottomSheet";
import { GenerationTrackerProvider } from "@/contexts/GenerationTrackerContext";

const ROOT = path.resolve(__dirname, "..");

beforeEach(() => {
  document.documentElement.style.removeProperty("--mobile-dock-offset");
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  cleanup();
});

const FocusChild: React.FC<{ active: boolean }> = ({ active }) => {
  useHideMobileBottomNav(active);
  return null;
};

const ChromeHarness: React.FC = () => {
  const { isBottomNavHidden } = useMobileChrome();
  const [a, setA] = useState(false);
  const [b, setB] = useState(false);
  return (
    <div>
      <span data-testid="hidden-state">{String(isBottomNavHidden)}</span>
      <button type="button" onClick={() => setA((v) => !v)}>toggle-a</button>
      <button type="button" onClick={() => setB((v) => !v)}>toggle-b</button>
      {a && <FocusChild active />}
      {b && <FocusChild active />}
    </div>
  );
};

describe("Lot 1 — Morphing Shell & Fondations Mobile", () => {
  it("MobileChromeContext compte proprement plusieurs écrans focus sans race-condition et synchronise --mobile-dock-offset", () => {
    render(
      <MobileChromeProvider>
        <ChromeHarness />
      </MobileChromeProvider>
    );

    expect(screen.getByTestId("hidden-state").textContent).toBe("false");
    expect(document.documentElement.style.getPropertyValue("--mobile-dock-offset")).toContain("5.25rem");

    fireEvent.click(screen.getByText("toggle-a"));
    expect(screen.getByTestId("hidden-state").textContent).toBe("true");
    expect(document.documentElement.style.getPropertyValue("--mobile-dock-offset")).toBe(
      "env(safe-area-inset-bottom, 0px)"
    );

    // Deuxième consommateur : la libération du premier ne doit PAS ré-afficher la Tab Bar
    fireEvent.click(screen.getByText("toggle-b"));
    fireEvent.click(screen.getByText("toggle-a"));
    expect(screen.getByTestId("hidden-state").textContent).toBe("true");

    // Libération du dernier consommateur : la Tab Bar réapparaît
    fireEvent.click(screen.getByText("toggle-b"));
    expect(screen.getByTestId("hidden-state").textContent).toBe("false");
    expect(document.documentElement.style.getPropertyValue("--mobile-dock-offset")).toContain("5.25rem");
  });

  it("MobileActionDock injecte dans la capsule MobileMorphDock en Mode Focus et décale au-dessus de la capsule quand aboveBottomNav=true", () => {
    const { container, rerender } = render(
      <MobileChromeProvider>
        <MobileActionDock aboveBottomNav>
          <button type="button">Valider</button>
        </MobileActionDock>
      </MobileChromeProvider>
    );
    const dock = container.querySelector('[data-mobile-action-dock="true"]')!;
    expect(dock.className).toContain("md:hidden");
    expect(dock.className).toContain("bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))]");

    rerender(
      <MobileChromeProvider>
        <MobileActionDock>
          <button type="button">Valider</button>
        </MobileActionDock>
      </MobileChromeProvider>
    );
    // Sans aboveBottomNav ni responsiveInline, MobileActionDock délègue à MobileMorphDock
    expect(container.querySelector('[data-mobile-action-dock="true"]')).toBeNull();
  });

  it("MobileBottomNav affiche les 5 emplacements sur /dashboard et se rétracte sur /duel/abc ou quand le Mode Focus est actif", async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <MobileChromeProvider>
          <MobileBottomNav />
        </MobileChromeProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole("navigation", { name: "Navigation mobile principale" })).toBeTruthy();
    expect(screen.getByText("Accueil")).toBeTruthy();
    expect(screen.getByText("Studio")).toBeTruthy();
    expect(screen.getByLabelText("Créer ou importer")).toBeTruthy();
    expect(screen.getByText("Arène")).toBeTruthy();
    expect(screen.getByText("Menu")).toBeTruthy();
    unmount();

    // Route focus (/duel/123) -> masquée
    const { unmount: unmountDuel } = render(
      <MemoryRouter initialEntries={["/duel/123"]}>
        <MobileChromeProvider>
          <MobileBottomNav />
        </MobileChromeProvider>
      </MemoryRouter>
    );
    expect(screen.queryByRole("navigation", { name: "Navigation mobile principale" })).toBeNull();
    unmountDuel();

    // Mode Focus via useHideMobileBottomNav(true) -> masquée
    render(
      <MemoryRouter initialEntries={["/qcm"]}>
        <MobileChromeProvider>
          <FocusChild active />
          <MobileBottomNav />
        </MobileChromeProvider>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.queryByRole("navigation", { name: "Navigation mobile principale" })).toBeNull();
    });
  });

  it("MobileCourseBottomSheet bascule Plein écran / Réduire et se ferme avec Escape", () => {
    const onClose = vi.fn();
    render(
      <MobileCourseBottomSheet isOpen onClose={onClose}>
        <div>PDF Content</div>
      </MobileCourseBottomSheet>
    );

    expect(screen.getByText("PDF Content")).toBeTruthy();
    const expandBtn = screen.getByRole("button", { name: "Agrandir le cours" });
    fireEvent.click(expandBtn);
    expect(screen.getByRole("button", { name: "Réduire le cours" })).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Audit statique Lot 1 : safe-area, 100dvh après 100vh, [role=tablist] corrigé, UserAvatar/MorChatWidget/LiveGenerationOrb/Layout alignés Tailwind v3", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('media="(prefers-color-scheme: light)"');
    expect(html).toContain('media="(prefers-color-scheme: dark)"');

    const css = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
    expect(css).toContain("--mobile-header-h: 52px;");
    expect(css).toContain("--mobile-dock-offset:");
    expect(css).not.toMatch(/\[role="tablist"\]\s*\{[^}]*width:\s*100%\s*!important/);
    // 100dvh doit apparaître APRÈS 100vh dans les deux blocs .sidebar-mobile-drawer
    const drawerBlocks = css.match(/height:\s*100vh\s*!important;\s*height:\s*100dvh\s*!important;/g) || [];
    expect(drawerBlocks.length).toBeGreaterThanOrEqual(2);
    expect(css).toContain(":not([data-vaul-drawer])");

    const avatarSrc = fs.readFileSync(path.join(ROOT, "src/components/UserAvatar.tsx"), "utf8");
    expect(avatarSrc).toContain('inHeader ? "w-auto gap-1.5"');

    const morSrc = fs.readFileSync(path.join(ROOT, "src/components/MorChatWidget.tsx"), "utf8");
    expect(morSrc).toContain("dawjang-open-mor-chat");
    expect(morSrc).toContain("hidden md:flex h-14 w-14");

    const orbSrc = fs.readFileSync(path.join(ROOT, "src/components/generation/LiveGenerationOrb.tsx"), "utf8");
    expect(orbSrc).toContain("var(--mobile-dock-offset");

    const layoutSrc = fs.readFileSync(path.join(ROOT, "src/components/Layout.tsx"), "utf8");
    expect(layoutSrc).toContain("MobileChromeProvider");
    expect(layoutSrc).toContain("MobileMorphDock");
    expect(layoutSrc).toContain("resolveMobileRouteTitle");
    expect(layoutSrc).toContain("dawjang-open-mor-chat");
    expect(layoutSrc).toContain("hideNotifications");
    expect(layoutSrc).not.toContain("/92");
    expect(layoutSrc).not.toContain("/12");
  });

  it("MobileMorphDock libère le focus du déclencheur avant d'ouvrir le tiroir (zéro avertissement Chrome aria-hidden)", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/smart-flashcards"]}>
        <GenerationTrackerProvider>
          <MobileChromeProvider>
            <MobileMorphDock />
          </MobileChromeProvider>
        </GenerationTrackerProvider>
      </MemoryRouter>
    );

    const dock = container.querySelector('[data-mobile-morph-dock="true"]')!;
    const createBtn = screen.getByRole("button", { name: "Créer ou importer" });
    createBtn.focus();
    expect(document.activeElement).toBe(createBtn);

    fireEvent.click(createBtn);
    expect(dock.contains(document.activeElement)).toBe(false);
    expect(screen.getByText("Démarrer")).toBeTruthy();
  });
});
