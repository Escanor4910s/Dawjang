// src/components/gamification/Leaderboard.tsx
// Classement honnête sans pairs fictifs codés en dur :
// Affiche la progression réelle de l'étudiant + état sobre d'ouverture du classement hebdomadaire.

import React, { useEffect, useState } from "react";
import { Clock, Flame, Trophy } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useGamification } from "@/hooks/useGamification";
import { cn } from "@/lib/utils";

export function Leaderboard({ className }: { className?: string }) {
  const { stats, level, rankTitle, streakDays } = useGamification();
  const [displayName, setDisplayName] = useState<string>("Vous");

  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!mounted || !user) return;
      const name =
        user.user_metadata?.full_name ||
        user.email?.split("@")[0] ||
        "Vous";
      setDisplayName(name);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const accuracyPct =
    stats.metrics.qcmSolved > 0
      ? Math.round((stats.metrics.qcmCorrect / stats.metrics.qcmSolved) * 100)
      : null;

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="border-b border-border/70 pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-[15px]">
            <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
            Classement Inter-Facultés
          </CardTitle>
          <span className="font-mono text-[11px] text-muted-foreground">
            Hebdomadaire
          </span>
        </div>
        <CardDescription>
          Indice calculé sur vos XP méritocratiques réels et votre précision aux
          QCM.
        </CardDescription>
      </CardHeader>

      <CardContent className="divide-y divide-border/60 p-0">
        {/* Entrée réelle de l'étudiant connecté */}
        <div className="flex items-center justify-between gap-3 bg-primary/[0.06] px-5 py-3.5 text-[13px]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-semibold text-foreground">
                {displayName}
              </span>
              <span className="rounded-md border border-primary/30 bg-primary/10 px-1.5 py-[1px] font-mono text-[10px] font-bold text-primary tabular-nums">
                LV.{level}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span>{rankTitle}</span>
              <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                <Flame className="h-3 w-3 text-primary" aria-hidden="true" />
                {streakDays} j
              </span>
            </div>
          </div>

          <div className="shrink-0 text-right font-mono tabular-nums">
            <span className="block font-semibold text-foreground">
              {stats.totalXp.toLocaleString("fr-FR")} XP
            </span>
            <span className="text-[11px] text-primary">
              {accuracyPct !== null ? `${accuracyPct}% précision` : "Session active"}
            </span>
          </div>
        </div>

        {/* État transparent d'ouverture du classement inter-facultés */}
        <div className="flex items-start gap-3 px-5 py-4 text-[12px] text-muted-foreground">
          <Clock
            className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/80"
            aria-hidden="true"
          />
          <div className="space-y-0.5 leading-relaxed">
            <p className="font-medium text-foreground">
              Classement hebdomadaire en cours d'ouverture
            </p>
            <p>
              Votre score réel est enregistré dès aujourd'hui. Les promotions
              inter-facultés apparaîtront automatiquement dès la synchronisation
              de la cohorte.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default Leaderboard;
