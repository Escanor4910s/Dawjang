import React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  CheckCircle2,
  Stethoscope,
} from "lucide-react";
import { sanitizeAndFormatForDawJang } from "@/lib/coPilotSummaryEngine";
import { isRemV2UniversalMarkdown } from "@/lib/summaryCompilerClient";
import {
  repairInlineAsterisksOnLine,
  stripSlideAndPageMarkers,
} from "@/lib/summaryScopeAndSanitizer";

export type HighlightSwatchColor = "amber" | "emerald" | "rose" | "sky";

export const HIGHLIGHT_MARK_CLASSES: Record<HighlightSwatchColor, string> = {
  amber:
    "bg-amber-200/85 dark:bg-amber-500/30 text-amber-950 dark:text-amber-100 px-1 py-0.5 rounded-[4px] box-decoration-clone",
  emerald:
    "bg-emerald-200/80 dark:bg-emerald-500/30 text-emerald-950 dark:text-emerald-100 px-1 py-0.5 rounded-[4px] box-decoration-clone",
  rose:
    "bg-rose-200/80 dark:bg-rose-500/30 text-rose-950 dark:text-rose-100 px-1 py-0.5 rounded-[4px] box-decoration-clone",
  sky:
    "bg-sky-200/80 dark:bg-sky-500/30 text-sky-950 dark:text-sky-100 px-1 py-0.5 rounded-[4px] box-decoration-clone",
};

export interface ObjectivesRendererProps {
  markdown: string;
  className?: string;
}

function slugifyHeading(text: string): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export interface ExtractedSyntheseMeta {
  kicker?: string;
  title?: string;
  subtitle?: string;
  cleanedMarkdown: string;
}

/**
 * Extrait les métadonnées d'en-tête (@SYNTHESE_META_...) et normalise le Markdown
 * pour le rendu « Synthèse Unifiée » (Parties I à IV, Sous-parties, ★ Probabilité,
 * Puces • et ◦, Encadrés Pièges Roses #FEF2F2 et Étapes Émeraude #F0FDF4).
 */
export function extractAndNormalizeSyntheseMarkdown(raw: string): ExtractedSyntheseMeta {
  if (!raw) return { cleanedMarkdown: "" };

  // Bypass intégral des anciens sanitizers pour les synthèses rem-v2-universal
  const sourceText = isRemV2UniversalMarkdown(raw)
    ? raw
    : normalizeArgonAndObjectivesMarkdown(raw);
  const rawLines = sourceText.split("\n");
  let kicker: string | undefined;
  let title: string | undefined;
  let subtitle: string | undefined;
  const bodyLines: string[] = [];

  for (const line of rawLines) {
    const t = line.trim();
    if (t.startsWith("@SYNTHESE_META_SCHEMA:")) {
      continue;
    }
    if (t.startsWith("@SYNTHESE_META_KICKER:")) {
      kicker = t.replace("@SYNTHESE_META_KICKER:", "").trim();
      continue;
    }
    if (t.startsWith("@SYNTHESE_META_TITLE:")) {
      title = t.replace("@SYNTHESE_META_TITLE:", "").trim();
      continue;
    }
    if (t.startsWith("@SYNTHESE_META_SUBTITLE:")) {
      subtitle = t.replace("@SYNTHESE_META_SUBTITLE:", "").trim();
      continue;
    }
    if (t.startsWith("@SYNTHESE_META_")) {
      continue;
    }
    // Pour ReactMarkdown uniquement, convertir `  ◦ ` en `- ◦ ` afin que `li` le détecte comme sous-puce de niveau 2
    if (/^\s*◦\s+/.test(line)) {
      bodyLines.push(`- ◦ ${t.replace(/^◦\s+/, "")}`);
      continue;
    }
    bodyLines.push(line);
  }

  return { kicker, title, subtitle, cleanedMarkdown: bodyLines.join("\n").trim() };
}

