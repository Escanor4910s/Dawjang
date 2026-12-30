// supabase/functions/_shared/flashcard-diversity.ts
// Planificateur déterministe de diversité + découpage en 2 vagues rapides par famille de formats
// + auto-guérison des payloads interactifs (supprime définitivement le bug 100 % Q&A).

export type SelectableModality =
  | "classic_rem"
  | "cloze_type"
  | "versus_match"
  | "causal_chain"
  | "micro_case"
  | "token_builder"
  | "triage_binary"
  | "match_pairs"
  | "spot_the_error"
  | "clue_ladder";

export const ALL_MODALITIES: SelectableModality[] = [
  "match_pairs",
  "spot_the_error",
  "clue_ladder",
  "cloze_type",
  "versus_match",
  "causal_chain",
  "micro_case",
  "token_builder",
  "triage_binary",
  "classic_rem",
];

// Ordre de priorité selon l'angle pédagogique (les plus adaptés passent en premier sur les petits lots)
const ANGLE_MODALITY_PRIORITY: Record<string, SelectableModality[]> = {
  relevance: [
    "match_pairs",
    "cloze_type",
    "clue_ladder",
    "spot_the_error",
    "causal_chain",
    "versus_match",
    "micro_case",
    "token_builder",
    "triage_binary",
    "classic_rem",
  ],
  objectives: [
    "cloze_type",
    "match_pairs",
    "causal_chain",
    "clue_ladder",
    "token_builder",
    "micro_case",
    "spot_the_error",
    "versus_match",
    "triage_binary",
    "classic_rem",
  ],
  annales: [
    "spot_the_error",
    "versus_match",
    "triage_binary",
    "micro_case",
    "cloze_type",
    "match_pairs",
    "clue_ladder",
    "causal_chain",
    "token_builder",
    "classic_rem",
  ],
};

// Familles disjointes pour des vagues parallèles ultra-rapides (chaque vague a un schéma compact)
const WAVE_A_FAMILY = new Set<SelectableModality>([
  "match_pairs",
  "spot_the_error",
  "cloze_type",
  "triage_binary",
  "token_builder",
]);

export interface FormatQuotaPlan {
  quotas: Partial<Record<SelectableModality, number>>;
  maxClassicAllowed: number;
  waves: Array<{
    waveId: "A" | "B";
    quotas: Partial<Record<SelectableModality, number>>;
    total: number;
  }>;
}

/**
 * Calcule un plan de quotas EXACT par format pour garantir une vraie diversité
 * quel que soit le volume (4, 8, 12, 16, 24).
 */
export function buildFormatQuotaPlan(
  totalCount: number,
  rawEnabled: string[] | undefined,
  angle: string
): FormatQuotaPlan {
  const validEnabled = (Array.isArray(rawEnabled) ? rawEnabled : ALL_MODALITIES).filter(
    (m): m is SelectableModality => ALL_MODALITIES.includes(m as SelectableModality)
  );
  const enabled = validEnabled.length > 0 ? Array.from(new Set(validEnabled)) : ALL_MODALITIES;

  const interactiveEnabled = enabled.filter((m) => m !== "classic_rem");
  const hasClassic = enabled.includes("classic_rem");

  // Si l'utilisateur a choisi UNIQUEMENT Recto/Verso classique
  if (interactiveEnabled.length === 0) {
    return {
      quotas: { classic_rem: totalCount },
      maxClassicAllowed: totalCount,
      waves: [{ waveId: "A", quotas: { classic_rem: totalCount }, total: totalCount }],
    };
  }

  // Plafond strict sur classic_rem : max 20 % (0 sur un lot <= 4, max 3 sur 16 cartes)
  const maxClassicAllowed = hasClassic
    ? totalCount <= 4
      ? 0
      : Math.max(1, Math.min(4, Math.floor(totalCount * 0.2)))
    : 0;

  const priorityOrder = (ANGLE_MODALITY_PRIORITY[angle] || ANGLE_MODALITY_PRIORITY.relevance).filter(
    (m) => interactiveEnabled.includes(m)
  );

  const quotas: Partial<Record<SelectableModality, number>> = {};
  if (maxClassicAllowed > 0) quotas.classic_rem = maxClassicAllowed;

  let remaining = totalCount - maxClassicAllowed;
  let cursor = 0;
  while (remaining > 0) {
    const mod = priorityOrder[cursor % priorityOrder.length];
    quotas[mod] = (quotas[mod] || 0) + 1;
    remaining--;
    cursor++;
  }

  // Découpage en 2 vagues parallèles dès >= 8 cartes pour diviser la latence par ~2
  if (totalCount < 8) {
    return { quotas, maxClassicAllowed, waves: [{ waveId: "A", quotas, total: totalCount }] };
  }

  const waveAQuotas: Partial<Record<SelectableModality, number>> = {};
  const waveBQuotas: Partial<Record<SelectableModality, number>> = {};
  let totalA = 0;
  let totalB = 0;

  for (const [modKey, q] of Object.entries(quotas) as Array<[SelectableModality, number]>) {
    if (!q || q <= 0) continue;
    if (WAVE_A_FAMILY.has(modKey)) {
      waveAQuotas[modKey] = q;
      totalA += q;
    } else {
      waveBQuotas[modKey] = q;
      totalB += q;
    }
  }

  const waves: FormatQuotaPlan["waves"] = [];
  if (totalA > 0) waves.push({ waveId: "A", quotas: waveAQuotas, total: totalA });
  if (totalB > 0) waves.push({ waveId: "B", quotas: waveBQuotas, total: totalB });

  // Rééquilibre si toutes les modalités choisies appartenaient à la même famille
  if (waves.length === 1 && totalCount >= 12) {
    const halfA: Partial<Record<SelectableModality, number>> = {};
    const halfB: Partial<Record<SelectableModality, number>> = {};
    let cA = 0;
    let cB = 0;
    for (const [modKey, q] of Object.entries(quotas) as Array<[SelectableModality, number]>) {
      const a = Math.ceil(q / 2);
      const b = q - a;
      if (a > 0) {
        halfA[modKey] = a;
        cA += a;
      }
      if (b > 0) {
        halfB[modKey] = b;
        cB += b;
      }
    }
    return {
      quotas,
      maxClassicAllowed,
      waves: [
        { waveId: "A", quotas: halfA, total: cA },
        { waveId: "B", quotas: halfB, total: cB },
      ],
    };
  }

  return { quotas, maxClassicAllowed, waves };
}

