// supabase/functions/_shared/qcm-v3-rigor-engine.ts
// ============================================================================
// DAWJANG QCM v3 — EXIGENCE INHÉRENTE (NBME/UWORLD/AMBOSS) & MULTI-COUVERTURES
// - Zéro niveau de difficulté choisissable (aucun court-circuit de règles)
// - Extraction exhaustive multi-fenêtres : prose + tableaux + schémas + seuils
// - Planification par cycle (C1..CN) avec ordre progressive / reverse / random
// - Calculateur mathématique strict du % de couverture & de la pastille 100 %
// ============================================================================

import {
  computeNgramCosineSimilarity,
  extractSignificantTokens,
  fnv1aHash,
  type AtomRole,
  type CognitiveAngle,
  type CourseDocumentUnit,
  type CourseSegmentV2,
  type DomainProfile,
  type KnowledgeAtom,
  type LedgerEntryV2,
  type NormalizedQuestionV2,
  type OptionLetterV2,
  type QcmModeV2,
  type QuestionArchetypeV2,
  type RigorCheckResult,
} from "./qcm-v2-core.ts";

export type TraversalOrder = "progressive" | "reverse" | "random";
export type AtomElementType = "prose" | "table" | "schema_figure" | "threshold_rule";

export interface ExhaustiveAtomV3 extends KnowledgeAtom {
  elementType: AtomElementType;
  pageOrSlideOrder: number;
}

export interface CycleCoverageMetrics {
  totalAtoms: number;
  coveredAtoms: number;
  totalUnits: number;
  coveredUnits: number;
  coveragePct: number;
  isFullyCovered: boolean;
  remainingAtomsCount: number;
  remainingUnitIndices: number[];
}

export interface PlannedSlotV3 {
  slotIndex: number;
  archetype: QuestionArchetypeV2;
  cognitiveAngle: CognitiveAngle;
  targetAtoms: ExhaustiveAtomV3[];
  cycleNumber: number;
  targetCodeHint?: OptionLetterV2;
}

// ============================================================================
// 1. DÉCOUPAGE EN FENÊTRES D'EXTRACTION EXHAUSTIVE (TOUTES PAGES / TABLEAUX / SCHÉMAS)
// ============================================================================

export function buildSegmentExtractionWindows(
  segment: CourseSegmentV2,
  allDocumentUnits?: CourseDocumentUnit[]
): Array<{ windowIndex: number; unitIndices: number[]; text: string }> {
  const { startUnit, endUnit } = segment.sourceRange;
  const matchingUnits = (allDocumentUnits || [])
    .filter((u) => u.unitIndex >= startUnit && u.unitIndex <= endUnit && u.wordCount >= 8)
    .sort((a, b) => a.unitIndex - b.unitIndex);

  if (matchingUnits.length > 0) {
    const windows: Array<{ windowIndex: number; unitIndices: number[]; text: string }> = [];
    let buf: CourseDocumentUnit[] = [];
    let words = 0;

    const flush = () => {
      if (buf.length === 0) return;
      windows.push({
        windowIndex: windows.length,
        unitIndices: buf.map((u) => u.unitIndex),
        text: buf
          .map((u) => `[${u.label}${u.heading ? ` — ${u.heading}` : ""}]\n${u.text}`)
          .join("\n\n"),
      });
      buf = [];
      words = 0;
    };

    for (const u of matchingUnits) {
      if (
        buf.length >= 8 ||
        (buf.length >= 4 && words >= 450) ||
        (buf.length > 0 && words + u.wordCount > 1150)
      ) {
        flush();
      }
      buf.push(u);
      words += u.wordCount;
    }
    flush();
    if (windows.length > 0) return windows;
  }

  const paragraphs = segment.content.split(/\n{2,}/).filter((p) => p.trim().length > 15);
  const windows: Array<{ windowIndex: number; unitIndices: number[]; text: string }> = [];
  let buf: string[] = [];
  let words = 0;
  for (const p of paragraphs) {
    const w = p.split(/\s+/).filter(Boolean).length;
    if (buf.length > 0 && words + w > 1050) {
      const estUnit = Math.min(endUnit, startUnit + windows.length);
      windows.push({
        windowIndex: windows.length,
        unitIndices: [estUnit],
        text: buf.join("\n\n"),
      });
      buf = [];
      words = 0;
    }
    buf.push(p);
    words += w;
  }
  if (buf.length > 0) {
    const estUnit = Math.min(endUnit, startUnit + windows.length);
    windows.push({
      windowIndex: windows.length,
      unitIndices: [estUnit],
      text: buf.join("\n\n"),
    });
  }
  return windows.length > 0
    ? windows
    : [{ windowIndex: 0, unitIndices: [startUnit], text: segment.content.slice(0, 12000) }];
}

