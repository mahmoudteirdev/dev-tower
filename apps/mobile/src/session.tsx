import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, call, isOffline, isTimeout } from "./api";
import { forgetDeviceKey, secrets } from "./device";

type Session = { api: string; token: string };

type Ctx = {
  ready: boolean;
  session: Session | null;
  signIn: (s: Session) => Promise<void>;
  signOut: () => Promise<void>;
  request: <T>(path: string, opts?: { method?: string; body?: unknown; timeoutMs?: number }) => Promise<T>;
  /** For Pulse and Projects only (they hold no values): the last answer is kept for offline. */
  cached: <T>(path: string) => Promise<{ data: T; offlineSince: Date | null; timedOut?: boolean }>;
};

const SessionContext = createContext<Ctx | null>(null);
const TOKEN = "dt.token";
const API = "dt.api";
const CACHE = "dt.cache:";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    void (async () => {
      const [token, api] = await Promise.all([secrets.get(TOKEN), AsyncStorage.getItem(API)]);
      if (token && api) setSession({ token, api });
      setReady(true);
    })();
  }, []);

  const signOut = useCallback(async () => {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CACHE));
    await Promise.all([secrets.del(TOKEN), forgetDeviceKey(), AsyncStorage.multiRemove(keys)]);
    setSession(null);
  }, []);

  const signIn = useCallback(async (s: Session) => {
    await Promise.all([secrets.set(TOKEN, s.token), AsyncStorage.setItem(API, s.api)]);
    setSession(s);
  }, []);

  const request = useCallback(
    async <T,>(path: string, opts: { method?: string; body?: unknown; timeoutMs?: number } = {}) => {
      if (!session) throw new ApiError("This phone isn't paired.", 401);
      try {
        return await call<T>(session.api, path, { ...opts, token: session.token });
      } catch (e) {
        // Revoked on the web (or expired): back to sign-in.
        if (e instanceof ApiError && e.status === 401) await signOut();
        throw e;
      }
    },
    [session, signOut],
  );

  const cached = useCallback(
    async <T,>(path: string) => {
      try {
        const data = await request<T>(path);
        await AsyncStorage.setItem(CACHE + path, JSON.stringify({ at: Date.now(), data }));
        return { data, offlineSince: null };
      } catch (e) {
        const saved = isOffline(e) || isTimeout(e) ? await AsyncStorage.getItem(CACHE + path) : null;
        if (!saved) throw e;
        const { at, data } = JSON.parse(saved) as { at: number; data: T };
        return { data, offlineSince: new Date(at), timedOut: isTimeout(e) };
      }
    },
    [request],
  );

  const value = useMemo(() => ({ ready, session, signIn, signOut, request, cached }), [ready, session, signIn, signOut, request, cached]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession outside SessionProvider");
  return ctx;
}

/** "14:02" */
export const clock = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
