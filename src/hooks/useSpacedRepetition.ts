// src/hooks/useSpacedRepetition.ts
// Hook FSRS-6 unifié (Supabase + IndexedDB offline) pour le tableau de bord, l'agenda et les prévisions 7 jours.

import { useState, useEffect, useCallback } from "react";
import { scheduleReview, type SrsRating } from "@/lib/flashcards/fsrs";
import {
  loadLocalFlashcards,
  subscribeFlashcardsUpdated,
  syncFlashcardsWithCloud,
  upsertFlashcards,
} from "@/lib/flashcards/store";
import { getSavedStudentProfile } from "@/lib/studentProfile";
import type { RemFlashcardV3 } from "@/lib/flashcards/types";

export interface ReviewCard {
  id: string;
  question: string;
  answer: string;
  course_id: string;
  courseName: string;
  remPath: string[];
  stability: number;
  difficulty: number;
  interval: number;
  repetitions: number;
  next_review: string;
  card: RemFlashcardV3;
}

export interface ReviewStats {
  dueToday: number;
  dueTomorrow: number;
  totalCards: number;
  masteredCards: number;
  streakDays: number;
}

export interface DailyForecast {
  date: string;
  label: string;
  count: number;
}

export interface ScheduledReviewItem {
  id: string;
  question: string;
  courseName: string;
  interval: number;
  repetitions: number;
  next_review: string;
}

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toReviewCard(c: RemFlashcardV3): ReviewCard {
  return {
    id: c.id,
    question: c.content.front,
    answer: c.content.backSummary,
    course_id: c.courseId,
    courseName: c.lessonTitle,
    remPath: c.anchor.remPath,
    stability: c.fsrs.stability,
    difficulty: c.fsrs.difficulty,
    interval: c.intervalDays,
    repetitions: c.repetitionCount,
    next_review: new Date(c.fsrs.dueAt).toISOString(),
    card: c,
  };
}

export function useSpacedRepetition() {
  const [allCards, setAllCards] = useState<RemFlashcardV3[]>([]);
  const [dueCards, setDueCards] = useState<ReviewCard[]>([]);
  const [allScheduledCards, setAllScheduledCards] = useState<ScheduledReviewItem[]>([]);
  const [stats, setStats] = useState<ReviewStats>({
    dueToday: 0,
    dueTomorrow: 0,
    totalCards: 0,
    masteredCards: 0,
    streakDays: 0,
  });
  const [forecast, setForecast] = useState<DailyForecast[]>([]);
  const [loading, setLoading] = useState(true);

  const computeFromCards = useCallback((cards: RemFlashcardV3[]) => {
    const active = cards.filter((c) => !c.deletedAt);
    setAllCards(active);

    const now = Date.now();
    const due = active
      .filter((c) => c.fsrs.phase !== "new" && c.fsrs.dueAt <= now)
      .sort((a, b) => a.fsrs.dueAt - b.fsrs.dueAt);

    setDueCards(due.map(toReviewCard));

    const scheduled: ScheduledReviewItem[] = active.map((c) => ({
      id: c.id,
      question: c.content.front,
      courseName: c.lessonTitle,
      interval: c.intervalDays,
      repetitions: c.repetitionCount,
      next_review: new Date(c.fsrs.dueAt).toISOString(),
    }));
    setAllScheduledCards(scheduled);

    const tomorrowStart = new Date();
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    tomorrowStart.setHours(0, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrowStart);
    tomorrowEnd.setHours(23, 59, 59, 999);

    const dueTomorrow = active.filter(
      (c) =>
        c.fsrs.phase !== "new" &&
        c.fsrs.dueAt >= tomorrowStart.getTime() &&
        c.fsrs.dueAt <= tomorrowEnd.getTime()
    ).length;

    setStats({
      dueToday: due.length,
      dueTomorrow,
      totalCards: active.length,
      masteredCards: active.filter((c) => c.status === "mastered").length,
      streakDays: 0,
    });

    const forecastData: DailyForecast[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const dayStart = new Date(d);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(d);
      dayEnd.setHours(23, 59, 59, 999);

      const count = active.filter((c) => {
        if (c.fsrs.phase === "new") return false;
        const ts = c.fsrs.dueAt;
        return i === 0 ? ts <= dayEnd.getTime() : ts >= dayStart.getTime() && ts <= dayEnd.getTime();
      }).length;

      forecastData.push({
        date: toLocalDateKey(d),
        label:
          i === 0
            ? "Aujourd'hui"
            : i === 1
            ? "Demain"
            : d.toLocaleDateString("fr-FR", { weekday: "short" }),
        count,
      });
    }
    setForecast(forecastData);
  }, []);

  const refreshCards = useCallback(async () => {
    try {
      const local = await loadLocalFlashcards();
      computeFromCards(local);
      setLoading(false);

      const synced = await syncFlashcardsWithCloud();
      computeFromCards(synced);
    } catch (err) {
      console.error("[useSpacedRepetition] refresh error:", err);
      setLoading(false);
    }
  }, [computeFromCards]);

  useEffect(() => {
    refreshCards();
    return subscribeFlashcardsUpdated(() => {
      loadLocalFlashcards().then(computeFromCards).catch(() => {});
    });
  }, [refreshCards, computeFromCards]);

  const reviewCard = useCallback(
    async (cardId: string, ratingOrSm2Quality: number) => {
      const target = allCards.find((c) => c.id === cardId);
      if (!target) return false;

      const fsrsRating: SrsRating =
        ratingOrSm2Quality <= 1
          ? 1
          : ratingOrSm2Quality === 2
          ? 2
          : ratingOrSm2Quality === 3
          ? 3
          : 4;

      const profile = getSavedStudentProfile();
      const retention = Math.min(0.97, Math.max(0.7, (profile.targetRetention || 90) / 100));

      const updated: RemFlashcardV3 = {
        ...target,
        fsrs: scheduleReview(target.fsrs, fsrsRating, {
          now: Date.now(),
          retention,
          enableFuzz: true,
        }),
      };

      const nextAll = await upsertFlashcards([updated], allCards);
      computeFromCards(nextAll);
      return true;
    },
    [allCards, computeFromCards]
  );

  return {
    allCards,
    dueCards,
    allScheduledCards,
    stats,
    forecast,
    loading,
    reviewCard,
    refreshCards,
  };
}
