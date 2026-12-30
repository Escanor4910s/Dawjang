// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { useEffect } from "react";
import { act, render, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ROOT = path.resolve(__dirname, "..");

type AuthCallback = (event: string, session: { user: { id: string } } | null) => void;

const mockState = vi.hoisted(() => ({
  authCallbacks: new Set<AuthCallback>(),
  getSessionImpl: vi.fn(),
  rpcImpl: vi.fn(),
  profileMaybeSingleImpl: vi.fn(),
  channelImpl: vi.fn(),
  removeChannelImpl: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockState.getSessionImpl(...args),
      onAuthStateChange: (cb: AuthCallback) => {
        mockState.authCallbacks.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                mockState.authCallbacks.delete(cb);
              },
            },
          },
        };
      },
    },
    rpc: (...args: unknown[]) => mockState.rpcImpl(...args),
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: (...args: unknown[]) => mockState.profileMaybeSingleImpl(...args),
        }),
      }),
    }),
    channel: (name: string) => {
      const ch = {
        name,
        on: vi.fn().mockReturnThis(),
        subscribe: vi.fn().mockReturnThis(),
      };
      mockState.channelImpl(name, ch);
      return ch;
    },
    removeChannel: (...args: unknown[]) => mockState.removeChannelImpl(...args),
  },
}));

function createDeferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function walkCss(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkCss(full, out);
    else if (entry.name.endsWith(".css")) out.push(full);
  }
  return out;
}

