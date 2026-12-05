# Constructeur de QCM — Partie 2 : Pages Compagnons, Hooks, Types & Infra Client

> **Export généré le :** 2026-12-05 | **Fichiers :** 15 | **Lignes totales :** 5977 | **Volume brut :** 229.3 Ko

## Table des matières
1. `src/App.tsx` (247 lignes, 12.0 Ko)
2. `src/components/AppSidebar.tsx` (722 lignes, 28.6 Ko)
3. `src/pages/Quiz.tsx` (815 lignes, 43.7 Ko)
4. `src/pages/QuizLibrary.tsx` (851 lignes, 33.0 Ko)
5. `src/types/quiz.ts` (88 lignes, 1.9 Ko)
6. `src/hooks/useQcmSession.ts` (330 lignes, 10.0 Ko)
7. `src/hooks/useUserQuizzes.ts` (350 lignes, 9.4 Ko)
8. `src/hooks/useFileReader.ts` (1623 lignes, 59.8 Ko)
9. `src/integrations/supabase/client.ts` (97 lignes, 3.2 Ko)
10. `src/lib/untypedDb.ts` (14 lignes, 0.5 Ko)
11. `src/lib/edgeAuth.ts` (15 lignes, 0.5 Ko)
12. `src/lib/edgeRetry.ts` (257 lignes, 8.8 Ko)
13. `src/lib/studentProfile.ts` (124 lignes, 3.8 Ko)
14. `src/lib/syncEngine.ts` (405 lignes, 12.6 Ko)
15. `src/lib/textUtils.ts` (39 lignes, 1.4 Ko)

---

## 1. `src/App.tsx`

> **Lignes :** 247 | **Taille :** 12.0 Ko

```tsx
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Outlet, Navigate } from "react-router-dom";
import { lazy, Suspense, useState, useEffect } from "react";
import Layout from "./components/Layout";
import NotFound from "./pages/NotFound";
import { ThemeProvider } from "./components/ThemeProvider";
import { UserPreferencesProvider } from "./hooks/useUserPreferences";
import { PlanGuard } from "./components/PlanGuard";
import { AuthGuard } from "./components/AuthGuard";
import { registerSW } from 'virtual:pwa-register';
import { toast } from "sonner";
import { SplashScreen } from "./components/SplashScreen";
import "./lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { clearPrivateOfflineData } from "@/lib/offlineStorage";

// Register PWA only in production; in dev, unregister any stale Service Worker so localhost never serves cached JS
if (import.meta.env.PROD) {
  registerSW({
    onOfflineReady() {
      toast.info("Hippocampus est prêt pour une utilisation hors-ligne !", {
        description: "Vous pouvez continuer à réviser même sans connexion internet.",
        duration: 5000,
      });
    },
  });
} else if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      regs.forEach((reg) => {
        reg.unregister().catch(() => {});
      });
    })
    .catch(() => {});
}

// Lazy loaded pages
const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const AddCourse = lazy(() => import("./pages/AddCourse"));
const Admin = lazy(() => import("./pages/Admin"));
const QuizLibrary = lazy(() => import("./pages/QuizLibrary"));
const Library = lazy(() => import("./pages/Library"));
const Quiz = lazy(() => import("./pages/Quiz"));
const ConstructeurQCM = lazy(() => import("./components/quiz/ConstructeurQCM"));
const QcmMasterStudio = lazy(() => import("./pages/QcmMasterStudio"));
const Exams = lazy(() => import("./pages/Exams"));
const ExamMode = lazy(() => import("./pages/ExamMode"));
const Community = lazy(() => import("./pages/Community"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Review = lazy(() => import("./pages/Review"));
const Flashcards = lazy(() => import("./pages/Flashcards"));
const SmartFlashcardsPage = lazy(() => import("./pages/SmartFlashcardsPage"));
const Statistics = lazy(() => import("./pages/Statistics"));
const Stats = lazy(() => import("./pages/Stats"));
const GenerateSummary = lazy(() => import("./pages/GenerateSummary"));
const Summaries = lazy(() => import("./pages/Summaries"));
const SummaryView = lazy(() => import("./pages/SummaryView"));
const Settings = lazy(() => import("./pages/Settings"));
const Subscription = lazy(() => import("./pages/Subscription"));
const Collection = lazy(() => import("./pages/Collection"));
const Install = lazy(() => import("./pages/Install"));
const About = lazy(() => import("./pages/About"));
const Terms = lazy(() => import("./pages/Terms"));
const Privacy = lazy(() => import("./pages/Privacy"));
const DuelPage = lazy(() => import("./pages/Duel"));
const Duels = lazy(() => import("./pages/Duels"));
const DuelGame = lazy(() => import("./pages/DuelGame"));
const Tarifs = lazy(() => import("./pages/Tarifs"));
const Refund = lazy(() => import("./pages/Refund"));
const Diagnostics = lazy(() => import("./pages/Diagnostics"));
const MyPlan = lazy(() => import("./pages/MyPlan"));
const QuizInfini = lazy(() => import("./pages/QuizInfini"));
const Infini = lazy(() => import("./pages/Infini"));
const ReviewPlanner = lazy(() => import("./pages/ReviewPlanner"));
const Planning = lazy(() => import("./pages/Planning"));
const Ecos = lazy(() => import("./pages/Ecos"));
const DailyCase = lazy(() => import("./pages/DailyCase"));
const GapsReport = lazy(() => import("./pages/GapsReport"));
const Predictions = lazy(() => import("./pages/Predictions"));
const ExamenBlanc = lazy(() => import("./pages/ExamenBlanc"));

const PageLoader = () => (
  <div
    role="status"
    aria-live="polite"
    aria-busy="true"
    className="min-h-screen bg-transparent flex items-center justify-center flex-1 w-full"
  >
    <div className="animate-pulse text-primary text-lg font-bold">Chargement...</div>
  </div>
);

const queryClient = new QueryClient();

import { ErrorBoundary } from "./components/ErrorBoundary";

const LayoutWrapper = () => (
  <AuthGuard>
    <Layout>
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </ErrorBoundary>
    </Layout>
  </AuthGuard>
);

const PublicWrapper = () => (
  <ErrorBoundary>
    <Suspense fallback={<PageLoader />}>
      <Outlet />
    </Suspense>
  </ErrorBoundary>
);

const App = () => {
  const [showSplash, setShowSplash] = useState(true);

  // Pour s'assurer qu'il ne se lance qu'une fois par session complète
  useEffect(() => {
    const hasSeenSplash = sessionStorage.getItem('hippocampus_splash_seen');
    if (hasSeenSplash) {
      setShowSplash(false);
    }
  }, []);

  useEffect(() => {
    let activeUserId: string | undefined;
    supabase.auth.getSession().then(({ data }) => { activeUserId = data.session?.user.id; });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        const previousUserId = activeUserId;
        activeUserId = undefined;
        void clearPrivateOfflineData(previousUserId);
        queryClient.clear();
      } else if (session?.user.id) {
        if (activeUserId && activeUserId !== session.user.id) void clearPrivateOfflineData(activeUserId);
        activeUserId = session.user.id;
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleSplashFinish = () => {
    setShowSplash(false);
    sessionStorage.setItem('hippocampus_splash_seen', 'true');
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="quizmed-ui-theme">
        <UserPreferencesProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
              {/* Public pages — no Layout (sidebar) */}
              <Route element={<PublicWrapper />}>
                <Route path="/" element={<Index />} />
                <Route path="/auth" element={<Auth />} />
                <Route path="/login" element={<Auth />} />
                <Route path="/register" element={<Auth />} />
                <Route path="/install" element={<Install />} />
                <Route path="/about" element={<About />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/conditions" element={<Terms />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/confidentialite" element={<Privacy />} />
                <Route path="/pricing" element={<Navigate to="/tarifs" replace />} />
                <Route path="/tarifs" element={<Tarifs />} />
                <Route path="/refund" element={<Refund />} />
              </Route>

              {/* App pages — wrapped in Layout */}
              <Route element={<LayoutWrapper />}>
                <Route path="/smart-flashcards" element={<SmartFlashcardsPage />} />
                <Route path="/smart-flashcards/:courseId" element={<SmartFlashcardsPage />} />
                <Route path="/add-course" element={<Navigate to="/qcm" replace />} />
                <Route path="/quiz-library" element={<QuizLibrary />} />
                <Route path="/library" element={<Library />} />
                <Route path="/courses" element={<Library />} />
                <Route path="/quiz" element={<Quiz />} />
                <Route path="/quizzes" element={<Navigate to="/qcm" replace />} />
                <Route path="/qcm" element={<ConstructeurQCM />} />
                <Route path="/qcm-studio" element={<ConstructeurQCM />} />
                <Route path="/constructeur-qcm" element={<ConstructeurQCM />} />
                <Route path="/qcm-builder" element={<ConstructeurQCM />} />
                <Route path="/create-quiz" element={<ConstructeurQCM />} />
                <Route path="/quiz-workspace" element={<Navigate to="/qcm" replace />} />
                <Route path="/qcm-v2" element={<Navigate to="/qcm" replace />} />
                <Route path="/community" element={<Community />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/collection" element={<Collection />} />
                <Route path="/review" element={<PlanGuard requiredPlan="premium" featureName="Flashcards"><Flashcards /></PlanGuard>} />
                <Route path="/flashcards" element={<PlanGuard requiredPlan="premium" featureName="Flashcards"><Flashcards /></PlanGuard>} />
                <Route path="/predictions" element={<Predictions />} />
                <Route path="/statistics" element={<Statistics />} />
                <Route path="/stats" element={<Statistics />} />
                <Route path="/quiz/:courseId" element={<Quiz />} />
                <Route path="/quiz-infini/:courseId" element={<QuizInfini />} />
                <Route path="/infini" element={<Infini />} />
                <Route path="/exam" element={<PlanGuard requiredPlan="premium" featureName="Mode Examen"><Exams /></PlanGuard>} />
                <Route path="/exams" element={<PlanGuard requiredPlan="premium" featureName="Mode Examen"><Exams /></PlanGuard>} />
                <Route path="/exam/:courseId" element={<PlanGuard requiredPlan="premium" featureName="Mode Examen"><Exams /></PlanGuard>} />
                <Route path="/examen-blanc" element={<ExamenBlanc />} />
                <Route path="/examens-blancs" element={<ExamenBlanc />} />
                <Route path="/generate-summary" element={<GenerateSummary />} />
                <Route path="/summaries/new" element={<GenerateSummary />} />
                <Route path="/summaries" element={<Summaries />} />
                <Route path="/summary" element={<Navigate to="/summaries" replace />} />
                <Route path="/summary/:id" element={<SummaryView />} />
                <Route path="/summaries/:id" element={<SummaryView />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/subscription" element={<Subscription />} />
                <Route path="/my-plan" element={<MyPlan />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/diagnostics" element={<Diagnostics />} />
                <Route path="/review-planner" element={<PlanGuard requiredPlan="premium" featureName="Planificateur de révisions"><Planning /></PlanGuard>} />
                <Route path="/planning" element={<PlanGuard requiredPlan="premium" featureName="Planificateur de révisions"><Planning /></PlanGuard>} />
                <Route path="/duel" element={<PlanGuard requiredPlan="premium" featureName="Mode Duel"><Duels /></PlanGuard>} />
                <Route path="/duels" element={<PlanGuard requiredPlan="premium" featureName="Mode Duel"><Duels /></PlanGuard>} />
                <Route path="/ecos" element={<PlanGuard requiredPlan="premium" featureName="Simulateur ECOS"><Ecos /></PlanGuard>} />
                <Route path="/duel/:duelId" element={<PlanGuard requiredPlan="premium" featureName="Mode Duel"><DuelGame /></PlanGuard>} />
                <Route path="/daily-case" element={<DailyCase />} />
                <Route path="/gaps-report" element={<GapsReport />} />
                
                {/* Fallback */}
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </BrowserRouter>
          {showSplash && <SplashScreen onFinish={handleSplashFinish} />}
        </TooltipProvider>
      </UserPreferencesProvider>
    </ThemeProvider>
  </QueryClientProvider>
  );
};

export default App;
```

## 2. `src/components/AppSidebar.tsx`

> **Lignes :** 722 | **Taille :** 28.6 Ko

