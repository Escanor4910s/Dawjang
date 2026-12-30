// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { useMemo, useState } from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/ui/sidebar", () => ({
  useSidebar: () => ({ setOpenMobile: vi.fn() }),
}));

vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ unreadCount: 1 }),
}));

vi.mock("@/contexts/GenerationTrackerContext", () => ({
  useGenerationTracker: () => ({
    jobs: [
      {
        id: "job-1",
        kind: "qcm",
        title: "QCM Hémophilie",
        stepLabel: "Synthèse des distracteurs…",
        pct: 64,
        status: "running",
        targetRoute: "/qcm",
      },
    ],
    runningJobs: [
      {
        id: "job-1",
        kind: "qcm",
        title: "QCM Hémophilie",
        stepLabel: "Synthèse des distracteurs…",
        pct: 64,
        status: "running",
        targetRoute: "/qcm",
      },
    ],
    dismissJob: vi.fn(),
  }),
}));

vi.mock("@/hooks/useUserRole", () => ({
  useUserRole: () => ({
    hasAccess: () => false,
    loading: false,
  }),
}));

vi.mock("@/components/checkout/ChariowCheckoutModal", () => ({
  ChariowCheckoutModal: ({ open, sku }: { open: boolean; sku: string }) =>
    open ? <div data-testid="checkout-modal">Checkout:{sku}</div> : null,
}));

vi.mock("@/components/mascot/DawJangDragonMascot", () => ({
  DawJangDragonMascot: () => <div data-testid="dragon-mini" />,
  getDragonStageForLevel: () => ({ shortName: "Dragonnet" }),
}));

import {
  MobileChromeProvider,
  useMobileChrome,
  useMobileFocusChrome,
  useMobileMorphDock,
} from "@/contexts/MobileChromeContext";
import { MobileMorphDock } from "@/components/mobile/MobileMorphDock";
import { MobileDashboardView } from "@/components/mobile/MobileDashboardView";
import { ShareVictoryCard } from "@/components/mobile/ShareVictoryCard";
import { PlanGuard } from "@/components/PlanGuard";
import { triggerHaptic } from "@/lib/mobileMotion";

const ROOT = path.resolve(__dirname, "..");

beforeEach(() => {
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
  vi.restoreAllMocks();
});

const MorphSessionHarness: React.FC = () => {
  const { isHeaderHidden, isFocusMode } = useMobileChrome();
  const [inSession, setInSession] = useState(false);

  useMobileFocusChrome(inSession, { hideHeader: true, hideNav: true });
  const slot = useMemo(
    () => (inSession ? <button type="button">Valider la question</button> : null),
    [inSession]
  );
  useMobileMorphDock(slot, inSession ? 50 : null, inSession);

  return (
    <div>
      <span data-testid="header-hidden">{String(isHeaderHidden)}</span>
      <span data-testid="focus-mode">{String(isFocusMode)}</span>
      <button type="button" onClick={() => setInSession((v) => !v)}>
        toggle-session
      </button>
      <MobileMorphDock />
    </div>
  );
};

