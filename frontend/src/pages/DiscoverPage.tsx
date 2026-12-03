import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Compass, Sliders, Sparkles } from "lucide-react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { UnlockMap } from "../components/UnlockMap";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { CareerRoleMatch } from "../types/careeros";

const ALL_INTERESTS = [
  "backend", "systems", "databases", "ai", "ml", "math",
  "frontend", "ui", "product", "data", "cloud", "devops", "security", "apis",
];

export const DiscoverPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const navigate = useNavigate();

  const [roles, setRoles] = useState<CareerRoleMatch[]>([]);
  const [targetRoleId, setTargetRoleId] = useState<string>("");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>(["backend", "ai", "systems"]);
  const [workStyle, setWorkStyle] = useState("building_systems");
  const [mathComfort, setMathComfort] = useState(4);
  const [codingComfort, setCodingComfort] = useState(4);
  const [designComfort, setDesignComfort] = useState(2);
  const [running, setRunning] = useState(false);
  const [selecting, setSelecting] = useState<string | null>(null);
  const [banner, setBanner] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{
      roles: CareerRoleMatch[];
      target_role_id: string;
      last_answers?: {
        interests?: string[];
        preferred_work_style?: string;
        math_comfort?: number;
        coding_comfort?: number;
        design_comfort?: number;
      };
    }>("/api/discovery/roles", { signal: controller.signal })
      .then((res) => {
        setRoles(res.roles);
        setTargetRoleId(res.target_role_id);
        if (res.roles.length >= 2) {
          setCompareIds([res.roles[0].role_id, res.roles[1].role_id]);
        }
        if (res.last_answers) {
          if (res.last_answers.interests?.length) setInterests(res.last_answers.interests);
          if (res.last_answers.preferred_work_style) setWorkStyle(res.last_answers.preferred_work_style);
          if (res.last_answers.math_comfort) setMathComfort(res.last_answers.math_comfort);
          if (res.last_answers.coding_comfort) setCodingComfort(res.last_answers.coding_comfort);
          if (res.last_answers.design_comfort) setDesignComfort(res.last_answers.design_comfort);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const runAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const res = await apiRequest<{ recommendations: CareerRoleMatch[] }>("/api/discovery/assess", {
        method: "POST",
        body: JSON.stringify({
          interests,
          preferred_work_style: workStyle,
          math_comfort: mathComfort,
          coding_comfort: codingComfort,
          design_comfort: designComfort,
        }),
      });
      setRoles(res.recommendations);
      setBanner("Diagnostic updated! Roles re-ranked by skill coverage, interests, and work style.");
    } finally {
      setRunning(false);
    }
  };

  const selectGoal = async (roleId: string) => {
    setSelecting(roleId);
    try {
      await apiRequest("/api/discovery/select-role", {
        method: "POST",
        body: JSON.stringify({ role_id: roleId, regenerate_roadmap: true }),
      });
      setTargetRoleId(roleId);
      await refreshSession();
      setBanner("Target career goal updated and adaptive roadmap regenerated!");
    } finally {
      setSelecting(null);
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 2 ? [...prev, id] : [prev[1], id]
    );
  };

  const comparedRoles = roles.filter((r) => compareIds.includes(r.role_id));

  return (
    <Layout
      title="Career Discovery Engine"
      subtitle="Map vague interests and existing skills into realistic B.Tech engineering careers with explainable fit."
      actions={
        <button type="button" onClick={() => navigate("/roadmap")} className="btn-petrol">
          View Active Roadmap <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      }
    >
      {banner && (
        <div role="status" aria-live="polite" className="mb-6 flex items-center justify-between rounded-xl border border-sage/40 bg-sage-soft px-4 py-3 text-sm font-medium text-sage-dark">
          <span>{banner}</span>
          <button type="button" onClick={() => navigate("/roadmap")} className="font-semibold underline">
            Go to Roadmap →
          </button>
        </div>
      )}

      {/* Interactive Assessment Panel */}
      <form onSubmit={runAssessment} className="editorial-card p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-vermilion" aria-hidden="true" />
            <h2 className="font-serif text-lg font-semibold">
              Career Personality & Interest Diagnostic
            </h2>
          </div>
          <button type="submit" disabled={running} className="btn-primary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {running ? "Evaluating..." : "Recalculate Role Fit"}
          </button>
        </div>

        <div className="mt-4 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Topics you naturally gravitate toward
            </div>
            <div role="group" aria-label="Topics you naturally gravitate toward" className="mt-2 flex flex-wrap gap-1.5">
              {ALL_INTERESTS.map((tag) => {
                const active = interests.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setInterests((p) => (p.includes(tag) ? p.filter((x) => x !== tag) : [...p, tag]))
                    }
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold capitalize transition ${
                      active
                        ? "border-petrol bg-petrol text-ivory"
                        : "border-ivory-border bg-white text-charcoal-muted"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-6">
            <div>
              <label htmlFor="discover-work-style" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                Preferred Work Style
              </label>
              <select
                id="discover-work-style"
                value={workStyle}
                onChange={(e) => setWorkStyle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-xs font-medium"
              >
                <option value="building_systems">Architecting backend/data systems</option>
                <option value="product_crafting">Crafting user-facing products & UI</option>
                <option value="research_experiment">Experimenting with ML/data models</option>
                <option value="debugging_deep">Hardening infra, reliability & security</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="discover-math" className="text-[11px] font-semibold text-charcoal-muted">Math ({mathComfort}/5)</label>
                <input id="discover-math" type="range" min={1} max={5} value={mathComfort} onChange={(e) => setMathComfort(Number(e.target.value))} className="mt-2 w-full accent-[#123C3A]" />
              </div>
              <div>
                <label htmlFor="discover-code" className="text-[11px] font-semibold text-charcoal-muted">Code ({codingComfort}/5)</label>
                <input id="discover-code" type="range" min={1} max={5} value={codingComfort} onChange={(e) => setCodingComfort(Number(e.target.value))} className="mt-2 w-full accent-[#123C3A]" />
              </div>
              <div>
                <label htmlFor="discover-design" className="text-[11px] font-semibold text-charcoal-muted">Design ({designComfort}/5)</label>
                <input id="discover-design" type="range" min={1} max={5} value={designComfort} onChange={(e) => setDesignComfort(Number(e.target.value))} className="mt-2 w-full accent-[#123C3A]" />
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* Recommended Career Paths */}
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        {roles.map((r, idx) => {
          const isTarget = r.role_id === targetRoleId;
          const isCompared = compareIds.includes(r.role_id);
          return (
            <div
              key={r.role_id}
              className={`editorial-card flex flex-col justify-between p-6 transition ${
                isTarget ? "ring-2 ring-petrol" : ""
              }`}
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant={idx === 0 ? "vermilion" : "neutral"}>#{idx + 1} Match</Badge>
                      <Badge variant="sage">{r.demand_level} Demand</Badge>
                      {isTarget && <Badge variant="petrol">Active Goal</Badge>}
                    </div>
                    <h3 className="mt-2 font-serif text-xl font-semibold">{r.title}</h3>
                    <p className="text-xs text-charcoal-muted">{r.tagline}</p>
                  </div>
                  <div className="rounded-xl bg-ivory px-3 py-2 text-right">
                    <div className="font-mono text-2xl font-bold text-petrol">
                      {r.compatibility_score}%
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                      Compatibility
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-lg border border-ivory-border bg-white p-3.5 text-xs">
                  <div className="font-semibold text-petrol">Why this suits you:</div>
                  <p className="mt-1 leading-relaxed text-charcoal-muted">{r.why_it_fits}</p>
                  <div className="mt-2 flex flex-wrap gap-3 font-mono text-[11px] text-charcoal">
                    <span>Comp: {r.typical_entry_comp}</span>
                    <span>Outlook: {r.growth_outlook}</span>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-sage-dark">
                      Current Strengths
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {r.strong_skills.length ? (
                        r.strong_skills.map((s) => (
                          <Badge key={s} variant="sage">
                            {s}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-charcoal-muted">Build foundation skills</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-vermilion">
                      Skills to Close
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {r.missing_skills.slice(0, 3).map((s) => (
                        <Badge key={s} variant="vermilion">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-ivory-border pt-4">
                <button
                  type="button"
                  onClick={() => toggleCompare(r.role_id)}
                  className="btn-secondary text-xs"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  {isCompared ? "In Comparison" : "Compare Role"}
                </button>
                <button
                  type="button"
                  disabled={selecting === r.role_id}
                  onClick={() => selectGoal(r.role_id)}
                  className={isTarget ? "btn-petrol text-xs" : "btn-primary text-xs"}
                >
                  {isTarget ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Active Career Goal
                    </>
                  ) : selecting === r.role_id ? (
                    "Adapting Roadmap..."
                  ) : (
                    "Set Goal & Generate Roadmap"
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Side-by-Side Career Comparison */}
      {comparedRoles.length === 2 && (
        <div className="editorial-card mt-8 p-6">
          <h2 className="font-serif text-xl font-semibold">Side-by-Side Career Comparison</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-ivory-border text-charcoal-muted">
                  <th scope="col" className="py-2 pr-4">Dimension</th>
                  <th scope="col" className="py-2 pr-4 font-serif text-sm text-charcoal">{comparedRoles[0].title}</th>
                  <th scope="col" className="py-2 font-serif text-sm text-charcoal">{comparedRoles[1].title}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-border">
                <tr>
                  <td className="py-2.5 pr-4 font-semibold">Compatibility</td>
                  <td className="py-2.5 pr-4 font-mono font-bold text-petrol">{comparedRoles[0].compatibility_score}%</td>
                  <td className="py-2.5 font-mono font-bold text-petrol">{comparedRoles[1].compatibility_score}%</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold">Current Skill Coverage</td>
                  <td className="py-2.5 pr-4 font-mono">{comparedRoles[0].skill_coverage}%</td>
                  <td className="py-2.5 font-mono">{comparedRoles[1].skill_coverage}%</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold">Day in the Life</td>
                  <td className="py-2.5 pr-4 text-charcoal-muted">{comparedRoles[0].day_in_life}</td>
                  <td className="py-2.5 text-charcoal-muted">{comparedRoles[1].day_in_life}</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold">Compensation & Outlook</td>
                  <td className="py-2.5 pr-4">{comparedRoles[0].typical_entry_comp} ({comparedRoles[0].growth_outlook})</td>
                  <td className="py-2.5">{comparedRoles[1].typical_entry_comp} ({comparedRoles[1].growth_outlook})</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mt-8">
        <UnlockMap />
      </div>
    </Layout>
  );
};