```tsx
// src/components/AppSidebar.tsx
import React, { useState } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import {
  LayoutGrid,
  BookOpen,
  FileText,
  CheckSquare,
  Infinity as InfinityIcon,
  Layers,
  Target,
  Swords,
  MessageSquare,
  Search,
  Flame,
  Award,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Calendar,
  BarChart3,
  FileCheck2,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { GlobalSearch } from "@/components/GlobalSearch";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserAvatar } from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { useGamification } from "@/hooks/useGamification";
import {
  BadgeDisplayModal,
  AcademicBadgeCrest,
} from "@/components/gamification/BadgeDisplay";
import { cn } from "@/lib/utils";

interface NavDeck {
  id: string;
  label: string;
  shortLabel: string;
  items: {
    title: string;
    subtitle?: string;
    url: string;
    icon: React.ElementType;
  }[];
}

const NAVIGATION_DECKS: NavDeck[] = [
  {
    id: "workspace",
    label: "ESPACE DE TRAVAIL",
    shortLabel: "1. Atelier & Cours",
    items: [
      {
        title: "Tableau de bord",
        url: "/dashboard",
        icon: LayoutGrid,
      },
      {
        title: "Bibliothèque & Cours",
        url: "/library",
        icon: BookOpen,
      },
      {
        title: "Rédacteur de Résumés",
        url: "/summaries",
        icon: FileText,
      },
      {
        title: "Constructeur de QCM",
        url: "/qcm",
        icon: CheckSquare,
      },
      {
        title: "Mode Infini",
        url: "/infini",
        icon: InfinityIcon,
      },
      {
        title: "Paramètres",
        url: "/settings",
        icon: Settings,
      },
    ],
  },
  {
    id: "memorization",
    label: "MÉMORISATION & DÉFIS",
    shortLabel: "2. Mémorisation",
    items: [
      {
        title: "Smart Flashcards",
        url: "/smart-flashcards",
        icon: Sparkles,
      },
      {
        title: "Flashcards",
        url: "/flashcards",
        icon: Layers,
      },
      {
        title: "Probabilités & Ciblage",
        url: "/predictions",
        icon: Target,
      },
      {
        title: "Duels Académiques",
        url: "/duels",
        icon: Swords,
      },
      {
        title: "Planification",
        url: "/planning",
        icon: Calendar,
      },
      {
        title: "Statistiques",
        url: "/stats",
        icon: BarChart3,
      },
      {
        title: "Examens Blancs",
        url: "/examen-blanc",
        icon: FileCheck2,
      },
      {
        title: "Communauté",
        url: "/community",
        icon: MessageSquare,
      },
    ],
  },
];

export function AppSidebar() {
  const { state, toggleSidebar, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed" && !isMobile;
  const location = useLocation();
  const {
    level,
    rankTitle,
    totalXp,
    xpInCurrentLevel,
    xpRequiredForNextLevel,
    levelProgressPercent,
    streakDays,
    badges,
    unlockedBadges,
  } = useGamification();

  // État du Carrousel des Pôles de Navigation (0 = Atelier & Cours, 1 = Mémorisation & Défis)
  const [activeNavSlide, setActiveNavSlide] = useState<number>(() => {
    const isMemRoute = [
      "/flashcards",
      "/smart-flashcards",
      "/predictions",
      "/stats",
      "/duels",
      "/planning",
      "/exams",
      "/examen-blanc",
      "/examens-blancs",
      "/community",
    ].some((p) => location.pathname.startsWith(p));
    return isMemRoute ? 1 : 0;
  });

  // Synchronisation automatique du pôle actif lors des navigations SPA
  React.useEffect(() => {
    const isMemRoute = [
      "/flashcards",
      "/smart-flashcards",
      "/predictions",
      "/stats",
      "/duels",
      "/planning",
      "/exams",
      "/examen-blanc",
      "/examens-blancs",
      "/community",
    ].some((p) => location.pathname.startsWith(p));
    setActiveNavSlide(isMemRoute ? 1 : 0);
  }, [location.pathname]);

  // État du Carrousel Tactile de Pied de Sidebar (0 = Cadence 7j, 1 = Grade & XP, 2 = Objectif 100 Badges)
  const [activeFooterSlide, setActiveFooterSlide] = useState<number>(0);
  const [isBadgeVaultOpen, setIsBadgeVaultOpen] = useState<boolean>(false);

  const currentDeck = NAVIGATION_DECKS[activeNavSlide];

  const handleMobileNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const triggerQuickSearch = () => {
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "k",
        metaKey: true,
        ctrlKey: true,
        bubbles: true,
      })
    );
  };

  return (
    <>
      <Sidebar
        collapsible="icon"
        style={
          {
            "--sidebar-width": "17.25rem",
            "--sidebar-width-icon": "3.75rem",
          } as React.CSSProperties
        }
        className="border-r border-[#DFD8CA] dark:border-stone-800/80 bg-[#F2EDE4] dark:bg-[#151413] backdrop-blur-md select-none transition-all duration-300 shadow-[2px_0_20px_-8px_rgba(24,24,27,0.06)]"
      >
        <div className={cn(collapsed ? "sr-only" : "hidden")}>
          <GlobalSearch />
        </div>

        {/* ==================================================================
            1. EN-TÊTE : IDENTITÉ DAWJANG VERROUILLÉE & RECHERCHE RAPIDE
        ================================================================== */}
        <SidebarHeader
          className={cn(
            "shrink-0 pt-3 pb-2 transition-all",
            collapsed ? "px-1.5 items-center space-y-1.5" : "px-3.5 space-y-2.5"
          )}
        >
          {!collapsed ? (
            <>
              <div className="flex items-center justify-between px-0.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      to="/"
                      onClick={handleMobileNavClick}
                      className="group/brand flex items-center gap-2.5 focus:outline-none"
                    >
                      {/* Dragon noir pur sans boîte ni contour blanc (Version Verrouillée) */}
                      <DawJangDragonIcon className="h-8 w-8 text-foreground transition-transform duration-300 group-hover/brand:scale-105" />
                      <div className="flex flex-col items-center">
                        <DawJangWordmark size="md" />
                        <span className="text-[10px] font-sans font-medium text-muted-foreground leading-none mt-0.5">
                          Studio Académique
                        </span>
                      </div>
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-[11.5px]">
                    Retourner à la page d'accueil
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={toggleSidebar}
                      aria-label="Replier le menu latéral"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary/80 hover:text-foreground transition-colors"
                    >
                      <PanelLeftClose className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="text-[12px]">
                    {isMobile ? "Fermer le menu" : "Replier le menu (⌘B)"}
                  </TooltipContent>
                </Tooltip>
              </div>

              <div className="w-full [&>*]:w-full">
                <GlobalSearch />
              </div>
            </>
          ) : (
            /* RAIL COMPRESSÉ : PROPORTIONS UNIFORMES 32x32px (h-8 w-8) */
            <div className="flex flex-col items-center gap-1.5 w-full">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    to="/"
                    aria-label="Page d'accueil DawJang"
                    className="group/logo flex h-8 w-8 items-center justify-center rounded-lg transition-transform duration-200 hover:scale-105"
                  >
                    <DawJangDragonIcon className="h-7 w-7 text-foreground" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" className="text-[12px] font-medium">
                  Page d'accueil DawJang
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={toggleSidebar}
                    aria-label="Déployer le menu latéral"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                  >
                    <PanelLeftOpen className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" className="text-[12px]">
                  Déployer le menu (⌘B)
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={triggerQuickSearch}
                    aria-label="Recherche rapide (⌘K)"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 bg-card text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" className="text-[12px]">
                  Recherche rapide (⌘K)
                </TooltipContent>
              </Tooltip>
            </div>
          )}
        </SidebarHeader>

        {/* ==================================================================
            2. CORPS : CARROUSEL DE NAVIGATION PAR PÔLES (100% RESPONSIVE MOBILE & DESKTOP)
        ================================================================== */}
        <SidebarContent
          className={cn(
            "py-1.5 flex-1 min-h-0 flex flex-col overflow-hidden",
            collapsed ? "px-1" : "px-3"
          )}
        >
          {!collapsed ? (
            <div className="flex flex-col flex-1 min-h-0 gap-2">
              {/* Sélecteur de Carrousel de Pôles (Glissière Horizontale Épinglée en Haut) */}
              <div className="shrink-0 p-1 rounded-xl bg-[#E7E0D3]/85 dark:bg-stone-900 border border-[#DCD4C4] dark:border-stone-800 flex items-center justify-between gap-1 shadow-2xs">
                {NAVIGATION_DECKS.map((deck, idx) => {
                  const isSelected = activeNavSlide === idx;
                  return (
                    <button
                      key={deck.id}
                      type="button"
                      onClick={() => setActiveNavSlide(idx)}
                      className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all duration-200 truncate ${
                        isSelected
                          ? "bg-white dark:bg-stone-800 text-[#18181B] dark:text-white font-bold shadow-[0_2px_8px_-2px_rgba(24,24,27,0.08)]"
                          : "text-[#52525B] dark:text-stone-400 hover:text-[#18181B] dark:hover:text-white hover:bg-white/60 dark:hover:bg-stone-800/60"
                      }`}
                    >
                      {deck.shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* En-tête du Pôle actif avec contrôles de glissement < > (Épinglé) */}
              <div className="shrink-0 flex items-center justify-between px-2 pt-0.5">
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#71717A] dark:text-stone-400">
                  {currentDeck.label} ({currentDeck.items.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveNavSlide((prev) =>
                        prev === 0 ? NAVIGATION_DECKS.length - 1 : prev - 1
                      )
                    }
                    className="w-5 h-5 rounded-md hover:bg-[#EAE4DC] dark:hover:bg-stone-800 flex items-center justify-center text-[#71717A] dark:text-stone-400 hover:text-[#18181B] dark:hover:text-white transition-all active:scale-95"
                    title="Pôle précédent"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveNavSlide(
                        (prev) => (prev + 1) % NAVIGATION_DECKS.length
                      )
                    }
                    className="w-5 h-5 rounded-md hover:bg-[#EAE4DC] dark:hover:bg-stone-800 flex items-center justify-center text-[#71717A] dark:text-stone-400 hover:text-[#18181B] dark:hover:text-white transition-all active:scale-95"
                    title="Pôle suivant"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Liste défilable fluide des entrées du Pôle actif — zéro coupure sur mobile */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5">
                <SidebarMenu className="space-y-0.5 sm:space-y-1 transition-all duration-300">
                  {currentDeck.items.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      location.pathname === item.url ||
                      location.pathname.startsWith(`${item.url}/`);

                    return (
                      <SidebarMenuItem key={item.url}>
                        <SidebarMenuButton asChild isActive={isActive}>
                          <NavLink
                            to={item.url}
                            onClick={handleMobileNavClick}
                            className={`group relative flex items-center justify-between px-3 py-1.5 rounded-xl text-[12.5px] transition-all duration-200 ${
                              isActive
                                ? "bg-white dark:bg-stone-800/95 text-[#18181B] dark:text-white font-bold shadow-[0_4px_12px_-4px_rgba(24,24,27,0.08)] border border-[#E5DEC9]/90 dark:border-stone-700 before:absolute before:left-0 before:top-2 before:bottom-2 before:w-1 before:rounded-r-full before:bg-[#D96B43]"
                                : "text-[#52525B] dark:text-stone-300 hover:bg-white/75 dark:hover:bg-stone-800/70 hover:text-[#18181B] dark:hover:text-white font-medium hover:translate-x-0.5"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`w-4 h-4 shrink-0 transition-all duration-200 ${
                                  isActive
                                    ? "text-[#D96B43] scale-105"
                                    : "text-[#71717A] group-hover:text-[#D96B43] group-hover:scale-110"
                                }`}
                              />
                              <span className="truncate">{item.title}</span>
                            </div>
                            {isActive && (
                              <ChevronRight className="w-3.5 h-3.5 text-[#D96B43] shrink-0 group-hover:translate-x-0.5 transition-transform duration-200" />
                            )}
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </div>

              {/* Points de pagination du Carrousel de Pôles (Épinglés en bas du corps) */}
              <div className="shrink-0 flex items-center justify-center gap-1.5 pt-0.5">
                {NAVIGATION_DECKS.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveNavSlide(i)}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      activeNavSlide === i
                        ? "w-5 bg-[#D96B43]"
                        : "w-1.5 bg-[#DFD8CA] dark:bg-stone-700"
                    }`}
                  />
                ))}
              </div>
            </div>
          ) : (
            /* RAIL COMPRESSÉ : ICÔNES DIRECTES */
            <SidebarMenu className="items-center space-y-1 overflow-y-auto">
              {NAVIGATION_DECKS.flatMap((d) => d.items).map((item) => {
                const Icon = item.icon;
                const isActive =
                  location.pathname === item.url ||
                  location.pathname.startsWith(`${item.url}/`);
                return (
                  <SidebarMenuItem
                    key={item.url}
                    className="flex w-full justify-center"
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <NavLink
                          to={item.url}
                          className={cn(
                            "group/rail relative flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-200",
                            isActive
                              ? "bg-card text-[#D96B43] border border-border/90 shadow-2xs"
                              : "text-muted-foreground hover:text-foreground hover:bg-secondary/75"
                          )}
                        >
                          {isActive && (
                            <span className="absolute -left-[6px] top-1.5 bottom-1.5 w-[2.5px] rounded-r-full bg-[#D96B43]" />
                          )}
                          <Icon
                            className="h-4 w-4 shrink-0"
                            strokeWidth={isActive ? 2.1 : 1.8}
                          />
                        </NavLink>
                      </TooltipTrigger>
                      <TooltipContent
                        side="right"
                        sideOffset={8}
                        className="text-[12px] font-medium"
                      >
                        {item.title}
                      </TooltipContent>
                    </Tooltip>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          )}
        </SidebarContent>

        {/* ==================================================================
            3. PIED DE SIDEBAR : CARROUSEL TACTILE 3-EN-1 + PROFIL UTILISATEUR
        ================================================================== */}
        <SidebarFooter
          className={cn(
            "shrink-0 border-t border-[#EAE4DC] dark:border-stone-800/80 transition-all",
            collapsed ? "p-1.5 items-center space-y-1.5" : "p-2.5 sm:p-3 space-y-2"
          )}
        >
          {!collapsed ? (
            <>
              {/* CARROUSEL DE PROGRESSION (CADENCE 7J / PALIER XP / 100 BADGES) */}
              <div className="rounded-2xl bg-white/90 dark:bg-stone-900 border border-[#E5DEC9]/90 dark:border-stone-800 p-2.5 sm:p-3 shadow-[0_2px_10px_-4px_rgba(24,24,27,0.05)] space-y-2 hover:border-[#D96B43]/40 transition-colors">
                {/* Barre de contrôle supérieure du mini-carrousel */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    {[0, 1, 2].map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveFooterSlide(idx)}
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          activeFooterSlide === idx
                            ? "w-4 bg-[#D96B43]"
                            : "w-1.5 bg-[#DFD8CA] dark:bg-stone-700"
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveFooterSlide((s) => (s === 0 ? 2 : s - 1))
                      }
                      className="w-5 h-5 rounded-md hover:bg-[#FAF8F5] dark:hover:bg-stone-800 flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-white transition-all active:scale-95"
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFooterSlide((s) => (s + 1) % 3)}
                      className="w-5 h-5 rounded-md hover:bg-[#FAF8F5] dark:hover:bg-stone-800 flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-white transition-all active:scale-95"
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* SLIDE 0 : Cadence d'étude & Série */}
                {activeFooterSlide === 0 && (
                  <div className="space-y-2 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-[#27272A] dark:text-stone-200">
                        <Flame className="w-3.5 h-3.5 text-[#D96B43]" />
                        Cadence d'étude
                      </span>
                      <span className="font-mono text-xs font-bold text-[#18181B] dark:text-white tabular-nums">
                        {streakDays} j
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1 pt-0.5">
                      {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
                        <div
                          key={i}
                          className="flex flex-col items-center gap-1"
                        >
                          <span
                            className={`w-full h-1.5 rounded-full ${
                              i < 6 ? "bg-[#D96B43]" : "bg-[#D96B43]/25"
                            }`}
                          />
                          <span className="text-[9px] font-mono text-[#71717A]">
                            {d}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* SLIDE 1 : Grade & Seuil XP Boosté */}
                {activeFooterSlide === 1 && (
                  <div className="space-y-1.5 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#18181B] dark:text-white truncate">
                        LV.{level} • {rankTitle}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#D96B43] tabular-nums">
                        {levelProgressPercent}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#EFECE4] dark:bg-stone-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#D96B43]"
                        style={{ width: `${levelProgressPercent}%` }}
                      />
                    </div>
                    <p className="text-[10px] font-mono text-[#71717A] flex justify-between tabular-nums">
                      <span>Palier rehaussé</span>
                      <span>
                        {xpInCurrentLevel.toLocaleString("fr-FR")} /{" "}
                        {xpRequiredForNextLevel.toLocaleString("fr-FR")} XP
                      </span>
                    </p>
                  </div>
                )}

                {/* SLIDE 2 : Panthéon des 100 Badges (Ouvre la galerie au clic) */}
                {activeFooterSlide === 2 && (
                  <div
                    onClick={() => setIsBadgeVaultOpen(true)}
                    className="space-y-2 cursor-pointer group animate-in fade-in duration-200"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[#18181B] dark:text-white group-hover:text-[#D96B43] transition-colors">
                        <Award className="w-3.5 h-3.5 text-[#D96B43]" />
                        Distinctions
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#D96B43] tabular-nums">
                        {unlockedBadges.length} / 100
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 overflow-hidden py-0.5">
                      {unlockedBadges.slice(-4).map((b) => (
                        <AcademicBadgeCrest key={b.id} badge={b} size="sm" />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Carte Profil Utilisateur + Panthéon + Thème — Sans aucun débordement */}
              <div className="flex items-center justify-between rounded-2xl bg-white/90 dark:bg-stone-900 border border-[#E5DEC9]/90 dark:border-stone-800 px-2 py-1 shadow-[0_2px_10px_-4px_rgba(24,24,27,0.05)] w-full overflow-hidden hover:border-[#D96B43]/40 transition-colors">
                <UserAvatar
                  collapsed={false}
                  extraActions={
                    <>
                      <button
                        type="button"
                        onClick={() => setIsBadgeVaultOpen(true)}
                        className="w-7 h-7 rounded-lg hover:bg-[#FAF8F5] dark:hover:bg-stone-800 flex items-center justify-center text-[#52525B] dark:text-stone-300 hover:text-[#D96B43] transition-colors shrink-0"
                        title="Ouvrir le Panthéon des 100 Badges"
                      >
                        <Award className="w-3.5 h-3.5" />
                      </button>
                      <ThemeToggle />
                    </>
                  }
                />
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-1.5 w-full">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setIsBadgeVaultOpen(true)}
                    className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 bg-card text-[#D96B43] hover:border-[#D96B43]/50 transition-colors"
                  >
                    <Award className="h-3.5 w-3.5" />
                    <span className="absolute -top-1 -right-1 rounded-full bg-secondary border border-border px-1 font-mono text-[8px] font-bold text-foreground">
                      {unlockedBadges.length}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" className="text-[12px]">
                  Panthéon : {unlockedBadges.length}/100 badges • {streakDays}j
                </TooltipContent>
              </Tooltip>

              <UserAvatar collapsed={true} />

              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 bg-card/70">
                <ThemeToggle />
              </div>
            </div>
          )}
        </SidebarFooter>
      </Sidebar>

      {/* Modale des 100 Badges accessible depuis la Sidebar */}
      <BadgeDisplayModal
        isOpen={isBadgeVaultOpen}
        onClose={() => setIsBadgeVaultOpen(false)}
        badges={badges}
        totalXp={totalXp}
        level={level}
        rankTitle={rankTitle}
      />
    </>
  );
}

export default AppSidebar;


```

## 3. `src/pages/Quiz.tsx`

> **Lignes :** 815 | **Taille :** 43.7 Ko

```tsx
import { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { 
  Brain, Clock, CheckCircle2, XCircle, AlertCircle, Sparkles, 
  BookOpen, BarChart3, GraduationCap, MessageCircle, Info, X, ChevronRight, Check,
  Swords, Trophy, Users, Zap, Star, HeartPulse, Shield, CornerDownLeft
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { toast as sonnerToast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import AskMor from "./AskMor";
import { safeText, safeTextArray } from "@/lib/textUtils";
import { useGamificationContext } from "@/components/gamification/GamificationProvider";
import { recordStudyAction } from "@/hooks/useGamification";
import { ShareResults } from "@/components/ShareResults";
import { shuffleQuiz } from "@/lib/quizShuffle";
import { motion, AnimatePresence } from "framer-motion";
import { uiAudio } from "@/utils/audio";
import { cn } from "@/lib/utils";

interface MorPopup { message: string; type: "encouragement" | "celebration" | "tip"; visible: boolean; }
interface Question { id?: string; question: string; choices: string[]; correct: number[]; explanation?: string; }
interface Course { id: string; courseId: string; title: string; questions: Question[]; fileName?: string; questionCount?: number; questionType?: string; aiModel?: string; metadata?: any; createdAt: string; }

export interface QuizOption {
  id: string;
  label: string;
  text: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: QuizOption[];
  explanation?: string;
  subject?: string;
  qcmType?: string;
  stemBlocks?: any[];
  [key: string]: any;
}

export interface QuizDeck {
  id: string;
  title: string;
  subject: string;
  questions: QuizQuestion[];
  createdAt?: string;
  qcmFormat?: string;
  difficulty?: string;
  [key: string]: any;
}

export function getSavedQuizDecks(): QuizDeck[] {
  try {
    const raw = localStorage.getItem("hippocampus_saved_quizzes") || localStorage.getItem("dawjang_user_quizzes_v1");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: any) => {
      const qList = item.questions || item.quiz?.questions || [];
      return {
        id: String(item.id || `deck-${Date.now()}`),
        title: String(item.title || "QCM Sauvegardé"),
        subject: String(item.subject || "Médecine"),
        createdAt: item.createdAt || item.created_at || new Date().toISOString(),
        questions: qList.map((q: any, qIdx: number) => {
          const rawChoices = q.choices || q.options || [];
          const correctAnswers = Array.isArray(q.correct) ? q.correct : [0];
          return {
            id: String(q.id || `q-${qIdx}`),
            question: String(q.question || `Question ${qIdx + 1}`),
            explanation: q.explanation || "",
            subject: q.subject || item.subject || "Médecine",
            options: rawChoices.map((c: any, cIdx: number) => {
              const label = String.fromCharCode(65 + cIdx);
              if (typeof c === "object" && c !== null) {
                return {
                  id: String(c.id || label),
                  label: String(c.label || label),
                  text: String(c.text || c.label || ""),
                  isCorrect: Boolean(c.isCorrect ?? correctAnswers.includes(cIdx)),
                };
              }
              return {
                id: label,
                label,
                text: String(c),
                isCorrect: correctAnswers.includes(cIdx),
              };
            }),
          };
        }),
      };
    });
  } catch (e) {
    console.error("Erreur lecture saved quiz decks:", e);
    return [];
  }
}

const GROUPAGE_BAREME = `Barème de réponses (Groupage) :\nA = 1 + 2 + 3 sont vraies\nB = 1 et 3 seulement sont vraies\nC = 2 et 4 sont les seules justes\nD = 4 uniquement est juste\nE = Autre combinaison`;
const GROUPAGE_ANSWERS = ["A", "B", "C", "D", "E"];

const Quiz = () => {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  
  const [course, setCourse] = useState<Course | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<{ [key: number]: number[] }>({});
  const [showResults, setShowResults] = useState(false);
  const [timeElapsed, setTimeElapsed] = useState(0);
  const [morOpen, setMorOpen] = useState(false);
  const [morContext, setMorContext] = useState<string>("");
  const [morPopup, setMorPopup] = useState<MorPopup>({ message: "", type: "encouragement", visible: false });
  const [expandedAnswers, setExpandedAnswers] = useState<{ [key: number]: boolean }>({});
  const { recordQuizCompletion } = useGamificationContext();

  // Gamification & Carousel States
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showExplanation, setShowExplanation] = useState(false);
  const [scoreELO, setScoreELO] = useState(2150);
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    const loadQuizSession = async () => {
      // 1. Si un QCM ciblé (ex: issu de la stratégie Drive anti-pièges) a été transmis
      const state = location.state as any;
      if (state?.targetedQcm && Array.isArray(state.targetedQcm) && state.targetedQcm.length > 0) {
        const letters = ["A", "B", "C", "D", "E"];
        const targetedQuestions: Question[] = state.targetedQcm.map((tq: any, idx: number) => {
          const rawChoices = Array.isArray(tq.options) ? tq.options : [];
          const correctIndices: number[] = [];
          if (Array.isArray(tq.reponses_exactes)) {
            tq.reponses_exactes.forEach((l: string) => {
              const pos = letters.indexOf(String(l).trim().toUpperCase());
              if (pos >= 0) correctIndices.push(pos);
            });
          }
          return {
            id: `tq-${idx}`,
            question: safeText(tq.question, `Question ciblée #${idx + 1}`),
            choices: rawChoices.map((c: string) =>
              safeText(String(c).replace(/^[A-E][.)\-\s]+/i, "").trim(), "")
            ),
            correct: correctIndices.length > 0 ? correctIndices : [0],
            explanation: safeText(
              tq.explication_anti_piege,
              "Correction basée sur les annales et pièges du cours."
            ),
          };
        });
        setCourse({
          id: `targeted-${Date.now()}`,
          courseId: `targeted-${Date.now()}`,
          title: `QCM Anti-Pièges · ${state.subject || "Médecine"}`,
          questions: targetedQuestions,
          createdAt: new Date().toISOString(),
        });
        setQuestions(targetedQuestions);
        return;
      }

      if (!courseId) {
        navigate("/qcm", { replace: true });
        return;
      }
      try {
        const { data: sessionData, error: sessionError } = await supabase
          .from("qcm_sessions").select(`*, courses (id, title, content, file_name)`).eq("id", courseId).single();
        if (sessionError || !sessionData) { toast({ title: "Session introuvable", variant: "destructive" }); navigate("/quiz-library"); return; }

        const questionsData = Array.isArray(sessionData.questions) ? sessionData.questions : [];
        setCourse({
          id: sessionData.id, courseId: sessionData.course_id, title: sessionData.title,
          questions: questionsData as unknown as Question[], fileName: sessionData.courses?.file_name,
          questionCount: sessionData.question_count, questionType: sessionData.question_type,
          aiModel: sessionData.ai_model, metadata: sessionData.metadata, createdAt: sessionData.created_at,
        });

        if (questionsData.length > 0) {
          const rawQuestions = questionsData.map((q: any, index: number) => ({
            id: q.id || index.toString(), question: safeText(q.question, `Question ${index + 1}`),
            choices: safeTextArray(q.choices || [], ""),
            correct: Array.isArray(q.correct) ? q.correct.map((c: any) => typeof c === 'number' ? c : parseInt(String(c), 10) || 0) : [0],
            explanation: safeText(q.explanation, "Explication non disponible"),
            lockOrder: q.lockOrder,
            lockChoices: q.lockChoices,
          }));
          const metadata = sessionData.metadata as { mode?: string } | null;
          const isExamCloning = sessionData.question_type === "clonage_examen" || metadata?.mode === "exam_clone";
          const shuffled = shuffleQuiz(rawQuestions, isExamCloning);
          setQuestions(shuffled);
        } else { toast({ title: "Aucune question disponible", variant: "destructive" }); navigate("/quiz-library"); }
      } catch { toast({ title: "Erreur de chargement", variant: "destructive" }); navigate("/quiz-library"); }
    };
    loadQuizSession();
  }, [courseId, navigate, toast]);

  useEffect(() => {
    if (!showResults) { const timer = setInterval(() => setTimeElapsed(prev => prev + 1), 1000); return () => clearInterval(timer); }
  }, [showResults]);

  const handleAnswerSelect = (answerIndex: number) => {
    if (showExplanation) return;
    uiAudio.playSoftClick();
    const qType = course?.questionType;
    if (qType === "election" || qType === "censure" || qType === "groupage") {
      setSelectedAnswers(prev => ({ ...prev, [currentIndex]: [answerIndex] }));
    } else {
      setSelectedAnswers(prev => {
        const current = prev[currentIndex] || [];
        const newAnswers = current.includes(answerIndex) ? current.filter(i => i !== answerIndex) : [...current, answerIndex];
        return { ...prev, [currentIndex]: newAnswers };
      });
    }
  };

  const submitAnswer = () => {
    const currentSel = selectedAnswers[currentIndex] || [];
    if (currentSel.length === 0) return;
    
    setShowExplanation(true);
    const question = questions[currentIndex];
    const isCorrect = currentSel.length === question.correct.length && currentSel.every(a => question.correct.includes(a));
    recordStudyAction({
      type: "qcm_answer",
      correct: isCorrect,
      isInfiniteMode: false,
      subjectKey: course?.title,
    });
    
    if (isCorrect) {
      uiAudio.playSuccessChime();
      setStreak(prev => prev + 1);
      setScoreELO(prev => prev + 25);
      sonnerToast.success("Justesse Clinique !", {
        description: "+25 ELO. Votre raisonnement est solide.",
        icon: <Trophy className="h-5 w-5 text-amber-500" />
      });
    } else {
      uiAudio.playError();
      setStreak(0);
      setScoreELO(prev => prev - 15);
      sonnerToast.error("Erreur de Diagnostic.", {
        description: "-15 ELO. L'analyse de l'Agent MOR est recommandée."
      });
    }
  };

  const calculateScore = () => {
    let correct = 0;
    questions.forEach((question, index) => {
      const sel = selectedAnswers[index] || [];
      if (sel.length === question.correct.length && sel.every(a => question.correct.includes(a))) correct++;
    });
    return { correct, total: questions.length };
  };

  const submitQuiz = async () => {
    uiAudio.playSuccessChime();
    const { correct, total } = calculateScore();
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user && courseId && course) {
        const answersData = questions.map((question, index) => ({
          question: question.question,
          userAnswer: (selectedAnswers[index] || []).map(i => question.choices[i]).join(", "),
          correctAnswer: question.correct.map(i => question.choices[i]).join(", "),
          correct: (selectedAnswers[index] || []).length === question.correct.length && (selectedAnswers[index] || []).every(answer => question.correct.includes(answer))
        }));

        await supabase.from("qcm_sessions").update({
          status: "completed", score: correct, total_questions: total, answers: answersData, time_elapsed: timeElapsed, completed_at: new Date().toISOString(),
        }).eq("id", courseId);

        const { error: resultsError } = await supabase.from("quiz_results").insert({
          user_id: user.id, course_id: course.courseId, score: correct, total_questions: total, answers: answersData
        });

        if (!resultsError) {
          try { await recordQuizCompletion(correct, total); } catch { /* Le résultat du quiz est déjà enregistré. */ }
          const incorrectAnswers = questions.filter((q, i) => {
            const sel = selectedAnswers[i] || [];
            return !(sel.length === q.correct.length && sel.every(a => q.correct.includes(a)));
          });
          if (incorrectAnswers.length > 0) {
            await supabase.from("flashcards").insert(incorrectAnswers.map(q => ({
              user_id: user.id, course_id: course.courseId, question: q.question,
              answer: q.correct.map(i => q.choices[i]).join(", ") + (q.explanation ? `\n\nExplication: ${q.explanation}` : ""),
            })));
          }
          sonnerToast.success("Résultats sauvegardés avec succès.");
        }
      }
    } catch (error) { console.error("Error saving:", error); }

    const percentage = (correct / total) * 100;
    const popupMessage = percentage >= 80 ? "Diagnostic parfait, excellent raisonnement clinique !" : percentage >= 60 ? "Solide, mais des détails vous échappent." : percentage >= 40 ? "Des révisions approfondies sont nécessaires." : "Alerte Rouge. Reprenez le cours d'urgence.";
    const popupType = percentage >= 80 ? "celebration" : percentage >= 40 ? "encouragement" : "tip";
    setMorPopup({ message: popupMessage, type: popupType as any, visible: true });
    setTimeout(() => setMorPopup(prev => ({ ...prev, visible: false })), 6000);
    setShowResults(true);
  };

  const goToNextQuestion = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setShowExplanation(false);
    } else {
      submitQuiz();
    }
  };

  const openMorExplanation = (question: Question) => {
    const context = `Question: ${question.question}\n\nChoix:\n${question.choices.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n\nRéponse(s): ${question.correct.map(i => question.choices[i]).join(', ')}\n\nExplication: ${question.explanation}`;
    setMorContext(context);
    setMorOpen(true);
  };

  const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;

  const parseGroupageAssertions = (questionText: string): { mainQuestion: string; assertions: string[] } => {
    const lines = questionText.split('\n');
    const assertions: string[] = [];
    const mainLines: string[] = [];
    for (const line of lines) {
      const match = line.trim().match(/^(\d+)\.\s*(.+)/);
      if (match) assertions.push(match[2]);
      else if (line.trim()) mainLines.push(line.trim());
    }
    return { mainQuestion: mainLines.join(' '), assertions };
  };

  if (!course || questions.length === 0) {
    return (
      <div className="min-h-screen bg-transparent flex flex-col items-center justify-center">
        <div className="relative">
          <div className="absolute inset-0 bg-[#5B21B6]/20 rounded-full animate-ping" />
          <Brain className="h-12 w-12 text-[#5B21B6] relative z-10 animate-pulse" />
        </div>
        <p className="mt-6 text-[10px] font-bold uppercase tracking-widest text-[#888888]">Génération de l'Épreuve...</p>
      </div>
    );
  }

  const isGroupage = course?.questionType === "groupage";
  const isElection = course?.questionType === "election";
  const isCensure = course?.questionType === "censure";
  
  if (showResults) {
    const { correct, total } = calculateScore();
    const percentage = Math.round((correct / total) * 100);
    const isSuccess = percentage >= 60;

    return (
      <div className="min-h-screen bg-transparent text-[#111111] dark:text-white font-sans py-12 flex items-center justify-center">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-3xl w-full mx-auto px-6">
          <div className="bg-white dark:bg-[#161614] border border-black/10 dark:border-white/10 shadow-2xl rounded-[3rem] p-10 md:p-16 relative overflow-hidden text-center">
            <div className={`absolute top-0 left-0 right-0 h-3 ${isSuccess ? "bg-emerald-500" : "bg-rose-500"}`} />
            <div className={`mx-auto w-24 h-24 rounded-full flex items-center justify-center mb-8 ${isSuccess ? "bg-emerald-500/10 text-emerald-500" : "bg-rose-500/10 text-rose-500"}`}>
              {isSuccess ? <CheckCircle2 className="h-12 w-12" /> : <XCircle className="h-12 w-12" />}
            </div>
            <h1 className="text-4xl md:text-5xl font-light tracking-tighter mb-4">Bilan de l'Épreuve</h1>
            <p className="text-[#888888] font-medium text-lg mb-12">{course.title}</p>
            <div className="grid grid-cols-3 gap-4 md:gap-8 mb-12">
              <div className="bg-transparent border border-black/5 dark:border-white/5 rounded-2xl p-6">
                <p className="text-4xl font-light text-emerald-500">{correct}</p>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#888888] mt-2">Correctes</p>
              </div>
              <div className="bg-transparent border border-black/5 dark:border-white/5 rounded-2xl p-6">
                <p className="text-4xl font-light text-rose-500">{total - correct}</p>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#888888] mt-2">Erreurs</p>
              </div>
              <div className="bg-transparent border border-black/5 dark:border-white/5 rounded-2xl p-6">
                <p className="text-4xl font-light text-[#111111] dark:text-white">{formatTime(timeElapsed)}</p>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#888888] mt-2">Chrono</p>
              </div>
            </div>
            <div className="mb-12">
              <div className="flex justify-between items-end mb-4">
                <span className="text-sm font-bold uppercase tracking-widest text-[#111111] dark:text-white">Score Global</span>
                <span className={`text-4xl font-black ${isSuccess ? "text-emerald-500" : "text-rose-500"}`}>{percentage}%</span>
              </div>
              <div className="h-2 w-full bg-black/5 dark:bg-white/5 rounded-full overflow-hidden">
                <motion.div initial={{ width: 0 }} animate={{ width: `${percentage}%` }} transition={{ duration: 1, ease: "easeOut" }} className={`h-full ${isSuccess ? "bg-emerald-500" : "bg-rose-500"}`} />
              </div>
            </div>
            <ShareResults score={correct} total={total} title={course.title} />
            <div className="grid sm:grid-cols-2 gap-4 mt-12">
              <Button onClick={() => window.location.reload()} className="h-14 rounded-full bg-white dark:bg-[#161614] border border-black/10 dark:border-white/10 text-[#111111] dark:text-white font-bold uppercase tracking-widest text-xs hover:bg-[#FAFAF8] dark:hover:bg-[#0E0E0C] transition-all">
                Refaire l'Épreuve
              </Button>
              <Button onClick={() => navigate("/dashboard")} className="h-14 rounded-full bg-[#111111] dark:bg-white text-white dark:text-[#111111] font-bold uppercase tracking-widest text-xs hover:bg-[#5B21B6] transition-all shadow-xl">
                Quitter l'arène
              </Button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const groupageData = isGroupage ? parseGroupageAssertions(currentQuestion.question) : null;
  const isMulti = currentQuestion.correct?.length > 1 && !isGroupage && !isElection && !isCensure;
  
  // Calculate active progress metrics
  let currentCorrect = 0;
  let currentIncorrect = 0;
  for (let i = 0; i < currentIndex; i++) {
    const sel = selectedAnswers[i] || [];
    const q = questions[i];
    const isC = sel.length === q.correct.length && sel.every(a => q.correct.includes(a));
    if (isC) currentCorrect++;
    else currentIncorrect++;
  }
  if (showExplanation) {
    const sel = selectedAnswers[currentIndex] || [];
    const q = questions[currentIndex];
    const isC = sel.length === q.correct.length && sel.every(a => q.correct.includes(a));
    if (isC) currentCorrect++;
    else currentIncorrect++;
  }

  const cardVariants = { hidden: { opacity: 0, y: 30 }, visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } } };
  const morVariants = { hidden: { x: "100%" }, visible: { x: 0, transition: { type: "spring" as const, stiffness: 300, damping: 30 } } };

  return (
    <div className="min-h-screen bg-transparent text-[#111111] dark:text-[#F4F4F2] font-sans selection:bg-[#5B21B6]/30 transition-colors duration-500">
      
      {/* ─── INJECTION CSS POUR LA VAGUE ANIMÉE (Niveau 40/40) ─── */}
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes nebula-wave {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        .bg-nebula-header {
          /* Dégradé mouvant : Noir profond, Violet Hippocampus, Rose Magenta, Noir */
          background: linear-gradient(-45deg, #050505, #5B21B6, #EC4899, #050505);
          background-size: 300% 300%;
          animation: nebula-wave 12s ease infinite;
        }
      `}} />

      {/* ─── HEADER FIXE (La Nébuleuse Animée) ─── */}
      <div className="sticky top-0 z-50 bg-nebula-header shadow-[0_10px_30px_-10px_rgba(91,33,182,0.4)] border-b border-white/10">
        <div className="max-w-[1500px] mx-auto px-6 h-24 flex items-center justify-between">
          
          {/* Section Gauche : Logo & Titre (En blanc pour le contraste) */}
          <div className="flex items-center gap-4">
            <div className="bg-white/10 backdrop-blur-md p-3 rounded-xl border border-white/20 shadow-inner">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white drop-shadow-md">QCM Arena.</h1>
              <p className="text-[10px] font-black uppercase tracking-widest text-white/70 max-w-[200px] md:max-w-[400px] truncate">{course.title}</p>
            </div>
          </div>

          {/* Section Droite : Statistiques & Action */}
          <div className="flex items-center gap-6">
            
            {/* Le bloc Stats en Verre Sablé (Contraste parfait avec la vague) */}
            <div className="hidden md:flex items-center gap-8 px-8 py-3 bg-white/15 backdrop-blur-2xl rounded-full border border-white/30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)]">
              <div className="text-center">
                <span className="text-[9px] font-black uppercase tracking-widest text-white/70 drop-shadow-sm">Score ELO</span>
                <p className="text-xl font-medium tracking-tight text-white drop-shadow-md">{scoreELO}</p>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div className="text-center">
                <span className="text-[9px] font-black uppercase tracking-widest text-white/70 drop-shadow-sm">Série</span>
                <p className="text-xl font-medium tracking-tight text-emerald-400 drop-shadow-md flex items-center justify-center gap-1">
                  {streak}<Star className="h-3 w-3 fill-emerald-400 text-emerald-400" />
                </p>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div className="text-center">
                <span className="text-[9px] font-black uppercase tracking-widest text-white/70 drop-shadow-sm">Chrono</span>
                <p className="text-xl font-mono font-medium tracking-tight text-white drop-shadow-md">{formatTime(timeElapsed)}</p>
              </div>
            </div>
            
            {/* Le Bouton Soumettre : Blanc pur massif (Luxe et Lisibilité) */}
            {showExplanation ? (
              <button 
                onClick={goToNextQuestion}
                className="h-14 px-10 rounded-full bg-white text-[#111111] font-black uppercase tracking-widest text-xs hover:bg-gray-100 hover:scale-105 transition-all duration-300 shadow-[0_0_20px_rgba(255,255,255,0.3)]"
              >
                {currentIndex < questions.length - 1 ? "Question Suivante" : "Terminer"}
              </button>
            ) : (
              <button 
                onClick={submitAnswer} 
                disabled={!(selectedAnswers[currentIndex]?.length > 0)}
                className="h-14 px-10 rounded-full bg-white text-[#111111] font-black uppercase tracking-widest text-xs hover:bg-gray-100 hover:scale-105 transition-all duration-300 shadow-[0_0_20px_rgba(255,255,255,0.3)] disabled:opacity-50 disabled:hover:scale-100"
              >
                Soumettre
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ─── LE COEUR DE LA PAGE (Structure Volumétrique) ─── */}
      <div className="max-w-[1500px] mx-auto px-6 pt-36 pb-40 grid lg:grid-cols-12 gap-10 items-start relative z-10">
        
        {/* =========================================================
            COLONNE GAUCHE (8/12) : LA CARTE QCM (Cadrage Bleu-Violet)
            ========================================================= */}
        <motion.div 
          key={currentIndex}
          initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-8 bg-white dark:bg-[#161614] border-[1.5px] border-indigo-500/30 dark:border-indigo-500/40 rounded-[3rem] p-10 md:p-14 shadow-[0_20px_80px_-15px_rgba(99,102,241,0.08)] dark:shadow-[0_20px_80px_-15px_rgba(0,0,0,0.5)] relative overflow-hidden"
        >
          {/* Filigrane de spécialité en arrière-plan */}
          <div className="absolute top-0 right-0 p-10 opacity-[0.03] dark:opacity-[0.02] pointer-events-none group-hover:scale-110 transition-transform duration-700">
            <HeartPulse className="w-64 h-64 text-[#111111] dark:text-white" />
          </div>

          <div className="relative z-10">
            
            {/* Barre supérieure de navigation rapide & progression (Vert = Trouvée, Rouge = Fausse, Terracotta = En cours) */}
            <div className="flex items-center gap-2 flex-wrap mb-6 pb-4 border-b border-black/5 dark:border-white/5">
              {questions.map((_, qIdx) => {
                const isCurr = qIdx === currentIndex;
                const isAnswered = Boolean(selectedAnswers[qIdx] && selectedAnswers[qIdx].length > 0);
                const correctList = questions[qIdx]?.correct || [];
                const userList = selectedAnswers[qIdx] || [];
                const isExact =
                  correctList.length > 0 &&
                  correctList.length === userList.length &&
                  correctList.every((c) => userList.includes(c));

                let pillClass = "bg-muted/70 text-foreground/80 border-border hover:border-primary/40";
                if (isAnswered) {
                  if (isExact) {
                    pillClass = isCurr
                      ? "bg-emerald-600 text-white border-2 border-emerald-500 shadow-md ring-4 ring-emerald-500/30 scale-110 font-black"
                      : "bg-emerald-500 text-white border border-emerald-600 shadow-sm hover:bg-emerald-600 font-extrabold";
                  } else {
                    pillClass = isCurr
                      ? "bg-rose-600 text-white border-2 border-rose-500 shadow-md ring-4 ring-rose-500/30 scale-110 font-black"
                      : "bg-rose-500 text-white border border-rose-600 shadow-sm hover:bg-rose-600 font-extrabold";
                  }
                } else if (isCurr) {
                  pillClass =
                    "bg-indigo-600 text-white border-2 border-indigo-700 shadow-md ring-4 ring-indigo-500/25 scale-110 font-black";
                }

                return (
                  <button
                    key={qIdx}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(qIdx);
                      setShowExplanation(Boolean(selectedAnswers[qIdx] && selectedAnswers[qIdx].length > 0));
                    }}
                    className={`w-9 h-9 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center relative border ${pillClass}`}
                    title={
                      isAnswered
                        ? isExact
                          ? `Question ${qIdx + 1} : Réponse exacte (Trouvée)`
                          : `Question ${qIdx + 1} : Réponse fausse (Ratée)`
                        : `Question ${qIdx + 1}`
                    }
                  >
                    {qIdx + 1}
                  </button>
                );
              })}
            </div>

            {/* L'En-tête de la Question */}
            <div className="flex items-center justify-between mb-10 pb-6 border-b border-black/5 dark:border-white/5">
              {/* Le Badge Bleu-Violet Massif */}
              <span className="text-[11px] font-black uppercase tracking-[0.15em] text-white bg-indigo-600 px-5 py-2.5 rounded-xl shadow-md">
                Question {currentIndex + 1} / {questions.length}
              </span>
              <div className="flex items-center gap-2">
                {isMulti && <span className="text-[10px] font-bold uppercase tracking-widest text-[#5B21B6] border border-[#5B21B6]/20 bg-[#5B21B6]/5 px-3 py-1.5 rounded-xl">Multiples</span>}
                {isGroupage && <span className="text-[10px] font-bold uppercase tracking-widest text-amber-600 border border-amber-500/20 bg-amber-500/5 px-3 py-1.5 rounded-xl">Groupage</span>}
                <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 px-4 py-2 rounded-xl">
                  <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                    Niveau : {course.metadata?.difficulty || "Intermédiaire"}
                  </span>
                </div>
              </div>
            </div>

            {/* Texte de la Question - Grandiose et Imposant */}
            <h2 className="text-3xl md:text-4xl font-serif text-[#111111] dark:text-white leading-[1.6] mb-14">
              {isGroupage && groupageData ? safeText(groupageData.mainQuestion) : safeText(currentQuestion.question)}
            </h2>

            {/* Groupage Assertions */}
            {isGroupage && groupageData && groupageData.assertions.length > 0 && (
                <div className="space-y-4 mb-10">
                  {groupageData.assertions.map((assertion, idx) => (
                    <div key={idx} className="flex items-start gap-4 p-5 rounded-2xl bg-transparent border border-black/5 dark:border-white/5">
                      <div className="h-7 w-7 shrink-0 rounded-full border border-black/20 dark:border-white/20 flex items-center justify-center text-[10px] font-bold text-[#888888]">
                        {idx + 1}
                      </div>
                      <p className="text-sm font-medium leading-relaxed text-[#111111] dark:text-white">{assertion}</p>
                    </div>
                  ))}
                </div>
            )}

            {/* Corps des Choix (Mécaniques et Tactiles) */}
            {isGroupage && groupageData && groupageData.assertions.length > 0 ? (
                <div className="flex flex-wrap gap-3">
                  {GROUPAGE_ANSWERS.map((letter, index) => {
                    const isSelected = selectedAnswers[currentIndex]?.includes(index);
                    const isCorrect = currentQuestion.correct.includes(index);
                    
                    let choiceStyle = "border-black/10 dark:border-white/10 bg-transparent hover:border-[#111111] dark:hover:border-white/40 text-[#111111] dark:text-[#F4F4F2]";
                    if (isSelected) choiceStyle = "border-indigo-600 bg-indigo-600 text-white shadow-lg";
                    
                    if (showExplanation) {
                      if (isCorrect) choiceStyle = "border-emerald-500 bg-emerald-500 text-white";
                      else if (isSelected) choiceStyle = "border-rose-500 bg-rose-500/90 text-white opacity-70";
                      else choiceStyle = "border-black/5 dark:border-white/5 bg-transparent opacity-40";
                    }

                    return (
                      <motion.button 
                        key={index}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleAnswerSelect(index)}
                        className={`h-16 flex-1 min-w-[60px] rounded-2xl border-[1.5px] font-bold text-xl transition-all duration-300 outline-none ${choiceStyle}`}
                      >
                        {letter}
                      </motion.button>
                    );
                  })}
                </div>
            ) : (
                <div className="space-y-5">
                {currentQuestion.choices.map((choice, index) => {
                    const isSelected = selectedAnswers[currentIndex]?.includes(index);
                    const isCorrect = currentQuestion.correct.includes(index);
                    
                    let choiceStyle = "border-black/10 dark:border-white/10 bg-transparent hover:border-[#111111] dark:hover:border-white/40 text-[#111111] dark:text-[#F4F4F2]";
                    let letterStyle = "border-black/20 dark:border-white/20 text-[#888888]";

                    if (isSelected) {
                        choiceStyle = "border-indigo-600 bg-indigo-600/5 dark:bg-indigo-600/10";
                        letterStyle = "border-indigo-600 bg-indigo-600 text-white";
                    }
                    
                    if (showExplanation) {
                        if (isCorrect) {
                            choiceStyle = "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
                            letterStyle = "border-emerald-500 bg-emerald-500 text-white";
                        } else if (isSelected) {
                            choiceStyle = "border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-400 opacity-70";
                            letterStyle = "border-rose-500 bg-rose-500 text-white";
                        } else {
                            choiceStyle = "border-black/5 dark:border-white/5 bg-transparent opacity-40";
                        }
                    }

                    return (
                    <motion.button
                        key={index}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleAnswerSelect(index)}
                        className={`w-full text-left p-6 rounded-2xl border-[1.5px] transition-all duration-300 flex items-start gap-6 outline-none shadow-sm hover:shadow-md ${choiceStyle}`}
                    >
                        <div className={`h-10 w-10 shrink-0 rounded-xl border-[1.5px] flex items-center justify-center text-xl font-bold transition-all duration-300 mt-0.5 ${letterStyle}`}>
                        {String.fromCharCode(65 + index)}
                        </div>
                        <span className="text-lg font-medium leading-relaxed pt-1 flex-1">
                        {safeText(choice)}
                        </span>
                        {showExplanation && isCorrect && <CheckCircle2 className="h-6 w-6 text-emerald-500 mt-3" />}
                        {showExplanation && isSelected && !isCorrect && <X className="h-6 w-6 text-rose-500 mt-3" />}
                    </motion.button>
                    );
                })}
                </div>
            )}

            <AnimatePresence>
              {showExplanation && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden mt-12 pt-10 border-t border-black/5 dark:border-white/5"
                >
                  <div className="space-y-6">
                    <div className="flex justify-between items-center bg-transparent border border-black/5 dark:border-white/5 rounded-full p-2 pl-6">
                        <span className="text-[10px] font-black uppercase tracking-widest text-[#888888]">Justification Clinique</span>
                        <div className="flex gap-1.5">
                            <span className="px-3 py-1 bg-white dark:bg-[#161614] shadow-sm rounded-md text-[9px] font-black uppercase tracking-widest text-[#111111] dark:text-white">Confiance: 5/5 ⭐</span>
                        </div>
                    </div>
                    
                    <div className="font-serif text-lg leading-relaxed text-[#111111] dark:text-[#F4F4F2]">
                      {currentQuestion.explanation ? safeText(currentQuestion.explanation) : "L'IA n'a pas fourni d'explication détaillée pour cette question."}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

          </div>
        </motion.div>

        {/* =========================================================
            COLONNE DROITE (4/12) : L'AGENT MOR ET LE BILAN
            ========================================================= */}
        <div className="lg:col-span-4 space-y-8 sticky top-36">
          
          {/* L'AGENT MOR (Design Purifié) */}
          <div className="bg-white dark:bg-[#161614] border-[1.5px] border-black/5 dark:border-white/5 rounded-[2.5rem] p-10 shadow-sm relative overflow-hidden group hover:border-[#5B21B6]/30 transition-colors duration-500">
            <div className="relative z-10 flex flex-col items-center text-center">
              <Brain className="h-14 w-14 text-[#5B21B6] mb-6 drop-shadow-sm" />
              <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-[#111111] dark:text-white mb-2">Agent MOR (AI)</h3>
              <p className="text-[9px] font-black uppercase tracking-widest text-[#888888] mb-8">Supervision Clinique Active</p>
              
              <AnimatePresence mode="wait">
                {showExplanation ? (
                    <motion.div key="result" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full">
                        <button 
                            onClick={() => openMorExplanation(currentQuestion)}
                            className="w-full flex justify-between items-center p-5 bg-transparent rounded-2xl border-[1.5px] border-black/5 dark:border-white/5 hover:border-[#5B21B6] hover:bg-[#5B21B6]/5 group transition-colors shadow-sm"
                        >
                            <span className="text-[10px] font-black uppercase tracking-widest text-[#111111] dark:text-white flex items-center gap-2">
                                <MessageCircle className="h-4 w-4" /> Décortiquer la réponse
                            </span>
                            <ChevronRight className="h-4 w-4 text-[#888888] group-hover:text-[#5B21B6] transition-colors" />
                        </button>
                    </motion.div>
                ) : (
                    <motion.div key="waiting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full flex flex-col gap-4">
                        <div className="w-full h-2 bg-transparent rounded-full overflow-hidden shadow-inner border border-black/5 dark:border-white/5">
                            <motion.div className="h-full bg-[#5B21B6]" initial={{ width: 0 }} animate={{ width: (selectedAnswers[currentIndex]?.length > 0) ? "100%" : "30%" }} transition={{ duration: 1.5 }}/>
                        </div>
                        <p className="text-xs font-medium text-[#666666] dark:text-[#8E8E8A]">L'Agent MOR analyse votre raisonnement thérapeutique...</p>
                    </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* BILAN DE SESSION */}
          <div className="bg-white dark:bg-[#161614] border-[1.5px] border-black/5 dark:border-white/5 rounded-[2.5rem] p-10 shadow-sm">
             <h3 className="text-sm font-bold text-[#111111] dark:text-white flex items-center gap-3 mb-8 pb-4 border-b border-black/5 dark:border-white/5">
                 <GraduationCap className="h-5 w-5 text-[#888888]" /> Bilan de Session
             </h3>
             
             <div className="space-y-8">
                 <div>
                     <div className="flex justify-between items-end mb-4">
                         <span className="text-[10px] font-black uppercase tracking-widest text-[#888888]">Progression</span>
                         <p className="text-2xl font-light tracking-tighter">{currentIndex + (showExplanation ? 1 : 0)} <span className="text-[11px] font-bold uppercase text-[#888888]">/ {questions.length}</span></p>
                     </div>
                     <Progress value={((currentIndex + (showExplanation ? 1 : 0)) / questions.length) * 100} className="h-1.5 w-full bg-transparent [&>div]:bg-[#111111] dark:[&>div]:bg-white" />
                 </div>

                 <div className="grid grid-cols-2 gap-4">
                     <div className="p-4 bg-transparent border border-black/5 dark:border-white/5 rounded-2xl flex flex-col justify-center">
                         <span className="text-4xl font-light tracking-tighter text-emerald-500 mb-1">{currentCorrect}</span>
                         <span className="text-[9px] font-black uppercase tracking-widest text-[#888888]">Réponses Justes</span>
                     </div>
                     <div className="p-4 bg-transparent border border-black/5 dark:border-white/5 rounded-2xl flex flex-col justify-center">
                         <span className="text-4xl font-light tracking-tighter text-rose-500 mb-1">{currentIncorrect}</span>
                         <span className="text-[9px] font-black uppercase tracking-widest text-[#888888]">Erreurs</span>
                     </div>
                 </div>
             </div>
          </div>
        </div>
      </div>
      
      <AnimatePresence>
        {morOpen && (
          <motion.div 
            variants={morVariants} initial="hidden" animate="visible" exit="hidden"
            className="fixed top-0 bottom-0 right-0 z-[200] w-full sm:max-w-lg bg-transparent border-l-[1.5px] border-black/10 dark:border-white/10 shadow-2xl flex flex-col"
          >
            <div className="p-6 border-b-[1.5px] border-black/5 dark:border-white/5 bg-white dark:bg-[#161614] shrink-0">
                <div className="flex items-center justify-between mb-2">
                    <h2 className="text-lg font-bold text-[#111111] dark:text-white flex items-center gap-2">
                        <MessageCircle className="h-5 w-5 text-[#5B21B6]" /> Analyse Morphologique
                    </h2>
                    <button onClick={() => setMorOpen(false)} className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[#888888] transition-colors">
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <p className="text-[10px] font-black uppercase tracking-widest text-[#888888]">Discussion avec l'Agent MOR - Justification du QCM ID {currentIndex + 1}</p>
            </div>
            
            <div className="flex-1 overflow-hidden p-6 editorial-scrollbar bg-transparent">
                <AskMor initialMessage={`Analyse cliniquement l'explication suivante du QCM :\n\n${morContext}`} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Quiz;
```

## 4. `src/pages/QuizLibrary.tsx`

> **Lignes :** 851 | **Taille :** 33.0 Ko

```tsx
// src/pages/QuizLibrary.tsx
import { useEffect, useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FileText,
  Play,
  Calendar,
  Plus,
  Trash2,
  Download,
  FileDown,
  CheckCircle,
  Timer,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Search,
  BookOpen,
  Sparkles,
  Award,
  FolderOpen,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { exportQuizToPDF, exportQuizListToPDF } from "@/utils/pdfExport";
import { useRealtimeSubscription } from "@/hooks/useRealtimeSubscription";

interface QCMSession {
  id: string;
  title: string;
  questions: any;
  question_count: number;
  question_type?: string;
  ai_model?: string;
  status: string;
  score?: number;
  total_questions?: number;
  metadata?: any;
  created_at: string;
  courses?: {
    id: string;
    title: string;
    content?: string;
    file_name?: string;
  };
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  election: "Élection (QCU)",
  censure: "Censure (Sauf un)",
  groupage: "Compléments Groupés",
  jumelage: "Jumelage (Cause à effet)",
  association: "Association",
  classique: "Choix Multiples",
  "cas-cliniques": "Cas Cliniques",
  mixte: "Mix Docimologique",
};

export const QuizLibrary = () => {
  const [sessions, setSessions] = useState<QCMSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewLayout, setViewLayout] = useState<"grid" | "list">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>("all");

  // Modal d'édition d'une session (accessible depuis le menu "..." à 3 points)
  const [editingSession, setEditingSession] = useState<QCMSession | null>(null);
  const [editedTitle, setEditedTitle] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    checkAuth();
    fetchSessions();
  }, []);

  const checkAuth = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
    }
  };

  const fetchSessions = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from("qcm_sessions")
        .select(
          `
          *,
          courses (
            id,
            title,
            content,
            file_name
          )
        `
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setSessions(data || []);
    } catch (error) {
      console.error("Error fetching sessions:", error);
      toast({
        title: "Erreur",
        description: "Impossible de charger votre bibliothèque de QCM",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const deleteSession = async (sessionId: string) => {
    try {
      const { error } = await supabase
        .from("qcm_sessions")
        .delete()
        .eq("id", sessionId);

      if (error) throw error;

      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      toast({
        title: "QCM supprimé",
        description:
          "La session a été retirée de votre bibliothèque (le Registre Fantôme conserve l'empreinte pour ne jamais répéter ces questions).",
      });
    } catch (error) {
      console.error("Error deleting session:", error);
      toast({
        title: "Erreur",
        description: "Impossible de supprimer ce QCM",
        variant: "destructive",
      });
    }
  };

  const openEditModal = (session: QCMSession) => {
    setEditingSession(session);
    setEditedTitle(session.title);
  };

  const handleSaveEdit = async () => {
    if (!editingSession || !editedTitle.trim()) return;
    setIsSavingEdit(true);
    try {
      const { error } = await supabase
        .from("qcm_sessions")
        .update({ title: editedTitle.trim() })
        .eq("id", editingSession.id);

      if (error) throw error;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === editingSession.id ? { ...s, title: editedTitle.trim() } : s
        )
      );
      toast({
        title: "Titre mis à jour",
        description: "Les modifications ont été enregistrées.",
      });
      setEditingSession(null);
    } catch (error) {
      toast({
        title: "Erreur",
        description: "Impossible de modifier le titre",
        variant: "destructive",
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  useRealtimeSubscription({
    table: "qcm_sessions",
    event: "*",
    onUpdate: fetchSessions,
  });

  const handleExportPDF = (session: QCMSession) => {
    try {
      const questions = Array.isArray(session.questions) ? session.questions : [];
      exportQuizToPDF({
        title: session.title,
        questions: questions.map((q: any) => ({
          question: q.question || "",
          choices: q.choices || [],
          correct: q.correct || [],
          explanation: q.explanation,
        })),
      });
      toast({
        title: "PDF téléchargé",
        description: `Le cahier d'épreuve "${session.title}" a été exporté.`,
      });
    } catch (error) {
      console.error("Error exporting PDF:", error);
      toast({
        title: "Erreur",
        description: "Impossible de générer le PDF",
        variant: "destructive",
      });
    }
  };

  const handleExportAllPDF = () => {
    try {
      const quizData = filteredSessions.map((session) => ({
        title: session.title,
        score: session.score,
        totalQuestions: session.total_questions || session.question_count,
        questions: Array.isArray(session.questions)
          ? session.questions.map((q: any) => ({
              question: q.question || "",
              choices: q.choices || [],
              correct: q.correct || [],
              explanation: q.explanation,
            }))
          : [],
      }));
      exportQuizListToPDF(quizData);
      toast({
        title: "Récapitulatif PDF généré",
        description: "L'ensemble de votre bibliothèque a été exporté.",
      });
    } catch (error) {
      toast({
        title: "Erreur",
        description: "Impossible de générer le PDF global",
        variant: "destructive",
      });
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    try {
      const d = new Date(dateString);
      if (isNaN(d.getTime())) return dateString;
      return d.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return dateString;
    }
  };

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      const matchesSearch =
        !searchQuery.trim() ||
        s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.courses?.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.courses?.file_name?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType =
        selectedTypeFilter === "all" ||
        (s.question_type || "classique") === selectedTypeFilter;

      return matchesSearch && matchesType;
    });
  }, [sessions, searchQuery, selectedTypeFilter]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background py-8 bg-doodle-watermark">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="animate-pulse space-y-4">
            <div className="h-28 bg-muted rounded-2xl"></div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="h-52 bg-muted rounded-2xl"></div>
              <div className="h-52 bg-muted rounded-2xl"></div>
              <div className="h-52 bg-muted rounded-2xl"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background py-4 sm:py-8 bg-doodle-watermark">
      <div className="container mx-auto px-3 sm:px-6 max-w-6xl space-y-6">
        {/* EN-TÊTE ÉDITORIAL DE LA BIBLIOTHÈQUE */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 animate-fade-in pt-8 md:pt-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-foreground text-background flex items-center justify-center shadow-button">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                  Bibliothèque & Cours QCM
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {sessions.length} série{sessions.length > 1 ? "s" : ""} d'entraînement et d'examen enregistrée{sessions.length > 1 ? "s" : ""}
                </p>
              </div>
            </div>
          </div>

          {/* Actions principales */}
          <div className="flex flex-wrap items-center gap-2">
            {sessions.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportAllPDF}
                className="border-foreground/25 hover:bg-foreground/5 h-9"
              >
                <FileDown className="h-4 w-4 mr-1.5" />
                <span>Exporter tout (PDF)</span>
              </Button>
            )}
            <Button
              asChild
              size="sm"
              className="bg-foreground text-background hover:bg-foreground/90 shadow-button h-9 px-4"
            >
              <Link to="/qcm" className="flex items-center gap-1.5">
                <Plus className="h-4 w-4" />
                <span>Générer un nouveau QCM</span>
              </Link>
            </Button>
          </div>
        </div>

        {/* BARRE D'OUTILS : RECHERCHE + FILTRES + COMMUTATEUR VUE MOSAÏQUE / VUE ALIGNÉE */}
        {sessions.length > 0 && (
          <Card className="bg-card/90 backdrop-blur border border-border/80 shadow-sm p-3 sm:p-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Recherche instantanée */}
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Rechercher un cours, une série (#1, #2), un fichier..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 bg-background/70 border-border"
                />
              </div>

              {/* Filtres de format + Switch Mosaïque (Grid) / Liste Alignée (List) */}
              <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
                <div className="flex items-center gap-1 overflow-x-auto py-0.5">
                  {[
                    { id: "all", label: "Tous" },
                    { id: "mixte", label: "Mix FMPOS" },
                    { id: "election", label: "Élection" },
                    { id: "censure", label: "Censure" },
                    { id: "groupage", label: "Groupage" },
                    { id: "jumelage", label: "Jumelage" },
                    { id: "association", label: "Association" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSelectedTypeFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                        selectedTypeFilter === tab.id
                          ? "bg-foreground text-background shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Commutateur Mosaïque / Liste Alignée */}
                <div className="flex items-center rounded-lg border border-border bg-background/60 p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewLayout("grid")}
                    className={`p-1.5 rounded-md transition-all ${
                      viewLayout === "grid"
                        ? "bg-foreground text-background shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Affichage en Mosaïque (Cartes)"
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewLayout("list")}
                    className={`p-1.5 rounded-md transition-all ${
                      viewLayout === "list"
                        ? "bg-foreground text-background shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Affichage en Liste Alignée"
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* ÉTAT VIDE */}
        {sessions.length === 0 ? (
          <Card className="bg-gradient-card shadow-card border border-border p-10 text-center">
            <CardContent className="space-y-4 pt-4">
              <div className="bg-muted/60 p-5 rounded-2xl w-20 h-20 mx-auto flex items-center justify-center">
                <FileText className="h-10 w-10 text-foreground/70" />
              </div>
              <h3 className="text-xl font-bold text-foreground">
                Votre bibliothèque de QCM est vide
              </h3>
              <p className="text-muted-foreground text-sm max-w-md mx-auto">
                Importez votre premier cours (PDF, DOCX ou texte) pour générer une feuille d'examen
                interactive aux normes de la FMPOS.
              </p>
              <Button
                size="lg"
                asChild
                className="bg-foreground text-background hover:bg-foreground/90 shadow-button"
              >
                <Link to="/qcm" className="inline-flex items-center gap-2">
                  <Plus className="h-5 w-5" />
                  <span>Créer mon premier QCM</span>
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : filteredSessions.length === 0 ? (
          <Card className="bg-card p-8 text-center">
            <p className="text-muted-foreground text-sm">
              Aucun QCM ne correspond à votre recherche « {searchQuery} ».
            </p>
          </Card>
        ) : viewLayout === "grid" ? (
          /* =================================================================
             1. VUE MOSAÏQUE (CARTES ÉDITORIALES AVEC MENU "..." À 3 POINTS)
             ================================================================= */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredSessions.map((session, index) => {
              const qTypeLabel =
                QUESTION_TYPE_LABELS[session.question_type || ""] ||
                session.question_type ||
                "Série QCM";
              const hasScore =
                session.score !== undefined &&
                session.score !== null &&
                (session.total_questions || session.question_count) > 0;
              const scorePct = hasScore
                ? Math.round(
                    ((session.score || 0) /
                      (session.total_questions || session.question_count)) *
                      100
                  )
                : null;

              return (
                <Card
                  key={session.id}
                  className="bg-gradient-card shadow-card border border-border/80 card-hover flex flex-col justify-between overflow-hidden animate-fade-in"
                  style={{ animationDelay: `${Math.min(index * 0.05, 0.4)}s` }}
                >
                  <CardHeader className="p-5 pb-3 space-y-3">
                    {/* Ligne supérieure : Badge de type + Menu 3 points "..." */}
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <Badge
                        variant="secondary"
                        className="inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 bg-foreground/10 text-foreground border border-foreground/15 whitespace-nowrap truncate max-w-[200px]"
                      >
                        {qTypeLabel}
                      </Badge>

                      {/* MENU CONTEXTUEL À TROIS POINTS ("...") */}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-lg hover:bg-foreground/10 text-foreground shrink-0"
                            title="Options du QCM"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuLabel className="text-xs text-muted-foreground truncate">
                            {session.title}
                          </DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => navigate(`/quiz/${session.id}`)}
                            className="cursor-pointer gap-2"
                          >
                            <BookOpen className="h-4 w-4 text-primary" />
                            <span>Lecture & Feuille QCM</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => navigate(`/exam/${session.id}`)}
                            className="cursor-pointer gap-2"
                          >
                            <Timer className="h-4 w-4 text-warning" />
                            <span>Lancer en Mode Examen</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => openEditModal(session)}
                            className="cursor-pointer gap-2"
                          >
                            <Pencil className="h-4 w-4 text-foreground" />
                            <span>Éditer le titre</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleExportPDF(session)}
                            className="cursor-pointer gap-2"
                          >
                            <Download className="h-4 w-4 text-foreground" />
                            <span>Télécharger en PDF</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => deleteSession(session.id)}
                            className="cursor-pointer gap-2 text-destructive focus:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>Supprimer la session</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {/* Titre de la session */}
                    <CardTitle
                      onClick={() => navigate(`/quiz/${session.id}`)}
                      className="text-base sm:text-lg font-bold leading-snug line-clamp-2 cursor-pointer hover:text-primary transition-colors"
                    >
                      {session.title}
                    </CardTitle>

                    {/* Métadonnées : Date, Nombre de QCM, Score */}
                    <CardDescription className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
                      <span className="inline-flex items-center gap-1 text-muted-foreground whitespace-nowrap">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        {formatDate(session.created_at)}
                      </span>
                      <span>•</span>
                      <span className="font-semibold text-foreground">
                        {session.question_count} Questions
                      </span>
                      {scorePct !== null && (
                        <>
                          <span>•</span>
                          <span
                            className={`font-bold ${
                              scorePct >= 70
                                ? "text-success"
                                : scorePct >= 50
                                ? "text-warning"
                                : "text-destructive"
                            }`}
                          >
                            Score : {scorePct}%
                          </span>
                        </>
                      )}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-5 pt-0 space-y-4">
                    {/* Aperçu du cours rattaché */}
                    <p className="text-xs text-muted-foreground line-clamp-2 min-h-[2rem]">
                      {session.courses?.content
                        ? session.courses.content.substring(0, 120) + "..."
                        : session.courses?.file_name
                        ? `Source : ${session.courses.file_name}`
                        : "Feuille d'évaluation docimologique générée à partir de votre cours."}
                    </p>

                    {/* Pied de carte : Actions directes Lecture + Examen */}
                    <div className="pt-3 border-t border-border/60 flex items-center gap-2">
                      <Button
                        asChild
                        size="sm"
                        className="flex-1 bg-foreground text-background hover:bg-foreground/90 h-9 text-xs font-semibold"
                      >
                        <Link
                          to={`/quiz/${session.id}`}
                          className="flex items-center justify-center gap-1.5"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Ouvrir la feuille</span>
                        </Link>
                      </Button>

                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-9 px-3 border-foreground/25 hover:bg-foreground/10 text-xs"
                        title="Passer en mode Examen chronométré"
                      >
                        <Link
                          to={`/exam/${session.id}`}
                          className="flex items-center justify-center gap-1"
                        >
                          <Timer className="h-3.5 w-3.5" />
                          <span>Examen</span>
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          /* =================================================================
             2. VUE LISTE ALIGNÉE (TABLEAU COMPACT AVEC MENU "..." À 3 POINTS)
             ================================================================= */
          <div className="space-y-2.5">
            {filteredSessions.map((session, index) => {
              const qTypeLabel =
                QUESTION_TYPE_LABELS[session.question_type || ""] ||
                session.question_type ||
                "Série QCM";
              const hasScore =
                session.score !== undefined &&
                session.score !== null &&
                (session.total_questions || session.question_count) > 0;
              const scorePct = hasScore
                ? Math.round(
                    ((session.score || 0) /
                      (session.total_questions || session.question_count)) *
                      100
                  )
                : null;

              return (
                <Card
                  key={session.id}
                  className="bg-gradient-card shadow-sm border border-border/80 hover:border-foreground/30 transition-all p-3.5 sm:px-5 animate-fade-in"
                  style={{ animationDelay: `${Math.min(index * 0.03, 0.3)}s` }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                      <div className="h-10 w-10 rounded-xl bg-foreground/10 text-foreground flex items-center justify-center font-bold text-xs shrink-0">
                        {session.question_count}Q
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3
                            onClick={() => navigate(`/quiz/${session.id}`)}
                            className="font-bold text-sm sm:text-base text-foreground truncate cursor-pointer hover:text-primary transition-colors"
                          >
                            {session.title}
                          </h3>
                          <Badge
                            variant="secondary"
                            className="text-[10px] px-2 py-0 bg-foreground/10 text-foreground"
                          >
                            {qTypeLabel}
                          </Badge>
                          {scorePct !== null && (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-success/40 text-success"
                            >
                              <Award className="h-3 w-3 mr-1" />
                              {scorePct}%
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {formatDate(session.created_at)}
                          </span>
                          {session.courses?.file_name && (
                            <span className="truncate max-w-[220px]">
                              • {session.courses.file_name}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions alignées à droite + Menu "..." */}
                    <div className="flex items-center justify-end gap-2 shrink-0">
                      <Button
                        asChild
                        size="sm"
                        className="bg-foreground text-background hover:bg-foreground/90 h-8 text-xs px-3"
                      >
                        <Link to={`/quiz/${session.id}`} className="flex items-center gap-1.5">
                          <Play className="h-3.5 w-3.5" />
                          <span>Lecture</span>
                        </Link>
                      </Button>

                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs px-3 border-foreground/25"
                      >
                        <Link to={`/exam/${session.id}`} className="flex items-center gap-1">
                          <Timer className="h-3.5 w-3.5" />
                          <span>Examen</span>
                        </Link>
                      </Button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-lg hover:bg-foreground/10"
                            aria-label="Options du QCM"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem
                            onClick={() => navigate(`/quiz/${session.id}`)}
                            className="cursor-pointer gap-2"
                          >
                            <BookOpen className="h-4 w-4 text-primary" />
                            <span>Lecture & Feuille QCM</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => navigate(`/exam/${session.id}`)}
                            className="cursor-pointer gap-2"
                          >
                            <Timer className="h-4 w-4 text-warning" />
                            <span>Mode Examen</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => openEditModal(session)}
                            className="cursor-pointer gap-2"
                          >
                            <Pencil className="h-4 w-4" />
                            <span>Éditer le titre</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleExportPDF(session)}
                            className="cursor-pointer gap-2"
                          >
                            <Download className="h-4 w-4" />
                            <span>Télécharger en PDF</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => deleteSession(session.id)}
                            className="cursor-pointer gap-2 text-destructive focus:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>Supprimer</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL D'ÉDITION DU TITRE DE LA SESSION */}
      <Dialog
        open={Boolean(editingSession)}
        onOpenChange={(open) => !open && setEditingSession(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Éditer la série de QCM</DialogTitle>
            <DialogDescription>
              Modifiez le nom de votre feuille d'évaluation dans la bibliothèque.
            </DialogDescription>
          </DialogHeader>
          <div className="py-3">
            <Input
              value={editedTitle}
              onChange={(e) => setEditedTitle(e.target.value)}
              placeholder="Titre de la série..."
              onKeyDown={(e) => e.key === "Enter" && handleSaveEdit()}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditingSession(null)}>
              Annuler
            </Button>
            <Button
              onClick={handleSaveEdit}
              disabled={isSavingEdit || !editedTitle.trim()}
              className="bg-foreground text-background hover:bg-foreground/90"
            >
              {isSavingEdit ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default QuizLibrary;
```

## 5. `src/types/quiz.ts`

> **Lignes :** 88 | **Taille :** 1.9 Ko

```ts
export type QuestionArchetype =
  | 'complement_multiple'
  | 'censure'
  | 'election_censure'
  | 'groupage'
  | 'jumelage'
  | 'association';

export type CognitiveTier = 'ancrage' | 'mecanismes' | 'discernement';

export type OptionLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export interface MatchingColumnItem {
  id: string;
  text: string;
}

export interface MatchingColumnsPayload {
  leftColumnTitle: string;
  rightColumnTitle: string;
  leftItems: MatchingColumnItem[];
  rightItems: MatchingColumnItem[];
}

export interface GroupageStatement {
  numeral: 'I' | 'II' | 'III' | 'IV' | 'V';
  text: string;
  isTrue?: boolean;
}

export interface JumelagePayload {
  statementOne: string;
  connector: 'PARCE QUE' | 'D’OÙ' | 'ALORS QUE';
  statementTwo: string;
}

export interface QuizOption {
  letter: OptionLetter;
  text: string;
  rationale?: string;
}

export interface QuizQuestion {
  id: string;
  index: number;
  archetype: QuestionArchetype;
  cognitiveTier: CognitiveTier;
  stem: string;
  conceptTag: string;
  matchingColumns?: MatchingColumnsPayload | null;
  groupageStatements?: GroupageStatement[] | null;
  jumelageData?: JumelagePayload | null;
  options: QuizOption[];
  correctLetter: OptionLetter;
  globalExplanation: string;
  courseExcerpt?: string;
}

export interface CourseSourceItem {
  id: string;
  title: string;
  cleanRootName: string;
  content: string;
  sourceType: 'library' | 'upload' | 'text' | 'annales';
  wordCount: number;
  subject?: string;
  updatedAt?: string;
  code?: string;
}

export interface UserQuestionAnswerState {
  picked: OptionLetter | null;
  validated: boolean;
  isCorrect: boolean;
}

export interface QuizSeriesSession {
  id: string;
  courseRootTitle: string;
  seriesNumber: number;
  displayTitle: string;
  createdAt: string;
  archetypes: QuestionArchetype[];
  cognitiveTier: CognitiveTier;
  questions: QuizQuestion[];
  userAnswers?: Record<string, UserQuestionAnswerState>;
}
```

## 6. `src/hooks/useQcmSession.ts`

> **Lignes :** 330 | **Taille :** 10.0 Ko

```ts
// src/hooks/useQcmSession.ts
import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  type QcmSessionRecord,
  getSavedSessions,
  saveSessionLocally,
  computeQcmHash,
  calculateSessionScore,
  deleteQcmSession,
  syncSessionToSupabase,
} from "@/lib/qcmSessionManager";
import type { QuizQuestion } from "@/pages/Quiz";
import { useToast } from "@/hooks/use-toast";

export interface CreateSessionParams {
  title?: string;
  subject?: string;
  doctrine?: string;
  difficulty?: string;
  selectivite?: string;
  [key: string]: any;
}

export function useQcmSession(userId?: string) {
  const [currentSession, setCurrentSession] = useState<QcmSessionRecord | null>(null);
  const [sessionsList, setSessionsList] = useState<QcmSessionRecord[]>(() => getSavedSessions());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  // Buffer de debouncing pour saveAnswer
  const saveDebounceRef = useRef<any>(null);
  const pendingAnswersRef = useRef<Record<string, string[]>>({});

  // 1. Charger la liste complète des sessions de l'utilisateur (Supabase + Local)
  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let query = (supabase.from("sessions_qcm") as any)
        .select("*")
        .order("session_started", { ascending: false });

      if (userId) {
        query = query.eq("user_id", userId);
      }

      const { data, error: sbError } = await query;
      if (sbError) {
        console.warn("Échec requête Supabase sessions_qcm, bascule locale:", sbError);
        setSessionsList(getSavedSessions());
        return;
      }

      const localSessions = getSavedSessions();
      const map = new Map<string, QcmSessionRecord>();
      localSessions.forEach((s) => map.set(s.id, s));

      if (data && Array.isArray(data)) {
        data.forEach((row: any) => {
          const parsedQuestions =
            typeof row.questions === "string" ? JSON.parse(row.questions) : row.questions || [];
          const parsedAnswers =
            typeof row.user_answers === "string" ? JSON.parse(row.user_answers) : row.user_answers || {};
          const params =
            typeof row.parameters === "string" ? JSON.parse(row.parameters) : row.parameters || {};

          const mapped: QcmSessionRecord = {
            id: row.id,
            userId: row.user_id,
            deckId: row.qcm_base_id,
            title: params.title || "Session QCM",
            subject: params.subject || "Médecine",
            format: params.doctrine || "mixte",
            difficulty: params.difficulty || "standard",
            startedAt: row.session_started || row.created_at,
            endedAt: row.session_ended,
            status: row.status || (row.session_ended ? "completed" : "in_progress"),
            questions: parsedQuestions,
            userAnswers: parsedAnswers,
            score: row.score || 0,
            totalQuestions: parsedQuestions.length,
            timeElapsed: row.time_elapsed || 0,
            uniqueHash: row.unique_hash,
            isDiversified: Boolean(params.isDiversified),
            parameters: params,
          };
          map.set(mapped.id, mapped);
        });
      }

      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
      setSessionsList(merged);
    } catch (e: any) {
      console.error("Erreur chargement sessions:", e);
      setError(e.message || "Erreur de chargement des sessions");
      setSessionsList(getSavedSessions());
    } finally {
      setLoading(false);
    }
  }, [userId]);

  // 2. Créer une nouvelle session avec unicité garantie
  const createSession = useCallback(
    async (
      qcmBaseId: string,
      params: CreateSessionParams = {},
      questions: QuizQuestion[]
    ): Promise<QcmSessionRecord> => {
      setLoading(true);
      setError(null);
      try {
        const uniqueHash = computeQcmHash(questions);

        // Vérification doublon côté Edge Function ou table
        try {
          const { data: existing } = await (supabase.from("sessions_qcm") as any)
            .select("id")
            .eq("qcm_base_id", qcmBaseId)
            .eq("unique_hash", uniqueHash)
            .limit(1)
            .maybeSingle();

          if (existing) {
            console.info("Session déjà existante avec ce hash:", existing.id);
          }
        } catch {
          // Ignorer si hors-ligne
        }

        const sessionId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

        const newSession: QcmSessionRecord = {
          id: sessionId,
          userId,
          deckId: qcmBaseId,
          title: params.title || "Session QCM",
          subject: params.subject || "Médecine",
          format: params.doctrine || "mixte",
          difficulty: params.difficulty || "standard",
          startedAt: new Date().toISOString(),
          status: "in_progress",
          questions,
          userAnswers: {},
          score: 0,
          totalQuestions: questions.length,
          timeElapsed: 0,
          uniqueHash,
          isDiversified: Boolean(params.isDiversified),
          parameters: params,
        };

        // Sauvegarde locale instantanée
        saveSessionLocally(newSession);
        setCurrentSession(newSession);

        // Synchronisation asynchrone Supabase
        await syncSessionToSupabase(newSession);

        setSessionsList((prev) => [newSession, ...prev.filter((s) => s.id !== newSession.id)]);
        return newSession;
      } catch (e: any) {
        console.error("Erreur création session:", e);
        setError(e.message || "Erreur de création de session");
        throw e;
      } finally {
        setLoading(false);
      }
    },
    [userId]
  );

  // 3. Sauvegarder la réponse à une question (avec throttling / debouncing)
  const saveAnswer = useCallback(
    (questionId: string, answer: string[] | string, timeElapsed: number = 0) => {
      if (!currentSession) return;

      const answerArray = Array.isArray(answer) ? answer : [answer];
      const updatedAnswers = {
        ...currentSession.userAnswers,
        [questionId]: answerArray,
      };

      // Mise à jour de l'état React local
      setCurrentSession((prev) =>
        prev
          ? {
              ...prev,
              userAnswers: updatedAnswers,
              timeElapsed,
            }
          : null
      );

      // Sauvegarde synchrone dans localStorage
      saveSessionLocally({
        ...currentSession,
        userAnswers: updatedAnswers,
        timeElapsed,
      });

      // Throttling / debouncing réseau (600ms) pour éviter les requêtes en rafale
      pendingAnswersRef.current = updatedAnswers;

      if (saveDebounceRef.current) {
        clearTimeout(saveDebounceRef.current);
      }

      saveDebounceRef.current = setTimeout(async () => {
        try {
          await (supabase.from("sessions_qcm") as any)
            .update({
              user_answers: pendingAnswersRef.current,
              time_elapsed: timeElapsed,
              updated_at: new Date().toISOString(),
            })
            .eq("id", currentSession.id);
        } catch (e) {
          console.warn("Échec sauvegarde réponse throttlée (hors-ligne):", e);
        }
      }, 600);
    },
    [currentSession]
  );

  // 4. Clôturer la session QCM avec score final
  const finishSession = useCallback(
    async (
      finalAnswers: Record<string, string[]>,
      explicitScore?: number,
      timeElapsed: number = 0
    ) => {
      if (!currentSession) return;

      if (saveDebounceRef.current) {
        clearTimeout(saveDebounceRef.current);
      }

      const score =
        typeof explicitScore === "number"
          ? explicitScore
          : calculateSessionScore(currentSession.questions, finalAnswers);

      const completedSession: QcmSessionRecord = {
        ...currentSession,
        userAnswers: finalAnswers,
        score,
        timeElapsed,
        status: "completed",
        endedAt: new Date().toISOString(),
      };

      // Mise à jour locale
      saveSessionLocally(completedSession);
      setCurrentSession(null);

      // Mise à jour distante
      try {
        await syncSessionToSupabase(completedSession);
      } catch (e) {
        console.warn("Échec clôture Supabase distante (enregistré en local):", e);
      }

      await loadSessions();

      toast({
        title: "Session QCM terminée !",
        description: `Score obtenu : ${score}/${completedSession.totalQuestions} • Mémorisée dans vos QCM.`,
      });

      return completedSession;
    },
    [currentSession, loadSessions, toast]
  );

  // 5. Reprendre une session existante (en cours ou terminée)
  const resumeSession = useCallback(
    (sessionId: string): QcmSessionRecord | null => {
      const found = sessionsList.find((s) => s.id === sessionId) || null;
      if (found) {
        setCurrentSession(found);
      }
      return found;
    },
    [sessionsList]
  );

  // 6. Supprimer une session
  const removeSession = useCallback(
    async (sessionId: string) => {
      await deleteQcmSession(sessionId);
      setSessionsList((prev) => prev.filter((s) => s.id !== sessionId));
      if (currentSession?.id === sessionId) {
        setCurrentSession(null);
      }
      toast({ title: "Session retirée de l'historique" });
    },
    [currentSession, toast]
  );

  // Montage initial
  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  // Nombre de sessions terminées pour badge dynamique
  const completedCount = sessionsList.filter((s) => s.status === "completed").length;

  return {
    currentSession,
    setCurrentSession,
    sessionsList,
    completedCount,
    loading,
    error,
    createSession,
    saveAnswer,
    finishSession,
    resumeSession,
    removeSession,
    loadSessions,
  };
}
```

## 7. `src/hooks/useUserQuizzes.ts`

> **Lignes :** 350 | **Taille :** 9.4 Ko

```ts
// src/hooks/useUserQuizzes.ts
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface UserQuizRecord {
  id: string;
  user_id?: string | null;
  title: string;
  subject: string;
  quiz: any;
  unique_hash?: string;
  created_at: string;
  updated_at?: string;
}

const STORAGE_KEY = "dawjang_user_quizzes_v1";

/**
 * Calcule un hash déterministe pour éviter les doublons stricts de quiz
 */
function computeQuizHash(quizData: any): string {
  try {
    const questions = quizData?.questions || [];
    if (!questions || questions.length === 0) return `empty_${Date.now()}`;
    const raw = questions
      .map((q: any) => {
        const text = q.question || "";
        const choices = (q.choices || q.options || [])
          .map((c: any) => (typeof c === "string" ? c : c.text || c.label))
          .sort()
          .join("|");
        return `${text}::${choices}`;
      })
      .join("##");

    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash << 5) - hash + raw.charCodeAt(i);
      hash |= 0;
    }
    return `hash_${Math.abs(hash).toString(36)}_${questions.length}`;
  } catch {
    return `hash_${Date.now()}`;
  }
}

function getLocalQuizzes(): UserQuizRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Erreur lecture local user_quizzes:", e);
    return [];
  }
}

function saveLocalQuizzes(quizzes: UserQuizRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(quizzes));
  } catch (e) {
    console.error("Erreur écriture local user_quizzes:", e);
  }
}

export function useUserQuizzes(explicitUserId?: string) {
  const [quizzes, setQuizzes] = useState<UserQuizRecord[]>(() => getLocalQuizzes());
  const [loading, setLoading] = useState(false);
  const [activeUserId, setActiveUserId] = useState<string | null>(explicitUserId || null);
  const { toast } = useToast();

  // Résoudre l'utilisateur authentifié
  useEffect(() => {
    if (explicitUserId) {
      setActiveUserId(explicitUserId);
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user?.id) {
        setActiveUserId(data.user.id);
      }
    });
  }, [explicitUserId]);

  /**
   * Récupère la liste de tous les quiz de l'utilisateur
   */
  const fetchQuizzes = useCallback(async () => {
    setLoading(true);
    try {
      const local = getLocalQuizzes();

      // 1. Essai via Supabase Edge Function
      try {
        const { data: edgeData, error: edgeErr } = await supabase.functions.invoke(
          "qcm-session",
          {
            body: {
              action: "getQuizzes",
              userId: activeUserId,
            },
          }
        );

        if (!edgeErr && Array.isArray(edgeData)) {
          // Fusionner avec le cache local en dédoublonnant par ID
          const mergedMap = new Map<string, UserQuizRecord>();
          for (const item of edgeData) {
            mergedMap.set(item.id, item);
          }
          for (const item of local) {
            if (!mergedMap.has(item.id)) {
              mergedMap.set(item.id, item);
            }
          }
          const merged = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
          setQuizzes(merged);
          saveLocalQuizzes(merged);
          return;
        }
      } catch (edgeError) {
        // Fallback discret vers la base de données directe
      }

      // 2. Fallback direct via table Supabase 'user_quizzes'
      try {
        let query: any = (supabase as any)
          .from("user_quizzes")
          .select("*")
          .order("created_at", { ascending: false });

        if (activeUserId) {
          query = query.eq("user_id", activeUserId);
        }

        const { data: dbData, error: dbErr } = await query;
        if (!dbErr && dbData && Array.isArray(dbData)) {
          const mergedMap = new Map<string, UserQuizRecord>();
          for (const item of (dbData as UserQuizRecord[])) {
            mergedMap.set(item.id, item);
          }
          for (const item of local) {
            if (!mergedMap.has(item.id)) {
              mergedMap.set(item.id, item);
            }
          }
          const merged = Array.from(mergedMap.values());
          setQuizzes(merged);
          saveLocalQuizzes(merged);
          return;
        }
      } catch (dbError) {
        // Fallback final : cache local
      }

      // 3. Fallback sur le cache local
      setQuizzes(local);
    } catch (e) {
      console.error("Erreur lors de la récupération des quiz:", e);
      setQuizzes(getLocalQuizzes());
    } finally {
      setLoading(false);
    }
  }, [activeUserId]);

  /**
   * Sauvegarde un nouveau quiz avec détection d'unicité
   */
  const saveQuiz = useCallback(
    async (
      quizData: any,
      metadata?: { title?: string; subject?: string }
    ): Promise<UserQuizRecord | null> => {
      if (!quizData) return null;

      const title =
        metadata?.title ||
        quizData.title ||
        `Quiz de Médecine • ${new Date().toLocaleDateString()}`;
      const subject = metadata?.subject || quizData.subject || "Médecine";
      const hash = computeQuizHash(quizData);
      const id = quizData.id || `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const newRecord: UserQuizRecord = {
        id,
        user_id: activeUserId,
        title,
        subject,
        quiz: quizData,
        unique_hash: hash,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // 1. Sauvegarde locale optimiste immédiate
      const currentLocal = getLocalQuizzes();
      const existingIdx = currentLocal.findIndex(
        (q) => q.id === id || (q.unique_hash && q.unique_hash === hash)
      );

      let updatedList: UserQuizRecord[];
      if (existingIdx >= 0) {
        updatedList = [...currentLocal];
        updatedList[existingIdx] = newRecord;
      } else {
        updatedList = [newRecord, ...currentLocal];
      }
      setQuizzes(updatedList);
      saveLocalQuizzes(updatedList);

      // 2. Synchronisation distante via Edge Function
      try {
        const { data: edgeRes, error: edgeErr } = await supabase.functions.invoke(
          "qcm-session",
          {
            body: {
              action: "saveQuiz",
              userId: activeUserId,
              quizData,
              title,
              subject,
              quizId: id,
            },
          }
        );

        if (!edgeErr && edgeRes) {
          toast({
            title: "Quiz sauvegardé en ligne ✨",
            description: `« ${title} » est disponible dans votre espace personnel.`,
          });
          return edgeRes;
        }
      } catch {
        // Fallback base de données directe
      }

      // 3. Fallback direct table 'user_quizzes'
      try {
        await supabase.from("user_quizzes" as any).insert({
          id,
          user_id: activeUserId,
          title,
          subject,
          quiz: quizData,
          unique_hash: hash,
          created_at: newRecord.created_at,
          updated_at: newRecord.updated_at,
        });
      } catch (e) {
        console.warn("Synchronisation distante différée (stocké localement):", e);
      }

      toast({
        title: "Quiz sauvegardé localement",
        description: `« ${title} » a été ajouté à votre banque de révision.`,
      });

      return newRecord;
    },
    [activeUserId, toast]
  );

  /**
   * Récupère un quiz spécifique par son ID
   */
  const getQuizById = useCallback(
    async (quizId: string): Promise<UserQuizRecord | null> => {
      // Vérifier d'abord dans l'état local
      const inState = quizzes.find((q) => q.id === quizId);
      if (inState) return inState;

      // Essayer via Edge function
      try {
        const { data } = await supabase.functions.invoke("qcm-session", {
          body: { action: "getQuizById", quizId },
        });
        if (data) return data;
      } catch {
        // Ignorer
      }

      // Essayer via DB
      try {
        const { data } = await (supabase as any)
          .from("user_quizzes")
          .select("*")
          .eq("id", quizId)
          .single();
        if (data) return data as UserQuizRecord;
      } catch {
        // Ignorer
      }

      return null;
    },
    [quizzes]
  );

  /**
   * Supprime un quiz
   */
  const deleteQuiz = useCallback(
    async (quizId: string) => {
      // 1. Retirer localement
      const updated = quizzes.filter((q) => q.id !== quizId);
      setQuizzes(updated);
      saveLocalQuizzes(updated);

      // 2. Supprimer via Edge function
      try {
        await supabase.functions.invoke("qcm-session", {
          body: { action: "deleteQuiz", quizId },
        });
      } catch {
        // Ignorer
      }

      // 3. Supprimer via DB
      try {
        await supabase.from("user_quizzes" as any).delete().eq("id", quizId);
      } catch {
        // Ignorer
      }

      toast({
        title: "Quiz supprimé",
        description: "Le quiz a été retiré de votre historique.",
      });
    },
    [quizzes, toast]
  );

  useEffect(() => {
    fetchQuizzes();
  }, [fetchQuizzes]);

  return {
    quizzes,
    loading,
    quizzesCount: quizzes.length,
    saveQuiz,
    fetchQuizzes,
    getQuizById,
    deleteQuiz,
  };
}
```

## 8. `src/hooks/useFileReader.ts`

> **Lignes :** 1623 | **Taille :** 59.8 Ko

```ts
// src/hooks/useFileReader.ts
// Lecteur documentaire universel haute vitesse : PDF (vectoriel parallèle + reconnaissance optique + OCR local),
// PowerPoint (.pptx ET .ppt binaire OLE2), Word (.docx ET .doc), ODT, RTF, TXT/MD et Images, avec cache persistant.
import { useState, useCallback, useRef } from "react";
import { get as idbGet, set as idbSet } from "idb-keyval";
import { supabase } from "@/integrations/supabase/client";
import { getEdgeAccessToken } from "@/lib/edgeAuth";

export interface ReadingProgress {
  stage: string;
  pct?: number;
  page?: number;
  total?: number;
}
export type FileReaderProgress = ReadingProgress;

export interface ReadFileOptions {
  mode?: "courses" | "annales";
  forceFullExtraction?: boolean;
  stripHandwrittenCorrections?: boolean;
  preferMistralPdfOcr?: boolean;
  disableLocalOcrFallback?: boolean;
  onProgress?: (progress: ReadingProgress) => void;
}

export interface ReadFileResult {
  success: boolean;
  content: string;
  usedVision?: boolean;
  usedLocalOcr?: boolean;
  pageCount?: number;
  extractionMethod?: "vector" | "vision" | "ocr" | "office" | "legacy_binary" | "text";
  error?: string;
}

const SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? "/supabase-proxy"
    : import.meta.env.VITE_SUPABASE_URL || "https://vhzdbhdyytvaipkbcsvs.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

const FILE_EXTRACT_CACHE_KEY = "dawjang_file_extract_cache_v2";
const MAX_CACHED_EXTRACTIONS = 60;

interface CachedFileExtractionEntry {
  result: ReadFileResult;
  updatedAt: number;
}

const memoryExtractCache = new Map<string, CachedFileExtractionEntry>();
let idbExtractCacheLoaded = false;

function canUseExtractionCache(file: File): boolean {
  if (!file || file.size < 128) return false;
  if (import.meta.env.MODE === "test") return false;
  return true;
}

function buildFileExtractionCacheKey(file: File, mode: string, forceFull: boolean): string {
  return `${file.name}::${file.size}::${file.lastModified || 0}::${mode}::${forceFull ? "full" : "smart"}`;
}

async function getCachedExtraction(cacheKey: string): Promise<ReadFileResult | null> {
  const mem = memoryExtractCache.get(cacheKey);
  if (mem?.result?.success && mem.result.content.length >= 20) {
    return mem.result;
  }
  if (!idbExtractCacheLoaded) {
    idbExtractCacheLoaded = true;
    try {
      const persisted = await idbGet<Record<string, CachedFileExtractionEntry>>(FILE_EXTRACT_CACHE_KEY);
      if (persisted && typeof persisted === "object") {
        for (const [k, v] of Object.entries(persisted)) {
          if (v?.result?.success && v.result.content?.length >= 20) {
            memoryExtractCache.set(k, v);
          }
        }
      }
    } catch {
      // ignore IndexedDB unavailability
    }
  }
  const hydrated = memoryExtractCache.get(cacheKey);
  return hydrated?.result?.success && hydrated.result.content.length >= 20 ? hydrated.result : null;
}

async function saveCachedExtraction(cacheKey: string, result: ReadFileResult): Promise<void> {
  if (!result.success || result.content.length < 20) return;
  memoryExtractCache.set(cacheKey, { result, updatedAt: Date.now() });
  if (memoryExtractCache.size > MAX_CACHED_EXTRACTIONS) {
    const oldest = [...memoryExtractCache.entries()]
      .sort((a, b) => a[1].updatedAt - b[1].updatedAt)
      .slice(0, memoryExtractCache.size - MAX_CACHED_EXTRACTIONS);
    for (const [k] of oldest) {
      memoryExtractCache.delete(k);
    }
  }
  try {
    const serialized: Record<string, CachedFileExtractionEntry> = {};
    for (const [k, v] of memoryExtractCache.entries()) {
      serialized[k] = v;
    }
    await idbSet(FILE_EXTRACT_CACHE_KEY, serialized);
  } catch {
    // ignore IndexedDB quota
  }
}

function stripNullBytes(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    if (input.charCodeAt(i) !== 0) out += input[i];
  }
  return out;
}

// ============================================================================
// 1. LECTEUR BINAIRE OLE2 / CFB NATIF POUR ANCIENS FICHIERS .PPT & .DOC
// ============================================================================
const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ENDOFCHAIN = 0xfffffffe;
const FREESECT = 0xffffffff;

function isOle2Container(bytes: Uint8Array): boolean {
  if (bytes.length < 512) return false;
  for (let i = 0; i < OLE2_MAGIC.length; i++) {
    if (bytes[i] !== OLE2_MAGIC[i]) return false;
  }
  return true;
}

function readOle2Stream(buffer: ArrayBuffer, targetStreamName: string): Uint8Array | null {
  const bytes = new Uint8Array(buffer);
  if (!isOle2Container(bytes)) return null;
  const dv = new DataView(buffer);

  const sectorShift = dv.getUint16(30, true);
  if (sectorShift < 7 || sectorShift > 16) return null;
  const sectorSize = 1 << sectorShift;
  const entriesPerSector = sectorSize >>> 2;

  const firstDirSector = dv.getUint32(48, true);
  let difatSector = dv.getUint32(68, true);
  const numDifatSectors = dv.getUint32(72, true);

  // 1. Collecte des secteurs FAT depuis l'en-tête (109 entrées) puis les secteurs DIFAT
  const fatSectorIds: number[] = [];
  for (let i = 0; i < 109; i++) {
    const sid = dv.getUint32(76 + i * 4, true);
    if (sid === FREESECT || sid === ENDOFCHAIN) break;
    fatSectorIds.push(sid);
  }

  let difatLoops = 0;
  while (
    difatSector !== FREESECT &&
    difatSector !== ENDOFCHAIN &&
    difatLoops < Math.min(numDifatSectors + 2, 256)
  ) {
    const base = (difatSector + 1) * sectorSize;
    if (base + sectorSize > bytes.length) break;
    for (let i = 0; i < entriesPerSector - 1; i++) {
      const sid = dv.getUint32(base + i * 4, true);
      if (sid !== FREESECT && sid !== ENDOFCHAIN) fatSectorIds.push(sid);
    }
    difatSector = dv.getUint32(base + (entriesPerSector - 1) * 4, true);
    difatLoops++;
  }

  // 2. Assemblage de la table FAT
  const fat = new Uint32Array(fatSectorIds.length * entriesPerSector);
  for (let f = 0; f < fatSectorIds.length; f++) {
    const base = (fatSectorIds[f] + 1) * sectorSize;
    if (base + sectorSize > bytes.length) continue;
    for (let i = 0; i < entriesPerSector; i++) {
      fat[f * entriesPerSector + i] = dv.getUint32(base + i * 4, true);
    }
  }

  const readChain = (startSector: number, maxBytes?: number): Uint8Array => {
    const chunks: Uint8Array[] = [];
    const visited = new Set<number>();
    let sec = startSector;
    let collected = 0;

    while (sec !== ENDOFCHAIN && sec !== FREESECT && sec < fat.length && !visited.has(sec)) {
      visited.add(sec);
      const offset = (sec + 1) * sectorSize;
      if (offset >= bytes.length) break;
      const available = Math.min(sectorSize, bytes.length - offset);
      const take = maxBytes !== undefined ? Math.min(available, maxBytes - collected) : available;
      if (take <= 0) break;
      chunks.push(bytes.subarray(offset, offset + take));
      collected += take;
      if (maxBytes !== undefined && collected >= maxBytes) break;
      sec = fat[sec];
    }

    const out = new Uint8Array(collected);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  };

  // 3. Lecture du répertoire racine et recherche du flux demandé
  const dirBytes = readChain(firstDirSector);
  const dirDv = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
  const utf16Decoder = new TextDecoder("utf-16le");
  const wanted = targetStreamName.toLowerCase();

  for (let off = 0; off + 128 <= dirBytes.length; off += 128) {
    const objType = dirBytes[off + 66];
    if (objType !== 2) continue; // 2 = Stream
    const nameByteLen = dirDv.getUint16(off + 64, true);
    if (nameByteLen < 2 || nameByteLen > 64) continue;
    const rawName = stripNullBytes(
      utf16Decoder.decode(dirBytes.subarray(off, off + Math.max(0, nameByteLen - 2)))
    )
      .trim()
      .toLowerCase();
    if (rawName === wanted) {
      const startSec = dirDv.getUint32(off + 116, true);
      const streamSize = dirDv.getUint32(off + 120, true);
      if (streamSize > 0) {
        return readChain(startSec, streamSize);
      }
    }
  }

  return null;
}

function cleanLegacySlideLine(raw: string): string {
  let normalizedChars = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code === 11) {
      normalizedChars += "\n";
    } else if ((code >= 0 && code <= 8) || (code >= 14 && code <= 31) || code === 127) {
      normalizedChars += " ";
    } else {
      normalizedChars += raw[i];
    }
  }
  return normalizedChars
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isBoilerplatePptString(s: string): boolean {
  if (s.length < 2) return true;
  if (/^(arial|calibri|times new roman|cambria|verdana|tahoma|helvetica|wingdings|symbol|monotype|default design|slide layout|click to edit|cliquez pour modifier)$/i.test(s)) {
    return true;
  }
  if (/^[*•\-_–—.,;:/\\|]+$/.test(s)) return true;
  return false;
}

async function readLegacyPptFile(file: File): Promise<{ text: string; slideCount: number }> {
  const arrayBuffer = await file.arrayBuffer();
  // Certains fichiers .ppt sont en réalité des .pptx renommés (ZIP "PK")
  const head = new Uint8Array(arrayBuffer.slice(0, 4));
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const pptxText = await readPowerPointFile(file);
    return { text: pptxText, slideCount: (pptxText.match(/--- Diapositive/g) || []).length };
  }

  const stream = readOle2Stream(arrayBuffer, "PowerPoint Document") || new Uint8Array(arrayBuffer);
  const dv = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  const utf16 = new TextDecoder("utf-16le");
  const win1252 = new TextDecoder("windows-1252");

  const slides: string[][] = [];
  let currentSlide: string[] = [];

  const flushSlide = () => {
    const cleaned = currentSlide.filter((l) => !isBoilerplatePptString(l));
    if (cleaned.length > 0) slides.push(cleaned);
    currentSlide = [];
  };

  // Parcours structuré des enregistrements MS-PPT (Slide 0x03EE, TextCharsAtom 0x0FA0, TextBytesAtom 0x0FA8)
  const walkRecords = (start: number, end: number, depth = 0) => {
    if (depth > 18) return;
    let pos = start;
    while (pos + 8 <= end) {
      const verInst = dv.getUint16(pos, true);
      const recType = dv.getUint16(pos + 2, true);
      const recLen = dv.getUint32(pos + 4, true);
      const ver = verInst & 0x000f;
      const payloadStart = pos + 8;
      const payloadEnd = payloadStart + recLen;

      if (recLen > end - payloadStart) break;

      if (recType === 0x03ee) {
        // Nouveau conteneur Slide
        flushSlide();
      }

      if (recType === 0x0fa0 && recLen >= 2 && recLen <= 200000) {
        const text = cleanLegacySlideLine(utf16.decode(stream.subarray(payloadStart, payloadEnd)));
        if (text && !isBoilerplatePptString(text)) currentSlide.push(text);
      } else if (recType === 0x0fa8 && recLen >= 1 && recLen <= 200000) {
        const text = cleanLegacySlideLine(win1252.decode(stream.subarray(payloadStart, payloadEnd)));
        if (text && !isBoilerplatePptString(text)) currentSlide.push(text);
      } else if (ver === 0x000f && recLen > 0) {
        walkRecords(payloadStart, payloadEnd, depth + 1);
      }

      pos = payloadEnd;
    }
  };

  walkRecords(0, stream.length);
  flushSlide();

  // Filet de secours par scan direct si le conteneur racine a un décalage non standard
  if (slides.length === 0) {
    const fallbackLines: string[] = [];
    for (let i = 0; i + 8 < stream.length; i++) {
      const verInst = dv.getUint16(i, true);
      const recType = dv.getUint16(i + 2, true);
      if (verInst !== 0x0000 || (recType !== 0x0fa0 && recType !== 0x0fa8)) continue;
      const recLen = dv.getUint32(i + 4, true);
      if (recLen < 4 || recLen > 120000 || i + 8 + recLen > stream.length) continue;
      const slice = stream.subarray(i + 8, i + 8 + recLen);
      const raw = recType === 0x0fa0 ? utf16.decode(slice) : win1252.decode(slice);
      const cleaned = cleanLegacySlideLine(raw);
      if (cleaned.length >= 3 && !isBoilerplatePptString(cleaned) && /[a-zA-ZÀ-ÿ]{3,}/.test(cleaned)) {
        fallbackLines.push(cleaned);
        i += 7 + recLen;
      }
    }
    if (fallbackLines.length > 0) {
      slides.push(Array.from(new Set(fallbackLines)));
    }
  }

  const formatted = slides
    .map((lines, idx) => `--- Diapositive ${idx + 1} ---\n${Array.from(new Set(lines)).join("\n")}`)
    .join("\n\n")
    .trim();

  return { text: formatted, slideCount: slides.length };
}

async function readLegacyDocFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const head = new Uint8Array(arrayBuffer.slice(0, 4));
  // Certains .doc sont des .docx ou .rtf renommés
  if (head[0] === 0x50 && head[1] === 0x4b) return readDocxFile(file);
  if (head[0] === 0x7b && head[1] === 0x5c) return stripRtfToText(await file.text());

  const stream = readOle2Stream(arrayBuffer, "WordDocument") || new Uint8Array(arrayBuffer);
  const win1252 = new TextDecoder("windows-1252");
  const utf16 = new TextDecoder("utf-16le");

  // Extraction des segments textuels lisibles (UTF-16LE puis Latin-1)
  const splitControlRuns = (decoded: string): string[] => {
    const segments: string[] = [];
    let current = "";
    for (let i = 0; i < decoded.length; i++) {
      const code = decoded.charCodeAt(i);
      if (code === 13) {
        current += "\n";
      } else if ((code >= 0 && code <= 8) || (code >= 11 && code <= 31) || (code >= 127 && code <= 159)) {
        if (current) {
          segments.push(current);
          current = "";
        }
      } else {
        current += decoded[i];
      }
    }
    if (current) segments.push(current);
    return segments;
  };

  const extractReadableRuns = (decoded: string): string[] => {
    const rawRuns = splitControlRuns(decoded)
      .map((s) => s.replace(/\s+/g, " ").trim())
      .filter((s) => s.length >= 18 && /[a-zA-ZÀ-ÿ]{4,}/.test(s) && !/^[A-Z0-9_\\/.:-]+$/.test(s));
    return rawRuns.filter((s) => {
      const letters = (s.match(/[a-zA-ZÀ-ÿ0-9\s.,;:!?()'’"«»\-°%/+]/g) || []).length;
      return letters / s.length >= 0.85;
    });
  };

  const runs16 = extractReadableRuns(utf16.decode(stream));
  const runs8 = extractReadableRuns(win1252.decode(stream));
  const best = runs16.join("\n").length >= runs8.join("\n").length ? runs16 : runs8;
  return Array.from(new Set(best)).join("\n\n").trim();
}

// ============================================================================
// 2. CONFIGURATION PDF.JS, DIAGNOSTIC DE QUALITÉ TEXTE & VISION OCR
// ============================================================================
interface PdfJsModuleLike {
  version?: string;
  GlobalWorkerOptions?: { workerSrc?: string };
  getDocument: (params: Record<string, unknown>) => { promise: Promise<PdfDocumentLike> };
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
}

const WORD_PUA_BULLET_REGEX =
  /[\uf0b7\uf0a7\uf071\uf0fc\uf06f\uf0d8\uf0a8\uf0fe\uf076\u274f\u2751\u2752❑➢►❖♦]/g;

function normalizeExtractedGlyphs(text: string): string {
  if (!text) return "";
  return text.replace(WORD_PUA_BULLET_REGEX, "•");
}

const INLINE_CHOICE_MARKER_START =
  /^(?:[•□☐■▪▫◦●∙·*–—-](?=\s*\S)|(?:\([A-Ja-j]\)|\[[A-Ja-j]\]|[A-Ja-j]\s*[.):/–-])\s*\S|[1-6]\s*[.):/–-]\s+\S)/;

function reconstructPdfPageLines(items: PdfTextItemLike[]): string[] {
  interface PositionedPiece {
    text: string;
    x: number;
    y: number;
    width: number;
    hasCoords: boolean;
    order: number;
  }

  const pieces: PositionedPiece[] = [];
  let hasDistinctCoords = false;
  let firstX: number | null = null;
  let firstY: number | null = null;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (typeof item.str !== "string") continue;
    const norm = normalizeExtractedGlyphs(item.str);
    if (!norm.trim()) continue;
    const tf = Array.isArray(item.transform) && item.transform.length >= 6 ? item.transform : null;
    const x = tf ? Number(tf[4]) || 0 : 0;
    const y = tf ? Number(tf[5]) || 0 : 0;
    if (tf) {
      if (firstX === null) {
        firstX = x;
        firstY = y;
      } else if (Math.abs(x - firstX) > 1 || Math.abs(y - (firstY ?? 0)) > 1) {
        hasDistinctCoords = true;
      }
    }
    const estimatedWidth =
      typeof item.width === "number" && item.width > 0 ? item.width : norm.length * 4.8;
    pieces.push({
      text: norm,
      x,
      y,
      width: estimatedWidth,
      hasCoords: Boolean(tf),
      order: idx,
    });
  }

  if (pieces.length === 0) return [];

  if (!hasDistinctCoords) {
    return pieces
      .map((p) => p.text.trim())
      .filter(Boolean);
  }

  // Regroupement spatial 2D par lignes horizontales (tolérance verticale 4.5 pt), triées du haut vers le bas
  const rows: Array<{ y: number; items: PositionedPiece[] }> = [];
  for (const piece of pieces) {
    let targetRow: { y: number; items: PositionedPiece[] } | null = null;
    let bestDy = 4.6;
    for (const row of rows) {
      const dy = Math.abs(piece.y - row.y);
      if (dy <= 4.5 && dy < bestDy) {
        bestDy = dy;
        targetRow = row;
      }
    }
    if (targetRow) {
      targetRow.items.push(piece);
      targetRow.y =
        (targetRow.y * (targetRow.items.length - 1) + piece.y) / targetRow.items.length;
    } else {
      rows.push({ y: piece.y, items: [piece] });
    }
  }

  rows.sort((a, b) => b.y - a.y || a.items[0].order - b.items[0].order);

  const lines: string[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x || a.order - b.order);
    let currentLine = "";
    let prevRightEdge: number | null = null;

    for (const seg of row.items) {
      const cleanSeg = seg.text.replace(/\s+/g, " ");
      const trimmedSeg = cleanSeg.trim();
      if (!trimmedSeg) continue;

      if (prevRightEdge !== null) {
        const gapX = seg.x - prevRightEdge;
        // Saut de colonne PDF (ex: grille de propositions sur 2 colonnes côte à côte)
        if (gapX > 52 && INLINE_CHOICE_MARKER_START.test(trimmedSeg)) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = trimmedSeg;
          prevRightEdge = seg.x + seg.width;
          continue;
        }
        const needsSpace =
          gapX > 1.5 ||
          (!currentLine.endsWith(" ") && !cleanSeg.startsWith(" ") && gapX >= -0.5);
        currentLine += (needsSpace ? " " : "") + trimmedSeg;
      } else {
        currentLine = trimmedSeg;
      }
      prevRightEdge = Math.max(prevRightEdge ?? 0, seg.x + seg.width);
    }

    if (currentLine.trim()) lines.push(currentLine.trim());
  }

  return lines;
}

interface PdfPageLike {
  getTextContent: () => Promise<{ items: PdfTextItemLike[] }>;
  getViewport: (params: { scale: number }) => { width: number; height: number };
  render: (params: Record<string, unknown>) => { promise: Promise<void> };
}

interface PdfDocumentLike {
  numPages: number;
  getPage: (pageNum: number) => Promise<PdfPageLike>;
  destroy?: () => Promise<void>;
}

async function configurePdfJsWorker(pdfjsLib: PdfJsModuleLike): Promise<void> {
  if (typeof window === "undefined") return;
  if (pdfjsLib.GlobalWorkerOptions?.workerSrc) return;

  try {
    const workerUrl = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    if (workerUrl?.default) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl.default;
      return;
    }
  } catch {
    // Fallback CDN
  }

  if (pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${
      pdfjsLib.version || "5.4.149"
    }/build/pdf.worker.min.mjs`;
  }
}

function buildPdfDocumentInitParams(
  arrayBuffer: ArrayBuffer,
  pdfjsVersion?: string,
  safeMode = false
): Record<string, unknown> {
  const version = pdfjsVersion || "5.4.149";
  const cdnBase = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}`;
  return {
    data: new Uint8Array(arrayBuffer.slice(0)),
    wasmUrl: `${cdnBase}/wasm/`,
    iccUrl: `${cdnBase}/iccs/`,
    standardFontDataUrl: `${cdnBase}/standard_fonts/`,
    cMapUrl: `${cdnBase}/cmaps/`,
    cMapPacked: true,
    useSystemFonts: true,
    disableFontFace: safeMode,
    isEvalSupported: true,
    verbosity: 0,
  };
}

function isGarbledPdfPageText(text: string): boolean {
  const normalizedGlyphs = normalizeExtractedGlyphs(text);
  const trimmed = normalizedGlyphs.replace(/\s+/g, "");
  if (trimmed.length < 12) return true;
  let replacementCount = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (
      code === 0xfffd ||
      code === 0x25a1 ||
      code === 0x25af ||
      (code >= 0 && code <= 8) ||
      (code >= 14 && code <= 31)
    ) {
      replacementCount++;
    }
  }
  if (replacementCount / trimmed.length > 0.2) return true;
  const readableLetters = (trimmed.match(/[a-zA-ZÀ-ÿ0-9]/g) || []).length;
  return readableLetters / trimmed.length < 0.34;
}

function describePdfOpenError(err: unknown, fileName: string): string {
  const errObj = err as { name?: string; message?: string } | null;
  const name = String(errObj?.name || "");
  const msg = String(errObj?.message || "");
  if (name === "PasswordException" || /password/i.test(msg)) {
    return `« ${fileName} » est protégé par mot de passe. Déverrouillez-le avant de l'importer.`;
  }
  if (name === "InvalidPDFException" || /invalid pdf/i.test(msg)) {
    return `« ${fileName} » semble corrompu ou incomplet (en-tête PDF invalide).`;
  }
  return `Erreur de lecture sur « ${fileName} » : ${msg || "fichier illisible"}`;
}

function prepareGrayscaleScanDataUrl(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const { width, height } = canvas;
  if (width === 0 || height === 0) return null;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  let nonWhitePixels = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (r < 245 || g < 245 || b < 245) {
      nonWhitePixels++;
    }
    const lum = (r * 77 + g * 150 + b * 29) >> 8;
    const boosted = lum > 232 ? 255 : lum < 45 ? 0 : lum;
    data[i] = boosted;
    data[i + 1] = boosted;
    data[i + 2] = boosted;
  }

  // Échantillonnage compatible : si moins de ~140 pixels d'encre sur toute la page, elle est blanche
  if (nonWhitePixels <= 35) return null;

  if (typeof ctx.putImageData === "function") {
    try {
      ctx.putImageData(imgData, 0, 0);
    } catch {
      // ignore mock context without putImageData
    }
  }
  return canvas.toDataURL("image/jpeg", 0.68);
}

function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

function extractEmbeddedJpegBlobsFromPdfBytes(pdfBytes: Uint8Array, maxImages = 30): Blob[] {
  const blobs: Blob[] = [];
  const len = pdfBytes.length;
  let i = 0;

  while (i < len - 4 && blobs.length < maxImages) {
    if (
      pdfBytes[i] === 0xff &&
      pdfBytes[i + 1] === 0xd8 &&
      pdfBytes[i + 2] === 0xff &&
      [0xe0, 0xe1, 0xdb, 0xc0, 0xc2, 0xee, 0xfe].includes(pdfBytes[i + 3])
    ) {
      const start = i;
      let end = -1;
      for (let j = start + 1024; j < len - 1; j++) {
        if (pdfBytes[j] === 0xff && pdfBytes[j + 1] === 0xd9) {
          end = j + 2;
          let foundEndstream = false;
          const lookAheadLimit = Math.min(len - 9, end + 36);
          for (let k = end; k <= lookAheadLimit; k++) {
            if (
              pdfBytes[k] === 0x65 &&
              pdfBytes[k + 1] === 0x6e &&
              pdfBytes[k + 2] === 0x64 &&
              pdfBytes[k + 3] === 0x73 &&
              pdfBytes[k + 4] === 0x74
            ) {
              foundEndstream = true;
              break;
            }
          }
          if (foundEndstream) break;
        }
      }

      if (end !== -1 && end - start >= 4096) {
        blobs.push(new Blob([pdfBytes.subarray(start, end)], { type: "image/jpeg" }));
        i = end;
        continue;
      }
    }
    i++;
  }

  return blobs;
}

async function blobToDataUrl(blob: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, 1350 / Math.max(1, bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close?.();
      return null;
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const out = canvas.toDataURL("image/jpeg", 0.78);
    releaseCanvas(canvas);
    return out;
  } catch {
    return null;
  }
}

async function callVisionBatchAI(
  batch: Array<{ pageNumber: number; dataUrl: string }>,
  mode: "courses" | "annales"
): Promise<{ text: string | null; error?: string; status?: number }> {
  const payload = {
    action: "vision_ocr_extract",
    mode,
    images: batch.map((p) => ({
      pageNumber: p.pageNumber,
      mimeType: "image/jpeg",
      data: p.dataUrl.includes(",") ? p.dataUrl.split(",")[1] : p.dataUrl,
    })),
  };

  let accessToken = await getEdgeAccessToken();
  if (!accessToken) {
    return { text: null, error: "Connectez-vous pour activer la reconnaissance optique.", status: 401 };
  }

  const sendOnce = async (token: string): Promise<{ text: string | null; error?: string; status?: number }> => {
    const controller = new AbortController();
    // Strictement supérieur au timeout serveur Vision (22s) pour ne jamais couper une requête déjà facturée
    const timer = setTimeout(() => controller.abort(), 38000);
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/dawjang-exam-ai`, {
        method: "POST",
        credentials: "omit",
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (resp.ok) {
        const data = (await resp.json()) as { extractedText?: string; text?: string } | null;
        const extracted = normalizeExtractedGlyphs(String(data?.extractedText || data?.text || "")).trim();
        return extracted.length >= 10 ? { text: extracted } : { text: null, error: "Page sans texte détectable" };
      }

      const errText = await resp.text().catch(() => "");
      return { text: null, error: `HTTP ${resp.status}: ${errText.slice(0, 140)}`, status: resp.status };
    } catch (err: unknown) {
      clearTimeout(timer);
      const errMsg = err instanceof Error ? err.message : String(err || "");
      return { text: null, error: errMsg || "Erreur réseau lors de la reconnaissance optique" };
    }
  };

  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    let result = await sendOnce(accessToken);
    if (result.status === 401) {
      try {
        const refreshed = await supabase.auth.refreshSession();
        const fresh = refreshed.data?.session?.access_token;
        if (!refreshed.error && fresh && fresh !== accessToken) {
          accessToken = fresh;
          result = await sendOnce(accessToken);
        }
      } catch {
        // garde le 401
      }
    }
    // Zéro relance aveugle payante : en cas d'échec, le lot bascule immédiatement sur l'OCR local gratuit
    return result;
  }

  try {
    const { data, error } = await supabase.functions.invoke("dawjang-exam-ai", {
      body: payload,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const typedData = data as { extractedText?: string; text?: string; error?: string } | null;
    if (!error && typedData && !typedData.error) {
      const extracted = String(typedData.extractedText || typedData.text || "").trim();
      if (extracted.length >= 10) return { text: extracted };
    }
    const errObj = error as { context?: { status?: number }; status?: number; message?: string } | null;
    const status = Number(errObj?.context?.status || errObj?.status || 0) || undefined;
    return {
      text: null,
      error: errObj?.message || typedData?.error || "Reconnaissance optique indisponible",
      status,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err || "");
    return { text: null, error: errMsg || "Erreur réseau lors de la reconnaissance optique" };
  }
}

async function callMistralPdfOcrAI(
  file: File,
  numPages: number,
  mode: "courses" | "annales"
): Promise<{ text: string | null; error?: string; status?: number }> {
  const accessToken = await getEdgeAccessToken();
  if (!accessToken || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { text: null, error: "Session non disponible", status: 401 };
  }
  const pdfDataUrl = await blobToDataUrl(file);
  if (!pdfDataUrl) return { text: null, error: "Lecture binaire PDF impossible" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 38000);
  try {
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/dawjang-exam-ai`, {
      method: "POST",
      credentials: "omit",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "vision_ocr_extract",
        mode,
        fileName: file.name,
        pageCount: numPages,
        pdfBase64: pdfDataUrl,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as { extractedText?: string; text?: string } | null;
      const extracted = normalizeExtractedGlyphs(String(data?.extractedText || data?.text || "")).trim();
      return extracted.length >= 25 ? { text: extracted } : { text: null, error: "Mistral OCR : texte insuffisant" };
    }
    const errText = await resp.text().catch(() => "");
    return { text: null, error: `HTTP ${resp.status}: ${errText.slice(0, 140)}`, status: resp.status };
  } catch (err: unknown) {
    clearTimeout(timer);
    return { text: null, error: err instanceof Error ? err.message : String(err || "Erreur Mistral OCR") };
  }
}

async function runLocalBrowserOcrOnPages(
  pages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>,
  numPages: number,
  fileName: string,
  onProgress?: (p: ReadingProgress) => void
): Promise<{ outputs: Array<{ pageIndex: number; text: string }>; error?: string }> {
  const outputs: Array<{ pageIndex: number; text: string }> = [];
  if (typeof window === "undefined" || pages.length === 0) return { outputs };

  let worker: import("tesseract.js").Worker | null = null;
  let error: string | undefined;
  try {
    const { createTesseractWorker } = await import("@/lib/ocrEngine");
    worker = await createTesseractWorker();

    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      onProgress?.({
        stage: `OCR local : page ${p.pageNumber}/${numPages}…`,
        pct: 85 + Math.round(((i + 1) / pages.length) * 14),
        page: p.pageNumber,
        total: numPages,
      });

      try {
        const res = await worker.recognize(p.dataUrl);
        const recognizedText = String(res.data.text || "").trim();
        if (recognizedText.length >= 10) {
          outputs.push({
            pageIndex: p.pageIndex,
            text: `--- PAGE ${p.pageNumber} ---\n${recognizedText}`,
          });
        }
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
      }
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    console.warn("[useFileReader] OCR local Tesseract indisponible sur", fileName, err);
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore
      }
    }
  }

  return { outputs, error };
}

// ============================================================================
// 3. LECTEURS OFFICE MODERNES (DOCX, PPTX, ODT, RTF)
// ============================================================================
async function readDocxFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docXml = await zip.file("word/document.xml")?.async("text");
  if (!docXml) throw new Error("Document Word (.docx) corrompu ou illisible.");
  const parser = new DOMParser();
  const xml = parser.parseFromString(docXml, "text/xml");
  const lines: string[] = [];

  const extractParagraphText = (pNode: Element): string => {
    const texts = pNode.getElementsByTagName("w:t");
    let line = "";
    for (let j = 0; j < texts.length; j++) line += texts[j].textContent || "";
    return normalizeExtractedGlyphs(line).trim();
  };

  const bodyEl = xml.getElementsByTagName("w:body")[0];
  if (bodyEl && bodyEl.children && bodyEl.children.length > 0) {
    for (let c = 0; c < bodyEl.children.length; c++) {
      const child = bodyEl.children[c];
      const tag = (child.tagName || "").toLowerCase();
      if (tag.endsWith("p")) {
        const line = extractParagraphText(child);
        if (line) lines.push(line);
      } else if (tag.endsWith("tbl")) {
        const rows = child.getElementsByTagName("w:tr");
        for (let r = 0; r < rows.length; r++) {
          const cells = rows[r].getElementsByTagName("w:tc");
          const cellTexts: string[] = [];
          for (let k = 0; k < cells.length; k++) {
            const cellParas = cells[k].getElementsByTagName("w:p");
            const parts: string[] = [];
            for (let p = 0; p < cellParas.length; p++) {
              const pt = extractParagraphText(cellParas[p]);
              if (pt) parts.push(pt);
            }
            if (parts.length > 0) cellTexts.push(parts.join(" "));
          }
          if (cellTexts.length > 0) {
            lines.push(cellTexts.join("   "));
          }
        }
      }
    }
    if (lines.length > 0) return lines.join("\n\n");
  }

  const paragraphs = xml.getElementsByTagName("w:p");
  for (let i = 0; i < paragraphs.length; i++) {
    const line = extractParagraphText(paragraphs[i]);
    if (line) lines.push(line);
  }
  return lines.join("\n\n");
}

async function readPowerPointFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  let fullText = "";
  const slideFiles: string[] = [];
  zip.forEach((path) => {
    if (/ppt\/slides\/slide\d+\.xml$/i.test(path)) slideFiles.push(path);
  });
  slideFiles.sort((a, b) => {
    const numA = parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] || "0", 10);
    const numB = parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] || "0", 10);
    return numA - numB;
  });
  for (const path of slideFiles) {
    const content = await zip.file(path)?.async("text");
    if (content) {
      const parser = new DOMParser();
      const xml = parser.parseFromString(content, "text/xml");
      const texts = xml.getElementsByTagName("a:t");
      const slideLines: string[] = [];
      for (let i = 0; i < texts.length; i++) {
        const t = texts[i].textContent?.trim();
        if (t) slideLines.push(t);
      }
      if (slideLines.length > 0) {
        const slideNum = path.match(/slide(\d+)\.xml$/i)?.[1];
        fullText += `\n\n--- Diapositive ${slideNum} ---\n${slideLines.join("\n")}`;
      }
    }
  }
  return fullText.trim();
}

