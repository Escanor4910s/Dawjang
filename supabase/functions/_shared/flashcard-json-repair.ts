// supabase/functions/_shared/flashcard-json-repair.ts
// (Copie identique de src/lib/flashcards/jsonRepair.ts pour Deno Edge Functions)
// Parseur & réparateur JSON déterministe anti-troncature pour lots de flashcards.

export interface JsonRepairResult<T = Record<string, unknown>> {
  items: T[];
  repaired: boolean;
  truncatedTailRecovered: boolean;
}

/** Supprime les blocs markdown ```json ... ``` et le texte conversationnel amont */
function stripFencesAndPreamble(raw: string): string {
  let s = (raw || "").trim();
  const fenceMatch = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    s = fenceMatch[1].trim();
  } else {
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  }
  const firstIdx = s.search(/[\[{]/);
  if (firstIdx > 0) s = s.slice(firstIdx);
  return s;
}

/**
 * Normalise les défauts courants de sortie LLM sans altérer le contenu :
 * - échappe les retours à la ligne / tabulations bruts à l'intérieur des chaînes JSON
 * - supprime les virgules traînantes avant `}` ou `]`
 */
export function sanitizeMalformedJson(input: string): string {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\r") {
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        continue;
      }
      out += ch;
    } else {
      if (ch === '"') {
        inString = true;
        out += ch;
      } else {
        out += ch;
      }
    }
  }

  // Supprime les virgules traînantes hors chaînes (ex: `{"a":1,}` ou `[1,2,]`)
  return out.replace(/,\s*([}\]])/g, "$1");
}

/**
 * Récupération chirurgicale sur JSON tronqué :
 * parcourt le tableau `"cards": [ ... ]` (ou un tableau racine `[ ... ]`)
 * et extrait chaque objet `{ ... }` équilibré et valide, en ignorant proprement
 * la fin tronquée.
 */
function extractCompleteObjectsFromArray<T>(jsonText: string): T[] {
  let startArrayIdx = -1;

  const cardsKeyMatch = jsonText.match(/"(?:cards|flashcards)"\s*:\s*\[/);
  if (cardsKeyMatch && cardsKeyMatch.index !== undefined) {
    startArrayIdx = cardsKeyMatch.index + cardsKeyMatch[0].length - 1;
  } else {
    startArrayIdx = jsonText.indexOf("[");
  }

  if (startArrayIdx < 0) return [];

  const items: T[] = [];
  let inString = false;
  let escaped = false;
  let braceDepth = 0;
  let objectStart = -1;

  for (let i = startArrayIdx + 1; i < jsonText.length; i++) {
    const ch = jsonText[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === "{") {
      if (braceDepth === 0) objectStart = i;
      braceDepth++;
      continue;
    }

    if (ch === "}") {
      if (braceDepth > 0) braceDepth--;
      if (braceDepth === 0 && objectStart >= 0) {
        const candidateSlice = jsonText.slice(objectStart, i + 1);
        try {
          const parsed = JSON.parse(sanitizeMalformedJson(candidateSlice));
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            items.push(parsed as T);
          }
        } catch {
          // Objet isolé irrécupérable : on passe au suivant sans tuer le lot
        }
        objectStart = -1;
      }
      continue;
    }

    // Fin normale du tableau de cartes
    if (ch === "]" && braceDepth === 0) {
      break;
    }
  }

  return items;
}

/**
 * Point d'entrée unique : parse d'abord en mode rapide, puis sanitize,
 * puis récupération objet-par-objet en cas de troncature `max_tokens`.
 */
export function repairAndExtractCardsJson<T = Record<string, unknown>>(
  rawOutput: string
): JsonRepairResult<T> {
  const cleaned = stripFencesAndPreamble(rawOutput);
  if (!cleaned) {
    return { items: [], repaired: false, truncatedTailRecovered: false };
  }

  const unwrapArray = (parsed: unknown): T[] | null => {
    if (Array.isArray(parsed)) return parsed as T[];
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      if (Array.isArray(obj.cards)) return obj.cards as T[];
      if (Array.isArray(obj.flashcards)) return obj.flashcards as T[];
    }
    return null;
  };

  // 1. Chemin rapide : JSON déjà valide
  try {
    const direct = unwrapArray(JSON.parse(cleaned));
    if (direct) return { items: direct, repaired: false, truncatedTailRecovered: false };
  } catch {
    // Passe à l'étape 2
  }

  // 2. Chemin réparé : virgules traînantes / sauts de ligne non échappés
  const sanitized = sanitizeMalformedJson(cleaned);
  try {
    const fixed = unwrapArray(JSON.parse(sanitized));
    if (fixed) return { items: fixed, repaired: true, truncatedTailRecovered: false };
  } catch {
    // Passe à l'étape 3 (troncature probable)
  }

  // 3. Récupération anti-troncature objet par objet
  const recovered = extractCompleteObjectsFromArray<T>(sanitized);
  return {
    items: recovered,
    repaired: recovered.length > 0,
    truncatedTailRecovered: recovered.length > 0,
  };
}