export function buildExhaustiveWindowAtomPrompt(params: {
  courseTitle: string;
  segment: CourseSegmentV2;
  window: { windowIndex: number; unitIndices: number[]; text: string };
  totalWindows: number;
  domain: DomainProfile;
}): { systemPrompt: string; userPrompt: string } {
  const { courseTitle, segment, window: win, totalWindows, domain } = params;

  const systemPrompt = `Tu es un extracteur exhaustif de connaissances universitaires (${domain.disciplineLabel}).
Ta mission : transformer 100 % du contenu évaluable de cette fenêtre de cours (chaque règle, chaque mécanisme, chaque ligne de tableau, chaque légende ou relation de schéma/diagramme, chaque seuil, chaque exception) en puces atomiques précises.
AUCUNE notion dense, AUCUN tableau, AUCUN schéma ne doit être sauté.

RÔLES ("role") :
- "definition_seuil" | "mecanisme_causal" | "differentiel_comparaison" | "exception_piege" | "procedure_decision" | "classification_association"

TYPES D'ÉLÉMENT ("elementType") :
- "prose" : texte ou liste structurée
- "table" : donnée comparative ou cellule issue d'un tableau
- "schema_figure" : relation, flèche, étape ou légende issue d'un schéma / graphique / figure
- "threshold_rule" : chiffre exact, formule, délai, critère ou borne restrictive

RÈGLES :
1. 100 % fidèle au texte fourni. N'invente rien hors-cours.
2. Indique exactement "unitIndex" (numéro de Page ou Diapositive entre crochets) pour le tracking de couverture.
3. Renseigne "confusableWith" avec 1 à 3 notions voisines du cours pour construire des distracteurs redoutables.

Retourne UNIQUEMENT un JSON strict :
{
  "atoms": [
    {
      "role": "definition_seuil",
      "elementType": "threshold_rule",
      "concept": "Intitulé précis (3-7 mots)",
      "coreFact": "Fait atomique complet et autonome",
      "criticalDetail": "Valeur exacte, condition, exception ou borne",
      "confusableWith": ["Notion proche A", "Notion proche B"],
      "unitIndex": ${win.unitIndices[0] || segment.sourceRange.startUnit},
      "verbatimQuote": "Extrait court vérifiable (<= 160 car.)"
    }
  ]
}`;

  const userPrompt = `COURS : « ${courseTitle} »
PARTIE ${segment.index + 1} : « ${segment.title} » — Fenêtre ${win.windowIndex + 1}/${totalWindows} (Unités ${win.unitIndices.join(", ")})

CONTENU COMPLET DE LA FENÊTRE :
${win.text.slice(0, 14000)}`;

  return { systemPrompt, userPrompt };
}

export function sanitizeExhaustiveAtomsV3(
  segmentId: string,
  fallbackUnitIndex: number,
  rawAtoms: unknown[],
  startCounter = 0
): ExhaustiveAtomV3[] {
  const validRoles = new Set<AtomRole>([
    "definition_seuil",
    "mecanisme_causal",
    "differentiel_comparaison",
    "exception_piege",
    "procedure_decision",
    "classification_association",
  ]);
  const validElements = new Set<AtomElementType>([
    "prose",
    "table",
    "schema_figure",
    "threshold_rule",
  ]);

  const out: ExhaustiveAtomV3[] = [];
  const seen = new Set<string>();

  for (const raw of rawAtoms || []) {
    const a = raw as Record<string, unknown> | null;
    if (!a || typeof a !== "object") continue;
    const concept = String(a.concept || "").trim();
    const coreFact = String(a.coreFact || "").trim();
    if (concept.length < 3 || coreFact.length < 16) continue;

    const dedup = fnv1aHash(`${concept}::${coreFact}`);
    if (seen.has(dedup)) continue;
    seen.add(dedup);

    const role: AtomRole = validRoles.has(String(a.role) as AtomRole)
      ? (String(a.role) as AtomRole)
      : "definition_seuil";
    const elementType: AtomElementType = validElements.has(String(a.elementType) as AtomElementType)
      ? (String(a.elementType) as AtomElementType)
      : /\b\d+(?:[.,]\d+)?\s*(?:%|[a-zA-Zµ/]{1,5})\b/.test(coreFact)
      ? "threshold_rule"
      : "prose";

    const uNum = Number(a.unitIndex);
    const unitIndex = Number.isFinite(uNum) && uNum > 0 ? Math.floor(uNum) : fallbackUnitIndex;
    const confusableWith = Array.isArray(a.confusableWith)
      ? a.confusableWith.map((x) => String(x || "").trim()).filter((x) => x.length >= 2).slice(0, 4)
      : [];

    const seq = startCounter + out.length + 1;
    out.push({
      atomId: `${segmentId}_a${String(seq).padStart(3, "0")}`,
      segmentId,
      role,
      elementType,
      concept: concept.slice(0, 90),
      coreFact: coreFact.slice(0, 380),
      criticalDetail: a.criticalDetail ? String(a.criticalDetail).trim().slice(0, 220) : undefined,
      confusableWith,
      unitIndex,
      pageOrSlideOrder: unitIndex * 1000 + seq,
      verbatimQuote: String(a.verbatimQuote || coreFact).trim().slice(0, 180),
    });
  }
  return out;
}

export interface WindowAtomGateReport {
  passed: boolean;
  minExpected: number;
  actualCount: number;
  missingElements: string[];
}

