import React, { useState, useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { OfflineIndicator } from "@/components/OfflineIndicator";
import { MorChatWidget } from "@/components/MorChatWidget";
import { LiveGenerationOrb } from "@/components/generation/LiveGenerationOrb";
import { DragonAnnouncerStage } from "@/components/mascot/DragonAnnouncerStage";
import { XpOrbFlightLayer } from "@/components/mascot/XpOrbFlightLayer";
import { DragonCompanionMedallion } from "@/components/mascot/DragonCompanionMedallion";
import { BadgeDisplayModal } from "@/components/gamification/BadgeDisplay";
import { DragonRiveProvider } from "@/contexts/DragonRiveContext";
import { useGamification } from "@/hooks/useGamification";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserAvatar } from "@/components/UserAvatar";
import { DawJangDragonIcon, DawJangWordmark } from "@/components/landing/HippocampusLogo";
import { FocusProvider } from "@/hooks/useFocusMode";
import { GamificationProvider } from "./gamification/GamificationProvider";
import { useRevisionReminder } from "@/hooks/useNotifications";
import { usePresence } from "@/hooks/usePresence";
import { cn } from "@/lib/utils";

interface LayoutProps {
  children?: React.ReactNode;
}

function LayoutContent({ children }: LayoutProps) {
  const location = useLocation();
  const { level, levelProgressPercent, streakDays } = useGamification();
  const [user, setUser] = useState<User | null>(null);
  const [isScrolling, setIsScrolling] = useState(false);
  const [mobileDragonOpen, setMobileDragonOpen] = useState(false);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  // Services d'arrière-plan essentiels
  useRevisionReminder(!!user);
  usePresence(user?.id || null);

  // Détection de défilement pour la barre discrète auto-masquante
  const handleScroll = () => {
    setIsScrolling(true);
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    scrollTimeoutRef.current = setTimeout(() => {
      setIsScrolling(false);
    }, 850);
  };

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  // La Landing page (Index) reste 100% intouchée sans châssis interne
  const isLandingPage = location.pathname === "/";
  if (isLandingPage) {
    return (
      <div className="min-h-screen w-full bg-background text-foreground">
        {children ?? <Outlet />}
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground selection:bg-primary/15 selection:text-primary transition-colors">
        {/* Sidebar latérale gauche unifiée */}
        <AppSidebar />

        {/* Zone de travail principale — Sans marge, sans creux de 0,5cm, contact direct avec les bords du navigateur */}
        <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
          <main
            ref={mainRef}
            data-app-scroll-container="true"
            onScroll={handleScroll}
            className={cn(
              "relative flex-1 flex flex-col bg-background overflow-y-auto overflow-x-hidden w-full transition-colors",
              isScrolling && "is-scrolling"
            )}
          >
            {/* Header mobile adaptatif unifié (md:hidden) avec Drawer Trigger, Titre et profil */}
            <header className="sticky top-0 z-30 flex items-center justify-between px-3.5 py-2.5 bg-background/95 backdrop-blur-md border-b border-border md:hidden">
              <div className="flex items-center gap-2.5 min-w-0">
                <SidebarTrigger className="h-8 w-8 rounded-lg bg-card border border-border shadow-2xs text-foreground" />
                <div className="flex items-center gap-2 min-w-0">
                  <DawJangDragonIcon className="h-6 w-6 text-foreground shrink-0" />
                  <DawJangWordmark size="sm" />
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <DragonCompanionMedallion
                  level={level}
                  levelProgressPercent={levelProgressPercent}
                  streakDays={streakDays}
                  size="sm"
                  onClick={() => setMobileDragonOpen(true)}
                />
                <ThemeToggle />
                <UserAvatar inHeader />
              </div>
            </header>

            {/* Indicateur hors-ligne */}
            <OfflineIndicator />

            {/* Conteneur de page pleine largeur sans triple cadre ni marges blanches parasites */}
            <div
              className={cn(
                "flex-1 w-full",
                location.pathname.startsWith("/dashboard") ||
                  location.pathname.startsWith("/summaries") ||
                  location.pathname.startsWith("/summary/") ||
                  location.pathname.startsWith("/generate-summary") ||
                  location.pathname.startsWith("/library") ||
                  location.pathname.startsWith("/courses") ||
                  location.pathname.startsWith("/smart-flashcards") ||
                  location.pathname.startsWith("/quiz") ||
                  location.pathname.startsWith("/qcm") ||
                  location.pathname.startsWith("/constructeur-qcm") ||
                  location.pathname.startsWith("/create-quiz") ||
                  location.pathname.startsWith("/infini")
                  ? "p-0 max-w-none"
                  : "max-w-[1600px] mx-auto px-3.5 py-4 sm:px-6 sm:py-6 md:px-8 md:py-6"
              )}
            >
              {children ?? <Outlet />}
            </div>
          </main>
        </div>

        {/* Scène d'annonceur temps réel Dragon DawJang (Marionnette open-source + Célébrations sans modale) */}
        <DragonAnnouncerStage />

        {/* Couche d'orbes XP volants vers le médaillon Dragon */}
        <XpOrbFlightLayer />

        {/* Jauge circulaire persistante de génération (QCM & Résumés) avec mascotte Dragon */}
        <LiveGenerationOrb />

        {/* Assistant clinique flottant MOR */}
        <MorChatWidget />

        {/* Panthéon Dragon accessible en 1 tap depuis l'en-tête mobile */}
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
        <DragonRiveProvider>
          <LayoutContent>{children}</LayoutContent>
        </DragonRiveProvider>
      </GamificationProvider>
    </FocusProvider>
  );
}

export default Layout;