/** Mappe un kind concret vers son bucket de quota */
export function kindToModalityBucket(kind: string): SelectableModality {
  if (
    kind === "cloze_type" ||
    kind === "versus_match" ||
    kind === "causal_chain" ||
    kind === "micro_case" ||
    kind === "token_builder" ||
    kind === "triage_binary" ||
    kind === "match_pairs" ||
    kind === "spot_the_error" ||
    kind === "clue_ladder"
  ) {
    return kind;
  }
  return "classic_rem";
}

/**
 * Auto-guérison avant validation : si le LLM a placé `matchPairs`, `spotTheError`,
 * `clueLadder`, `versusMatch`, etc. à la racine de la carte au lieu de `card.interactive`,
 * on les remonte proprement pour éviter tout faux rejet ou downgrade en Q&A.
 */
export function liftInteractivePayload(rawCard: Record<string, unknown>): Record<string, unknown> {
  const existing =
    rawCard.interactive && typeof rawCard.interactive === "object"
      ? { ...(rawCard.interactive as Record<string, unknown>) }
      : {};
  const keys = [
    "clozeType",
    "versusMatch",
    "tokenBuilder",
    "triageBinary",
    "causalChain",
    "microCase",
    "matchPairs",
    "spotTheError",
    "clueLadder",
  ];
  for (const k of keys) {
    if (!existing[k] && rawCard[k] && typeof rawCard[k] === "object") {
      existing[k] = rawCard[k];
    }
  }
  return Object.keys(existing).length > 0 ? { ...rawCard, interactive: existing } : rawCard;
}

/** Formate la consigne stricte de quotas de formats pour une vague donnée */
export function formatWaveQuotaDirective(
  quotas: Partial<Record<SelectableModality, number>>
): string {
  const specs: Record<SelectableModality, string> = {
    match_pairs: `match_pairs (interactive.matchPairs: { instruction, pairs: 4 objets {id, left, right} courts })`,
    spot_the_error: `spot_the_error (interactive.spotTheError: { contextLabel, segments: 4 objets {id, text, isError} dont EXACTEMENT 1 isError=true, correction, explanation })`,
    clue_ladder: `clue_ladder (interactive.clueLadder: { clues: [indice1_subtil, indice2_moyen, indice3_fort], answer, acceptedSynonyms, distractors: 3 termes du cours, takeaway })`,
    cloze_type: `cloze_type (interactive.clozeType: { sentenceWithSlots avec "{{1}}" et "{{2}}", blanks: [{index, answer, acceptedSynonyms, hint, revealLevel: 1|2}] })`,
    versus_match: `versus_match (interactive.versusMatch: { leftLabel, rightLabel, allowBoth, traits: 3-4 objets {id, text, correctSide: "left"|"right"|"both", why} })`,
    causal_chain: `causal_chain (interactive.causalChain: { steps: 3-4 objets {id, label, isHidden} avec 1 isHidden=true, acceptedSynonyms, distractors: 3 termes du cours, mechanismNote })`,
    micro_case: `micro_case (interactive.microCase: { vignette (2 phrases max), prompt, options: 4 objets {id, label:"A"|"B"|"C"|"D", text, isCorrect} avec 1 isCorrect=true, shortAnswer, acceptedSynonyms, rationale })`,
    token_builder: `token_builder (interactive.tokenBuilder: { instruction, mode: "ordered"|"select_valid", correctTokens: 3-5 courts, distractorTokens: 1-2 termes du cours })`,
    triage_binary: `triage_binary (interactive.triageBinary: { statement, positiveLabel, negativeLabel, isPositive, justification })`,
    classic_rem: `concept | descriptor | multi_set | multi_list (interactive: null, verso aéré avec backSummary <= 150 car. + backItems avec subItems)`,
  };
  return (Object.entries(quotas) as Array<[SelectableModality, number]>)
    .filter(([, q]) => q > 0)
    .map(([mod, q]) => `- EXACTEMENT ${q} carte(s) de format ${specs[mod]}`)
    .join("\n");
}
