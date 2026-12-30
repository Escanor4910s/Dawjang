import React from "react";
import {
  useMobileMorphDock,
  useRegisterMobileActionDock,
} from "@/contexts/MobileChromeContext";
import { cn } from "@/lib/utils";

interface MobileActionDockProps {
  children: React.ReactNode;
  className?: string;
  /** Filet de progression optionnel intégré à la capsule MobileMorphDock */
  progressPct?: number | null;
  /** True uniquement si la navigation basse reste volontairement affichée sous ce dock */
  aboveBottomNav?: boolean;
  /** True pour rendre le même conteneur inline sur md+ sans dupliquer les boutons dans le DOM */
  responsiveInline?: boolean;
}

export const MobileActionDock: React.FC<MobileActionDockProps> = ({
  children,
  className,
  progressPct = null,
  aboveBottomNav = false,
  responsiveInline = false,
}) => {
  const morphIntoCapsule = !responsiveInline && !aboveBottomNav;

  useMobileMorphDock(morphIntoCapsule ? children : null, progressPct, morphIntoCapsule);
  useRegisterMobileActionDock(!morphIntoCapsule);

  if (morphIntoCapsule) {
    return null;
  }

  return (
    <div
      data-mobile-action-dock="true"
      className={cn(
        "fixed inset-x-0 z-40 px-3 print:hidden",
        responsiveInline
          ? "bottom-[calc(0.65rem+env(safe-area-inset-bottom,0px))] md:static md:inset-auto md:z-auto md:px-0"
          : "md:hidden",
        aboveBottomNav &&
          "bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))]",
        className
      )}
    >
      <div
        className={cn(
          "mx-auto flex max-w-[420px] items-center justify-between gap-2 rounded-[24px] border border-border/80 bg-card/95 px-2.5 py-2 shadow-[0_16px_42px_-12px_rgba(0,0,0,0.28)] backdrop-blur-2xl",
          responsiveInline &&
            "md:mx-0 md:max-w-none md:justify-end md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none"
        )}
      >
        {children}
      </div>
    </div>
  );
};
