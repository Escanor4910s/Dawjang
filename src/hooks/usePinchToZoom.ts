// src/hooks/usePinchToZoom.ts
// Pincement tactile 60 fps découplé du rendu PDF.js :
// - Écoute sur scrollContainerRef dès le montage, et résout contentRef.current dynamiquement
//   (fonctionne même quand le contenu PDF monte après la fin du chargement asynchrone).

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

interface UsePinchToZoomOptions {
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  onCommitZoom: (nextZoom: number) => void;
}

interface PinchState {
  active: boolean;
  initialDistance: number;
  initialZoom: number;
  midX: number;
  midY: number;
  originX: number;
  originY: number;
  effectiveRatio: number;
  targetZoom: number;
}

function getTouchDistance(t1: Touch, t2: Touch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function usePinchToZoom({
  scrollContainerRef,
  contentRef,
  zoom,
  minZoom = 0.6,
  maxZoom = 2.5,
  onCommitZoom,
}: UsePinchToZoomOptions): void {
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const commitRef = useRef(onCommitZoom);
  commitRef.current = onCommitZoom;

  const pinchRef = useRef<PinchState>({
    active: false,
    initialDistance: 0,
    initialZoom: 1,
    midX: 0,
    midY: 0,
    originX: 0,
    originY: 0,
    effectiveRatio: 1,
    targetZoom: 1,
  });

  const pendingScrollRef = useRef<{ left: number; top: number } | null>(null);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const resetTransform = () => {
      const content = contentRef.current;
      if (!content) return;
      content.style.transform = "";
      content.style.transformOrigin = "";
      content.style.willChange = "auto";
    };

    const onTouchStart = (e: TouchEvent) => {
      const content = contentRef.current;
      if (!content || e.touches.length !== 2) return;

      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = getTouchDistance(t1, t2);
      if (dist < 10) return;

      const rect = container.getBoundingClientRect();
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
      const originX = container.scrollLeft + midX;
      const originY = container.scrollTop + midY;

      pinchRef.current = {
        active: true,
        initialDistance: dist,
        initialZoom: zoomRef.current,
        midX,
        midY,
        originX,
        originY,
        effectiveRatio: 1,
        targetZoom: zoomRef.current,
      };

      content.style.willChange = "transform";
      content.style.transformOrigin = `${originX}px ${originY}px`;
    };

    const onTouchMove = (e: TouchEvent) => {
      const state = pinchRef.current;
      const content = contentRef.current;
      if (!state.active || !content || e.touches.length !== 2) return;

      e.preventDefault();

      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const rawRatio = dist / state.initialDistance;
      const clampedZoom = clamp(state.initialZoom * rawRatio, minZoom, maxZoom);
      const effectiveRatio = clampedZoom / state.initialZoom;

      state.effectiveRatio = effectiveRatio;
      state.targetZoom = Math.round(clampedZoom * 100) / 100;

      content.style.transform = `scale(${effectiveRatio})`;
    };

    const finishPinch = () => {
      const state = pinchRef.current;
      if (!state.active) return;
      state.active = false;

      if (
        Math.abs(state.targetZoom - state.initialZoom) < 0.02 ||
        state.targetZoom === zoomRef.current
      ) {
        resetTransform();
        return;
      }

      pendingScrollRef.current = {
        left: Math.max(0, state.originX * state.effectiveRatio - state.midX),
        top: Math.max(0, state.originY * state.effectiveRatio - state.midY),
      };

      commitRef.current(state.targetZoom);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) finishPinch();
    };

    const onSafariGesture = (e: Event) => e.preventDefault();

    container.addEventListener("touchstart", onTouchStart, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: false });
    container.addEventListener("touchend", onTouchEnd, { passive: true });
    container.addEventListener("touchcancel", finishPinch, { passive: true });
    container.addEventListener("gesturestart", onSafariGesture, { passive: false });
    container.addEventListener("gesturechange", onSafariGesture, { passive: false });

    return () => {
      container.removeEventListener("touchstart", onTouchStart);
      container.removeEventListener("touchmove", onTouchMove);
      container.removeEventListener("touchend", onTouchEnd);
      container.removeEventListener("touchcancel", finishPinch);
      container.removeEventListener("gesturestart", onSafariGesture);
      container.removeEventListener("gesturechange", onSafariGesture);
      resetTransform();
    };
  }, [scrollContainerRef, contentRef, minZoom, maxZoom]);

  useLayoutEffect(() => {
    const pending = pendingScrollRef.current;
    const container = scrollContainerRef.current;
    const content = contentRef.current;
    if (!pending || !container || !content) return;

    content.style.transform = "";
    content.style.transformOrigin = "";
    content.style.willChange = "auto";

    container.scrollLeft = pending.left;
    container.scrollTop = pending.top;
    pendingScrollRef.current = null;
  }, [zoom, scrollContainerRef, contentRef]);
}
