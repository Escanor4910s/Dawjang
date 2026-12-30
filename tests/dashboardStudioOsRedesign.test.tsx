// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { StudioThemeId } from "@/lib/studioThemes";
import { LOCAL_SUMMARIES_KEY } from "@/lib/summaryStorage";
import { COURSES_STORAGE_KEY, formatCourseDate } from "@/pages/Library";

const mockThemeState: {
  studioTheme: StudioThemeId;
  resolvedMode: "light" | "dark";
  setStudioTheme: ReturnType<typeof vi.fn>;
} = {
  studioTheme: "claude",
  resolvedMode: "light",
  setStudioTheme: vi.fn(),
};

const mockGenerationState = {
  hasActiveGeneration: false,
  activeJob: null,
};

const mockSupabaseState: {
  summaries: Array<{ id: string; title: string; content: string; created_at: string }>;
  courses: Array<{ id: string; title: string; content: string; created_at: string; file_name?: string }>;
} = {
  summaries: [],
  courses: [],
};

const mockGamificationState = {
  level: 4,
  rankTitle: "Externe",
  totalXp: 420,
  xpInCurrentLevel: 120,
  xpRequiredForNextLevel: 300,
  levelProgressPercent: 40,
  streakDays: 5,
  badges: Array.from({ length: 48 }, (_, i) => ({ id: `b-${i}` })),
  unlockedBadges: [{ id: "b-0" }, { id: "b-1" }],
  stats: { metrics: { dailyActivityLog: {} as Record<string, number> } },
};

beforeEach(() => {
  mockThemeState.studioTheme = "claude";
  mockThemeState.resolvedMode = "light";
  mockThemeState.setStudioTheme = vi.fn();
  mockGenerationState.hasActiveGeneration = false;
  mockSupabaseState.summaries = [];
  mockSupabaseState.courses = [];
  mockGamificationState.streakDays = 5;
  mockGamificationState.stats = { metrics: { dailyActivityLog: {} } };
  document.documentElement.classList.remove("dark");
  document.documentElement.removeAttribute("data-studio-theme");
  localStorage.clear();
  sessionStorage.clear();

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

  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (typeof globalThis.IntersectionObserver === "undefined") {
    globalThis.IntersectionObserver = class {
      root = null;
      rootMargin = "";
      thresholds = [];
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  }
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

vi.mock("@/components/mascot/DawJangDragonMascot", () => ({
  DawJangDragonMascot: ({
    mood,
    onQuip,
  }: {
    mood?: string;
    onQuip?: (text: string) => void;
  }) =>
    React.createElement(
      "button",
      {
        type: "button",
        "data-testid": "dragon-mascot",
        "data-mood": mood,
        onClick: () => onQuip?.("Rythme verrouillé !"),
      },
      "Dragon"
    ),
  getDragonStageForLevel: (level: number) => ({
    stage: Math.min(5, Math.max(1, Math.ceil(level / 4))),
    name: "Dragonnet Éveillé",
    shortName: "Dragonnet",
    nextLevel: level + 3,
  }),
}));

vi.mock("@/components/gamification/BadgeDisplay", () => ({
  BadgeDisplayModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? React.createElement("div", { "data-testid": "badge-modal" }) : null,
}));

vi.mock("@/contexts/GenerationTrackerContext", () => ({
  useGenerationTracker: () => mockGenerationState,
}));

vi.mock("@/components/ThemeProvider", () => ({
  useTheme: () => mockThemeState,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
    from: (table: string) => ({
      select: () => ({
        order: () => ({
          limit: async () => ({
            data: table === "summaries" ? mockSupabaseState.summaries : mockSupabaseState.courses,
            error: null,
          }),
        }),
      }),
    }),
  },
}));

vi.mock("@/hooks/useGamification", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useGamification")>();
  return {
    ...actual,
    recordStudyAction: vi.fn(),
    useGamification: () => mockGamificationState,
  };
});

vi.mock("@/components/ui/sidebar", () => ({
  SidebarProvider: ({ children }: { children: React.ReactNode }) => React.createElement("div", null, children),
  useSidebar: () => ({ setOpenMobile: vi.fn() }),
}));
vi.mock("@/components/AppSidebar", () => ({ AppSidebar: () => null }));
vi.mock("@/components/OfflineIndicator", () => ({ OfflineIndicator: () => null }));
vi.mock("@/components/MorChatWidget", () => ({
  MorChatWidget: () => null,
  MorGeometricLogo: () => null,
}));
vi.mock("@/components/generation/LiveGenerationOrb", () => ({ LiveGenerationOrb: () => null }));
vi.mock("@/gamification/ui/GamificationRootStage", () => ({ GamificationRootStage: () => null }));
vi.mock("@/components/mascot/DragonCompanionMedallion", () => ({ DragonCompanionMedallion: () => null }));
vi.mock("@/components/mobile/MobileMorphDock", () => ({ MobileMorphDock: () => null }));
vi.mock("@/hooks/useNotifications", () => ({ useRevisionReminder: () => {} }));
vi.mock("@/components/UserAvatar", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/UserAvatar")>();
  return { ...actual, UserAvatar: () => null };
});

