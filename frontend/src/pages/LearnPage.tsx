import React, { useEffect, useMemo, useState } from "react";
import { Award, BookOpen, CheckCircle2, Clock, ExternalLink, HelpCircle } from "lucide-react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { apiRequest, safeHttpUrl } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { LearningResource, QuizSubmitResult, SkillQuiz } from "../types/careeros";

export const LearnPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const [resources, setResources] = useState<LearningResource[]>([]);
  const [dailyGoal, setDailyGoal] = useState(60);
  const [totalMinutes, setTotalMinutes] = useState(0);
  const [difficulty, setDifficulty] = useState("All");
  const [tab, setTab] = useState<"resources" | "quizzes">("resources");

  const [quizzes, setQuizzes] = useState<SkillQuiz[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<SkillQuiz | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [quizResult, setQuizResult] = useState<QuizSubmitResult | null>(null);

  const loadData = async () => {
    const [resData, quizData] = await Promise.all([
      apiRequest<{ resources: LearningResource[]; daily_goal_mins: number; total_minutes_logged: number }>(
        "/api/learning/resources"
      ),
      apiRequest<{ quizzes: SkillQuiz[] }>("/api/learning/quizzes"),
    ]);
    setResources(resData.resources);
    setDailyGoal(resData.daily_goal_mins);
    setTotalMinutes(resData.total_minutes_logged);
    setQuizzes(quizData.quizzes);
  };

  useEffect(() => {
    loadData();
  }, []);

  const updateProgress = async (res: LearningResource, status: string, addMins: number) => {
    await apiRequest("/api/learning/progress", {
      method: "POST",
      body: JSON.stringify({ resource_id: res.id, status, minutes_logged: addMins }),
    });
    await loadData();
    await refreshSession();
  };

  const startQuiz = (q: SkillQuiz) => {
    setActiveQuiz(q);
    setAnswers(new Array(q.questions.length).fill(-1));
    setQuizResult(null);
  };

  const submitQuiz = async () => {
    if (!activeQuiz || answers.some((a) => a < 0)) return;
    const res = await apiRequest<QuizSubmitResult>("/api/learning/quizzes/submit", {
      method: "POST",
      body: JSON.stringify({ topic: activeQuiz.topic, answers }),
    });
    setQuizResult(res);
    await refreshSession();
  };

  const filtered = useMemo(
    () => resources.filter((r) => (difficulty === "All" ? true : r.difficulty === difficulty)),
    [resources, difficulty]
  );

  return (
    <Layout
      title="Intelligent Learning Hub"
      subtitle="Verified, real external resources prioritized by your exact skill gaps + diagnostic skill quizzes."
      actions={
        <div role="tablist" aria-label="Learning Hub views" className="flex rounded-lg border border-ivory-border bg-ivory-paper p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "resources"}
            onClick={() => setTab("resources")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === "resources" ? "bg-petrol text-ivory" : "text-charcoal-muted"
            }`}
          >
            Curated Resources
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "quizzes"}
            onClick={() => setTab("quizzes")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === "quizzes" ? "bg-petrol text-ivory" : "text-charcoal-muted"
            }`}
          >
            Skill Verification Quizzes
          </button>
        </div>
      }
    >
      {/* Daily Goal Summary */}
      <div className="editorial-card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-marigold-soft text-[#9B6D12]">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-sm font-semibold">
              Daily Target: {dailyGoal} mins · Total Logged: {totalMinutes} mins
            </div>
            <div className="text-xs text-charcoal-muted">
              All links below are official docs, university courses, or verified open-source curricula.
            </div>
          </div>
        </div>
        {tab === "resources" && (
          <div role="group" aria-label="Filter resources by difficulty" className="flex gap-1.5">
            {["All", "Beginner", "Intermediate", "Advanced"].map((lvl) => (
              <button
                key={lvl}
                type="button"
                aria-pressed={difficulty === lvl}
                onClick={() => setDifficulty(lvl)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  difficulty === lvl
                    ? "border-petrol bg-petrol text-ivory"
                    : "border-ivory-border bg-white text-charcoal-muted"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "resources" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((res) => (
            <div key={res.id} className="editorial-card flex flex-col justify-between p-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {res.recommended_for_gap && <Badge variant="vermilion">Closes Skill Gap</Badge>}
                    <Badge variant="neutral">{res.difficulty}</Badge>
                    <Badge variant="sage">{res.skill_name}</Badge>
                  </div>
                  <span className="font-mono text-xs text-charcoal-muted">
                    ~{res.estimated_hours}h
                  </span>
                </div>

                <h3 className="mt-3 font-serif text-lg font-semibold">{res.title}</h3>
                <div className="text-xs font-medium text-petrol">
                  {res.provider} · {res.resource_type}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-charcoal-muted">{res.summary}</p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ivory-border pt-3.5">
                {safeHttpUrl(res.url) ? (
                  <a
                    href={safeHttpUrl(res.url)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-petrol hover:underline"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Open Official Resource{" "}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="text-xs text-charcoal-muted">{res.provider}</span>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateProgress(res, "in_progress", 30)}
                    className="rounded-lg border border-ivory-border bg-white px-2.5 py-1 text-xs font-medium hover:border-petrol"
                  >
                    +30m Log ({res.minutes_logged}m)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateProgress(res, "completed", 30)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      res.status === "completed"
                        ? "bg-sage-soft text-sage-dark"
                        : "bg-petrol text-ivory"
                    }`}
                  >
                    {res.status === "completed" ? "Completed ✓" : "Mark Done"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            {quizzes.map((q) => (
              <button
                key={q.topic}
                type="button"
                onClick={() => startQuiz(q)}
                className={`editorial-card block w-full p-4 text-left transition ${
                  activeQuiz?.topic === q.topic ? "ring-2 ring-petrol" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <Badge variant="petrol">{q.skill_name}</Badge>
                  <span className="font-mono text-xs text-charcoal-muted">
                    {q.question_count} Qs
                  </span>
                </div>
                <div className="mt-2 font-serif text-base font-semibold">{q.topic}</div>
                <p className="mt-1 text-xs text-charcoal-muted">
                  Pass (65%+) to mark {q.skill_name} as Verified in Career Pulse.
                </p>
              </button>
            ))}
          </div>

          <div className="editorial-card p-6 lg:col-span-8">
            {!activeQuiz ? (
              <div className="py-12 text-center">
                <HelpCircle className="mx-auto h-10 w-10 text-petrol/40" aria-hidden="true" />
                <h3 className="mt-3 font-serif text-xl font-semibold">
                  Select a Skill Diagnostic Quiz
                </h3>
                <p className="mt-1 text-xs text-charcoal-muted">
                  Verify engineering depth to replace self-reported sliders with verified proof.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between border-b border-ivory-border pb-3">
                  <div>
                    <h3 className="font-serif text-xl font-semibold">{activeQuiz.topic}</h3>
                    <p className="text-xs text-charcoal-muted">
                      Unlocks Verified Skill badge for {activeQuiz.skill_name}
                    </p>
                  </div>
                  <Badge variant="marigold">{activeQuiz.questions.length} Questions</Badge>
                </div>

                <div className="mt-5 space-y-5">
                  {activeQuiz.questions.map((q, qIdx: number) => (
                    <div key={qIdx} className="rounded-xl border border-ivory-border bg-white p-4">
                      <div className="text-sm font-semibold">
                        {qIdx + 1}. {q.q}
                      </div>
                      <div className="mt-3 grid gap-2">
                        {q.options.map((opt: string, optIdx: number) => {
                          const chosen = answers[qIdx] === optIdx;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              aria-pressed={chosen}
                              disabled={Boolean(quizResult)}
                              onClick={() =>
                                setAnswers((prev) => prev.map((v, i) => (i === qIdx ? optIdx : v)))
                              }
                              className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                                chosen
                                  ? "border-petrol bg-petrol text-ivory font-semibold"
                                  : "border-ivory-border bg-ivory/40 hover:border-petrol/40"
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {quizResult && (
                        <div
                          className={`mt-3 rounded-lg p-2.5 text-xs ${
                            quizResult.review[qIdx].is_correct
                              ? "bg-sage-soft text-sage-dark"
                              : "bg-vermilion-soft text-vermilion"
                          }`}
                        >
                          <strong>
                            {quizResult.review[qIdx].is_correct ? "Correct:" : "Explanation:"}
                          </strong>{" "}
                          {quizResult.review[qIdx].explanation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {!quizResult ? (
                  <button
                    type="button"
                    onClick={submitQuiz}
                    disabled={answers.some((a) => a < 0)}
                    className="btn-primary mt-6 w-full py-3"
                  >
                    Submit & Verify Skill
                  </button>
                ) : (
                  <div role="status" aria-live="polite" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-petrol/20 bg-petrol p-4 text-ivory">
                    <div className="flex items-center gap-3">
                      <Award className="h-6 w-6 text-marigold" aria-hidden="true" />
                      <div>
                        <div className="font-semibold">
                          Score: {quizResult.score}/{quizResult.total} —{" "}
                          {quizResult.passed ? "Verified Skill Unlocked!" : "Review & Retry"}
                        </div>
                        <div className="text-xs text-ivory/75">
                          Career Pulse updated to {quizResult.career_pulse.overall_score.toFixed(1)}/100
                        </div>
                      </div>
                    </div>
                    <CheckCircle2 className="h-6 w-6 text-sage" aria-hidden="true" />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </Layout>
  );
};