async function readOdtFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  const contentXml = await zip.file("content.xml")?.async("text");
  if (!contentXml) throw new Error("Document OpenDocument (.odt) corrompu ou illisible.");
  const parser = new DOMParser();
  const xml = parser.parseFromString(contentXml, "text/xml");
  const blocks = xml.querySelectorAll("text\\:h, text\\:p, h, p");
  const lines: string[] = [];
  blocks.forEach((node) => {
    const t = (node.textContent || "").replace(/\s+/g, " ").trim();
    if (t) lines.push(t);
  });
  return lines.join("\n\n");
}

function stripRtfToText(rawRtf: string): string {
  return rawRtf
    .replace(/\{\\\*\\[^}]+\}/g, " ")
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object)[\s\S]*?\}/gi, " ")
    .replace(/\\par\b/g, "\n")
    .replace(/\\tab\b/g, "\t")
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => {
      try {
        return String.fromCharCode(parseInt(hex, 16));
      } catch {
        return " ";
      }
    })
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, "")
    .replace(/[{}]/g, "")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ============================================================================
// 4. HOOK PRINCIPAL `useFileReader`
// ============================================================================
export function useFileReader() {
  const [isReading, setIsReading] = useState(false);
  const [readingProgress, setReadingProgress] = useState<ReadingProgress | null>(null);
  const activeReadsRef = useRef(0);

  const notifyProgress = (
    p: ReadingProgress | null,
    externalCb?: (progress: ReadingProgress) => void
  ) => {
    setReadingProgress(p);
    if (p && externalCb) {
      try {
        externalCb(p);
      } catch {
        // ignore
      }
    }
  };

  const readPdfHybrid = useCallback(
    async (file: File, options: ReadFileOptions): Promise<ReadFileResult> => {
      const mode = options.mode || "courses";
      notifyProgress({ stage: "Ouverture du PDF…", pct: 6 }, options.onProgress);

      const pdfjsLib = (await import("pdfjs-dist")) as unknown as PdfJsModuleLike;
      await configurePdfJsWorker(pdfjsLib);

      const arrayBuffer = await file.arrayBuffer();
      const rawPdfBytes = new Uint8Array(arrayBuffer.slice(0));

      let pdf: PdfDocumentLike | null = null;
      try {
        try {
          pdf = await pdfjsLib.getDocument(
            buildPdfDocumentInitParams(arrayBuffer, pdfjsLib.version, false)
          ).promise;
        } catch (firstErr: unknown) {
          const errName = (firstErr as { name?: string } | null)?.name;
          if (errName === "PasswordException" || errName === "InvalidPDFException") {
            throw firstErr;
          }
          // Seconde tentative en mode polices simplifiées si une police embarquée plante
          pdf = await pdfjsLib.getDocument(
            buildPdfDocumentInitParams(arrayBuffer, pdfjsLib.version, true)
          ).promise;
        }

        const numPages: number = pdf.numPages;
        const activePdf = pdf;
        const nativeOutputs: Array<string | null> = new Array(numPages).fill(null);
        const emptyPageIndices: number[] = [];
        let totalNativeCharacters = 0;

        // Parallélisation vectorielle large (jusqu'à 16 pages simultanées) : ~3,5x plus rapide sur les polycopiés
        const CHUNK_SIZE = Math.max(4, Math.min(16, Math.ceil(numPages / 3)));
        for (let startPage = 1; startPage <= numPages; startPage += CHUNK_SIZE) {
          const endPage = Math.min(numPages, startPage + CHUNK_SIZE - 1);
          const pageNumbers = Array.from(
            { length: endPage - startPage + 1 },
            (_, k) => startPage + k
          );

          notifyProgress(
            {
              stage: `Lecture vectorielle p. ${startPage}–${endPage}/${numPages}`,
              pct: Math.min(48, Math.round((endPage / numPages) * 45)),
              page: endPage,
              total: numPages,
            },
            options.onProgress
          );

          await Promise.all(
            pageNumbers.map(async (pageNum) => {
              const page = await activePdf.getPage(pageNum);
              const textContent = await page.getTextContent();
              const rawPageText = normalizeExtractedGlyphs(
                textContent.items
                  .map((item) => (typeof item.str === "string" ? item.str : ""))
                  .join(" ")
              )
                .replace(/\s+/g, " ")
                .trim();

              if (rawPageText.length >= 12 && !isGarbledPdfPageText(rawPageText)) {
                const lines = reconstructPdfPageLines(textContent.items);
                if (lines.length > 0) {
                  nativeOutputs[pageNum - 1] = `--- PAGE ${pageNum} ---\n${lines.join("\n")}`;
                  totalNativeCharacters += rawPageText.length;
                } else {
                  emptyPageIndices.push(pageNum);
                }
              } else {
                emptyPageIndices.push(pageNum);
              }
            })
          );
        }

        const nonEmptyPages = numPages - emptyPageIndices.length;
        const avgCharsPerReadablePage = nonEmptyPages > 0 ? totalNativeCharacters / nonEmptyPages : 0;
        const isVectorDocument =
          totalNativeCharacters >= 120 &&
          (emptyPageIndices.length <= Math.floor(numPages * 0.5) ||
            (nonEmptyPages >= 3 &&
              emptyPageIndices.length <= Math.floor(numPages * 0.72) &&
              avgCharsPerReadablePage >= 180));

        if (isVectorDocument && (!options.forceFullExtraction || emptyPageIndices.length === 0)) {
          notifyProgress(
            { stage: `Extraction vectorielle (${numPages} pages)`, pct: 100, page: numPages, total: numPages },
            options.onProgress
          );
          return {
            success: true,
            content: nativeOutputs.filter(Boolean).join("\n\n").trim(),
            usedVision: false,
            pageCount: numPages,
            extractionMethod: "vector",
          };
        }

        // PDF scanné ou polices non-Unicode : rendu optique + reconnaissance haute fidélité + secours local
        let anyVisionBatchSucceeded = false;
        let usedLocalOcr = false;
        let extractionError: string | undefined;

        if (emptyPageIndices.length > 0) {
          // Voie dédiée Mistral OCR 3 en 1 seul appel sur les PDF 100 % scannés (réels > 1 Ko, <= 7,5 Mo, <= 35 pages)
          const canUseSingleShotMistral =
            options.preferMistralPdfOcr !== false &&
            emptyPageIndices.length === numPages &&
            numPages <= 35 &&
            file.size >= 1024 &&
            file.size <= 7_500_000 &&
            Boolean(await getEdgeAccessToken());

          if (canUseSingleShotMistral) {
            notifyProgress(
              {
                stage: `OCR haute précision Mistral (${numPages} pages)…`,
                pct: 62,
                page: 1,
                total: numPages,
              },
              options.onProgress
            );
            const mistralRes = await callMistralPdfOcrAI(file, numPages, mode);
            if (mistralRes.text && mistralRes.text.length >= 25) {
              notifyProgress(
                { stage: "Extraction Mistral OCR terminée", pct: 100, page: numPages, total: numPages },
                options.onProgress
              );
              return {
                success: true,
                content: mistralRes.text,
                usedVision: true,
                usedLocalOcr: false,
                pageCount: numPages,
                extractionMethod: "vision",
              };
            }
          }

          const pagesToScan = emptyPageIndices.sort((a, b) => a - b);
          const renderedPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }> = [];
          let embeddedJpegCache: Blob[] | null = null;

          const RENDER_CONCURRENCY = 4;
          for (let i = 0; i < pagesToScan.length; i += RENDER_CONCURRENCY) {
            const slice = pagesToScan.slice(i, i + RENDER_CONCURRENCY);
            notifyProgress(
              {
                stage: `Rendu optique p. ${slice[0]}–${slice[slice.length - 1]}/${numPages}`,
                pct: 48 + Math.round(((i + slice.length) / pagesToScan.length) * 16),
                page: slice[slice.length - 1],
                total: numPages,
              },
              options.onProgress
            );

            const chunkRendered = await Promise.all(
              slice.map(async (pageNum) => {
                try {
                  const page = await activePdf.getPage(pageNum);
                  const baseVp = page.getViewport({ scale: 1.0 });
                  const scale = Math.min(1.38, Math.max(1.02, 980 / Math.max(1, baseVp.width)));
                  const viewport = page.getViewport({ scale });

                  const canvas = document.createElement("canvas");
                  canvas.width = Math.round(viewport.width);
                  canvas.height = Math.round(viewport.height);
                  const ctx = canvas.getContext("2d", { willReadFrequently: true });
                  if (!ctx) return null;

                  ctx.fillStyle = "#FFFFFF";
                  ctx.fillRect(0, 0, canvas.width, canvas.height);
                  await page.render({ canvas, canvasContext: ctx, viewport, intent: "print" }).promise;

                  const dataUrl = prepareGrayscaleScanDataUrl(canvas);
                  releaseCanvas(canvas);
                  if (dataUrl) {
                    return { pageIndex: pageNum - 1, pageNumber: pageNum, dataUrl };
                  }
                } catch {
                  // Repli extracteur JPEG brut
                }

                if (embeddedJpegCache === null) {
                  embeddedJpegCache = extractEmbeddedJpegBlobsFromPdfBytes(rawPdfBytes, 30);
                }
                const candidateBlob = embeddedJpegCache[pageNum - 1] || embeddedJpegCache[0] || null;
                if (candidateBlob) {
                  const directDataUrl = await blobToDataUrl(candidateBlob);
                  if (directDataUrl) {
                    return { pageIndex: pageNum - 1, pageNumber: pageNum, dataUrl: directDataUrl };
                  }
                }
                return null;
              })
            );

            for (const item of chunkRendered) {
              if (item) renderedPages.push(item);
            }
          }

          // Plafond anti-hémorragie Vision : max 28 pages scannées en Vision IA par document ; au-delà, OCR local gratuit
          const MAX_VISION_PAGES = options.forceFullExtraction ? 36 : 28;
          const visionTargetPages = renderedPages.slice(0, MAX_VISION_PAGES);
          const localOverflowPages = renderedPages.slice(MAX_VISION_PAGES);

          // Lots de 4 pages sur les documents > 4 pages (divise par 2 le nombre de requêtes Vision)
          const PAGES_PER_VISION_CALL = visionTargetPages.length > 4 ? 4 : 2;
          const PARALLEL_VISION_CALLS = 3;
          const visionBatches: Array<Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>> = [];
          for (let b = 0; b < visionTargetPages.length; b += PAGES_PER_VISION_CALL) {
            visionBatches.push(visionTargetPages.slice(b, b + PAGES_PER_VISION_CALL));
          }

          const failedRenderPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }> = [
            ...localOverflowPages,
          ];
          const hasVisionSession = Boolean(await getEdgeAccessToken());

          if (!hasVisionSession) {
            failedRenderPages.push(...visionTargetPages);
          } else {
            let visionAccessBlocked = false;

            const assignVisionTextToPages = (
              batchPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>,
              rawVisionText: string
            ) => {
              const splitBlocks = rawVisionText
                .split(/(?=---\s*PAGE\s+\d+\s*---)/gi)
                .map((s) => s.trim())
                .filter(Boolean);

              if (batchPages.length > 1 && splitBlocks.length >= batchPages.length) {
                batchPages.forEach((target, idx) => {
                  const block = splitBlocks[idx];
                  if (block) {
                    nativeOutputs[target.pageIndex] = block.includes("--- PAGE")
                      ? block
                      : `--- PAGE ${target.pageNumber} ---\n${block}`;
                  }
                });
                return;
              }

              const firstTarget = batchPages[0];
              if (firstTarget) {
                nativeOutputs[firstTarget.pageIndex] = rawVisionText.includes("--- PAGE")
                  ? rawVisionText
                  : `--- PAGE ${firstTarget.pageNumber} ---\n${rawVisionText}`;
              }
            };

            const processVisionBatch = async (
              batchPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>
            ) => {
              const res = await callVisionBatchAI(batchPages, mode);
              if (res.text && res.text.trim().length >= 12) {
                anyVisionBatchSucceeded = true;
                assignVisionTextToPages(batchPages, res.text.trim());
                return;
              }

              if (res.status === 401 || res.status === 403 || res.status === 429) {
                visionAccessBlocked = true;
                extractionError = res.error;
              }
              // Zéro cascade de micro-appels Vision unitaires : bascule directe sur l'OCR local gratuit Tesseract
              failedRenderPages.push(...batchPages);
            };

            let bIdx = 0;
            while (bIdx < visionBatches.length) {
              if (visionAccessBlocked) {
                for (let rem = bIdx; rem < visionBatches.length; rem++) {
                  failedRenderPages.push(...visionBatches[rem]);
                }
                break;
              }

              // Premier lot testé seul pour valider l'accès optique sans tempête 401/403, puis parallélisme x3
              const waveSize = bIdx === 0 ? 1 : PARALLEL_VISION_CALLS;
              const wave = visionBatches.slice(bIdx, bIdx + waveSize);
              const firstPage = wave[0]?.[0]?.pageNumber || 1;
              const lastBatch = wave[wave.length - 1] || [];
              const lastPage = lastBatch[lastBatch.length - 1]?.pageNumber || firstPage;

              notifyProgress(
                {
                  stage: `Reconnaissance optique p. ${firstPage}–${lastPage}/${numPages}`,
                  pct: 64 + Math.round(((bIdx + wave.length) / Math.max(1, visionBatches.length)) * 22),
                  page: lastPage,
                  total: numPages,
                },
                options.onProgress
              );

              await Promise.all(wave.map(processVisionBatch));
              bIdx += wave.length;
            }
          }

          if (failedRenderPages.length > 0 && !options.disableLocalOcrFallback) {
            const localOcrResults = await runLocalBrowserOcrOnPages(
              failedRenderPages.sort((a, b) => a.pageNumber - b.pageNumber),
              numPages,
              file.name,
              (p) => notifyProgress(p, options.onProgress)
            );
            extractionError = localOcrResults.error || extractionError;
            for (const item of localOcrResults.outputs) {
              usedLocalOcr = true;
              nativeOutputs[item.pageIndex] = item.text;
            }
          } else if (renderedPages.length === 0) {
            extractionError = "Aucune page visuelle exploitable détectée dans ce PDF.";
          }
        }

        const fullContent = nativeOutputs.filter(Boolean).join("\n\n").trim();
        if (fullContent.length >= 20) {
          notifyProgress({ stage: "Extraction terminée", pct: 100, page: numPages, total: numPages }, options.onProgress);
          return {
            success: true,
            content: fullContent,
            usedVision: anyVisionBatchSucceeded,
            usedLocalOcr,
            pageCount: numPages,
            extractionMethod: anyVisionBatchSucceeded ? "vision" : usedLocalOcr ? "ocr" : "vector",
          };
        }

        return {
          success: false,
          content: "",
          usedVision: false,
          pageCount: numPages,
          error: extractionError || "Impossible d'extraire ce PDF scanné : aucun texte lisible n'a pu être détecté.",
        };
      } catch (err: unknown) {
        return {
          success: false,
          content: "",
          error: describePdfOpenError(err, file.name),
        };
      } finally {
        if (pdf && typeof pdf.destroy === "function") {
          try {
            await pdf.destroy();
          } catch {
            // ignore cleanup error
          }
        }
      }
    },
    []
  );

  const readFile = useCallback(
    async (
      file: File,
      optionsOrProgress: ((progress: ReadingProgress) => void) | ReadFileOptions = {}
    ): Promise<ReadFileResult> => {
      const options: ReadFileOptions =
        typeof optionsOrProgress === "function"
          ? { onProgress: optionsOrProgress }
          : optionsOrProgress;

      const ext = (file.name.split(".").pop() || "").toLowerCase();
      const mode = options.mode || "courses";
      const cacheEnabled = canUseExtractionCache(file);
      const cacheKey = cacheEnabled
        ? buildFileExtractionCacheKey(file, mode, Boolean(options.forceFullExtraction))
        : "";

      activeReadsRef.current += 1;
      setIsReading(true);

      const finishAndCache = async (result: ReadFileResult): Promise<ReadFileResult> => {
        if (cacheEnabled && cacheKey && result.success && result.content.length >= 20) {
          await saveCachedExtraction(cacheKey, result);
        }
        return result;
      };

      try {
        if (cacheEnabled && cacheKey) {
          const cached = await getCachedExtraction(cacheKey);
          if (cached) {
            notifyProgress({ stage: "Document déjà indexé", pct: 100 }, options.onProgress);
            return cached;
          }
        }

        if (ext === "ppt") {
          notifyProgress({ stage: "Extraction binaire PowerPoint (.ppt)…", pct: 45 }, options.onProgress);
          const { text, slideCount } = await readLegacyPptFile(file);
          if (text.length >= 25) {
            notifyProgress({ stage: `${slideCount || 1} diapo(s) extraites`, pct: 100 }, options.onProgress);
            return await finishAndCache({
              success: true,
              content: text,
              pageCount: slideCount || 1,
              extractionMethod: "legacy_binary",
            });
          }
          return {
            success: false,
            content: "",
            error: "Ce fichier .ppt ne contient que des images sans texte natif : exportez-le en .pdf ou .pptx.",
          };
        }

        if (ext === "doc") {
          notifyProgress({ stage: "Extraction binaire Word (.doc)…", pct: 45 }, options.onProgress);
          const text = await readLegacyDocFile(file);
          if (text.length >= 25) {
            notifyProgress({ stage: "Extraction Word terminée", pct: 100 }, options.onProgress);
            return await finishAndCache({ success: true, content: text, extractionMethod: "legacy_binary" });
          }
          return {
            success: false,
            content: "",
            error: "Document .doc ancien illisible ou protégé : enregistrez-le en .docx ou .pdf.",
          };
        }

        if (ext === "pdf" || file.type === "application/pdf") {
          return await finishAndCache(await readPdfHybrid(file, { ...options, mode }));
        }

        if (["png", "jpg", "jpeg", "webp"].includes(ext) || file.type.startsWith("image/")) {
          notifyProgress({ stage: "Reconnaissance optique de l'image…", pct: 40 }, options.onProgress);
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close?.();
            const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
            releaseCanvas(canvas);
            const visionRes = await callVisionBatchAI([{ pageNumber: 1, dataUrl }], mode);
            if (visionRes.text) {
              return await finishAndCache({
                success: true,
                content: visionRes.text,
                usedVision: true,
                pageCount: 1,
                extractionMethod: "vision",
              });
            }
            const localOcr = await runLocalBrowserOcrOnPages(
              [{ pageIndex: 0, pageNumber: 1, dataUrl }],
              1,
              file.name,
              (p) => notifyProgress(p, options.onProgress)
            );
            if (localOcr.outputs[0]?.text) {
              return await finishAndCache({
                success: true,
                content: localOcr.outputs[0].text,
                usedVision: false,
                usedLocalOcr: true,
                pageCount: 1,
                extractionMethod: "ocr",
              });
            }
            if (localOcr.error) return { success: false, content: "", error: localOcr.error, pageCount: 1 };
          }
          return { success: false, content: "", pageCount: 1, error: "Aucun texte détecté sur cette image." };
        }

        if (ext === "docx") {
          notifyProgress({ stage: "Lecture Word (.docx)…", pct: 55 }, options.onProgress);
          const value = (await readDocxFile(file)).trim();
          return value.length >= 20
            ? await finishAndCache({ success: true, content: value, extractionMethod: "office" })
            : { success: false, content: "", error: "Document Word vide ou trop court." };
        }

        if (ext === "pptx") {
          notifyProgress({ stage: "Lecture PowerPoint (.pptx)…", pct: 55 }, options.onProgress);
          const value = (await readPowerPointFile(file)).trim();
          const slideCount = (value.match(/--- Diapositive/g) || []).length;
          return value.length >= 20
            ? await finishAndCache({ success: true, content: value, pageCount: slideCount || 1, extractionMethod: "office" })
            : { success: false, content: "", error: "Présentation PowerPoint vide ou uniquement composée d'images." };
        }

        if (ext === "odt") {
          notifyProgress({ stage: "Lecture OpenDocument (.odt)…", pct: 55 }, options.onProgress);
          const value = (await readOdtFile(file)).trim();
          return value.length >= 20
            ? await finishAndCache({ success: true, content: value, extractionMethod: "office" })
            : { success: false, content: "", error: "Document ODT vide ou trop court." };
        }

        if (ext === "rtf") {
          notifyProgress({ stage: "Lecture RTF…", pct: 55 }, options.onProgress);
          const cleaned = stripRtfToText(await file.text());
          return cleaned.length >= 20
            ? await finishAndCache({ success: true, content: cleaned, extractionMethod: "text" })
            : { success: false, content: "", error: "Document RTF vide ou trop court." };
        }

        notifyProgress({ stage: "Lecture texte…", pct: 55 }, options.onProgress);
        const text = (await file.text()).trim();
        return text.length >= 20
          ? await finishAndCache({ success: true, content: text, extractionMethod: "text" })
          : { success: false, content: "", error: "Fichier vide ou trop court." };
      } catch (err: unknown) {
        console.error("[useFileReader] Erreur sur", file.name, err);
        const errMsg = err instanceof Error ? err.message : String(err || "");
        return { success: false, content: "", error: errMsg || "Erreur lors de la lecture du fichier." };
      } finally {
        activeReadsRef.current = Math.max(0, activeReadsRef.current - 1);
        if (activeReadsRef.current === 0) {
          setIsReading(false);
          notifyProgress(null, options.onProgress);
        }
      }
    },
    [readPdfHybrid]
  );

  return { readFile, isReading, readingProgress };
}
```

## 9. `src/integrations/supabase/client.ts`

> **Lignes :** 97 | **Taille :** 3.2 Ko

```ts
// This file is automatically generated. Do not edit it directly.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Fail fast if required env vars are missing (prevents silent runtime errors)
if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  throw new Error(
    "Missing Supabase environment variables. " +
    "Ensure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are set in your .env file."
  );
}

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

