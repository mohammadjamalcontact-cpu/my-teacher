// Auth state: loading | authed | guest. The root-layout gate reads status and
// decides what renders; sign-in/out only update state here.
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";

import { api, clearToken, getToken, setToken, subscribeToAuthExpiry } from "@/src/api";

export type AuthUser = {
  user_id: string;
  name: string;
  email: string;
  role: "student" | "teacher" | "admin";
  level: "school" | "university";
  language: "en" | "ar";
  points: number;
  streak_count: number;
  created_at?: string | null;
};

type AuthStatus = "loading" | "authed" | "guest";

type AuthValue = {
  status: AuthStatus;
  user: AuthUser | null;
  setUser: (u: AuthUser | null) => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue>({
  status: "loading",
  user: null,
  setUser: () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(
    () =>
      subscribeToAuthExpiry(() => {
        setUser(null);
        setStatus("guest");
      }),
    [],
  );

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (!token) {
        setStatus("guest");
        return;
      }
      try {
        const me = await api<AuthUser>("/auth/me");
        setUser(me);
        setStatus("authed");
      } catch {
        await clearToken();
        setStatus("guest");
      }
    })();
  }, []);

  const signOut = async () => {
    try {
      await api("/auth/logout", { method: "POST", body: {} });
    } catch {
      // token is cleared locally regardless
    }
    await clearToken();
    setUser(null);
    setStatus("guest");
  };

  return (
    <AuthContext.Provider value={{ status, user, setUser: (u) => {
      setUser(u);
      if (u) setStatus("authed");
    }, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  return useContext(AuthContext);
}

export { setToken };
