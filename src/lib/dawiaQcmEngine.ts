// src/lib/dawiaQcmEngine.ts
/**
 * MOTEURS DOCIMOLOGIQUES DAWJANG (DAWIA)
 * - DAWIA 1 : Moteur Standard (Google Gemini 2.5 Flash) — génération fluide, rapide et fidèle au cours.
 * - DAWIA 2 : Moteur Haute Docimologie (Claude Sonnet 4.6) — raisonnement approfondi, assertions subtiles qui sèment le doute et pièges docimologiques.
 *
 * RÈGLE FONDAMENTALE : Les dénominations techniques de modèles (Gemini, Sonnet, Claude, etc.)
 * sont STRICTEMENT confidentielles et ne doivent JAMAIS apparaître dans l'interface de l'étudiant.
 */

import { supabase } from "@/integrations/supabase/client";

export type DawiaEngine = "dawia1" | "dawia2";

export interface DawiaEngineMeta {
  id: DawiaEngine;
  name: string;
  shortTag: string;
  subtitle: string;
  description: string;
  badge: string;
  badgeColor: string;
  accentColor: string;
}

export const DAWIA_ENGINES: Record<DawiaEngine, DawiaEngineMeta> = {
  dawia1: {
    id: "dawia1",
    name: "DAWIA 1",
    shortTag: "Standard",
    subtitle: "Moteur Docimologique Standard",
    description:
      "Génération fluide, équilibrée et rapide. Idéal pour l'apprentissage régulier, les entraînements quotidiens et les révisions de cours structurées.",
    badge: "Fluide & Rapide",
    badgeColor: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    accentColor: "border-emerald-500/40 text-emerald-600",
  },
  dawia2: {
    id: "dawia2",
    name: "DAWIA 2",
    shortTag: "Haute Docimologie",
    subtitle: "Moteur Haute Docimologie & Litige Clinique",
    description:
      "Raisonnement clinique approfondi, pièges docimologiques d'examen sélectif et assertions subtiles conçues pour semer le doute et tester la maîtrise réelle.",
    badge: "Haute Précision",
    badgeColor: "bg-[#D96B43]/10 text-[#D96B43] dark:text-[#E8825C] border-[#D96B43]/25",
    accentColor: "border-[#D96B43]/50 text-[#D96B43]",
  },
};

/**
 * DIRECTIVE OFFICIELLE DAWJANG : DOCTRINE DOCIMOLOGIQUE FACULTÉ DE MÉDECINE
 * Règle d'or : chaque proposition A à E doit être une affirmation médicale grammaticalement complète,
 * avec alternance rythmée entre phrases simples (percutantes) et phrases complexes (qui sèment le doute).
 */
export const DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE = `
=== DOCTRINE DOCIMOLOGIQUE FACULTÉ DE MÉDECINE (UCAD / EDN / NBME) ===
Tu es membre du Jury de la Faculté de Médecine. Règles inviolables :
1. PHRASES COMPLÈTES & AUTONOMES : chaque proposition A–E (hors codes fixes Groupage/Jumelage/Association) est une phrase médicale complète avec verbe conjugué, homogène en longueur (±30 %, règle NBME n°4 & test cover-the-options : l'énoncé seul pose un problème clair sans nécessiter de lire les options pour comprendre la question) et sans fragment nominal ni titre de diapositive.
2. DISTRACTEURS RÉALISTES : pièges authentiques (inversion de seuil chiffré, mécanisme inversé, confusion étiologique, contre-indication oubliée) — jamais de mots absolus caricaturaux (« toujours », « jamais », « exclusivement ») réservés aux seuls distracteurs.
3. COHÉRENCE STRICTE : chaque "detailedWhy" (A–E) doit justifier précisément pourquoi l'item est VRAI ou FAUX selon le cours fourni, sans rien inventer hors-cours.
4. RÉPONSE JSON OBJET STRICT : retourne uniquement un objet JSON valide { "questions": [...] }, sans markdown ni prose autour.
`;

export interface ProfessorStyleProfile {
  formatWeights?: Record<string, number>;
  inferredDifficulty?: string;
  avgStemWords?: number;
  avgOptionWords?: number;
  favoriteStemOpeners?: string[];
  trapSignatures?: string[];
  clinicalCaseStyle?: string;
  fewShotStructuralExamples?: string[];
  summaryLabel?: string;
}

const PROF_STYLE_CACHE_KEY = "dawjang_prof_style_cache_v2";