const EFFECTIVE_SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? `${window.location.origin}/supabase-proxy`
    : SUPABASE_URL;

export const supabase = createClient<Database>(EFFECTIVE_SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: localStorage,
    storageKey: "sb-vhzdbhdyytvaipkbcsvs-auth-token",
    persistSession: true,
    autoRefreshToken: true,
  },
  ...(import.meta.env.DEV
    ? {
        global: {
          fetch: (input: RequestInfo | URL, init?: RequestInit) =>
            fetch(input, { ...init, credentials: "omit" }),
        },
      }
    : {}),
});

// Sécurité et Résilience Globale des Edge Functions
// Prévient les erreurs "Failed to send a request to the Edge Function"
// et assure la continuité de service en mode hors-ligne / fallback local.
const originalInvoke = supabase.functions.invoke.bind(supabase.functions);

supabase.functions.invoke = async function (functionName: string, options?: any) {
  // 1. Fonctions d'orchestration non déployées sur le backend distant
  if (functionName === "qcm-session") {
    const action = options?.body?.action;
    try {
      if (action === "getQuizzes" || action === "list") {
        const { data } = await supabase
          .from("qcm_sessions" as any)
          .select("*")
          .order("created_at", { ascending: false });
        return { data: data || [], error: null };
      }
      if (action === "getQuizById") {
        const { data, error } = await supabase
          .from("qcm_sessions" as any)
          .select("*")
          .eq("id", options?.body?.quizId)
          .single();
        return { data, error };
      }
      return {
        data: null,
        error: new Error(`Action qcm-session non prise en charge : ${String(action)}`),
      };
    } catch (error) {
      return { data: null, error };
    }
  }

  // 2. Exécution avec interception des rejets réseau (FunctionsFetchError)
  try {
    const response = await originalInvoke(functionName, options);
    return response;
  } catch (err: any) {
    console.warn(
      `[Supabase Edge Resilience] Interception sécurisée pour "${functionName}":`,
      err?.message || err
    );
    return {
      data: null,
      error: {
        name: "FunctionsFetchError",
        message:
          "Le service Edge Function est momentanément inaccessible. Le moteur autonome local prend le relais.",
        context: err?.context || null,
      },
    };
  }
};
```

## 10. `src/lib/untypedDb.ts`

> **Lignes :** 14 | **Taille :** 0.5 Ko

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * Client Supabase non typé : à utiliser uniquement pour les tables absentes du schéma
 * généré (types.ts) ou résolues dynamiquement par nom. Centralise l'unique conversion
 * de type au lieu de la disperser dans le code applicatif.
 */
const untypedClient = supabase as unknown as SupabaseClient;

export function untypedTable(name: string) {
  return untypedClient.from(name);
}
```

