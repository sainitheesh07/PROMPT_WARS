import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export const AuthPage: React.FC = () => {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">(
    params.get("mode") === "register" ? "register" : "login"
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { login, register, demoLogin } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "register") {
        await register(email, password, fullName);
        navigate("/onboarding");
      } else {
        await login(email, password);
        navigate("/dashboard");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setError("");
    setSubmitting(true);
    try {
      await demoLogin();
      navigate("/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not start demo session");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-ivory px-4 py-12">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-ivory-border bg-ivory-paper shadow-editorial md:grid-cols-12">
        <div className="flex flex-col justify-between bg-petrol p-8 text-ivory md:col-span-5">
          <div>
            <button type="button" onClick={() => navigate("/")} className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-vermilion font-serif font-bold text-white">
                C
              </div>
              <span className="font-serif text-xl font-semibold">CareerOS</span>
            </button>
            <h2 className="mt-8 font-serif text-2xl font-semibold leading-snug">
              Turn college coursework into verified engineering readiness.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ivory/75">
              Create your own student profile to experience onboarding → discovery → roadmap →
              projects, or jump straight into Aarav Sharma's live 3rd-year CSE workspace.
            </p>
          </div>

          <div className="mt-8 rounded-xl border border-white/15 bg-petrol-dark/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-marigold">
              <Sparkles className="h-4 w-4" aria-hidden="true" /> Hackathon Judge Shortcut
            </div>
            <p className="mt-1 text-xs text-ivory/75">
              Explore pre-populated skills, verified projects, benchmarks, and AI Career Agent history in 1 click.
            </p>
            <button
              type="button"
              onClick={handleDemo}
              disabled={submitting}
              className="btn-primary mt-3 w-full"
            >
              Enter Demo as Aarav Sharma
            </button>
          </div>
        </div>

        <div className="p-8 md:col-span-7">
          <div role="tablist" aria-label="Authentication mode" className="flex gap-2 rounded-lg border border-ivory-border bg-ivory p-1">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => setMode("login")}
              className={`flex-1 rounded-md py-2 text-sm font-semibold transition ${
                mode === "login" ? "bg-white text-charcoal shadow-sm" : "text-charcoal-muted"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => setMode("register")}
              className={`flex-1 rounded-md py-2 text-sm font-semibold transition ${
                mode === "register" ? "bg-white text-charcoal shadow-sm" : "text-charcoal-muted"
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === "register" && (
              <div>
                <label htmlFor="auth-fullname" className="block text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Priya Nair"
                  className="mt-1.5 w-full rounded-lg border border-ivory-border bg-white px-3.5 py-2.5 text-sm focus:border-petrol focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                Email Address
              </label>
              <input
                id="auth-email"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@college.edu"
                className="mt-1.5 w-full rounded-lg border border-ivory-border bg-white px-3.5 py-2.5 text-sm focus:border-petrol focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                Password
              </label>
              <input
                id="auth-password"
                required
                minLength={6}
                type="password"
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="mt-1.5 w-full rounded-lg border border-ivory-border bg-white px-3.5 py-2.5 text-sm focus:border-petrol focus:outline-none"
              />
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-vermilion/30 bg-vermilion-soft px-3.5 py-2.5 text-xs font-medium text-vermilion">
                {error}
              </div>
            )}

            <button type="submit" disabled={submitting} className="btn-petrol w-full py-3">
              {submitting
                ? "Please wait..."
                : mode === "register"
                ? "Create Account & Start Onboarding"
                : "Sign In to CareerOS"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </main>
  );
};