import { Layout } from "@/components/Layout";
import { SessionFocusCard } from "@/components/dashboard/SessionFocusCard";
import {
  MomentumCompanionCard,
  type ActivityCell,
} from "@/components/dashboard/MomentumCompanionCard";
import {
  XP_ORB_LANDED_EVENT,
  findXpTargetCenter,
} from "@/components/mascot/XpOrbFlightLayer";
import { Dashboard, parseTimestampToDayKey } from "@/pages/Dashboard";

const ROOT = path.resolve(__dirname, "..");

function make28dCells(): ActivityCell[] {
  return Array.from({ length: 28 }, (_, i) => ({
    isoDate: `2026-12-${String(i + 1).padStart(2, "0")}`,
    dayLetter: ["D", "L", "M", "M", "J", "V", "S"][i % 7],
    shortDate: `${i + 1} déc.`,
    actions: i === 27 ? 6 : i % 3 === 0 ? 2 : 0,
    level: (i === 27 ? 2 : i % 3 === 0 ? 1 : 0) as 0 | 1 | 2 | 3,
    isToday: i === 27,
  }));
}

describe("Bento Studio Dashboard (2 lignes, zéro redondance, zéro jargon)", () => {
  it("SessionFocusCard : action directe du jour, rail 4 ateliers sans texte tronqué et zéro jargon FSRS-6", () => {
    const onStartReview = vi.fn();

    const { rerender } = render(
      <MemoryRouter>
        <SessionFocusCard
          dueReviewCount={12}
          qcmSeriesCount={4}
          averageQcmScore={84}
          summariesCount={3}
          coursesCount={7}
          latestSeries={{
            id: "s-1",
            courseRootTitle: "Hémophilie",
            displayTitle: "Hémophilie A & B",
            questions: [],
            userAnswers: {},
            createdAt: "29/12/2026 à 14:20",
          } as never}
          latestSeriesProgress={{
            answered: 6,
            total: 10,
            scorePct: 83,
            completionPct: 60,
          }}
          onStartReview={onStartReview}
        />
      </MemoryRouter>
    );

    expect(screen.getByLabelText("Séance du jour et ateliers")).toBeTruthy();
    expect(screen.getByText(/12 notions à consolider aujourd’hui/i)).toBeTruthy();
    expect(screen.queryByText(/FSRS-6/i)).toBeNull();
    expect(screen.queryByText(/courbe de rétention/i)).toBeNull();

    // Rail 4 ateliers courts (jamais tronqués)
    expect(screen.getByText("QCM")).toBeTruthy();
    expect(screen.getByText("Fiches")).toBeTruthy();
    expect(screen.getByText("Examens")).toBeTruthy();
    expect(screen.getByText("Synthèses")).toBeTruthy();
    expect(screen.getByText("4 · 84%")).toBeTruthy();
    expect(screen.getByText("12 à revoir")).toBeTruthy();
    expect(screen.getByText("3 · 7 cours")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Réviser maintenant \(12\)/i }));
    expect(onStartReview).toHaveBeenCalledTimes(1);

    // État "Révisions à jour" avec série prête à reprendre
    rerender(
      <MemoryRouter>
        <SessionFocusCard
          dueReviewCount={0}
          qcmSeriesCount={1}
          averageQcmScore={null}
          summariesCount={0}
          coursesCount={2}
          latestSeries={{
            id: "s-1",
            courseRootTitle: "Cardiologie",
            displayTitle: "Cardio — Insuffisance",
            questions: [],
            userAnswers: {},
            createdAt: "29/12/2026",
          } as never}
          latestSeriesProgress={{
            answered: 2,
            total: 8,
            scorePct: null,
            completionPct: 25,
          }}
          onStartReview={onStartReview}
        />
      </MemoryRouter>
    );
    expect(screen.getByText("Révisions à jour")).toBeTruthy();
    expect(screen.getByText("1 série")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Reprendre la série/i })).toBeTruthy();
  });

  it("MomentumCompanionCard : bascule 7 j / 28 j, cible d'orbes XP prioritaire, dock compagnon compact et timer de réplique", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onClickActivityCell = vi.fn();
    const onOpenBadges = vi.fn();

    const { container } = render(
      <MomentumCompanionCard
        activity28d={make28dCells()}
        activeDaysCount={10}
        dueReviewCount={3}
        streakDays={5}
        level={4}
        rankTitle="Externe"
        xpInCurrentLevel={120}
        xpRequiredForNextLevel={300}
        levelProgressPercent={40}
        unlockedBadgesCount={2}
        totalBadgesCount={48}
        onClickActivityCell={onClickActivityCell}
        onOpenBadges={onOpenBadges}
      />
    );

    expect(
      container.querySelector('[data-dragon-xp-target="true"][data-dragon-xp-priority="hero"]')
    ).not.toBeNull();

    // Vue 7 j par défaut -> clic sur aujourd'hui
    const btn7d = screen.getByRole("button", { name: "7 j" });
    const btn28d = screen.getByRole("button", { name: "28 j" });
    expect(btn7d.getAttribute("aria-pressed")).toBe("true");
    expect(btn28d.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: /28 déc\. : 6 actions/i }));
    expect(onClickActivityCell).toHaveBeenCalledTimes(1);
    expect(screen.getByText("28 déc. · 6 actions")).toBeTruthy();

    // Bascule instantanée vers 28 j sous reduced motion
    fireEvent.click(btn28d);
    expect(btn28d.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/10\/28 jours actifs/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /1 déc\. : 2 actions/i })).toBeTruthy();

    // Interactions compagnon & distinctions
    fireEvent.click(screen.getByTestId("dragon-mascot"));
    expect(screen.getByText("Rythme verrouillé !")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(3300);
    });
    expect(screen.queryByText("Rythme verrouillé !")).toBeNull();

    fireEvent.click(screen.getByText("Dragonnet").closest("button")!);
    expect(onOpenBadges).toHaveBeenCalledWith("dragon");

    fireEvent.click(screen.getByRole("button", { name: /Distinctions : 2 sur 48/i }));
    expect(onOpenBadges).toHaveBeenCalledWith("distinctions");

    act(() => {
      window.dispatchEvent(new CustomEvent(XP_ORB_LANDED_EVENT, { detail: { amount: 25 } }));
    });
  });

  it("findXpTargetCenter donne priorité à [data-dragon-xp-priority=\"hero\"] devant un médaillon sidebar antérieur", () => {
    const sidebarMedallion = document.createElement("div");
    sidebarMedallion.setAttribute("data-dragon-xp-target", "true");
    sidebarMedallion.getBoundingClientRect = () =>
      ({ left: 10, top: 10, width: 40, height: 40, right: 50, bottom: 50, x: 10, y: 10, toJSON: () => ({}) }) as DOMRect;

    const dockCard = document.createElement("div");
    dockCard.setAttribute("data-dragon-xp-target", "true");
    dockCard.setAttribute("data-dragon-xp-priority", "hero");
    dockCard.getBoundingClientRect = () =>
      ({ left: 820, top: 140, width: 320, height: 240, right: 1140, bottom: 380, x: 820, y: 140, toJSON: () => ({}) }) as DOMRect;

    document.body.appendChild(sidebarMedallion);
    document.body.appendChild(dockCard);
    try {
      expect(findXpTargetCenter()).toEqual({ x: 980, y: 260 });
    } finally {
      sidebarMedallion.remove();
      dockCard.remove();
    }
  });

  it("Dashboard Bento complet : 2 lignes, coches sombres lisibles, onglets WAI-ARIA clavier, objectifs CRUD, zéro double dock et zéro redondance", async () => {
    mockThemeState.studioTheme = "claude";
    mockThemeState.resolvedMode = "dark";
    document.documentElement.classList.add("dark");
    mockSupabaseState.summaries = [
      {
        id: "remote-sum-1",
        title: "Synthèse Distante Cardiologie",
        content: "Contenu distant vérifié",
        created_at: "2026-12-28T10:00:00Z",
      },
    ];
    mockSupabaseState.courses = [
      {
        id: "remote-course-1",
        title: "Cours Distant Neurologie",
        content: "Polycopié distant complet",
        created_at: "2026-12-28T09:00:00Z",
      },
    ];

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(screen.getByLabelText("Séance du jour et ateliers")).toBeTruthy();
    expect(screen.getByLabelText("Rythme d'étude et progression")).toBeTruthy();
    expect(screen.getByLabelText("Travaux récents")).toBeTruthy();
    expect(screen.getByLabelText("Objectifs du jour")).toBeTruthy();
    // Zéro double barre basse mobile, zéro barre ⌘K redondante, zéro 'DawJang Studio'
    expect(screen.queryByLabelText("Accès rapide mobile")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText(/DawJang Studio/i)).toBeNull();

    // Coches sombres lisibles sur desktop + popover mobile
    const desktopClaudeSwatch = screen.getByRole("button", { name: /Thème Claude Corail/i });
    expect(desktopClaudeSwatch.querySelector("svg")?.getAttribute("class") || "").toContain(
      "text-zinc-950"
    );
    fireEvent.click(screen.getByRole("button", { name: /Thèmes et ateliers rapides/i }));
    const allClaudeSwatches = await screen.findAllByRole("button", {
      name: /Thème Claude Corail/i,
    });
    expect(allClaudeSwatches.length).toBeGreaterThanOrEqual(2);
    for (const sw of allClaudeSwatches) {
      expect(sw.querySelector("svg")?.getAttribute("class") || "").toContain("text-zinc-950");
    }

    // Navigation clavier WAI-ARIA sur les onglets Travaux récents + liaison tab ↔ tabpanel
    const qcmTab = screen.getByRole("tab", { name: /QCM/i });
    const summariesTab = screen.getByRole("tab", { name: /Synthèses/i });
    const coursesTab = screen.getByRole("tab", { name: /Cours/i });
    const initialPanel = screen.getByRole("tabpanel");
    expect(qcmTab.id).toBeTruthy();
    expect(qcmTab.getAttribute("aria-controls")).toBe(initialPanel.id);
    expect(initialPanel.getAttribute("aria-labelledby")).toBe(qcmTab.id);

    fireEvent.keyDown(qcmTab, { key: "ArrowRight" });
    expect(summariesTab.getAttribute("aria-selected")).toBe("true");
    await waitFor(() => {
      expect(screen.getByText("Synthèse Distante Cardiologie")).toBeTruthy();
    });
    act(() => {
      window.dispatchEvent(new Event("hippocampus-stats-updated"));
    });
    expect(screen.getByText("Synthèse Distante Cardiologie")).toBeTruthy();

    fireEvent.keyDown(summariesTab, { key: "End" });
    expect(coursesTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Cours Distant Neurologie")).toBeTruthy();

    // Objectifs du jour : ajout + coche + suppression tactile
    fireEvent.click(screen.getByRole("button", { name: "Ajouter un objectif" }));
    const goalInput = screen.getByLabelText("Nouvel objectif du jour");
    fireEvent.change(goalInput, { target: { value: "Revoir SAPL" } });
    fireEvent.submit(goalInput.closest("form")!);
    expect(screen.getByText("Revoir SAPL")).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox", { name: "Revoir SAPL" }));
    const completedGoalBtn = screen.getByText("Revoir SAPL");
    expect(completedGoalBtn.className).toContain("text-muted-foreground");
    expect(completedGoalBtn.className).not.toContain("text-muted-foreground/70");

    const deleteBtn = screen.getByRole("button", { name: "Supprimer cet objectif" });
    expect(deleteBtn.className).toContain("[@media(hover:hover)]:opacity-0");
    fireEvent.click(deleteBtn);
    expect(screen.queryByText("Revoir SAPL")).toBeNull();
  });

  it("audit statique Tailwind v3, suppression des anciens composants obsolètes et châssis Layout mobile", () => {
    const deletedPaths = [
      "src/components/dashboard/DashboardHeroBanner.tsx",
      "src/components/dashboard/DragonSanctuaryCard.tsx",
      "src/components/dashboard/StudioFocusDeck.tsx",
      "src/components/dashboard/KineticStageHero.tsx",
      "src/components/dashboard/WorkbenchConsole.tsx",
      "src/components/dashboard/DashboardEditorialHero.tsx",
      "src/components/dashboard/StudioApertureDeck.tsx",
      "src/components/dashboard/StudioControlDeck.tsx",
    ];
    for (const rel of deletedPaths) {
      expect(fs.existsSync(path.join(ROOT, rel)), `${rel} doit être supprimé`).toBe(false);
    }

    const validTw3Opacities = new Set([
      "0", "5", "10", "15", "20", "25", "30", "35", "40", "45", "50",
      "55", "60", "65", "70", "75", "80", "85", "90", "95", "100",
    ]);
    const colorOpacityRegex =
      /\b(?:bg|border|text|ring|divide|from|via|to)-(?:white|black|foreground|background|primary|secondary|muted-foreground|card|border|zinc-\d+|slate-\d+|amber-\d+|emerald-\d+)\/(\d+)\b/g;

    const filesToAudit = [
      "src/pages/Dashboard.tsx",
      "src/components/dashboard/SessionFocusCard.tsx",
      "src/components/dashboard/MomentumCompanionCard.tsx",
      "src/components/Layout.tsx",
    ];
    for (const rel of filesToAudit) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src).not.toMatch(/\b(?:p|px|py|h|w)-(?:4\.5|13)\b/);
      expect(src).not.toContain("opacity-92");
      expect(src).not.toContain("ring-1.5");
      expect(src).not.toContain("DashboardEditorialHero");
      expect(src).not.toContain("StudioApertureDeck");
      expect(src).not.toContain("StudioControlDeck");

      let match: RegExpExecArray | null;
      colorOpacityRegex.lastIndex = 0;
      while ((match = colorOpacityRegex.exec(src)) !== null) {
        expect(
          validTw3Opacities.has(match[1]),
          `Invalid Tailwind v3 opacity utility "${match[0]}" in ${rel}`
        ).toBe(true);
      }
    }
  });
});