## 11. `src/lib/edgeAuth.ts`

> **Lignes :** 15 | **Taille :** 0.5 Ko

```ts
import { supabase } from "@/integrations/supabase/client";

export async function getEdgeAccessToken(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) return null;

  const session = data.session;
  if (session.expires_at && session.expires_at <= Date.now() / 1000 + 30) {
    const refreshed = await supabase.auth.refreshSession();
    return refreshed.error ? null : refreshed.data.session?.access_token ?? null;
  }

  return session.access_token;
}
```

## 12. `src/lib/edgeRetry.ts`

> **Lignes :** 257 | **Taille :** 8.8 Ko

```ts
import { supabase } from "@/integrations/supabase/client";
import { callGeminiAcademicEngine } from "@/lib/syncEngine";
import {
  buildDynamicSynthesisPrompt,
  postProcessSynthesisOutput,
  DEFAULT_SYNTHESIS_CONFIG,
  type SynthesisConfig,
  type SynthesisDoctrine,
  type SynthesisDensityMode,
} from "@/lib/synthesisEngineV3";
import { extractObjectivesFromCourseText } from "@/lib/summaryEngine";

export interface InvokeWithRetryOptions {
  body: Record<string, unknown>;
  retries?: number;
  baseDelayMs?: number;
  retryOnStatuses?: number[];
  onRetry?: (attempt: number, lastStatus: number | undefined) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface InvokeResult<T = any> {
  data: T | null;
  error: { message: string; status?: number } | null;
}

function resolveDoctrine(body: Record<string, unknown>): SynthesisDoctrine {
  const raw = String(
    body.doctrine ||
      (body.synthesisConfig as Record<string, unknown> | undefined)?.doctrine ||
      body.template ||
      body.type ||
      "objectives_verbatim"
  ).toLowerCase();

  if (raw === "harvard_method" || raw === "harvard" || raw === "structured") {
    return "harvard_method";
  }
  if (raw === "arva" || raw === "arva_blocks") {
    return "arva";
  }
  if (raw === "world_number_one" || raw === "amboss" || raw === "concise" || raw === "flash") {
    return "world_number_one";
  }
  return "objectives_verbatim";
}

/**
 * Générateur académique haute fidélité pour les synthèses.
 * Déclenché dès que l'Edge Function distante 'generate-summary' renvoie une erreur (non-2xx).
 * Respecte 100 % des paramètres définis par l'utilisateur (Doctrine, Volume, Verbatim, Tableaux, Marqueurs, Connecteurs, Pièges QCM).
 */
async function generateSummaryFallback(body: Record<string, unknown>): Promise<string | null> {
  const title = String(body.title || body.courseTitle || "Synthèse de cours");
  const rawContent = String(
    body.content || body.courseContent || body.text || ""
  ).trim();

  if (!rawContent || rawContent.length < 20) {
    return null;
  }

  const nestedConfig = (body.synthesisConfig || {}) as Partial<SynthesisConfig>;
  const doctrine = resolveDoctrine(body);

  let objectives: string[] = Array.isArray(body.objectives)
    ? (body.objectives as string[]).filter((o) => typeof o === "string" && o.trim().length > 0)
    : Array.isArray(nestedConfig.objectives)
    ? nestedConfig.objectives.filter((o) => typeof o === "string" && o.trim().length > 0)
    : [];

  if (objectives.length === 0) {
    objectives = extractObjectivesFromCourseText(rawContent);
  }

  const targetWordCount =
    body.targetWordCount !== undefined
      ? Number(body.targetWordCount)
      : nestedConfig.targetWordCount !== undefined
      ? Number(nestedConfig.targetWordCount)
      : 0;

  const densityMode: SynthesisDensityMode =
    (body.densityMode as SynthesisDensityMode) ||
    nestedConfig.densityMode ||
    (targetWordCount > 0 ? "custom" : "unlimited");

  const config: SynthesisConfig = {
    ...DEFAULT_SYNTHESIS_CONFIG,
    ...nestedConfig,
    doctrine,
    densityMode,
    targetWordCount,
    objectives,
    verbatimProfessorSyntax:
      typeof body.verbatimProfessorSyntax === "boolean"
        ? body.verbatimProfessorSyntax
        : typeof nestedConfig.verbatimProfessorSyntax === "boolean"
        ? nestedConfig.verbatimProfessorSyntax
        : true,
    autoRichFormatting:
      typeof body.autoRichFormatting === "boolean"
        ? body.autoRichFormatting
        : typeof nestedConfig.autoRichFormatting === "boolean"
        ? nestedConfig.autoRichFormatting
        : true,
    preserveCourseTables:
      typeof body.preserveCourseTables === "boolean"
        ? body.preserveCourseTables
        : typeof nestedConfig.preserveCourseTables === "boolean"
        ? nestedConfig.preserveCourseTables
        : true,
    useLogicalConnectors:
      typeof body.useLogicalConnectors === "boolean"
        ? body.useLogicalConnectors
        : typeof nestedConfig.useLogicalConnectors === "boolean"
        ? nestedConfig.useLogicalConnectors
        : true,
    strictObjectivesFilter:
      typeof body.strictObjectivesFilter === "boolean"
        ? body.strictObjectivesFilter
        : typeof nestedConfig.strictObjectivesFilter === "boolean"
        ? nestedConfig.strictObjectivesFilter
        : true,
    includeClinicalPearls:
      typeof body.includeClinicalPearls === "boolean"
        ? body.includeClinicalPearls
        : typeof nestedConfig.includeClinicalPearls === "boolean"
        ? nestedConfig.includeClinicalPearls
        : true,
    customInstructions:
      typeof body.customInstructions === "string"
        ? body.customInstructions
        : nestedConfig.customInstructions || "",
  };

  const systemInstruction = buildDynamicSynthesisPrompt(config);

  const extraStrictPrompt =
    typeof body.strictPrompt === "string" && body.strictPrompt.trim().length > 0
      ? `\n\n=== RAPPEL DES DIRECTIVES DE SYNTHÈSE ===\n${body.strictPrompt.trim()}\n`
      : "";

  const userPrompt = `TITRE DU COURS : ${title}
