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

type PlanUpdatePayload = { plan?: unknown; plan_expires_at?: unknown };
type PlanUpdateListener = (profile: PlanUpdatePayload) => void;

// Singleton Realtime mutualisé entre tous les consommateurs de useUserRole()
// (PlanGuard, Toaster, NotificationsDropdown, MobileControlsDrawerContent, etc.)
let sharedPlanChannel: ReturnType<typeof supabase.channel> | null = null;
let sharedPlanUserId: string | null = null;
let sharedPlanCleanupTimer: ReturnType<typeof setTimeout> | null = null;
const sharedPlanListeners = new Set<PlanUpdateListener>();

function teardownSharedPlanChannelNow() {
  if (sharedPlanCleanupTimer) {
    clearTimeout(sharedPlanCleanupTimer);
    sharedPlanCleanupTimer = null;
  }
  if (sharedPlanChannel) {
    const ch = sharedPlanChannel;
    sharedPlanChannel = null;
    sharedPlanUserId = null;
    void supabase.removeChannel(ch);
  }
}

function subscribeSharedPlanRealtime(
  userId: string,
  listener: PlanUpdateListener
): () => void {
  if (sharedPlanCleanupTimer) {
    clearTimeout(sharedPlanCleanupTimer);
    sharedPlanCleanupTimer = null;
  }
  sharedPlanListeners.add(listener);

  if (!sharedPlanChannel || sharedPlanUserId !== userId) {
    if (sharedPlanChannel) {
      const prev = sharedPlanChannel;
      sharedPlanChannel = null;
      sharedPlanUserId = null;
      void supabase.removeChannel(prev);
    }
    sharedPlanUserId = userId;
    sharedPlanChannel = supabase
      .channel(`plan-changes-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          const profile = payload.new as PlanUpdatePayload;
          sharedPlanListeners.forEach((cb) => cb(profile));
        }
      )
      .subscribe();
  }

  return () => {
    sharedPlanListeners.delete(listener);
    if (sharedPlanListeners.size > 0 || !sharedPlanChannel) return;
    if (sharedPlanCleanupTimer) clearTimeout(sharedPlanCleanupTimer);
    sharedPlanCleanupTimer = setTimeout(() => {
      sharedPlanCleanupTimer = null;
      if (sharedPlanListeners.size === 0 && sharedPlanChannel) {
        const ch = sharedPlanChannel;
        sharedPlanChannel = null;
        sharedPlanUserId = null;
        void supabase.removeChannel(ch);
      }
    }, 800);
  };
}

interface CachedRoleSnapshot {
  userId: string | null;
  isAdmin: boolean;
  plan: UserPlan;
  rawPlan: string;
  planExpiresAt: string | null;
  fetchedAt: number;
}

type RoleEvent =
  | { type: "snapshot"; snapshot: CachedRoleSnapshot }
  | { type: "signed_out" }
  | { type: "loading_start" };

const ROLE_CACHE_TTL_MS = 60_000;
let roleCacheEpoch = 0;
let cachedRoleSnapshot: CachedRoleSnapshot | null = null;
let inflightRoleFetch: Promise<CachedRoleSnapshot | null> | null = null;
let inflightRoleEpoch = -1;
let inflightRoleForced = false;
let roleAuthListenersBound = false;
const roleStateListeners = new Set<(evt: RoleEvent) => void>();

function notifyRoleListeners(evt: RoleEvent) {
  roleStateListeners.forEach((cb) => cb(evt));
}

async function loadUserRoleSnapshot(force = false): Promise<CachedRoleSnapshot | null> {
  const myEpoch = roleCacheEpoch;

  if (
    inflightRoleFetch &&
    inflightRoleEpoch === myEpoch &&
    (!force || inflightRoleForced)
  ) {
    return inflightRoleFetch;
  }

  const run = (async (): Promise<CachedRoleSnapshot | null> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (myEpoch !== roleCacheEpoch) return null;
    const user = session?.user ?? null;

    // Vérifie toujours que le snapshot en cache appartient à la session active
    if (
      !force &&
      cachedRoleSnapshot &&
      cachedRoleSnapshot.userId === (user?.id ?? null) &&
      Date.now() - cachedRoleSnapshot.fetchedAt < ROLE_CACHE_TTL_MS
    ) {
      return cachedRoleSnapshot;
    }

    if (!user) {
      const empty: CachedRoleSnapshot = {
        userId: null,
        isAdmin: false,
        plan: "gratuit",
        rawPlan: "gratuit",
        planExpiresAt: null,
        fetchedAt: Date.now(),
      };
      if (myEpoch !== roleCacheEpoch) return null;
      cachedRoleSnapshot = empty;
      return empty;
    }

    const [{ data: isAdminResult, error: adminError }, { data: profile }] =
      await Promise.all([
        supabase.rpc("is_admin"),
        supabase
          .from("profiles")
          .select("plan, plan_expires_at")
          .eq("id", user.id)
          .maybeSingle(),
      ]);

    // Si SIGNED_OUT ou changement d'utilisateur a eu lieu pendant le fetch, abandonne sans écrire le cache
    if (myEpoch !== roleCacheEpoch) return null;

    if (adminError) {
      console.error("Error checking admin role:", adminError);
    }

    const resolvedPlan = activePlan(profile?.plan, profile?.plan_expires_at);
    const snap: CachedRoleSnapshot = {
      userId: user.id,
      isAdmin: Boolean(isAdminResult),
      plan: resolvedPlan,
      rawPlan:
        typeof profile?.plan === "string" && profile.plan
          ? profile.plan
          : "gratuit",
      planExpiresAt:
        typeof profile?.plan_expires_at === "string"
          ? profile.plan_expires_at
          : null,
      fetchedAt: Date.now(),
    };
    cachedRoleSnapshot = snap;
    return snap;
  })();

  inflightRoleFetch = run;
  inflightRoleEpoch = myEpoch;
  inflightRoleForced = force;
  try {
    return await run;
  } finally {
    if (inflightRoleFetch === run) {
      inflightRoleFetch = null;
      inflightRoleEpoch = -1;
      inflightRoleForced = false;
    }
  }
}

function bindSharedRoleListeners() {
  if (roleAuthListenersBound) return;
  roleAuthListenersBound = true;

  supabase.auth.onAuthStateChange((event) => {
    // Ne JAMAIS repasser loading=true lors d'un TOKEN_REFRESHED (évite de démonter <PlanGuard> en plein examen)
    if (event === "TOKEN_REFRESHED") {
      return;
    }

    if (event === "SIGNED_OUT") {
      roleCacheEpoch += 1;
      cachedRoleSnapshot = null;
      inflightRoleFetch = null;
      inflightRoleEpoch = -1;
      inflightRoleForced = false;
      teardownSharedPlanChannelNow();
      notifyRoleListeners({ type: "signed_out" });
      return;
    }

    if (event === "SIGNED_IN" || event === "USER_UPDATED") {
      roleCacheEpoch += 1;
      cachedRoleSnapshot = null;
      inflightRoleFetch = null;
      inflightRoleEpoch = -1;
      inflightRoleForced = false;
      const myEpoch = roleCacheEpoch;
      notifyRoleListeners({ type: "loading_start" });
      void loadUserRoleSnapshot(true).then((snap) => {
        if (snap && myEpoch === roleCacheEpoch) {
          notifyRoleListeners({ type: "snapshot", snapshot: snap });
        }
      });
    }
  });

  if (typeof window !== "undefined") {
    window.addEventListener("hippocampus_plan_updated", () => {
      const myEpoch = roleCacheEpoch;
      void loadUserRoleSnapshot(true).then((snap) => {
        if (snap && myEpoch === roleCacheEpoch) {
          notifyRoleListeners({ type: "snapshot", snapshot: snap });
        }
      });
    });
  }
}

export const useUserRole = (): UserRoleData => {
  const [isAdmin, setIsAdmin] = useState(() => cachedRoleSnapshot?.isAdmin ?? false);
  const [plan, setPlan] = useState<UserPlan>(() => cachedRoleSnapshot?.plan ?? "gratuit");
  const [rawPlan, setRawPlan] = useState<string>(() => cachedRoleSnapshot?.rawPlan ?? "gratuit");
  const [planExpiresAt, setPlanExpiresAt] = useState<string | null>(
    () => cachedRoleSnapshot?.planExpiresAt ?? null
  );
  const [loading, setLoading] = useState(() => cachedRoleSnapshot === null);
  const [activeUserId, setActiveUserId] = useState<string | null>(
    () => cachedRoleSnapshot?.userId ?? null
  );
  const hasHydratedRef = useRef(cachedRoleSnapshot !== null);

  const applySnapshot = useCallback((snap: CachedRoleSnapshot) => {
    setActiveUserId(snap.userId);
    setIsAdmin(snap.isAdmin);
    setPlan(snap.plan);
    setRawPlan(snap.rawPlan);
    setPlanExpiresAt(snap.planExpiresAt);
    hasHydratedRef.current = true;
    setLoading(false);
  }, []);

  const fetchUserRole = useCallback(async (force = false) => {
    const startEpoch = roleCacheEpoch;
    try {
      const snap = await loadUserRoleSnapshot(force);
      if (!snap || startEpoch !== roleCacheEpoch) return;
      applySnapshot(snap);
    } catch (error) {
      if (startEpoch !== roleCacheEpoch) return;
      console.error("Error fetching user role:", error);
      hasHydratedRef.current = true;
      setLoading(false);
    }
  }, [applySnapshot]);

  useEffect(() => {
    bindSharedRoleListeners();

    const listener = (evt: RoleEvent) => {
      if (evt.type === "signed_out") {
        hasHydratedRef.current = false;
        setActiveUserId(null);
        setIsAdmin(false);
        setPlan("gratuit");
        setRawPlan("gratuit");
        setPlanExpiresAt(null);
        setLoading(false);
        return;
      }
      if (evt.type === "loading_start") {
        if (!hasHydratedRef.current) {
          setLoading(true);
        }
        return;
      }
      applySnapshot(evt.snapshot);
    };

    roleStateListeners.add(listener);
    void fetchUserRole(false);

    return () => {
      roleStateListeners.delete(listener);
    };
  }, [applySnapshot, fetchUserRole]);

  // Canal Realtime mutualisé par utilisateur pour suivre les activations / résiliations serveur
  useEffect(() => {
    if (!activeUserId) return;

    const unsubscribeRealtime = subscribeSharedPlanRealtime(activeUserId, (profile) => {
      const nextPlan = activePlan(profile.plan, profile.plan_expires_at);
      const nextRaw =
        typeof profile.plan === "string" && profile.plan ? profile.plan : "gratuit";
      const nextExp =
        typeof profile.plan_expires_at === "string" ? profile.plan_expires_at : null;
      if (cachedRoleSnapshot && cachedRoleSnapshot.userId === activeUserId) {
        cachedRoleSnapshot = {
          ...cachedRoleSnapshot,
          plan: nextPlan,
          rawPlan: nextRaw,
          planExpiresAt: nextExp,
          fetchedAt: Date.now(),
        };
      }
      setPlan(nextPlan);
      setRawPlan(nextRaw);
      setPlanExpiresAt(nextExp);
    });

    return () => {
      unsubscribeRealtime();
    };
  }, [activeUserId]);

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

  const refetch = useCallback(() => fetchUserRole(true), [fetchUserRole]);

  return {
    isAdmin,
    plan,
    rawPlan,
    planExpiresAt,
    loading,
    hasAccess,
    refetch,
  };
};
