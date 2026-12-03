import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { currentUser, myEntry, onChange } from "./api";
import type { Entry, Profile } from "./types";
import { applyPalette, currentPalette } from "./palette";

type Ctx = { user: Profile | null; loading: boolean; refresh: () => Promise<void> };
const AuthCtx = createContext<Ctx>({ user: null, loading: true, refresh: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { setUser(await currentUser()); } catch { setUser(null); } finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); const off = onChange(() => { refresh(); }); return () => { off(); }; }, [refresh]);
  return <AuthCtx.Provider value={{ user, loading, refresh }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

/* Theme: light, dark or follow the device. Saved on this device. */
export type Theme = "system" | "dark" | "light";
export function getTheme(): Theme { try { return (localStorage.getItem("vetta-theme") as Theme) || "light"; } catch { return "light"; } }
export function applyTheme(t: Theme) {
  const dark = t === "dark" || (t === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  applyPalette(currentPalette());
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute("content", dark ? "#000000" : "#FFFFFF");
}
export function setTheme(t: Theme) { try { localStorage.setItem("vetta-theme", t); } catch {} applyTheme(t); }

/* The signed-in creator's Drop entry, shared app-wide so the "finish your entry" prompt
   shows everywhere and disappears the moment an entry is sent. */
let entryCache: { uid: string; entry: Entry | null } | null = null;
const entryListeners = new Set<() => void>();
export function setMyEntry(uid: string, entry: Entry | null) { entryCache = { uid, entry }; entryListeners.forEach((f) => f()); }
export function useMyEntry(): Entry | null | undefined {
  const { user } = useAuth();
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); entryListeners.add(f); return () => { entryListeners.delete(f); }; }, []);
  useEffect(() => {
    if (!user || user.role !== "creator") return;
    if (entryCache?.uid === user.id) return;
    myEntry().then((e) => setMyEntry(user.id, e)).catch(() => setMyEntry(user.id, null));
  }, [user?.id]);
  if (!user || user.role !== "creator") return null;
  return entryCache?.uid === user.id ? entryCache.entry : undefined;
}
