// src/components/viewer/MobileCourseBottomSheet.tsx
// Tiroir glissant mobile calibré Framer Motion à 3 crans (38dvh / 64dvh / 94dvh).
// Garde la session d'étude montée en arrière-plan et isole le swipe vertical sur la poignée.

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileCourseBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

type SheetSnap = "peek" | "half" | "full";

const SNAP_HEIGHT: Record<SheetSnap, string> = {
  peek: "38dvh",
  half: "64dvh",
  full: "94dvh",
};

const SPRING_CONFIG = {
  type: "spring" as const,
  stiffness: 420,
  damping: 36,
  mass: 0.85,
};

export const MobileCourseBottomSheet: React.FC<MobileCourseBottomSheetProps> = ({
  isOpen,
  onClose,
  children,
}) => {
  const reducedMotion = Boolean(useReducedMotion());
  const [snap, setSnap] = useState<SheetSnap>("half");
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSnap("half");
      setDragOffsetY(0);
      setIsDragging(false);
      window.requestAnimationFrame(() => {
        sheetRef.current?.focus();
      });
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    const mainEl = document.querySelector<HTMLElement>('[data-app-scroll-container="true"]');
    const prevMainOverflow = mainEl?.style.overflowY ?? "";
    document.body.style.overflow = "hidden";
    if (mainEl) mainEl.style.overflowY = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      if (mainEl) mainEl.style.overflowY = prevMainOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    startYRef.current = e.clientY;
    startTimeRef.current = performance.now();
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const delta = e.clientY - startYRef.current;
    const clamped =
      snap === "full"
        ? delta < 0
          ? delta * 0.16
          : delta
        : Math.max(-220, delta);
    setDragOffsetY(clamped);
  };

  const handlePointerUp = () => {
    if (startYRef.current === null) return;
    const delta = dragOffsetY;
    const elapsed = Math.max(1, performance.now() - startTimeRef.current);
    const velocity = delta / elapsed;

    startYRef.current = null;
    setIsDragging(false);
    setDragOffsetY(0);

    if (velocity > 0.65 || delta > 120) {
      if (snap === "full") setSnap("half");
      else if (snap === "half" && delta < 220 && velocity < 1.1) setSnap("peek");
      else onClose();
      return;
    }

    if (velocity < -0.55 || delta < -75) {
      if (snap === "peek") setSnap("half");
      else if (snap === "half") setSnap("full");
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          data-mobile-sheet="true"
          aria-label="Support de cours original"
        >
          <motion.button
            type="button"
            aria-label="Fermer le support de cours"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.18 }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.div
            ref={sheetRef}
            tabIndex={-1}
            initial={reducedMotion ? { opacity: 0 } : { y: "100%" }}
            animate={
              reducedMotion
                ? { opacity: 1, height: SNAP_HEIGHT[snap] }
                : {
                    y: isDragging ? Math.max(-48, dragOffsetY) : 0,
                    height: SNAP_HEIGHT[snap],
                  }
            }
            exit={reducedMotion ? { opacity: 0 } : { y: "100%" }}
            transition={
              isDragging
                ? { duration: 0 }
                : reducedMotion
                ? { duration: 0.01 }
                : SPRING_CONFIG
            }
            className={cn(
              "relative z-10 flex w-full flex-col overflow-hidden rounded-t-[24px] bg-card shadow-[0_-16px_48px_-12px_rgba(0,0,0,0.34)] ring-1 ring-border pb-[env(safe-area-inset-bottom,0px)]"
            )}
          >
            {/* Poignée isolée pour le swipe vertical */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative flex h-10 shrink-0 cursor-grab touch-none select-none items-center justify-center bg-card active:cursor-grabbing"
            >
              <span
                className="h-1 w-10 rounded-full bg-border"
                aria-hidden="true"
              />

              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setSnap((s) => (s === "full" ? "half" : "full"))}
                aria-label={snap === "full" ? "Réduire le cours" : "Agrandir le cours"}
                className="absolute right-3 inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {snap === "full" ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Réduire</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Plein écran</span>
                  </>
                )}
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