describe("Régressions critiques & importantes préservées sur Bento", () => {
  it("#1 Layout : le header mobile reste cliquable après scroll >32px sous prefers-reduced-motion", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Layout>
          <div style={{ height: 1200 }}>Contenu Dashboard</div>
        </Layout>
      </MemoryRouter>
    );

    const main = container.querySelector('main[data-app-scroll-container="true"]') as HTMLElement;
    Object.defineProperty(main, "scrollTop", { value: 80, writable: true, configurable: true });
    fireEvent.scroll(main);

    const header = container.querySelector("header") as HTMLElement;
    expect(header.className).not.toContain("pointer-events-none");
  });

  it("#2 Dashboard : parseTimestampToDayKey et rythme 7j/28j comptent QCM FR, résumés 'Aujourd'hui' et dailyActivityLog", () => {
    expect(parseTimestampToDayKey("05/12/2026")).toBe("2026-12-05");
    expect(parseTimestampToDayKey("29/12/2026 à 17:45")).toBe("2026-12-29");
    expect(parseTimestampToDayKey("À l'instant")).toBeTruthy();

    mockGamificationState.streakDays = 0;
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    const todayIso = `${yyyy}-${mm}-${dd}`;
    mockGamificationState.stats = { metrics: { dailyActivityLog: { [todayIso]: 4 } } };

    localStorage.setItem(
      "dawjang_qcm_series_v2",
      JSON.stringify([
        {
          id: "qcm-fr-date",
          courseRootTitle: "Cardiologie",
          displayTitle: "Cardio FR",
          createdAt: `${dd}/${mm}/${yyyy} à 17:45`,
          questions: [{ id: "q1" }, { id: "q2" }],
          userAnswers: {
            q1: { validated: true, isCorrect: true },
            q2: { validated: true, isCorrect: false },
          },
        },
      ])
    );
    localStorage.setItem(
      LOCAL_SUMMARIES_KEY,
      JSON.stringify([
        {
          id: "sum-today",
          title: "Synthèse du jour",
          subject: "Cardio",
          updatedAt: "Aujourd'hui",
          wordCount: 320,
          doctrineLabel: "Objectifs",
          htmlContent: "<p>OK</p>",
        },
      ])
    );

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(screen.queryByText(/0 action cette semaine/i)).toBeNull();
    expect(screen.getByText(/actions cette semaine/i)).toBeTruthy();
  });

  it("#3 Robustesse localStorage partiel : 0 crash sans wordCount/title dans Travaux récents", () => {
    localStorage.setItem(
      "dawjang_qcm_series_v2",
      JSON.stringify([{ id: "legacy-s", questions: [], userAnswers: {} }])
    );
    localStorage.setItem(
      LOCAL_SUMMARIES_KEY,
      JSON.stringify([{ id: "legacy-sum" }])
    );
    localStorage.setItem(
      COURSES_STORAGE_KEY,
      JSON.stringify([{ id: "legacy-c" }])
    );

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(() => {
      fireEvent.click(screen.getByRole("tab", { name: /Synthèses/i }));
      fireEvent.click(screen.getByRole("tab", { name: /Cours/i }));
    }).not.toThrow();
  });

  it("#5, #6 & #9 Dashboard : zéro troncature à 12, filtrage tombstones distants et sync temps réel", async () => {
    const fifteenSummaries = Array.from({ length: 15 }, (_, i) => ({
      id: `sum-${i + 1}`,
      title: `Synthèse Numéro ${i + 1}`,
      subject: "Hématologie",
      updatedAt: "2026-12-28",
      wordCount: 200,
      doctrineLabel: "Objectifs",
      htmlContent: "<p>x</p>",
    }));
    const fifteenCourses = Array.from({ length: 15 }, (_, i) => ({
      id: `course-${i + 1}`,
      code: `C${i + 1}`,
      title: `Cours Numéro ${i + 1}`,
      subject: "Hématologie",
      updatedAt: "2026-12-28",
      wordCount: 400,
      content: "texte",
    }));
    localStorage.setItem(LOCAL_SUMMARIES_KEY, JSON.stringify(fifteenSummaries));
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(fifteenCourses));
    localStorage.setItem(
      "dawjang_deleted_tombstones_v1",
      JSON.stringify({
        quiz: [],
        flashcard: [],
        summary: ["remote-sum-deleted"],
        course: ["remote-course-deleted"],
      })
    );
    mockSupabaseState.summaries = [
      {
        id: "remote-sum-deleted",
        title: "Synthèse Fantôme Supprimée",
        content: "ne doit pas revenir",
        created_at: "2026-12-28T10:00:00Z",
      },
    ];
    mockSupabaseState.courses = [
      {
        id: "remote-course-deleted",
        title: "Cours Fantôme Supprimé",
        content: "ne doit pas revenir",
        created_at: "2026-12-28T10:00:00Z",
      },
    ];

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(screen.getByRole("tab", { name: /Synthèses/i }).textContent).toContain("15");
    expect(screen.getByRole("tab", { name: /Cours/i }).textContent).toContain("15");

    fireEvent.click(screen.getByRole("tab", { name: /Synthèses/i }));
    await waitFor(() => {
      expect(screen.queryByText("Synthèse Fantôme Supprimée")).toBeNull();
    });

    localStorage.setItem(
      LOCAL_SUMMARIES_KEY,
      JSON.stringify([
        ...fifteenSummaries,
        {
          id: "sum-live-16",
          title: "Synthèse Live 16",
          subject: "Cardio",
          updatedAt: "Aujourd'hui",
          wordCount: 300,
          doctrineLabel: "Objectifs",
          htmlContent: "<p>ok</p>",
        },
      ])
    );
    act(() => {
      window.dispatchEvent(new Event("dawjang_summaries_updated"));
    });
    expect(screen.getByRole("tab", { name: /Synthèses/i }).textContent).toContain("16");

    const dashSrc = fs.readFileSync(path.join(ROOT, "src/pages/Dashboard.tsx"), "utf8");
    expect(dashSrc).not.toContain('localStorage.getItem("hippocampus_user_avatar_url")');
  });

  it("#10 formatCourseDate : gère 0, NaN, négatifs et timestamps numériques/chaînes", () => {
    expect(formatCourseDate(0)).toBe("Aujourd'hui");
    expect(formatCourseDate(-500)).toBe("Aujourd'hui");
    expect(formatCourseDate(Number.NaN)).toBe("Aujourd'hui");
    expect(formatCourseDate("1735390000000")).toContain("2024");
    expect(formatCourseDate(Date.UTC(2026, 11, 28, 12, 0, 0))).toContain("2026");
  });
});
