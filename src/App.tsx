import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { PwaInstallBanner } from "@/components/PwaInstallBanner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation } from "react-router-dom";
import { Suspense, useEffect } from "react";
import { installVitePreloadErrorRecovery, lazyWithRetry } from "@/lib/lazyWithRetry";
import Layout from "./components/Layout";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import { ThemeProvider, useTheme } from "./components/ThemeProvider";
import { isLandingOrPublicMarketingRoute } from "@/lib/studioThemes";
import { UserPreferencesProvider } from "./hooks/useUserPreferences";
import { GenerationTrackerProvider } from "./contexts/GenerationTrackerContext";
import { CourseViewerProvider, useOptionalCourseViewer } from "./contexts/CourseViewerContext";
import { supabaseCourseViewerAdapter } from "./lib/pdf/supabaseCourseViewerAdapter";
import { clearPdfCache } from "./lib/pdf/pdfCache";
import { PlanGuard } from "./components/PlanGuard";
import { AuthGuard } from "./components/AuthGuard";
import { registerSW } from 'virtual:pwa-register';
import { toast } from "@/components/ui/sonner";
import "./lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { clearPrivateOfflineData } from "@/lib/offlineStorage";
import { clearSmartOfflineCache } from "@/lib/smart-flashcards/smartStorage";

