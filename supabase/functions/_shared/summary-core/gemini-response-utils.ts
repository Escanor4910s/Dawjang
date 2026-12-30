// supabase/functions/_shared/summary-core/gemini-response-utils.ts
// Utilitaires purs (sans imports réseau Deno) partagés entre `gemini-client.ts` et les tests Vitest.

/**
 * Convertit un schéma OpenAPI Gemini (`OBJECT`/`ARRAY`/`STRING`/`INTEGER`) en JSON Schema standard
 * 100 % conforme au mode `strict: true` d'OpenRouter / Anthropic / OpenAI :
 * - `additionalProperties: false` sur chaque objet ;
 * - toutes les propriétés de `properties` listées dans `required` ;
 * - les clés optionnelles deviennent nullables (les enums optionnels utilisent `anyOf: [schema, { type: "null" }]`
 *   afin de ne jamais émettre `type: ["string", "null"]` avec un `enum` sans `null`).
 */
export function geminiSchemaToStandardJsonSchema(
  schema: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const origRequired = new Set<string>(
    Array.isArray(schema.required) ? schema.required.map(String) : []
  );

  for (const [k, v] of Object.entries(schema)) {
    if (k === "type" && typeof v === "string") {
      out.type = v.toLowerCase();
    } else if (k === "properties" && v && typeof v === "object") {
      const nextProps: Record<string, unknown> = {};
      for (const [pk, pv] of Object.entries(v as Record<string, unknown>)) {
        const converted =
          pv && typeof pv === "object"
            ? geminiSchemaToStandardJsonSchema(pv as Record<string, unknown>)
            : pv;
        if (!origRequired.has(pk) && converted && typeof converted === "object") {
          const convObj = converted as Record<string, unknown>;
          const isPlainScalarWithoutEnum =
            typeof convObj.type === "string" &&
            convObj.type !== "object" &&
            convObj.type !== "array" &&
            !Array.isArray(convObj.enum);
          if (isPlainScalarWithoutEnum) {
            nextProps[pk] = { ...convObj, type: [convObj.type, "null"] };
          } else {
            nextProps[pk] = { anyOf: [convObj, { type: "null" }] };
          }
        } else {
          nextProps[pk] = converted;
        }
      }
      out.properties = nextProps;
      out.required = Object.keys(nextProps);
      out.additionalProperties = false;
    } else if (k === "required") {
      if (!schema.properties) out.required = v;
    } else if (k === "items" && v && typeof v === "object") {
      out.items = geminiSchemaToStandardJsonSchema(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Extrait le texte JSON utile d'une réponse REST Gemini native en ignorant les blocs internes
 * `{ thought: true }` (Gemini 2.5 / 3 avec thinkingConfig) et en signalant `finishReason === "MAX_TOKENS"`.
 */
export function extractNativeGeminiResponseText(json: unknown): {
  text: string;
  truncated: boolean;
} {
  const candidate = (
    json as {
      candidates?: Array<{
        finishReason?: string;
        content?: { parts?: Array<{ thought?: boolean; text?: string }> };
      }>;
    }
  )?.candidates?.[0];

  const finishReason = candidate?.finishReason;
  const parts = Array.isArray(candidate?.content?.parts)
    ? candidate.content.parts
    : [];
  const text = parts
    .filter((p) => !p?.thought && typeof p?.text === "string")
    .map((p) => p.text as string)
    .join("");

  return {
    text,
    truncated: finishReason === "MAX_TOKENS",
  };
}
