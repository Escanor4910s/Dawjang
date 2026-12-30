// src/lib/summaryRichText.tsx
// Moteur partagé de mise en forme inline riche (**gras**, *italique*, `code`, ==[couleur]surligné==),
// d'édition WYSIWYG sur place sans jamais afficher d'astérisques bruts,
// d'extraction de chaînes causales pour les schémas vectoriels et de mise à jour
// immuable des champs de `CompiledSummaryDocument`.

import React, { useEffect, useLayoutEffect, useRef } from "react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;
import type {
  CompiledSummaryDocument,
  Mode1ObjectivesDocument,
  Mode2StrategyDocument,
} from "@/lib/summaryCompilerClient";
import { serializeInlineElementToMarkdown } from "@/lib/summaryDomSerializer";
import {
  HIGHLIGHT_MARK_CLASSES,
  type HighlightSwatchColor,
} from "@/components/synthesis/ObjectivesRenderer";
import { findSafeLeadColonIndex } from "@/lib/remEditorHelpers";

export interface RichInlineSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  code: boolean;
  highlight: HighlightSwatchColor | null;
}

const VALID_HL_COLORS = new Set<HighlightSwatchColor>([
  "amber",
  "emerald",
  "rose",
  "sky",
]);

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parsePlainInlineNoHighlight(
  input: string,
  highlight: HighlightSwatchColor | null
): RichInlineSegment[] {
  if (!input) return [];
  const out: RichInlineSegment[] = [];
  const rx = /(\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;

  while ((match = rx.exec(input)) !== null) {
    if (match.index > last) {
      const plain = input.slice(last, match.index);
      if (plain) {
        out.push({
          text: plain,
          bold: false,
          italic: false,
          code: false,
          highlight,
        });
      }
    }

    const tok = match[0];
    if (tok.startsWith("***") && tok.endsWith("***") && tok.length > 6) {
      out.push({
        text: tok.slice(3, -3),
        bold: true,
        italic: true,
        code: false,
        highlight,
      });
    } else if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      out.push({
        text: tok.slice(2, -2),
        bold: true,
        italic: false,
        code: false,
        highlight,
      });
    } else if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      out.push({
        text: tok.slice(1, -1),
        bold: false,
        italic: false,
        code: true,
        highlight,
      });
    } else if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      out.push({
        text: tok.slice(1, -1),
        bold: false,
        italic: true,
        code: false,
        highlight,
      });
    } else {
      out.push({
        text: tok,
        bold: false,
        italic: false,
        code: false,
        highlight,
      });
    }

    last = rx.lastIndex;
  }

  if (last < input.length) {
    const tail = input.slice(last);
    if (tail) {
      out.push({
        text: tail,
        bold: false,
        italic: false,
        code: false,
        highlight,
      });
    }
  }

  return out;
}

/**
 * Découpe une chaîne contenant **gras**, *italique*, `code` et ==[couleur]surligné==
 * en segments typographiques 100 % équilibrés, sans fuite de marqueurs Markdown.
 */
export function parseRichInlineSegments(raw: string): RichInlineSegment[] {
  if (!raw) return [];
  const out: RichInlineSegment[] = [];
  const hlRx = /==(?:\[(amber|emerald|rose|sky)\])?([\s\S]+?)==/gi;
  let last = 0;
  let match: RegExpExecArray | null;

  while ((match = hlRx.exec(raw)) !== null) {
    if (match.index > last) {
      out.push(...parsePlainInlineNoHighlight(raw.slice(last, match.index), null));
    }
    const rawColor = (match[1] || "amber").toLowerCase() as HighlightSwatchColor;
    const color: HighlightSwatchColor = VALID_HL_COLORS.has(rawColor)
      ? rawColor
      : "amber";
    const inner = match[2] || "";
    out.push(...parsePlainInlineNoHighlight(inner, color));
    last = hlRx.lastIndex;
  }

  if (last < raw.length) {
    out.push(...parsePlainInlineNoHighlight(raw.slice(last), null));
  }

  return out;
}

