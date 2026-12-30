import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Swords,
  Clock,
  Trophy,
  CheckCircle2,
  XCircle,
  User,
  Shield,
  Flame,
  Copy,
  Check,
  ArrowRight,
  BookOpen,
  LogOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useDuel, type DuelQuestion } from "@/hooks/useDuel";
import { getStoredUserStats, recordStudyAction } from "@/hooks/useGamification";
import {
  DuelLiveMomentumHud,
  emitDuelArenaVerdict,
} from "@/components/duel/DuelArenaChoreography";
import { getSavedStudentProfile } from "@/lib/studentProfile";
import { playDragonSound } from "@/lib/dragonAudio";
import { useHideMobileBottomNav } from "@/contexts/MobileChromeContext";
import { cn } from "@/lib/utils";

const DuelGame = () => {
  const { duelId } = useParams<{ duelId: string }>();
  const navigate = useNavigate();
  const {
    duel,
    myAnswers,
    opponentAnswers,
    isCreator,
    hasAnsweredCurrent,
    opponentAnsweredCurrent,
    submitAnswer,
    advanceQuestion,
    cancelDuel,
  } = useDuel(duelId);

  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [questionStartTime, setQuestionStartTime] = useState<number>(Date.now());
  const [countdown, setCountdown] = useState<number | null>(null);
  const [comboCount, setComboCount] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [notFoundTimedOut, setNotFoundTimedOut] = useState(false);
  const [canForceAdvance, setCanForceAdvance] = useState(false);
  const defaultDuelDuration = getSavedStudentProfile().defaultDuelTimer || 15;
  useHideMobileBottomNav(duel?.status === "active");
  const [timeLeft, setTimeLeft] = useState<number>(defaultDuelDuration);
  const xpAwardedRef = useRef<boolean>(false);

  // Fallback si l'ID de duel est introuvable ou expiré
  useEffect(() => {
    if (duel) {
      setNotFoundTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setNotFoundTimedOut(true), 5000);
    return () => clearTimeout(timer);
  }, [duel, duelId]);

  const duelStatus = duel?.status;
  const duelQuestionIndex = duel?.current_question_index;

  // Réinitialisation à chaque nouvelle question
  useEffect(() => {
    if (duelStatus !== "active") return;
    setQuestionStartTime(Date.now());
    setSelectedAnswer(null);
    setShowResult(false);
    setCanForceAdvance(false);
    setTimeLeft(defaultDuelDuration);
  }, [duelQuestionIndex, duelStatus, defaultDuelDuration]);

  // Décompte par question
  useEffect(() => {
    if (!duel || duel.status !== "active" || countdown !== null || showResult) return;
    if (hasAnsweredCurrent) return;

    if (timeLeft <= 0) {
      submitAnswer(
        duel.current_question_index,
        "Temps écoulé",
        false,
        defaultDuelDuration * 1000
      ).catch(console.error);
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [duel, countdown, showResult, hasAnsweredCurrent, timeLeft, submitAnswer, defaultDuelDuration]);

  // Passage automatique quand les deux joueurs ont répondu (avec nettoyage propre + sécurité anti-blocage)
  useEffect(() => {
    if (!duel || duel.status !== "active") return;
    if (!hasAnsweredCurrent || !opponentAnsweredCurrent) return;

    setShowResult(true);
    playDragonSound("clash");

    const advanceTimer = setTimeout(() => {
      if (isCreator) {
        advanceQuestion();
      }
    }, 2800);

    const safetyTimer = setTimeout(() => {
      setCanForceAdvance(true);
    }, 6000);

    return () => {
      clearTimeout(advanceTimer);
      clearTimeout(safetyTimer);
    };
  }, [hasAnsweredCurrent, opponentAnsweredCurrent, duel, advanceQuestion, isCreator]);

  // Compte à rebours d'ouverture
  useEffect(() => {
    if (duelStatus !== "active") return;
    setCountdown(3);
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(interval);
          return null;
        }
        playDragonSound("tap");
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [duelStatus]);

  // Attribution XP protégée contre le rechargement de page
  useEffect(() => {
    if (!duel || duel.status !== "completed" || xpAwardedRef.current) return;
    const storageKey = `dawjang_duel_xp_${duel.id}`;
    try {
      if (sessionStorage.getItem(storageKey)) {
        xpAwardedRef.current = true;
        return;
      }
      sessionStorage.setItem(storageKey, "1");
    } catch {
      // sessionStorage unavailable
    }

    xpAwardedRef.current = true;
    const myScore = isCreator ? duel.creator_score : duel.opponent_score;
    const theirScore = isCreator ? duel.opponent_score : duel.creator_score;
    const won = myScore > theirScore;
    const preStats = getStoredUserStats();

    emitDuelArenaVerdict({
      myScore,
      opponentScore: theirScore,
      opponentName: "Confrère",
      level: preStats.level || 1,
      rankTitle: preStats.rankTitle || "Auditeur Libre",
      xpDelta: won ? 95 : 35,
    });
    recordStudyAction({
      type: "duel_complete",
      won,
      deferVerdictToPage: true,
    });
  }, [duel, isCreator]);

  const handleCopyInviteCode = () => {
    if (!duel?.invite_code) return;
    navigator.clipboard?.writeText(duel.invite_code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCancelWaiting = async () => {
    if (duel?.id && isCreator) {
      await cancelDuel(duel.id);
    }
    navigate("/duels");
  };

  // Chargement ou duel introuvable
  if (!duel) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-border bg-card shadow-sm rounded-2xl p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 border border-primary/20 text-primary">
            <Swords className="h-7 w-7" />
          </div>
          {notFoundTimedOut ? (
            <>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-semibold text-foreground">
                  Session introuvable ou expirée
                </h2>
                <p className="text-sm text-muted-foreground">
                  Ce duel n'existe plus ou vous n'avez pas l'autorisation d'y accéder.
                </p>
              </div>
              <Button onClick={() => navigate("/duels")} className="w-full">
                Retour aux duels
              </Button>
            </>
          ) : (
            <div className="space-y-2">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Connexion à la salle…
              </h2>
              <p className="text-xs text-muted-foreground">
                Synchronisation de la session en cours
              </p>
            </div>
          )}
        </Card>
      </div>
    );
  }

  // Salle d'attente
  if (duel.status === "waiting") {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-border bg-card shadow-sm rounded-2xl p-8 text-center space-y-6">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 border border-primary/25 text-primary">
            <Swords className="h-8 w-8" />
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-foreground">
              En attente d'un adversaire
            </h2>
            <p className="text-sm text-muted-foreground">
              Partagez ce code à votre camarade pour démarrer le duel en direct.
            </p>
          </div>

          <div className="flex items-center justify-center gap-2">
            <span className="font-mono text-2xl font-bold tracking-widest text-foreground bg-secondary/50 px-5 py-2.5 rounded-xl border border-border select-all">
              {duel.invite_code}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleCopyInviteCode}
              aria-label="Copier le code de salle"
              className="h-12 w-12 rounded-xl"
            >
              {copiedCode ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>

          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-primary" />
            <span>Salle ouverte · {duel.question_count} questions prêtes</span>
          </div>

          <div className="pt-2 border-t border-border/70">
            <Button
              type="button"
              variant="ghost"
              onClick={handleCancelWaiting}
              className="w-full text-muted-foreground hover:text-destructive"
            >
              <LogOut className="h-4 w-4 mr-1.5" />
              {isCreator ? "Annuler le duel" : "Quitter la salle"}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // Erreur : aucune question
  if (duel.status === "active" && (!duel.questions || duel.questions.length === 0)) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-border bg-card shadow-sm rounded-2xl p-8 text-center space-y-5">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-destructive/10 border border-destructive/20 flex items-center justify-center text-destructive">
            <Swords className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Aucune question chargée
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Le QCM source est vide ou incompatible avec l'arène multijoueur.
            </p>
          </div>
          <Button onClick={() => navigate("/duels")} className="w-full">
            Retour aux duels
          </Button>
        </Card>
      </div>
    );
  }

  // Compte à rebours d'entrée
  if (countdown !== null) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <motion.div
          key={countdown}
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 1.3, opacity: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 18 }}
          className="flex flex-col items-center justify-center gap-4 text-center"
        >
          <div className="font-mono text-7xl font-bold text-primary tabular-nums select-none">
            {countdown}
          </div>
          <p className="text-sm font-medium text-muted-foreground">
            Préparez votre réponse…
          </p>
        </motion.div>
      </div>
    );
  }

  // Match terminé
  if (duel.status === "completed") {
    const myScore = isCreator ? duel.creator_score : duel.opponent_score;
    const theirScore = isCreator ? duel.opponent_score : duel.creator_score;
    const myCorrect = myAnswers.filter((a) => a.is_correct).length;
    const theirCorrect = opponentAnswers.filter((a) => a.is_correct).length;
    const won = myScore > theirScore;
    const tied = myScore === theirScore;

    return (
      <div className="min-h-[75vh] p-4 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="max-w-md w-full"
        >
          <Card className="bg-card border-border shadow-sm rounded-2xl overflow-hidden">
            <CardContent className="p-8 text-center space-y-6">
              <div className="h-16 w-16 mx-auto rounded-2xl bg-primary/10 border border-primary/25 flex items-center justify-center text-primary">
                <Trophy className="h-8 w-8" />
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-2xl font-semibold text-foreground tracking-tight">
                  {won
                    ? "Victoire en arène"
                    : tied
                    ? "Égalité parfaite"
                    : "Fin d'affrontement"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {won
                    ? "Précision et sang-froid confirmés."
                    : "Bel affrontement clinique — prêt pour la revanche ?"}
                </p>
              </div>

              <div className="py-3 border-y border-border/70">
                <div className="inline-flex items-center gap-1.5 bg-primary/10 border border-primary/20 text-primary font-semibold px-3.5 py-1 rounded-full text-sm">
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  <span>{won ? "+95 XP · Victoire" : "+35 XP · Participation"}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div
                  className={cn(
                    "p-4 rounded-xl border",
                    won || tied
                      ? "bg-emerald-500/10 border-emerald-500/30"
                      : "bg-secondary/35 border-border"
                  )}
                >
                  <div className="flex items-center justify-center gap-1.5 mb-1">
                    <Shield className="h-4 w-4 text-primary" />
                    <span className="text-xs font-semibold text-muted-foreground">Vous</span>
                  </div>
                  <p className="text-3xl font-bold text-foreground font-mono tabular-nums">
                    {myScore}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                    {myCorrect}/{duel.question_count} exactes
                  </p>
                </div>

                <div
                  className={cn(
                    "p-4 rounded-xl border",
                    !won && !tied
                      ? "bg-destructive/10 border-destructive/30"
                      : "bg-secondary/35 border-border"
                  )}
                >
                  <div className="flex items-center justify-center gap-1.5 mb-1">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <span className="text-xs font-semibold text-muted-foreground">
                      Adversaire
                    </span>
                  </div>
                  <p className="text-3xl font-bold text-foreground font-mono tabular-nums">
                    {theirScore}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                    {theirCorrect}/{duel.question_count} exactes
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <Button onClick={() => navigate("/duels")} className="h-11 rounded-xl font-semibold">
                  Nouveau duel
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate("/dashboard")}
                  className="h-11 rounded-xl font-medium"
                >
                  Tableau de bord
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  // Question active
  const currentQuestion = duel.questions[duel.current_question_index] as
    | DuelQuestion
    | undefined;

  if (!currentQuestion) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-border">
          <CardContent className="p-6 text-center space-y-4">
            <Swords className="h-10 w-10 mx-auto text-muted-foreground" />
            <p className="font-display text-lg font-semibold text-foreground">
              Question introuvable
            </p>
            <p className="text-sm text-muted-foreground">
              Impossible de charger la manche {duel.current_question_index + 1} sur{" "}
              {duel.questions?.length ?? 0}.
            </p>
            <Button onClick={() => navigate("/duels")} className="w-full">
              Retour aux duels
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleAnswer = async (option: string) => {
    if (hasAnsweredCurrent || selectedAnswer) return;
    setSelectedAnswer(option);
    const timeTaken = Date.now() - questionStartTime;
    const isCorrect = option === currentQuestion.correct_answer;

    if (isCorrect) {
      playDragonSound("xp");
      setComboCount((prev) => prev + 1);
    } else {
      playDragonSound("skeptical");
      setComboCount(0);
    }

    await submitAnswer(duel.current_question_index, option, isCorrect, timeTaken);
  };

  const progress = ((duel.current_question_index + 1) / Math.max(1, duel.question_count)) * 100;
  const myScoreVal = isCreator ? duel.creator_score : duel.opponent_score;
  const opponentScoreVal = isCreator ? duel.opponent_score : duel.creator_score;

  return (
    <div className="min-h-[80vh] p-4 sm:p-6 flex flex-col justify-center">
      <div className="max-w-3xl mx-auto w-full space-y-5">
        <div className="flex items-center justify-between">
          <Badge variant="secondary" className="font-mono text-xs tabular-nums">
            Question {duel.current_question_index + 1} / {duel.question_count}
          </Badge>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => navigate("/duels")}
            className="text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-4 w-4 mr-1.5" />
            Quitter
          </Button>
        </div>

        {/* HUD unifié de momentum */}
        <DuelLiveMomentumHud
          myScore={myScoreVal}
          opponentScore={opponentScoreVal}
          comboCount={comboCount}
          timeLeft={timeLeft}
          level={getStoredUserStats().level || 1}
        />

        {/* Carte Question */}
        <AnimatePresence mode="wait">
          <motion.div
            key={duel.current_question_index}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            <Card className="bg-card border-border shadow-sm rounded-2xl overflow-hidden">
              <div className="h-1.5 w-full bg-secondary">
                <div
                  className="h-full bg-primary transition-[width] duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <CardContent className="p-4 sm:p-7 space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums",
                      timeLeft <= 5 ? "text-destructive" : "text-muted-foreground"
                    )}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {timeLeft}s restantes
                  </span>

                  {comboCount >= 2 && (
                    <span className="inline-flex items-center gap-1 bg-amber-500/10 text-amber-700 dark:text-amber-400 px-2.5 py-0.5 rounded-full border border-amber-500/25 text-xs font-semibold">
                      <Flame className="h-3.5 w-3.5" />
                      Série ×{comboCount}
                    </span>
                  )}
                </div>

                <h2 className="font-display font-semibold text-foreground leading-snug text-lg sm:text-xl">
                  {currentQuestion.question}
                </h2>

                <div className="grid gap-2.5">
                  {currentQuestion.options.map((option, idx) => {
                    const letter = String.fromCharCode(65 + idx);
                    const isSelected = selectedAnswer === option;
                    const isCorrect = option === currentQuestion.correct_answer;
                    const showFeedback = hasAnsweredCurrent;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAnswer(option)}
                        disabled={hasAnsweredCurrent}
                        className={cn(
                          "w-full text-left p-3.5 sm:p-4 rounded-xl border text-sm font-medium flex items-center justify-between transition-colors duration-150 disabled:cursor-default",
                          showFeedback && isCorrect
                            ? "border-emerald-500 bg-emerald-500/10 text-foreground"
                            : showFeedback && isSelected && !isCorrect
                            ? "border-destructive bg-destructive/10 text-foreground"
                            : isSelected
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-background/60 hover:border-primary/60 hover:bg-secondary/40 text-foreground"
                        )}
                      >
                        <div className="flex items-start gap-3.5 pr-2">
                          <span
                            className={cn(
                              "shrink-0 h-7 w-7 rounded-lg flex items-center justify-center font-mono text-xs font-bold",
                              showFeedback && isCorrect
                                ? "bg-emerald-600 text-white"
                                : showFeedback && isSelected && !isCorrect
                                ? "bg-destructive text-destructive-foreground"
                                : isSelected
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-muted-foreground"
                            )}
                          >
                            {showFeedback && isCorrect ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : showFeedback && isSelected && !isCorrect ? (
                              <XCircle className="h-4 w-4" />
                            ) : (
                              letter
                            )}
                          </span>
                          <span className="pt-0.5 leading-relaxed">{option}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {hasAnsweredCurrent && !opponentAnsweredCurrent && (
                  <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground pt-3 border-t border-border/60">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Réponse envoyée. En attente de votre confrère…</span>
                  </div>
                )}

                {showResult && currentQuestion.explanation && (
                  <div className="p-4 rounded-xl bg-secondary/40 border border-border text-sm text-foreground leading-relaxed">
                    <div className="flex items-center gap-1.5 text-primary font-semibold mb-1 text-xs">
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Explication</span>
                    </div>
                    {currentQuestion.explanation}
                  </div>
                )}

                {canForceAdvance && (
                  <div className="pt-2 flex justify-end">
                    <Button type="button" size="sm" onClick={() => advanceQuestion()}>
                      Question suivante
                      <ArrowRight className="h-4 w-4 ml-1.5" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default DuelGame;
