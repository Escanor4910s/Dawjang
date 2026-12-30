// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockSetOpenMobile = vi.fn();
const mockMarkAsRead = vi.fn();
const mockMarkAllAsRead = vi.fn();
const mockDeleteNotification = vi.fn();
const mockClearNotifications = vi.fn();

let mockIsMobile = true;
let mockNotificationsData = [
  {
    id: "n-1",
    type: "quiz" as const,
    category: "ai" as const,
    tone: "info" as const,
    title: "QCM Hémophilie prêt",
    message: "Votre série de 10 questions est disponible dans le studio.",
    createdAt: new Date().toISOString(),
    timestamp: Date.now() - 60_000,
    read: false,
    link: "/qcm",
    actionLabel: "Ouvrir le QCM",
  },
  {
    id: "n-2",
    type: "system" as const,
    category: "alert" as const,
    tone: "warning" as const,
    title: "Rappel FSRS",
    message: "3 cartes arrivent à échéance ce soir.",
    createdAt: new Date().toISOString(),
    timestamp: Date.now() - 120_000,
    read: true,
    link: "/flashcards",
  },
];

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => mockIsMobile,
}));

vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({
    notifications: mockNotificationsData,
    unreadCount: mockNotificationsData.filter((n) => !n.read).length,
    markAsRead: mockMarkAsRead,
    deleteNotification: mockDeleteNotification,
    markAllAsRead: mockMarkAllAsRead,
    clearNotifications: mockClearNotifications,
    pushNotification: vi.fn(),
  }),
}));

vi.mock("@/hooks/useUserRole", () => ({
  useUserRole: () => ({ isAdmin: false, hasAccess: () => true, loading: false }),
}));

vi.mock("@/hooks/useGamification", () => ({
  useGamification: () => ({
    level: 3,
    rankTitle: "Externe",
    totalXp: 420,
    levelProgressPercent: 55,
    streakDays: 4,
    badges: [],
    unlockedBadges: [],
    totalBadgesCount: 10,
    stats: { level: 3, xp: 420, nextLevelXp: 600, rankTitle: "Externe", daysRemaining: 0 },
    progress: 55,
  }),
  getStoredUserStats: () => ({ level: 3, xp: 420, isPremium: false, planTier: "STD", credits: 0, daysRemaining: 0 }),
  USER_GAMIFICATION_KEY: "test_gamification",
}));

vi.mock("@/components/gamification/BadgeDisplay", () => ({
  BadgeDisplayModal: () => null,
}));

vi.mock("@/components/mascot/DawJangDragonMascot", () => ({
  DawJangDragonMascot: () => <div data-testid="dragon-stub" />,
  getDragonStageForLevel: () => ({ name: "Dragonnet", shortName: "Dragonnet" }),
}));

vi.mock("@/components/UserAvatar", () => ({
  UserAvatar: () => <div data-testid="user-avatar-stub" />,
}));

import { ThemeProvider } from "@/components/ThemeProvider";
import { SidebarProvider, Sidebar, useSidebar } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { MobileChromeProvider } from "@/contexts/MobileChromeContext";
import { GenerationTrackerProvider } from "@/contexts/GenerationTrackerContext";
import { MobileMorphDock } from "@/components/mobile/MobileMorphDock";
import { MobileDashboardView } from "@/components/mobile/MobileDashboardView";

const ROOT = path.resolve(__dirname, "..");

