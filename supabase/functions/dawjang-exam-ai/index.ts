import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import {
  handleAuditExamAnnale,
  handleExtractAtomicMatrix,
  handleGenerateExamenBlancBlock,
  handleVisionOcrExtract,
} from "../_shared/examen-blanc-ai.ts";
import { getAiPoolSummary } from "../_shared/sonnet-pool.ts";
import {
  canUseSonnetPriority,
  getUserPlanInfo,
  checkExamAiActionAccess,
  finalizeExamAiAction,
  logPersistentAiRequest,
} from "../_shared/plan-utils.ts";

declare const EdgeRuntime:
  | {
      waitUntil(promise: Promise<unknown>): void;
    }
  | undefined;

const ENGINE_VERSION = "3.2-ucad-v2-omr";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Méthode non autorisée" }, 405);
  }

  try {
    const userInfo = await getUserPlanInfo(req);
    if (!userInfo) return jsonResponse({ error: "Authentification requise" }, 401);

    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse({ error: "Requête invalide" }, 400);
    }

    if (body?.action === "pool_status") {
      return jsonResponse({
        ok: true,
        version: ENGINE_VERSION,
        pool: getAiPoolSummary(),
      });
    }

    const accessError = await checkExamAiActionAccess(userInfo, body);
    if (accessError) return accessError;

    if (body?.action === "vision_ocr_extract") {
      const res = await handleVisionOcrExtract(body);
      return jsonResponse(res, res.error ? res.status || 500 : 200);
    }

    if (body?.action === "generate_examen_blanc_block") {
      // Verrou serveur : Sonnet 4.6 Critic réservé exclusivement aux plans Napoléon (pro) et admin
      const gatedBody = {
        ...body,
        enableSonnetCritic: canUseSonnetPriority(userInfo.plan),
      };
      const inputChars =
        typeof body.lessonContent === "string"
          ? body.lessonContent.length
          : typeof body.courseContent === "string"
          ? body.courseContent.length
          : 0;
      const finalizeBlock = async (res: { error?: unknown; status?: number; block?: { items?: unknown[] } } | null) => {
        const failed = !res || Boolean(res.error);
        const actualUnits = Array.isArray(res?.block?.items) && res.block.items.length > 0
          ? res.block.items.length
          : undefined;
        await finalizeExamAiAction(userInfo, body, failed ? "refunded" : "committed", actualUnits);
        await logPersistentAiRequest({
          userId: userInfo.userId,
          functionName: "dawjang-exam-ai",
          inputChars,
          status: failed ? (res?.status || 500) : 200,
        });
      };

      if (gatedBody?.stream === true) {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            const emit = (event: string, data: unknown) => {
              try {
                controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
              } catch {
                // client fermé
              }
            };
            const work = (async () => {
              try {
                emit("progress", { stage: "start", message: "Initialisation du pipeline docimologique…" });
                const res = await handleGenerateExamenBlancBlock(gatedBody, {
                  onStageProgress: (stage, message) => emit("progress", { stage, message }),
                });
                await finalizeBlock(res);
                if (res.error) {
                  emit("error", { error: res.error, status: res.status || 500, issues: res.issues });
                } else {
                  emit("block", res);
                }
              } catch (err) {
                await finalizeBlock(null);
                emit("error", {
                  error: err instanceof Error ? err.message : "Erreur de composition en continu.",
                  status: 500,
                });
              } finally {
                try {
                  controller.close();
                } catch {
                  // déjà fermé
                }
              }
            })();

            if (typeof EdgeRuntime !== "undefined" && typeof EdgeRuntime.waitUntil === "function") {
              EdgeRuntime.waitUntil(work);
            }
          },
        });
        return new Response(stream, {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
          },
        });
      }
      try {
        const res = await handleGenerateExamenBlancBlock(gatedBody);
        await finalizeBlock(res);
        return jsonResponse(res, res.error ? res.status || 500 : 200);
      } catch (err) {
        await finalizeBlock(null);
        throw err;
      }
    }

    if (body?.action === "audit_exam_annale") {
      const res = await handleAuditExamAnnale(body);
      return jsonResponse(res, res.error ? res.status || 500 : 200);
    }

    if (body?.action === "extract_atomic_matrix") {
      const res = await handleExtractAtomicMatrix(body);
      return jsonResponse(res, res.error ? res.status || 500 : 200);
    }

    return jsonResponse(
      { error: `Action non reconnue : ${String(body?.action || "aucune")}` },
      400
    );
  } catch (error) {
    const invalidJson = error instanceof SyntaxError;
    console.error("[dawjang-exam-ai] Erreur non capturée:", error);
    return jsonResponse(
      { error: invalidJson ? "Requête JSON invalide." : "Erreur interne dawjang-exam-ai." },
      invalidJson ? 400 : 500
    );
  }
});
