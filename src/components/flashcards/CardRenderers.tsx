// src/components/flashcards/CardRenderers.tsx
import React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RemCardKind, RemFlashcardV3, RemListItem } from "@/lib/flashcards/types";

export const KIND_LABELS: Record<RemCardKind, string> = {
  concept: "Concept",
  descriptor: "Descripteur",
  multi_set: "Ensemble",
  multi_list: "Séquence",
  cloze: "Repère",
  qa: "Question",
  qcm_error: "Erreur QCM",
  cloze_type: "Saisie à trous",
  versus_match: "Duel A vs B",
  token_builder: "Assemblage",
  triage_binary: "Triage rapide",
  causal_chain: "Chaîne causale",
  micro_case: "Micro-vignette",
  match_pairs: "Connexion Éclair",
  spot_the_error: "Chasse à l'Erreur",
  clue_ladder: "Déduction 3 Indices",
};

export interface ParsedVersoSubItem {
  marker?: string;
  text: string;
}

export interface ParsedVersoItem {
  id: string;
  marker?: string;
  text: string;
  subItems: ParsedVersoSubItem[];
  sourceItemId?: string;
}

export interface StructuredVerso {
  leadSummary: string;
  items: ParsedVersoItem[];
}

function splitInlineMarker(raw: string): { marker?: string; text: string } {
  const cleaned = raw.trim();
  const m = cleaned.match(/^(\d+[.)]|[A-Z]\)|[IVX]+\.|[-•—*])\s+(.+)$/);
  if (m) {
    return {
      marker: m[1] === "*" || m[1] === "-" ? "•" : m[1],
      text: m[2].trim(),
    };
  }
  return { text: cleaned };
}

/**
 * Structure un verso de flashcard en phrase d'attaque + items aérés + sous-puces indentées.
 * Compatible à la fois avec `backItems[].subItems` (v4) et les textes multi-lignes hérités.
 */
export function parseStructuredVerso(
  backSummary: string,
  backItems: RemListItem[] = []
): StructuredVerso {
  const summaryClean = (backSummary || "").replace(/\r\n?/g, "\n").trim();

  if (Array.isArray(backItems) && backItems.length > 0) {
    const items: ParsedVersoItem[] = backItems
      .filter((it) => Boolean(it?.text?.trim()))
      .map((it, idx) => {
        const parsedMain = splitInlineMarker(it.text);
        const subItems: ParsedVersoSubItem[] = (it.subItems || [])
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => splitInlineMarker(s));

        return {
          id: it.id || `verso-${idx + 1}`,
          sourceItemId: it.id,
          marker: parsedMain.marker,
          text: parsedMain.text,
          subItems,
        };
      });
    return { leadSummary: summaryClean, items };
  }

  // Fallback intelligent pour les cartes dont backSummary contient des puces/étapes
  const lines = summaryClean
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length <= 1) {
    // Déplie un verso compact numéroté inline ("Titre : 1. ... 2. ... 2.1 ... 2.2 ...")
    const topMatches = Array.from(summaryClean.matchAll(/(?:^|\s)(\d+)\.\s+(?=\S)/g)).filter(
      (m) => {
        const idx = m.index ?? 0;
        const prefix = summaryClean.slice(0, idx);
        // Ignore les marqueurs précédés d'un point décimal ou numérotation composée
        return !/\d\.$/.test(prefix);
      }
    );

    if (topMatches.length >= 2) {
      const firstMatch = topMatches[0];
      const firstStart = firstMatch.index ?? 0;
      const leadSummary = summaryClean
        .slice(0, firstStart)
        .replace(/[:;—-]\s*$/, "")
        .trim();

      const inlineItems: ParsedVersoItem[] = topMatches.map((m, idx) => {
        const start = (m.index ?? 0) + m[0].length;
        const end = idx + 1 < topMatches.length ? topMatches[idx + 1].index ?? summaryClean.length : summaryClean.length;
        const body = summaryClean.slice(start, end).trim();
        const subMatches = Array.from(body.matchAll(/(?:^|\s)(\d+\.\d+)\s+(?=\S)/g));

        if (subMatches.length === 0) {
          return {
            id: `parsed-${idx + 1}`,
            marker: `${m[1]}.`,
            text: body,
            subItems: [],
          };
        }

        const mainText = body.slice(0, subMatches[0].index ?? 0).trim();
        const subItems: ParsedVersoSubItem[] = subMatches.map((sm, sIdx) => {
          const sStart = (sm.index ?? 0) + sm[0].length;
          const sEnd =
            sIdx + 1 < subMatches.length ? subMatches[sIdx + 1].index ?? body.length : body.length;
          return {
            marker: sm[1],
            text: body.slice(sStart, sEnd).trim(),
          };
        });

        return {
          id: `parsed-${idx + 1}`,
          marker: `${m[1]}.`,
          text: mainText,
          subItems,
        };
      });

      return { leadSummary, items: inlineItems };
    }

    return { leadSummary: summaryClean, items: [] };
  }

  const leadParts: string[] = [];
  const items: ParsedVersoItem[] = [];

  for (const rawLine of lines) {
    const isIndentedSub = /^\s{2,}[-•—*]\s+/.test(rawLine);
    const trimmed = rawLine.trim();
    const isListLine = /^(\d+[.)]|[-•—*])\s+/.test(trimmed);

    if (isIndentedSub && items.length > 0) {
      items[items.length - 1].subItems.push(splitInlineMarker(trimmed));
    } else if (isListLine) {
      const parsed = splitInlineMarker(trimmed);
      items.push({
        id: `parsed-${items.length + 1}`,
        marker: parsed.marker,
        text: parsed.text,
        subItems: [],
      });
    } else if (items.length === 0) {
      leadParts.push(trimmed);
    } else {
      items[items.length - 1].subItems.push({ text: trimmed });
    }
  }

  return {
    leadSummary: leadParts.join(" ").trim(),
    items,
  };
}