// Register PWA only in production; in dev, unregister any stale Service Worker so localhost never serves cached JS
if (import.meta.env.PROD) {
  const updateSW = registerSW({
    immediate: true,
    onRegistered(registration) {
      if (!registration) return;
      // Vérifie les mises à jour au retour au premier plan et toutes les 30 min (mobile & PWA installée)
      const checkForUpdate = () => {
        if (navigator.onLine) {
          void registration.update().catch(() => {});
        }
      };
      window.setInterval(checkForUpdate, 30 * 60 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") checkForUpdate();
      });
    },
    onNeedRefresh() {
      void updateSW(true);
    },
    onOfflineReady() {
      toast.info("DawJang est prêt pour une utilisation hors-ligne.", {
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

// Auto-récupération sur chunk obsolète ou 504 Outdated Optimize Dep (anti-boucle 15s)
installVitePreloadErrorRecovery();

// Lazy loaded pages (Index / Landing est importée directement pour un affichage instantané sans précharge)
const Auth = lazyWithRetry(() => import("./pages/Auth"), "Auth");
const AddCourse = lazyWithRetry(() => import("./pages/AddCourse"), "AddCourse");
const Admin = lazyWithRetry(() => import("./pages/Admin"), "Admin");
const QuizLibrary = lazyWithRetry(() => import("./pages/QuizLibrary"), "QuizLibrary");
const Library = lazyWithRetry(() => import("./pages/Library"), "Library");
const Quiz = lazyWithRetry(() => import("./pages/Quiz"), "Quiz");
const ConstructeurQCM = lazyWithRetry(() => import("./components/quiz/ConstructeurQCM"), "ConstructeurQCM");
const Exams = lazyWithRetry(() => import("./pages/Exams"), "Exams");
const ExamMode = lazyWithRetry(() => import("./pages/ExamMode"), "ExamMode");
const Community = lazyWithRetry(() => import("./pages/Community"), "Community");
const Dashboard = lazyWithRetry(() => import("./pages/Dashboard"), "Dashboard");
const Review = lazyWithRetry(() => import("./pages/Review"), "Review");
const Flashcards = lazyWithRetry(() => import("./pages/Flashcards"), "Flashcards");
const SmartFlashcardsPage = lazyWithRetry(() => import("./pages/SmartFlashcardsPage"), "SmartFlashcardsPage");
const Statistics = lazyWithRetry(() => import("./pages/Statistics"), "Statistics");
const Stats = lazyWithRetry(() => import("./pages/Stats"), "Stats");
const GenerateSummary = lazyWithRetry(() => import("./pages/GenerateSummary"), "GenerateSummary");
const Summaries = lazyWithRetry(() => import("./pages/Summaries"), "Summaries");
const SummaryView = lazyWithRetry(() => import("./pages/SummaryView"), "SummaryView");
const Settings = lazyWithRetry(() => import("./pages/Settings"), "Settings");
const Subscription = lazyWithRetry(() => import("./pages/Subscription"), "Subscription");
const Collection = lazyWithRetry(() => import("./pages/Collection"), "Collection");
const Install = lazyWithRetry(() => import("./pages/Install"), "Install");
const About = lazyWithRetry(() => import("./pages/About"), "About");
const Terms = lazyWithRetry(() => import("./pages/Terms"), "Terms");
const Privacy = lazyWithRetry(() => import("./pages/Privacy"), "Privacy");
const DuelPage = lazyWithRetry(() => import("./pages/Duel"), "Duel");
const Duels = lazyWithRetry(() => import("./pages/Duels"), "Duels");
const DuelGame = lazyWithRetry(() => import("./pages/DuelGame"), "DuelGame");
const Tarifs = lazyWithRetry(() => import("./pages/Tarifs"), "Tarifs");
const Refund = lazyWithRetry(() => import("./pages/Refund"), "Refund");
const Diagnostics = lazyWithRetry(() => import("./pages/Diagnostics"), "Diagnostics");
const MyPlan = lazyWithRetry(() => import("./pages/MyPlan"), "MyPlan");
const QuizInfini = lazyWithRetry(() => import("./pages/QuizInfini"), "QuizInfini");
const Infini = lazyWithRetry(() => import("./pages/Infini"), "Infini");
const Planning = lazyWithRetry(() => import("./pages/Planning"), "Planning");
const Ecos = lazyWithRetry(() => import("./pages/Ecos"), "Ecos");
const DailyCase = lazyWithRetry(() => import("./pages/DailyCase"), "DailyCase");
const GapsReport = lazyWithRetry(() => import("./pages/GapsReport"), "GapsReport");
const Predictions = lazyWithRetry(() => import("./pages/Predictions"), "Predictions");
const ExamenBlanc = lazyWithRetry(() => import("./pages/ExamenBlanc"), "ExamenBlanc");

// Transition silencieuse sans écran de préchargement plein écran
const RouteFallback = () => (
  <div
    aria-hidden="true"
    className="fixed inset-x-0 top-0 z-50 h-[2px] overflow-hidden bg-transparent pointer-events-none"
  >
    <div className="h-full w-1/3 bg-primary/70 animate-pulse" />
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

import { ErrorBoundary } from "./components/ErrorBoundary";

const LayoutWrapper = () => (
  <AuthGuard>
    <Layout>
      <ErrorBoundary>
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </ErrorBoundary>
    </Layout>
  </AuthGuard>
);

const PublicWrapper = () => (
  <ErrorBoundary>
    <Suspense fallback={<RouteFallback />}>
      <Outlet />
    </Suspense>
  </ErrorBoundary>
);

/**
 * Synchronise le thème de couleur du Studio sur <html> (couvrant 100 % des pages ET Portails Radix)
 * tout en garantissant une isolation absolue de la Landing page publique (/).
 */
const StudioThemeScopeSync = () => {
  const { pathname } = useLocation();
  const { studioTheme } = useTheme();

  useEffect(() => {
    const root = document.documentElement;
    if (isLandingOrPublicMarketingRoute(pathname)) {
      root.setAttribute("data-landing", "true");
      root.removeAttribute("data-studio-theme");
    } else {
      root.removeAttribute("data-landing");
      root.setAttribute("data-studio-theme", studioTheme);
    }
  }, [pathname, studioTheme]);

  return null;
};

const CourseViewerAuthSync = () => {
  const viewer = useOptionalCourseViewer();
  useEffect(() => {
    let activeUserId: string | undefined;
    supabase.auth.getSession().then(({ data }) => {
      activeUserId = data.session?.user.id;
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (activeUserId && session?.user.id && activeUserId !== session.user.id)) {
        viewer?.resetViewer();
        void clearPdfCache();
      }
      activeUserId = session?.user.id;
    });
    return () => subscription.unsubscribe();
  }, [viewer]);
  return null;
};

const App = () => {
  useEffect(() => {
    let activeUserId: string | undefined;
    supabase.auth.getSession().then(({ data }) => { activeUserId = data.session?.user.id; });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        const previousUserId = activeUserId;
        activeUserId = undefined;
        void clearPrivateOfflineData(previousUserId);
        void clearSmartOfflineCache(previousUserId);
        void clearPdfCache();
        queryClient.clear();
      } else if (session?.user.id) {
        if (activeUserId && activeUserId !== session.user.id) {
          void clearPrivateOfflineData(activeUserId);
          void clearSmartOfflineCache(activeUserId);
          void clearPdfCache();
        }
        activeUserId = session.user.id;
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="quizmed-ui-theme">
        <UserPreferencesProvider>
        <GenerationTrackerProvider>
        <CourseViewerProvider adapter={supabaseCourseViewerAdapter}>
        <CourseViewerAuthSync />
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <StudioThemeScopeSync />
            <PwaInstallBanner />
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
        </TooltipProvider>
        </CourseViewerProvider>
        </GenerationTrackerProvider>
      </UserPreferencesProvider>
    </ThemeProvider>
  </QueryClientProvider>
  );
};

export default App;