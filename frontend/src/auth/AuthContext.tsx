import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { apiGet, apiPost } from "../api/client";

export type User = {
  id: number;
  username: string;
  role: string;
  budget: number;
  photo: string | null;
  name: string | null;
};

type AuthState = {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

type MeResponse = { ok: boolean; user: User | null };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const data = await apiGet<MeResponse>("auth/me");
    setUser(data.user ?? null);
  }, []);

  useEffect(() => {
    refresh()
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [refresh]);

  const login = useCallback(async (username: string, password: string) => {
    const data = await apiPost<{ ok: boolean; user: User }>("auth/login", {
      username,
      password,
    });
    setUser(data.user);
  }, []);

  const register = useCallback(
    async (username: string, password: string, name?: string) => {
      const data = await apiPost<{ ok: boolean; user: User }>("auth/register", {
        username,
        password,
        name: name?.trim() || undefined,
      });
      setUser(data.user);
    },
    []
  );

  const logout = useCallback(async () => {
    await apiPost<{ ok: boolean }>("auth/logout", {});
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, refresh, login, register, logout }),
    [user, loading, refresh, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth fuera de AuthProvider");
  }
  return ctx;
}
