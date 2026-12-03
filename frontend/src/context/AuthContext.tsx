import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { TrendingUp } from "lucide-react";
import { apiRequest, getToken, setToken } from "../lib/api";
import { CareerPulse, DashboardPulseResponse, StudentProfile, User } from "../types/careeros";

interface AuthContextValue {
  user: User | null;
  profile: StudentProfile | null;
  pulse: CareerPulse | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, full_name: string) => Promise<void>;
  demoLogin: () => Promise<void>;
  demoReset: () => Promise<void>;
  refreshSession: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [pulse, setPulse] = useState<CareerPulse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [pulseToast, setPulseToast] = useState<{ prev: number; next: number; delta: number } | null>(null);

  const prevPulseRef = useRef<{ userId: string; score: number } | null>(null);

  const refreshSession = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setProfile(null);
      setPulse(null);
      prevPulseRef.current = null;
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<DashboardPulseResponse>("/api/dashboard/pulse");
      const nextScore = Number(data.career_pulse?.overall_score ?? 0);
      const uid = data.user?.id;
      if (
        prevPulseRef.current &&
        prevPulseRef.current.userId === uid &&
        Math.abs(nextScore - prevPulseRef.current.score) >= 0.1
      ) {
        const prev = prevPulseRef.current.score;
        setPulseToast({
          prev,
          next: nextScore,
          delta: Number((nextScore - prev).toFixed(1)),
        });
        setTimeout(() => setPulseToast(null), 4500);
      }
      if (uid) {
        prevPulseRef.current = { userId: uid, score: nextScore };
      }
      setUser(data.user);
      setProfile(data.profile);
      setPulse(data.career_pulse);
    } catch {
      setToken(null);
      setUser(null);
      setProfile(null);
      setPulse(null);
      prevPulseRef.current = null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = async (email: string, password: string) => {
    const data = await apiRequest<{ access_token: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setToken(data.access_token);
    await refreshSession();
  };

  const register = async (email: string, password: string, full_name: string) => {
    const data = await apiRequest<{ access_token: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, full_name }),
    });
    setToken(data.access_token);
    await refreshSession();
  };

  const demoLogin = async () => {
    const data = await apiRequest<{ access_token: string }>("/api/auth/demo", { method: "POST" });
    setToken(data.access_token);
    await refreshSession();
  };

  const demoReset = async () => {
    prevPulseRef.current = null;
    const data = await apiRequest<{ access_token: string }>("/api/auth/demo-reset", { method: "POST" });
    setToken(data.access_token);
    await refreshSession();
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setProfile(null);
    setPulse(null);
    prevPulseRef.current = null;
  };

  return (
    <AuthContext.Provider
      value={{ user, profile, pulse, loading, login, register, demoLogin, demoReset, refreshSession, logout }}
    >
      {children}
      {pulseToast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border border-marigold/50 bg-petrol px-4 py-3 text-ivory shadow-2xl"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-marigold text-charcoal">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-marigold">
              Career Pulse Updated
            </div>
            <div className="font-mono text-sm font-bold text-white">
              {pulseToast.prev.toFixed(1)} → {pulseToast.next.toFixed(1)}{" "}
              <span className={pulseToast.delta >= 0 ? "text-sage" : "text-vermilion"}>
                ({pulseToast.delta >= 0 ? "+" : ""}
                {pulseToast.delta.toFixed(1)})
              </span>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
