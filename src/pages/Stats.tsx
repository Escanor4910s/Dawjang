import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Layers,
  CheckSquare,
  Award,
  BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BadgeDisplayModal } from "@/components/gamification/BadgeDisplay";
import { recordStudyAction, useGamification } from "@/hooks/useGamification";
import { playDragonSound } from "@/lib/dragonAudio";
import { loadLocalFlashcards, subscribeFlashcardsUpdated } from "@/lib/flashcards/store";
import type { RemFlashcardV3 } from "@/lib/flashcards/types";
import { computeSeriesStats } from "@/lib/qcmConstructeurHelpers";
import { untypedTable } from "@/lib/untypedDb";
import type { QuizSeriesSession } from "@/types/quiz";
import { cn } from "@/lib/utils";

export interface TopicGapMetric {
  id: string;
  title: string;
  category: string;
  precision: number;
  questionsAttempted: number;
  correctCount: number;
  targetThreshold: number;
}

function loadLocalQcmSeriesMetrics(): TopicGapMetric[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem("dawjang_qcm_series_v2");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const grouped = new Map<
      string,
      { title: string; category: string; attempted: number; exactPoints: number }
    >();

    for (const s of parsed as QuizSeriesSession[]) {
      if (!s || !Array.isArray(s.questions) || s.questions.length === 0) continue;
      const st = computeSeriesStats(s);
      if (st.answered === 0) continue;
      const title = (s.courseRootTitle || s.displayTitle || "Série QCM").trim();
      const key = title.toLowerCase();
      const existing = grouped.get(key) || {
        title,
        category: s.folderName || "QCM Studio",
        attempted: 0,
        exactPoints: 0,
      };
      existing.attempted += st.answered;
      existing.exactPoints += st.exact + st.partial * 0.5;
      grouped.set(key, existing);
    }

    return Array.from(grouped.entries()).map(([key, v], idx) => ({
      id: `local-qcm-${idx}-${key.slice(0, 12)}`,
      title: v.title,
      category: v.category,
      precision: v.attempted > 0 ? Math.round((v.exactPoints / v.attempted) * 100) : 0,
      questionsAttempted: v.attempted,
      correctCount: Math.round(v.exactPoints),
      targetThreshold: 60,
    }));
  } catch {
    return [];
  }
}

