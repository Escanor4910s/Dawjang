import React, { Component, ErrorInfo, ReactNode, useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  RefreshCcw,
  RotateCcw,
} from "lucide-react";

interface Props {
  children?: ReactNode;
  fallbackRoute?: string;
}

interface State {
  hasError: boolean;
  incidentId: string | null;
  error: Error | null;
  componentStack: string;
  occurredAt: Date | null;
  isChunkMismatch: boolean;
  repeatCrashDetected: boolean;
  copied: boolean;
  detailsOpen: boolean;
  previewSnap: boolean;
}

const CRASH_LOOP_KEY = "dawjang_eb_last_crash_v1";
const CRASH_LOOP_WINDOW_MS = 15_000;

function createIncidentId(): string {
  const random =
    typeof crypto !== "undefined" && "getRandomValues" in crypto
      ? crypto.getRandomValues(new Uint32Array(1))[0].toString(36)
      : Math.random().toString(36).slice(2);
  return `HPC-${Date.now().toString(36)}-${random}`.toUpperCase();
}

function isDynamicImportError(error: Error | null): boolean {
  if (!error) return false;
  const msg = `${error.name} ${error.message}`.toLowerCase();
  return (
    msg.includes("failed to fetch dynamically imported module") ||
    msg.includes("error loading dynamically imported module") ||
    msg.includes("importing a module script failed") ||
    msg.includes("unable to preload css") ||
    msg.includes("outdated optimize dep") ||
    msg.includes("chunkloaderror") ||
    msg.includes("loading chunk") ||
    msg.includes("loading css chunk")
  );
}

/** Lecture pure (sans effet de bord) : compatible React StrictMode dans getDerivedStateFromError. */
function isRecentCrashOnCurrentPath(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const now = Date.now();
    const currentPath = window.location.pathname;
    const raw = sessionStorage.getItem(CRASH_LOOP_KEY);
    if (!raw) return false;
    const prev = JSON.parse(raw) as { path?: string; at?: number };
    return (
      prev.path === currentPath &&
      typeof prev.at === "number" &&
      now - prev.at < CRASH_LOOP_WINDOW_MS
    );
  } catch {
    return false;
  }
}

/** Écriture exécutée une seule fois au commit dans componentDidCatch. */
function recordCrashTimestamp(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      CRASH_LOOP_KEY,
      JSON.stringify({ path: window.location.pathname, at: Date.now() })
    );
  } catch {
    // ignore storage errors
  }
}

function formatFrenchTime(date: Date | null): string {
  if (!date) return "";
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(date);
  } catch {
    return date.toTimeString().slice(0, 8);
  }
}

