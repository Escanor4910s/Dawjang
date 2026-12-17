// src/components/notifications/NotificationDetailDialog.tsx
import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Loader2,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  copyNotificationText,
  formatFullNotificationDateTime,
  type NotificationTone,
} from "@/lib/notificationHub";
import { cn } from "@/lib/utils";

export interface NotificationDetailItem {
  id: string;
  title: string;
  message: string;
  tone: NotificationTone;
  createdAt?: string;
  timestamp?: number;
  link?: string;
  actionLabel?: string;
  copyText?: string;
  source?: string;
}

export function renderQuietToneIcon(tone: NotificationTone, className = "h-4 w-4") {
  switch (tone) {
    case "error":
      return <AlertCircle className={cn(className, "text-destructive shrink-0")} aria-hidden="true" />;
    case "warning":
      return (
        <AlertTriangle
          className={cn(className, "text-amber-600 dark:text-amber-400 shrink-0")}
          aria-hidden="true"
        />
      );
    case "success":
      return (
        <CheckCircle2
          className={cn(className, "text-emerald-600 dark:text-emerald-400 shrink-0")}
          aria-hidden="true"
        />
      );
    case "loading":
      return (
        <Loader2
          className={cn(className, "animate-spin text-muted-foreground shrink-0")}
          aria-hidden="true"
        />
      );
    default:
      return <Info className={cn(className, "text-muted-foreground shrink-0")} aria-hidden="true" />;
  }
}

export function buildAdminCopyPayload(item: NotificationDetailItem): string {
  if (item.copyText && item.copyText.trim().length > 0) {
    return item.copyText.trim();
  }
  const timeLabel = formatFullNotificationDateTime(item.timestamp, item.createdAt);
  const parts = [
    item.title.trim(),
    item.message.trim(),
    `Horodatage : ${timeLabel}`,
    item.source ? `Source : ${item.source}` : "",
  ].filter(Boolean);
  return parts.join("\n");
}

interface NotificationDetailDialogProps {
  notification: NotificationDetailItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
  destination?: string | null;
  onOpenDestination?: (dest: string) => void;
  onDelete?: (id: string) => void;
}

export const NotificationDetailDialog: React.FC<NotificationDetailDialogProps> = ({
  notification,
  open,
  onOpenChange,
  isAdmin,
  destination,
  onOpenDestination,
  onDelete,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [notification?.id, open]);

  if (!notification) return null;

  const fullTime = formatFullNotificationDateTime(
    notification.timestamp,
    notification.createdAt
  );
  const fullBody = notification.message.trim();

  const handleCopy = async () => {
    if (!isAdmin) return;
    const ok = await copyNotificationText(buildAdminCopyPayload(notification));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] p-0 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-[0_24px_60px_-16px_rgba(0,0,0,0.22)] dark:shadow-[0_28px_70px_-16px_rgba(0,0,0,0.78)] gap-0">
        <DialogHeader className="px-5 pt-5 pb-4 pr-12 border-b border-border/75 text-left space-y-1.5">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 shrink-0">
              {renderQuietToneIcon(notification.tone, "h-[18px] w-[18px]")}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <DialogTitle className="text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground break-words">
                {notification.title}
              </DialogTitle>
              <DialogDescription className="text-[12px] text-muted-foreground">
                {fullTime}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="px-5 py-4 max-h-[55vh] overflow-y-auto">
          {fullBody ? (
            <p className="text-[13.5px] leading-[1.6] text-foreground/90 whitespace-pre-wrap break-words select-text">
              {fullBody}
            </p>
          ) : (
            <p className="text-[13.5px] leading-[1.6] text-foreground/90 whitespace-pre-wrap break-words select-text">
              {notification.title}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 bg-secondary/30 px-5 py-3">
          <div>
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(notification.id);
                  onOpenChange(false);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Supprimer</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={handleCopy}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12.5px] font-medium transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  copied
                    ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-border bg-card text-foreground hover:bg-secondary"
                )}
              >
                {copied ? (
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

            {destination && onOpenDestination && (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onOpenDestination(destination);
                }}
                className="inline-flex h-8 items-center rounded-lg bg-foreground px-3.5 text-[12.5px] font-medium text-background transition-opacity hover:opacity-90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {notification.actionLabel || "Ouvrir"}
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-[12.5px] font-medium text-foreground transition-colors hover:bg-secondary active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Fermer
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default NotificationDetailDialog;
