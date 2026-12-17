// src/components/ui/toaster.tsx
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import {
  useToast,
  pauseToastTimeout,
  resumeToastTimeout,
  type ToasterToast,
} from "@/hooks/use-toast";
import {
  HUB_OPEN_DETAIL_EVENT,
  openNotificationDetail,
  readStoredNotifications,
  writeStoredNotifications,
  type DawJangNotification,
  type NotificationTone,
} from "@/lib/notificationHub";
import {
  NotificationDetailDialog,
  renderQuietToneIcon,
  type NotificationDetailItem,
} from "@/components/notifications/NotificationDetailDialog";
import { useUserRole } from "@/hooks/useUserRole";
import { cn } from "@/lib/utils";

export type SemanticToastKind =
  | "error"
  | "warning"
  | "success"
  | "loading"
  | "info";

/**
 * Résolution sémantique minimaliste (4 tons sobres, zéro surcharge chromatique).
 * Conservé et exporté pour compatibilité avec les appelants existants.
 */
export function resolveToastSemantics(
  titleText: string,
  descText: string,
  variant?: string | null,
  explicitTone?: NotificationTone
): {
  kind: SemanticToastKind;
  tone: NotificationTone;
  icon: React.ReactNode;
} {
  const combined = `${titleText} ${descText}`.toLowerCase();

  if (explicitTone === "loading") {
    return {
      kind: "loading",
      tone: "loading",
      icon: renderQuietToneIcon("loading", "h-4 w-4"),
    };
  }

  if (
    variant === "destructive" ||
    explicitTone === "error" ||
    /erreur|impossible|invalide|échec|refusé|manquant|illisible/.test(combined)
  ) {
    return {
      kind: "error",
      tone: "error",
      icon: renderQuietToneIcon("error", "h-4 w-4"),
    };
  }

  if (
    explicitTone === "warning" ||
    /attention|avertissement|doublon|limite/.test(combined)
  ) {
    return {
      kind: "warning",
      tone: "warning",
      icon: renderQuietToneIcon("warning", "h-4 w-4"),
    };
  }

  if (
    explicitTone === "success" ||
    /enregistré|succès|prêt|créé|validé|activé|mis à jour|restauré|téléchargé|rejoint|copié/.test(
      combined
    )
  ) {
    return {
      kind: "success",
      tone: "success",
      icon: renderQuietToneIcon("success", "h-4 w-4"),
    };
  }

  return {
    kind: "info",
    tone: "info",
    icon: renderQuietToneIcon("info", "h-4 w-4"),
  };
}

