import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileUp,
  BookOpen,
  FileText,
  CheckSquare,
  Layers,
  HelpCircle,
  X,
  Loader2,
  Calculator,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useFileReader } from "@/hooks/useFileReader";
import { getSavedCourses, type StoredCourse } from "./Library";
import { recordStudyAction } from "@/hooks/useGamification";
import { playDragonSound } from "@/lib/dragonAudio";
import { cn } from "@/lib/utils";

interface ExamArchiveDoc {
  id: string;
  fileName: string;
  year: number;
  sessionType: "1re Session" | "2e Session" | "Partiel / Évaluation";
  content: string;
}

interface LessonProbabilityItem {
  id: string;
  sourceCourseId?: string;
  lessonTitle: string;
  moduleName: string;
  timesAppeared: number;
  yearsAppeared: number[];
  lastSeenYear: number | null;
  cyclePattern: string;
  probability2026: number;
  priorityTier: "vital" | "high" | "secondary";
  matchedKeywordsCount: number;
}

const EXAM_YEARS = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];

const SAMPLE_ILLUSTRATIVE_PREDICTIONS: LessonProbabilityItem[] = [
  {
    id: "sample-paludisme",
    lessonTitle: "Paludisme grave : critères de gravité et protocole Artésunate IV",
    moduleName: "Maladies Infectieuses",
    timesAppeared: 7,
    yearsAppeared: [2018, 2019, 2020, 2021, 2023, 2024, 2025],
    lastSeenYear: 2025,
    cyclePattern: "7 sorties sur 8 sessions",
    probability2026: 94,
    priorityTier: "vital",
    matchedKeywordsCount: 42,
  },
  {
    id: "sample-ischemie",
    lessonTitle: "Ischémie aiguë des membres : diagnostic clinique et urgence",
    moduleName: "Cardiologie",
    timesAppeared: 6,
    yearsAppeared: [2018, 2019, 2021, 2022, 2024, 2025],
    lastSeenYear: 2025,
    cyclePattern: "6 sorties sur 8 sessions",
    probability2026: 86,
    priorityTier: "vital",
    matchedKeywordsCount: 34,
  },
  {
    id: "sample-meningite",
    lessonTitle: "Méningites purulentes aiguës : ponction lombaire et antibiothérapie",
    moduleName: "Neurologie / Infectiologie",
    timesAppeared: 5,
    yearsAppeared: [2018, 2020, 2022, 2023, 2024],
    lastSeenYear: 2024,
    cyclePattern: "Absente en 2025 · retour probable",
    probability2026: 79,
    priorityTier: "vital",
    matchedKeywordsCount: 28,
  },
  {
    id: "sample-avc",
    lessonTitle: "AVC ischémique : fenêtre de thrombolyse et imagerie cérébrale",
    moduleName: "Neurologie",
    timesAppeared: 4,
    yearsAppeared: [2019, 2021, 2023, 2025],
    lastSeenYear: 2025,
    cyclePattern: "Cycle bisannuel observé",
    probability2026: 62,
    priorityTier: "high",
    matchedKeywordsCount: 21,
  },
];