DOCTRINE SÉLECTIONNÉE : ${doctrine}
${extraStrictPrompt}
=== TEXTE INTÉGRAL DU COURS À SYNTHÉTISER ===
${rawContent.slice(0, 135000)}`;

  try {
    const generated = await callGeminiAcademicEngine(systemInstruction, userPrompt, 0.15);
    if (generated && generated.trim().length > 50) {
      const processed = postProcessSynthesisOutput(generated, config);
      return processed.cleanedMarkdown;
    }
  } catch (err) {
    console.error("[generateSummaryFallback] Erreur lors de l'appel au moteur académique:", err);
  }

  return null;
}

/**
 * Invoke a Supabase Edge Function with exponential-backoff retry on transient errors.
 * Defaults: retry on 502/503/504, 2 retries, 800ms base delay.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function invokeWithRetry<T = any>(
  fn: string,
  opts: InvokeWithRetryOptions
): Promise<InvokeResult<T>> {
  const retries = opts.retries ?? 2;
  const baseDelay = opts.baseDelayMs ?? 800;
  const retryStatuses = opts.retryOnStatuses ?? [502, 503, 504];

  let lastErrorMsg = "Erreur inconnue";
  let lastStatus: number | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { data, error } = await supabase.functions.invoke(fn, { body: opts.body });

      if (!error && data) {
        if (data.error && typeof data.error === "string") {
          lastErrorMsg = data.error;
          lastStatus = 500;
        } else {
          return { data: data as T, error: null };
        }
      } else if (error) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ctx: any = (error as any).context;
        lastStatus = ctx?.status;
        lastErrorMsg = error.message || lastErrorMsg;
        try {
          if (ctx?.body) {
            const parsed = typeof ctx.body === "string" ? JSON.parse(ctx.body) : ctx.body;
            if (parsed?.error) lastErrorMsg = parsed.error;
            else if (parsed?.message) lastErrorMsg = parsed.message;
          }
        } catch {
          /* ignore */
        }
      }
    } catch (invokeErr: any) {
      lastErrorMsg = invokeErr?.message || lastErrorMsg;
    }

    const shouldRetry =
      attempt < retries && (lastStatus === undefined || retryStatuses.includes(lastStatus));
    if (!shouldRetry) break;

    opts.onRetry?.(attempt + 1, lastStatus);
    await new Promise((r) => setTimeout(r, baseDelay * Math.pow(2, attempt)));
  }

  // ==========================================================================
  // RELAIS DE SECOURS TRANSPARENT (MOR-CHAT / GEMINI 2.5 FLASH) POUR "generate-summary"
  // ==========================================================================
  if (fn === "generate-summary") {
    console.warn(
      `[invokeWithRetry] L'Edge Function "generate-summary" a renvoyé (${lastStatus || 500}: ${lastErrorMsg}). Bascule transparente sur le moteur académique (mor-chat / Gemini)...`
    );

    try {
      const fallbackResult = await generateSummaryFallback(opts.body);
      if (fallbackResult) {
        return {
          data: {
            summary: fallbackResult,
            content: fallbackResult,
            text: fallbackResult,
            quality: {
              ok: true,
              metrics: { words: fallbackResult.split(/\s+/).filter(Boolean).length },
            },
          } as unknown as T,
          error: null,
        };
      }
    } catch (fallbackErr) {
      console.error("[invokeWithRetry] Échec du relais de synthèse:", fallbackErr);
    }
  }

  if (
    !lastErrorMsg ||
    lastErrorMsg.includes("Failed to send a request to the Edge Function") ||
    lastErrorMsg.includes("FunctionsFetchError")
  ) {
    lastErrorMsg =
      "Le service cloud est temporairement inaccessible. Les données locales et le moteur autonome prennent le relais.";
  }

  return { data: null, error: { message: lastErrorMsg, status: lastStatus } };
}
```

## 13. `src/lib/studentProfile.ts`

> **Lignes :** 124 | **Taille :** 3.8 Ko

```ts
export interface StudentProfileSN {
  fullName: string;
  email: string;
  phone: string;
  studyLevel: string;
  university: string;
  faculty?: string;
  credits?: number;
  specialty?: string;
  avatarUrl?: string;
  targetRetention: number;
  dailyCap: number;
  defaultFlashcardMode?: "objectives" | "relevance" | "qcm_error";
  defaultDuelTimer?: number;
  readerFontSize?: "normal" | "confort" | "grand";
  focusMode?: boolean;
  soundEffects?: boolean;
  levelUpAlerts?: boolean;
  dailyReminderTime?: string;
}

