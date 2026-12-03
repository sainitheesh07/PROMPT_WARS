import React, { useEffect, useMemo, useState } from "react";
import { Bookmark, ExternalLink, Filter, Send, Sparkles } from "lucide-react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { apiRequest, safeHttpUrl } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { OpportunityItem } from "../types/careeros";

const CATEGORIES = [
  "All",
  "Open-Source",
  "Hackathon",
  "Internship",
  "Coding Competition",
  "Workshop",
  "Certification",
  "Scholarship",
];

export const OpportunitiesPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const [items, setItems] = useState<OpportunityItem[]>([]);
  const [category, setCategory] = useState("All");
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [pitchById, setPitchById] = useState<Record<string, string>>({});

  const loadOpportunities = async () => {
    const params = new URLSearchParams();
    if (category !== "All") params.set("category", category);
    if (eligibleOnly) params.set("eligible_only", "true");
    const res = await apiRequest<{ opportunities: OpportunityItem[] }>(
      `/api/opportunities?${params.toString()}`
    );
    setItems(res.opportunities);
  };

  useEffect(() => {
    loadOpportunities();
  }, [category, eligibleOnly]);

  const setBookmark = async (oppId: string, status: string) => {
    await apiRequest("/api/opportunities/bookmark", {
      method: "POST",
      body: JSON.stringify({ opportunity_id: oppId, status, custom_pitch: pitchById[oppId] }),
    });
    await loadOpportunities();
    await refreshSession();
  };

  const generatePitch = async (oppId: string) => {
    const res = await apiRequest<{ pitch: string }>(`/api/opportunities/${oppId}/pitch`, { method: "POST" });
    setPitchById((prev) => ({ ...prev, [oppId]: res.pitch }));
  };

  const visible = useMemo(
    () =>
      items.filter(
        (o) =>
          o.title.toLowerCase().includes(search.toLowerCase()) ||
          o.organization.toLowerCase().includes(search.toLowerCase()) ||
          o.required_skills.some((s) => s.toLowerCase().includes(search.toLowerCase()))
      ),
    [items, search]
  );

  return (
    <Layout
      title="Opportunity Explorer"
      subtitle="Hackathons, GSoC/LFX open-source fellowships, scholarships, and benchmark internships matched to your verified skills."
    >
      {/* Filters */}
      <div className="editorial-card mb-6 space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Filter opportunities by category" className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={category === cat}
                onClick={() => setCategory(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  category === cat
                    ? "border-petrol bg-petrol text-ivory"
                    : "border-ivory-border bg-white text-charcoal-muted"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={eligibleOnly}
              onChange={(e) => setEligibleOnly(e.target.checked)}
              className="accent-[#123C3A]"
            />
            Eligible for my semester & CGPA only
          </label>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-ivory-border bg-white px-3 py-2">
          <Filter className="h-4 w-4 text-charcoal-muted" aria-hidden="true" />
          <input
            aria-label="Filter opportunities by skill, organization, or title"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by skill (e.g. Python, SQL), organization, or title..."
            className="w-full bg-transparent text-xs focus:outline-none"
          />
        </div>
      </div>

      {/* Cards */}
      <div className="grid gap-5 md:grid-cols-2">
        {visible.map((opp) => (
          <div key={opp.id} className="editorial-card flex flex-col justify-between p-6">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="petrol">{opp.category}</Badge>
                  <Badge variant={opp.source_type === "Official Program Reference" ? "sage" : "marigold"}>
                    {opp.source_type}
                  </Badge>
                </div>
                <div className="text-right font-mono">
                  <span className="text-lg font-bold text-petrol">{opp.match.match_score}%</span>
                  <span className="ml-1 text-[10px] uppercase text-charcoal-muted">Match</span>
                </div>
              </div>

              <h3 className="mt-3 font-serif text-xl font-semibold">{opp.title}</h3>
              <div className="text-xs font-medium text-charcoal-muted">
                {opp.organization} · {opp.location} · {opp.stipend}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-charcoal-muted">{opp.description}</p>

              <div className="mt-3 rounded-lg border border-ivory-border bg-white p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-charcoal">Eligibility: {opp.eligibility}</span>
                  <Badge variant={opp.match.eligible ? "sage" : "vermilion"}>
                    {opp.match.eligible ? "Eligible" : "Gap / Upcoming"}
                  </Badge>
                </div>
                <div className="mt-1 text-[11px] text-charcoal-muted">
                  Deadline: {opp.deadline} · {opp.match.fit_summary}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {opp.match.matched_skills.map((m) => (
                  <Badge key={m.skill} variant="sage">
                    ✓ {m.skill}
                  </Badge>
                ))}
                {opp.match.missing_skills.map((m) => (
                  <Badge key={m.skill} variant="vermilion">
                    Gap: {m.skill}
                  </Badge>
                ))}
              </div>

              {pitchById[opp.id] && (
                <div className="mt-3 rounded-lg border border-petrol/20 bg-ivory p-3 text-xs leading-relaxed text-charcoal">
                  <div className="mb-1 font-semibold text-petrol">Tailored Application Pitch:</div>
                  {pitchById[opp.id]}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-ivory-border pt-4">
              <div className="flex items-center gap-2">
                {safeHttpUrl(opp.url) && (
                  <a
                    href={safeHttpUrl(opp.url)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    Official Site <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => generatePitch(opp.id)}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5 text-vermilion" aria-hidden="true" /> Draft Pitch
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBookmark(opp.id, "saved")}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                    opp.bookmark_status === "saved"
                      ? "border-marigold bg-marigold-soft text-[#8C610C]"
                      : "border-ivory-border bg-white text-charcoal-muted"
                  }`}
                >
                  <Bookmark className="inline h-3.5 w-3.5" aria-hidden="true" />{" "}
                  {opp.bookmark_status === "saved" ? "Saved" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setBookmark(opp.id, "applied")}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    opp.bookmark_status === "applied"
                      ? "bg-sage-soft text-sage-dark"
                      : "bg-vermilion text-white"
                  }`}
                >
                  <Send className="inline h-3 w-3" aria-hidden="true" />{" "}
                  {opp.bookmark_status === "applied" ? "Applied ✓" : "Mark Applied"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Layout>
  );
};