/**
 * Normalise à la fois la syntaxe Markdown classique et la syntaxe chirurgicale Argon / Synthèse Unifiée.
 * Ne génère JAMAIS de balise `[SUB]` : les sous-puces de niveau 2 sont conservées sous la forme propre `  ◦ `.
 */
export function normalizeArgonAndObjectivesMarkdown(raw: string): string {
  if (!raw) return "";

  // Extraire temporairement les métadonnées @SYNTHESE_META_ pour qu'elles soient toujours préservées en tête
  const inputLines = raw.split("\n");
  const metaHeaderLines: string[] = [];
  const contentInputLines: string[] = [];
  for (const l of inputLines) {
    if (l.trim().startsWith("@SYNTHESE_META_")) {
      metaHeaderLines.push(l.trim());
    } else {
      contentInputLines.push(l);
    }
  }

  let cleaned = sanitizeAndFormatForDawJang(
    stripSlideAndPageMarkers(contentInputLines.join("\n"))
  );

  const lines = cleaned.split("\n");
  const normalizedLines: string[] = [...metaHeaderLines];
  if (metaHeaderLines.length > 0) {
    normalizedLines.push("");
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const lower = trimmed.toLowerCase();

    if (trimmed.startsWith("@SYNTHESE_META_")) {
      continue;
    }

    // Ignorer toute ligne de tirets horizontale ou mention "Page N" / "Diapositive N" résiduelle
    if (
      /^(?:-{2,}|\*{3,}|_{3,}|—{2,}|–{2,})$/.test(trimmed) ||
      /^(?:#{1,6}\s*)?(?:page|diapositive|diapo|slide)s?\s*\d+(?:\s*(?:\/|sur)\s*\d+)?$/i.test(trimmed)
    ) {
      continue;
    }

    // Ignorer les puces orphelines d'une à deux lettres (ex: "- É", "• A") et les placeholders vides
    if (/^[-•*◦→✓]\s*(?:\*{1,2})?[A-Za-zÀ-ÿ]{1,2}[.,;:]?(?:\*{1,2})?$/.test(trimmed)) {
      continue;
    }
    if (
      lower.includes("précisez ici la corrélation sémiologique ou physiopathologique essentielle") ||
      lower.includes("énoncez ici le réflexe clinique, le seuil biologique ou la règle d'examen incontournable") ||
      lower.includes("décrivez le distracteur classique du professeur et la parade")
    ) {
      continue;
    }

    // === PARTIE I..IV ... === ou === VOLET 1..2 ... ===
    const partieMatch = trimmed.match(
      /^===\s*((?:PARTIE\s*(?:I{1,3}V?|[1-4])|VOLET\s*[12]).*?)\s*===$/i
    );
    if (partieMatch) {
      normalizedLines.push("");
      normalizedLines.push(`# ${partieMatch[1].trim()}`);
      normalizedLines.push("");
      continue;
    }

    // === OBJECTIF X ... === ou === SOUS-PARTIE X ... ===
    const bannerMatch = trimmed.match(/^===\s*(.+?)\s*===$/);
    if (bannerMatch) {
      normalizedLines.push("");
      normalizedLines.push(`## ${bannerMatch[1].trim()}`);
      normalizedLines.push("");
      continue;
    }

    // -- Sous-titre -- (hors tout marqueur Page / Diapositive)
    const subMatch = trimmed.match(/^--+\s*([^-\n|][^\n|]{1,110}?)\s*--+$/);
    if (subMatch) {
      const subTitle = subMatch[1].trim();
      if (/^(?:page|diapositive|diapo|slide)\s*\d+$/i.test(subTitle)) {
        continue;
      }
      normalizedLines.push("");
      normalizedLines.push(`### ${subTitle}`);
      normalizedLines.push("");
      continue;
    }

    // Convertir les blocs [ AVERTISSEMENT / PIÈGE ... ], [ ÉTAPE ... ], [ RAPPEL CLINIQUE ... ], [ RÈGLE D'OR ... ] en blockquotes structurés
    if (
      trimmed.startsWith("[") &&
      trimmed.endsWith("]") &&
      /^(?:AVERTISSEMENT|PI[ÈE]GE|[ÉE]TAPE|RAPPEL\s+CLINIQUE|RAPPEL\s+S[ÉE]MIOLOGIQUE|RAPPEL\s+PHYSIOPATHOLOGIQUE|NOTE\s+CLINIQUE|R[ÈE]GLE\s+D['’]OR|CONSEIL\s+STRAT[ÉE]GIQUE)/i.test(
        trimmed.slice(1, -1).trim()
      )
    ) {
      const boxInner = trimmed.slice(1, -1).trim();
      const isStepOrRule = /^[ÉE]TAPE|^R[ÈE]GLE\s+D['’]OR|^CONSEIL\s+STRAT[ÉE]GIQUE/i.test(boxInner);
      const isRappel = /^(?:RAPPEL|NOTE)\s+/i.test(boxInner);

      normalizedLines.push("");
      if (isRappel && boxInner.includes(":")) {
        const colonIdx = boxInner.indexOf(":");
        const headerPart = boxInner.slice(0, colonIdx).trim();
        const bodyPart = boxInner.slice(colonIdx + 1).trim();
        normalizedLines.push(`> **[PIÈGE] ${headerPart} :**`);
        if (bodyPart) {
          normalizedLines.push(`> ${bodyPart}`);
        }
      } else if (isStepOrRule && /^R[ÈE]GLE|^CONSEIL/i.test(boxInner) && boxInner.includes(":")) {
        const colonIdx = boxInner.indexOf(":");
        const headerPart = boxInner.slice(0, colonIdx).trim();
        const bodyPart = boxInner.slice(colonIdx + 1).trim();
        normalizedLines.push(`> **[ÉTAPE] ${headerPart} :**`);
        if (bodyPart) {
          normalizedLines.push(`> ${bodyPart}`);
        }
      } else {
        const cleanBoxHeader = boxInner
          .replace(/^(?:PI[ÈE]GE|AVERTISSEMENT)\s*(\d+)\s*[:—-]\s*/i, "$1. Piège — ")
          .replace(/^(?:PI[ÈE]GE|AVERTISSEMENT)\s*[:—-]\s*/i, "Piège à éviter — ");
        normalizedLines.push(
          `> **[${isStepOrRule ? "ÉTAPE" : "PIÈGE"}] ${cleanBoxHeader}**`
        );
      }

      while (i + 1 < lines.length) {
        const nextTrim = lines[i + 1].trim();
        if (
          !nextTrim ||
          nextTrim.startsWith("[") ||
          nextTrim.startsWith("#") ||
          nextTrim.startsWith("===") ||
          nextTrim.startsWith("|") ||
          nextTrim.startsWith("★")
        ) {
          break;
        }
        normalizedLines.push(
          `> ${nextTrim.replace(/\[SUB\]\s*/g, "").replace(/^[•\-*◦]\s+/, "• ")}`
        );
        i++;
      }
      normalizedLines.push("");
      continue;
    }

    // Sous-puces de niveau 2 : ◦ ... ou [SUB] ... ou indentées de >= 2 espaces
    const leadingSpaces = (line.match(/^(\s*)/)?.[1] || "").length;
    if (
      /^[-•*]?\s*\[SUB\]\s*/i.test(trimmed) ||
      /^[-•*]?\s*◦\s+/.test(trimmed) ||
      (leadingSpaces >= 2 && /^[-•*◦]\s+/.test(trimmed))
    ) {
      const subContent = trimmed
        .replace(/^[-•*◦]?\s*\[SUB\]\s*/i, "")
        .replace(/^[-•*◦]\s+/, "");
      normalizedLines.push(`  ◦ ${subContent}`);
      continue;
    }

    // Puces de niveau 1 : • , ✓ , ✔ , → , ➔ en début de ligne
    if (/^•\s+/.test(trimmed)) {
      normalizedLines.push(`- ${trimmed.replace(/^•\s+/, "")}`);
      continue;
    }
    if (/^[✓✔]\s+/.test(trimmed)) {
      normalizedLines.push(`- ✓ ${trimmed.replace(/^[✓✔]\s+/, "")}`);
      continue;
    }
    if (/^[→➔]\s+/.test(trimmed)) {
      normalizedLines.push(`- → ${trimmed.replace(/^[→➔]\s+/, "")}`);
      continue;
    }

    normalizedLines.push(line.replace(/\[SUB\]\s*/g, ""));
  }

  cleaned = normalizedLines
    .map((line) => (/^\s*\|\s*[:\-| ]+\|\s*$/.test(line) ? line : repairInlineAsterisksOnLine(line)))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

  return cleaned.trim();
}

/**
 * Transforme les séquences `==texte==` et `==[amber|emerald|rose|sky]texte==` en éléments `<mark>`
 * même lorsque le surlignage traverse du gras `**...**` ou de l'italique `*...*` (zéro fuite `==` ni `**`).
 */
function renderInlineHighlights(children: React.ReactNode): React.ReactNode {
  const state: { activeColor: HighlightSwatchColor | null; keySeq: number } = {
    activeColor: null,
    keySeq: 0,
  };

  const transformNode = (node: React.ReactNode): React.ReactNode => {
    if (node === null || node === undefined || typeof node === "boolean") return node;

    if (Array.isArray(node)) {
      return node.map((child, idx) => (
        <React.Fragment key={`hl-arr-${idx}`}>{transformNode(child)}</React.Fragment>
      ));
    }

    if (typeof node === "number") {
      const str = String(node);
      if (state.activeColor) {
        const c = state.activeColor;
        return (
          <mark
            key={`hl-n-${state.keySeq++}`}
            data-hl-color={c}
            className={HIGHLIGHT_MARK_CLASSES[c]}
          >
            {str}
          </mark>
        );
      }
      return node;
    }

    if (typeof node === "string") {
      if (!node.includes("==") && !state.activeColor) return node;

      const tokenRegex = /(==(?:\[(amber|emerald|rose|sky)\])?)/gi;
      const out: React.ReactNode[] = [];
      let lastIdx = 0;
      let match: RegExpExecArray | null;

      while ((match = tokenRegex.exec(node)) !== null) {
        if (match.index > lastIdx) {
          const textChunk = node.slice(lastIdx, match.index);
          if (state.activeColor) {
            const c = state.activeColor;
            out.push(
              <mark
                key={`hl-s-${state.keySeq++}`}
                data-hl-color={c}
                className={HIGHLIGHT_MARK_CLASSES[c]}
              >
                {textChunk}
              </mark>
            );
          } else {
            out.push(textChunk);
          }
        }

        const explicitColor = match[2]?.toLowerCase() as HighlightSwatchColor | undefined;
        if (explicitColor) {
          state.activeColor = explicitColor;
        } else if (state.activeColor) {
          state.activeColor = null;
        } else {
          state.activeColor = "amber";
        }

        lastIdx = tokenRegex.lastIndex;
      }

      if (lastIdx < node.length) {
        const tail = node.slice(lastIdx);
        if (state.activeColor) {
          const c = state.activeColor;
          out.push(
            <mark
              key={`hl-t-${state.keySeq++}`}
              data-hl-color={c}
              className={HIGHLIGHT_MARK_CLASSES[c]}
            >
              {tail}
            </mark>
          );
        } else {
          out.push(tail);
        }
      }

      return out.length === 1 ? out[0] : out;
    }

    if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
      if (node.props && node.props.children !== undefined) {
        return React.cloneElement(node, {}, transformNode(node.props.children));
      }
      return node;
    }

    return node;
  };

  return transformNode(children);
}

/**
 * Rendu éditorial « Synthèse Unifiée » (Objectifs & Protocole Argon) :
 * S'adapte automatiquement aux 7 thèmes du Studio DawJang (clair et sombre)
 * via des jetons sémantiques, tout en conservant les repères cliniques (pièges, étapes, surlignage).
 */
function extractTextFromReactNode(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractTextFromReactNode).join(" ");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractTextFromReactNode(node.props.children);
  }
  return "";
}

