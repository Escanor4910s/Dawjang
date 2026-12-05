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
=== DOCTRINE DOCIMOLOGIQUE OFFICIELLE DE FACULTÉ DE MÉDECINE (UCAD / UFRSS) ===
Tu es membre du Jury d'Évaluation de la Faculté de Médecine. Tu conçois des épreuves officielles de QCM d'une rigueur clinique absolue.

1. FORMULATION RIGOUREUSE DES ÉNONCÉS DOCIMOLOGIQUES :
   - ÉLECTION (QCU Médical) : « Parmi les propositions suivantes relatives aux caractéristiques diagnostiques et physiopathologiques de [Sujet], une seule est exacte : laquelle ? »
   - CENSURE MÉDICALE (« SAUF UNE ») : « Concernant les aspects cliniques, étiologiques et thérapeutiques de [Sujet], une seule proposition est INEXACTE (FAUSSE) : laquelle ? »
   - GROUPAGE DOCIMOLOGIQUE (Compléments groupés) :
     Cinq assertions médicales numérotées 1 à 5 dans "groupStatements", puis options A à E selon le barème officiel :
     * A = Les propositions 1, 2 et 3 sont exactes uniquement
     * B = Les propositions 1 et 3 sont exactes uniquement
     * C = Les propositions 2 et 4 sont exactes uniquement
     * D = La proposition 4 seule est exacte
     * E = Toute autre combinaison de propositions exactes
   - JUMELAGE CAUSAL : Deux assertions complètes (statement1 et statement2) reliées par « PARCE QUE » avec code docimologique A à E (A = Vrai-Vrai avec cause, B = Vrai-Vrai sans cause, C = Vrai-Faux, D = Faux-Vrai, E = Faux-Faux).
   - ASSOCIATION MÉDICALE : 4 éléments cliniques à apparier rigoureusement avec 4 mécanismes ou entités correspondantes.

2. GRAMMAIRE ET QUALITÉ ABSOLUE DES ASSERTIONS (RÈGLES INVIOLABLES) :
   - PHRASES COMPLÈTES OBLIGATOIRES : Chaque proposition (A à E) doit être une phrase médicale autonome et complète avec son sujet, son verbe conjugué et son complément clinique ou biologique.
   - INTERDICTION FORMELLE DE FRAGMENTS ISOLÉS : Ne JAMAIS produire de groupe nominal sans verbe (ex: INTERDIT : « Hémorragies aiguës et abondantes », « Affinité de l'Hb pour l'O2 »). Rédige toujours une vraie proposition (ex: « Une hémorragie aiguë abondante induit une anémie normocytaire initialement arégénérative. »).
   - INTERDICTION FORMELLE DE TITRES DE DIAPOSITIVES : Ne JAMAIS recopier de puces, de listes ou de titres se terminant par deux-points (ex: INTERDIT : « Trouble de la différenciation : Myélodysplasies », « Systèmes de compensation : »). Rédige des phrases continues.

3. HOMOGÉNÉITÉ PSYCHOMÉTRIQUE NBME (RÈGLE N° 4 DU NBME ITEM-WRITING GUIDE) :
   - Toutes les propositions A à E d'une même question DOIVENT être homogènes en longueur (écart maximal de ±35 % autour de la médiane), en structure grammaticale et en précision clinique sur une même dimension diagnostique ou thérapeutique.
   - Respecte le test « cover-the-options » : un candidat compétent doit pouvoir formuler la réponse à partir de l'énoncé seul avant de lire A à E.
   - N'introduis JAMAIS de quantificateurs absolus caricaturaux (« exclusivement », « uniquement », « jamais », « toujours ») uniquement dans les distracteurs.

4. RÉALISME DES DISTRACTEURS (PIÈGES CHIRURGICAUX DE PROFESSEURS) :
   - Les fausses propositions (distracteurs) doivent être d'authentiques pièges d'examen de faculté :
     * Inversion de seuil (ex: VGM > 100 fL au lieu de < 80 fL ; ferritinémie normale en contexte inflammatoire).
     * Inversion de mécanisme (attribuer une origine centrale arégénérative à une hémolyse périphérique régénératrice).
     * Confusion étiologique ou contre-indication médicamenteuse oubliée.
   - Ne JAMAIS ajouter de formules artificielles, de commentaires méta ou de suffixes explicatifs dans le texte de la proposition.
`;

async function invokeGenerateQuizRaw(
  engine: DawiaEngine,
  systemInstruction: string,
  userPrompt: string,
  temperature: number
): Promise<string | null> {
  const countMatch = userPrompt.match(/\b(\d{1,2})\s*(?:QCM|questions?)\b/i);
  const questionCount = countMatch ? Math.max(1, Math.min(30, Number(countMatch[1]) || 10)) : 10;

  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      action: "generate_qcm_raw",
      engine,
      systemPrompt: systemInstruction.slice(0, 20000),
      userPrompt: userPrompt.slice(0, 90000),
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
  temperature = 0.35
): Promise<string | null> {
  const enrichedSystemInstruction = `${systemInstruction}\n\n${DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE}`;
  return await invokeGenerateQuizRaw(engine, enrichedSystemInstruction, userPrompt, temperature);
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
