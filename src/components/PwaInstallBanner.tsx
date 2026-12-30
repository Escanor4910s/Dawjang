// src/components/PwaInstallBanner.tsx
// Bannière d'installation PWA discrète et non bloquante, visible pendant la navigation
// dès que le navigateur propose l'installation native (Chrome/Edge/Android) ou sur Safari iOS.
import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Download, Plus, Share, X } from "lucide-react";
import { usePwaInstall } from "@/lib/pwaInstall";
import { Button } from "@/components/ui/button";

const HIDDEN_ROUTE_PREFIXES = [
  "/auth",
  "/login",
  "/register",
  "/install",
  "/examen-blanc",
  "/examens-blancs",
  "/exam",
  "/ecos",
  "/duel/",
];

const SHOW_DELAY_MS = 2000;

export const PwaInstallBanner: React.FC = () => {
  const { pathname } = useLocation();
  const { canPromptNatively, isInstalled, isIOS, isDismissed, install, dismiss } =
    usePwaInstall();

  const [readyAfterDelay, setReadyAfterDelay] = useState(false);
  const [showIosSteps, setShowIosSteps] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setReadyAfterDelay(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const isRouteSuppressed = HIDDEN_ROUTE_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  const canOfferInstall = canPromptNatively || isIOS;

  if (
    isInstalled ||
    isDismissed ||
    isRouteSuppressed ||
    !canOfferInstall ||
    !readyAfterDelay
  ) {
    return null;
  }

  const handlePrimaryAction = async () => {
    if (canPromptNatively) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }
    if (isIOS) {
      setShowIosSteps((prev) => !prev);
    }
  };

  return (
    <aside
      role="region"
      aria-label="Installer l'application DawJang"
      className="fixed z-40 inset-x-3 bottom-[calc(var(--mobile-dock-offset,4.75rem)+0.75rem)] md:inset-x-auto md:bottom-5 md:right-24 md:w-[356px] rounded-2xl border border-border/90 bg-card/95 backdrop-blur-xl text-card-foreground shadow-[0_18px_48px_-14px_rgba(20,19,18,0.28)] dark:shadow-[0_22px_56px_-14px_rgba(0,0,0,0.72)] p-3.5 print:hidden animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-border/70 shadow-sm">
          <img
            src="/pwa-192x192.png"
            alt="DawJang"
            width={44}
            height={44}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold leading-tight text-foreground">
            Installer DawJang
          </p>
          <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
            Accès direct plein écran et révision hors-ligne.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          disabled={installing}
          onClick={() => void handlePrimaryAction()}
          className="h-8 shrink-0 rounded-xl px-3 text-xs font-semibold gap-1.5"
        >
          {canPromptNatively ? (
            <>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Installer</span>
            </>
          ) : (
            <span>{showIosSteps ? "Masquer" : "Installer"}</span>
          )}
        </Button>

        <button
          type="button"
          onClick={dismiss}
          aria-label="Fermer la proposition d'installation"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {isIOS && showIosSteps && (
        <div className="mt-3 rounded-xl border border-border/80 bg-secondary/50 px-3 py-2.5 text-[12px] text-foreground/90 space-y-1.5">
          <p className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] font-semibold text-primary">1.</span>
            <span>Appuyez sur</span>
            <Share className="h-3.5 w-3.5 text-primary inline" aria-hidden="true" />
            <span className="font-medium">Partager</span>
            <span>dans Safari.</span>
          </p>
          <p className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] font-semibold text-primary">2.</span>
            <span>Choisissez</span>
            <Plus className="h-3.5 w-3.5 text-primary inline" aria-hidden="true" />
            <span className="font-medium">Sur l&apos;écran d&apos;accueil</span>
            <span>puis Ajouter.</span>
          </p>
        </div>
      )}
    </aside>
  );
};

export default PwaInstallBanner;