describe("Mobile OS v2 — 5 Piliers (Adaptive Chrome, MorphDock, Cockpit 1-Écran, Paywall Aperçu, ShareVictoryCard)", () => {
  it("Pilier A & B : MobileMorphDock affiche la Dynamic Island IA, bascule en Mode Focus (+50px header masqué) et métamorphose la capsule en dock de session", async () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <MobileChromeProvider>
          <MorphSessionHarness />
        </MobileChromeProvider>
      </MemoryRouter>
    );

    // Dynamic Island IA intégrée
    expect(screen.getByText("QCM Hémophilie")).toBeTruthy();
    // Mode Hub : header visible + navigation 5 entrées
    expect(screen.getByTestId("header-hidden").textContent).toBe("false");
    expect(screen.getByRole("navigation", { name: "Navigation principale" })).toBeTruthy();

    // Bascule en Mode Focus -> header masqué + capsule morphée en dock de session
    fireEvent.click(screen.getByText("toggle-session"));
    await waitFor(() => {
      expect(screen.getByTestId("header-hidden").textContent).toBe("true");
      expect(screen.getByTestId("focus-mode").textContent).toBe("true");
      expect(screen.getByText("Valider la question")).toBeTruthy();
    });
    expect(screen.queryByRole("navigation", { name: "Navigation principale" })).toBeNull();
  });

  it("Pilier D : MobileDashboardView affiche la carte focale FSRS, le rail Studio et les 3 onglets (Récents / Objectifs / Promo)", () => {
    const onStartFsrs = vi.fn();
    const onToggleGoal = vi.fn();
    const onOpenDragon = vi.fn();

    render(
      <MemoryRouter>
        <MobileDashboardView
          firstName="Amadou"
          level={4}
          levelProgressPercent={65}
          streakDays={7}
          dueFsrsCount={12}
          qcmSeries={[]}
          summaries={[]}
          courses={[]}
          dailyGoals={[
            { id: "g1", label: "Consolider mes révisions", done: false, route: "/qcm" },
          ]}
          onToggleGoal={onToggleGoal}
          onStartFsrs={onStartFsrs}
          onOpenDragon={onOpenDragon}
        />
      </MemoryRouter>
    );

    expect(screen.getByText("Amadou")).toBeTruthy();
    expect(screen.getByText("12 révisions à verrouiller")).toBeTruthy();
    fireEvent.click(screen.getByText("Lancer la révision"));
    expect(onStartFsrs).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("tab", { name: "Promo" }));
    expect(screen.getByText("Défier un camarade")).toBeTruthy();
    expect(screen.getByText("Examen blanc")).toBeTruthy();
  });

  it("Pilier E (Paywall Aperçu) : PlanGuard floute le contenu en inert et ouvre directement ChariowCheckoutModal en 1 tap", () => {
    render(
      <MemoryRouter initialEntries={["/flashcards"]}>
        <PlanGuard requiredPlan="premium" featureName="Flashcards">
          <div>Studio Flashcards Preview</div>
        </PlanGuard>
      </MemoryRouter>
    );

    expect(screen.getByText("Débloquer Flashcards")).toBeTruthy();
    expect(screen.getByText("Studio Flashcards Preview")).toBeTruthy();

    // Bascule Mensuel -> Semestriel et ouverture checkout directe
    fireEvent.click(screen.getByRole("tab", { name: "Mensuel" }));
    fireEvent.click(screen.getByRole("button", { name: /Activer maintenant/i }));
    expect(screen.getByTestId("checkout-modal").textContent).toBe("Checkout:taoiste_monthly");
  });

  it("Pilier E (Viralité Promo) : ShareVictoryCard déclenche le partage WhatsApp / Web Share et la navigation Duel", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    render(
      <MemoryRouter>
        <ShareVictoryCard
          title="Hémophilie — Partie 1"
          scoreOutOf20={17.5}
          accuracyPct={88}
          subject="Hématologie"
          streakDays={5}
        />
      </MemoryRouter>
    );

    expect(screen.getByText("17.5/20")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Partager promo/i }));
    await waitFor(() => expect(openSpy).toHaveBeenCalledTimes(1));
    expect(String(openSpy.mock.calls[0][0])).toContain("wa.me/?text=");
    expect(String(openSpy.mock.calls[0][0])).toContain("17.5%2F20");
  });

  it("Audit Tailwind v3 + Hallmark Floor + câblage complet des 5 primitives et haptique sûre", () => {
    expect(() => triggerHaptic("light")).not.toThrow();

    const files = [
      "src/components/mobile/MobileMorphDock.tsx",
      "src/components/mobile/MobileDashboardView.tsx",
      "src/components/mobile/ShareVictoryCard.tsx",
      "src/components/PlanGuard.tsx",
      "src/components/Layout.tsx",
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src, `${rel} ne doit pas utiliser /92`).not.toMatch(/\/92\b/);
      expect(src, `${rel} ne doit pas utiliser /96`).not.toMatch(/\/96\b/);
      expect(src, `${rel} ne doit pas utiliser /85`).not.toMatch(/\/85\b/);
      expect(src, `${rel} ne doit pas utiliser /12`).not.toMatch(/\/12\b/);
      expect(src, `${rel} ne doit pas utiliser h-4.5`).not.toMatch(/\bh-4\.5\b/);
    }

    const orbSrc = fs.readFileSync(
      path.join(ROOT, "src/components/generation/LiveGenerationOrb.tsx"),
      "utf8"
    );
    expect(orbSrc).toContain("hidden md:flex");

    const dashSrc = fs.readFileSync(path.join(ROOT, "src/pages/Dashboard.tsx"), "utf8");
    expect(dashSrc).toContain("<SessionFocusCard");
    expect(dashSrc).toContain("<MomentumCompanionCard");
    expect(dashSrc).not.toContain('aria-label="Accès rapide mobile"');
  });
});