function navigateToTarget(targetUrl: string) {
  if (targetUrl.startsWith("http")) {
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  } else {
    window.history.pushState({}, "", targetUrl);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
}

function SonnerToastCard({
  item,
  index,
  isStackHovered,
  onDismiss,
}: {
  item: ToasterToast;
  index: number;
  isStackHovered: boolean;
  onDismiss: (id: string) => void;
}) {
  const notif = item.notification;
  const titleStr = notif.title.trim();
  const descStr = (notif.message || "").trim();
  const meta = resolveToastSemantics(
    titleStr,
    descStr,
    item.variant,
    notif.tone
  );

  const isLongOrError =
    meta.kind === "error" ||
    descStr.length > 95 ||
    descStr.includes("\n") ||
    titleStr.length > 72;

  const isStackedBehind = !isStackHovered && index > 0;

  const handleActionClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const act = notif.action;
    if (act?.onClick) {
      act.onClick();
      onDismiss(item.id);
      return;
    }
    const targetUrl = act?.to || notif.link;
    if (targetUrl) {
      onDismiss(item.id);
      navigateToTarget(targetUrl);
    }
  };

  const handleOpenDetail = (e: React.MouseEvent) => {
    e.stopPropagation();
    openNotificationDetail({
      ...notif,
      tone: meta.tone,
    });
    onDismiss(item.id);
  };

  return (
    <div
      role={meta.kind === "error" ? "alert" : "status"}
      onMouseEnter={() => pauseToastTimeout(item.id)}
      onMouseLeave={() => {
        if (notif.tone !== "loading") {
          resumeToastTimeout(item.id);
        }
      }}
      style={{
        transform: isStackedBehind
          ? `translateY(calc(${index * 100}% - ${index * 10}px)) scale(${1 - index * 0.045})`
          : "translateY(0) scale(1)",
        opacity: isStackedBehind ? Math.max(0.55, 1 - index * 0.22) : 1,
        zIndex: 40 - index,
        transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
      }}
      className={cn(
        "group/toast pointer-events-auto relative w-full rounded-xl border bg-card text-card-foreground px-3.5 py-3",
        "transition-[transform,opacity] duration-250 motion-reduce:transition-opacity",
        "after:content-[''] after:absolute after:inset-x-0 after:-bottom-2.5 after:h-2.5",
        meta.kind === "error"
          ? "border-destructive/35"
          : "border-border",
        "shadow-[0_10px_28px_-8px_rgba(0,0,0,0.14),0_2px_6px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.72)]",
        "animate-in fade-in slide-in-from-bottom-2 duration-200"
      )}
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-[2px] shrink-0">{meta.icon}</span>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-[13px] font-medium leading-snug tracking-[-0.01em] text-foreground break-words">
            {titleStr}
          </p>

          {descStr && (
            <p className="text-[12.5px] leading-[1.45] text-muted-foreground line-clamp-2 break-words">
              {descStr}
            </p>
          )}

          {(notif.action || item.action || isLongOrError) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {notif.action && (
                <button
                  type="button"
                  onClick={handleActionClick}
                  className="inline-flex h-7 items-center rounded-lg bg-foreground px-2.5 text-[12px] font-medium text-background transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  {notif.action.label}
                </button>
              )}

              {item.action}

              {isLongOrError && (
                <button
                  type="button"
                  onClick={handleOpenDetail}
                  className="inline-flex h-7 items-center rounded-lg px-2 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  Détail
                </button>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label="Fermer la notification"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/65 transition-[opacity,background-color,color] duration-150 hover:bg-secondary hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:opacity-0 sm:group-hover/toast:opacity-100 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function Toaster() {
  const { toasts, dismiss } = useToast();
  const { isAdmin } = useUserRole();
  const [isStackHovered, setIsStackHovered] = useState(false);
  const [detailNotif, setDetailNotif] = useState<NotificationDetailItem | null>(null);

  useEffect(() => {
    const onOpenDetail = (e: Event) => {
      const notif = (e as CustomEvent<DawJangNotification>).detail;
      if (notif) setDetailNotif(notif);
    };
    window.addEventListener(HUB_OPEN_DETAIL_EVENT, onOpenDetail);
    return () => window.removeEventListener(HUB_OPEN_DETAIL_EVENT, onOpenDetail);
  }, []);

  if (typeof document === "undefined") return null;

  return (
    <>
      {toasts.length > 0 &&
        createPortal(
          <div
            aria-live="polite"
            onMouseEnter={() => setIsStackHovered(true)}
            onMouseLeave={() => setIsStackHovered(false)}
            className="pointer-events-none fixed bottom-5 left-4 right-4 z-[110] flex flex-col-reverse gap-2 sm:left-auto sm:right-[88px] sm:w-[360px]"
          >
            {toasts.map((t, index) => (
              <SonnerToastCard
                key={t.id}
                item={t}
                index={index}
                isStackHovered={isStackHovered}
                onDismiss={dismiss}
              />
            ))}
          </div>,
          document.body
        )}

      <NotificationDetailDialog
        notification={detailNotif}
        open={Boolean(detailNotif)}
        onOpenChange={(open) => {
          if (!open) setDetailNotif(null);
        }}
        isAdmin={isAdmin}
        destination={detailNotif?.link || null}
        onOpenDestination={navigateToTarget}
        onDelete={(id) => {
          const next = readStoredNotifications().filter((n) => n.id !== id);
          writeStoredNotifications(next);
        }}
      />
    </>
  );
}
