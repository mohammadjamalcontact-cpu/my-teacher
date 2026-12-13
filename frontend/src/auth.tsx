// Auth state: loading | authed | guest. The root-layout gate reads status and
// decides what renders; sign-in/out only update state here.
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";

import { api, clearToken, getToken, setToken } from "@/src/api";
import { registerPush, unregisterPush } from "@/src/push";

export type AuthUser = {
  user_id: string;
  name: string;
  email: string;
  role: "student" | "admin";
  level: "school" | "university";
  language: "en" | "ar";
  points: number;
  streak_count: number;
  notif_streak: boolean;
  notif_tutor: boolean;
  timezone?: string;
  avatar_url?: string | null;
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

  // Ask for push permission once the student is inside the app.
  useEffect(() => {
    if (status === "authed") void registerPush();
  }, [status]);

  const signOut = async () => {
    // Stop push for this phone only, while the token still works.
    await unregisterPush();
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