/**
 * Supprime les marqueurs inline (**gras**, *italique*, ==[color]...==) pour l'analyse textuelle
 * (ex. détection de chaînes causales ou calculs de mots).
 */
export function stripRichInlineMarkers(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/==(?:\[(?:amber|emerald|rose|sky)\])?([\s\S]+?)==/gi, "$1")
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .trim();
}

export function splitInlineRecallPrompt(statement: string): {
  question: string;
  answer: string | null;
} {
  const arrowMatch = statement.match(/^([\s\S]+?)\s*(?:→|=>|->)\s*([\s\S]+)$/);
  if (arrowMatch) {
    return {
      question: arrowMatch[1].trim(),
      answer: arrowMatch[2].trim(),
    };
  }
  const qMarkIdx = statement.indexOf("?");
  if (qMarkIdx !== -1 && qMarkIdx < statement.length - 6) {
    return {
      question: statement.slice(0, qMarkIdx + 1).trim(),
      answer: statement
        .slice(qMarkIdx + 1)
        .replace(/^[:\s—–-]+/, "")
        .trim(),
    };
  }
  return { question: statement.trim(), answer: null };
}

/**
 * Applique un gras automatique discret sur l'étiquette d'une puce `Terme clé : détail`
 * uniquement lorsque l'utilisateur n'a pas déjà posé de formatage manuel dans la ligne.
 */
export function enhanceLeadTermMarkdown(raw: string): string {
  if (!raw) return "";
  if (raw.includes("**") || raw.includes("==")) return raw;
  const colonIdx = findSafeLeadColonIndex(raw);
  if (colonIdx === -1) return raw;
  const lead = raw.slice(0, colonIdx).trim();
  const rest = raw.slice(colonIdx + 1).trim();
  if (!lead || !rest || lead.split(/\s+/).length > 7 || lead.includes(".")) return raw;
  return `**${lead} :** ${rest}`;
}

export function renderRichInlineNodes(
  raw: string,
  options?: { autoBoldLeadTerm?: boolean }
): React.ReactNode {
  const source = options?.autoBoldLeadTerm ? enhanceLeadTermMarkdown(raw) : raw;
  const segments = parseRichInlineSegments(source);
  if (segments.length === 0) return raw;

  return segments.map((seg, idx) => {
    let node: React.ReactNode = seg.text;

    if (seg.code) {
      node = (
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.88em] text-foreground">
          {node}
        </code>
      );
    } else {
      if (seg.italic) {
        node = <em className="italic">{node}</em>;
      }
      if (seg.bold) {
        node = <strong className="font-bold text-foreground">{node}</strong>;
      }
    }

    if (seg.highlight) {
      return (
        <mark
          key={idx}
          data-hl-color={seg.highlight}
          className={HIGHLIGHT_MARK_CLASSES[seg.highlight]}
        >
          {node}
        </mark>
      );
    }

    return <React.Fragment key={idx}>{node}</React.Fragment>;
  });
}

export function renderRichInlineToHtml(
  raw: string,
  options?: { autoBoldLeadTerm?: boolean }
): string {
  const source = options?.autoBoldLeadTerm ? enhanceLeadTermMarkdown(raw) : raw;
  const segments = parseRichInlineSegments(source);
  if (segments.length === 0) return escapeHtml(raw || "");

  return segments
    .map((seg) => {
      let html = escapeHtml(seg.text);
      if (seg.code) {
        html = `<code class="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.88em] text-foreground">${html}</code>`;
      } else {
        if (seg.italic) {
          html = `<em class="italic">${html}</em>`;
        }
        if (seg.bold) {
          html = `<strong class="font-bold text-foreground">${html}</strong>`;
        }
      }
      if (seg.highlight) {
        const cls = HIGHLIGHT_MARK_CLASSES[seg.highlight];
        html = `<mark data-hl-color="${seg.highlight}" class="${cls}">${html}</mark>`;
      }
      return html;
    })
    .join("");
}