describe("Final Review TDD — Critical #1-#2 & Important #3-#7", () => {
  beforeEach(() => {
    vi.resetModules();
    mockState.authCallbacks.clear();
    mockState.getSessionImpl.mockReset();
    mockState.rpcImpl.mockReset();
    mockState.profileMaybeSingleImpl.mockReset();
    mockState.channelImpl.mockReset();
    mockState.removeChannelImpl.mockReset();
    localStorage.clear();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("Critical #1 + Important #4 : un fetch en vol ne ressuscite jamais Admin/Pro après SIGNED_OUT, démonte le canal tout de suite et déduplique les refreshs forcés", async () => {
    const rpcDeferred = createDeferred<{ data: boolean; error: null }>();
    const profileDeferred = createDeferred<{
      data: { plan: string; plan_expires_at: null };
      error: null;
    }>();

    let currentSession: { user: { id: string } } | null = { user: { id: "user-admin" } };
    mockState.getSessionImpl.mockImplementation(async () => ({
      data: { session: currentSession },
    }));
    mockState.rpcImpl.mockImplementation(() => rpcDeferred.promise);
    mockState.profileMaybeSingleImpl.mockImplementation(() => profileDeferred.promise);

    const { useUserRole } = await import("@/hooks/useUserRole");

    const statesA: Array<{ isAdmin: boolean; plan: string; loading: boolean }> = [];
    const statesB: Array<{ isAdmin: boolean; plan: string; loading: boolean }> = [];

    function Probe({ sink }: { sink: typeof statesA }) {
      const role = useUserRole();
      useEffect(() => {
        sink.push({ isAdmin: role.isAdmin, plan: role.plan, loading: role.loading });
      }, [role.isAdmin, role.plan, role.loading, sink]);
      return null;
    }

    render(
      <>
        <Probe sink={statesA} />
        <Probe sink={statesB} />
      </>
    );

    // Attendre que getSession() ait démarré rpc/profile pour user-admin
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockState.rpcImpl).toHaveBeenCalledTimes(1);

    // Déconnexion PENDANT que le fetch Admin/Pro est encore en vol
    currentSession = null;
    await act(async () => {
      mockState.authCallbacks.forEach((cb) => cb("SIGNED_OUT", null));
      await Promise.resolve();
    });

    // La réponse tardive de user-admin arrive APRÈS SIGNED_OUT
    await act(async () => {
      rpcDeferred.resolve({ data: true, error: null });
      profileDeferred.resolve({ data: { plan: "pro", plan_expires_at: null }, error: null });
      await Promise.resolve();
      await Promise.resolve();
    });

    // Aucun consommateur ne doit avoir ressuscité isAdmin=true ou plan="pro"
    expect(statesA[statesA.length - 1]).toMatchObject({ isAdmin: false, plan: "gratuit" });
    expect(statesB[statesB.length - 1]).toMatchObject({ isAdmin: false, plan: "gratuit" });
    expect(mockState.channelImpl).not.toHaveBeenCalled();

    // Maintenant User B se connecte : SIGNED_IN sur 2 consommateurs montés doit dédupliquer le fetch forcé (1 seul appel rpc)
    const userBRpc = createDeferred<{ data: boolean; error: null }>();
    const userBProfile = createDeferred<{
      data: { plan: string; plan_expires_at: null };
      error: null;
    }>();
    currentSession = { user: { id: "user-b" } };
    mockState.rpcImpl.mockClear();
    mockState.rpcImpl.mockImplementation(() => userBRpc.promise);
    mockState.profileMaybeSingleImpl.mockImplementation(() => userBProfile.promise);

    await act(async () => {
      mockState.authCallbacks.forEach((cb) => cb("SIGNED_IN", currentSession));
      await Promise.resolve();
      await Promise.resolve();
    });

    // Pendant le chargement après SIGNED_OUT -> SIGNED_IN, loading doit être true et 1 seul RPC doit partir
    expect(statesA[statesA.length - 1].loading).toBe(true);
    expect(mockState.rpcImpl).toHaveBeenCalledTimes(1);

    await act(async () => {
      userBRpc.resolve({ data: false, error: null });
      userBProfile.resolve({ data: { plan: "premium", plan_expires_at: null }, error: null });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(statesA[statesA.length - 1]).toMatchObject({
      isAdmin: false,
      plan: "premium",
      loading: false,
    });
    expect(mockState.channelImpl).toHaveBeenCalledWith("plan-changes-user-b", expect.anything());

    // SIGNED_OUT doit démonter sharedPlanChannel immédiatement (sans attendre 800ms)
    currentSession = null;
    await act(async () => {
      mockState.authCallbacks.forEach((cb) => cb("SIGNED_OUT", null));
      await Promise.resolve();
    });
    expect(mockState.removeChannelImpl).toHaveBeenCalledTimes(1);
  });

  it("Critical #2 : useNotifications ouvre quand même le canal partagé si le consommateur initiateur démonte pendant getSession() alors qu'un 2e consommateur reste actif", async () => {
    const sessionDeferred = createDeferred<{ data: { session: { user: { id: string } } } }>();
    mockState.getSessionImpl.mockImplementation(() => sessionDeferred.promise);

    const { useNotifications } = await import("@/hooks/useNotifications");

    function Consumer() {
      useNotifications();
      return null;
    }

    const viewA = render(<Consumer />);
    const viewB = render(<Consumer />);

    // Consumer A (qui a lancé getSession) démonte AVANT la résolution de getSession
    viewA.unmount();

    await act(async () => {
      sessionDeferred.resolve({ data: { session: { user: { id: "user-notif-1" } } } });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockState.channelImpl).toHaveBeenCalledWith(
      "dawjang-notifications-user-notif-1",
      expect.anything()
    );
    viewB.unmount();
  });

  it("Important #6 : ThemeProvider stabilise la référence de setTheme entre les changements de thème", async () => {
    const { ThemeProvider, useTheme } = await import("@/components/ThemeProvider");
    const refs: Array<(t: "dark" | "light" | "system") => void> = [];
    let triggerToggle: (() => void) | null = null;

    function ThemeProbe() {
      const { theme, setTheme } = useTheme();
      refs.push(setTheme);
      triggerToggle = () => setTheme(theme === "dark" ? "light" : "dark");
      return null;
    }

    render(
      <ThemeProvider defaultTheme="light">
        <ThemeProbe />
      </ThemeProvider>
    );

    await act(async () => {
      triggerToggle?.();
    });

    expect(refs.length).toBeGreaterThanOrEqual(2);
    expect(refs[0]).toBe(refs[refs.length - 1]);
  });

  it("Important #7 : Drawer évacue le focus d'un bouton situé dans un Dialog parent avant ouverture", async () => {
    const { Drawer } = await import("@/components/ui/drawer");

    const { getByTestId, rerender } = render(
      <div role="dialog">
        <button data-testid="parent-dialog-btn" type="button">
          Ouvrir tiroir
        </button>
        <Drawer open={false}>
          <div />
        </Drawer>
      </div>
    );

    const btn = getByTestId("parent-dialog-btn");
    btn.focus();
    expect(document.activeElement).toBe(btn);

    rerender(
      <div role="dialog">
        <button data-testid="parent-dialog-btn" type="button">
          Ouvrir tiroir
        </button>
        <Drawer open={true}>
          <div />
        </Drawer>
      </div>
    );

    expect(document.activeElement).not.toBe(btn);
  });

  it("Important #3 & #5 : aucune animation transform/opacity cassée, zéro transition-[transform,colors] invalide et zéro transition: all en CSS", () => {
    const examSrc = fs.readFileSync(path.join(ROOT, "src/pages/ExamenBlanc.tsx"), "utf8");
    expect(examSrc).not.toContain("transition-[transform,colors]");
    expect(examSrc).toContain("transition-[transform,opacity] duration-300");

    const searchSrc = fs.readFileSync(path.join(ROOT, "src/components/GlobalSearch.tsx"), "utf8");
    expect(searchSrc).toContain("h-3.5 w-3.5 transition-[transform,opacity,color] duration-150");

    const examsSrc = fs.readFileSync(path.join(ROOT, "src/pages/Exams.tsx"), "utf8");
    expect(examsSrc).toContain(
      "transition-[color,background-color,border-color,transform] duration-150"
    );

    const libSrc = fs.readFileSync(path.join(ROOT, "src/pages/Library.tsx"), "utf8");
    expect(libSrc).toContain("opacity-70 group-hover:opacity-100 hover:text-foreground hover:bg-muted transition-[color,background-color,opacity]");

    const cssHits: string[] = [];
    for (const cssPath of walkCss(path.join(ROOT, "src"))) {
      const lines = fs.readFileSync(cssPath, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (/\btransition\s*:\s*all\b/i.test(line)) {
          cssHits.push(`${path.relative(ROOT, cssPath)}:${idx + 1}`);
        }
      });
    }
    expect(cssHits).toEqual([]);
  });
});
