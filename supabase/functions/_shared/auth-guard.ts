// supabase/functions/_shared/auth-guard.ts
import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://dawjang.com",
  "https://www.dawjang.com",
  "https://obsmed.space",
  "https://www.obsmed.space",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const publicUrl = Deno.env.get("APP_PUBLIC_URL")?.replace(/\/+$/, "") ?? "";
  const isAllowed =
    ALLOWED_ORIGINS.has(origin) || (publicUrl.length > 0 && origin === publicUrl);
  const allowedOrigin = isAllowed ? origin : (publicUrl || "https://dawjang.com");

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Vary": "Origin",
  };
}

export interface AuthContext {
  user: User;
  supabaseUser: SupabaseClient;
  supabaseAdmin: SupabaseClient;
  corsHeaders: Record<string, string>;
}

export async function requireAuth(
  req: Request,
  options: { requireAdmin?: boolean } = {}
): Promise<AuthContext | Response> {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return new Response(
      JSON.stringify({ error: "Authentification requise." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const token = authHeader.slice("Bearer ".length).trim();
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: { user }, error } = await supabaseUser.auth.getUser(token);
  if (error || !user) {
    return new Response(
      JSON.stringify({ error: "Session invalide ou expirée." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (options.requireAdmin) {
    const { data: isAdmin, error: roleError } = await supabaseUser.rpc("is_admin");
    if (roleError || !isAdmin) {
      return new Response(
        JSON.stringify({ error: "Accès réservé aux administrateurs." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

  return { user, supabaseUser, supabaseAdmin, corsHeaders };
}