export interface EditableRichFieldProps {
  value: string;
  fieldPath: string;
  as?: "span" | "p" | "div" | "h2" | "h3";
  className?: string;
  isEditing?: boolean;
  autoBoldLeadTerm?: boolean;
  onFieldCommit?: (fieldPath: string, nextMarkdown: string) => void;
}

/**
 * Champ éditorial unifié :
 * - En lecture (isEditing=false) : rendu React déclaratif pur (compatible SSR/tests) +
 *   attributs `data-rem-field` permettant le surlignage/gras direct depuis la barre flottante.
 * - En édition sur place (isEditing=true) : `contentEditable` non-contrôlé hydraté par ref
 *   (zéro conflit avec la réconciliation React, zéro astérisque brut visible, sauvegarde immédiate).
 */
export const EditableRichField: React.FC<EditableRichFieldProps> = ({
  value,
  fieldPath,
  as = "span",
  className,
  isEditing = false,
  autoBoldLeadTerm = false,
  onFieldCommit,
}) => {
  const elRef = useRef<HTMLElement | null>(null);
  const isFocusedRef = useRef(false);
  const lastCommittedRef = useRef<string>(value);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushCommit = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const el = elRef.current;
    if (!el || !onFieldCommit) return;
    const serialized = serializeInlineElementToMarkdown(el);
    if (serialized !== lastCommittedRef.current) {
      lastCommittedRef.current = serialized;
      onFieldCommit(fieldPath, serialized);
    }
  };
  const flushCommitRef = useRef(flushCommit);
  flushCommitRef.current = flushCommit;

  useIsomorphicLayoutEffect(() => {
    if (!isEditing) {
      lastCommittedRef.current = value;
      return;
    }
    const el = elRef.current;
    if (!el) return;
    // Ne jamais écraser le DOM pendant la frappe active de l'utilisateur
    if (isFocusedRef.current && value === lastCommittedRef.current) return;
    // En édition, ne pas injecter de **...** synthétique via autoBoldLeadTerm (évite une mutation au focus/blur sans saisie)
    const targetHtml = renderRichInlineToHtml(value, { autoBoldLeadTerm: false });
    if (el.innerHTML !== targetHtml) {
      el.innerHTML = targetHtml;
    }
    lastCommittedRef.current = value;
  }, [value, isEditing, autoBoldLeadTerm]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
        flushCommitRef.current();
      }
    };
  }, []);

  if (!isEditing) {
    const Tag = as;
    return (
      <Tag
        key={value}
        data-rem-field={fieldPath}
        className={className}
      >
        {renderRichInlineNodes(value, { autoBoldLeadTerm })}
      </Tag>
    );
  }

  const Tag = as;
  const isSingleLineField = as === "span" || as === "h2" || as === "h3";
  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        elRef.current = node;
      }}
      data-rem-field={fieldPath}
      data-rem-editable="true"
      contentEditable
      suppressContentEditableWarning
      spellCheck
      onFocus={() => {
        isFocusedRef.current = true;
      }}
      onInput={() => {
        if (!onFieldCommit) return;
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
          flushCommit();
        }, 450);
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        flushCommit();
      }}
      onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
        if (isSingleLineField && e.key === "Enter") {
          e.preventDefault();
          elRef.current?.blur();
        } else if ((e.metaKey || e.ctrlKey) && (e.key === "b" || e.key === "B")) {
          e.preventDefault();
          document.execCommand("bold");
          flushCommit();
        } else if ((e.metaKey || e.ctrlKey) && (e.key === "i" || e.key === "I")) {
          e.preventDefault();
          document.execCommand("italic");
          flushCommit();
        }
      }}
      className={`${className || ""} outline-none rounded-[4px] transition-colors focus:bg-primary/[0.04] focus:ring-1 focus:ring-primary/35`}
    />
  );
};

/**
 * Extrait une chaîne causale / séquentielle exploitable en schéma vectoriel
 * (3 à 6 étapes distinctes séparées par `→`, `->`, `=>` ou `➔`), ou retourne `null`.
 */
