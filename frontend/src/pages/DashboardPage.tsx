import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Flame,
  FolderGit2,
  Map,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { apiRequest } from "../lib/api";
import { AIStatus, CareerPulse } from "../types/careeros";

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<{
    user: any;
    profile: any;
    career_pulse: CareerPulse;
    stats: any;
    recent_activity: any[];
    ai_status: AIStatus;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest("/api/dashboard/pulse", { signal: controller.signal })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  if (loading || !data) {
    return (
      <Layout title="Career Dashboard" subtitle="Loading Career Readiness Intelligence...">
        <div role="status" aria-live="polite" className="editorial-card p-10 text-center text-sm text-charcoal-muted">
          Calculating your live Career Pulse from database records...
        </div>
      </Layout>
    );
  }

  const { career_pulse: pulse, stats, recent_activity, ai_status } = data;
  const move = pulse.next_best_move;

  return (
    <Layout
      title={`Welcome back, ${data.user.full_name.split(" ")[0]}`}
      subtitle={`Target Role: ${pulse.target_role.title} · Transparent Closed-Loop Career Operating System`}
      actions={
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate("/analytics")} className="btn-secondary text-xs">
            6-Month Simulator
          </button>
          <button type="button" onClick={() => navigate("/agent")} className="btn-primary text-xs">
            <Bot className="h-4 w-4" aria-hidden="true" /> Ask AI Career Agent
          </button>
        </div>
      }
    >
      {/* Top KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="editorial-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            <span>Career Pulse</span>
            <Activity className="h-4 w-4 text-vermilion" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-petrol">
              {pulse.overall_score.toFixed(1)}
            </span>
            <span className="text-xs text-charcoal-muted">/ 100</span>
          </div>
          <p className="mt-1 text-xs text-charcoal-muted">Computed from 5 live dimensions</p>
        </div>

        <div className="editorial-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            <span>Roadmap Progress</span>
            <Map className="h-4 w-4 text-marigold" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-charcoal">
              {stats.milestones_completed}/{stats.milestones_total}
            </span>
            <span className="text-xs text-charcoal-muted">milestones</span>
          </div>
          <p className="mt-1 text-xs text-charcoal-muted">Semester {data.profile.semester} execution plan</p>
        </div>

        <div className="editorial-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            <span>Verified Proof</span>
            <ShieldCheck className="h-4 w-4 text-sage-dark" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-charcoal">
              {stats.verified_skills}
            </span>
            <span className="text-xs text-charcoal-muted">
              verified skills · {stats.verified_projects} evaluated builds
            </span>
          </div>
          <p className="mt-1 text-xs text-charcoal-muted">Earned via quizzes & AI rubrics</p>
        </div>

        <div className="editorial-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            <span>Learning Momentum</span>
            <Flame className="h-4 w-4 text-vermilion" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-charcoal">{stats.streak_days}d</span>
            <span className="text-xs text-charcoal-muted">active streak</span>
          </div>
          <p className="mt-1 text-xs text-charcoal-muted">{ai_status.label}</p>
        </div>
      </div>

      {/* Main Split: Next Best Move + Career Pulse Breakdown */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Next Best Move Card */}
        <div className="rounded-2xl border border-petrol/20 bg-petrol p-6 text-ivory shadow-editorial lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-vermilion px-3 py-1 text-xs font-semibold text-white">
              <Target className="h-3.5 w-3.5" aria-hidden="true" /> Next Best Move
            </span>
            <span className="font-mono text-xs text-marigold">{move.impact_points}</span>
          </div>

          <h2 className="mt-4 font-serif text-2xl font-semibold leading-snug text-white">
            {move.action_title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ivory/85">{move.reason}</p>

          <div className="mt-5 space-y-2.5 rounded-xl border border-white/10 bg-petrol-dark/70 p-4 text-xs">
            <div>
              <span className="font-semibold uppercase tracking-wider text-marigold">
                Why it matters:{" "}
              </span>
              <span className="text-ivory/85">{move.why_it_matters}</span>
            </div>
            <div>
              <span className="font-semibold uppercase tracking-wider text-sage">
                Expected outcome:{" "}
              </span>
              <span className="text-ivory/85">{move.expected_outcome}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(move.route)}
            className="btn-primary mt-6 w-full py-3"
          >
            {move.cta_label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Career Pulse Transparent Scoring */}
        <div className="editorial-card p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold">
                Career Pulse — Transparent Scoring Formula
              </h2>
              <p className="text-xs text-charcoal-muted">
                Every point comes directly from your database records, never random numbers.
              </p>
            </div>
            <Badge variant="marigold">Weighted Total: {pulse.overall_score.toFixed(1)}/100</Badge>
          </div>

          <div className="mt-5 space-y-4">
            {pulse.dimensions.map((dim) => (
              <div key={dim.key} className="rounded-xl border border-ivory-border bg-white p-3.5">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span>
                    {dim.label}{" "}
                    <span className="font-mono text-xs font-normal text-charcoal-muted">
                      ({dim.weight})
                    </span>
                  </span>
                  <span className="font-mono text-petrol">{dim.score.toFixed(1)}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${dim.label} score`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(dim.score)}
                  className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ivory"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      dim.score >= 75 ? "bg-sage-dark" : "bg-marigold"
                    }`}
                    style={{ width: `${Math.min(100, dim.score)}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-charcoal-muted">{dim.explanation}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Role Skill Gaps + Closed-Loop Activity */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="editorial-card p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold">
              Required Skills vs Current Coverage ({pulse.target_role.title})
            </h2>
            <button
              type="button"
              onClick={() => navigate("/discover")}
              className="text-xs font-semibold text-vermilion hover:underline"
            >
              Switch Role →
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {pulse.skill_gaps.map((g) => (
              <div key={g.skill_name} className="flex items-center gap-4">
                <div className="w-44 shrink-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <span className="truncate">{g.skill_name}</span>
                    {g.verified && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-sage-dark" aria-hidden="true" />}
                  </div>
                  <div className="text-[11px] text-charcoal-muted">Target {g.target}%</div>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${g.skill_name} coverage`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(g.current)}
                  className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-ivory"
                >
                  <div
                    className={`h-full rounded-full ${
                      g.status === "mastered"
                        ? "bg-sage-dark"
                        : g.status === "developing"
                        ? "bg-marigold"
                        : "bg-vermilion"
                    }`}
                    style={{ width: `${Math.min(100, g.current)}%` }}
                  />
                </div>
                <div className="w-20 text-right font-mono text-xs font-semibold">
                  {g.current}%{" "}
                  {g.gap > 0 && <span className="text-vermilion">(-{g.gap})</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="editorial-card p-6 lg:col-span-5">
          <h2 className="font-serif text-xl font-semibold">Closed-Loop Activity Ledger</h2>
          <p className="text-xs text-charcoal-muted">
            Actions across Roadmap, Quizzes, and Projects automatically update your Pulse.
          </p>
          <div className="mt-4 space-y-3">
            {recent_activity.map((ev) => (
              <div
                key={ev.id}
                className="flex items-start justify-between gap-3 border-b border-ivory-border pb-3 last:border-0 last:pb-0"
              >
                <div>
                  <div className="text-xs font-semibold text-charcoal">{ev.title}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-charcoal-muted">
                    {ev.created_at.slice(0, 10)} · {ev.event_type}
                  </div>
                </div>
                <Badge variant="sage">Pulse {Number(ev.pulse_snapshot).toFixed(1)}</Badge>
              </div>
            ))}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => navigate("/projects")} className="btn-secondary text-xs">
              <FolderGit2 className="h-3.5 w-3.5" aria-hidden="true" /> Add Project
            </button>
            <button type="button" onClick={() => navigate("/jobs")} className="btn-secondary text-xs">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Check Internships
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
};
