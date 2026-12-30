import React, { useState, useEffect, useRef } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { User } from "@supabase/supabase-js";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { OfflineIndicator } from "@/components/OfflineIndicator";
import { MorChatWidget, MorGeometricLogo } from "@/components/MorChatWidget";
import { LiveGenerationOrb } from "@/components/generation/LiveGenerationOrb";
import { GamificationRootStage } from "@/gamification/ui/GamificationRootStage";
import { DragonCompanionMedallion } from "@/components/mascot/DragonCompanionMedallion";
import { BadgeDisplayModal } from "@/components/gamification/BadgeDisplay";
import { MobileMorphDock } from "@/components/mobile/MobileMorphDock";
import { MobileChromeProvider, useMobileChrome } from "@/contexts/MobileChromeContext";
import { useGamification } from "@/hooks/useGamification";
import { UserAvatar } from "@/components/UserAvatar";
import { DawJangDragonIcon, DawJangWordmark } from "@/components/landing/HippocampusLogo";
import { FocusProvider } from "@/hooks/useFocusMode";
import { GamificationProvider } from "./gamification/GamificationProvider";
import { useOptionalCourseViewer } from "@/contexts/CourseViewerContext";
import { useRevisionReminder } from "@/hooks/useNotifications";
import { SPRING_SNAPPY, triggerHaptic } from "@/lib/mobileMotion";
import { cn } from "@/lib/utils";

interface LayoutProps {
  children?: React.ReactNode;
}

const FULL_BLEED_PREFIXES = [
  "/dashboard",
  "/summaries",
  "/summary/",
  "/generate-summary",
  "/library",
  "/courses",
  "/flashcards",
  "/review",
  "/smart-flashcards",
  "/quiz",
  "/qcm",
  "/constructeur-qcm",
  "/create-quiz",
  "/examen-blanc",
  "/examens-blancs",
  "/exam",
  "/infini",
];

function resolveMobileRouteTitle(pathname: string): string | null {
  if (pathname.startsWith("/dashboard")) return null;
  if (pathname.startsWith("/library") || pathname.startsWith("/courses")) return "Cours";
  if (
    pathname.startsWith("/qcm") ||
    pathname.startsWith("/quiz") ||
    pathname.startsWith("/constructeur-qcm") ||
    pathname.startsWith("/create-quiz")
  )
    return "QCM";
  if (
    pathname.startsWith("/summaries") ||
    pathname.startsWith("/summary") ||
    pathname.startsWith("/generate-summary")
  )
    return "Résumés";
  if (pathname.startsWith("/smart-flashcards")) return "Smart Cards";
  if (pathname.startsWith("/flashcards") || pathname.startsWith("/review")) return "Flashcards";
  if (pathname.startsWith("/examen-blanc") || pathname.startsWith("/examens-blancs"))
    return "Examen Blanc";
  if (pathname.startsWith("/exam")) return "Mode Examen";
  if (pathname.startsWith("/ecos")) return "ECOS";
  if (pathname.startsWith("/duel")) return "Duels";
  if (pathname.startsWith("/community")) return "Communauté";
  if (pathname.startsWith("/planning") || pathname.startsWith("/review-planner")) return "Agenda";
  if (
    pathname.startsWith("/stats") ||
    pathname.startsWith("/statistics") ||
    pathname.startsWith("/gaps-report")
  )
    return "Progrès";
  if (pathname.startsWith("/predictions")) return "Ciblage";
  if (pathname.startsWith("/settings")) return "Paramètres";
  if (pathname.startsWith("/subscription") || pathname.startsWith("/my-plan")) return "Abonnement";
  if (pathname.startsWith("/daily-case")) return "Cas du jour";
  if (pathname.startsWith("/collection")) return "Collection";
  return null;
}

