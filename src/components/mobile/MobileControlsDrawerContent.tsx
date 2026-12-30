import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  Copy,
  Monitor,
  Moon,
  Settings,
  Sun,
  Trash2,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { STUDIO_THEMES } from "@/lib/studioThemes";
import { useNotifications, type AppNotification } from "@/hooks/useNotifications";
import { useUserRole } from "@/hooks/useUserRole";
import {
  copyNotificationText,
  formatFullNotificationDateTime,
  formatRelativeNotificationTime,
} from "@/lib/notificationHub";
import { resolveToastSemantics } from "@/components/ui/toaster";
import {
  buildAdminCopyPayload,
  renderQuietToneIcon,
} from "@/components/notifications/NotificationDetailDialog";
import { triggerHaptic } from "@/lib/mobileMotion";
import { cn } from "@/lib/utils";

type ControlsView = "controls" | "notifications";
type FilterTab = "all" | "unread" | "alerts";

export interface MobileControlsDrawerContentProps {
  open: boolean;
  onNavigate: (route: string) => void;
  onClose: () => void;
  onHeadingChange?: (title: string) => void;
}

const APPEARANCE_OPTIONS = [
  { id: "light" as const, label: "Clair", icon: Sun },
  { id: "dark" as const, label: "Sombre", icon: Moon },
  { id: "system" as const, label: "Auto", icon: Monitor },
];

function resolveNotificationDestination(n: AppNotification): string | null {
  if (n.link) return n.link;
  const text = `${n.title} ${n.message}`.toLowerCase();
  if (/examen blanc/.test(text)) return "/examen-blanc";
  if (/synthèse|résumé/.test(text)) return "/summaries";
  if (/flashcard|révision/.test(text)) return "/flashcards";
  if (/qcm|quiz/.test(text)) return "/qcm";
  if (/cours|bibliothèque/.test(text)) return "/library";
  return null;
}