/**
 * Gate Qualitatif & Quantitatif RemNote par fenêtre :
 * - Vérifie que le volume d'atomes est proportionnel à la densité réelle de la fenêtre
 *   (empêche une fausse couverture à 100 % sur seulement 3 notions extraites d'un gros bloc).
 * - Vérifie que les tableaux, seuils chiffrés et schémas présents dans la fenêtre ont bien
 *   été convertis en puces dédiées.
 */
export function auditWindowAtomsGateV3(
  windowText: string,
  extractedAtoms: ExhaustiveAtomV3[]
): WindowAtomGateReport {
  const words = (windowText || "").split(/\s+/).filter(Boolean).length;
  const minExpected = Math.max(4, Math.min(18, Math.round(words / 95)));
  const missingElements: string[] = [];

  const hasTabularCue =
    /\|[^|\n]+\|/.test(windowText) ||
    /\btableau\s+(?:\d+|comparatif|r[ée]capitulatif|synth[ée]tique|ci[-\s]?dessous|suivant|des\s)/i.test(
      windowText
    );
  const hasSchemaCue =
    /\b(sch[ée]ma|diagramme|algorithme|arbre\s+d[ée]cisionnel|fig\.?\s*\d+|figure\s+\d+)\b/i.test(
      windowText
    );
  const numericHits = (
    windowText.match(
      /\b\d+(?:[.,]\d+)?\s*(?:%|mg|g\/l|g\/dl|mmol|µmol|mmhg|ans|jours|heures|mois|ui\/kg)\b/gi
    ) || []
  ).length;

  if (hasTabularCue && !extractedAtoms.some((a) => a.elementType === "table")) {
    missingElements.push("données de tableaux présentes dans cette fenêtre");
  }
  if (hasSchemaCue && !extractedAtoms.some((a) => a.elementType === "schema_figure")) {
    missingElements.push("relations ou étapes de schémas/figures présentes dans cette fenêtre");
  }
  if (numericHits >= 3 && !extractedAtoms.some((a) => a.elementType === "threshold_rule")) {
    missingElements.push("seuils chiffrés et bornes critiques");
  }

  const meetsQuantity = extractedAtoms.length >= Math.ceil(minExpected * 0.65);
  return {
    passed: meetsQuantity && missingElements.length === 0,
    minExpected,
    actualCount: extractedAtoms.length,
    missingElements,
  };
}

/**
 * Déduplique les puces RemNote entre fenêtres adjacentes pour garantir un dénominateur
 * `total_atoms` dense, honnête et sans doublons artificiels.
 */
export function deduplicateExhaustiveAtomsV3(atoms: ExhaustiveAtomV3[]): ExhaustiveAtomV3[] {
  const kept: ExhaustiveAtomV3[] = [];
  for (const cand of atoms) {
    const candText = `${cand.concept} ${cand.coreFact}`;
    const isDup = kept.some(
      (prev) =>
        computeNgramCosineSimilarity(candText, `${prev.concept} ${prev.coreFact}`) >= 0.82
    );
    if (!isDup) kept.push(cand);
  }
  return kept;
}

// ============================================================================
// 2. CALCULATEUR MATHÉMATIQUE STRICT DE LA COUVERTURE (ZERO FAKE 100 %)
// ============================================================================

export function computeCycleCoverage(params: {
  allAtoms: ExhaustiveAtomV3[];
  coveredAtomIds: string[];
  evaluableUnitIndices: number[];
  coveredUnitIndices: number[];
}): CycleCoverageMetrics {
  const validAtomSet = new Set(params.allAtoms.map((a) => a.atomId));
  const coveredAtomSet = new Set(params.coveredAtomIds.filter((id) => validAtomSet.has(id)));

  const evalUnits =
    params.evaluableUnitIndices.length > 0
      ? Array.from(new Set(params.evaluableUnitIndices)).sort((a, b) => a - b)
      : Array.from(
          new Set(
            params.allAtoms
              .map((a) => a.unitIndex)
              .filter((u): u is number => typeof u === "number" && u > 0)
          )
        ).sort((a, b) => a - b);

  const evalUnitSet = new Set(evalUnits);
  const coveredUnitSet = new Set(
    params.coveredUnitIndices.filter((u) => evalUnitSet.has(u))
  );

  for (const atom of params.allAtoms) {
    if (coveredAtomSet.has(atom.atomId) && atom.unitIndex && evalUnitSet.has(atom.unitIndex)) {
      coveredUnitSet.add(atom.unitIndex);
    }
  }

  const totalAtoms = validAtomSet.size;
  const coveredAtoms = coveredAtomSet.size;
  const totalUnits = Math.max(1, evalUnitSet.size);
  const coveredUnits = Math.min(totalUnits, coveredUnitSet.size);

  if (totalAtoms === 0) {
    return {
      totalAtoms: 0,
      coveredAtoms: 0,
      totalUnits,
      coveredUnits: 0,
      coveragePct: 0,
      isFullyCovered: false,
      remainingAtomsCount: 0,
      remainingUnitIndices: evalUnits,
    };
  }

  const atomRatio = coveredAtoms / totalAtoms;
  const unitRatio = coveredUnits / totalUnits;
  const rawPct = Math.min(atomRatio, unitRatio) * 100;
  const isFullyCovered = coveredAtoms >= totalAtoms && coveredUnits >= totalUnits;
  const coveragePct = isFullyCovered ? 100 : Math.min(99.5, Number(rawPct.toFixed(1)));
  const remainingUnitIndices = evalUnits.filter((u) => !coveredUnitSet.has(u));

  return {
    totalAtoms,
    coveredAtoms,
    totalUnits,
    coveredUnits,
    coveragePct,
    isFullyCovered,
    remainingAtomsCount: Math.max(0, totalAtoms - coveredAtoms),
    remainingUnitIndices,
  };
}

