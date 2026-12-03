import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Award, ExternalLink } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Badge } from "../components/ui/Badge";
import { apiRequest, safeHttpUrl } from "../lib/api";
import { PublicPortfolioResponse } from "../types/careeros";

export const PublicPortfolioPage: React.FC = () => {
  const { username } = useParams();
  const [data, setData] = useState<PublicPortfolioResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!username) return;
    const controller = new AbortController();
    apiRequest<PublicPortfolioResponse>(`/api/portfolio/${username}`, { signal: controller.signal })
      .then(setData)
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => controller.abort();
  }, [username]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory p-6 text-center">
        <div className="editorial-card max-w-md p-8">
          <h1 className="font-serif text-2xl font-semibold">Portfolio Not Found</h1>
          <p className="mt-2 text-sm text-charcoal-muted">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return <div className="min-h-screen bg-ivory p-12 text-center text-sm">Loading Living Portfolio...</div>;
  }

  const safeGithubUrl = safeHttpUrl(data.profile.github_url);
  const safeLinkedinUrl = safeHttpUrl(data.profile.linkedin_url);

  return (
    <main className="min-h-screen bg-ivory px-4 py-12 text-charcoal">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="rounded-2xl border border-petrol/20 bg-petrol p-8 text-ivory shadow-editorial">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs uppercase tracking-widest text-marigold">
                CareerOS Verified Living Portfolio
              </div>
              <h1 className="mt-2 font-serif text-4xl font-semibold">{data.user.full_name}</h1>
              <p className="mt-1 text-base text-ivory/85">{data.profile.headline}</p>
              <p className="mt-1 text-xs text-ivory/80">
                {data.profile.degree} · {data.profile.college} · Sem {data.profile.semester} · CGPA {data.profile.cgpa}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-petrol-dark px-5 py-3 text-center">
                <div className="font-mono text-3xl font-bold text-marigold">
                  {data.career_pulse_score.toFixed(1)}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-ivory/80">Career Pulse</div>
              </div>
              <div className="rounded-xl bg-ivory-paper p-2">
                <QRCodeSVG value={window.location.href} size={64} fgColor="#123C3A" bgColor="#FAF7F2" />
              </div>
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-ivory/90">{data.profile.bio}</p>

          <div className="mt-5 flex flex-wrap gap-3 text-xs">
            {safeGithubUrl && (
              <a href={safeGithubUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20">
                GitHub <ExternalLink className="inline h-3 w-3" aria-hidden="true" />
              </a>
            )}
            {safeLinkedinUrl && (
              <a href={safeLinkedinUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20">
                LinkedIn <ExternalLink className="inline h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        <div className="editorial-card p-6">
          <h2 className="font-serif text-xl font-semibold">Verified Proof-of-Work Badges & Skills</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.verified_badges.map((b: string) => (
              <Badge key={b} variant="petrol">
                <Award className="h-3 w-3" aria-hidden="true" /> Verified: {b}
              </Badge>
            ))}
            {data.skills.map((s) => (
              <Badge key={s.id} variant={s.verified ? "sage" : "neutral"}>
                {s.verified ? "✓ " : ""}{s.skill_name} ({s.proficiency}%)
              </Badge>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-serif text-xl font-semibold">Featured Builds</h2>
          {data.projects.map((p) => (
            <div key={p.id} className="editorial-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif text-xl font-semibold">{p.title}</h3>
                {p.ai_score && <Badge variant="sage">Rubric Verified: {p.ai_score}/100</Badge>}
              </div>
              <p className="mt-2 text-sm text-charcoal-muted">{p.description}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {p.tech_stack.map((t: string) => (
                    <Badge key={t} variant="neutral">{t}</Badge>
                  ))}
                </div>
                {safeHttpUrl(p.github_url) && (
                  <a href={safeHttpUrl(p.github_url)!} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-vermilion hover:underline">
                    View Repository <ExternalLink className="inline h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
};
