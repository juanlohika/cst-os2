"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  profilePhotoUrl: string | null;
  status: string;
}

interface AuthCtx {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
}

const Ctx = createContext<AuthCtx>({ user: null, token: null, loading: true });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const t = sessionStorage.getItem("cst_token");
    if (!t) {
      router.replace("/auth/login");
      return;
    }
    setToken(t);
    api
      .get<AuthUser>("/auth/me", t)
      .then((u) => {
        setUser(u);
        setLoading(false);
      })
      .catch(() => {
        sessionStorage.removeItem("cst_token");
        router.replace("/auth/login");
      });
  }, [router]);

  return <Ctx.Provider value={{ user, token, loading }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