/** Fil d'Ariane Rem sobre au-dessus du recto (zéro ambiguïté de contexte) */
export const RemBreadcrumb: React.FC<{ path: string[]; className?: string }> = React.memo(
  ({ path, className }) => {
    const clean = (path || []).filter(Boolean);
    if (clean.length === 0) return null;
    return (
      <nav
        aria-label="Contexte Rem"
        className={cn(
          "flex flex-wrap items-center gap-1 text-[11.5px] font-medium text-muted-foreground",
          className
        )}
      >
        {clean.map((segment, idx) => (
          <React.Fragment key={`${segment}-${idx}`}>
            {idx > 0 && <ChevronRight className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />}
            <span className={cn(idx === clean.length - 1 && "text-foreground/80")}>{segment}</span>
          </React.Fragment>
        ))}
      </nav>
    );
  }
);
RemBreadcrumb.displayName = "RemBreadcrumb";

/** Affiche une question Cloze chirurgicale avec trou propre */
export const ClozePrompt: React.FC<{ text: string }> = React.memo(({ text }) => {
  const parts = text.split(/\[…\]|\[\.\.\.\]/);
  return (
    <>
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          {part}
          {idx < parts.length - 1 && (
            <span className="mx-1 inline-block min-w-[4.5rem] rounded-md border border-dashed border-primary/60 bg-primary/10 px-2 text-center font-mono text-[0.82em] text-primary align-baseline">
              ?
            </span>
          )}
        </React.Fragment>
      ))}
    </>
  );
});
ClozePrompt.displayName = "ClozePrompt";

/** Révèle la phrase complète avec le terme {{c1::...}} mis en valeur */
export const ClozeReveal: React.FC<{ template: string }> = React.memo(({ template }) => {
  const segments = template.split(/(\{\{c\d+::.+?\}\})/g);
  return (
    <>
      {segments.map((seg, idx) => {
        const match = seg.match(/^\{\{c\d+::(.+?)(?:::[^}]*)?\}\}$/);
        return match ? (
          <mark
            key={idx}
            className="rounded-md bg-primary/15 px-1.5 py-0.5 font-semibold text-primary"
          >
            {match[1]}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg}</React.Fragment>
        );
      })}
    </>
  );
});
ClozeReveal.displayName = "ClozeReveal";

