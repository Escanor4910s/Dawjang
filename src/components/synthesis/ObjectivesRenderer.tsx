import React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  CheckCircle2,
  Stethoscope,
} from "lucide-react";
import { sanitizeAndFormatForDawJang } from "@/lib/coPilotSummaryEngine";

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

  const normalizedWithMeta = normalizeArgonAndObjectivesMarkdown(raw);
  const rawLines = normalizedWithMeta.split("\n");
  let kicker: string | undefined;
  let title: string | undefined;
  let subtitle: string | undefined;
  const bodyLines: string[] = [];

  for (const line of rawLines) {
    const t = line.trim();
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

  let cleaned = sanitizeAndFormatForDawJang(contentInputLines.join("\n"));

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

    // -- Sous-titre --
    const subMatch = trimmed.match(/^--\s*(.+?)\s*--$/);
    if (subMatch) {
      normalizedLines.push("");
      normalizedLines.push(`### ${subMatch[1].trim()}`);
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

  cleaned = normalizedLines.join("\n");

  return cleaned
    .replace(/([^\s*])\*{2,}(?=\s*(\n|$))/g, "$1")
    .replace(/\*{2,}(?=\s*(\n|$))/g, "")
    .trim();
}

/**
 * Transforme les séquences ==texte surligné== en éléments <mark> visuels
 */
function renderInlineHighlights(children: React.ReactNode): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (typeof child !== "string") return child;
    if (!child.includes("==")) return child;

    const parts = child.split(/(==[^=\n]+==)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("==") && part.endsWith("==") && part.length > 4) {
        const inner = part.slice(2, -2);
        return (
          <mark
            key={idx}
            className="bg-amber-200/85 dark:bg-amber-500/30 text-amber-950 dark:text-amber-100 px-1.5 py-0.5 rounded-sm font-semibold"
          >
            {inner}
          </mark>
        );
      }
      return part;
    });
  });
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
    h1: ({ children, ...props }) => {
      const rawText = extractTextFromReactNode(children).trim();

      // Bannières PARTIE I, PARTIE II, PARTIE III, PARTIE IV ou VOLET 1 / 2
      if (/^(?:PARTIE\s*(?:I{1,3}V?|[1-4])|VOLET\s*[12])\b/i.test(rawText)) {
        return (
          <div className="my-7 bg-foreground text-background px-4 py-2.5 rounded-lg">
            <h1 className="text-[13px] sm:text-[14px] font-sans font-bold uppercase tracking-[0.04em] text-background leading-snug m-0">
              {rawText}
            </h1>
          </div>
        );
      }

      return (
        <h1
          className="text-xl sm:text-2xl font-serif font-semibold text-foreground border-b border-border pb-3 mb-5 tracking-tight"
          {...props}
        >
          {children}
        </h1>
      );
    },

    h2: ({ children, ...props }) => {
      const rawText = extractTextFromReactNode(children).trim();
      const headingId = `sec-${slugifyHeading(rawText)}`;

      return (
        <h2
          id={headingId}
          className="scroll-mt-24 text-[17px] sm:text-[19px] font-serif font-semibold text-primary border-b border-border/80 pb-2 mt-8 mb-3 tracking-tight leading-snug"
          {...props}
        >
          {children}
        </h2>
      );
    },

    h3: ({ children, ...props }) => (
      <h3
        className="text-[15px] sm:text-[16px] font-sans font-semibold text-foreground mt-5 mb-2 tracking-tight"
        {...props}
      >
        {children}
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
          <p className="text-[13px] font-sans font-semibold text-rose-700 dark:text-rose-400 mt-0.5 mb-3 leading-snug">
            {rawText.startsWith("★") ? rawText : `★ ${rawText}`}
          </p>
        );
      }

      // Cartouche [ RAPPEL CLINIQUE ]
      if (
        /^\[?\s*(?:RAPPEL\s+CLINIQUE|RAPPEL\s+S[ÉE]MIOLOGIQUE|RAPPEL\s+PHYSIOPATHOLOGIQUE|NOTE\s+CLINIQUE)\b/i.test(
          rawText
        )
      ) {
        return (
          <div className="bg-rose-50/75 dark:bg-rose-950/30 border border-rose-200/90 dark:border-rose-900/60 border-l-[3px] border-l-rose-600 dark:border-l-rose-400 rounded-xl p-3.5 my-4 text-foreground flex items-start gap-2.5">
            <Stethoscope className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-1" />
            <div className="flex-1 text-[0.95em] leading-relaxed">
              {renderInlineHighlights(children)}
            </div>
          </div>
        );
      }

      // Cartouche [ RÈGLE D'OR ]
      if (
        /^\[?\s*(?:CONSEIL STRAT[ÉE]GIQUE|R[ÈE]GLE D'OR|RENDEMENT\s*EXAMEN)/i.test(rawText)
      ) {
        return (
          <div className="bg-emerald-50/75 dark:bg-emerald-950/30 border border-emerald-200/90 dark:border-emerald-900/60 border-l-[3px] border-l-emerald-600 dark:border-l-emerald-400 rounded-xl p-3.5 my-4 text-foreground flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
            <div className="flex-1 text-[0.95em] leading-relaxed font-medium">
              {renderInlineHighlights(children)}
            </div>
          </div>
        );
      }

      return (
        <p className="mb-3 text-foreground/90 leading-[1.72] text-[0.95em]">
          {renderInlineHighlights(children)}
        </p>
      );
    },

    ul: ({ children, ...props }) => (
      <ul className="list-none ml-0.5 mb-4 space-y-1.5 text-[0.95em]" {...props}>
        {children}
      </ul>
    ),

    ol: ({ children, ...props }) => (
      <ol
        className="list-decimal list-outside ml-6 mb-4 space-y-1.5 text-[0.95em] text-foreground/90 marker:font-semibold marker:text-foreground"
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
          <li className="flex items-start leading-[1.68] text-foreground/90 pl-7 py-0.5">
            <span className="inline-block w-1.5 h-1.5 rounded-full border border-muted-foreground bg-transparent mr-2.5 mt-2 shrink-0" />
            <div className="flex-1 min-w-0">
              {renderInlineHighlights(cleanedChildren)}
            </div>
          </li>
        );
      }

      return (
        <li className="flex items-start leading-[1.68] text-foreground/90 pl-1 py-0.5">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-primary/80 mr-2.5 mt-2 shrink-0" />
          <div className="flex-1 min-w-0">
            {renderInlineHighlights(cleanedChildren)}
          </div>
        </li>
      );
    },

    strong: ({ children, ...props }) => (
      <strong className="font-semibold text-foreground" {...props}>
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
        {children}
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
          <div className="bg-emerald-50/75 dark:bg-emerald-950/30 border border-emerald-200/90 dark:border-emerald-900/60 border-l-[3px] border-l-emerald-600 dark:border-l-emerald-400 rounded-xl px-4 py-3.5 my-4 text-[0.94em] text-foreground leading-relaxed [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_p:first-child_strong:first-child]:text-emerald-800 dark:[&_p:first-child_strong:first-child]:text-emerald-300">
            {cleanTagInChildren(children)}
          </div>
        );
      }

      if (isTrapBox) {
        return (
          <div className="bg-rose-50/75 dark:bg-rose-950/30 border border-rose-200/90 dark:border-rose-900/60 border-l-[3px] border-l-rose-600 dark:border-l-rose-400 rounded-xl px-4 py-3.5 my-4 text-[0.94em] text-foreground leading-relaxed [&_p]:mb-1.5 [&_p:last-child]:mb-0">
            {cleanTagInChildren(children)}
          </div>
        );
      }

      return (
        <blockquote
          className="border-l-[3px] border-primary/70 bg-muted/40 px-4 py-3 my-4 rounded-r-xl text-[0.95em] text-foreground/90"
          {...props}
        >
          {children}
        </blockquote>
      );
    },
  };

  return (
    <div className={`objectives-verbatim-prose font-sans ${className}`}>
      {(kicker || title || subtitle) && (
        <div className="mb-6 pb-4 border-b border-border">
          {kicker && (
            <div className="text-xs font-semibold text-primary mb-1.5">
              {kicker}
            </div>
          )}
          {title && (
            <h1 className="text-xl sm:text-2xl font-serif font-semibold text-foreground leading-tight mb-1.5">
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