function LayoutContent({ children }: LayoutProps) {
  const location = useLocation();
  const reducedMotion = Boolean(useReducedMotion());
  const courseViewer = useOptionalCourseViewer();
  const { isHeaderHidden, isFocusMode, isFocusRouteHidden, hasActionDock } =
    useMobileChrome();
  const isSplitViewerOpen = Boolean(courseViewer?.isOpen);
  const { level, levelProgressPercent, streakDays } = useGamification();

  const [user, setUser] = useState<User | null>(null);
  const [isScrolling, setIsScrolling] = useState(false);
  const [headerScrollHidden, setHeaderScrollHidden] = useState(false);
  const [mobileDragonOpen, setMobileDragonOpen] = useState(false);

  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScrollTopRef = useRef(0);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setHeaderScrollHidden(false);
    lastScrollTopRef.current = 0;
  }, [location.pathname]);

  useRevisionReminder(!!user);

  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    setIsScrolling(true);
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => setIsScrolling(false), 850);

    const currentTop = e.currentTarget.scrollTop;
    const delta = currentTop - lastScrollTopRef.current;
    if (reducedMotion) {
      if (headerScrollHidden) setHeaderScrollHidden(false);
    } else if (currentTop < 32) {
      setHeaderScrollHidden(false);
    } else if (delta > 14) {
      setHeaderScrollHidden(true);
    } else if (delta < -10) {
      setHeaderScrollHidden(false);
    }
    lastScrollTopRef.current = currentTop;
  };

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, []);

  if (location.pathname === "/") {
    return (
      <div className="min-h-[100dvh] w-full bg-background text-foreground">
        {children ?? <Outlet />}
      </div>
    );
  }

  const isFullBleed = FULL_BLEED_PREFIXES.some((prefix) =>
    location.pathname.startsWith(prefix)
  );
  const isDashboardRoute = location.pathname.startsWith("/dashboard");
  const mobileTitle = resolveMobileRouteTitle(location.pathname);
  const hasVisibleCapsule =
    hasActionDock || (!isFocusMode && !isFocusRouteHidden);

  return (
    <SidebarProvider>
      <div className="flex h-[100dvh] w-full overflow-hidden bg-background text-foreground selection:bg-primary/15 selection:text-primary transition-colors">
        <AppSidebar />

        <div className="flex-1 flex flex-col min-w-0 h-[100dvh] overflow-hidden">
          <main
            ref={mainRef}
            data-app-scroll-container="true"
            onScroll={handleScroll}
            className={cn(
              "relative flex-1 flex flex-col bg-background overflow-x-hidden w-full transition-colors",
              isSplitViewerOpen ? "overflow-y-auto md:overflow-hidden" : "overflow-y-auto",
              isScrolling && "is-scrolling"
            )}
          >
            {/* Header mobile ultra-mince : démonté en Mode Focus (+50px libres), auto-escamoté au scroll */}
            <AnimatePresence initial={false}>
              {!isHeaderHidden && (
                <motion.header
                  key="mobile-global-header"
                  initial={reducedMotion ? { opacity: 0 } : { y: -56, opacity: 0 }}
                  animate={
                    reducedMotion
                      ? { opacity: 1 }
                      : { y: headerScrollHidden ? -64 : 0, opacity: headerScrollHidden ? 0 : 1 }
                  }
                  exit={reducedMotion ? { opacity: 0 } : { y: -56, opacity: 0 }}
                  transition={reducedMotion ? { duration: 0.01 } : SPRING_SNAPPY}
                  className={cn(
                    "sticky top-0 z-30 flex min-h-[50px] items-center justify-between gap-2 px-3.5 pt-[env(safe-area-inset-top,0px)] bg-background/90 backdrop-blur-xl border-b border-border/70 md:hidden print:hidden",
                    !reducedMotion && headerScrollHidden && "pointer-events-none"
                  )}
                >
                  <Link
                    to="/dashboard"
                    className="flex items-center gap-2 min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <DawJangDragonIcon className="h-6 w-6 text-foreground shrink-0" />
                    {mobileTitle ? (
                      <span className="truncate font-display text-[15px] font-semibold tracking-tight text-foreground">
                        {mobileTitle}
                      </span>
                    ) : (
                      <DawJangWordmark size="sm" />
                    )}
                  </Link>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        window.dispatchEvent(new CustomEvent("dawjang-open-mor-chat"));
                      }}
                      aria-label="Ouvrir le Professeur MOR"
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-border/80 bg-card text-foreground shadow-sm transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <MorGeometricLogo className="h-6 w-6" />
                    </button>

                    {!isDashboardRoute && (
                      <DragonCompanionMedallion
                        level={level}
                        levelProgressPercent={levelProgressPercent}
                        streakDays={streakDays}
                        size="sm"
                        onClick={() => {
                          triggerHaptic("light");
                          setMobileDragonOpen(true);
                        }}
                      />
                    )}

                    <UserAvatar inHeader hideNotifications />
                  </div>
                </motion.header>
              )}
            </AnimatePresence>

            <OfflineIndicator />

            {/* Réserve basse calibrée sur la capsule flottante MobileMorphDock */}
            <div
              className={cn(
                "flex-1 w-full min-h-0 md:pb-0",
                hasVisibleCapsule
                  ? "pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]"
                  : "pb-[env(safe-area-inset-bottom,0px)]",
                isSplitViewerOpen && "md:flex md:flex-col md:h-full md:p-0 md:max-w-none",
                isFullBleed
                  ? "p-0 max-w-none"
                  : "max-w-[1600px] mx-auto px-3.5 py-4 sm:px-6 sm:py-6 md:px-8 md:py-6"
              )}
            >
              {children ?? <Outlet />}
            </div>
          </main>
        </div>

        <GamificationRootStage />

        {/* Desktop : jauge circulaire flottante ; Mobile : intégrée en Dynamic Island dans MobileMorphDock */}
        <LiveGenerationOrb />

        {/* Desktop : bulle circulaire ; Mobile : déclenché depuis le header */}
        <MorChatWidget />

        {/* Capsule flottante morphing unique (Navigation <-> Actions de session + Dynamic Island IA) */}
        <MobileMorphDock />

        <BadgeDisplayModal
          isOpen={mobileDragonOpen}
          onClose={() => setMobileDragonOpen(false)}
          initialSection="dragon"
        />
      </div>
    </SidebarProvider>
  );
}

export function Layout({ children }: LayoutProps) {
  return (
    <FocusProvider>
      <GamificationProvider>
        <MobileChromeProvider>
          <LayoutContent>{children}</LayoutContent>
        </MobileChromeProvider>
      </GamificationProvider>
    </FocusProvider>
  );
}

export default Layout;
