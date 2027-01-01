import type { ReactNode } from "react";

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

import { attachBack } from "@/lib/telegram";

type Guard = () => { dirty: boolean; busy: boolean };
type Back = { run: () => void; priority: number };
interface NavigationContext {
  requestLeave: (action: () => void) => void;
  registerGuard: (id: string, guard: Guard) => () => void;
  registerBack: (id: string, back: Back) => () => void;
}
const Context = createContext<NavigationContext | null>(null);

/** One owner for Telegram BackButton and explicit in-app leave attempts. */
export function NavigationProvider({ children }: { children: ReactNode }) {
  const guards = useRef(new Map<string, Guard>());
  const backs = useRef(new Map<string, Back>());
  const [revision, setRevision] = useState(0);
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef(new Map<string, number>());

  const registerGuard = useCallback((id: string, guard: Guard) => {
    guards.current.set(id, guard);
    setRevision((value) => value + 1);

    return () => { guards.current.delete(id); setRevision((value) => value + 1); };
  }, []);
  const registerBack = useCallback((id: string, back: Back) => {
    backs.current.set(id, back);
    setRevision((value) => value + 1);

    return () => { backs.current.delete(id); setRevision((value) => value + 1); };
  }, []);
  const requestLeave = useCallback((action: () => void) => {
    const active = [...guards.current.values()].map((guard) => guard());

    if (active.some((guard) => guard.busy)) return;
    if (active.some((guard) => guard.dirty) && !window.confirm("Выйти без сохранения изменений?")) return;
    action();
  }, []);

  useEffect(() => {
    if (!backs.current.size) return;

    return attachBack(() => {
      [...backs.current.values()].sort((a, b) => b.priority - a.priority)[0]?.run();
    });
  }, [revision]);

  useEffect(() => {
    const dirty = [...guards.current.values()].some((guard) => guard().dirty || guard().busy);
    const webapp = window.Telegram?.WebApp;
    const preventUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };

    if (dirty) {
      webapp?.enableClosingConfirmation?.();
      window.addEventListener("beforeunload", preventUnload);
    } else webapp?.disableClosingConfirmation?.();

    return () => {
      window.removeEventListener("beforeunload", preventUnload);
      webapp?.disableClosingConfirmation?.();
    };
  }, [revision]);

  useLayoutEffect(() => {
    const key = location.key;
    const restore = navigationType === "POP" ? positions.current.get(key) ?? 0 : 0;

    window.scrollTo({ top: restore, behavior: "instant" });
    const remember = () => positions.current.set(key, window.scrollY);

    window.addEventListener("scroll", remember, { passive: true });

    return () => window.removeEventListener("scroll", remember);
  }, [location.key, navigationType]);

  return <Context.Provider value={{ requestLeave, registerGuard, registerBack }}>{children}</Context.Provider>;
}

export function useNavigationGuard() {
  const context = useContext(Context);

  if (!context) throw new Error("NavigationProvider is missing");

  return context;
}

export function useLeaveGuard(dirty: boolean, busy = false, enabled = true) {
  const { registerGuard } = useNavigationGuard();
  const id = useId();

  useEffect(() => {
    if (enabled) return registerGuard(id, () => ({ dirty, busy }));
  }, [registerGuard, id, dirty, busy, enabled]);
}

export function useTelegramBack(handler: () => void, enabled = true, priority = 0) {
  const { registerBack } = useNavigationGuard();
  const id = useId();
  const current = useRef(handler);

  useLayoutEffect(() => { current.current = handler; });
  useEffect(() => {
    if (enabled) return registerBack(id, { run: () => current.current(), priority });
  }, [registerBack, id, enabled, priority]);
}
