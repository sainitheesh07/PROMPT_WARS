import React, { useEffect, useState } from "react";
import { Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { AIStatus, ProfileResponse, UserSkill } from "../types/careeros";

export const SettingsPage: React.FC = () => {
  const { refreshSession, demoReset } = useAuth();
  const [fullName, setFullName] = useState("");
  const [college, setCollege] = useState("");
  const [semester, setSemester] = useState(6);
  const [cgpa, setCgpa] = useState(8.0);
  const [hoursPerWeek, setHoursPerWeek] = useState(12);
  const [dailyGoal, setDailyGoal] = useState(60);
  const [skills, setSkills] = useState<UserSkill[]>([]);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);

  const [newSkillName, setNewSkillName] = useState("");
  const [newSkillCat, setNewSkillCat] = useState("Backend");
  const [newSkillProf, setNewSkillProf] = useState(65);
  const [savedMsg, setSavedMsg] = useState("");

  const loadSettings = async () => {
    const [pRes, sysRes] = await Promise.all([
      apiRequest<ProfileResponse>("/api/profile"),
      apiRequest<{ ai: AIStatus }>("/api/system/status"),
    ]);
    setFullName(pRes.user.full_name);
    setCollege(pRes.profile.college || "");
    setSemester(pRes.profile.semester || 5);
    setCgpa(pRes.profile.cgpa || 8.0);
    setHoursPerWeek(pRes.profile.hours_per_week || 12);
    setDailyGoal(pRes.profile.daily_learning_goal_mins || 60);
    setSkills(pRes.skills);
    setAiStatus(sysRes.ai);
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const savePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/api/profile", {
      method: "PUT",
      body: JSON.stringify({
        full_name: fullName,
        college,
        semester,
        cgpa,
        hours_per_week: hoursPerWeek,
        daily_learning_goal_mins: dailyGoal,
      }),
    });
    await refreshSession();
    setSavedMsg("Settings saved and Career Pulse recalculated.");
    setTimeout(() => setSavedMsg(""), 3000);
  };

  const addSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkillName.trim()) return;
    const res = await apiRequest<{ skills: UserSkill[] }>("/api/profile/skills", {
      method: "POST",
      body: JSON.stringify({
        skill_name: newSkillName,
        category: newSkillCat,
        proficiency: newSkillProf,
      }),
    });
    setSkills(res.skills);
    setNewSkillName("");
    await refreshSession();
  };

  const deleteSkill = async (id: string) => {
    const res = await apiRequest<{ skills: UserSkill[] }>(`/api/profile/skills/${id}`, { method: "DELETE" });
    setSkills(res.skills);
    await refreshSession();
  };

  const handleResetDemo = async () => {
    await demoReset();
    await loadSettings();
    setSavedMsg("Demo persona Aarav Sharma reset to pristine state.");
  };

  return (
    <Layout
      title="Settings & Workspace Control"
      subtitle="Manage academic parameters, skill inventory, AI provider configuration, and demo data."
    >
      {savedMsg && (
        <div role="status" aria-live="polite" className="mb-5 rounded-xl border border-sage/40 bg-sage-soft px-4 py-2.5 text-xs font-semibold text-sage-dark">
          ✓ {savedMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={savePrefs} className="editorial-card space-y-4 p-6 lg:col-span-6">
          <h2 className="font-serif text-xl font-semibold">Academic & Cadence Preferences</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="settings-fullname" className="text-xs font-semibold text-charcoal-muted">Full Name</label>
              <input id="settings-fullname" value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="settings-college" className="text-xs font-semibold text-charcoal-muted">College</label>
              <input id="settings-college" value={college} onChange={(e) => setCollege(e.target.value)} className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="settings-semester" className="text-xs font-semibold text-charcoal-muted">Semester</label>
              <input id="settings-semester" type="number" min={1} max={8} value={semester} onChange={(e) => setSemester(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="settings-cgpa" className="text-xs font-semibold text-charcoal-muted">CGPA</label>
              <input id="settings-cgpa" type="number" step="0.01" min={0} max={10} value={cgpa} onChange={(e) => setCgpa(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="settings-hours" className="text-xs font-semibold text-charcoal-muted">Weekly Hours</label>
              <input id="settings-hours" type="number" min={2} max={60} value={hoursPerWeek} onChange={(e) => setHoursPerWeek(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="settings-daily-goal" className="text-xs font-semibold text-charcoal-muted">Daily Goal (mins)</label>
              <input id="settings-daily-goal" type="number" min={15} max={360} value={dailyGoal} onChange={(e) => setDailyGoal(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-ivory-border bg-white px-3 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" className="btn-petrol text-xs">
            <Save className="h-3.5 w-3.5" aria-hidden="true" /> Save Preferences
          </button>
        </form>

        <div className="space-y-6 lg:col-span-6">
          <div className="editorial-card p-6">
            <h2 className="font-serif text-xl font-semibold">AI Provider Status</h2>
            {aiStatus && (
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Active Engine</span>
                  <Badge variant={aiStatus.mode === "live" ? "sage" : "marigold"}>
                    {aiStatus.label}
                  </Badge>
                </div>
                <p className="text-charcoal-muted">
                  Configure <code className="rounded bg-ivory px-1 font-mono">GEMINI_API_KEY</code> or{" "}
                  <code className="rounded bg-ivory px-1 font-mono">OPENAI_API_KEY</code> in{" "}
                  <code className="rounded bg-ivory px-1 font-mono">backend/.env</code> to switch to live cloud LLM inference.
                </p>
              </div>
            )}
          </div>

          <div className="editorial-card p-6">
            <h2 className="font-serif text-xl font-semibold">Hackathon Demo Controls</h2>
            <p className="mt-1 text-xs text-charcoal-muted">
              Restore Aarav Sharma's seeded persona to clean starting state before a live stage demo.
            </p>
            <button type="button" onClick={handleResetDemo} className="btn-secondary mt-4 text-xs">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Reset & Switch to Demo Persona
            </button>
          </div>
        </div>
      </div>

      {/* Skill Inventory Editor */}
      <div className="editorial-card mt-6 p-6">
        <h2 className="font-serif text-xl font-semibold">Skill Inventory</h2>
        <form onSubmit={addSkill} className="mt-4 flex flex-wrap gap-2">
          <input
            aria-label="Skill name"
            value={newSkillName}
            onChange={(e) => setNewSkillName(e.target.value)}
            placeholder="Skill name (e.g. Redis, Docker & Linux)"
            className="flex-1 rounded-lg border border-ivory-border bg-white px-3 py-2 text-xs"
          />
          <select aria-label="Skill category" value={newSkillCat} onChange={(e) => setNewSkillCat(e.target.value)} className="rounded-lg border border-ivory-border bg-white px-3 py-2 text-xs">
            <option>Backend</option>
            <option>Language</option>
            <option>Data</option>
            <option>Frontend</option>
            <option>AI/ML</option>
            <option>Cloud/DevOps</option>
            <option>CS Core</option>
          </select>
          <input aria-label="Skill proficiency percentage" type="number" min={10} max={100} value={newSkillProf} onChange={(e) => setNewSkillProf(Number(e.target.value))} className="w-20 rounded-lg border border-ivory-border bg-white px-3 py-2 text-xs" />
          <button type="submit" className="btn-primary text-xs">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Upsert Skill
          </button>
        </form>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {skills.map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-lg border border-ivory-border bg-white px-3 py-2 text-xs">
              <div>
                <div className="font-semibold">
                  {s.skill_name} {s.verified ? "✓" : ""}
                </div>
                <div className="text-[11px] text-charcoal-muted">
                  {s.category} · {s.proficiency}% ({s.source})
                </div>
              </div>
              <button type="button" aria-label={`Delete ${s.skill_name}`} onClick={() => deleteSkill(s.id)} className="text-charcoal-muted hover:text-vermilion">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </Layout>
  );
};
