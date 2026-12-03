import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";

const INTEREST_OPTIONS = [
  "backend", "systems", "databases", "ai", "ml", "math",
  "frontend", "ui", "product", "data", "cloud", "devops", "security", "apis",
];

const STARTER_SKILLS = [
  { skill_name: "Python", category: "Language" },
  { skill_name: "SQL & PostgreSQL", category: "Data" },
  { skill_name: "Data Structures & Algorithms", category: "CS Core" },
  { skill_name: "REST APIs & FastAPI", category: "Backend" },
  { skill_name: "TypeScript & React", category: "Frontend" },
  { skill_name: "Docker & Linux", category: "Cloud/DevOps" },
  { skill_name: "Machine Learning Foundations", category: "AI/ML" },
  { skill_name: "Git & Testing", category: "Engineering" },
];

export const OnboardingPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const navigate = useNavigate();

  const [college, setCollege] = useState("NIT / State Engineering University");
  const [degree, setDegree] = useState("B.Tech Computer Science & Engineering");
  const [semester, setSemester] = useState(5);
  const [graduationYear, setGraduationYear] = useState(2027);
  const [cgpa, setCgpa] = useState(8.2);
  const [interests, setInterests] = useState<string[]>(["backend", "ai", "systems"]);
  const [skillLevels, setSkillLevels] = useState<Record<string, number>>({
    Python: 70,
    "Data Structures & Algorithms": 65,
    "SQL & PostgreSQL": 50,
    "Git & Testing": 60,
  });
  const [timelineWeeks, setTimelineWeeks] = useState(12);
  const [hoursPerWeek, setHoursPerWeek] = useState(12);
  const [githubUrl, setGithubUrl] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);

  const toggleInterest = (tag: string) => {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const skillsPayload = Object.entries(skillLevels)
        .filter(([, prof]) => prof > 0)
        .map(([name, proficiency]) => ({
          skill_name: name,
          category: STARTER_SKILLS.find((s) => s.skill_name === name)?.category || "Technical",
          proficiency,
        }));

      await apiRequest("/api/profile/onboarding", {
        method: "POST",
        body: JSON.stringify({
          college,
          degree,
          semester,
          graduation_year: graduationYear,
          cgpa,
          interests,
          skills: skillsPayload,
          target_timeline_weeks: timelineWeeks,
          hours_per_week: hoursPerWeek,
          github_url: githubUrl,
          bio,
        }),
      });
      await refreshSession();
      navigate("/discover");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-ivory px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6">
          <div className="text-xs font-semibold uppercase tracking-widest text-petrol">
            Step 1 of your CareerOS Journey
          </div>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-charcoal">
            Calibrate your Academic & Skill Baseline
          </h1>
          <p className="mt-1 text-sm text-charcoal-muted">
            CareerOS uses these real inputs to rank engineering tracks, build your adaptive roadmap,
            and calculate your initial Career Pulse.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="editorial-card space-y-6 p-6 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="onb-college" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                College / University
              </label>
              <input
                id="onb-college"
                required
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="onb-degree" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                Degree & Branch
              </label>
              <input
                id="onb-degree"
                required
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
                className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="onb-semester" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                Current Semester (1–8)
              </label>
              <input
                id="onb-semester"
                type="number"
                min={1}
                max={8}
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="onb-cgpa" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                CGPA (out of 10)
              </label>
              <input
                id="onb-cgpa"
                type="number"
                step="0.01"
                min={0}
                max={10}
                value={cgpa}
                onChange={(e) => setCgpa(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="onb-timeline" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                Target Timeline (Weeks)
              </label>
              <input
                id="onb-timeline"
                type="number"
                min={4}
                max={52}
                value={timelineWeeks}
                onChange={(e) => setTimelineWeeks(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="onb-hours" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                Weekly Study/Build Hours
              </label>
              <input
                id="onb-hours"
                type="number"
                min={2}
                max={60}
                value={hoursPerWeek}
                onChange={(e) => setHoursPerWeek(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <span id="onb-interests-label" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Technical Interests
            </span>
            <div role="group" aria-labelledby="onb-interests-label" className="mt-2 flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((tag) => {
                const active = interests.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleInterest(tag)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold capitalize transition ${
                      active
                        ? "border-petrol bg-petrol text-ivory"
                        : "border-ivory-border bg-white text-charcoal-muted hover:border-petrol/40"
                    }`}
                  >
                    {active && <Check className="h-3 w-3" aria-hidden="true" />}
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Current Skill Comfort (0–100%)
            </span>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {STARTER_SKILLS.map((sk) => {
                const val = skillLevels[sk.skill_name] ?? 0;
                const sliderId = `onb-skill-${sk.skill_name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;
                return (
                  <div key={sk.skill_name} className="rounded-lg border border-ivory-border bg-white p-3">
                    <label htmlFor={sliderId} className="flex justify-between text-xs font-semibold">
                      <span>{sk.skill_name}</span>
                      <span className="font-mono text-petrol">{val}%</span>
                    </label>
                    <input
                      id={sliderId}
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={val}
                      onChange={(e) =>
                        setSkillLevels((prev) => ({ ...prev, [sk.skill_name]: Number(e.target.value) }))
                      }
                      className="mt-2 w-full accent-[#123C3A]"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="onb-github" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                GitHub URL (Optional)
              </label>
              <input
                id="onb-github"
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/username"
                className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="onb-grad-year" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                Graduation Year
              </label>
              <input
                id="onb-grad-year"
                type="number"
                value={graduationYear}
                onChange={(e) => setGraduationYear(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="onb-bio" className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Short Background / Goal Note
            </label>
            <textarea
              id="onb-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g. 3rd-year CSE student aiming for backend/AI internships..."
              className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm"
            />
          </div>

          <button type="submit" disabled={saving} className="btn-primary w-full py-3">
            {saving ? "Computing Baseline & Roadmap..." : "Save Profile & Discover Matching Careers"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </main>
  );
};
