import React, { useEffect, useState } from "react";
import { Award, CheckSquare, ExternalLink, FolderGit2, Plus, Sparkles, Square } from "lucide-react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { apiRequest, safeHttpUrl } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { GitHubInspectionResult, ProjectBlueprint, ProjectItem } from "../types/careeros";

export const ProjectsPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [recommendations, setRecommendations] = useState<ProjectBlueprint[]>([]);
  const [targetRole, setTargetRole] = useState("");
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);
  const [ghInspectById, setGhInspectById] = useState<Record<string, GitHubInspectionResult>>({});
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState("");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [difficulty, setDifficulty] = useState("Intermediate");
  const [techStack, setTechStack] = useState("Python, FastAPI, PostgreSQL, Docker");
  const [githubUrl, setGithubUrl] = useState("");

  const loadAll = async () => {
    const [pRes, rRes] = await Promise.all([
      apiRequest<{ projects: ProjectItem[] }>("/api/projects"),
      apiRequest<{ recommendations: ProjectBlueprint[]; target_role: string }>("/api/projects/recommendations"),
    ]);
    setProjects(pRes.projects);
    setRecommendations(rRes.recommendations);
    setTargetRole(rRes.target_role);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const launchBlueprint = async (bp: ProjectBlueprint) => {
    await apiRequest("/api/projects", {
      method: "POST",
      body: JSON.stringify({
        title: bp.title,
        tagline: bp.tagline,
        description: bp.description,
        difficulty: bp.difficulty,
        tech_stack: bp.tech_stack,
        milestones: bp.milestones.map((m: string, i: number) => ({
          id: `m-${i + 1}`,
          title: m,
          done: false,
        })),
        status: "in_progress",
      }),
    });
    await loadAll();
    await refreshSession();
  };

  const createCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/api/projects", {
      method: "POST",
      body: JSON.stringify({
        title,
        tagline,
        description,
        difficulty,
        tech_stack: techStack.split(",").map((s) => s.trim()).filter(Boolean),
        github_url: githubUrl,
        status: "in_progress",
      }),
    });
    setTitle("");
    setTagline("");
    setDescription("");
    setGithubUrl("");
    setShowCreate(false);
    await loadAll();
    await refreshSession();
  };

  const toggleMilestone = async (proj: ProjectItem, msId: string) => {
    const updatedMs = proj.milestones.map((m) => (m.id === msId ? { ...m, done: !m.done } : m));
    const allDone = updatedMs.length > 0 && updatedMs.every((m) => m.done);
    await apiRequest(`/api/projects/${proj.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        milestones: updatedMs,
        status: allDone ? "completed" : "in_progress",
      }),
    });
    await loadAll();
    await refreshSession();
  };

  const updateGithubUrl = async (proj: ProjectItem, url: string) => {
    await apiRequest(`/api/projects/${proj.id}`, {
      method: "PATCH",
      body: JSON.stringify({ github_url: url }),
    });
    await loadAll();
  };

  const evaluateProject = async (projId: string) => {
    setEvaluatingId(projId);
    try {
      const res = await apiRequest<{ evaluation?: { github_inspection?: GitHubInspectionResult } }>(
        `/api/projects/${projId}/evaluate`,
        { method: "POST" }
      );
      if (res.evaluation?.github_inspection) {
        setGhInspectById((prev) => ({ ...prev, [projId]: res.evaluation!.github_inspection! }));
      }
      await loadAll();
      await refreshSession();
    } finally {
      setEvaluatingId(null);
    }
  };

  const scanGithubRepo = async (proj: ProjectItem) => {
    if (!proj.github_url) return;
    setScanningId(proj.id);
    try {
      const res = await apiRequest<GitHubInspectionResult>("/api/projects/verify-github", {
        method: "POST",
        body: JSON.stringify({ github_url: proj.github_url }),
      });
      setGhInspectById((prev) => ({ ...prev, [proj.id]: res }));
    } finally {
      setScanningId(null);
    }
  };

  return (
    <Layout
      title="Build & Showcase — Project Intelligence"
      subtitle="Turn theoretical skills into rubric-evaluated Proof-of-Work and verifiable skill badges."
      actions={
        <button type="button" onClick={() => setShowCreate((s) => !s)} className="btn-primary text-xs">
          <Plus className="h-4 w-4" aria-hidden="true" /> Add Custom Project
        </button>
      }
    >
      {showCreate && (
        <form onSubmit={createCustom} className="editorial-card mb-6 space-y-4 p-6">
          <h3 className="font-serif text-lg font-semibold">Add Engineering Build</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <input
              required
              aria-label="Project title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Project Title"
              className="rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
            />
            <select
              aria-label="Project difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
            >
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </div>
          <input
            aria-label="Project tagline"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="One-line value proposition"
            className="w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
          />
          <textarea
            required
            aria-label="Project architecture and description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Architecture, problem solved, and measurable benchmarks..."
            className="w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <input
              aria-label="Comma-separated technology stack"
              value={techStack}
              onChange={(e) => setTechStack(e.target.value)}
              placeholder="Comma-separated stack"
              className="rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
            />
            <input
              type="url"
              aria-label="Project GitHub URL"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/..."
              className="rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" className="btn-petrol text-xs">
              Create Project
            </button>
          </div>
        </form>
      )}

      {/* Recommended Blueprints */}
      <div className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold">
            Recommended Builds for {targetRole}
          </h2>
          <span className="text-xs text-charcoal-muted">Tailored to close your role gaps</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {recommendations.map((bp) => (
            <div key={bp.title} className="editorial-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant="marigold">{bp.difficulty}</Badge>
                  <div className="flex flex-wrap gap-1">
                    {bp.tech_stack.slice(0, 3).map((t: string) => (
                      <Badge key={t} variant="neutral">{t}</Badge>
                    ))}
                  </div>
                </div>
                <h3 className="mt-3 font-serif text-lg font-semibold">{bp.title}</h3>
                <p className="mt-1 text-xs text-charcoal-muted">{bp.description}</p>
              </div>
              <button
                type="button"
                disabled={bp.already_started}
                onClick={() => launchBlueprint(bp)}
                className="btn-secondary mt-4 w-full text-xs"
              >
                {bp.already_started ? "Already in Workspace ✓" : "Start This Project Blueprint"}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Active & Verified Projects */}
      <h2 className="mb-3 font-serif text-xl font-semibold">Your Proof-of-Work Portfolio Builds</h2>
      <div className="space-y-5">
        {projects.map((p) => (
          <div key={p.id} className="editorial-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={p.status === "completed" ? "sage" : "marigold"}>
                    {p.status.replace("_", " ")}
                  </Badge>
                  <Badge variant="neutral">{p.difficulty}</Badge>
                  {p.ai_score !== null && p.ai_score !== undefined && (
                    <Badge variant="petrol">
                      <Award className="h-3 w-3" aria-hidden="true" /> Rubric Score: {p.ai_score}/100
                    </Badge>
                  )}
                </div>
                <h3 className="mt-2 font-serif text-2xl font-semibold">{p.title}</h3>
                {p.tagline && <p className="text-xs font-medium text-petrol">{p.tagline}</p>}
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-charcoal-muted">
                  {p.description}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {p.tech_stack.map((t) => (
                    <Badge key={t} variant="neutral">{t}</Badge>
                  ))}
                  {p.verified_badges.map((b) => (
                    <Badge key={b} variant="sage">✓ Verified: {b}</Badge>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => evaluateProject(p.id)}
                disabled={evaluatingId === p.id}
                className="btn-primary shrink-0"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {evaluatingId === p.id
                  ? "Evaluating Rubric..."
                  : p.ai_score
                  ? "Re-Evaluate Proof"
                  : "Evaluate & Issue Badges"}
              </button>
            </div>

            <div className="mt-5 grid gap-6 border-t border-ivory-border pt-5 lg:grid-cols-12">
              {/* Milestone Checklist */}
              <div className="lg:col-span-6">
                <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                  Engineering Milestones
                </div>
                <div className="mt-2.5 space-y-2">
                  {p.milestones.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={m.done}
                      onClick={() => toggleMilestone(p, m.id)}
                      className="flex w-full items-center gap-2.5 rounded-lg border border-ivory-border bg-white px-3 py-2 text-left text-xs transition hover:border-petrol/40"
                    >
                      {m.done ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-sage-dark" aria-hidden="true" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-charcoal-muted" aria-hidden="true" />
                      )}
                      <span className={m.done ? "line-through text-charcoal-muted" : "font-medium"}>
                        {m.title}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <FolderGit2 className="h-4 w-4 text-petrol" aria-hidden="true" />
                  <input
                    type="url"
                    aria-label={`GitHub repository URL for ${p.title}`}
                    defaultValue={p.github_url}
                    onBlur={(e) => {
                      if (e.target.value !== p.github_url) updateGithubUrl(p, e.target.value);
                    }}
                    placeholder="Attach GitHub repository URL..."
                    className="min-w-[200px] flex-1 rounded-lg border border-ivory-border bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={!p.github_url || scanningId === p.id}
                    onClick={() => scanGithubRepo(p)}
                    className="btn-secondary px-2.5 py-1.5 text-xs"
                  >
                    {scanningId === p.id ? "Scanning..." : "Scan Live GitHub"}
                  </button>
                  {safeHttpUrl(p.github_url) && (
                    <a
                      href={safeHttpUrl(p.github_url)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${p.title} on GitHub`}
                      className="rounded-lg border border-ivory-border bg-white p-1.5 text-petrol"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>

                {ghInspectById[p.id] && (
                  <div className="mt-3 rounded-lg border border-ivory-border bg-white p-3 text-xs">
                    {ghInspectById[p.id].verified ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between font-semibold text-sage-dark">
                          <span>✓ Live GitHub Verified: {ghInspectById[p.id].full_name}</span>
                          <span className="font-mono">★ {ghInspectById[p.id].stars}</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {ghInspectById[p.id].languages?.map((lang: string) => (
                            <Badge key={lang} variant="petrol">{lang}</Badge>
                          ))}
                          {ghInspectById[p.id].signals?.has_readme && <Badge variant="sage">README</Badge>}
                          {ghInspectById[p.id].signals?.has_tests && <Badge variant="sage">Tests</Badge>}
                          {ghInspectById[p.id].signals?.has_docker && <Badge variant="sage">Docker</Badge>}
                        </div>
                      </div>
                    ) : (
                      <div className="text-charcoal-muted">
                        <strong>Repo Inspection Note:</strong> {ghInspectById[p.id].reason}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* AI Rubric Evaluation Feedback */}
              <div className="lg:col-span-6">
                {p.ai_feedback ? (
                  <div className="rounded-xl border border-petrol/15 bg-white p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-petrol">
                        Rubric Breakdown
                      </span>
                      <span className="font-mono text-sm font-bold text-petrol">
                        {p.ai_feedback.score}/100
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-2 text-center font-mono text-xs">
                      <div className="rounded-lg bg-ivory p-2">
                        <div className="font-bold">{p.ai_feedback.rubric.completeness}/35</div>
                        <div className="text-[10px] text-charcoal-muted">Completeness</div>
                      </div>
                      <div className="rounded-lg bg-ivory p-2">
                        <div className="font-bold">{p.ai_feedback.rubric.relevance}/35</div>
                        <div className="text-[10px] text-charcoal-muted">Relevance</div>
                      </div>
                      <div className="rounded-lg bg-ivory p-2">
                        <div className="font-bold">{p.ai_feedback.rubric.technical_complexity}/30</div>
                        <div className="text-[10px] text-charcoal-muted">Complexity</div>
                      </div>
                    </div>
                    <div className="mt-3 space-y-1.5 text-xs">
                      {p.ai_feedback.strengths.map((s, idx) => (
                        <div key={idx} className="text-sage-dark">
                          ✓ {s}
                        </div>
                      ))}
                      {p.ai_feedback.improvements.map((im, idx) => (
                        <div key={idx} className="text-vermilion">
                          → {im}
                        </div>
                      ))}
                      {p.ai_feedback.ai_reviewer_note && (
                        <div className="mt-2 rounded bg-ivory p-2 text-charcoal">
                          <strong>Staff Note:</strong> {p.ai_feedback.ai_reviewer_note}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-ivory-border bg-white/60 p-6 text-center">
                    <Sparkles className="h-6 w-6 text-marigold" aria-hidden="true" />
                    <p className="mt-2 text-xs font-medium text-charcoal">
                      Not evaluated yet
                    </p>
                    <p className="mt-1 text-xs text-charcoal-muted">
                      Click "Evaluate & Issue Badges" to verify completeness, relevance, and unlock
                      Career Pulse points.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Layout>
  );
};
