// supabase/functions/_shared/summary-core/quality-gate.ts
// Quality Gate universel V3 (rem-v3-dual) — 100 % agnostique de la matière.
// Couvre Mode 1 (objectifs calibrés Bloom + zéro jargon d'examen) et
// Mode 2 (audit 100 % du cours, blocs hors-objectifs, matrice sans placeholder, démarche Jour J obligatoire).

import type {
  BeyondSlidesInsight,
  CompiledSummaryDocumentV3,
  RemBlock,
} from "./schema.ts";

export interface QualityViolation {
  code:
    | "BANNED_TEMPLATE_PHRASE"
    | "FORMAT_ONLY_TRAP"
    | "RAW_ARTIFACT_LEAK"
    | "RAW_LATEX_LEAK"
    | "INVALID_SOURCE_REF"
    | "UNGROUNDED_CONTENT"
    | "DUPLICATE_OBJECTIVE"
    | "EMPTY_OBJECTIVE"
    | "MODE1_EXAM_JARGON_LEAK"
    | "MODE1_EMPTY_INTRO_SHELL"
    | "MODE1_FORBIDDEN_ACTIVE_RECALL"
    | "STATEMENT_DUPLICATES_ITEMS"
    | "INLINE_LIST_IN_PROSE"
    | "MALFORMED_TABLE_CELL"
    | "MODE2_FAKE_EXAM_EVIDENCE"
    | "MODE2_MISSING_PLAYBOOK"
    | "MODE2_PLACEHOLDER_MATRIX";
  objectiveNumber?: number;
  detail: string;
}

/** Motifs strictement génériques / templates cassés (indépendants de toute matière) */
const UNIVERSAL_BANNED_TEMPLATES: Array<{ rx: RegExp; label: string }> = [
  { rx: /concentre les d[ée]finitions, crit[èe]res/i, label: "Phrase template répétitive" },
  { rx: /diagnostic diff[ée]rentiel majeur\s*\d/i, label: "Colonne placeholder non remplie" },
  { rx: /confusion classique en qcm [àa] [ée]carter syst[ée]matiquement/i, label: "Boîte piège hardcodée" },
  { rx: /r[ée]current en qcm\s*&\s*dossiers/i, label: "Statistique générique" },
  { rx: /sessions officielles ucad/i, label: "Référence d'annale fabriquée" },
  { rx: /profil [ée]pid[ée]miologique ou facteur d[ée]clenchant diff[ée]rent/i, label: "Cellule comparative vide" },
  { rx: /\[SUB\]|@SYNTHESE_META_/i, label: "Balise technique interne divulguée" },
];