function resolveSafeFallbackRoute(route?: string): string {
  if (typeof route === "string" && route.startsWith("/") && !/^\/[\\/]/.test(route)) {
    return route;
  }
  return "/dashboard";
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * Micro-scène cinétique « La Fiche Décrochée » :
 * - Montre visuellement qu'une vue a glissé hors de son rail pendant que la couche
 *   de session dessous reste intacte et verrouillée.
 * - Pilotée par état + transition CSS (sans animation `forwards` qui bloquerait `transform`) :
 *   au survol / focus du CTA principal, la fiche se réaimante physiquement à 0°.
 */
const DislodgedSheetScene: React.FC<{
  snapped: boolean;
  isChunkMismatch: boolean;
}> = ({ snapped, isChunkMismatch }) => {
  const reduced = prefersReducedMotion();
  const [slipped, setSlipped] = useState<boolean>(reduced);

  useEffect(() => {
    if (reduced) {
      setSlipped(true);
      return;
    }
    const timer = setTimeout(() => setSlipped(true), 120);
    return () => clearTimeout(timer);
  }, [reduced]);

  const isDislodged = slipped && !snapped;
  const activeColor = snapped
    ? "#10B981"
    : isChunkMismatch
    ? "hsl(var(--primary))"
    : "#D96B43";

  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex h-[126px] w-[228px] items-center justify-center select-none"
    >
      {/* Surface technique à points discrets */}
      <div
        className="pointer-events-none absolute inset-0 rounded-2xl border border-border/65 bg-secondary/25"
        style={{
          backgroundImage:
            "radial-gradient(circle, hsl(var(--border)) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      />

      {/* 4 repères d'angle de cadrage */}
      <span className="pointer-events-none absolute top-2.5 left-2.5 h-2.5 w-2.5 border-t border-l border-muted-foreground/35" />
      <span className="pointer-events-none absolute top-2.5 right-2.5 h-2.5 w-2.5 border-t border-r border-muted-foreground/35" />
      <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-2.5 w-2.5 border-b border-l border-muted-foreground/35" />
      <span className="pointer-events-none absolute bottom-2.5 right-2.5 h-2.5 w-2.5 border-b border-r border-muted-foreground/35" />

      {/* Pile de couches */}
      <div className="relative h-[78px] w-[150px]">
        {/* Empreinte cible en pointillés */}
        <div
          className="absolute inset-0 rounded-xl border border-dashed transition-colors duration-300"
          style={{
            borderColor: snapped
              ? "rgba(16, 185, 129, 0.58)"
              : "hsl(var(--muted-foreground) / 0.35)",
          }}
        />

        {/* Couche inférieure : session locale toujours alignée */}
        <div className="absolute inset-x-2 -bottom-1.5 h-full rounded-xl border border-border bg-card/85 shadow-[0_4px_12px_-6px_rgba(15,15,18,0.16)]" />

        {/* Couche supérieure : vue décrochée qui se réaimante au survol/focus du bouton */}
        <div
          className="dawjang-eb-sheet absolute inset-0 rounded-xl border bg-card p-3 shadow-[0_14px_28px_-12px_rgba(15,15,18,0.24)] transition-[transform,border-color] duration-500"
          style={{
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
            transform: isDislodged
              ? "translate3d(7px, -6px, 0px) rotate(-4.5deg)"
              : "translate3d(0px, 0px, 0px) rotate(0deg)",
            borderColor: snapped
              ? "rgba(16, 185, 129, 0.65)"
              : "hsl(var(--border))",
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full transition-colors duration-300"
                style={{ backgroundColor: activeColor }}
              />
              <span className="h-1.5 w-11 rounded-full bg-foreground/75" />
            </div>
            <span className="font-mono text-[8.5px] font-medium tracking-tight text-muted-foreground">
              {snapped ? "ALIGNÉ" : isChunkMismatch ? "MAJ" : "HORS RAIL"}
            </span>
          </div>

          <div className="mt-3 space-y-1.5">
            <span className="block h-1.5 w-full rounded-full bg-border/90" />
            <span className="block h-1.5 w-4/5 rounded-full bg-border/70" />
          </div>

          <div className="mt-3 flex items-center gap-1">
            <span
              className="h-[2px] flex-1 rounded-full transition-colors duration-300"
              style={{
                backgroundColor: snapped ? "#10B981" : "hsl(var(--border))",
              }}
            />
            <span
              className="h-1.5 w-1.5 rounded-full transition-[transform,background-color] duration-300"
              style={{
                backgroundColor: activeColor,
                transform: snapped ? "scale(1.18)" : "scale(0.9)",
              }}
            />
            <span
              className="h-[2px] w-6 rounded-full transition-colors duration-300"
              style={{
                backgroundColor: snapped ? "#10B981" : "hsl(var(--border))",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export class ErrorBoundary extends Component<Props, State> {
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private isMountedFlag = false;

  public state: State = {
    hasError: false,
    incidentId: null,
    error: null,
    componentStack: "",
    occurredAt: null,
    isChunkMismatch: false,
    repeatCrashDetected: false,
    copied: false,
    detailsOpen: false,
    previewSnap: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      incidentId: createIncidentId(),
      error,
      occurredAt: new Date(),
      isChunkMismatch: isDynamicImportError(error),
      repeatCrashDetected: isRecentCrashOnCurrentPath(),
      copied: false,
      detailsOpen: false,
      previewSnap: false,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    recordCrashTimestamp();
    const incidentId = this.state.incidentId || createIncidentId();
    this.setState((prev) => ({
      incidentId: prev.incidentId || incidentId,
      componentStack: errorInfo.componentStack || "",
    }));
    console.error(`Uncaught error in component [${incidentId}]:`, error, errorInfo);
  }

  public componentDidMount() {
    this.isMountedFlag = true;
    window.addEventListener("keydown", this.handleKeyDown);
  }

  public componentWillUnmount() {
    this.isMountedFlag = false;
    window.removeEventListener("keydown", this.handleKeyDown);
    if (this.copyTimer) clearTimeout(this.copyTimer);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.state.hasError) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
    if (e.key.toLowerCase() === "r") {
      e.preventDefault();
      this.handlePrimaryRecovery();
    }
  };

  private handlePrimaryRecovery = () => {
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }
    if (this.state.isChunkMismatch || this.state.repeatCrashDetected) {
      window.location.reload();
      return;
    }
    this.setState({
      hasError: false,
      incidentId: null,
      error: null,
      componentStack: "",
      occurredAt: null,
      isChunkMismatch: false,
      repeatCrashDetected: false,
      copied: false,
      detailsOpen: false,
      previewSnap: false,
    });
  };

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.assign(resolveSafeFallbackRoute(this.props.fallbackRoute));
  };

  private handleCopyIncident = async () => {
    const { incidentId, occurredAt, error } = this.state;
    const payload = [
      `Référence : ${incidentId || "N/A"}`,
      `Heure : ${occurredAt ? occurredAt.toISOString() : "inconnue"}`,
      `Page : ${typeof window !== "undefined" ? window.location.pathname : ""}`,
      `Erreur : ${error?.name || "Error"} — ${error?.message || "Indisponible"}`,
    ].join("\n");

    let ok = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok && typeof document !== "undefined") {
      const prevActive = document.activeElement as HTMLElement | null;
      const textarea = document.createElement("textarea");
      textarea.value = payload;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      textarea.style.pointerEvents = "none";
      document.body.appendChild(textarea);
      try {
        textarea.select();
        ok = typeof document.execCommand === "function" && document.execCommand("copy");
      } catch {
        ok = false;
      } finally {
        textarea.remove();
        prevActive?.focus?.();
      }
    }

    if (!ok || !this.isMountedFlag || !this.state.hasError) return;
    this.setState({ copied: true });
    if (this.copyTimer) clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => {
      this.copyTimer = null;
      if (this.isMountedFlag && this.state.hasError) {
        this.setState({ copied: false });
      }
    }, 2200);
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const {
      incidentId,
      error,
      componentStack,
      occurredAt,
      isChunkMismatch,
      repeatCrashDetected,
      copied,
      detailsOpen,
      previewSnap,
    } = this.state;

    const timeLabel = formatFrenchTime(occurredAt);
    const mustHardReload = isChunkMismatch || repeatCrashDetected;

    return (
      <div
        role="alert"
        aria-live="assertive"
        className="flex min-h-[72vh] w-full items-center justify-center bg-background px-4 py-12 text-foreground"
      >
        <style>{`
          @keyframes dawjangEbEnter {
            0% { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.985); }
            100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
          }
          .dawjang-eb-card {
            animation: dawjangEbEnter 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          @media (prefers-reduced-motion: reduce) {
            .dawjang-eb-card { animation: none !important; }
          }
        `}</style>

        <section className="dawjang-eb-card w-full max-w-[440px]">
          {/* Micro-scène cinétique 100 % DOM/CSS natif */}
          <div className="mb-7 flex justify-center">
            <DislodgedSheetScene
              snapped={previewSnap}
              isChunkMismatch={isChunkMismatch}
            />
          </div>

          {/* En-tête calme et factuel (zéro kicker au-dessus du h2) */}
          <div className="text-center">
            <h2 className="text-[20px] font-semibold tracking-tight text-foreground">
              {isChunkMismatch
                ? "Une mise à jour vient d'être publiée"
                : "Cette vue s'est interrompue"}
            </h2>

            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-secondary/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              {isChunkMismatch ? (
                <>
                  <RefreshCcw className="h-3 w-3 text-primary" aria-hidden="true" />
                  <span>Nouvelle version prête</span>
                </>
              ) : (
                <>
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
                    aria-hidden="true"
                  />
                  <span>Session locale préservée</span>
                </>
              )}
            </div>

            <p className="mx-auto mt-3 max-w-[360px] text-[13.5px] leading-relaxed text-muted-foreground">
              {isChunkMismatch
                ? "Votre onglet utilisait une version précédente de DawJang. Actualisez une fois pour charger la dernière mise à jour."
                : repeatCrashDetected
                ? "Cet écran rencontre un blocage répété. Rechargez l'application ou revenez au tableau de bord pour reprendre."
                : "Un composant de cette page a décroché. Vos données enregistrées sont intactes : rétablissez la vue pour continuer."}
            </p>
          </div>

          {/* Actions hiérarchisées */}
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={this.handlePrimaryRecovery}
              onMouseEnter={() => this.setState({ previewSnap: true })}
              onMouseLeave={() => this.setState({ previewSnap: false })}
              onFocus={() => this.setState({ previewSnap: true })}
              onBlur={() => this.setState({ previewSnap: false })}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-[13px] font-medium text-background transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {mustHardReload ? (
                <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isChunkMismatch
                  ? "Actualiser la version"
                  : repeatCrashDetected
                  ? "Recharger l'application"
                  : "Rétablir la vue"}
              </span>
              <kbd className="ml-0.5 hidden rounded border border-background/25 bg-background/10 px-1.5 py-0.5 font-mono text-[10px] font-normal text-background/80 sm:inline-block">
                R
              </kbd>
            </button>

            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-4 text-[13px] font-medium text-foreground transition-colors duration-150 hover:bg-secondary active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Tableau de bord</span>
            </button>
          </div>

          {!mustHardReload && (
            <div className="mt-2.5 text-center">
              <button
                type="button"
                onClick={this.handleReload}
                className="rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Ou recharger complètement la page
              </button>
            </div>
          )}

          {/* Ticket diagnostic actionnable (copie 1 clic + détails repliables) */}
          {!isChunkMismatch && incidentId && (
            <div className="mt-7 overflow-hidden rounded-xl border border-border/80 bg-card/70">
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0 flex items-center gap-2 text-[11.5px]">
                  <span className="truncate font-mono font-medium text-foreground">
                    {incidentId}
                  </span>
                  {timeLabel && (
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                      · {timeLabel}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={this.handleCopyIncident}
                    aria-live="polite"
                    className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {copied ? (
                      <>
                        <Check
                          className="h-3 w-3 text-emerald-700 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Copié
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      this.setState((s) => ({ detailsOpen: !s.detailsOpen }))
                    }
                    aria-expanded={detailsOpen}
                    aria-label="Afficher les détails techniques"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronDown
                      className="h-3.5 w-3.5 transition-transform duration-200"
                      style={{
                        transform: detailsOpen ? "rotate(180deg)" : "rotate(0deg)",
                      }}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {detailsOpen && (
                <div className="border-t border-border/70 bg-secondary/30 px-3 py-2.5 text-left">
                  <p className="break-words font-mono text-[11px] font-medium text-destructive dark:text-red-400">
                    {error?.name || "Error"}: {error?.message || "Erreur inconnue"}
                  </p>
                  {componentStack && (
                    <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-muted-foreground">
                      {componentStack.trim()}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    );
  }
}

export default ErrorBoundary;
