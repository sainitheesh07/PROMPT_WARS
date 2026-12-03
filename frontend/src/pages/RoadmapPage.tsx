import React, { useEffect, useState } from "react";
import { CheckCircle2, Circle, Clock, Plus, RefreshCw, Sparkles } from "lucide-react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { RoadmapMilestone } from "../types/careeros";

export const RoadmapPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const [milestones, setMilestones] = useState<RoadmapMilestone[]>([]);
  const [roleTitle, setRoleTitle] = useState("");
  const [completionPct, setCompletionPct] = useState(0);
  const [timelineWeeks, setTimelineWeeks] = useState(12);
  const [hoursPerWeek, setHoursPerWeek] = useState(12);
  const [regenerating, setRegenerating] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newWeek, setNewWeek] = useState(4);
  const [newPhase, setNewPhase] = useState("Core Build");
  const [newSkill, setNewSkill] = useState("System Design & Caching");

  const loadRoadmap = async () => {
    const res = await apiRequest<{
      milestones: RoadmapMilestone[];
      role?: { title: string };
      completion_pct: number;
      timeline_weeks: number;
      hours_per_week: number;
    }>("/api/roadmap");
    setMilestones(res.milestones);
    setRoleTitle(res.role?.title || "Target Track");
    setCompletionPct(res.completion_pct);
    setTimelineWeeks(res.timeline_weeks);
    setHoursPerWeek(res.hours_per_week);
  };

  useEffect(() => {
    loadRoadmap();
  }, []);

  const cycleStatus = async (m: RoadmapMilestone) => {
    const next = m.status === "completed" ? "pending" : m.status === "pending" ? "in_progress" : "completed";
    const res = await apiRequest<{ milestones: RoadmapMilestone[] }>(`/api/roadmap/milestones/${m.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: next }),
    });
    setMilestones(res.milestones);
    const done = res.milestones.filter((x: RoadmapMilestone) => x.status === "completed").length;
    setCompletionPct(res.milestones.length ? Math.round((done / res.milestones.length) * 1000) / 10 : 0);
    await refreshSession();
  };

  const regenerate = async () => {
    setRegenerating(true);
    try {
      const res = await apiRequest<{ milestones: RoadmapMilestone[] }>("/api/roadmap/generate", { method: "POST" });
      setMilestones(res.milestones);
      await refreshSession();
    } finally {
      setRegenerating(false);
    }
  };

  const addCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ milestones: RoadmapMilestone[] }>("/api/roadmap/milestones", {
      method: "POST",
      body: JSON.stringify({
        title: newTitle,
        description: newDesc,
        phase: newPhase,
        week_number: newWeek,
        milestone_type: "project",
        skills_gained: newSkill ? [newSkill] : [],
        estimated_hours: 6,
      }),
    });
    setMilestones(res.milestones);
    setNewTitle("");
    setNewDesc("");
    setShowAdd(false);
    await refreshSession();
  };

  const phases = ["Foundation", "Core Build", "Production & Scale", "Job Ready"];

  return (
    <Layout
      title="Personalized Career Roadmap"
      subtitle={`${roleTitle} · ${timelineWeeks}-week adaptive plan (${hoursPerWeek} hrs/week)`}
      actions={
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setShowAdd((s) => !s)} className="btn-secondary text-xs">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Milestone
          </button>
          <button type="button" onClick={regenerate} disabled={regenerating} className="btn-primary text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} aria-hidden="true" />
            Adapt to Latest Progress
          </button>
        </div>
      }
    >
      {/* Progress Banner */}
      <div className="editorial-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Execution Progress
            </div>
            <div className="mt-1 font-serif text-2xl font-semibold">
              {completionPct}% Complete
            </div>
            <p className="text-xs text-charcoal-muted">
              Click any milestone pill to cycle status (Pending → In Progress → Completed). Completing
              a milestone automatically boosts linked skills and recalculates Career Pulse.
            </p>
          </div>
          <div className="w-full max-w-xs">
            <div
              role="progressbar"
              aria-label="Roadmap completion percentage"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(completionPct)}
              className="h-3 w-full overflow-hidden rounded-full bg-ivory"
            >
              <div
                className="h-full rounded-full bg-marigold transition-all duration-500"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={addCustom} className="editorial-card mt-5 space-y-4 p-6">
          <h3 className="font-serif text-lg font-semibold">Add Custom Milestone</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <input
              required
              aria-label="Milestone title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Milestone title"
              className="rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm sm:col-span-2"
            />
            <input
              type="number"
              aria-label="Target week number"
              min={1}
              max={52}
              value={newWeek}
              onChange={(e) => setNewWeek(Number(e.target.value))}
              className="rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <select
              aria-label="Milestone phase"
              value={newPhase}
              onChange={(e) => setNewPhase(e.target.value)}
              className="rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
            >
              {phases.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <input
              aria-label="Primary skill gained"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              placeholder="Primary skill gained"
              className="rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
            />
          </div>
          <textarea
            required
            aria-label="Milestone deliverable description"
            rows={2}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Concrete deliverable or learning outcome..."
            className="w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" className="btn-petrol text-xs">
              Save Milestone
            </button>
          </div>
        </form>
      )}

      {/* Phase Grouped Timeline */}
      <div className="mt-6 space-y-6">
        {phases.map((phase) => {
          const items = milestones.filter((m) => m.phase === phase);
          if (!items.length) return null;
          return (
            <div key={phase} className="editorial-card p-6">
              <div className="mb-4 flex items-center justify-between border-b border-ivory-border pb-3">
                <h2 className="font-serif text-xl font-semibold text-petrol">{phase}</h2>
                <span className="font-mono text-xs text-charcoal-muted">
                  {items.filter((i) => i.status === "completed").length}/{items.length} completed
                </span>
              </div>

              <div className="space-y-3">
                {items.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col justify-between gap-4 rounded-xl border p-4 transition sm:flex-row sm:items-center ${
                      m.status === "completed"
                        ? "border-sage/40 bg-sage-soft/50"
                        : m.status === "in_progress"
                        ? "border-marigold/50 bg-marigold-soft/40"
                        : "border-ivory-border bg-white"
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <button
                        type="button"
                        aria-label={`Toggle milestone ${m.title} status (currently ${m.status.replace("_", " ")})`}
                        onClick={() => cycleStatus(m)}
                        title="Toggle milestone status"
                        className="mt-0.5 shrink-0 text-petrol transition hover:scale-110"
                      >
                        {m.status === "completed" ? (
                          <CheckCircle2 className="h-5 w-5 text-sage-dark" aria-hidden="true" />
                        ) : m.status === "in_progress" ? (
                          <Sparkles className="h-5 w-5 text-marigold" aria-hidden="true" />
                        ) : (
                          <Circle className="h-5 w-5 text-charcoal-muted" aria-hidden="true" />
                        )}
                      </button>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-petrol">
                            Week {m.week_number}
                          </span>
                          <Badge variant="neutral">{m.milestone_type}</Badge>
                          <span className="inline-flex items-center gap-1 text-xs text-charcoal-muted">
                            <Clock className="h-3 w-3" aria-hidden="true" /> {m.estimated_hours}h
                          </span>
                        </div>
                        <h3 className="mt-1 text-sm font-semibold text-charcoal">{m.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-charcoal-muted">
                          {m.description}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {m.skills_gained.map((s) => (
                            <Badge key={s} variant="sage">
                              +{s}
                            </Badge>
                          ))}
                          {m.prerequisites.length > 0 && (
                            <span className="text-[11px] text-charcoal-muted">
                              Prereq: {m.prerequisites.join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => cycleStatus(m)}
                      className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition ${
                        m.status === "completed"
                          ? "border-sage bg-sage-soft text-sage-dark"
                          : m.status === "in_progress"
                          ? "border-marigold bg-marigold-soft text-[#8C610C]"
                          : "border-ivory-border bg-ivory text-charcoal hover:border-petrol"
                      }`}
                    >
                      {m.status.replace("_", " ")}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Layout>
  );
};
