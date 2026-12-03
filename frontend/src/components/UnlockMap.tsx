import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Lock, Sparkles } from "lucide-react";
import { apiRequest } from "../lib/api";
import { Badge } from "./ui/Badge";

interface UnlockNode {
  id: string;
  kind: "skill" | "project" | "opportunity";
  label: string;
  status: "verified" | "developing" | "gap";
  proficiency?: number;
  target?: number;
  score?: number | null;
  match_score?: number;
  organization?: string;
}

export const UnlockMap: React.FC = () => {
  const [graph, setGraph] = useState<{
    target_role: string;
    skills: UnlockNode[];
    projects: UnlockNode[];
    opportunities: UnlockNode[];
    edges: { from: string; to: string }[];
  } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{
      target_role: string;
      skills: UnlockNode[];
      projects: UnlockNode[];
      opportunities: UnlockNode[];
      edges: { from: string; to: string }[];
    }>("/api/analytics/unlock-graph").then((res) => {
      setGraph(res);
      const firstGap = res.skills?.find((s: UnlockNode) => s.status === "gap");
      if (firstGap) setSelectedId(firstGap.id);
      else if (res.skills?.[0]) setSelectedId(res.skills[0].id);
    });
  }, []);

  const highlightedIds = useMemo(() => {
    if (!graph || !selectedId) return new Set<string>();
    const set = new Set<string>([selectedId]);
    // Forward & backward traversal 2 hops
    for (let pass = 0; pass < 2; pass++) {
      for (const e of graph.edges) {
        if (set.has(e.from)) set.add(e.to);
        if (set.has(e.to)) set.add(e.from);
      }
    }
    return set;
  }, [graph, selectedId]);

  if (!graph) {
    return (
      <div role="status" aria-live="polite" className="editorial-card p-6 text-center text-xs text-charcoal-muted">
        Loading Skill-to-Internship Unlock Map...
      </div>
    );
  }

  const nodeStyle = (node: UnlockNode) => {
    const isSelected = selectedId === node.id;
    const isLit = highlightedIds.has(node.id);
    const dim = selectedId && !isLit ? "opacity-45" : "opacity-100";
    const ring = isSelected ? "ring-2 ring-petrol" : isLit ? "border-petrol/50 shadow-sm" : "border-ivory-border";
    const bg =
      node.status === "verified"
        ? "bg-sage-soft/70"
        : node.status === "developing"
        ? "bg-marigold-soft/60"
        : "bg-vermilion-soft/70";
    return `w-full rounded-xl border p-3 text-left transition ${bg} ${ring} ${dim}`;
  };

  return (
    <div className="editorial-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-vermilion" aria-hidden="true" />
            <h2 className="font-serif text-xl font-semibold">
              Interactive Unlock Map ({graph.target_role})
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-charcoal-muted">
            Click any skill or project node to trace which downstream internships & programs it unlocks.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <Badge variant="sage">Verified / Unlocked</Badge>
          <Badge variant="marigold">In Progress</Badge>
          <Badge variant="vermilion">Blocker</Badge>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        {/* Column 1: Skills */}
        <div>
          <div className="mb-2.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            <span>1. Foundation Skills</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="space-y-2.5">
            {graph.skills.map((s) => (
              <button key={s.id} type="button" aria-pressed={selectedId === s.id} onClick={() => setSelectedId(s.id)} className={nodeStyle(s)}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{s.label}</span>
                  <span className="font-mono">{s.proficiency}% / {s.target}%</span>
                </div>
                <div className="mt-1 text-[11px] text-charcoal-muted">
                  {s.status === "verified" ? "Verified proof" : s.status === "developing" ? "Developing" : "Key blocker — click to trace impact"}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Column 2: Projects */}
        <div>
          <div className="mb-2.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            <span>2. Proof-of-Work Builds</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="space-y-2.5">
            {graph.projects.map((p) => (
              <button key={p.id} type="button" aria-pressed={selectedId === p.id} onClick={() => setSelectedId(p.id)} className={nodeStyle(p)}>
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="truncate">{p.label}</span>
                  {p.score ? (
                    <span className="shrink-0 font-mono text-sage-dark">{p.score}/100</span>
                  ) : (
                    <span className="shrink-0 font-mono text-charcoal-muted">Active</span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-charcoal-muted">
                  {p.status === "verified" ? "Rubric verified" : p.status === "developing" ? "In workspace" : "Recommended next build"}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Column 3: Unlocked Opportunities */}
        <div>
          <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            3. Matched Opportunities
          </div>
          <div className="space-y-2.5">
            {graph.opportunities.map((o) => (
              <button key={o.id} type="button" aria-pressed={selectedId === o.id} onClick={() => setSelectedId(o.id)} className={nodeStyle(o)}>
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="truncate">{o.label}</span>
                  <span className="flex shrink-0 items-center gap-1 font-mono">
                    {o.status === "verified" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-sage-dark" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-vermilion" aria-hidden="true" />
                    )}
                    {o.match_score}%
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-charcoal-muted">{o.organization}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