beforeEach(() => {
  mockIsMobile = true;
  mockSetOpenMobile.mockReset();
  mockMarkAsRead.mockReset();
  mockMarkAllAsRead.mockReset();
  mockDeleteNotification.mockReset();
  mockClearNotifications.mockReset();
  localStorage.clear();
  document.documentElement.removeAttribute("data-studio-theme");
  document.documentElement.classList.remove("light", "dark");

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

function renderDock(initialRoute = "/dashboard") {
  return render(
    <ThemeProvider defaultTheme="light">
      <MemoryRouter initialEntries={[initialRoute]}>
        <SidebarProvider>
          <GenerationTrackerProvider>
            <MobileChromeProvider>
              <MobileMorphDock />
            </MobileChromeProvider>
          </GenerationTrackerProvider>
        </SidebarProvider>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe("Mobile Dock Redesign & Mobile Sidebar Removal", () => {
  it("Slot 4 est nommé 'Menu' (remplace 'Arène'), propose 'Examen blanc' et toutes les fonctionnalités restantes sans 'Cas du jour'", () => {
    renderDock("/dashboard");

    // Plus de bouton "Arène" dans le dock
    expect(screen.queryByRole("button", { name: "Arène" })).toBeNull();

    // Bouton "Menu" présent au 4e emplacement
    const menuBtn = screen.getByRole("button", { name: "Menu" });
    fireEvent.click(menuBtn);

    // "Cas du jour" supprimé
    expect(screen.queryByText(/Cas du jour/i)).toBeNull();

    // "Examen blanc" et toutes les fonctionnalités hors-Studio sont accessibles
    expect(screen.getByText("Examen blanc")).toBeTruthy();
    expect(screen.getByText("Duels en direct")).toBeTruthy();
    expect(screen.getByText("Ciblage")).toBeTruthy();
    expect(screen.getByText("Progrès")).toBeTruthy();
    expect(screen.getByText("Agenda")).toBeTruthy();
    expect(screen.getByText("Communauté")).toBeTruthy();
    expect(screen.getByText("Abonnement")).toBeTruthy();
    expect(screen.getByText("Paramètres")).toBeTruthy();
  });

  it("Slot 5 affiche l'icône égalisateur (SlidersHorizontal) avec pastille non-lue, respecte WCAG 2.5.3 ('Contrôles'), ouvre le tiroir Contrôles (Notifications, Apparence, Thèmes, Paramètres) sans jamais ouvrir de sidebar", async () => {
    const { container } = renderDock("/dashboard");

    const controlsBtn = screen.getByRole("button", {
      name: /^Contrôles/i,
    });
    expect(controlsBtn.textContent).toContain("Contrôles");
    expect(controlsBtn.querySelector("svg.lucide-sliders-horizontal")).toBeTruthy();
    // Pastille d'alerte présente quand unreadCount > 0
    expect(controlsBtn.querySelector('[data-unread-dot="true"]')).toBeTruthy();

    // Libère le focus avant d'ouvrir le tiroir (anti aria-hidden warning Chrome)
    const dock = container.querySelector('[data-mobile-morph-dock="true"]')!;
    controlsBtn.focus();
    expect(document.activeElement).toBe(controlsBtn);
    fireEvent.click(controlsBtn);
    expect(dock.contains(document.activeElement)).toBe(false);

    // Aucun tiroir sidebar mobile ouvert
    expect(document.querySelector('[data-sidebar="sidebar"][data-mobile="true"]')).toBeNull();

    // 1. Badge non-lu utilise un contraste AAA (bg-foreground text-background), pas bg-primary/15 text-primary
    const unreadPill = screen.getByText(/1 non lue/i);
    expect(unreadPill.className).toContain("bg-foreground");
    expect(unreadPill.className).toContain("text-background");

    // 2. Contrôle Apparence (Clair / Sombre / Auto) fonctionne réellement
    const darkBtn = screen.getByRole("button", { name: "Sombre" });
    fireEvent.click(darkBtn);
    await waitFor(() => {
      expect(document.documentElement.classList.contains("dark")).toBe(true);
    });

    const lightBtn = screen.getByRole("button", { name: "Clair" });
    fireEvent.click(lightBtn);
    await waitFor(() => {
      expect(document.documentElement.classList.contains("light")).toBe(true);
    });

    // 3. Contrôle Thème du Studio applique data-studio-theme et grille responsive >=44px (<380px -> 4 cols, >=380px -> 7 cols)
    const swatchGroup = screen.getByRole("group", { name: /thème de couleur/i });
    expect(swatchGroup.className).toContain("grid-cols-4");
    expect(swatchGroup.className).toContain("min-[380px]:grid-cols-7");

    const coralThemeBtn = screen.getByRole("button", {
      name: /Activer le thème Claude Corail/i,
    });
    fireEvent.click(coralThemeBtn);
    expect(document.documentElement.getAttribute("data-studio-theme")).toBe("claude");
    expect(coralThemeBtn.getAttribute("aria-pressed")).toBe("true");

    // 4. Notifications en ligne dans le même tiroir (zéro double-modale) + titre dynamique + data-vaul-no-drag
    const notifTrigger = screen.getByRole("button", { name: /Notifications/i });
    fireEvent.click(notifTrigger);

    expect(screen.getByText("QCM Hémophilie prêt")).toBeTruthy();
    expect(document.querySelector('[data-vaul-no-drag="true"]')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Tout lire/i }));
    expect(mockMarkAllAsRead).toHaveBeenCalledTimes(1);

    // Retour vers les contrôles
    fireEvent.click(screen.getByRole("button", { name: /Retour/i }));
    expect(screen.getByText("Thème du Studio")).toBeTruthy();
  });

  it("Review Fixes : layoutId unique à tout moment, fermeture sans flash de titre 'Contrôles', reset de vue à la réouverture, et Ctrl+B non intercepté sur mobile", async () => {
    const { container } = renderDock("/dashboard");

    // 1. Ctrl+B ne fait PAS preventDefault() sur mobile
    const ctrlB = new KeyboardEvent("keydown", {
      key: "b",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(ctrlB);
    expect(ctrlB.defaultPrevented).toBe(false);

    // 2. Sur /dashboard, ouvrir Menu laisse exactement 1 seule pilule active (zéro collision layoutId)
    expect(container.querySelectorAll('[data-dock-active-pill="true"]').length).toBe(1);
    const menuBtn = screen.getByRole("button", { name: "Menu" });
    const controlsBtn = screen.getByRole("button", { name: /^Contrôles/i });
    menuBtn.focus();
    fireEvent.click(menuBtn);
    expect(container.querySelectorAll('[data-dock-active-pill="true"]').length).toBe(1);

    // 3. Fermer Menu via Escape ne bascule pas le titre vers "Contrôles" et restaure le focus sur Menu
    const titleBeforeClose = screen.getByRole("heading", { name: "Menu" });
    expect(titleBeforeClose).toBeTruthy();
    fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
    expect(screen.queryByRole("heading", { name: "Contrôles" })).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(menuBtn);
    });

    // 4. Ouvrir Contrôles -> aller dans Notifications -> titre dynamique -> fermer -> rouvrir réinitialise sur Contrôles
    fireEvent.click(controlsBtn);
    fireEvent.click(screen.getByRole("button", { name: /Notifications/i }));
    expect(screen.getByRole("heading", { name: "Notifications" })).toBeTruthy();
    expect(screen.getByText("QCM Hémophilie prêt")).toBeTruthy();

    fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
    fireEvent.click(controlsBtn);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Contrôles" })).toBeTruthy();
      expect(screen.getByText("Thème du Studio")).toBeTruthy();
    });
  });

  it("La sidebar est totalement absente sur mobile (isMobile=true) même si toggleSidebar ou setOpenMobile(true) est déclenché, et reste intacte sur desktop (isMobile=false)", () => {
    const MobileSidebarTriggerHarness: React.FC = () => {
      const { toggleSidebar, setOpenMobile } = useSidebar();
      return (
        <>
          <button type="button" onClick={toggleSidebar}>
            trigger-toggle
          </button>
          <button type="button" onClick={() => setOpenMobile(true)}>
            trigger-open-mobile
          </button>
        </>
      );
    };

    // 1. Mobile -> AppSidebar et Sidebar ne rendent rien, même après toggle / setOpenMobile(true)
    mockIsMobile = true;
    const { unmount } = render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <SidebarProvider>
            <MobileSidebarTriggerHarness />
            <AppSidebar />
            <Sidebar>
              <div>Contenu sidebar</div>
            </Sidebar>
          </SidebarProvider>
        </MemoryRouter>
      </ThemeProvider>
    );
    fireEvent.click(screen.getByText("trigger-open-mobile"));
    expect(document.querySelector('[data-sidebar="sidebar"]')).toBeNull();
    expect(screen.queryByText("Contenu sidebar")).toBeNull();

    fireEvent.click(screen.getByText("trigger-toggle"));
    expect(document.querySelector('[data-sidebar="sidebar"]')).toBeNull();

    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(document.querySelector('[data-sidebar="sidebar"]')).toBeNull();
    unmount();

    // 2. Desktop -> AppSidebar est bien rendu
    mockIsMobile = false;
    const { container: desktopContainer } = render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <SidebarProvider>
            <AppSidebar />
          </SidebarProvider>
        </MemoryRouter>
      </ThemeProvider>
    );
    expect(desktopContainer.querySelector('[data-sidebar="sidebar"]')).toBeTruthy();
    expect(screen.getByText("Examens")).toBeTruthy();
  });

  it("MobileDashboardView remplace 'Cas clinique du jour' par 'Examen blanc' dans l'onglet Promo", () => {
    render(
      <MemoryRouter>
        <MobileDashboardView
          firstName="Amadou"
          level={4}
          levelProgressPercent={65}
          streakDays={7}
          dueFsrsCount={0}
          qcmSeries={[]}
          summaries={[]}
          courses={[]}
          dailyGoals={[]}
          onToggleGoal={vi.fn()}
          onStartFsrs={vi.fn()}
          onOpenDragon={vi.fn()}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("tab", { name: "Promo" }));
    expect(screen.queryByText(/Cas clinique du jour/i)).toBeNull();
    expect(screen.getByText("Examen blanc")).toBeTruthy();
  });

  it("Audit anti-AI-slop & Tailwind v3 : aucun /12, /92, /96, /85 ni transition-all dans MobileMorphDock et MobileControlsDrawerContent", () => {
    const files = [
      "src/components/mobile/MobileMorphDock.tsx",
      "src/components/mobile/MobileControlsDrawerContent.tsx",
      "src/components/mobile/MobileDashboardView.tsx",
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src, `${rel} ne doit pas utiliser transition-all`).not.toContain("transition-all");
      expect(src, `${rel} ne doit pas contenir /12`).not.toMatch(/\b(?:bg|ring|border|text)-[a-z0-9-]+\/12\b/);
      expect(src, `${rel} ne doit pas contenir /92`).not.toMatch(/\/92\b/);
      expect(src, `${rel} ne doit pas contenir /96`).not.toMatch(/\/96\b/);
      expect(src, `${rel} ne doit pas contenir /85`).not.toMatch(/\/85\b/);
      expect(src, `${rel} ne doit pas contenir /daily-case`).not.toContain("/daily-case");
    }
  });
});