function hashAnnalesText(text: string): string {
  let h = 2166136261;
  const sample = text.trim().slice(0, 35000);
  for (let i = 0; i < sample.length; i++) {
    h ^= sample.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `prof_${(h >>> 0).toString(36)}_${sample.length}`;
}

export async function extractProfessorStyleFromAnnalesDetailed(
  annalesText: string
): Promise<{ profile: ProfessorStyleProfile | null; error?: string }> {
  const cleaned = (annalesText || "").trim().slice(0, 35000);
  if (cleaned.length < 40) {
    return { profile: null, error: "Le texte extrait de l'annale est trop court (< 40 caractères)." };
  }

  const cacheId = hashAnnalesText(cleaned);
  if (typeof localStorage !== "undefined") {
    try {
      const rawCache = localStorage.getItem(PROF_STYLE_CACHE_KEY);
      if (rawCache) {
        const parsedCache = JSON.parse(rawCache) as Record<string, ProfessorStyleProfile>;
        if (parsedCache[cacheId]) return { profile: parsedCache[cacheId] };
      }
    } catch {
      // ignore cache read error
    }
  }

  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      action: "extract_professor_style",
      annalesText: cleaned,
      requestId:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `style_${Date.now()}`,
    },
  });

  if (error || !data?.profile) {
    const status = (error as { context?: { status?: number } } | null)?.context?.status;
    const msg =
      status === 429
        ? "Quota quotidien atteint pour l'analyse d'annale."
        : status === 401 || status === 403
        ? "Session expirée ou abonnement requis pour analyser l'annale."
        : error?.message || "L'IA n'a pas pu extraire la signature stylistique de cette annale.";
    return { profile: null, error: msg };
  }
  const profile = data.profile as ProfessorStyleProfile;

  if (typeof localStorage !== "undefined") {
    try {
      const rawCache = localStorage.getItem(PROF_STYLE_CACHE_KEY);
      const parsedCache: Record<string, ProfessorStyleProfile> = rawCache ? JSON.parse(rawCache) : {};
      parsedCache[cacheId] = profile;
      localStorage.setItem(PROF_STYLE_CACHE_KEY, JSON.stringify(parsedCache));
    } catch {
      // ignore cache write error
    }
  }
  return { profile };
}

export async function extractProfessorStyleFromAnnales(
  annalesText: string
): Promise<ProfessorStyleProfile | null> {
  const res = await extractProfessorStyleFromAnnalesDetailed(annalesText);
  return res.profile;
}

async function invokeGenerateQuizRaw(
  engine: DawiaEngine,
  systemInstruction: string,
  userPrompt: string,
  temperature: number,
  cachedCoursePrefix?: string
): Promise<string | null> {
  const countMatch = userPrompt.match(/\b(\d{1,2})\s*(?:QCM|questions?)\b/i);
  const questionCount = countMatch ? Math.max(1, Math.min(30, Number(countMatch[1]) || 8)) : 8;

  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      action: "generate_qcm_raw",
      engine,
      systemPrompt: systemInstruction.slice(0, 20000),
      userPrompt: userPrompt.slice(0, 90000),
      ...(cachedCoursePrefix ? { cachedCoursePrefix: cachedCoursePrefix.slice(0, 50000) } : {}),
      temperature,
      questionCount,
      requestId:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `qcm_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    },
  });

  if (error) {
    const status = (error as { context?: { status?: number } })?.context?.status;
    console.warn("[dawiaQcmEngine] generate-quiz error:", status, error.message);
    if (status === 401 || status === 403 || status === 429) {
      throw new Error(
        error.message ||
          (status === 429
            ? "Quota quotidien ou mensuel de QCM atteint."
            : "Authentification ou abonnement requis.")
      );
    }
    return null;
  }

  const reply = data?.reply;
  return typeof reply === "string" && reply.trim().length > 0 ? reply.trim() : null;
}

/**
 * Appelle le moteur DAWIA via la passerelle serveur sécurisée generate-quiz
 * (DAWIA 1 = Standard Gemini, DAWIA 2 = Expert Claude Sonnet), sans jamais contourner via mor-chat.
 */
export async function callDawiaEngine(
  engine: DawiaEngine,
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.3,
  cachedCoursePrefix?: string
): Promise<string | null> {
  const enrichedSystemInstruction = `${systemInstruction}\n\n${DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE}`;
  return await invokeGenerateQuizRaw(
    engine,
    enrichedSystemInstruction,
    userPrompt,
    temperature,
    cachedCoursePrefix
  );
}

/**
 * Variante "brute" de callDawiaEngine : n'ajoute PAS la doctrine de diversification
 * syntaxique des propositions.
 */
export async function callDawiaEngineRaw(
  engine: DawiaEngine,
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.35
): Promise<string | null> {
  return await invokeGenerateQuizRaw(engine, systemInstruction, userPrompt, temperature);
}