// ============================================================================
// 3. PLANIFICATEUR MULTI-COUVERTURES (C1, C2 ... C15+ | PROGRESSIF / INVERSÉ / ALÉATOIRE)
// ============================================================================

const CYCLE_ANGLE_ROTATION: readonly CognitiveAngle[] = [
  "differentiel_piege",
  "causalite_mecanisme",
  "application_situation",
  "exception_limite",
  "seuil_borne",
  "synthese_croisee",
];

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const copy = [...items];
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  for (let i = copy.length - 1; i > 0; i--) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519);
    const j = (seed >>> 0) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function planCycleBatchV3(params: {
  allAtoms: ExhaustiveAtomV3[];
  activeCoveredAtomIds: string[];
  requestedCount: number;
  archetypesSchedule: QuestionArchetypeV2[];
  mode: QcmModeV2;
  cycleNumber: number;
  traversalOrder: TraversalOrder;
  ledger: LedgerEntryV2[];
}): PlannedSlotV3[] {
  const {
    allAtoms,
    activeCoveredAtomIds,
    requestedCount,
    archetypesSchedule,
    mode,
    cycleNumber,
    traversalOrder,
    ledger,
  } = params;

  if (allAtoms.length === 0) return [];

  const coveredInCycle = new Set(activeCoveredAtomIds);
  const uncovered = allAtoms.filter((a) => !coveredInCycle.has(a.atomId));
  const poolBase = uncovered.length > 0 ? uncovered : [...allAtoms];

  let orderedPool: ExhaustiveAtomV3[];
  if (traversalOrder === "reverse") {
    orderedPool = [...poolBase].sort((a, b) => b.pageOrSlideOrder - a.pageOrSlideOrder);
  } else if (traversalOrder === "random") {
    orderedPool = deterministicShuffle(
      poolBase,
      `cycle_${cycleNumber}_len_${activeCoveredAtomIds.length}_${ledger.length}`
    );
  } else {
    orderedPool = [...poolBase].sort((a, b) => a.pageOrSlideOrder - b.pageOrSlideOrder);
  }

  const pastAnglesByAtom = new Map<string, Set<CognitiveAngle>>();
  for (const entry of ledger) {
    for (const id of entry.atomIds || []) {
      if (!pastAnglesByAtom.has(id)) pastAnglesByAtom.set(id, new Set());
      pastAnglesByAtom.get(id)!.add(entry.cognitiveAngle);
    }
  }

  const slots: PlannedSlotV3[] = [];
  const usedInThisBatch = new Set<string>();
  const CODE_POOL: readonly OptionLetterV2[] = ["A", "B", "C", "D", "E"];
  const priorArchCounts = new Map<QuestionArchetypeV2, number>();
  for (const entry of ledger) {
    priorArchCounts.set(entry.archetype, (priorArchCounts.get(entry.archetype) || 0) + 1);
  }
  const codeCounters: Record<string, number> = {};

  for (let i = 0; i < requestedCount; i++) {
    const archetype = archetypesSchedule[i % archetypesSchedule.length] || "election";

    let targetCodeHint: OptionLetterV2 | undefined;
    if (archetype === "groupage" || archetype === "jumelage") {
      const priorSame = priorArchCounts.get(archetype) || 0;
      const archIdx = codeCounters[archetype] ?? 0;
      codeCounters[archetype] = archIdx + 1;
      targetCodeHint = CODE_POOL[(cycleNumber * 2 + priorSame * 3 + archIdx * 3) % 5];
    }

    const primary =
      orderedPool.find((a) => !usedInThisBatch.has(a.atomId)) ||
      allAtoms.find((a) => !usedInThisBatch.has(a.atomId)) ||
      orderedPool[i % orderedPool.length];
    usedInThisBatch.add(primary.atomId);

    const chosen: ExhaustiveAtomV3[] = [primary];

    const extraCount =
      archetype === "association" || archetype === "groupage"
        ? 4
        : mode === "concours" || cycleNumber >= 2
        ? 2
        : 1;

    const companionCandidates = orderedPool.filter(
      (a) => a.atomId !== primary.atomId && !usedInThisBatch.has(a.atomId)
    );
    const fallbackCompanions = allAtoms.filter((a) => a.atomId !== primary.atomId);

    for (const cand of [...companionCandidates, ...fallbackCompanions]) {
      if (chosen.length >= 1 + extraCount) break;
      if (!chosen.some((c) => c.atomId === cand.atomId)) {
        chosen.push(cand);
        if (
          (archetype === "groupage" || archetype === "association" || archetype === "complement_multiple") &&
          !coveredInCycle.has(cand.atomId)
        ) {
          usedInThisBatch.add(cand.atomId);
        }
      }
    }

    const pastAngles = pastAnglesByAtom.get(primary.atomId) || new Set<CognitiveAngle>();
    const rotated = [
      ...CYCLE_ANGLE_ROTATION.slice((cycleNumber - 1 + i) % CYCLE_ANGLE_ROTATION.length),
      ...CYCLE_ANGLE_ROTATION.slice(0, (cycleNumber - 1 + i) % CYCLE_ANGLE_ROTATION.length),
    ];
    const cognitiveAngle =
      rotated.find((ang) => !pastAngles.has(ang)) || rotated[0];

    if (!pastAnglesByAtom.has(primary.atomId)) pastAnglesByAtom.set(primary.atomId, new Set());
    pastAnglesByAtom.get(primary.atomId)!.add(cognitiveAngle);

    slots.push({
      slotIndex: i,
      archetype,
      cognitiveAngle,
      targetAtoms: chosen,
      cycleNumber,
      ...(targetCodeHint ? { targetCodeHint } : {}),
    });
  }

  return slots;
}