export const ObjectivesRenderer: React.FC<ObjectivesRendererProps> = ({
  markdown,
  className = "",
}) => {
  const { kicker, title, subtitle, cleanedMarkdown } = React.useMemo(
    () => extractAndNormalizeSyntheseMarkdown(markdown),
    [markdown]
  );

  const components: Components = {
    hr: () => null,

    h1: ({ children, ...props }) => {
      const rawText = extractTextFromReactNode(children).trim();

      // Bannières PARTIE I, PARTIE II, PARTIE III, PARTIE IV ou VOLET 1 / 2 — séparateur architectural sobre
      if (/^(?:PARTIE\s*(?:I{1,3}V?|[1-4])|VOLET\s*[12])\b/i.test(rawText)) {
        return (
          <div
            data-summary-block="partie-banner"
            className="mt-11 mb-6 border-b border-border pb-3"
          >
            <h1 className="m-0 font-display text-[18px] sm:text-[20px] font-bold tracking-tight text-foreground leading-snug [text-wrap:balance]">
              {rawText}
            </h1>
          </div>
        );
      }

      return (
        <h1
          className="text-xl sm:text-2xl font-display font-bold text-foreground border-b border-border pb-3 mb-5 tracking-tight [text-wrap:balance]"
          {...props}
        >
          {renderInlineHighlights(children)}
        </h1>
      );
    },

    h2: ({ children, ...props }) => {
      const rawText = extractTextFromReactNode(children).trim();
      const headingId = `sec-${slugifyHeading(rawText)}`;

      return (
        <h2
          id={headingId}
          className="scroll-mt-24 text-[19px] sm:text-[21px] font-display font-bold text-primary border-b border-border pb-2.5 mt-10 first:mt-2 mb-4 tracking-tight leading-snug [text-wrap:balance]"
          {...props}
        >
          {renderInlineHighlights(children)}
        </h2>
      );
    },

    h3: ({ children, ...props }) => (
      <h3
        className="text-[16px] sm:text-[17px] font-display font-semibold text-teal-800 dark:text-teal-300 mt-7 mb-2.5 pl-3 sm:pl-5 tracking-tight leading-snug [text-wrap:balance]"
        {...props}
      >
        {renderInlineHighlights(children)}
      </h3>
    ),

    p: ({ children }) => {
      const rawText = extractTextFromReactNode(children).trim();

      // Ligne Étoile : ★ Probabilité de sortie : ...
      if (
        rawText.startsWith("★") ||
        /^[*•-]?\s*Probabilit[ée]\s+de\s+sortie\s*:/i.test(rawText)
      ) {
        return (
          <p
            data-summary-block="probabilite"
            className="text-[13px] font-sans font-semibold text-rose-700 dark:text-rose-400 mt-0.5 mb-3 leading-snug"
          >
            {rawText.startsWith("★") ? rawText : `★ ${rawText}`}
          </p>
        );
      }

      // Cartouche [ RAPPEL CLINIQUE ] — sobre 1px (zéro barre latérale AI-slop)
      if (
        /^\[?\s*(?:RAPPEL\s+CLINIQUE|RAPPEL\s+S[ÉE]MIOLOGIQUE|RAPPEL\s+PHYSIOPATHOLOGIQUE|NOTE\s+CLINIQUE)\b/i.test(
          rawText
        )
      ) {
        return (
          <div
            data-summary-block="rappel-box"
            className="bg-rose-500/[0.04] border border-rose-500/25 rounded-xl px-4 py-3.5 my-5 text-foreground flex items-start gap-2.5"
          >
            <Stethoscope className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-1" />
            <div data-summary-box-body="true" className="flex-1 text-[15px] leading-[1.75]">
              {renderInlineHighlights(children)}
            </div>
          </div>
        );
      }

      // Cartouche [ RÈGLE D'OR ] — carte parchemin académique sobre (zéro vert AI-slop)
      if (
        /^\[?\s*(?:CONSEIL STRAT[ÉE]GIQUE|R[ÈE]GLE D'OR|RENDEMENT\s*EXAMEN)/i.test(rawText)
      ) {
        return (
          <div
            data-summary-block="regle-box"
            className="bg-secondary/45 border border-border rounded-xl px-4 py-3.5 my-5 text-foreground flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-1" />
            <div data-summary-box-body="true" className="flex-1 text-[15px] leading-[1.75] font-medium">
              {renderInlineHighlights(children)}
            </div>
          </div>
        );
      }

      return (
        <p className="mb-3.5 pl-3 sm:pl-5 max-w-[68ch] text-foreground/90 leading-[1.82] text-[15.5px]">
          {renderInlineHighlights(children)}
        </p>
      );
    },

    ul: ({ children, ...props }) => (
      <ul className="list-none pl-4 sm:pl-7 mb-4 space-y-2 text-[15px]" {...props}>
        {children}
      </ul>
    ),

    ol: ({ children, ...props }) => (
      <ol
        className="list-decimal list-outside ml-8 sm:ml-11 mb-4 space-y-2 text-[15px] text-foreground/90 marker:font-semibold marker:text-foreground"
        {...props}
      >
        {children}
      </ol>
    ),

    li: ({ children }) => {
      const childArray = React.Children.toArray(children);
      const rawContent = extractTextFromReactNode(childArray);

      const isSubBullet =
        rawContent.trimStart().startsWith("◦") ||
        rawContent.trimStart().startsWith("[SUB]");

      const cleanedChildren = isSubBullet
        ? childArray.map((child, idx) => {
            if (idx === 0 && typeof child === "string") {
              return child.replace(/^\s*(?:◦|\[SUB\])\s*/, "");
            }
            return child;
          })
        : children;

      if (isSubBullet) {
        return (
          <li data-sub-bullet="true" className="flex items-start leading-[1.7] text-foreground/90 pl-7 py-0.5">
            <span
              data-bullet-dot="true"
              contentEditable={false}
              className="inline-block w-1.5 h-1.5 rounded-full border border-muted-foreground bg-transparent mr-2.5 mt-2 shrink-0 select-none"
            />
            <div data-li-body="true" className="flex-1 min-w-0">
              {renderInlineHighlights(cleanedChildren)}
            </div>
          </li>
        );
      }

      return (
        <li className="flex items-start leading-[1.7] text-foreground/90 pl-1 py-0.5">
          <span
            data-bullet-dot="true"
            contentEditable={false}
            className="inline-block w-1.5 h-1.5 rounded-full bg-primary/80 mr-2.5 mt-2 shrink-0 select-none"
          />
          <div data-li-body="true" className="flex-1 min-w-0">
            {renderInlineHighlights(cleanedChildren)}
          </div>
        </li>
      );
    },

    strong: ({ children, ...props }) => (
      <strong className="font-bold text-foreground" {...props}>
        {children}
      </strong>
    ),

    table: ({ children, ...props }) => (
      <div className="overflow-x-auto my-5 border border-border rounded-xl bg-card">
        <table className="w-full text-[0.88em] text-left border-collapse" {...props}>
          {children}
        </table>
      </div>
    ),

    thead: ({ children, ...props }) => (
      <thead className="bg-muted/80 text-foreground border-b border-border" {...props}>
        {children}
      </thead>
    ),

    th: ({ children, ...props }) => (
      <th
        className="px-3.5 py-2.5 font-semibold text-foreground border-r border-border/70 last:border-r-0 text-[12px] text-left align-top leading-snug"
        {...props}
      >
        {renderInlineHighlights(children)}
      </th>
    ),

    tr: ({ children, ...props }) => (
      <tr
        className="even:bg-muted/25 hover:bg-muted/45 transition-colors border-b border-border/70 last:border-b-0"
        {...props}
      >
        {children}
      </tr>
    ),

    td: ({ children }) => (
      <td className="px-3.5 py-2.5 border-r border-border/60 last:border-r-0 text-foreground/90 align-top leading-snug">
        {renderInlineHighlights(children)}
      </td>
    ),

    blockquote: ({ children, ...props }) => {
      const rawText = extractTextFromReactNode(children).trim();

      const isStepBox =
        /\[?[ÉE]TAPE\s*\d*\]?/i.test(rawText) ||
        /^[ÉE]TAPE\s*\d+/i.test(rawText) ||
        /R[ÈE]GLE\s+D['’]OR|CONSEIL\s+STRAT[ÉE]GIQUE/i.test(rawText);
      const isTrapBox =
        /\[?(?:PI[ÈE]GE|AVERTISSEMENT)\s*\d*\]?/i.test(rawText) ||
        /^\d+\.\s*Pi[èe]ge/i.test(rawText) ||
        /Pi[èe]ge\s+(?:de|à|d'|du|des|sur)/i.test(rawText) ||
        /RAPPEL\s+CLINIQUE|RAPPEL\s+S[ÉE]MIOLOGIQUE|RAPPEL\s+PHYSIOPATHOLOGIQUE|NOTE\s+CLINIQUE/i.test(
          rawText
        );

      const cleanTagInChildren = (nodes: React.ReactNode): React.ReactNode =>
        React.Children.map(nodes, (child) => {
          if (typeof child === "string") {
            return child.replace(/\[(?:PI[ÈE]GE|AVERTISSEMENT|[ÉE]TAPE)\s*\d*\]\s*/gi, "");
          }
          if (React.isValidElement<{ children?: React.ReactNode }>(child) && child.props.children) {
            return React.cloneElement(
              child,
              {},
              cleanTagInChildren(child.props.children)
            );
          }
          return child;
        });

      if (isStepBox) {
        return (
          <div
            data-summary-block="step-box"
            className="bg-secondary/40 border border-border rounded-xl px-5 py-4 my-5 text-[14.5px] text-foreground leading-[1.74] [&_p]:mb-2 [&_p:last-child]:mb-0 [&_p:first-child_strong:first-child]:text-teal-800 dark:[&_p:first-child_strong:first-child]:text-teal-300"
          >
            {renderInlineHighlights(cleanTagInChildren(children))}
          </div>
        );
      }

      if (isTrapBox) {
        return (
          <div
            data-summary-block="trap-box"
            className="bg-rose-500/[0.04] border border-rose-500/25 rounded-xl px-5 py-4 my-5 text-[14.5px] text-foreground leading-[1.74] [&_p]:mb-2 [&_p:last-child]:mb-0"
          >
            {renderInlineHighlights(cleanTagInChildren(children))}
          </div>
        );
      }

      return (
        <blockquote
          className="border border-border bg-secondary/35 px-5 py-3.5 my-5 rounded-xl text-[14.5px] text-foreground/90 leading-[1.74]"
          {...props}
        >
          {renderInlineHighlights(children)}
        </blockquote>
      );
    },
  };

  return (
    <div className={`objectives-verbatim-prose font-sans ${className}`}>
      {(kicker || title || subtitle) && (
        <div data-summary-meta-banner="true" contentEditable={false} className="mb-6 pb-4 border-b border-border">
          {title && (
            <h1 className="text-xl sm:text-2xl font-display font-semibold text-foreground leading-tight mb-1.5">
              {title}
            </h1>
          )}
          {subtitle && (
            <div className="text-xs sm:text-sm text-muted-foreground font-normal">
              {subtitle}
            </div>
          )}
        </div>
      )}
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {cleanedMarkdown}
      </ReactMarkdown>
    </div>
  );
};

export default ObjectivesRenderer;
