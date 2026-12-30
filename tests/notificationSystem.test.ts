import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  formatFullNotificationDateTime,
  formatRelativeNotificationTime,
} from "../src/lib/notificationHub";
import { buildAdminCopyPayload } from "../src/components/notifications/NotificationDetailDialog";

const ROOT = path.resolve(__dirname, "..");
const readProjectFile = (rel: string) =>
  fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Anti-AI-Slop Notification System (Sonner-style Toasts + Linear/Stripe Center + Admin-only Copy)", () => {
  it("strips fake OS chrome, progress bars, rainbow badges and public Copy from toaster.tsx", () => {
    const toasterSrc = readProjectFile("src/components/ui/toaster.tsx");

    expect(toasterSrc).not.toContain("DawJangDragonIcon");
    expect(toasterSrc).not.toContain("dawjang-toast-progress");
    expect(toasterSrc).not.toContain("transition-all");
    expect(toasterSrc).not.toContain("Copier le contenu");
    // Positioned cleanly beside MOR chat button on desktop (zero overlap)
    expect(toasterSrc).toContain("sm:right-[88px]");
    // Allows opening the full detail modal from long/error toasts
    expect(toasterSrc).toContain("openNotificationDetail");
    expect(toasterSrc).toContain("NotificationDetailDialog");
  });

  it("rebuilds NotificationsDropdown as a centered viewport-bounded modal with inline Detail, no AI slop, and admin-only Copy", () => {
    const dropdownSrc = readProjectFile("src/components/NotificationsDropdown.tsx");

    expect(dropdownSrc).toContain("dialogContentRef.current?.focus({ preventScroll: true })");
    expect(dropdownSrc).not.toContain("open={isOpen ? false : undefined}");
    expect(dropdownSrc).toContain("useUserRole");
    expect(dropdownSrc).toContain("{isAdmin && (");
    // Centered and viewport-bounded so 18+ notifications never clip the top or bottom
    expect(dropdownSrc).toContain("fixed left-1/2 top-1/2");
    expect(dropdownSrc).toContain("max-h-[min(600px,calc(100dvh-2.5rem))]");
    expect(dropdownSrc).toContain("flex-1 min-h-0 overflow-y-auto");
    expect(dropdownSrc).toContain("Détail");
    expect(dropdownSrc).toContain("Retour");
    expect(dropdownSrc).toContain("Supprimer");
    expect(dropdownSrc).toContain("MoreHorizontal");

    // Eliminated AI slop defects
    expect(dropdownSrc).not.toContain("DawJang Notification Hub");
    expect(dropdownSrc).not.toContain("max-w-[175px]");
    expect(dropdownSrc).not.toContain("meta.badgeLabel");
    expect(dropdownSrc).not.toContain("meta.pillClass");
    expect(dropdownSrc).not.toContain("transition-all");
  });

  it("renders complete untruncated notification details in NotificationDetailDialog with strict admin-only Copy", () => {
    const dialogSrc = readProjectFile(
      "src/components/notifications/NotificationDetailDialog.tsx"
    );

    expect(dialogSrc).toContain("whitespace-pre-wrap break-words");
    expect(dialogSrc).toContain("{isAdmin && (");
    expect(dialogSrc).not.toContain("transition-all");
    expect(dialogSrc).not.toContain("line-clamp");

    const longError =
      "Échec de synchronisation Supabase (HTTP 500) : timeout sur la fonction qcm-session après 2 tentatives automatiques. Aucun crédit débité.";
    const payload = buildAdminCopyPayload({
      id: "err-1",
      title: "Génération interrompue",
      message: longError,
      tone: "error",
      timestamp: Date.now(),
      source: "qcm-session",
    });

    expect(payload).toContain("Génération interrompue");
    expect(payload).toContain(longError);
    expect(payload).toContain("Source : qcm-session");
  });

  it("pauses toast auto-dismiss timers when the browser tab is hidden", () => {
    const useToastSrc = readProjectFile("src/hooks/use-toast.ts");
    expect(useToastSrc).toContain("visibilitychange");
    expect(useToastSrc).toContain("document.hidden");
  });

  it("formats relative and full notification timestamps cleanly in French", () => {
    const now = Date.now();
    expect(formatRelativeNotificationTime(now - 10_000)).toBe("À l'instant");
    expect(formatRelativeNotificationTime(now - 5 * 60_000)).toBe("Il y a 5 min");
    expect(formatFullNotificationDateTime(now)).toMatch(/^Aujourd'hui à \d{2}:\d{2}$/);
  });

  it("évite tout basculement Tooltip uncontrolled↔controlled et les resets keepAlive sur upload PDF", () => {
    const sidebarSrc = readProjectFile("src/components/AppSidebar.tsx");
    const avatarSrc = readProjectFile("src/components/UserAvatar.tsx");
    const viteCfg = readProjectFile("vite.config.ts");
    const compilerClient = readProjectFile("src/lib/summaryCompilerClient.ts");

    expect(sidebarSrc).not.toMatch(/Tooltip\s+open=\{[^}]*undefined/);
    expect(avatarSrc).not.toMatch(/Tooltip\s+open=\{[^}]*undefined/);
    expect(viteCfg).toContain("keepAlive: false");
    expect(compilerClient).toContain("bascule automatique sur le texte extrait localement");
  });

  it("mutualise les canaux Supabase Realtime dans useNotifications et useUserRole (évite les déconnexions WS pendant le handshake)", () => {
    const notifHook = readProjectFile("src/hooks/useNotifications.ts");
    const roleHook = readProjectFile("src/hooks/useUserRole.ts");

    expect(notifHook).toContain("sharedNotifSubscribers");
    expect(notifHook).toContain("ensureSharedNotifChannel");
    expect(notifHook).toContain("releaseSharedNotifChannel");
    expect(roleHook).toContain("subscribeSharedPlanRealtime");
    expect(roleHook).toContain("sharedPlanListeners");
  });
});
