import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, ExternalLink, FileText, Printer, Share2, Sparkles } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { apiRequest, safeHttpUrl } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import {
  IdentityAuditResponse,
  JDMatchResponse,
  ProfileResponse,
} from "../types/careeros";

export const ProfilePage: React.FC = () => {
  const { refreshSession } = useAuth();
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [audit, setAudit] = useState<IdentityAuditResponse | null>(null);
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [jdText, setJdText] = useState(
    "Looking for a Backend Engineering Intern with strong Python, SQL, PostgreSQL, REST APIs, Redis caching, Docker, and Git testing experience."
  );
  const [jdResult, setJdResult] = useState<JDMatchResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const loadAll = async () => {
    const [pRes, aRes] = await Promise.all([
      apiRequest<ProfileResponse>("/api/profile"),
      apiRequest<IdentityAuditResponse>("/api/profile/identity-audit"),
    ]);
    setData(pRes);
    setAudit(aRes);
    setHeadline(pRes.profile.headline || "");
    setBio(pRes.profile.bio || "");
    setGithubUrl(pRes.profile.github_url || "");
    setLinkedinUrl(pRes.profile.linkedin_url || "");
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/api/profile", {
      method: "PUT",
      body: JSON.stringify({ headline, bio, github_url: githubUrl, linkedin_url: linkedinUrl }),
    });
    await loadAll();
    await refreshSession();
  };

  const generateSummary = async () => {
    const res = await apiRequest<{ summary: string }>("/api/profile/summary-generate", { method: "POST" });
    setBio(res.summary);
    await loadAll();
  };

  const runJdMatch = async () => {
    const res = await apiRequest<JDMatchResponse>("/api/profile/jd-match", {
      method: "POST",
      body: JSON.stringify({ job_description: jdText }),
    });
    setJdResult(res);
  };

  if (!data) {
    return (
      <Layout title="Professional Identity" subtitle="Loading Living Portfolio...">
        <div role="status" aria-live="polite" className="editorial-card p-8 text-center text-sm text-charcoal-muted">Loading...</div>
      </Layout>
    );
  }

  const publicUrl = `${window.location.origin}/portfolio/${data.user.username}`;
  const verifiedBadges = Array.from(
    new Set(data.projects.flatMap((p) => p.verified_badges || []))
  );

  return (
    <Layout
      title="Professional Identity & Living Resume"
      subtitle="Auto-compiled Proof-of-Work portfolio, LinkedIn/GitHub audit, and instant JD alignment."
      actions={
        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(publicUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="btn-secondary text-xs"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" /> {copied ? "Link Copied ✓" : "Copy Living Link"}
          </button>
          <button type="button" onClick={() => window.print()} className="btn-petrol text-xs">
            <Printer className="h-3.5 w-3.5" aria-hidden="true" /> Export / Print Resume
          </button>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Living Resume Document Preview */}
        <div className="editorial-card p-6 sm:p-8 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ivory-border pb-5">
            <div>
              <h2 className="font-serif text-3xl font-semibold text-charcoal">
                {data.user.full_name}
              </h2>
              <p className="mt-1 text-sm font-medium text-petrol">{data.profile.headline}</p>
              <p className="mt-1 text-xs text-charcoal-muted">
                {data.profile.degree} · {data.profile.college} · Sem {data.profile.semester} · CGPA{" "}
                {data.profile.cgpa}
              </p>
            </div>
            <div className="rounded-xl bg-petrol px-4 py-2 text-center text-ivory">
              <div className="font-mono text-xl font-bold text-marigold">
                {data.career_pulse.overall_score.toFixed(1)}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-ivory/80">Career Pulse</div>
            </div>
          </div>

          <div className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Executive Summary
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-charcoal">{data.profile.bio}</p>
          </div>

          <div className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Verified Skills & Proof-of-Work Badges
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {data.skills.map((s) => (
                <Badge key={s.id} variant={s.verified ? "sage" : "neutral"}>
                  {s.verified ? "✓ " : ""}
                  {s.skill_name} ({s.proficiency}%)
                </Badge>
              ))}
              {verifiedBadges.map((b) => (
                <Badge key={b} variant="petrol">
                  <Award className="h-3 w-3" aria-hidden="true" /> {b} Badge
                </Badge>
              ))}
            </div>
          </div>

          <div className="mt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Verified Engineering Projects
            </h3>
            <div className="mt-2.5 space-y-3">
              {data.projects.map((p) => (
                <div key={p.id} className="rounded-xl border border-ivory-border bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-serif text-base font-semibold">{p.title}</div>
                    {p.ai_score && <Badge variant="sage">AI Rubric: {p.ai_score}/100</Badge>}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-charcoal-muted">{p.description}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-petrol">{p.tech_stack.join(" · ")}</span>
                    {safeHttpUrl(p.github_url) && (
                      <a href={safeHttpUrl(p.github_url)!} target="_blank" rel="noopener noreferrer" className="no-print font-semibold text-vermilion hover:underline">
                        GitHub Repo <ExternalLink className="inline h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-ivory-border bg-white p-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-petrol">
                Verifiable Living Portfolio QR
              </div>
              <p className="mt-1 text-xs text-charcoal-muted">
                Scan to inspect live verified badges, rubric scores, and project commits.
              </p>
              <div className="mt-2 truncate font-mono text-[11px] text-charcoal-muted">
                /portfolio/{data.user.username}
              </div>
              <a
                href={`/portfolio/${data.user.username}`}
                target="_blank"
                rel="noopener noreferrer"
                className="no-print mt-1 inline-block text-xs font-semibold text-vermilion hover:underline"
              >
                Open Public Living Portfolio →
              </a>
            </div>
            <div className="rounded-lg border border-ivory-border bg-ivory-paper p-2">
              <QRCodeSVG value={publicUrl} size={76} fgColor="#123C3A" bgColor="#FAF7F2" />
            </div>
          </div>
        </div>

        {/* Right Column: Profile Editor + Audit + JD Matcher */}
        <div className="no-print space-y-6 lg:col-span-5">
          <form onSubmit={saveIdentity} className="editorial-card space-y-3.5 p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-semibold">Edit Brand & Links</h3>
              <button type="button" onClick={generateSummary} className="btn-secondary px-2.5 py-1 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-vermilion" aria-hidden="true" /> AI Summary
              </button>
            </div>
            <div>
              <label htmlFor="prof-headline" className="sr-only">Professional Headline</label>
              <input
                id="prof-headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Headline"
                className="w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="prof-bio" className="sr-only">Professional Summary</label>
              <textarea
                id="prof-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Professional summary"
                className="w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="prof-github" className="sr-only">GitHub URL</label>
              <input
                id="prof-github"
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="GitHub URL"
                className="w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="prof-linkedin" className="sr-only">LinkedIn URL</label>
              <input
                id="prof-linkedin"
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="LinkedIn URL"
                className="w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-xs"
              />
            </div>
            <button type="submit" className="btn-petrol w-full text-xs">
              Save Identity & Update Career Pulse
            </button>
          </form>

          {audit && (
            <div className="editorial-card p-5">
              <h3 className="font-serif text-lg font-semibold">LinkedIn & GitHub Audit</h3>
              <div className="mt-3 space-y-2 text-xs">
                {audit.linkedin_suggestions.map((tip: string, i: number) => (
                  <div key={i} className="flex gap-2 rounded-lg bg-white p-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-petrol" aria-hidden="true" />
                    <span>{tip}</span>
                  </div>
                ))}
                {audit.github_evaluation.recommendations.map((tip: string, i: number) => (
                  <div key={i} className="flex gap-2 rounded-lg bg-white p-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-vermilion" aria-hidden="true" />
                    <span>{tip}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="editorial-card p-5">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-vermilion" aria-hidden="true" />
              <h3 className="font-serif text-lg font-semibold">Resume–JD Matcher</h3>
            </div>
            <label htmlFor="prof-jd-text" className="sr-only">Target Job Description</label>
            <textarea
              id="prof-jd-text"
              rows={3}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              className="mt-3 w-full rounded-lg border border-ivory-border bg-white p-3 text-xs"
            />
            <button type="button" onClick={runJdMatch} className="btn-primary mt-2.5 w-full text-xs">
              Analyze Match Against My Living Profile
            </button>

            {jdResult && (
              <div className="mt-4 rounded-xl border border-ivory-border bg-white p-3.5 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span>Keyword & Stack Coverage</span>
                  <span className="font-mono text-base text-petrol">{jdResult.match_score}%</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {jdResult.matched_keywords.map((k: string) => (
                    <Badge key={k} variant="sage">✓ {k}</Badge>
                  ))}
                  {jdResult.missing_keywords.map((k: string) => (
                    <Badge key={k} variant="vermilion">Missing: {k}</Badge>
                  ))}
                </div>
                <ul className="mt-2.5 list-disc space-y-1 pl-4 text-charcoal-muted">
                  {jdResult.suggestions.map((s: string, i: number) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};