export function extractCausalChain(
  statement: string,
  children: string[] = [],
  role?: string
): string[] | null {
  const splitArrows = (txt: string): string[] => {
    const plain = stripRichInlineMarkers(txt);
    const parts = plain
      .split(/\s*(?:→|➔|=>|->)\s*/)
      .map((p) => p.replace(/^[\d.)\-•◦\s]+/, "").replace(/[.;,]+$/, "").trim())
      .filter((p) => p.length >= 3 && p.length <= 120);
    return parts;
  };

  // 1. Chaîne explicite dans le statement (≥ 3 étapes)
  const fromStatement = splitArrows(statement);
  if (fromStatement.length >= 3 && fromStatement.length <= 6) {
    return fromStatement;
  }

  // 2. Chaîne explicite dans une des sous-puces (≥ 3 étapes)
  for (const child of children) {
    const fromChild = splitArrows(child);
    if (fromChild.length >= 3 && fromChild.length <= 6) {
      return fromChild;
    }
  }

  // 3. Bloc explicitement typé "process_or_mechanism" avec 3 à 5 étapes ordonnées dans children
  if (role === "process_or_mechanism" && children.length >= 3 && children.length <= 5) {
    const compactSteps = children
      .map((c) => {
        const plain = stripRichInlineMarkers(c)
          .replace(/^(?:étape\s*\d+|\d+[.)])\s*[-:—]?\s*/i, "")
          .trim();
        const colonIdx = plain.indexOf(":");
        if (colonIdx > 3 && colonIdx <= 44) {
          return plain.slice(0, colonIdx).trim();
        }
        return plain.length <= 68 ? plain : `${plain.slice(0, 64).trim()}…`;
      })
      .filter((s) => s.length >= 4);
    if (compactSteps.length >= 3) {
      return compactSteps;
    }
  }

  return null;
}

/**
 * Met à jour immuablement un champ précis d'un `CompiledSummaryDocument` à partir de son `fieldPath`.
 * Permet de conserver `remDocument` intact (schémas, badges d'annales, sourceRefs, rappels interactifs)
 * après toute mise en gras, surlignage ou correction directe sur la feuille.
 */