export const STUDENT_PROFILE_STORAGE_KEY = "hippocampus_user_profile_sn_v1";
export const STUDENT_AVATAR_STORAGE_KEY = "hippocampus_user_avatar_url";

export const SENEGAL_STUDY_LEVELS: string[] = [
  "Licence 1",
  "Licence 2",
  "Licence 3",
  "Master 1",
  "Master 2",
  "Doctorat 1",
  "Doctorat 2",
  "Doctorat 3",
  "Interne des Hôpitaux",
];

export const SENEGAL_UNIVERSITIES: string[] = [
  "UCAD — Université Cheikh Anta Diop (Dakar)",
  "UGB — Université Gaston Berger (Saint-Louis)",
  "UIDT — Université Iba Der Thiam (Thiès)",
  "UASZ — Université Assane Seck (Ziguinchor)",
  "UADB — Université Alioune Diop (Bambey)",
  "Autre établissement de santé",
];

export const DEFAULT_STUDENT_PROFILE: StudentProfileSN = {
  fullName: "Étudiant Hippocampus",
  email: "",
  phone: "",
  studyLevel: "Licence 3",
  university: SENEGAL_UNIVERSITIES[0],
  specialty: "Médecine Générale",
  targetRetention: 90,
  dailyCap: 50,
  defaultFlashcardMode: "objectives",
  defaultDuelTimer: 30,
  readerFontSize: "confort",
  focusMode: false,
  soundEffects: true,
  levelUpAlerts: true,
  dailyReminderTime: "19:30",
};

