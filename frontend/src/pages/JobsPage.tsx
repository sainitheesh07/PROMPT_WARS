import React, { useEffect, useState } from "react";
import { Award, Briefcase, CheckCircle2, Clock, MessageSquare, RotateCcw, Sparkles } from "lucide-react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import {
  InterviewFinalReport,
  InterviewPrepResponse,
  InterviewQuestion,
  InterviewSessionItem,
  OpportunityItem,
} from "../types/careeros";

export const JobsPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const [jobs, setJobs] = useState<OpportunityItem[]>([]);
  const [prep, setPrep] = useState<InterviewPrepResponse | null>(null);
  const [history, setHistory] = useState<InterviewSessionItem[]>([]);
  const [tab, setTab] = useState<"matches" | "interview">("matches");
  const [pitches, setPitches] = useState<Record<string, string>>({});

  // 2-Turn Adaptive Interview Arena State
  const [selectedQ, setSelectedQ] = useState<InterviewQuestion | null>(null);
  const [turn1Answer, setTurn1Answer] = useState("");
  const [followupQ, setFollowupQ] = useState("");
  const [detectedGaps, setDetectedGaps] = useState<string[]>([]);
  const [turn2Answer, setTurn2Answer] = useState("");
  const [finalReport, setFinalReport] = useState<InterviewFinalReport | null>(null);
  const [stage, setStage] = useState<"turn1" | "turn2" | "done">("turn1");
  const [busy, setBusy] = useState(false);
  const [elapsedSecs, setElapsedSecs] = useState(0);

  const loadData = async () => {
    const [jRes, pRes, hRes] = await Promise.all([
      apiRequest<{ opportunities: OpportunityItem[] }>("/api/opportunities?only_jobs=true"),
      apiRequest<InterviewPrepResponse>("/api/jobs/interview-prep"),
      apiRequest<{ sessions: InterviewSessionItem[] }>("/api/jobs/interview-history"),
    ]);
    setJobs(jRes.opportunities);
    setPrep(pRes);
    setHistory(hRes.sessions || []);
    const firstQ = pRes.project_questions?.[0] || pRes.role_questions?.[0];
    if (firstQ && !selectedQ) setSelectedQ(firstQ);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (tab !== "interview" || stage === "done") return;
    const timer = setInterval(() => setElapsedSecs((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [tab, stage]);

  const selectQuestion = (q: InterviewQuestion) => {
    setSelectedQ(q);
    setTurn1Answer("");
    setFollowupQ("");
    setDetectedGaps([]);
    setTurn2Answer("");
    setFinalReport(null);
    setStage("turn1");
    setElapsedSecs(0);
  };

  const updateTracker = async (id: string, status: string) => {
    await apiRequest("/api/opportunities/bookmark", {
      method: "POST",
      body: JSON.stringify({ opportunity_id: id, status, custom_pitch: pitches[id] }),
    });
    await loadData();
    await refreshSession();
  };

  const draftPitch = async (id: string) => {
    const res = await apiRequest<{ pitch: string }>(`/api/opportunities/${id}/pitch`, { method: "POST" });
    setPitches((prev) => ({ ...prev, [id]: res.pitch }));
  };

  const submitTurn1 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQ || !turn1Answer.trim()) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ followup_question: string; detected_gaps: string[] }>(
        "/api/jobs/interview-followup",
        {
          method: "POST",
          body: JSON.stringify({
            question: selectedQ.question,
            turn1_answer: turn1Answer,
            context_type: selectedQ.type,
            project_id: selectedQ.project_id,
          }),
        }
      );
      setFollowupQ(res.followup_question);
      setDetectedGaps(res.detected_gaps || []);
      setStage("turn2");
    } finally {
      setBusy(false);
    }
  };

  const submitTurn2 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQ || !turn2Answer.trim()) return;
    setBusy(true);
    try {
      const res = await apiRequest<InterviewFinalReport>("/api/jobs/interview-finalize", {
        method: "POST",
        body: JSON.stringify({
          turn1_question: selectedQ.question,
          turn1_answer: turn1Answer,
          turn2_question: followupQ,
          turn2_answer: turn2Answer,
          context_type: selectedQ.type,
          project_id: selectedQ.project_id,
        }),
      });
      setFinalReport(res);
      setStage("done");
      await loadData();
      await refreshSession();
    } finally {
      setBusy(false);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <Layout
      title="Job Readiness & Adaptive Interview Arena"
      subtitle="Transparent eligibility analysis, tailored pitches, and 2-turn project-grounded mock technical interviews."
      actions={
        <div role="tablist" aria-label="Job Readiness views" className="flex rounded-lg border border-ivory-border bg-ivory-paper p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "matches"}
            onClick={() => setTab("matches")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === "matches" ? "bg-petrol text-ivory" : "text-charcoal-muted"
            }`}
          >
            Role Matches & Tracker
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "interview"}
            onClick={() => setTab("interview")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === "interview" ? "bg-petrol text-ivory" : "text-charcoal-muted"
            }`}
          >
            2-Turn Interview Arena
          </button>
        </div>
      }
    >
      {tab === "matches" ? (
        <div className="space-y-5">
          {jobs.map((job) => (
            <div key={job.id} className="editorial-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="petrol">{job.organization}</Badge>
                    <Badge variant={job.source_type === "Official Program Reference" ? "sage" : "marigold"}>
                      {job.source_type}
                    </Badge>
                    <Badge variant={job.match.eligible ? "sage" : "vermilion"}>
                      {job.match.eligible ? "Eligible Now" : "Eligibility Gate"}
                    </Badge>
                  </div>
                  <h3 className="mt-2 font-serif text-2xl font-semibold">{job.title}</h3>
                  <div className="text-xs text-charcoal-muted">
                    {job.location} · {job.stipend} · {job.eligibility}
                  </div>
                </div>

                <div className="rounded-xl bg-ivory px-4 py-2 text-right">
                  <div className="font-mono text-2xl font-bold text-petrol">
                    {job.match.match_score}%
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                    Readiness Match
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-ivory-border bg-white p-4 text-xs">
                <div className="font-semibold text-charcoal">Why you match / What's blocking you:</div>
                <p className="mt-1 text-charcoal-muted">{job.match.fit_summary}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {job.match.matched_skills.map((m) => (
                    <Badge key={m.skill} variant="sage">
                      ✓ {m.skill} ({m.proficiency}%)
                    </Badge>
                  ))}
                  {job.match.missing_skills.map((m) => (
                    <Badge key={m.skill} variant="vermilion">
                      Missing: {m.skill} (curr {m.current}%)
                    </Badge>
                  ))}
                </div>
              </div>

              {pitches[job.id] && (
                <div className="mt-3 rounded-xl border border-petrol/20 bg-ivory p-4 text-xs leading-relaxed">
                  <div className="mb-1 font-semibold text-petrol">Tailored Cover Note:</div>
                  {pitches[job.id]}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ivory-border pt-4">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => draftPitch(job.id)} className="btn-secondary text-xs">
                    <Sparkles className="h-3.5 w-3.5 text-vermilion" aria-hidden="true" /> Generate Tailored Pitch
                  </button>
                  <button type="button" onClick={() => setTab("interview")} className="btn-secondary text-xs">
                    <Briefcase className="h-3.5 w-3.5 text-petrol" aria-hidden="true" /> Enter Interview Arena
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor={`job-status-${job.id}`} className="text-xs font-medium text-charcoal-muted">Application Status:</label>
                  <select
                    id={`job-status-${job.id}`}
                    value={job.bookmark_status || ""}
                    onChange={(e) => {
                      if (e.target.value) updateTracker(job.id, e.target.value);
                    }}
                    className="rounded-lg border border-ivory-border bg-white px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value="">Not Tracked</option>
                    <option value="saved">Saved</option>
                    <option value="applied">Applied</option>
                    <option value="interviewing">Interviewing</option>
                    <option value="accepted">Offer / Accepted</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        prep && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="editorial-card p-5">
                <h3 className="font-serif text-lg font-semibold text-petrol">
                  Project-Grounded Prompts
                </h3>
                <p className="mt-1 text-xs text-charcoal-muted">
                  Tied directly to the systems you built in Build & Showcase.
                </p>
                <div className="mt-3 space-y-2">
                  {prep.project_questions.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => selectQuestion(q)}
                      className={`block w-full rounded-xl border p-3 text-left text-xs transition ${
                        selectedQ?.id === q.id
                          ? "border-petrol bg-petrol text-ivory"
                          : "border-ivory-border bg-white hover:border-petrol/40"
                      }`}
                    >
                      <div className="font-semibold">{q.project_title} · {q.type}</div>
                      <div className="mt-1 line-clamp-2 opacity-85">{q.question}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="editorial-card p-5">
                <h3 className="font-serif text-lg font-semibold">
                  Systems & Behavioral (STAR)
                </h3>
                <div className="mt-3 space-y-2">
                  {[...prep.role_questions, ...prep.behavioral_questions].map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => selectQuestion(q)}
                      className={`block w-full rounded-xl border p-3 text-left text-xs transition ${
                        selectedQ?.id === q.id
                          ? "border-petrol bg-petrol text-ivory"
                          : "border-ivory-border bg-white hover:border-petrol/40"
                      }`}
                    >
                      <div className="font-semibold">{q.type}</div>
                      <div className="mt-1 line-clamp-2 opacity-85">{q.question}</div>
                    </button>
                  ))}
                </div>
              </div>

              {history.length > 0 && (
                <div className="editorial-card p-5">
                  <h3 className="font-serif text-base font-semibold">Recent Committee Verdicts</h3>
                  <div className="mt-2.5 space-y-2">
                    {history.slice(0, 4).map((s) => (
                      <div key={s.id} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs">
                        <div>
                          <div className="font-semibold">{s.context_type}</div>
                          <div className="text-[11px] text-charcoal-muted">{s.created_at.slice(0, 10)}</div>
                        </div>
                        <Badge variant={s.final_score >= 80 ? "sage" : "marigold"}>
                          {s.verdict} ({s.final_score})
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="editorial-card p-6 lg:col-span-7">
              {selectedQ && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory-border pb-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="vermilion">{selectedQ.type}</Badge>
                      <Badge variant="neutral">
                        Round {stage === "turn1" ? "1/2" : "2/2"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs text-petrol">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {formatTimer(elapsedSecs)}
                      </span>
                      <button
                        type="button"
                        aria-label="Restart interview round"
                        onClick={() => selectQuestion(selectedQ)}
                        className="text-charcoal-muted hover:text-petrol"
                        title="Restart interview round"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                      Turn 1 — Primary Question
                    </div>
                    <h3 className="mt-1 font-serif text-xl font-semibold leading-snug">
                      {selectedQ.question}
                    </h3>
                    <div className="mt-2 rounded-lg bg-ivory px-3.5 py-2 text-xs text-charcoal-muted">
                      <strong>Focus:</strong> {selectedQ.focus_area}
                    </div>
                  </div>

                  {stage === "turn1" ? (
                    <form onSubmit={submitTurn1} className="space-y-3">
                      <label htmlFor="interview-turn1" className="sr-only">Turn 1 Interview Answer</label>
                      <textarea
                        id="interview-turn1"
                        required
                        rows={5}
                        value={turn1Answer}
                        onChange={(e) => setTurn1Answer(e.target.value)}
                        placeholder="Explain your architecture, trade-offs, and metrics..."
                        className="w-full rounded-xl border border-ivory-border bg-white p-4 text-sm focus:border-petrol focus:outline-none"
                      />
                      <button type="submit" disabled={busy} className="btn-primary w-full py-3">
                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
                        {busy ? "Analyzing Turn 1 & Generating Probe..." : "Submit Turn 1 → Staff Follow-up Probe"}
                      </button>
                    </form>
                  ) : (
                    <div className="rounded-xl border border-ivory-border bg-white p-3.5 text-xs text-charcoal-muted">
                      <strong className="text-charcoal">Your Turn 1 Response:</strong> {turn1Answer}
                    </div>
                  )}

                  {(stage === "turn2" || stage === "done") && followupQ && (
                    <div className="space-y-3 border-t border-ivory-border pt-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="petrol">Turn 2 — Adaptive Follow-up</Badge>
                        {detectedGaps.map((g) => (
                          <Badge key={g} variant="marigold">Probing: {g}</Badge>
                        ))}
                      </div>
                      <p className="font-serif text-lg font-semibold text-charcoal">{followupQ}</p>

                      {stage === "turn2" ? (
                        <form onSubmit={submitTurn2} className="space-y-3">
                          <label htmlFor="interview-turn2" className="sr-only">Turn 2 Interview Defense</label>
                          <textarea
                            id="interview-turn2"
                            required
                            rows={4}
                            value={turn2Answer}
                            onChange={(e) => setTurn2Answer(e.target.value)}
                            placeholder="Address the failure mode, concurrency, or benchmark probe directly..."
                            className="w-full rounded-xl border border-ivory-border bg-white p-4 text-sm focus:border-petrol focus:outline-none"
                          />
                          <button type="submit" disabled={busy} className="btn-petrol w-full py-3">
                            <Award className="h-4 w-4" aria-hidden="true" />
                            {busy ? "Scoring Committee Verdict..." : "Complete Interview & Issue Verdict"}
                          </button>
                        </form>
                      ) : (
                        <div className="rounded-xl border border-ivory-border bg-white p-3.5 text-xs text-charcoal-muted">
                          <strong className="text-charcoal">Your Turn 2 Defense:</strong> {turn2Answer}
                        </div>
                      )}
                    </div>
                  )}

                  {finalReport && (
                    <div className="rounded-xl border border-petrol/25 bg-petrol p-5 text-ivory">
                      <div className="flex items-center justify-between border-b border-white/15 pb-3">
                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-marigold">
                            Hiring Committee Scorecard
                          </div>
                          <div className="font-serif text-2xl font-semibold text-white">
                            {finalReport.verdict}
                          </div>
                        </div>
                        <div className="font-mono text-3xl font-bold text-marigold">
                          {finalReport.final_score}/100
                        </div>
                      </div>
                      <div className="mt-3 space-y-2 text-xs">
                        {finalReport.feedback.strengths.map((s: string, i: number) => (
                          <div key={i} className="flex items-start gap-2 text-sage">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{s}</span>
                          </div>
                        ))}
                        {finalReport.feedback.improvements.map((im: string, i: number) => (
                          <div key={i} className="text-ivory/85">→ {im}</div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      )}
    </Layout>
  );
};
