// src/components/NotificationsDropdown.tsx
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  Bell,
  Check,
  Copy,
  ExternalLink,
  Eye,
  MoreHorizontal,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  SIDEBAR_TOOLTIP_CLASS,
} from "@/components/ui/tooltip";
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
import { cn } from "@/lib/utils";

type FilterTab = "all" | "unread" | "alerts";

interface NotificationsDropdownProps {
  collapsed?: boolean;
  inHeader?: boolean;
}

function resolveDestination(n: AppNotification): string | null {
  if (n.link) return n.link;
  const text = `${n.title} ${n.message}`.toLowerCase();
  if (/examen blanc/.test(text)) return "/examen-blanc";
  if (/synthèse|résumé/.test(text)) return "/summaries";
  if (/flashcard|révision/.test(text)) return "/flashcards";
  if (/qcm|quiz/.test(text)) return "/qcm";
  if (/cours|bibliothèque/.test(text)) return "/library";
  return null;
}

export function NotificationsDropdown({
  collapsed = false,
  inHeader = false,
}: NotificationsDropdownProps = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const dialogContentRef = useRef<HTMLDivElement | null>(null);

  const navigate = useNavigate();
  const { isAdmin } = useUserRole();
  const {
    notifications,
    unreadCount,
    markAsRead,
    deleteNotification,
    markAllAsRead,
    clearNotifications,
  } = useNotifications();

  const alertCount = useMemo(
    () =>
      notifications.filter(
        (n) => n.tone === "error" || n.tone === "warning" || n.category === "alert"
      ).length,
    [notifications]
  );

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (activeTab === "unread") return !n.read;
      if (activeTab === "alerts") {
        return n.tone === "error" || n.tone === "warning" || n.category === "alert";
      }
      return true;
    });
  }, [notifications, activeTab]);

  const selectedDetail = useMemo(
    () =>
      selectedDetailId
        ? notifications.find((n) => n.id === selectedDetailId) || null
        : null,
    [notifications, selectedDetailId]
  );

  useLayoutEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && !active.closest('[role="dialog"]')) {
      active.blur();
    }
  }, [isOpen]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && typeof document !== "undefined") {
      const active = document.activeElement;
      if (active instanceof HTMLElement && !active.closest('[role="dialog"]')) {
        active.blur();
      }
    }
    setIsOpen(nextOpen);
    if (!nextOpen) {
      setSelectedDetailId(null);
    }
  };

  const handleNavigateDest = (dest: string) => {
    setIsOpen(false);
    setSelectedDetailId(null);
    if (dest.startsWith("http")) {
      window.open(dest, "_blank", "noopener,noreferrer");
    } else {
      navigate(dest);
    }
  };

  const handleInspectDetail = (n: AppNotification) => {
    markAsRead(n.id);
    setSelectedDetailId(n.id);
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

  const isCollapsedRail = collapsed && !inHeader;
  const bellButton = (
    <button
      type="button"
      aria-label="Notifications"
      title={isCollapsedRail ? undefined : "Notifications"}
      className={cn(
        "group/bell relative flex items-center justify-center text-foreground/75 hover:text-foreground transition-colors duration-150 shrink-0 outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-ring",
        isCollapsedRail
          ? "h-10 w-10 rounded-full border-0 bg-transparent hover:bg-foreground/[0.07]"
          : inHeader
          ? "h-9 w-9 rounded-xl border border-border/80 bg-card/90 hover:border-foreground/30"
          : "h-7 w-7 rounded-lg hover:bg-secondary"
      )}
    >
      <Bell
        className={cn(
          "transition-transform duration-150 group-hover/bell:scale-105",
          isCollapsedRail ? "h-[19px] w-[19px]" : "h-3.5 w-3.5"
        )}
        strokeWidth={isCollapsedRail ? 1.8 : 2}
        aria-hidden="true"
      />
      {unreadCount > 0 && (
        <span
          className={cn(
            "absolute flex items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground ring-2 ring-background tabular-nums",
            isCollapsedRail
              ? "top-1.5 right-1.5 h-2 w-2 p-0"
              : "-top-1 -right-1 h-4 min-w-[16px] px-1 text-[9.5px]"
          )}
        >
          {isCollapsedRail ? "" : unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </button>
  );

  const selectedMeta = selectedDetail
    ? resolveToastSemantics(
        selectedDetail.title,
        selectedDetail.message,
        selectedDetail.tone === "error" ? "destructive" : "default",
        selectedDetail.tone
      )
    : null;
  const selectedDest = selectedDetail ? resolveDestination(selectedDetail) : null;

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={handleOpenChange}>
      {isCollapsedRail ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <DialogPrimitive.Trigger asChild>{bellButton}</DialogPrimitive.Trigger>
          </TooltipTrigger>
          {!isOpen && (
            <TooltipContent
              side="right"
              sideOffset={12}
              className={SIDEBAR_TOOLTIP_CLASS}
            >
              {unreadCount > 0
                ? `Notifications (${unreadCount} non lue${unreadCount > 1 ? "s" : ""})`
                : "Notifications"}
            </TooltipContent>
          )}
        </Tooltip>
      ) : (
        <DialogPrimitive.Trigger asChild>{bellButton}</DialogPrimitive.Trigger>
      )}

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-black/35 dark:bg-black/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-150" />

        {/* Modale centrée dans la fenêtre, bornée au viewport (jamais coupée en haut ni en bas, même avec 18+ notifications) */}
        <DialogPrimitive.Content
          ref={dialogContentRef}
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            dialogContentRef.current?.focus({ preventScroll: true });
          }}
          className="fixed left-1/2 top-1/2 z-[95] flex w-[calc(100vw-1.5rem)] max-w-[460px] max-h-[min(600px,calc(100dvh-2.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-[0_24px_64px_-16px_rgba(0,0,0,0.24),0_2px_8px_-2px_rgba(0,0,0,0.08)] dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.78)] outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 duration-150"
        >
          <DialogPrimitive.Description className="sr-only">
            Consultez vos notifications, ouvrez leurs détails complets ou gérez vos alertes.
          </DialogPrimitive.Description>

          {selectedDetail && selectedMeta ? (
            /* =================================================================
               VUE DÉTAIL INTÉGRALE (100 % DU TITRE & MESSAGE SANS TRONCATURE)
               ================================================================= */
            <>
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-border/80 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setSelectedDetailId(null)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retour</span>
                </button>

                <DialogPrimitive.Title className="sr-only">
                  {selectedDetail.title}
                </DialogPrimitive.Title>

                <DialogPrimitive.Close
                  aria-label="Fermer les notifications"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </DialogPrimitive.Close>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 shrink-0">
                    {renderQuietToneIcon(selectedMeta.tone, "h-[18px] w-[18px]")}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground break-words">
                      {selectedDetail.title}
                    </h3>
                    <p className="text-[12px] text-muted-foreground">
                      {formatFullNotificationDateTime(
                        selectedDetail.timestamp,
                        selectedDetail.createdAt
                      )}
                    </p>
                  </div>
                </div>

                <div className="border-t border-border/65 pt-3.5">
                  <p className="text-[13.5px] leading-[1.6] text-foreground/90 whitespace-pre-wrap break-words select-text">
                    {selectedDetail.message.trim() || selectedDetail.title}
                  </p>
                </div>
              </div>

              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 bg-secondary/30 px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    deleteNotification(selectedDetail.id);
                    setSelectedDetailId(null);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Supprimer</span>
                </button>

                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleAdminCopy(selectedDetail)}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12.5px] font-medium transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
                        copiedId === selectedDetail.id
                          ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-border bg-card text-foreground hover:bg-secondary"
                      )}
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
                      className="inline-flex h-8 items-center rounded-lg bg-foreground px-3.5 text-[12.5px] font-medium text-background transition-opacity hover:opacity-90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                    >
                      {selectedDetail.actionLabel || "Ouvrir"}
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            /* =================================================================
               VUE LISTE CENTRÉE (EN-TÊTE FIXE + LISTE SCROLLABLE + PIED FIXE)
               ================================================================= */
            <>
              <div className="shrink-0 px-4 pt-3.5 pb-0 border-b border-border/80">
                <div className="flex items-center justify-between gap-2 pb-2.5">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <DialogPrimitive.Title className="text-[14.5px] font-semibold tracking-[-0.015em] text-foreground">
                      Notifications
                    </DialogPrimitive.Title>
                    {unreadCount > 0 && (
                      <span className="text-[12px] font-medium text-muted-foreground tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tout lire</span>
                      </button>
                    )}

                    {notifications.length > 0 && (
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label="Options des notifications"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                          >
                            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          sideOffset={6}
                          className="w-44 rounded-xl border border-border bg-popover p-1 shadow-lg z-[110]"
                        >
                          <DropdownMenuItem
                            onClick={clearNotifications}
                            className="cursor-pointer rounded-lg text-[12.5px] gap-2 text-destructive focus:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Tout effacer</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}

                    <DialogPrimitive.Close
                      aria-label="Fermer les notifications"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </DialogPrimitive.Close>
                  </div>
                </div>

                {/* Onglets sobres soulignés */}
                <div
                  role="tablist"
                  aria-label="Filtrer les notifications"
                  className="flex items-center gap-4 -mb-px"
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
                          "relative pb-2 text-[12.5px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:text-foreground",
                          active
                            ? "font-medium text-foreground border-b-[1.5px] border-foreground"
                            : "font-normal text-muted-foreground hover:text-foreground border-b-[1.5px] border-transparent"
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Zone de liste extensible à défilement interne fluide */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-border/60">
                {filtered.length === 0 ? (
                  <div className="py-12 px-6 text-center space-y-1.5">
                    <Bell
                      className="mx-auto h-5 w-5 text-muted-foreground/55"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <p className="text-[13px] font-medium text-foreground">
                      {activeTab === "unread"
                        ? "Aucune notification non lue"
                        : activeTab === "alerts"
                        ? "Aucune alerte"
                        : "Aucune notification"}
                    </p>
                    <p className="text-[12px] text-muted-foreground">
                      Vos activités et alertes importantes apparaîtront ici.
                    </p>
                  </div>
                ) : (
                  filtered.map((n) => {
                    const meta = resolveToastSemantics(
                      n.title,
                      n.message,
                      n.tone === "error" ? "destructive" : "default",
                      n.tone
                    );
                    const dest = resolveDestination(n);
                    const isCopied = copiedId === n.id;

                    return (
                      <div
                        key={n.id}
                        className={cn(
                          "group/row relative flex items-start gap-2.5 px-4 py-3 transition-colors hover:bg-secondary/45",
                          !n.read && "bg-primary/[0.03]"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => handleInspectDetail(n)}
                          className="flex min-w-0 flex-1 items-start gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md cursor-pointer"
                        >
                          <span className="relative mt-[2px] flex h-4 w-4 shrink-0 items-center justify-center">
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
                                "text-[13px] leading-snug break-words line-clamp-2",
                                !n.read
                                  ? "font-medium text-foreground"
                                  : "font-normal text-foreground/85"
                              )}
                            >
                              {n.title}
                            </p>

                            {n.message && (
                              <p className="mt-0.5 text-[12px] leading-[1.45] text-muted-foreground line-clamp-2 break-words">
                                {n.message}
                              </p>
                            )}

                            <p className="mt-1 text-[11px] text-muted-foreground/75">
                              {formatRelativeNotificationTime(n.timestamp, n.createdAt)}
                            </p>
                          </div>
                        </button>

                        {/* Menu contextuel ••• : Détail · (Ouvrir) · (Copier admin) · Supprimer */}
                        <div className="shrink-0 pt-0.5">
                          <DropdownMenu modal={false}>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label="Actions de la notification"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/75 transition-[opacity,background-color,color] duration-150 hover:bg-secondary hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:opacity-55 sm:group-hover/row:opacity-100 data-[state=open]:opacity-100 data-[state=open]:bg-secondary data-[state=open]:text-foreground cursor-pointer"
                              >
                                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </DropdownMenuTrigger>

                            <DropdownMenuContent
                              align="end"
                              sideOffset={4}
                              className="w-40 rounded-xl border border-border bg-popover p-1 shadow-lg z-[110]"
                            >
                              <DropdownMenuItem
                                onClick={() => handleInspectDetail(n)}
                                className="cursor-pointer rounded-lg text-[12.5px] gap-2"
                              >
                                <Eye className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                <span>Détail</span>
                              </DropdownMenuItem>

                              {dest && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    markAsRead(n.id);
                                    handleNavigateDest(dest);
                                  }}
                                  className="cursor-pointer rounded-lg text-[12.5px] gap-2"
                                >
                                  <ExternalLink
                                    className="h-3.5 w-3.5 text-muted-foreground"
                                    aria-hidden="true"
                                  />
                                  <span>{n.actionLabel || "Ouvrir"}</span>
                                </DropdownMenuItem>
                              )}

                              {isAdmin && (
                                <DropdownMenuItem
                                  onClick={() => void handleAdminCopy(n)}
                                  className="cursor-pointer rounded-lg text-[12.5px] gap-2"
                                >
                                  {isCopied ? (
                                    <Check
                                      className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Copy
                                      className="h-3.5 w-3.5 text-muted-foreground"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>{isCopied ? "Copié" : "Copier"}</span>
                                </DropdownMenuItem>
                              )}

                              <DropdownMenuSeparator />

                              <DropdownMenuItem
                                onClick={() => deleteNotification(n.id)}
                                className="cursor-pointer rounded-lg text-[12.5px] gap-2 text-destructive focus:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Supprimer</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Pied fixe toujours visible */}
              <div className="shrink-0 flex items-center justify-between border-t border-border/75 px-4 py-2.5">
                <span className="text-[11.5px] text-muted-foreground tabular-nums">
                  {notifications.length > 0
                    ? `${notifications.length} notification${notifications.length > 1 ? "s" : ""}`
                    : ""}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    navigate("/settings?section=appearance");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Préférences</span>
                </button>
              </div>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export default NotificationsDropdown;
