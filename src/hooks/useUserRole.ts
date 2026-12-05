import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

export type UserPlan = "gratuit" | "premium" | "pro" | "admin";

export function activePlan(plan: unknown, expiresAt: unknown): UserPlan {
  if (typeof expiresAt === "string" && expiresAt.trim() !== "") {
    const expiresMs = new Date(expiresAt).getTime();
    if (!Number.isNaN(expiresMs) && expiresMs <= Date.now()) {
      return "gratuit";
    }
  }
  const normalized = typeof plan === "string" ? plan.trim().toLowerCase() : "";
  if (normalized === "napoleon" || normalized === "major" || normalized === "pro") {
    return "pro";
  }
  if (normalized === "taoiste" || normalized === "premium") {
    return "premium";
  }
  return "gratuit";
}

interface UserRoleData {
  isAdmin: boolean;
  plan: UserPlan;
  rawPlan: string;
  planExpiresAt: string | null;
  loading: boolean;
  hasAccess: (requiredPlan: "premium" | "pro") => boolean;
  refetch: () => Promise<void>;
}

export const useUserRole = (): UserRoleData => {
  const [isAdmin, setIsAdmin] = useState(false);
  const [plan, setPlan] = useState<UserPlan>("gratuit");
  const [rawPlan, setRawPlan] = useState<string>("gratuit");
  const [planExpiresAt, setPlanExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authVersion, setAuthVersion] = useState(0);
  const [activeUserId, setActiveUserId] = useState<string | null>(null);
  const hasHydratedRef = useRef(false);

  const fetchUserRole = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setActiveUserId(null);
        setIsAdmin(false);
        setPlan("gratuit");
        setRawPlan("gratuit");
        setPlanExpiresAt(null);
        hasHydratedRef.current = true;
        setLoading(false);
        return;
      }

      setActiveUserId(user.id);

      const { data: isAdminResult, error: adminError } = await supabase.rpc("is_admin");
      if (adminError) {
        console.error("Error checking admin role:", adminError);
      }
      setIsAdmin(Boolean(isAdminResult));

      const { data: profile } = await supabase
        .from("profiles")
        .select("plan, plan_expires_at")
        .eq("id", user.id)
        .maybeSingle();

      const resolvedPlan = activePlan(profile?.plan, profile?.plan_expires_at);
      setPlan(resolvedPlan);
      setRawPlan(typeof profile?.plan === "string" && profile.plan ? profile.plan : "gratuit");
      setPlanExpiresAt(
        typeof profile?.plan_expires_at === "string" ? profile.plan_expires_at : null
      );

      hasHydratedRef.current = true;
      setLoading(false);
    } catch (error) {
      console.error("Error fetching user role:", error);
      hasHydratedRef.current = true;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUserRole();
  }, [fetchUserRole, authVersion]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      // Ne JAMAIS repasser loading=true lors d'un TOKEN_REFRESHED (évite de démonter <PlanGuard> en plein examen)
      if (event === "TOKEN_REFRESHED") {
        return;
      }

      if (event === "SIGNED_OUT") {
        setActiveUserId(null);
        setIsAdmin(false);
        setPlan("gratuit");
        setRawPlan("gratuit");
        setPlanExpiresAt(null);
        setLoading(false);
        return;
      }

      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        if (!hasHydratedRef.current) {
          setLoading(true);
        }
        setAuthVersion((version) => version + 1);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Canal Realtime unique par utilisateur pour suivre les activations / résiliations serveur
  useEffect(() => {
    if (!activeUserId) return;

    const channel = supabase
      .channel(`plan-changes-${activeUserId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${activeUserId}`,
        },
        (payload) => {
          const profile = payload.new as { plan?: unknown; plan_expires_at?: unknown };
          setPlan(activePlan(profile.plan, profile.plan_expires_at));
          setRawPlan(typeof profile.plan === "string" && profile.plan ? profile.plan : "gratuit");
          setPlanExpiresAt(
            typeof profile.plan_expires_at === "string" ? profile.plan_expires_at : null
          );
        }
      )
      .subscribe();

    const handleLocalPlanUpdate = () => {
      void fetchUserRole();
    };
    window.addEventListener("hippocampus_plan_updated", handleLocalPlanUpdate);

    return () => {
      void supabase.removeChannel(channel);
      window.removeEventListener("hippocampus_plan_updated", handleLocalPlanUpdate);
    };
  }, [activeUserId, fetchUserRole]);

  const hasAccess = (requiredPlan: "premium" | "pro"): boolean => {
    if (isAdmin || plan === "admin") return true;
    if (requiredPlan === "premium") {
      return plan === "premium" || plan === "pro";
    }
    if (requiredPlan === "pro") {
      return plan === "pro";
    }
    return false;
  };

  return {
    isAdmin,
    plan,
    rawPlan,
    planExpiresAt,
    loading,
    hasAccess,
    refetch: fetchUserRole,
  };
};
