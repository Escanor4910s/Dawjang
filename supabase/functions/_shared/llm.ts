// supabase/functions/_shared/llm.ts
// Point d'accès unique à l'IA pour les fonctions serveur (modèles externalisés par variables d'environnement).
// Variables reconnues : OPENROUTER_GEMINI_MODEL / AI_DEFAULT_MODEL / GEMINI_FLASH_MODEL.
// Repli transparent : si OPENROUTER_API_KEY est absente, la passerelle Lovable reste supportée.

export const AI_MODEL_FALLBACK = "google/gemini-2.5-flash-lite";

export function resolveDefaultAiModel(): string {
  const configured =
    Deno.env.get("OPENROUTER_GEMINI_MODEL")?.trim() ||
    Deno.env.get("AI_DEFAULT_MODEL")?.trim() ||
    Deno.env.get("GEMINI_FLASH_MODEL")?.trim();
  if (!configured) return AI_MODEL_FALLBACK;
  return configured.includes("/") ? configured : `google/${configured}`;
}

export const AI_MODEL = AI_MODEL_FALLBACK;

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

export function hasAiKey(): boolean {
  return !!(Deno.env.get("OPENROUTER_API_KEY") || Deno.env.get("LOVABLE_API_KEY"));
}

export function aiEndpoint(): { url: string; headers: Record<string, string>; model: string } {
  const orKey = Deno.env.get("OPENROUTER_API_KEY");
  const model = resolveDefaultAiModel();
  if (orKey) {
    return {
      url: OPENROUTER_URL,
      model,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orKey}`,
        "HTTP-Referer": Deno.env.get("APP_PUBLIC_URL") || "https://dawjang.com",
        "X-Title": "DawJang",
      },
    };
  }
  return {
    url: LOVABLE_URL,
    model,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${Deno.env.get("LOVABLE_API_KEY")}`,
    },
  };
}

/** Appel chat-completions (format OpenAI) avec le modèle configuré par env (ou repli sûr). */
export function callAI(body: Record<string, unknown>): Promise<Response> {
  const { url, headers, model } = aiEndpoint();
  const explicitModel = typeof body.model === "string" && body.model.trim() ? body.model.trim() : model;
  return fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ ...body, model: explicitModel }),
  });
}