// ============================================================================
// 4. DOCTRINE DE RÉDACTION HAUTE SÉLECTIVITÉ (NBME / UWORLD / AMBOSS — ZÉRO NIVEAU)
// ============================================================================

export function buildInherentRigorPromptV3(params: {
  courseTitle: string;
  mode: QcmModeV2;
  domain: DomainProfile;
  segmentTitle?: string;
  cycleNumber: number;
  slots: PlannedSlotV3[];
  distractorPool: ExhaustiveAtomV3[];
  excludedSignatures: string[];
  professorStyleSummary?: string;
  fewShotExamples?: string[];
  caseIdPrefix: string;
}): { systemPrompt: string; userPrompt: string } {
  const {
    courseTitle,
    mode,
    domain,
    segmentTitle,
    cycleNumber,
    slots,
    distractorPool,
    excludedSignatures,
    professorStyleSummary,
    fewShotExamples,
    caseIdPrefix,
  } = params;

  const systemPrompt = `Tu es ${domain.evaluatorPersona}
Discipline : ${domain.disciplineLabel}.
Support : « ${courseTitle} »${segmentTitle ? ` — Partie isolée : « ${segmentTitle} » (Couverture #${cycleNumber})` : " — Cours complet (Mode Concours)"}.

=== DOCTRINE D'EXIGENCE INHÉRENTE (STANDARDS NBME / UWORLD / AMBOSS) ===
L'exigence est maximale et non négociable. Un étudiant qui n'a PAS appris cette partie du cours doit être INCAPABLE de trouver la bonne réponse par déduction linguistique, logique superficielle ou culture générale.

5 LOIS DE RÉDACTION AU NIVEAU DES PHRASES :
1. TEST DU CACHE-OPTIONS (INTERNE) : formule un énoncé-problème autonome et sec (données chiffrées, contexte précis ou opposition) permettant de trouver la réponse avant de lire A–E. INTERDICTION ABSOLUE d'écrire des phrases de coaching dans l'énoncé (« Avant de les examiner… », « Interrogez-vous sur… », « Réfléchissez à… ») et INTERDICTION ABSOLUE d'écrire les identifiants techniques (crs_..., seg_..., atomId, U12) dans l'énoncé, les propositions ou les explications — mets les atomIds UNIQUEMENT dans le champ JSON "atomIds".
2. RAISONNEMENT EN 2 SAUTS MINIMUM : combine les puces cibles. Ex. : présente des caractéristiques implicites (saut 1 : reconnaître la notion ou le mécanisme) puis interroge sa conséquence, son exception, son seuil exact ou son différentiel (saut 2).
3. ZÉRO MIROIR LEXICAL : reformule rigoureusement en langage universitaire précis. Ne recopie jamais mot pour mot une phrase du cours en bonne option.
4. DISTRACTEURS « NEAR-MISS » 100 % ENDOGÈNES : les 4 distracteurs faux sont OBLIGATOIREMENT bâtis à partir d'autres puces réelles du cours via une mutation fine :
   - glissement d'attribution (vrai pour une notion voisine du cours, faux ici),
   - inversion ou décalage de seuil / borne / délai / ordre,
   - condition restrictive omise,
   - inversion cause ↔ conséquence.
   Interdiction absolue des distracteurs farfelus, vagues ou hors-cours.
5. SYMÉTRIE SYNTAXIQUE PARFAITE : les 5 options A–E ont le même registre technique, la même précision et une longueur homogène (±25 % max). Interdiction de concentrer les absolus (« toujours », « jamais », « uniquement ») dans les seuls distracteurs.

${
  cycleNumber >= 2
    ? `RENOUVELLEMENT COUVERTURE #${cycleNumber} : l'étudiant a DÉJÀ complété ${cycleNumber - 1} couverture(s) sur cette partie. Change radicalement l'angle d'attaque (scénario inversé, cas limite, confrontation de 2 tableaux/mécanismes, piège d'exception) pour des QCM 100 % neufs.`
    : ""
}
${
  mode === "concours"
    ? `PÉRIMÈTRE CONCOURS : croise plusieurs notions issues de différentes parties du cours. "pedagogicalHint" doit être null.`
    : `PÉRIMÈTRE ENTRAÎNEMENT : reste strictement dans les bornes de cette partie. Fournis un "pedagogicalHint" socratique (1 phrase qui pointe le bon mécanisme sans révéler la lettre).`
}

Retourne UNIQUEMENT un objet JSON strict { "questions": [...] }, sans Markdown ni commentaire.`;

  const slotBlock = slots
    .map((s) => {
      const atomsDesc = s.targetAtoms
        .map(
          (a) =>
            `[${a.atomId}|${a.elementType}|${a.role}|U${a.unitIndex ?? "?"}] ${a.concept} : ${a.coreFact}${
              a.criticalDetail ? ` | Détail exact: ${a.criticalDetail}` : ""
            }${a.confusableWith?.length ? ` | Confusions proches: ${a.confusableWith.join(", ")}` : ""}`
        )
        .join("\n    ");
      return `Q${s.slotIndex + 1} | format="${s.archetype}" | angle="${s.cognitiveAngle}"${
        s.targetCodeHint ? ` | cibleCode="${s.targetCodeHint}"` : ""
      } | atomIds=${JSON.stringify(
        s.targetAtoms.map((a) => a.atomId)
      )}
    ${atomsDesc}`;
    })
    .join("\n\n");

  const bank = distractorPool
    .slice(0, 26)
    .map((a) => `- [${a.atomId}|${a.elementType}] ${a.concept} : ${a.coreFact.slice(0, 145)}`)
    .join("\n");

  const exclusions =
    excludedSignatures.length > 0
      ? `\nQCM DÉJÀ PASSÉS (INTERDIT DE RÉPÉTER OU PARAPHRASER) :\n${excludedSignatures
          .slice(0, 40)
          .map((e) => `• ${e.slice(0, 130)}`)
          .join("\n")}\n`
      : "";

  const annaleBlock =
    professorStyleSummary || fewShotExamples?.length
      ? `\nCALIBRAGE ANNALES (FORME & SUBTILITÉ UNIQUEMENT) :\n${professorStyleSummary || ""}\n${(
          fewShotExamples || []
        )
          .slice(0, 3)
          .map((ex, i) => `  Ex.${i + 1}: ${ex.slice(0, 380)}`)
          .join("\n")}\n`
      : "";

  const userPrompt = `Conçois EXACTEMENT ${slots.length} QCM haute sélectivité suivant ce plan :

${slotBlock}

RÉSERVOIR ENDOGÈNE POUR DISTRACTEURS NEAR-MISS :
${bank}
${exclusions}${annaleBlock}
FORMATS :
- "election" : 1 exacte (isCorrect:true), 4 distracteurs near-miss.
- "censure" : 4 propositions VRAIES (isCorrect:false) + 1 UNIQUE FAUSSE à identifier (isCorrect:true).
- "complement_multiple" : STRICTEMENT 5 affirmations complètes et indépendantes dans "options" (A à E), dont 1 à 5 sont vraies (varie 2, 3 ou 4 vraies avec isCorrect:true). INTERDICTION ABSOLUE de mettre des assertions numérotées (1)(2)(3)(4) dans le stem ou des combinaisons « 1, 2 et 3 » dans les options A–E !
- "groupage" : "stem" = UNE SEULE phrase d'amorce courte (max 16 mots) sans aucune assertion dedans ; mets EXACTEMENT 5 assertions numérotées 1 à 5 dans "groupageStatements" (la 5e assertion crée un vrai doute anti-élimination : ex. 4+5 vraies => E, 1+5 vraies => E, 1+2+3+5 vraies => E). Barème : A=1,2,3 (4 et 5 fausses) / B=1,3 (2,4,5 fausses) / C=2,4 (1,3,5 fausses) / D=4 seule (1,2,3,5 fausses) / E=autre combinaison. Respecte la cible indiquée sur le slot pour équilibrer A, B, C, D et E sans monotonie.
- "jumelage" : "jumelageData": {"statementOne":"...","connector":"PARCE QUE","statementTwo":"...","stmt1True":true,"stmt2True":true,"causalLink":true}. Respecte la cible A/B/C/D/E indiquée sur le slot pour varier les profils (pas uniquement A).
- "association" : "associationPairs": 5 paires exactes [{"leftIndex":1,"leftText":"...","rightText":"..."},...,5].
- "cas_applique" (${domain.caseScenarioLabel}) : renseigne "appliedCase" avec caseId="${caseIdPrefix}".

SCHÉMA JSON STRICT :
{
  "questions": [
    {
      "archetype": "election",
      "cognitiveAngle": "differentiel_piege",
      "atomIds": ["..."],
      "conceptTag": "Concept précis (3-6 mots)",
      "stem": "Énoncé-problème exigeant...",
      "options": [
        { "letter": "A", "text": "...", "isCorrect": false, "rationale": "..." },
        { "letter": "B", "text": "...", "isCorrect": true, "rationale": "..." },
        { "letter": "C", "text": "...", "isCorrect": false, "rationale": "..." },
        { "letter": "D", "text": "...", "isCorrect": false, "rationale": "..." },
        { "letter": "E", "text": "...", "isCorrect": false, "rationale": "..." }
      ],
      "globalExplanation": "Raisonnement rigoureux reliant les notions et expliquant le piège...",
      "pedagogicalHint": ${mode === "concours" ? "null" : '"Indice socratique concis"'},
      "pivotClues": ["indice 1", "indice 2"],
      "criticalErrorFlag": false,
      "sourceAnchor": { "unitIndex": 1, "unitLabel": "Page 1", "exactQuote": "Citation courte vérifiable..." }
    }
  ]
}`;

  return { systemPrompt, userPrompt };
}

// ============================================================================
// 5. CONTRÔLE ANTI-MIROIR LEXICAL RENFORCÉ + NOMMAGE DISTINCT DES SESSIONS
// ============================================================================

const LAZY_STEM_PREFIX_RE =
  /^(?:quelle\s+est\s+la\s+d[ée]finition\s+de|que\s+signifie|c['’]est\s+quoi)\b/i;

const LEAKED_INTERNAL_ID_RE =
  /\b(?:crs|seg|chash|qv2|chap)_[a-z0-9_]{4,}\b|\[\s*U\d{1,4}\s*\]/i;

export function applySentenceRigorAuditV3(
  q: NormalizedQuestionV2,
  baseRigor: RigorCheckResult,
  targetAtoms: ExhaustiveAtomV3[]
): RigorCheckResult {
  const blockingReasons = [...baseRigor.blockingReasons];
  const warnings = [...baseRigor.warnings];
  let score = baseRigor.score;

  if (LAZY_STEM_PREFIX_RE.test(q.stem.trim())) {
    blockingReasons.push("Énoncé trop scolaire (définition directe) : doit poser un problème en 2 sauts.");
    score -= 25;
  }

  const visibleBundle = [
    q.stem,
    q.globalExplanation,
    q.pedagogicalHint || "",
    ...q.options.map((o) => `${o.text} ${o.rationale}`),
  ].join(" ");
  if (LEAKED_INTERNAL_ID_RE.test(visibleBundle)) {
    blockingReasons.push("Fuite d'identifiant technique interne dans un texte visible.");
    score -= 30;
  }

  const isFixedGrid =
    q.archetype === "groupage" || q.archetype === "jumelage" || q.archetype === "association";
  if (!isFixedGrid && targetAtoms.length > 0) {
    const correctTexts = q.options.filter((o) => o.isCorrect).map((o) => o.text);
    for (const ct of correctTexts) {
      for (const atom of targetAtoms) {
        const sim = computeNgramCosineSimilarity(ct, atom.coreFact);
        if (sim >= 0.88 && ct.length > 45) {
          warnings.push("Bonne réponse trop proche mot-à-mot du cours (reformulation requise).");
          score -= 12;
          break;
        }
      }
    }

    const corrOpts = q.options.filter((o) => o.isCorrect);
    const distOpts = q.options.filter((o) => !o.isCorrect);
    const alreadyFlaggedAsymmetry = blockingReasons.some((r) => /asym[ée]trie/i.test(r));
    if (!alreadyFlaggedAsymmetry && corrOpts.length > 0 && distOpts.length > 0) {
      const avgC = corrOpts.reduce((acc, o) => acc + o.text.length, 0) / corrOpts.length;
      const avgD = distOpts.reduce((acc, o) => acc + o.text.length, 0) / distOpts.length;
      const ratio = avgC / Math.max(1, avgD);
      if (ratio >= 1.65 || ratio <= 0.5) {
        blockingReasons.push(`Asymétrie de longueur trop forte (${ratio.toFixed(2)}x) entre bonne réponse et distracteurs.`);
        score -= 22;
      }
    }

    let similarPairHits = 0;
    for (let i = 0; i < q.options.length; i++) {
      for (let j = i + 1; j < q.options.length; j++) {
        if (computeNgramCosineSimilarity(q.options[i].text, q.options[j].text) >= 0.82) {
          similarPairHits++;
        }
      }
    }
    if (similarPairHits > 0) {
      warnings.push("Des propositions partagent un gabarit lexical très proche.");
      score -= Math.min(15, similarPairHits === 1 ? 10 : 15);
    }
  }

  if (extractSignificantTokens(q.stem).length < 4) {
    warnings.push("Énoncé peu contextualisé.");
    score -= 10;
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const minThreshold = q.mode === "concours" ? 78 : 76;
  return {
    passed: blockingReasons.length === 0 && finalScore >= minThreshold,
    score: finalScore,
    blockingReasons,
    warnings,
  };
}

export function buildDistinctSessionTitle(params: {
  sessionNumber: number;
  cycleNumber: number;
  questions: NormalizedQuestionV2[];
  unitIndices: number[];
  sourceKind: "slide" | "page" | "section";
  sessionKind: "inedite" | "rattrapage_erreurs" | "mixte_demande" | "concours";
  existingTitles?: string[];
}): string {
  const {
    sessionNumber,
    cycleNumber,
    questions,
    unitIndices,
    sourceKind,
    sessionKind,
    existingTitles = [],
  } = params;

  const seqPrefix = `S${String(sessionNumber).padStart(2, "0")}`;
  const concepts = Array.from(
    new Set(
      questions
        .map((q) => (q.conceptTag || "").trim())
        .filter((c) => c.length >= 4 && !/^notion\s+du\s+cours$/i.test(c))
    )
  ).slice(0, 2);

  const sortedUnits = Array.from(new Set(unitIndices.filter((n) => n > 0))).sort((a, b) => a - b);
  const unitTag =
    sortedUnits.length === 1
      ? `${sourceKind === "slide" ? "Diapo" : sourceKind === "page" ? "p." : "Sec."} ${sortedUnits[0]}`
      : sortedUnits.length > 1
      ? `${sourceKind === "slide" ? "Diapos" : sourceKind === "page" ? "p." : "Sec."} ${sortedUnits[0]}–${sortedUnits[sortedUnits.length - 1]}`
      : "";

  let base: string;
  if (sessionKind === "rattrapage_erreurs") {
    base = `${seqPrefix} · Reprise ciblée (${questions.length} QCM)`;
  } else if (sessionKind === "concours") {
    base = `${seqPrefix} · Épreuve transversale${concepts[0] ? ` · ${concepts[0]}` : ""}`;
  } else {
    const topicLabel =
      concepts.length >= 2
        ? `${concepts[0]} & ${concepts[1]}`
        : concepts[0] || `Vague C${cycleNumber}`;
    base = `${seqPrefix} · ${topicLabel}${unitTag ? ` (${unitTag})` : ""}`;
  }

  let candidate = base.slice(0, 88);
  const existingSet = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  if (existingSet.has(candidate.toLowerCase())) {
    candidate = `${candidate} · C${cycleNumber}`;
  }
  return candidate;
}

// ============================================================================
// 6. PARSEUR JSON RÉSILIENT (SAUTS DE LIGNE BRUTS + SAUVETAGE SUR TRONCATURE)
// ============================================================================

function escapeRawControlCharsInJsonStrings(input: string): string {
  let out = "";
  let inStr = false;
  let esc = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inStr) {
      if (esc) {
        out += ch;
        esc = false;
        continue;
      }
      if (ch === "\\") {
        out += ch;
        esc = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inStr = false;
        continue;
      }
      const code = ch.charCodeAt(0);
      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\r") {
        out += "\\r";
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        continue;
      }
      if (code < 0x20) {
        out += " ";
        continue;
      }
      out += ch;
    } else {
      if (ch === '"') inStr = true;
      out += ch;
    }
  }
  return out;
}

export function parseStructuredJsonResilient<T = unknown>(rawText: string): T | null {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return null;

  // Retire uniquement les fences externes (sans couper sur d'éventuels backticks dans un rationale)
  let stripped = trimmed;
  if (/^```/.test(stripped)) {
    stripped = stripped.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();
  } else {
    const fencedMatch = stripped.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fencedMatch && fencedMatch[1] && fencedMatch[1].trim().startsWith("{")) {
      stripped = fencedMatch[1].trim();
    }
  }
  if (!stripped) return null;

  const tryParse = (candidate: string): unknown | null => {
    const sanitized = escapeRawControlCharsInJsonStrings(candidate);
    try {
      return JSON.parse(sanitized);
    } catch {
      try {
        return JSON.parse(sanitized.replace(/,\s*([}\]])/g, "$1"));
      } catch {
        return null;
      }
    }
  };

  const direct = tryParse(stripped);
  if (direct !== null) return direct as T;

  const firstBrace = stripped.indexOf("{");
  const firstBracket = stripped.indexOf("[");

  if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
    const lastBracket = stripped.lastIndexOf("]");
    if (lastBracket > firstBracket) {
      const arrParsed = tryParse(stripped.slice(firstBracket, lastBracket + 1));
      if (arrParsed !== null) return arrParsed as T;
    }
  }

  if (firstBrace !== -1) {
    const lastBrace = stripped.lastIndexOf("}");
    if (lastBrace > firstBrace) {
      const objParsed = tryParse(stripped.slice(firstBrace, lastBrace + 1));
      if (objParsed !== null) return objParsed as T;
    }
  }

  // Sauvetage chirurgical des objets complets dans "questions" ou "atoms" en cas de troncature
  const keyMatch =
    stripped.indexOf('"questions"') !== -1
      ? "questions"
      : stripped.indexOf('"atoms"') !== -1
      ? "atoms"
      : null;

  const arrayAnchor = keyMatch
    ? stripped.indexOf("[", stripped.indexOf(`"${keyMatch}"`))
    : firstBracket;

  if (arrayAnchor !== -1) {
    const content = escapeRawControlCharsInJsonStrings(stripped.slice(arrayAnchor + 1));
    const salvaged: unknown[] = [];
    let depth = 0;
    let objStart = -1;
    let inStr = false;
    let esc = false;

    for (let i = 0; i < content.length; i++) {
      const ch = content[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === "\\") {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (inStr) continue;
      if (ch === "{") {
        if (depth === 0) objStart = i;
        depth++;
      } else if (ch === "}") {
        depth--;
        if (depth === 0 && objStart !== -1) {
          const item = tryParse(content.slice(objStart, i + 1));
          if (item && typeof item === "object") salvaged.push(item);
          objStart = -1;
        }
      }
    }

    if (salvaged.length > 0) {
      return (keyMatch ? { [keyMatch]: salvaged } : salvaged) as T;
    }
  }

  return null;
}