/** Convertit des cartes RemFlashcardV3 pour le générateur PDF (`exportFlashcardsToPDF`) */
export function mapCardsForPdfExport(cards: RemFlashcardV3[]) {
  return cards.map((card) => {
    const breadcrumb =
      card.anchor.remPath.length > 0 ? `[${card.anchor.remPath.join(" › ")}]\n` : "";

    const itemsLines: string[] = [];
    card.content.backItems.forEach((it, i) => {
      itemsLines.push(card.kind === "multi_list" ? `${i + 1}. ${it.text}` : `- ${it.text}`);
      (it.subItems || []).forEach((sub) => {
        itemsLines.push(`    • ${sub}`);
      });
    });

    const interactiveLines: string[] = [];
    const inter = card.content.interactive;
    if (inter?.clozeType) {
      const filled = inter.clozeType.sentenceWithSlots.replace(/\{\{(\d+)\}\}/g, (_m, n) => {
        const blank = inter.clozeType!.blanks.find((b) => b.index === Number(n));
        return blank ? `[${blank.answer}]` : "[…]";
      });
      interactiveLines.push(`Phrase complète : ${filled}`);
    } else if (inter?.versusMatch) {
      const vm = inter.versusMatch;
      interactiveLines.push(`Duel : ${vm.leftLabel} vs ${vm.rightLabel}`);
      vm.traits.forEach((t) => {
        const side =
          t.correctSide === "left"
            ? vm.leftLabel
            : t.correctSide === "right"
            ? vm.rightLabel
            : "Les deux";
        interactiveLines.push(`- ${t.text} → ${side}`);
      });
    } else if (inter?.tokenBuilder) {
      const tb = inter.tokenBuilder;
      interactiveLines.push(
        `Éléments attendus : ${tb.correctTokens.join(tb.mode === "ordered" ? " → " : " · ")}`
      );
    } else if (inter?.triageBinary) {
      const tr = inter.triageBinary;
      interactiveLines.push(
        `Verdict : ${tr.isPositive ? tr.positiveLabel : tr.negativeLabel} — ${tr.justification}`
      );
    } else if (inter?.causalChain) {
      const cc = inter.causalChain;
      interactiveLines.push(`Chaîne : ${cc.steps.map((s) => s.label).join(" → ")}`);
      if (cc.mechanismNote) interactiveLines.push(`Lien causal : ${cc.mechanismNote}`);
    } else if (inter?.microCase) {
      const mc = inter.microCase;
      interactiveLines.push(`Situation : ${mc.vignette}`);
      interactiveLines.push(`Réponse : ${mc.shortAnswer}`);
      if (mc.rationale) interactiveLines.push(`Raisonnement : ${mc.rationale}`);
    } else if (inter?.matchPairs) {
      const mp = inter.matchPairs;
      interactiveLines.push(mp.instruction);
      mp.pairs.forEach((p) => interactiveLines.push(`- ${p.left} → ${p.right}`));
    } else if (inter?.spotTheError) {
      const se = inter.spotTheError;
      const errSeg = se.segments.find((s) => s.isError);
      if (errSeg) interactiveLines.push(`Piège : « ${errSeg.text} » → ${se.correction}`);
      if (se.explanation) interactiveLines.push(se.explanation);
    } else if (inter?.clueLadder) {
      const cl = inter.clueLadder;
      interactiveLines.push(`Indices : ${cl.clues.join(" | ")}`);
      interactiveLines.push(`Réponse : ${cl.answer} — ${cl.takeaway}`);
    }

    const itemsText = itemsLines.length > 0 ? `\n${itemsLines.join("\n")}` : "";
    const interText = interactiveLines.length > 0 ? `\n${interactiveLines.join("\n")}` : "";
    const trapText = card.content.examTrap ? `\nPiège d'examen : ${card.content.examTrap}` : "";

    return {
      question: `${breadcrumb}${card.content.front}`,
      answer: `${card.content.backSummary}${itemsText}${interText}${trapText}`,
      courseName: `${card.lessonTitle} — ${card.nodeName}`,
    };
  });
}