/** Pièges qui parlent du format d'examen au lieu du fond du cours */
const FORMAT_ONLY_TRAP_REGEX =
  /(?:pi[èe]ge\s+de\s+["«]?(?:censure|groupage|jumelage|[ée]lection)|question\s+[àa]\s+censure|format\s+(?:de\s+)?(?:censure|groupage|jumelage|[ée]lection))\b/i;

/** Commandes LaTeX brutes interdites (doivent être en notation Unicode lisible) */
export const RAW_LATEX_REGEX =
  /\\(?:frac|text|mathrm|mathbf|sqrt|sum|int|alpha|beta|gamma|delta|mu|sigma|leq|geq|times|div|pm|rightarrow|leftarrow|cdot)\b/i;

/** Jargon d'annales/QCM interdit en Mode 1 (réservé au Mode 2) */
const MODE1_EXAM_JARGON_REGEX =
  /\b(?:tomb[ée]e?\s+(?:aux|en)\s+annales|probabilit[ée]\s+de\s+sortie|fr[ée]quence\s+aux\s+examens|distracteur\s+d['’]annale|sessions\s+d['’]examen|incidence\s+aux\s+annales)\b/i;

/** Phrases coquilles vides annonçant une liste amputée (détection anti-amputation Mode 1) */
const EMPTY_INTRO_SHELL_RX =
  /^(?:certains?\s+(?:signes|crit[èe]res|[ée]l[ée]ments|facteurs|examens|param[èe]tres|points)|plusieurs\s+(?:signes|facteurs|causes|formes|m[ée]canismes|crit[èe]res|examens)|il\s+existe\s+(?:plusieurs|diff[ée]rents|des)\s+|diff[ée]rents?\s+(?:types|formes|facteurs|m[ée]canismes|crit[èe]res)\s+(?:existent|peuvent|sont)|on\s+distingue\s+(?:plusieurs|diff[ée]rents))/i;

/** Phrase d'annonce générique se terminant par "suivants" sans aucun contenu dessous */
const FILLER_FOLLOWING_SHELL_RX =
  /^(?:[^.:\n]{3,120})\s+(?:est|sont|se\s+d[ée]fini(?:t|ssent)|repose(?:nt)?|comprend|comprennent|vise(?:nt)?|regroupe(?:nt)?|distingue(?:nt)?|comporte(?:nt)?)\s+(?:par\s+|sur\s+)?(?:les\s+)?(?:[ée]l[ée]ments|points|crit[èe]res|signes|examens|facteurs|objectifs|principes|causes|types|formes|modalit[ée]s|mesures|[ée]tapes)\s+suivants?\s*[.:]?$/i;

/** Placeholders d'entités génériques interdits dans la matrice de confrontation */
const PLACEHOLDER_ENTITY_REGEX =
  /^(?:entit[ée]\s*\d+|diff[ée]rentiel\s*\d+|option\s*\d+|item\s*\d+|diagnostic\s+diff[ée]rentiel\s+majeur\s*\d*)$/i;

function normalizeForGrounding(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function extractSignificantWords(text: string): Set<string> {
  return new Set(
    normalizeForGrounding(text)
      .split(" ")
      .filter((w) => w.length >= 4)
  );
}

function computeOverlapRatio(statement: string, itemsText: string): number {
  const sWords = extractSignificantWords(statement);
  if (sWords.size < 6) return 0;
  const iWords = extractSignificantWords(itemsText);
  let overlap = 0;
  for (const w of sWords) {
    if (iWords.has(w)) overlap++;
  }
  return overlap / sWords.size;
}

/** Détecte une liste écrasée en pavé de prose ("-Buts: ... -Mesures: ..." ou >= 3 "X : ... . Y : ...") */
function looksLikeInlineListInProse(statement: string): boolean {
  const trimmed = statement.trim();
  if (trimmed.length < 70) return false;

  const inlineDashes = trimmed.match(/(?:^|\s)-\s*[A-ZÀ-Ÿ]/g);
  if (inlineDashes && inlineDashes.length >= 2) return true;

  const colonClauses = trimmed.match(/(?:^|[.;])\s*[A-ZÀ-Ÿ][^.:;\n]{2,42}\s*:/g);
  if (colonClauses && colonClauses.length >= 3) return true;

  return false;
}

function hasUnbalancedParens(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (depth < 0) return true;
  }
  return depth !== 0;
}

/**
 * Vérifie que les mots-clés d'ancrage d'un bloc existent réellement dans le texte source
 * avec tolérance par radical (5 premiers caractères pour mots >= 6 car.).
 */
export function checkLexicalGrounding(
  anchorKeywords: string[],
  sourceText?: string
): boolean {
  const normalizedSourceText = sourceText ? normalizeForGrounding(sourceText) : "";
  if (!normalizedSourceText || normalizedSourceText.length < 100) return true;
  if (anchorKeywords.length === 0) return false;

  for (const kw of anchorKeywords) {
    const cleanKw = normalizeForGrounding(kw);
    if (cleanKw.length < 3) continue;
    if (normalizedSourceText.includes(cleanKw)) return true;

    const stems = cleanKw
      .split(" ")
      .filter((t) => t.length >= 4)
      .map((t) => (t.length >= 6 ? t.slice(0, 5) : t));

    if (stems.length > 0 && stems.every((stem) => normalizedSourceText.includes(stem))) {
      return true;
    }
  }
  return false;
}

export interface GenericObjectiveBatchItem {
  objectiveNumber: number;
  verbatimTitle: string;
  mappedRefs: number[];
  blocks: RemBlock[];
}

export function validateObjectiveBatchUniversal(
  objectives: GenericObjectiveBatchItem[],
  totalSourceUnits: number,
  rawSourceText?: string,
  options?: { forbidExamJargon?: boolean }
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const normalizedSource = rawSourceText ? normalizeForGrounding(rawSourceText) : undefined;

  for (const obj of objectives) {
    const serialized = JSON.stringify(obj);

    for (const { rx, label } of UNIVERSAL_BANNED_TEMPLATES) {
      if (rx.test(serialized)) {
        violations.push({
          code: "BANNED_TEMPLATE_PHRASE",
          objectiveNumber: obj.objectiveNumber,
          detail: `${label} dans Objectif ${obj.objectiveNumber}`,
        });
      }
    }

    if (FORMAT_ONLY_TRAP_REGEX.test(serialized)) {
      violations.push({
        code: "FORMAT_ONLY_TRAP",
        objectiveNumber: obj.objectiveNumber,
        detail: `Piège centré sur le format QCM détecté dans Objectif ${obj.objectiveNumber}`,
      });
    }

    if (RAW_LATEX_REGEX.test(serialized)) {
      violations.push({
        code: "RAW_LATEX_LEAK",
        objectiveNumber: obj.objectiveNumber,
        detail: `Commande LaTeX brute détectée dans Objectif ${obj.objectiveNumber}`,
      });
    }

    if (options?.forbidExamJargon && MODE1_EXAM_JARGON_REGEX.test(serialized)) {
      violations.push({
        code: "MODE1_EXAM_JARGON_LEAK",
        objectiveNumber: obj.objectiveNumber,
        detail: `Jargon d'annales/QCM détecté dans l'Objectif ${obj.objectiveNumber} en Mode 1`,
      });
    }

    const totalWords = obj.blocks
      .map((b) =>
        [
          b.title,
          b.statement,
          ...b.children,
          ...(b.outlineItems || []).flatMap((it) => [
            it.lead || "",
            it.text,
            ...(it.subItems || []),
          ]),
        ].join(" ")
      )
      .join(" ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

    const hasTable = obj.blocks.some((b) => Boolean(b.table && b.table.rows.length > 0));
    if (totalWords < 15 && !hasTable) {
      violations.push({
        code: "EMPTY_OBJECTIVE",
        objectiveNumber: obj.objectiveNumber,
        detail: `Objectif ${obj.objectiveNumber} quasi vide (${totalWords} mots)`,
      });
    }

    let ungroundedBlocks = 0;
    for (const block of obj.blocks) {
      if (options?.forbidExamJargon) {
        const trimmedStmt = (block.statement || "").trim();
        const outlineItems = block.outlineItems || [];
        const hasOutline = outlineItems.length > 0;
        const hasStatement = trimmedStmt.length >= 8;
        const hasBullets = block.children.length > 0;
        const hasList = hasOutline || hasBullets;
        const hasBlockTable = Boolean(block.table && block.table.rows.length > 0);

        if (!hasStatement && !hasList && !hasBlockTable) {
          violations.push({
            code: "EMPTY_OBJECTIVE",
            objectiveNumber: obj.objectiveNumber,
            detail: `Bloc totalement vide "${block.title}" dans l'Objectif ${obj.objectiveNumber}`,
          });
        }

        if (block.role === "active_recall") {
          violations.push({
            code: "MODE1_FORBIDDEN_ACTIVE_RECALL",
            objectiveNumber: obj.objectiveNumber,
            detail: `Bloc active_recall interdit en Mode 1 dans "${block.title}" (utiliser context_recall ou contenu direct)`,
          });
        }

        if (!hasList && !hasBlockTable && trimmedStmt.length > 0) {
          const statementWords = trimmedStmt.split(/\s+/).filter(Boolean).length;
          const isEmptyShell =
            statementWords < 22 &&
            ((!trimmedStmt.includes(":") && EMPTY_INTRO_SHELL_RX.test(trimmedStmt)) ||
              FILLER_FOLLOWING_SHELL_RX.test(trimmedStmt));
          if (isEmptyShell) {
            violations.push({
              code: "MODE1_EMPTY_INTRO_SHELL",
              objectiveNumber: obj.objectiveNumber,
              detail: `Bloc coquille vide sans liste ni tableau ("${block.title}") — restituer intégralement les éléments du cours`,
            });
          }
        }

        // Anti-doublon interne : statement qui répète >= 55 % des mots de ses puces/outlineItems
        if (trimmedStmt.length >= 45 && hasList) {
          const itemsBlob = hasOutline
            ? outlineItems
                .map((it) => [it.lead || "", it.text, ...(it.subItems || [])].join(" "))
                .join(" ")
            : block.children.join(" ");
          const ratio = computeOverlapRatio(trimmedStmt, itemsBlob);
          if (ratio >= 0.55) {
            violations.push({
              code: "STATEMENT_DUPLICATES_ITEMS",
              objectiveNumber: obj.objectiveNumber,
              detail: `Bloc "${block.title}" : le paragraphe répète ${Math.round(
                ratio * 100
              )} % des puces dessous. Supprime la redite (garde soit la prose, soit les outlineItems avec statement="").`,
            });
          }
        }

        // Anti-pavé déguisé : liste écrasée dans un paragraphe au lieu d'outlineItems
        if (looksLikeInlineListInProse(trimmedStmt)) {
          violations.push({
            code: "INLINE_LIST_IN_PROSE",
            objectiveNumber: obj.objectiveNumber,
            detail: `Bloc "${block.title}" : plusieurs catégories/tirets sont écrasés dans un seul paragraphe. Convertis en presentationMode="outline" avec outlineItems structurés et statement="".`,
          });
        }

        // Intégrité des cellules de tableau (zéro colonne manquante ni parenthèse tronquée)
        if (block.table) {
          for (let r = 0; r < block.table.rows.length; r++) {
            const row = block.table.rows[r];
            if (row.length !== block.table.headers.length) {
              violations.push({
                code: "MALFORMED_TABLE_CELL",
                objectiveNumber: obj.objectiveNumber,
                detail: `Tableau "${block.title}" ligne ${r + 1} : ${row.length} colonnes au lieu de ${block.table.headers.length}`,
              });
            }
            for (const cell of row) {
              if (hasUnbalancedParens(cell)) {
                violations.push({
                  code: "MALFORMED_TABLE_CELL",
                  objectiveNumber: obj.objectiveNumber,
                  detail: `Tableau "${block.title}" : cellule tronquée ou parenthèse non fermée ("${cell.slice(0, 45)}")`,
                });
              }
            }
          }
        }
      }
      if (block.sourceRefs.some((r) => r < 1 || r > totalSourceUnits)) {
        violations.push({
          code: "INVALID_SOURCE_REF",
          objectiveNumber: obj.objectiveNumber,
          detail: `Référence source hors bornes [${block.sourceRefs.join(",")}] (max ${totalSourceUnits}) dans "${block.title}"`,
        });
      }
      if (/\*{2,}$|^\*{2,}/.test(block.title.trim())) {
        violations.push({
          code: "RAW_ARTIFACT_LEAK",
          objectiveNumber: obj.objectiveNumber,
          detail: `Astérisques Markdown orphelins dans "${block.title}"`,
        });
      }
      if (!checkLexicalGrounding(block.anchorKeywords, normalizedSource)) {
        ungroundedBlocks++;
      }
    }

    if (obj.blocks.length >= 2 && ungroundedBlocks > obj.blocks.length / 2) {
      violations.push({
        code: "UNGROUNDED_CONTENT",
        objectiveNumber: obj.objectiveNumber,
        detail: `${ungroundedBlocks}/${obj.blocks.length} blocs de l'Objectif ${obj.objectiveNumber} n'ont aucun ancrage lexical dans le cours source (dérive probable)`,
      });
    }
  }

  return violations;
}

export function validateOutsideObjectiveBlocks(
  blocks: RemBlock[],
  totalSourceUnits: number,
  rawSourceText?: string
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const normalizedSource = rawSourceText ? normalizeForGrounding(rawSourceText) : undefined;

  for (const block of blocks) {
    if (block.sourceRefs.some((r) => r < 1 || r > totalSourceUnits)) {
      violations.push({
        code: "INVALID_SOURCE_REF",
        detail: `Bloc hors-objectifs "${block.title}" contient une référence hors bornes [${block.sourceRefs.join(",")}]`,
      });
    }
    if (/\*{2,}$|^\*{2,}/.test(block.title.trim())) {
      violations.push({
        code: "RAW_ARTIFACT_LEAK",
        detail: `Astérisques Markdown orphelins dans le bloc hors-objectifs "${block.title}"`,
      });
    }
    const blockSerialized = JSON.stringify(block);
    if (RAW_LATEX_REGEX.test(blockSerialized)) {
      violations.push({
        code: "RAW_LATEX_LEAK",
        detail: `Commande LaTeX brute dans le bloc hors-objectifs "${block.title}"`,
      });
    }
    for (const { rx, label } of UNIVERSAL_BANNED_TEMPLATES) {
      if (rx.test(blockSerialized)) {
        violations.push({
          code: "BANNED_TEMPLATE_PHRASE",
          detail: `${label} dans le bloc hors-objectifs "${block.title}"`,
        });
      }
    }
    if (
      normalizedSource &&
      !checkLexicalGrounding(block.anchorKeywords, normalizedSource)
    ) {
      violations.push({
        code: "UNGROUNDED_CONTENT",
        detail: `Le bloc hors-objectifs "${block.title}" n'est pas ancré dans le cours source`,
      });
    }
  }

  return violations;
}

export function validateBeyondSlidesInsights(
  insights: BeyondSlidesInsight[],
  totalSourceUnits: number
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  if (!insights || insights.length === 0) return violations;

  for (const ins of insights) {
    const serialized = JSON.stringify(ins);
    for (const { rx, label } of UNIVERSAL_BANNED_TEMPLATES) {
      if (rx.test(serialized)) {
        violations.push({
          code: "BANNED_TEMPLATE_PHRASE",
          detail: `${label} dans beyondSlidesInsights ("${ins.title}")`,
        });
      }
    }
    if (FORMAT_ONLY_TRAP_REGEX.test(serialized)) {
      violations.push({
        code: "FORMAT_ONLY_TRAP",
        detail: `L'éclairage "${ins.title}" porte sur un format QCM au lieu du fond`,
      });
    }
    if (MODE1_EXAM_JARGON_REGEX.test(serialized)) {
      violations.push({
        code: "MODE1_EXAM_JARGON_LEAK",
        detail: `Jargon d'annales détecté dans beyondSlidesInsights ("${ins.title}")`,
      });
    }
    if (RAW_LATEX_REGEX.test(serialized)) {
      violations.push({
        code: "RAW_LATEX_LEAK",
        detail: `Commande LaTeX brute dans beyondSlidesInsights ("${ins.title}")`,
      });
    }
    if (ins.sourceRefs.some((r) => r < 1 || r > totalSourceUnits)) {
      violations.push({
        code: "INVALID_SOURCE_REF",
        detail: `Référence source hors bornes [${ins.sourceRefs.join(",")}] dans l'éclairage "${ins.title}"`,
      });
    }
  }
  return violations;
}

export function validateCompiledSummaryV3(
  doc: CompiledSummaryDocumentV3,
  examFilesProvidedCount: number,
  rawSourceText?: string
): QualityViolation[] {
  const violations: QualityViolation[] = [];

  violations.push(
    ...validateObjectiveBatchUniversal(
      doc.objectives,
      doc.totalSourceUnits,
      rawSourceText,
      { forbidExamJargon: doc.mode === "objectives_verbatim" }
    )
  );

  // Doublons d'objectifs
  const seen = new Set<number>();
  for (const obj of doc.objectives) {
    if (seen.has(obj.objectiveNumber)) {
      violations.push({
        code: "DUPLICATE_OBJECTIVE",
        objectiveNumber: obj.objectiveNumber,
        detail: `Objectif ${obj.objectiveNumber} dupliqué`,
      });
    }
    seen.add(obj.objectiveNumber);
  }

  // --- CONTRÔLES SPÉCIFIQUES MODE 1 ---
  if (doc.mode === "objectives_verbatim") {
    const nuancesSerialized = JSON.stringify(doc.courseNuances);
    for (const { rx, label } of UNIVERSAL_BANNED_TEMPLATES) {
      if (rx.test(nuancesSerialized)) {
        violations.push({
          code: "BANNED_TEMPLATE_PHRASE",
          detail: `${label} dans courseNuances`,
        });
      }
    }
    if (FORMAT_ONLY_TRAP_REGEX.test(nuancesSerialized)) {
      violations.push({
        code: "FORMAT_ONLY_TRAP",
        detail: "Une nuance du cours porte sur le format QCM au lieu du fond",
      });
    }
    if (MODE1_EXAM_JARGON_REGEX.test(nuancesSerialized)) {
      violations.push({
        code: "MODE1_EXAM_JARGON_LEAK",
        detail: "Jargon d'annales détecté dans courseNuances en Mode 1",
      });
    }
    if (RAW_LATEX_REGEX.test(nuancesSerialized)) {
      violations.push({
        code: "RAW_LATEX_LEAK",
        detail: "Commande LaTeX brute dans courseNuances",
      });
    }
    for (const nuance of doc.courseNuances) {
      if (nuance.sourceRefs.some((r) => r < 1 || r > doc.totalSourceUnits)) {
        violations.push({
          code: "INVALID_SOURCE_REF",
          detail: `Référence source hors bornes [${nuance.sourceRefs.join(",")}] dans la nuance "${nuance.title}"`,
        });
      }
    }
    violations.push(
      ...validateBeyondSlidesInsights(
        doc.beyondSlidesInsights || [],
        doc.totalSourceUnits
      )
    );
    return violations;
  }

  // --- CONTRÔLES SPÉCIFIQUES MODE 2 ---
  if (examFilesProvidedCount === 0) {
    if (doc.examForensics.status === "matched") {
      violations.push({
        code: "MODE2_FAKE_EXAM_EVIDENCE",
        detail: "Audit marqué 'matched' alors qu'aucune annale n'a été importée",
      });
    }
    const hasFakeProven =
      doc.objectives.some(
        (o) =>
          o.yieldStatus === "proven_high_yield" ||
          o.yieldStatus === "proven_tested" ||
          o.examHitsCount > 0 ||
          o.blocks.some((b) => b.examHits.length > 0)
      ) ||
      doc.outsideObjectiveBlocks.length > 0 ||
      doc.strategicTraps.some((t) => t.origin === "verified_exam_distractor");
    if (hasFakeProven) {
      violations.push({
        code: "MODE2_FAKE_EXAM_EVIDENCE",
        detail: "Preuves d'annales fabriquées alors qu'aucun fichier d'annale n'a été fourni",
      });
    }
  }

  // Blocs hors-objectifs tombés aux annales (validation unifiée avec la Passe 2)
  violations.push(
    ...validateOutsideObjectiveBlocks(
      doc.outsideObjectiveBlocks,
      doc.totalSourceUnits,
      rawSourceText
    )
  );

  // Matrice de confrontation (si présente)
  if (doc.confrontationMatrix) {
    const m = doc.confrontationMatrix;
    const matrixSerialized = JSON.stringify(m);
    for (const { rx, label } of UNIVERSAL_BANNED_TEMPLATES) {
      if (rx.test(matrixSerialized)) {
        violations.push({
          code: "BANNED_TEMPLATE_PHRASE",
          detail: `${label} dans confrontationMatrix`,
        });
      }
    }
    if (RAW_LATEX_REGEX.test(matrixSerialized)) {
      violations.push({
        code: "RAW_LATEX_LEAK",
        detail: "Commande LaTeX brute dans confrontationMatrix",
      });
    }
    if (m.comparedEntities.some((e) => PLACEHOLDER_ENTITY_REGEX.test(e.trim()))) {
      violations.push({
        code: "MODE2_PLACEHOLDER_MATRIX",
        detail: "Entité placeholder générique détectée dans la matrice de confrontation",
      });
    }
    if (m.sourceRefs.some((r) => r < 1 || r > doc.totalSourceUnits)) {
      violations.push({
        code: "INVALID_SOURCE_REF",
        detail: `Référence source hors bornes [${m.sourceRefs.join(",")}] dans la matrice de confrontation`,
      });
    }
  }

  // Pièges stratégiques
  for (const trap of doc.strategicTraps) {
    const coreTrapText = `${trap.title} ${trap.falseBelief} ${trap.verifiedTruth}`;
    for (const { rx, label } of UNIVERSAL_BANNED_TEMPLATES) {
      if (rx.test(coreTrapText)) {
        violations.push({
          code: "BANNED_TEMPLATE_PHRASE",
          detail: `${label} dans le piège "${trap.title}"`,
        });
      }
    }
    if (FORMAT_ONLY_TRAP_REGEX.test(coreTrapText)) {
      violations.push({
        code: "FORMAT_ONLY_TRAP",
        detail: `Le piège stratégique "${trap.title}" porte sur le format QCM au lieu du fond`,
      });
    }
    if (RAW_LATEX_REGEX.test(coreTrapText)) {
      violations.push({
        code: "RAW_LATEX_LEAK",
        detail: `Commande LaTeX brute dans le piège "${trap.title}"`,
      });
    }
    if (trap.sourceRefs.some((r) => r < 1 || r > doc.totalSourceUnits)) {
      violations.push({
        code: "INVALID_SOURCE_REF",
        detail: `Référence source hors bornes [${trap.sourceRefs.join(",")}] dans le piège "${trap.title}"`,
      });
    }
  }

  // Démarche opérationnelle Jour J (OBLIGATOIRE en Mode 2)
  if (!doc.operationalPlaybook || doc.operationalPlaybook.steps.length < 3) {
    violations.push({
      code: "MODE2_MISSING_PLAYBOOK",
      detail: "La démarche opérationnelle en examen doit comporter au moins 3 étapes concrètes",
    });
  } else {
    const playbookSerialized = JSON.stringify(doc.operationalPlaybook);
    if (RAW_LATEX_REGEX.test(playbookSerialized)) {
      violations.push({
        code: "RAW_LATEX_LEAK",
        detail: "Commande LaTeX brute dans operationalPlaybook",
      });
    }
    for (const step of doc.operationalPlaybook.steps) {
      if (step.sourceRefs.some((r) => r < 1 || r > doc.totalSourceUnits)) {
        violations.push({
          code: "INVALID_SOURCE_REF",
          detail: `Référence source hors bornes [${step.sourceRefs.join(",")}] dans l'étape ${step.stepNumber} de la démarche`,
        });
      }
    }
  }

  return violations;
}