export default function Stats() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const viewParam = searchParams.get("view") === "lacunes" ? "lacunes" : "overview";
  const [activeView, setActiveView] = useState<"overview" | "lacunes">(viewParam);
  const [metrics, setMetrics] = useState<TopicGapMetric[]>(() => loadLocalQcmSeriesMetrics());
  const [severityFilter, setSeverityFilter] = useState<"all" | "critical" | "fragile">("all");
  const [cardModalOpen, setCardModalOpen] = useState(false);

  const { streakDays, totalXp: xp, level } = useGamification();

  // Synchronisation bidirectionnelle avec l'URL (?view=lacunes et retour navigateur)
  useEffect(() => {
    setActiveView(searchParams.get("view") === "lacunes" ? "lacunes" : "overview");
  }, [searchParams]);

  // Agrégation Supabase quiz_results (jointure courses(title)) + séries locales QCM
  useEffect(() => {
    let cancelled = false;
    const fetchRealQuizStats = async () => {
      const localMetrics = loadLocalQcmSeriesMetrics();
      try {
        const { data } = await untypedTable("quiz_results")
          .select("score, total_questions, courses(title)")
          .limit(100);

        if (cancelled) return;
        const grouped = new Map<string, TopicGapMetric>();
        for (const m of localMetrics) {
          grouped.set(m.title.toLowerCase(), { ...m });
        }

        if (Array.isArray(data) && data.length > 0) {
          for (const row of data as Array<{
            score?: number;
            total_questions?: number;
            courses?: { title?: string } | null;
          }>) {
            const title = String(row.courses?.title || "").trim();
            if (!title) continue;
            const key = title.toLowerCase();
            const attempted = Number(row.total_questions || 0);
            const correct = Number(row.score || 0);
            if (attempted <= 0) continue;
            const prev = grouped.get(key);
            if (prev) {
              const nextAttempted = prev.questionsAttempted + attempted;
              const nextCorrect = prev.correctCount + correct;
              grouped.set(key, {
                ...prev,
                questionsAttempted: nextAttempted,
                correctCount: nextCorrect,
                precision: Math.round((nextCorrect / nextAttempted) * 100),
              });
            } else {
              grouped.set(key, {
                id: `db-${key.slice(0, 12)}-${grouped.size}`,
                title,
                category: "Évaluation QCM",
                precision: Math.round((correct / attempted) * 100),
                questionsAttempted: attempted,
                correctCount: correct,
                targetThreshold: 60,
              });
            }
          }
        }
        setMetrics(Array.from(grouped.values()).sort((a, b) => a.precision - b.precision));
      } catch {
        if (!cancelled) setMetrics(localMetrics);
      }
    };

    void fetchRealQuizStats();
    return () => {
      cancelled = true;
    };
  }, []);

  const [localFlashcards, setLocalFlashcards] = useState<RemFlashcardV3[]>([]);

  useEffect(() => {
    let active = true;
    const load = () => {
      loadLocalFlashcards()
        .then((cards) => {
          if (active) setLocalFlashcards(cards);
        })
        .catch(() => {});
    };
    load();
    const unsub = subscribeFlashcardsUpdated(load);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const flashcardSummary = useMemo(() => {
    const reviewed = localFlashcards.filter((c) => (c.fsrs?.reps || 0) > 0);
    const avgStability =
      reviewed.length > 0
        ? reviewed.reduce((acc, c) => acc + (c.fsrs?.stability || 0), 0) / reviewed.length
        : 0;
    return { total: localFlashcards.length, reviewed: reviewed.length, avgStability };
  }, [localFlashcards]);

  const switchView = (nextView: "overview" | "lacunes") => {
    setActiveView(nextView);
    if (nextView === "lacunes") {
      setSearchParams({ view: "lacunes" });
    } else {
      setSearchParams({});
    }
  };

  const lacunesList = useMemo(
    () =>
      metrics
        .filter((m) => m.precision < m.targetThreshold)
        .sort((a, b) => a.precision - b.precision),
    [metrics]
  );

  const filteredLacunes = useMemo(() => {
    return lacunesList.filter((item) => {
      if (severityFilter === "critical") return item.precision < 25;
      if (severityFilter === "fragile") return item.precision >= 25 && item.precision < 60;
      return true;
    });
  }, [lacunesList, severityFilter]);

  const criticalCount = lacunesList.filter((l) => l.precision < 25).length;
  const fragileCount = lacunesList.filter((l) => l.precision >= 25 && l.precision < 60).length;
  const totalQuestionsAnalyzed = metrics.reduce((acc, m) => acc + m.questionsAttempted, 0);
  const globalPrecision = useMemo(() => {
    if (totalQuestionsAnalyzed === 0) return null;
    const totalCorrect = metrics.reduce((acc, m) => acc + m.correctCount, 0);
    return Math.round((totalCorrect / totalQuestionsAnalyzed) * 100);
  }, [metrics, totalQuestionsAnalyzed]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-20">
      {/* En-tête unifié avec onglets Vue globale / Lacunes */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-foreground">
            Progrès & Maîtrise
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground tabular-nums">
            {totalQuestionsAnalyzed > 0
              ? `${totalQuestionsAnalyzed} QCM évalués · Niveau ${level} (${xp.toLocaleString("fr-FR")} XP) · Série de ${streakDays}j`
              : `Niveau ${level} · ${xp.toLocaleString("fr-FR")} XP · Vos courbes se remplissent dès votre première série`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Vues des progrès"
            className="inline-flex items-center rounded-xl border border-border bg-secondary/60 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === "overview"}
              onClick={() => switchView("overview")}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                activeView === "overview"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Vue globale
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === "lacunes"}
              onClick={() => switchView("lacunes")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                activeView === "lacunes"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span>Lacunes</span>
              {lacunesList.length > 0 && (
                <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary tabular-nums">
                  {lacunesList.length}
                </span>
              )}
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCardModalOpen(true)}
            className="h-9 rounded-xl text-xs gap-1.5"
          >
            <Award className="h-3.5 w-3.5 text-primary" />
            <span className="hidden sm:inline">Distinctions</span>
          </Button>
        </div>
      </header>

      {/* État vide honnête si aucune donnée réelle */}
      {metrics.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-foreground">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Aucune donnée de performance pour l&apos;instant
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Terminez une première série de QCM ou révisez vos flashcards : vos taux de maîtrise par leçon et vos points à consolider apparaîtront automatiquement ici.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Button onClick={() => navigate("/qcm")} className="h-10 rounded-xl text-xs gap-1.5">
              <span>Lancer mon premier QCM</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate("/flashcards")}
              className="h-10 rounded-xl text-xs gap-1.5"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Ouvrir mes Flashcards</span>
            </Button>
          </div>
        </section>
      ) : activeView === "overview" ? (
        <div className="space-y-6">
          {/* 3 Indicateurs réels uniquement (zéro valeur inventée) */}
          <dl className="grid grid-cols-3 gap-2 sm:gap-4">
            <div className="rounded-2xl border border-border/80 bg-card p-3 sm:p-5 space-y-1">
              <dt className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">Précision globale</dt>
              <dd className="font-mono text-lg sm:text-2xl font-semibold text-foreground tabular-nums">
                {globalPrecision !== null ? `${globalPrecision}%` : "—"}
              </dd>
              <p className="hidden sm:block text-xs text-muted-foreground">Seuil cible : 60 %</p>
            </div>

            <div className="rounded-2xl border border-border/80 bg-card p-3 sm:p-5 space-y-1">
              <dt className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">QCM évalués</dt>
              <dd className="font-mono text-lg sm:text-2xl font-semibold text-foreground tabular-nums">
                {totalQuestionsAnalyzed}
              </dd>
              <p className="hidden sm:block text-xs text-muted-foreground">
                Sur {metrics.length} leçon{metrics.length > 1 ? "s" : ""} travaillée
                {metrics.length > 1 ? "s" : ""}
              </p>
            </div>

            <div className="rounded-2xl border border-border/80 bg-card p-3 sm:p-5 space-y-1">
              <dt className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
                Stabilité FSRS
              </dt>
              <dd className="font-mono text-lg sm:text-2xl font-semibold text-foreground tabular-nums">
                {flashcardSummary.reviewed > 0
                  ? `${flashcardSummary.avgStability.toFixed(1)} j`
                  : `${flashcardSummary.total}`}
              </dd>
              <p className="hidden sm:block text-xs text-muted-foreground">
                {flashcardSummary.reviewed > 0
                  ? `Moyenne sur ${flashcardSummary.reviewed} cartes révisées`
                  : "Lancez une session Flashcards pour mesurer"}
              </p>
            </div>
          </dl>

          {/* Matrice épurée par chapitre avec repère 60% */}
          <section className="rounded-2xl border border-border/80 bg-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Maîtrise par leçon
                </h2>
                <p className="text-xs text-muted-foreground">
                  Classée de la priorité la plus urgente à la mieux acquise.
                </p>
              </div>
              {lacunesList.length > 0 && (
                <button
                  type="button"
                  onClick={() => switchView("lacunes")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline underline-offset-4"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Voir les {lacunesList.length} lacunes</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-border/60">
              {metrics.map((m) => {
                const isCritical = m.precision < 25;
                const isBelow = m.precision < m.targetThreshold;
                return (
                  <div key={m.id} className="px-5 py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-medium text-foreground truncate">{m.title}</span>
                        <span className="hidden sm:inline text-xs text-muted-foreground shrink-0">
                          · {m.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-xs shrink-0 tabular-nums">
                        <span className="text-muted-foreground">{m.questionsAttempted} QCM</span>
                        <span
                          className={cn(
                            "font-semibold w-10 text-right",
                            isCritical
                              ? "text-destructive"
                              : isBelow
                              ? "text-primary"
                              : "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {m.precision}%
                        </span>
                      </div>
                    </div>
                    <div className="relative h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-[width] duration-300",
                          m.precision >= 60
                            ? "bg-emerald-600 dark:bg-emerald-500"
                            : isCritical
                            ? "bg-destructive"
                            : "bg-primary"
                        )}
                        style={{ width: `${Math.max(3, m.precision)}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-px bg-foreground/30"
                        style={{ left: "60%" }}
                        title="Seuil 60%"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        /* VUE LACUNES */
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center rounded-xl border border-border bg-secondary/60 p-1">
              {[
                { id: "all" as const, label: `Toutes (${lacunesList.length})` },
                { id: "critical" as const, label: `Critiques < 25% (${criticalCount})` },
                { id: "fragile" as const, label: `Fragiles 25–59% (${fragileCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSeverityFilter(tab.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap",
                    severityFilter === tab.id
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/flashcards")}
                className="h-9 rounded-xl text-xs gap-1.5"
              >
                <Layers className="h-3.5 w-3.5 text-primary" />
                <span>Flashcards</span>
              </Button>
              <Button
                size="sm"
                onClick={() => navigate("/examen-blanc")}
                className="h-9 rounded-xl text-xs gap-1.5"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>Examen blanc</span>
              </Button>
            </div>
          </div>

          {filteredLacunes.length === 0 ? (
            <div className="rounded-2xl border border-border/80 bg-card p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-foreground">
                Aucune lacune dans cette catégorie
              </p>
              <p className="text-xs text-muted-foreground">
                Toutes vos leçons filtrées dépassent le seuil de 60 % de maîtrise.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredLacunes.map((item) => {
                const isCritical = item.precision < 25;
                const gapToTarget = Math.max(0, item.targetThreshold - item.precision);
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-border/80 bg-card p-5 flex flex-col justify-between gap-4 hover:border-foreground/25 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 text-[11px] font-semibold",
                            isCritical
                              ? "bg-destructive/10 text-destructive"
                              : "bg-primary/10 text-primary"
                          )}
                        >
                          {isCritical ? "Critique" : "À consolider"} · −{gapToTarget}%
                        </span>
                        <span
                          className={cn(
                            "font-mono text-xl font-bold tabular-nums",
                            isCritical ? "text-destructive" : "text-primary"
                          )}
                        >
                          {item.precision}%
                        </span>
                      </div>
                      <h3 className="font-display text-[15px] font-semibold text-foreground leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {item.category} · {item.correctCount}/{item.questionsAttempted} réussites
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-3 border-t border-border/60">
                      <button
                        type="button"
                        onClick={() => {
                          playDragonSound("click");
                          recordStudyAction({
                            type: "weak_spot_targeted",
                            label: item.title,
                            subjectKey: item.category,
                          });
                          navigate("/qcm");
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-background hover:bg-secondary py-2 px-3 text-xs font-semibold text-foreground transition-colors"
                      >
                        <CheckSquare className="h-3.5 w-3.5" />
                        <span>Rattraper QCM</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playDragonSound("click");
                          recordStudyAction({
                            type: "weak_spot_targeted",
                            label: item.title,
                            subjectKey: item.category,
                          });
                          navigate("/flashcards");
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary/10 hover:bg-primary hover:text-primary-foreground py-2 px-3 text-xs font-semibold text-primary transition-colors"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Flashcards</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <BadgeDisplayModal
        isOpen={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        initialSection="carte"
      />
    </div>
  );
}