export const MobileControlsDrawerContent: React.FC<MobileControlsDrawerContentProps> = ({
  open,
  onNavigate,
  onClose,
  onHeadingChange,
}) => {
  const { theme, setTheme, resolvedMode, studioTheme, setStudioTheme } = useTheme();
  const { isAdmin } = useUserRole();
  const notifState = useNotifications();
  const notifications = notifState?.notifications ?? [];
  const unreadCount = notifState?.unreadCount ?? 0;
  const markAsRead = notifState?.markAsRead ?? (() => {});
  const deleteNotification = notifState?.deleteNotification ?? (() => {});
  const markAllAsRead = notifState?.markAllAsRead ?? (() => {});
  const clearNotifications = notifState?.clearNotifications ?? (() => {});

  const [view, setView] = useState<ControlsView>("controls");
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setView("controls");
      setSelectedDetailId(null);
      setActiveTab("all");
    }
  }, [open]);

  useEffect(() => {
    if (!open || !onHeadingChange) return;
    onHeadingChange(view === "notifications" ? "Notifications" : "Contrôles");
  }, [open, view, onHeadingChange]);

  const activeStudioTheme = useMemo(
    () => STUDIO_THEMES.find((item) => item.id === studioTheme) || STUDIO_THEMES[0],
    [studioTheme]
  );

  const alertCount = useMemo(
    () =>
      notifications.filter(
        (n) => n.tone === "error" || n.tone === "warning" || n.category === "alert"
      ).length,
    [notifications]
  );

  const filteredNotifications = useMemo(
    () =>
      notifications.filter((n) => {
        if (activeTab === "unread") return !n.read;
        if (activeTab === "alerts") {
          return n.tone === "error" || n.tone === "warning" || n.category === "alert";
        }
        return true;
      }),
    [notifications, activeTab]
  );

  const selectedDetail = useMemo(
    () =>
      selectedDetailId
        ? notifications.find((n) => n.id === selectedDetailId) || null
        : null,
    [notifications, selectedDetailId]
  );

  const handleNavigateDest = (dest: string) => {
    triggerHaptic("light");
    setSelectedDetailId(null);
    if (dest.startsWith("http")) {
      onClose();
      window.open(dest, "_blank", "noopener,noreferrer");
    } else {
      onNavigate(dest);
    }
  };

  const handleAdminCopy = async (n: AppNotification) => {
    if (!isAdmin) return;
    markAsRead(n.id);
    const payload = buildAdminCopyPayload({
      id: n.id,
      title: n.title,
      message: n.message,
      tone: n.tone,
      createdAt: n.createdAt,
      timestamp: n.timestamp,
      copyText: n.copyText,
    });
    const ok = await copyNotificationText(payload);
    if (ok) {
      setCopiedId(n.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === n.id ? null : curr));
      }, 1600);
    }
  };

  if (view === "notifications") {
    const selectedMeta = selectedDetail
      ? resolveToastSemantics(
          selectedDetail.title,
          selectedDetail.message,
          selectedDetail.tone === "error" ? "destructive" : "default",
          selectedDetail.tone
        )
      : null;
    const selectedDest = selectedDetail
      ? resolveNotificationDestination(selectedDetail)
      : null;

    return (
      <div className="px-4 space-y-3">
        {/* Barre d'en-tête interne Notifications */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              if (selectedDetail) {
                setSelectedDetailId(null);
              } else {
                setView("controls");
              }
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2 -ml-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Retour</span>
          </button>

          {!selectedDetail && (
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    markAllAsRead();
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tout lire</span>
                </button>
              )}

              {notifications.length > 0 && (
                <button
                  type="button"
                  aria-label="Tout effacer"
                  onClick={() => {
                    triggerHaptic("light");
                    clearNotifications();
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        {selectedDetail && selectedMeta ? (
          <div className="space-y-4">
            <div
              data-vaul-no-drag="true"
              className="rounded-2xl border border-border/80 bg-secondary/25 p-4 space-y-3 max-h-[46dvh] overflow-y-auto overscroll-contain"
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 shrink-0">
                  {renderQuietToneIcon(selectedMeta.tone, "h-[18px] w-[18px]")}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[14.5px] font-semibold leading-snug text-foreground break-words">
                    {selectedDetail.title}
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    {formatFullNotificationDateTime(
                      selectedDetail.timestamp,
                      selectedDetail.createdAt
                    )}
                  </p>
                </div>
              </div>

              <div className="border-t border-border/65 pt-3">
                <p className="text-[13.5px] leading-relaxed text-foreground/90 whitespace-pre-wrap break-words select-text">
                  {selectedDetail.message.trim() || selectedDetail.title}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  deleteNotification(selectedDetail.id);
                  setSelectedDetailId(null);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Supprimer</span>
              </button>

              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleAdminCopy(selectedDetail)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-[13px] font-medium text-foreground transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {copiedId === selectedDetail.id ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                )}

                {selectedDest && (
                  <button
                    type="button"
                    onClick={() => handleNavigateDest(selectedDest)}
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-foreground px-4 text-[13px] font-semibold text-background transition-opacity hover:opacity-90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {selectedDetail.actionLabel || "Ouvrir"}
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Onglets filtres sobres soulignés */}
            <div
              role="tablist"
              aria-label="Filtrer les notifications"
              className="flex items-center gap-5 border-b border-border/75"
            >
              {(
                [
                  { id: "all" as const, label: "Toutes" },
                  {
                    id: "unread" as const,
                    label: unreadCount > 0 ? `Non lues (${unreadCount})` : "Non lues",
                  },
                  {
                    id: "alerts" as const,
                    label: alertCount > 0 ? `Alertes (${alertCount})` : "Alertes",
                  },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "pb-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:text-foreground",
                      active
                        ? "border-b-2 border-foreground font-semibold text-foreground"
                        : "border-b-2 border-transparent font-normal text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Liste scrollable calme */}
            <div
              data-vaul-no-drag="true"
              className="max-h-[46dvh] overflow-y-auto overscroll-contain divide-y divide-border/60 rounded-2xl border border-border/75 bg-secondary/20"
            >
              {filteredNotifications.length === 0 ? (
                <div className="py-10 px-6 text-center space-y-1.5">
                  <Bell
                    className="mx-auto h-5 w-5 text-muted-foreground/60"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <p className="text-[13.5px] font-medium text-foreground">
                    {activeTab === "unread"
                      ? "Aucune notification non lue"
                      : activeTab === "alerts"
                      ? "Aucune alerte"
                      : "Aucune notification"}
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    Vos activités et rappels apparaîtront ici.
                  </p>
                </div>
              ) : (
                filteredNotifications.map((n) => {
                  const meta = resolveToastSemantics(
                    n.title,
                    n.message,
                    n.tone === "error" ? "destructive" : "default",
                    n.tone
                  );
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        markAsRead(n.id);
                        setSelectedDetailId(n.id);
                      }}
                      className={cn(
                        "flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors active:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        !n.read && "bg-primary/5"
                      )}
                    >
                      <span className="relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                        {meta.icon}
                        {!n.read && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-primary ring-2 ring-card"
                          />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "text-[13.5px] leading-snug break-words line-clamp-2",
                            !n.read
                              ? "font-semibold text-foreground"
                              : "font-normal text-foreground/80"
                          )}
                        >
                          {n.title}
                        </p>
                        {n.message && (
                          <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground line-clamp-2 break-words">
                            {n.message}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground/80">
                          {formatRelativeNotificationTime(n.timestamp, n.createdAt)}
                        </p>
                      </div>
                      <ChevronRight
                        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="px-4 space-y-5">
      {/* 1. NOTIFICATIONS (accès direct en ligne, zéro double-modale) */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic("light");
          setView("notifications");
        }}
        className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-border/80 bg-secondary/30 px-3.5 py-3 text-left transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex items-center gap-3 min-w-0">
          <Bell className="h-[18px] w-[18px] shrink-0 text-foreground/80" strokeWidth={1.85} aria-hidden="true" />
          <span className="text-[14px] font-semibold text-foreground">Notifications</span>
        </span>
        <span className="flex items-center gap-2 shrink-0">
          {unreadCount > 0 ? (
            <span className="rounded-full bg-foreground px-2.5 py-0.5 text-[11.5px] font-semibold text-background tabular-nums">
              {unreadCount} non lue{unreadCount > 1 ? "s" : ""}
            </span>
          ) : (
            <span className="text-[12px] text-muted-foreground">À jour</span>
          )}
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </span>
      </button>

      {/* 2. APPARENCE (Éclairage : Clair / Sombre / Auto) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[13px] font-medium text-foreground">Apparence</span>
          <span className="text-[12px] text-muted-foreground">
            {theme === "system"
              ? `Auto (${resolvedMode === "dark" ? "Sombre" : "Clair"})`
              : theme === "dark"
              ? "Mode sombre"
              : "Mode clair"}
          </span>
        </div>

        <div
          role="group"
          aria-label="Choisir l'apparence"
          className="grid grid-cols-3 gap-1 rounded-2xl border border-border/75 bg-secondary/45 p-1"
        >
          {APPEARANCE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  triggerHaptic("light");
                  setTheme(opt.id);
                }}
                className={cn(
                  "flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] transition-[background-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "bg-card font-semibold text-foreground shadow-sm"
                    : "font-medium text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon
                  className={cn("h-4 w-4 shrink-0", selected && "text-primary")}
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. THÈME DE COULEUR DU STUDIO */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-[13px] font-medium text-foreground">Thème du Studio</span>
          <span className="truncate text-[12px] text-muted-foreground">
            {activeStudioTheme.name}
          </span>
        </div>

        <div
          role="group"
          aria-label="Choisir le thème de couleur du Studio"
          className="grid grid-cols-4 min-[380px]:grid-cols-7 gap-1 rounded-2xl border border-border/75 bg-secondary/30 p-1.5"
        >
          {STUDIO_THEMES.map((item) => {
            const selected = studioTheme === item.id;
            const dotColor =
              resolvedMode === "dark" ? item.previewDark[3] : item.previewLight[3];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  setStudioTheme(item.id);
                }}
                aria-label={`Activer le thème ${item.name}`}
                aria-pressed={selected}
                className="flex min-h-[44px] items-center justify-center rounded-xl transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full border border-foreground/15 transition-transform duration-150",
                    selected && "ring-2 ring-foreground ring-offset-2 ring-offset-card scale-105"
                  )}
                  style={{ backgroundColor: dotColor }}
                >
                  {selected && (
                    <Check
                      className={cn(
                        "h-3.5 w-3.5 stroke-[2.6]",
                        resolvedMode === "dark" ? "text-background" : "text-white"
                      )}
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. LIEN PARAMÈTRES COMPLET */}
      <div className="border-t border-border/70 pt-2">
        <button
          type="button"
          onClick={() => onNavigate("/settings")}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-2 text-left transition-colors hover:bg-secondary/50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex items-center gap-3">
            <Settings className="h-[18px] w-[18px] text-muted-foreground" strokeWidth={1.85} aria-hidden="true" />
            <span className="text-[13.5px] font-medium text-foreground">Paramètres</span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