function normalizeTokenText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function Predictions() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { readFile } = useFileReader();

  const [moduleLessons, setModuleLessons] = useState<StoredCourse[]>(() => getSavedCourses());
  const [examArchives, setExamArchives] = useState<ExamArchiveDoc[]>([]);
  const [predictions, setPredictions] = useState<LessonProbabilityItem[]>(
    SAMPLE_ILLUSTRATIVE_PREDICTIONS
  );
  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);
  const [filterMode, setFilterMode] = useState<"vital" | "high" | "all">("all");
  const [daysLeft, setDaysLeft] = useState<number>(10);
  const [isReadingFiles, setIsReadingFiles] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [helpModalOpen, setHelpModalOpen] = useState<boolean>(false);

  // Import réel via useFileReader (PDF, DOCX, PPTX, TXT, images)
  const handleBulkLessonsUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsReadingFiles(true);
    try {
      const added: StoredCourse[] = [];
      for (let idx = 0; idx < files.length; idx++) {
        const file = files[idx];
        const cleanTitle = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
        const res = await readFile(file, { mode: "courses" });
        const text = res.success && res.content ? res.content.trim() : "";
        added.push({
          id: `mod-lesson-${Date.now()}-${idx}`,
          code: "MOD",
          title: cleanTitle,
          subject: "Module Semestriel",
          updatedAt: "Aujourd'hui",
          wordCount: text ? text.split(/\s+/).filter(Boolean).length : 0,
          content: text || cleanTitle,
        });
      }
      setModuleLessons((prev) => [...added, ...prev]);
      toast({
        title: `${added.length} leçon${added.length > 1 ? "s" : ""} ajoutée${added.length > 1 ? "s" : ""}`,
        description: `${moduleLessons.length + added.length} leçons prêtes dans le corpus.`,
      });
    } finally {
      setIsReadingFiles(false);
      e.target.value = "";
    }
  };

  // Import réel des annales (PDF, DOCX, TXT, OCR) avec détection d'année
  const handleBulkExamsArchiveUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsReadingFiles(true);
    try {
      const uploaded: ExamArchiveDoc[] = [];
      for (let idx = 0; idx < files.length; idx++) {
        const file = files[idx];
        const yearMatch = file.name.match(/20(1[89]|2[0-6])/);
        const detectedYear = yearMatch ? Number(yearMatch[0]) : 2025;
        const isSecondSession = /2e|rattrapage|deuxi[eè]me|session\s*2/i.test(file.name);
        const isPartiel = /partiel|[eé]valuation|devoir/i.test(file.name);
        const res = await readFile(file, { mode: "courses" });
        const text = res.success && res.content ? res.content.trim() : file.name;
        uploaded.push({
          id: `arch-${Date.now()}-${idx}`,
          fileName: file.name,
          year: detectedYear,
          sessionType: isSecondSession
            ? "2e Session"
            : isPartiel
            ? "Partiel / Évaluation"
            : "1re Session",
          content: text,
        });
      }
      setExamArchives((prev) => [...uploaded, ...prev]);
      toast({
        title: `${uploaded.length} annale${uploaded.length > 1 ? "s" : ""} importée${uploaded.length > 1 ? "s" : ""}`,
        description: "Cliquez sur « Calculer » pour croiser vos leçons avec ces sujets.",
      });
    } finally {
      setIsReadingFiles(false);
      e.target.value = "";
    }
  };

  // Croisement réel sans fabrication de statistiques fictives
  const handleRunProbabilityEngine = () => {
    if (moduleLessons.length === 0) {
      toast({
        title: "Aucune leçon chargée",
        description: "Importez d'abord les leçons de votre module ou de votre bibliothèque.",
        variant: "destructive",
      });
      return;
    }
    if (examArchives.length === 0) {
      toast({
        title: "Annales requises pour le croisement",
        description:
          "Importez au moins un sujet d'examen passé (PDF, Word ou texte) pour mesurer la fréquence réelle de chaque leçon.",
        variant: "destructive",
      });
      return;
    }

    setIsAnalyzing(true);
    window.setTimeout(() => {
      const normalizedArchives = examArchives.map((exam) => ({
        exam,
        corpus: normalizeTokenText(`${exam.fileName} ${exam.content}`),
      }));
      const distinctYearsCount = Math.max(
        1,
        new Set(examArchives.map((a) => a.year)).size
      );

      const computed: LessonProbabilityItem[] = moduleLessons.map((lesson) => {
        const stopWords = new Set([
          "cours",
          "chapitre",
          "partie",
          "medecine",
          "clinique",
          "prise",
          "charge",
          "diagnostic",
          "traitement",
          "avec",
          "dans",
          "pour",
          "chez",
          "autres",
        ]);
        const titleWords = normalizeTokenText(lesson.title)
          .replace(/[^a-z0-9\s]/g, " ")
          .split(/\s+/)
          .filter((w) => w.length > 3 && !stopWords.has(w));

        const yearsHit = new Set<number>();
        let totalHits = 0;

        for (const { exam, corpus } of normalizedArchives) {
          let fileHits = 0;
          for (const w of titleWords) {
            if (corpus.includes(w)) fileHits++;
          }
          const requiredHits = titleWords.length >= 2 ? Math.min(2, titleWords.length) : 1;
          if (fileHits >= requiredHits) {
            yearsHit.add(exam.year);
            totalHits += fileHits;
          }
        }

        const sortedYears = Array.from(yearsHit).sort((a, b) => a - b);
        const times = sortedYears.length;
        const lastYear = sortedYears.length > 0 ? sortedYears[sortedYears.length - 1] : null;

        let probability = 0;
        if (times > 0) {
          const freqRatio = Math.min(1, times / distinctYearsCount);
          const recencyBonus = lastYear && lastYear >= 2024 ? 12 : 6;
          const densityBonus = Math.min(10, totalHits * 2);
          probability = Math.min(97, Math.max(20, Math.round(freqRatio * 75 + recencyBonus + densityBonus)));
        } else {
          probability = 10;
        }

        const tier: LessonProbabilityItem["priorityTier"] =
          probability >= 75 ? "vital" : probability >= 45 ? "high" : "secondary";

        const cyclePattern =
          times === 0
            ? "Aucune occurrence détectée dans ces annales"
            : times === 1
            ? `1 apparition (${sortedYears[0]})`
            : `${times} apparitions (${sortedYears[0]}–${sortedYears[sortedYears.length - 1]})`;

        return {
          id: `calc-${lesson.id}`,
          sourceCourseId: lesson.id,
          lessonTitle: lesson.title,
          moduleName: lesson.subject || "Module",
          timesAppeared: times,
          yearsAppeared: sortedYears,
          lastSeenYear: lastYear,
          cyclePattern,
          probability2026: probability,
          priorityTier: tier,
          matchedKeywordsCount: totalHits,
        };
      });

      const sorted = computed.sort((a, b) => b.probability2026 - a.probability2026);
      setPredictions(sorted);
      setIsDemoMode(false);
      setIsAnalyzing(false);
      setFilterMode(sorted.some((s) => s.priorityTier === "vital") ? "vital" : "all");

      const vitalCount = sorted.filter((c) => c.priorityTier === "vital").length;
      toast({
        title: "Analyse terminée",
        description: `${sorted.length} leçon(s) croisée(s) avec ${examArchives.length} annale(s) · ${vitalCount} cible(s) prioritaire(s).`,
      });
    }, 280);
  };

  const vitalLessons = useMemo(
    () => predictions.filter((p) => p.priorityTier === "vital"),
    [predictions]
  );

  const displayedPredictions = useMemo(() => {
    if (filterMode === "vital") return vitalLessons;
    if (filterMode === "high") {
      return predictions.filter((p) => p.priorityTier !== "secondary");
    }
    return predictions;
  }, [predictions, vitalLessons, filterMode]);

  const dailyPace = useMemo(() => {
    const targetCount = vitalLessons.length > 0 ? vitalLessons.length : displayedPredictions.length;
    if (targetCount === 0) return 0;
    return Math.max(1, Math.ceil(targetCount / Math.max(1, daysLeft)));
  }, [vitalLessons.length, displayedPredictions.length, daysLeft]);

  const launchTargetedAction = (
    item: LessonProbabilityItem,
    route: "/qcm" | "/summaries/new" | "/flashcards"
  ) => {
    playDragonSound("click");
    recordStudyAction({
      type: "weak_spot_targeted",
      label: item.lessonTitle,
      subjectKey: item.moduleName,
    });
    const matchedCourse = moduleLessons.find(
      (c) =>
        c.id === item.sourceCourseId ||
        c.title.toLowerCase() === item.lessonTitle.toLowerCase()
    );
    const shortcutCourse: StoredCourse = matchedCourse || {
      id: item.id,
      code: "CIBLE",
      title: item.lessonTitle,
      subject: item.moduleName,
      updatedAt: "Priorité Examen",
      wordCount: 300,
      content: `Leçon ciblée (${item.probability2026}% de probabilité d'examen) : ${item.lessonTitle}.`,
    };
    try {
      localStorage.setItem("hippocampus_active_course_shortcut", JSON.stringify(shortcutCourse));
    } catch {
      // ignore
    }
    navigate(
      route === "/summaries/new"
        ? `/summaries/new?courseId=${encodeURIComponent(shortcutCourse.id)}`
        : route
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-20">
      {/* En-tête sobre */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-foreground">
            Ciblage d&apos;examen
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Croisez vos leçons et vos annales pour prioriser les chapitres les plus fréquemment évalués.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setHelpModalOpen(true)}
          className="h-9 rounded-xl text-xs gap-1.5"
        >
          <HelpCircle className="h-3.5 w-3.5 text-primary" />
          <span>Méthode</span>
        </Button>
      </header>

      {/* Poste d'importation : Leçons + Annales + Cadence J-N */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Leçons du module */}
        <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">1. Leçons du programme</h2>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {moduleLessons.length} chargée{moduleLessons.length > 1 ? "s" : ""}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Votre bibliothèque est déjà préchargée. Ajoutez d&apos;autres supports PDF, Word ou PPTX si besoin.
            </p>
          </div>

          <label htmlFor="predictions-lessons-upload" className="cursor-pointer flex flex-col items-center justify-center rounded-xl border border-dashed border-border hover:border-primary bg-background/60 p-4 text-center transition-colors">
            {isReadingFiles ? (
              <Loader2 className="h-4 w-4 text-primary animate-spin mb-1" />
            ) : (
              <BookOpen className="h-4 w-4 text-primary mb-1" />
            )}
            <span className="text-xs font-semibold text-foreground">Ajouter des leçons</span>
            <span className="text-[11px] text-muted-foreground mt-0.5">PDF, DOCX, PPTX, TXT</span>
            <input
              id="predictions-lessons-upload"
              name="lessonsFiles"
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md"
              onChange={handleBulkLessonsUpload}
              className="hidden"
            />
          </label>
        </div>

        {/* Annales */}
        <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">2. Annales & sujets passés</h2>
              <span className="font-mono text-xs text-primary font-semibold tabular-nums">
                {examArchives.length} importée{examArchives.length > 1 ? "s" : ""}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Importez vos sujets d&apos;examens (2018–2026) pour mesurer les occurrences réelles.
            </p>
          </div>

          <div className="space-y-2.5">
            <label htmlFor="predictions-annales-upload" className="cursor-pointer flex flex-col items-center justify-center rounded-xl border border-dashed border-primary/40 hover:border-primary bg-primary/5 p-4 text-center transition-colors">
              {isReadingFiles ? (
                <Loader2 className="h-4 w-4 text-primary animate-spin mb-1" />
              ) : (
                <FileUp className="h-4 w-4 text-primary mb-1" />
              )}
              <span className="text-xs font-semibold text-foreground">Importer des annales</span>
              <span className="text-[11px] text-muted-foreground mt-0.5">
                Extraction complète PDF, Word, texte
              </span>
              <input
                id="predictions-annales-upload"
                name="annalesFiles"
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg"
                onChange={handleBulkExamsArchiveUpload}
                className="hidden"
              />
            </label>

            {examArchives.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                {examArchives.map((arch) => (
                  <span
                    key={arch.id}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-foreground max-w-full"
                  >
                    <span className="truncate max-w-[140px]">{arch.fileName}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{arch.year}</span>
                    <button
                      type="button"
                      aria-label={`Retirer ${arch.fileName}`}
                      onClick={() =>
                        setExamArchives((prev) => prev.filter((a) => a.id !== arch.id))
                      }
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Cadence & Calcul */}
        <div className="lg:col-span-2 rounded-2xl border border-border/80 bg-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Échéance</span>
            <div className="font-mono text-2xl font-semibold text-primary tabular-nums">
              J−{daysLeft}
            </div>
            <input
              id="predictions-days-left"
              name="daysLeft"
              type="range"
              min={2}
              max={30}
              value={daysLeft}
              aria-label="Jours restants avant l'examen"
              onChange={(e) => setDaysLeft(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
            <p className="text-[11px] text-muted-foreground tabular-nums">
              Rythme cible : <strong className="text-foreground">{dailyPace}</strong> leçon
              {dailyPace > 1 ? "s" : ""}/j
            </p>
          </div>

          <Button
            type="button"
            onClick={handleRunProbabilityEngine}
            disabled={isAnalyzing || isReadingFiles}
            className="w-full h-10 rounded-xl text-xs font-semibold gap-1.5"
          >
            {isAnalyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Calculator className="h-3.5 w-3.5" />
            )}
            <span>{isAnalyzing ? "Calcul…" : "Calculer"}</span>
          </Button>
        </div>
      </section>

      {/* Matrice de ciblage */}
      <section className="rounded-2xl border border-border/80 bg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-base font-semibold text-foreground">
                Priorités de révision ({displayedPredictions.length}/{predictions.length})
              </h2>
              {isDemoMode && (
                <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  Exemple illustratif — importez vos annales pour calculer sur vos cours
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {vitalLessons.length} leçon{vitalLessons.length > 1 ? "s" : ""} prioritaire
              {vitalLessons.length > 1 ? "s" : ""} ≥ 75 % · Plan J−{daysLeft} : {dailyPace} leçon
              {dailyPace > 1 ? "s" : ""}/jour
            </p>
          </div>

          <div className="inline-flex items-center rounded-xl border border-border bg-secondary/60 p-1">
            {[
              { id: "vital" as const, label: `Prioritaires (${vitalLessons.length})` },
              {
                id: "high" as const,
                label: `Élevées (${predictions.filter((p) => p.priorityTier !== "secondary").length})`,
              },
              { id: "all" as const, label: `Toutes (${predictions.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap",
                  filterMode === tab.id
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {displayedPredictions.length === 0 ? (
          <div className="p-10 text-center text-xs text-muted-foreground">
            Aucune leçon dans cette tranche de probabilité. Passez sur « Toutes » pour voir l&apos;ensemble du classement.
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {displayedPredictions.map((item, idx) => (
              <div
                key={item.id}
                className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-secondary/25 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-muted-foreground tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="font-medium text-primary">{item.moduleName}</span>
                    <span className="text-muted-foreground">· {item.cyclePattern}</span>
                  </div>
                  <h3 className="text-sm sm:text-[15px] font-semibold text-foreground leading-snug">
                    {item.lessonTitle}
                  </h3>
                  {/* Sparkline sobre 8 années (2018-2025) */}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    {EXAM_YEARS.map((yr) => {
                      const hit = item.yearsAppeared.includes(yr);
                      return (
                        <span
                          key={yr}
                          title={`${yr} : ${hit ? "présent" : "non observé"}`}
                          className={cn(
                            "rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums",
                            hit
                              ? "bg-primary/15 text-primary font-semibold"
                              : "bg-secondary/60 text-muted-foreground/60"
                          )}
                        >
                          {String(yr).slice(2)}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
                  <span
                    className={cn(
                      "font-mono text-xl font-bold tabular-nums",
                      item.probability2026 >= 75 ? "text-primary" : "text-foreground"
                    )}
                  >
                    {item.probability2026}%
                  </span>

                  <div className="grid grid-cols-3 gap-1.5 w-full sm:w-auto sm:flex sm:items-center">
                    <button
                      type="button"
                      onClick={() => launchTargetedAction(item, "/summaries/new")}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-background hover:border-primary hover:text-primary px-2.5 py-2 sm:py-1.5 text-xs font-medium text-foreground transition-colors"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Résumer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => launchTargetedAction(item, "/qcm")}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary/10 hover:bg-primary hover:text-primary-foreground px-2.5 py-2 sm:py-1.5 text-xs font-semibold text-primary transition-colors"
                    >
                      <CheckSquare className="h-3.5 w-3.5" />
                      <span>QCM</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => launchTargetedAction(item, "/flashcards")}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-background hover:border-primary hover:text-primary px-2.5 py-2 sm:py-1.5 text-xs font-medium text-foreground transition-colors"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>Fiches</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Dialog open={helpModalOpen} onOpenChange={setHelpModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-semibold">
              Comment fonctionne le ciblage ?
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Le moteur croise les notions clés de chaque leçon avec le texte intégral extrait de vos annales (PDF, Word ou texte) afin de mesurer leur fréquence d&apos;apparition réelle par session, sans inventer de statistiques.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end pt-2">
            <Button size="sm" onClick={() => setHelpModalOpen(false)} className="rounded-xl text-xs">
              Compris
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
