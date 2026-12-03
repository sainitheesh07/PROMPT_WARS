import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Bot,
  Briefcase,
  CheckCircle2,
  Compass,
  FolderGit2,
  GraduationCap,
  Map,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const MODULES = [
  { icon: Compass, title: "1. Discover", desc: "Translate raw interests and skills into compatibility-ranked engineering roles with explainable fit." },
  { icon: Map, title: "2. Roadmap", desc: "Dynamic week-by-week execution plans adapted to your semester, timeline, and verified gaps." },
  { icon: GraduationCap, title: "3. Learn & Upskill", desc: "Curated real resources and diagnostic verification quizzes that upgrade your skill graph." },
  { icon: FolderGit2, title: "4. Build & Showcase", desc: "Ship role-specific projects, pass AI rubric scoring, and earn verifiable Proof-of-Work badges." },
  { icon: Sparkles, title: "5. Opportunities", desc: "Track hackathons, GSoC/LFX open-source cohorts, scholarships, and internships filtered by eligibility." },
  { icon: UserCheck, title: "6. Professional Identity", desc: "Auto-compiled Living Resume, LinkedIn/GitHub audit, and instant Job Description matching." },
  { icon: Briefcase, title: "7. Job Readiness", desc: "Role eligibility checks, tailored pitches, and mock technical interviews tied to your actual builds." },
  { icon: Bot, title: "8. AI Career Agent", desc: "Contextual intelligence layer wired into your live profile, Pulse score, and roadmap actions." },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, demoLogin } = useAuth();
  const [busy, setBusy] = useState(false);
  const [demoError, setDemoError] = useState("");

  const handleDemo = async () => {
    setBusy(true);
    setDemoError("");
    try {
      await demoLogin();
      navigate("/dashboard");
    } catch (err: unknown) {
      setDemoError(
        err instanceof Error ? err.message : "Unable to connect to CareerOS server. Please retry in a moment."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory text-charcoal">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-petrol focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ivory"
      >
        Skip to main content
      </a>
      {/* Editorial Top Bar */}
      <header className="border-b border-ivory-border bg-ivory/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-petrol font-serif text-lg font-bold text-ivory">
              C
            </div>
            <span className="font-serif text-xl font-semibold">CareerOS</span>
            <span className="hidden rounded-full border border-ivory-border bg-ivory-paper px-2.5 py-0.5 text-xs font-medium text-charcoal-muted sm:inline-block">
              PromptWars Edition
            </span>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <button type="button" onClick={() => navigate("/dashboard")} className="btn-petrol">
                Open Workspace <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <>
                <button type="button" onClick={() => navigate("/auth")} className="btn-secondary">
                  Sign In
                </button>
                <button type="button" onClick={handleDemo} disabled={busy} className="btn-primary">
                  {busy ? "Loading Demo..." : "Launch Live Demo"}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main id="landing-main">
      <section className="mx-auto max-w-7xl px-6 pb-16 pt-14 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-petrol/20 bg-ivory-paper px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-petrol">
              <Activity className="h-3.5 w-3.5 text-vermilion" aria-hidden="true" />
              From Career Confusion to Career Clarity
            </div>
            <h1 className="mt-6 font-serif text-4xl font-semibold leading-[1.1] text-charcoal sm:text-5xl lg:text-6xl">
              An intelligent Career Operating System, not another job board.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-charcoal-muted sm:text-lg">
              CareerOS doesn't just tell college students what careers exist. It understands where you
              are, measures your live <strong className="text-charcoal">Career Pulse</strong>, identifies
              the exact skill or project blocking you, and turns daily learning into verified Proof-of-Work.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button type="button" onClick={handleDemo} disabled={busy} className="btn-primary px-6 py-3 text-base">
                {busy ? "Preparing Demo Persona..." : "Try Live Demo (Aarav, Sem 6 CSE)"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => navigate("/auth?mode=register")} className="btn-secondary px-6 py-3 text-base">
                Start New Student Journey
              </button>
            </div>
            {demoError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-vermilion/30 bg-vermilion-soft px-4 py-2.5 text-xs font-medium text-vermilion"
              >
                {demoError}
              </div>
            )}
            <div className="mt-8 flex flex-wrap gap-6 text-xs font-medium text-charcoal-muted">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-sage-dark" aria-hidden="true" /> Real SQLite/Postgres persistence
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-sage-dark" aria-hidden="true" /> Transparent readiness formula
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-sage-dark" aria-hidden="true" /> Project-grounded AI mentor
              </span>
            </div>
          </div>

          {/* Editorial Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-petrol/15 bg-petrol p-6 text-ivory shadow-editorial sm:p-8">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <div className="text-xs uppercase tracking-widest text-ivory/80">
                    Career Readiness Intelligence
                  </div>
                  <div className="mt-1 font-serif text-2xl font-semibold">Career Pulse</div>
                </div>
                <div className="rounded-xl bg-petrol-dark px-3.5 py-2 text-right">
                  <div className="font-mono text-2xl font-bold text-marigold">71.2</div>
                  <div className="text-[10px] uppercase tracking-wider text-ivory/80">/ 100</div>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {[
                  { label: "Technical Skill Coverage", val: 74 },
                  { label: "Project Portfolio Strength", val: 78 },
                  { label: "Learning Consistency", val: 68 },
                  { label: "Professional Identity", val: 85 },
                  { label: "Job Eligibility Progress", val: 64 },
                ].map((d) => (
                  <div key={d.label}>
                    <div className="flex justify-between text-xs text-ivory/85">
                      <span>{d.label}</span>
                      <span className="font-mono">{d.val}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-marigold" style={{ width: `${d.val}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 rounded-xl border border-white/10 bg-petrol-dark/80 p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-vermilion">
                  Next Best Move
                </div>
                <p className="mt-1 text-sm font-medium text-white">
                  Finish Redis 1,000 req/s benchmarks on Rate Limiter to close System Design & Caching (42% → 70%).
                </p>
                <p className="mt-1.5 text-xs text-ivory/80">
                  Unlocks Backend Systems Internships (+8 Career Pulse points).
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8 Building Blocks Grid */}
      <section className="border-t border-ivory-border bg-ivory-paper py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-serif text-3xl font-semibold text-charcoal">
              Eight interconnected modules. One closed-loop system.
            </h2>
            <p className="mt-2 text-sm text-charcoal-muted">
              Every quiz passed, milestone completed, and project evaluated automatically updates your
              skills, Career Pulse, Living Portfolio, and opportunity matches.
            </p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {MODULES.map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.title} className="editorial-card p-5 transition hover:-translate-y-0.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-petrol/10 text-petrol">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-serif text-lg font-semibold">{m.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-charcoal-muted">{m.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      </main>
    </div>
  );
};