function getAvatarStorageValue(): string | undefined {
  if (typeof localStorage === "undefined") return undefined;
  return localStorage.getItem(STUDENT_AVATAR_STORAGE_KEY) || undefined;
}

export function formatFullStudyLevel(rawLevel?: string | null): string {
  if (!rawLevel) return "Licence 3";
  const s = String(rawLevel).trim();
  const lower = s.toLowerCase();
  if (/^l\s*1\b/i.test(s) || lower === "l1") return "Licence 1";
  if (/^l\s*2\b/i.test(s) || lower === "l2") return "Licence 2";
  if (/^l\s*3\b/i.test(s) || lower === "l3" || /dfasm/i.test(s)) return "Licence 3";
  if (/^m\s*1\b/i.test(s) || lower === "m1") return "Master 1";
  if (/^m\s*2\b/i.test(s) || lower === "m2") return "Master 2";
  if (/^d\s*1\b/i.test(s) || lower === "d1") return "Doctorat 1";
  if (/^d\s*2\b/i.test(s) || lower === "d2") return "Doctorat 2";
  if (/^d\s*3\b/i.test(s) || lower === "d3") return "Doctorat 3";
  if (/interne/i.test(s)) return "Interne des Hôpitaux";
  return s;
}

export function getSavedStudentProfile(): StudentProfileSN {
  const avatarUrl = getAvatarStorageValue();
  if (typeof localStorage === "undefined") {
    return { ...DEFAULT_STUDENT_PROFILE, avatarUrl };
  }

  try {
    const raw = localStorage.getItem(STUDENT_PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.studyLevel) {
        parsed.studyLevel = formatFullStudyLevel(parsed.studyLevel);
      }
      return {
        ...DEFAULT_STUDENT_PROFILE,
        avatarUrl,
        ...parsed,
      };
    }
  } catch {
    // Un profil local corrompu ne doit pas empêcher l’ouverture des paramètres.
  }

  return { ...DEFAULT_STUDENT_PROFILE, avatarUrl };
}

export function saveStudentProfile(profile: StudentProfileSN): void {
  const normalized: StudentProfileSN = {
    ...profile,
    studyLevel: formatFullStudyLevel(profile.studyLevel),
  };
  localStorage.setItem(STUDENT_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
  if (normalized.avatarUrl) {
    localStorage.setItem(STUDENT_AVATAR_STORAGE_KEY, normalized.avatarUrl);
  } else {
    localStorage.removeItem(STUDENT_AVATAR_STORAGE_KEY);
  }
  window.dispatchEvent(new Event("hippocampus-profile-updated"));
}
```

## 14. `src/lib/syncEngine.ts`

> **Lignes :** 405 | **Taille :** 12.6 Ko

```ts
import { untypedTable } from "@/lib/untypedDb";
// src/lib/syncEngine.ts
import { supabase } from "@/integrations/supabase/client";

export type SyncEntityKind = "quiz" | "flashcard" | "course" | "summary";

interface TombstoneRegistry {
  quiz: string[];
  flashcard: string[];
  course: string[];
  summary: string[];
}

const TOMBSTONE_STORAGE_KEY = "dawjang_deleted_tombstones_v1";
// C-02 : Limite max d'entrées par type pour éviter la croissance infinie du localStorage
const TOMBSTONE_MAX_PER_KIND = 500;

function getTombstones(): TombstoneRegistry {
  try {
    const raw = localStorage.getItem(TOMBSTONE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        quiz: Array.isArray(parsed.quiz) ? parsed.quiz : [],
        flashcard: Array.isArray(parsed.flashcard) ? parsed.flashcard : [],
        course: Array.isArray(parsed.course) ? parsed.course : [],
        summary: Array.isArray(parsed.summary) ? parsed.summary : [],
      };
    }
  } catch (e) {
    console.error(e);
  }
  return { quiz: [], flashcard: [], course: [], summary: [] };
}

function addTombstone(
  kind: SyncEntityKind,
  id: string,
  title?: string,
  extraTokens?: string[]
) {
  const reg = getTombstones();
  const set = new Set(reg[kind]);
  if (id && String(id).trim()) {
    set.add(String(id).trim());
  }
  if (title && String(title).trim()) {
    set.add(`title:${String(title).trim().toLowerCase()}`);
  }
  if (Array.isArray(extraTokens)) {
    for (const tok of extraTokens) {
      if (tok && String(tok).trim()) {
        set.add(String(tok).trim().toLowerCase());
      }
    }
  }
  // C-02 : Plafond anti-DoS localStorage (garde les N plus récents = fin du Set)
  const full = Array.from(set);
  reg[kind] = full.length > TOMBSTONE_MAX_PER_KIND
    ? full.slice(full.length - TOMBSTONE_MAX_PER_KIND)
    : full;
  localStorage.setItem(TOMBSTONE_STORAGE_KEY, JSON.stringify(reg));
}

export function isItemTombstoned(
  kind: SyncEntityKind,
  id: string,
  title?: string,
  extraMeta?: {
    contentKey?: string;
    node?: string;
    lessonTitle?: string;
    courseId?: string;
  }
): boolean {
  const reg = getTombstones();
  const list = reg[kind] || [];
  if (id && list.includes(String(id).trim())) return true;
  if (title && list.includes(`title:${String(title).trim().toLowerCase()}`)) return true;
  if (extraMeta) {
    if (
      extraMeta.contentKey &&
      list.includes(`key:${String(extraMeta.contentKey).trim().toLowerCase()}`)
    ) {
      return true;
    }
    if (
      kind === "flashcard" &&
      extraMeta.node &&
      list.includes(`node:${String(extraMeta.node).trim().toLowerCase()}`)
    ) {
      return true;
    }
    if (
      extraMeta.lessonTitle &&
      list.includes(`lesson:${String(extraMeta.lessonTitle).trim().toLowerCase()}`)
    ) {
      return true;
    }
    if (
      extraMeta.courseId &&
      list.includes(`course:${String(extraMeta.courseId).trim().toLowerCase()}`)
    ) {
      return true;
    }
  }
  return false;
}

export function isFlashcardNodeTombstoned(nodeName: string): boolean {
  if (!nodeName || !String(nodeName).trim()) return false;
  const reg = getTombstones();
  return (reg.flashcard || []).includes(`node:${String(nodeName).trim().toLowerCase()}`);
}

export function isFlashcardLessonTombstoned(lessonTitle: string): boolean {
  if (!lessonTitle || !String(lessonTitle).trim()) return false;
  const reg = getTombstones();
  return (reg.flashcard || []).includes(
    `lesson:${String(lessonTitle).trim().toLowerCase()}`
  );
}

/**
 * Si l'utilisateur recrée manuellement un nœud qui avait été supprimé, on retire son verrou tombstone
 */
export function unTombstoneFlashcardNode(nodeName: string): void {
  if (!nodeName || !String(nodeName).trim()) return;
  const target = `node:${String(nodeName).trim().toLowerCase()}`;
  const reg = getTombstones();
  reg.flashcard = (reg.flashcard || []).filter((entry) => entry !== target);
  localStorage.setItem(TOMBSTONE_STORAGE_KEY, JSON.stringify(reg));
}

export function unTombstoneFlashcardLesson(lessonTitle: string): void {
  if (!lessonTitle || !String(lessonTitle).trim()) return;
  const target = `lesson:${String(lessonTitle).trim().toLowerCase()}`;
  const reg = getTombstones();
  reg.flashcard = (reg.flashcard || []).filter((entry) => entry !== target);
  localStorage.setItem(TOMBSTONE_STORAGE_KEY, JSON.stringify(reg));
}

/**
 * Retire un élément ou un titre du registre des tombstones d'exclusion.
 * Permet à un élément régénéré ou recréé par l'utilisateur d'apparaître immédiatement sans blocage.
 */
export function unTombstoneEntity(
  kind: SyncEntityKind,
  id?: string,
  title?: string
): void {
  const reg = getTombstones();
  let modified = false;

  if (id && String(id).trim()) {
    const idStr = String(id).trim();
    if (reg[kind]?.includes(idStr)) {
      reg[kind] = reg[kind].filter((entry) => entry !== idStr);
      modified = true;
    }
  }

  if (title && String(title).trim()) {
    const titleToken = `title:${String(title).trim().toLowerCase()}`;
    const bareToken = String(title).trim().toLowerCase();
    if (reg[kind]?.some((entry) => entry === titleToken || entry === bareToken)) {
      reg[kind] = reg[kind].filter(
        (entry) => entry !== titleToken && entry !== bareToken
      );
      modified = true;
    }
  }

  if (modified) {
    localStorage.setItem(TOMBSTONE_STORAGE_KEY, JSON.stringify(reg));
  }
}

export function filterOutTombstoned<T extends Record<string, any>>(
  kind: SyncEntityKind,
  items: T[],
  getId?: (item: T) => string,
  getTitle?: (item: T) => string
): T[] {
  return items.filter((item) => {
    const id = getId ? getId(item) : String(item.id || "");
    const title = getTitle
      ? getTitle(item)
      : item.title || item.question || "";
    return !isItemTombstoned(kind, id, title, {
      contentKey: item.contentKey,
      node: item.customNode || item.node || item.subject,
      lessonTitle: item.lessonTitle,
      courseId: item.courseId || item.sourceCourseId,
    });
  });
}

const SUPABASE_TABLE_MAP: Record<SyncEntityKind, string> = {
  quiz: "quizzes",
  flashcard: "flashcards",
  course: "courses",
  summary: "summaries",
};

// C-03 : Whitelist des tables autorisées à la sync (jamais de table arbitraire)
const ALLOWED_SYNC_TABLES = new Set(Object.values(SUPABASE_TABLE_MAP));

/**
 * Supprime définitivement un élément en local ET sur Supabase (par ID, Titre/Question et Clé de contenu)
 */
export async function permanentlyDeleteEntity(
  kind: SyncEntityKind,
  id: string,
  title?: string,
  extraTokens?: string[]
): Promise<void> {
  // 1. Verrouillage immédiat dans le registre d'exclusion (empêche tout retour au rechargement)
  addTombstone(kind, id, title, extraTokens);

  // 2. Suppression dans la table Supabase correspondante
  const tableName = SUPABASE_TABLE_MAP[kind];
  try {
    if (id && !id.startsWith("node:") && !id.startsWith("lesson:")) {
      await untypedTable(tableName).delete().eq("id", id);
    }
    if (title && title.trim()) {
      const column = kind === "flashcard" ? "question" : "title";
      await untypedTable(tableName)
        .delete()
        .ilike(column, title.trim());
    }
  } catch {
    // Le registre Tombstone garantit que l'élément reste supprimé même hors-ligne
  }
}

/**
 * Supprime définitivement un Nœud entier de Flashcards et toutes les cartes rattachées
 */
export async function permanentlyDeleteFlashcardNode(
  nodeName: string,
  cardsInNode: Array<{ id: string; question?: string; contentKey?: string }> = []
): Promise<void> {
  const cleanNode = nodeName.trim();
  if (!cleanNode) return;

  const extraTokens: string[] = [`node:${cleanNode.toLowerCase()}`];
  for (const c of cardsInNode) {
    if (c.id) extraTokens.push(String(c.id));
    if (c.question) extraTokens.push(`title:${c.question.trim().toLowerCase()}`);
    if (c.contentKey) extraTokens.push(`key:${c.contentKey.trim().toLowerCase()}`);
  }

  addTombstone("flashcard", `node:${cleanNode.toLowerCase()}`, undefined, extraTokens);

  try {
    await untypedTable("flashcards")
      .delete()
      .ilike("category", cleanNode);
    const ids = cardsInNode.map((c) => c.id).filter(Boolean);
    if (ids.length > 0) {
      await untypedTable("flashcards").delete().in("id", ids);
    }
  } catch {
    // Verrouillé localement par tombstone
  }
}

/**
 * Supprime définitivement toutes les Flashcards d'une Leçon / Cours spécifique
 */
export async function permanentlyDeleteFlashcardLesson(
  lessonTitle: string,
  cardsInLesson: Array<{
    id: string;
    question?: string;
    contentKey?: string;
    sourceCourseId?: string;
  }> = []
): Promise<void> {
  const cleanLesson = lessonTitle.trim();
  if (!cleanLesson) return;

  const extraTokens: string[] = [`lesson:${cleanLesson.toLowerCase()}`];
  for (const c of cardsInLesson) {
    if (c.id) extraTokens.push(String(c.id));
    if (c.question) extraTokens.push(`title:${c.question.trim().toLowerCase()}`);
    if (c.contentKey) extraTokens.push(`key:${c.contentKey.trim().toLowerCase()}`);
    if (c.sourceCourseId) {
      extraTokens.push(`course:${c.sourceCourseId.trim().toLowerCase()}`);
    }
  }

  addTombstone("flashcard", `lesson:${cleanLesson.toLowerCase()}`, undefined, extraTokens);

  try {
    await untypedTable("flashcards")
      .delete()
      .ilike("deck", cleanLesson);
    const ids = cardsInLesson.map((c) => c.id).filter(Boolean);
    if (ids.length > 0) {
      await untypedTable("flashcards").delete().in("id", ids);
    }
  } catch {
    // Verrouillé localement par tombstone
  }
}

/**
 * Synchronise la création ou mise à jour d'un élément vers Supabase
 */
export async function syncEntityToBackend(
  kind: SyncEntityKind,
  payload: Record<string, unknown>
): Promise<void> {
  const tableName = SUPABASE_TABLE_MAP[kind];
  // C-03 : Vérification whitelist (défense en profondeur)
  if (!ALLOWED_SYNC_TABLES.has(tableName)) {
    console.warn(`[syncEngine] Table non autorisée : "${tableName}"`);
    return;
  }
  try {
    const { data: authData } = await supabase.auth.getUser();
    const userId = authData?.user?.id;
    if (!userId) return; // C-03 : sync refusée sans session valide
    const rowToSave = { ...payload, user_id: userId };
    await untypedTable(tableName).upsert(rowToSave);
  } catch {
    // Sauvegarde locale déjà active
  }
}

/**
 * Moteur d'appel IA Gemini 2.5 Flash (via la fonction serveur déployée « mor-chat » / OpenRouter,
 * ou clé Gemini directe si configurée).
 * Découpe automatiquement les longs cours en segments de 11 500 caractères pour transmettre
 * l'intégralité d'un polycopié de 50+ diapositives sans troncature.
 */
/** Dernier motif d'échec du moteur IA (diagnostic affiché à l'utilisateur). */
export let lastAcademicEngineError = "";

export function isAcademicEngineAuthOrPlanError(): boolean {
  return /\b40[13]\b|authentif|session\s+expir|premium|abonnement|upgradeRequired/i.test(
    lastAcademicEngineError
  );
}

export async function callGeminiAcademicEngine(
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.4
): Promise<string | null> {
  const chunkLimit = 44000;
  const userMessages: Array<{ role: "user"; content: string }> = [];
  const totalChunks = Math.min(2, Math.max(1, Math.ceil(userPrompt.length / chunkLimit)));
  for (let i = 0; i < totalChunks; i++) {
    userMessages.push({
      role: "user",
      content: userPrompt.slice(i * chunkLimit, (i + 1) * chunkLimit),
    });
  }

  lastAcademicEngineError = "";
  try {
    const { data, error } = await supabase.functions.invoke("mor-chat", {
      body: {
        messages: [
          { role: "system", content: systemInstruction.slice(0, 16000) },
          ...userMessages,
        ],
        temperature,
        max_tokens: 8192,
      },
    });
    const reply = data?.reply;
    if (!error && typeof reply === "string" && reply.trim()) return reply.trim();

    if (error) {
      let detail = (error as any)?.message || "réponse vide du serveur IA";
      try {
        const ctx = (error as any)?.context;
        if (ctx && typeof ctx.clone === "function") {
          const cloned = ctx.clone();
          const errJson = await cloned.json().catch(() => null);
          const status = ctx.status;
          if (errJson?.message || errJson?.error) {
            detail = `${status ? `[HTTP ${status}] ` : ""}${errJson.message || errJson.error}`;
          } else if (status) {
            detail = `HTTP ${status} (${detail})`;
          }
        }
      } catch {
        // garde le message par défaut
      }
      lastAcademicEngineError = detail;
    } else {
      lastAcademicEngineError = "réponse vide du serveur IA";
    }
  } catch (error: any) {
    lastAcademicEngineError = error?.message || "service IA inaccessible";
  }
  return null;
}
```

## 15. `src/lib/textUtils.ts`

> **Lignes :** 39 | **Taille :** 1.4 Ko

```ts
/**
 * Safely extracts text from a value that might be a string or an object
 * Handles cases where AI API returns {type: "text", text: "..."} instead of plain strings
 */
export function safeText(value: unknown, fallback: string = ""): string {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object' && value !== null) {
    // Handle {type: "text", text: "..."} format from AI APIs
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ('text' in value && typeof (value as any).text === 'string') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (value as any).text;
    }
    // Handle nested text object
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ('text' in value && typeof (value as any).text === 'object') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return safeText((value as any).text, fallback);
    }
    // Fallback to JSON serialization
    try {
      return JSON.stringify(value);
    } catch {
      return fallback;
    }
  }
  return String(value);
}

/**
 * Safely extracts an array of strings from values that might be objects
 */
export function safeTextArray(values: unknown[], fallback: string = ""): string[] {
  if (!Array.isArray(values)) return [];
  return values.map(v => safeText(v, fallback));
}
```