export function updateRemDocumentField(
  doc: CompiledSummaryDocument,
  fieldPath: string,
  nextValue: string
): CompiledSummaryDocument {
  if (!fieldPath || typeof nextValue !== "string") return doc;

  // 1. Titre d'un objectif : obj:{i}.title
  const objTitleMatch = fieldPath.match(/^obj:(\d+)\.title$/);
  if (objTitleMatch) {
    const oIdx = Number(objTitleMatch[1]);
    return {
      ...doc,
      objectives: doc.objectives.map((o, idx) =>
        idx === oIdx ? { ...o, verbatimTitle: nextValue } : o
      ),
    } as CompiledSummaryDocument;
  }

  // 2. Champ d'un bloc d'objectif : obj:{i}.block:{b}.{title|statement|child:c|table:...}
  const objBlockMatch = fieldPath.match(/^obj:(\d+)\.block:(\d+)\.(.+)$/);
  if (objBlockMatch) {
    const oIdx = Number(objBlockMatch[1]);
    const bIdx = Number(objBlockMatch[2]);
    const sub = objBlockMatch[3];

    const mutateBlock = <T extends CompiledSummaryDocument["objectives"][number]["blocks"][number]>(
      blk: T
    ): T => {
      if (sub === "title") return { ...blk, title: nextValue };
      if (sub === "statement") return { ...blk, statement: nextValue };
      const childMatch = sub.match(/^child:(\d+)$/);
      if (childMatch) {
        const cIdx = Number(childMatch[1]);
        return {
          ...blk,
          children: blk.children.map((c, idx) => (idx === cIdx ? nextValue : c)),
        };
      }
      const outlineLeadMatch = sub.match(/^outlineLead:(\d+)$/);
      if (outlineLeadMatch) {
        const oIdx = Number(outlineLeadMatch[1]);
        return {
          ...blk,
          outlineItems: (blk.outlineItems || []).map((it, idx) =>
            idx === oIdx ? { ...it, lead: nextValue } : it
          ),
        };
      }
      const outlineTextMatch = sub.match(/^outlineText:(\d+)$/);
      if (outlineTextMatch) {
        const oIdx = Number(outlineTextMatch[1]);
        return {
          ...blk,
          outlineItems: (blk.outlineItems || []).map((it, idx) =>
            idx === oIdx ? { ...it, text: nextValue } : it
          ),
        };
      }
      const outlineSubMatch = sub.match(/^outlineSub:(\d+):(\d+)$/);
      if (outlineSubMatch) {
        const oIdx = Number(outlineSubMatch[1]);
        const sIdx = Number(outlineSubMatch[2]);
        return {
          ...blk,
          outlineItems: (blk.outlineItems || []).map((it, idx) =>
            idx === oIdx
              ? {
                  ...it,
                  subItems: (it.subItems || []).map((s, si) =>
                    si === sIdx ? nextValue : s
                  ),
                }
              : it
          ),
        };
      }
      const thMatch = sub.match(/^table:h:(\d+)$/);
      if (thMatch && blk.table) {
        const hIdx = Number(thMatch[1]);
        return {
          ...blk,
          table: {
            ...blk.table,
            headers: blk.table.headers.map((h, idx) => (idx === hIdx ? nextValue : h)),
          },
        };
      }
      const tdMatch = sub.match(/^table:r:(\d+):c:(\d+)$/);
      if (tdMatch && blk.table) {
        const rIdx = Number(tdMatch[1]);
        const cIdx = Number(tdMatch[2]);
        return {
          ...blk,
          table: {
            ...blk.table,
            rows: blk.table.rows.map((row, ri) =>
              ri === rIdx
                ? row.map((cell, ci) => (ci === cIdx ? nextValue : cell))
                : row
            ),
          },
        };
      }
      return blk;
    };

    return {
      ...doc,
      objectives: doc.objectives.map((o, oi) =>
        oi === oIdx
          ? {
              ...o,
              blocks: o.blocks.map((b, bi) => (bi === bIdx ? mutateBlock(b) : b)),
            }
          : o
      ),
    } as CompiledSummaryDocument;
  }

  // 3. Nuances & Partie 2 (beyondSlidesInsights) Mode 1
  if (doc.mode === "objectives_verbatim") {
    const nuanceMatch = fieldPath.match(
      /^nuance:(\d+)\.(title|falseBelief|verifiedTruth)$/
    );
    if (nuanceMatch) {
      const nIdx = Number(nuanceMatch[1]);
      const key = nuanceMatch[2] as "title" | "falseBelief" | "verifiedTruth";
      const nextMode1: Mode1ObjectivesDocument = {
        ...doc,
        courseNuances: doc.courseNuances.map((n, idx) =>
          idx === nIdx ? { ...n, [key]: nextValue } : n
        ),
      };
      return nextMode1;
    }

    const insightMatch = fieldPath.match(
      /^insight:(\d+)\.(title|whyItMatters|practicalTakeaway)$/
    );
    if (insightMatch) {
      const iIdx = Number(insightMatch[1]);
      const key = insightMatch[2] as
        | "title"
        | "whyItMatters"
        | "practicalTakeaway";
      const nextMode1: Mode1ObjectivesDocument = {
        ...doc,
        beyondSlidesInsights: (doc.beyondSlidesInsights || []).map((ins, idx) =>
          idx === iIdx ? { ...ins, [key]: nextValue } : ins
        ),
      };
      return nextMode1;
    }
    return doc;
  }

  // 4. Champs spécifiques Mode 2
  const mode2Doc: Mode2StrategyDocument = doc;

  // 4a. Blocs hors-objectifs : out:{b}.{title|statement|child:c|table:...}
  const outMatch = fieldPath.match(/^out:(\d+)\.(.+)$/);
  if (outMatch) {
    const bIdx = Number(outMatch[1]);
    const sub = outMatch[2];
    return {
      ...mode2Doc,
      outsideObjectiveBlocks: mode2Doc.outsideObjectiveBlocks.map((blk, bi) => {
        if (bi !== bIdx) return blk;
        if (sub === "title") return { ...blk, title: nextValue };
        if (sub === "statement") return { ...blk, statement: nextValue };
        const childMatch = sub.match(/^child:(\d+)$/);
        if (childMatch) {
          const cIdx = Number(childMatch[1]);
          return {
            ...blk,
            children: blk.children.map((c, idx) => (idx === cIdx ? nextValue : c)),
          };
        }
        const thMatch = sub.match(/^table:h:(\d+)$/);
        if (thMatch && blk.table) {
          const hIdx = Number(thMatch[1]);
          return {
            ...blk,
            table: {
              ...blk.table,
              headers: blk.table.headers.map((h, idx) =>
                idx === hIdx ? nextValue : h
              ),
            },
          };
        }
        const tdMatch = sub.match(/^table:r:(\d+):c:(\d+)$/);
        if (tdMatch && blk.table) {
          const rIdx = Number(tdMatch[1]);
          const cIdx = Number(tdMatch[2]);
          return {
            ...blk,
            table: {
              ...blk.table,
              rows: blk.table.rows.map((row, ri) =>
                ri === rIdx
                  ? row.map((cell, ci) => (ci === cIdx ? nextValue : cell))
                  : row
              ),
            },
          };
        }
        return blk;
      }),
    };
  }

  // 4b. Matrice de confrontation
  if (mode2Doc.confrontationMatrix) {
    if (fieldPath === "matrix.title") {
      return {
        ...mode2Doc,
        confrontationMatrix: {
          ...mode2Doc.confrontationMatrix,
          title: nextValue,
        },
      };
    }
    const mCrit = fieldPath.match(/^matrix\.row:(\d+)\.criterion$/);
    if (mCrit) {
      const rIdx = Number(mCrit[1]);
      return {
        ...mode2Doc,
        confrontationMatrix: {
          ...mode2Doc.confrontationMatrix,
          rows: mode2Doc.confrontationMatrix.rows.map((r, ri) =>
            ri === rIdx ? { ...r, criterion: nextValue } : r
          ),
        },
      };
    }
    const mVal = fieldPath.match(/^matrix\.row:(\d+)\.val:(\d+)$/);
    if (mVal) {
      const rIdx = Number(mVal[1]);
      const cIdx = Number(mVal[2]);
      return {
        ...mode2Doc,
        confrontationMatrix: {
          ...mode2Doc.confrontationMatrix,
          rows: mode2Doc.confrontationMatrix.rows.map((r, ri) =>
            ri === rIdx
              ? {
                  ...r,
                  values: r.values.map((v, ci) => (ci === cIdx ? nextValue : v)),
                }
              : r
          ),
        },
      };
    }
  }

  // 4c. Pièges stratégiques
  const trapMatch = fieldPath.match(
    /^trap:(\d+)\.(title|falseBelief|verifiedTruth|formatAlert)$/
  );
  if (trapMatch) {
    const tIdx = Number(trapMatch[1]);
    const key = trapMatch[2] as
      | "title"
      | "falseBelief"
      | "verifiedTruth"
      | "formatAlert";
    return {
      ...mode2Doc,
      strategicTraps: mode2Doc.strategicTraps.map((t, idx) =>
        idx === tIdx ? { ...t, [key]: nextValue } : t
      ),
    };
  }

  // 4d. Étapes de la démarche opérationnelle
  const stepMatch = fieldPath.match(/^step:(\d+)\.(action|reflexDetail)$/);
  if (stepMatch) {
    const sIdx = Number(stepMatch[1]);
    const key = stepMatch[2] as "action" | "reflexDetail";
    return {
      ...mode2Doc,
      operationalPlaybook: {
        ...mode2Doc.operationalPlaybook,
        steps: mode2Doc.operationalPlaybook.steps.map((s, idx) =>
          idx === sIdx ? { ...s, [key]: nextValue } : s
        ),
      },
    };
  }

  return doc;
}
