import React, { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { CareerSimulator } from "../components/CareerSimulator";
import { UnlockMap } from "../components/UnlockMap";
import { apiRequest } from "../lib/api";
import { AnalyticsOverviewResponse } from "../types/careeros";

export const AnalyticsPage: React.FC = () => {
  const [data, setData] = useState<AnalyticsOverviewResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<AnalyticsOverviewResponse>("/api/analytics/overview", { signal: controller.signal })
      .then(setData)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!data) {
    return (
      <Layout title="Progress Analytics" subtitle="Loading telemetry...">
        <div role="status" aria-live="polite" className="editorial-card p-8 text-center text-sm text-charcoal-muted">Loading...</div>
      </Layout>
    );
  }

  return (
    <Layout
      title="Progress Analytics"
      subtitle="Quantitative breakdown of your Career Pulse trajectory, skill categories, and execution velocity."
    >
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="editorial-card p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            Current Pulse
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-petrol">
            {data.career_pulse.overall_score.toFixed(1)}
          </div>
        </div>
        <div className="editorial-card p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            Milestones Completed
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-sage-dark">
            {data.milestones_by_status.completed}
          </div>
        </div>
        <div className="editorial-card p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            Learning Minutes
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-charcoal">
            {data.learning_minutes}m
          </div>
        </div>
        <div className="editorial-card p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            Diagnostic Quizzes
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-vermilion">
            {data.quiz_attempts.length}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="editorial-card p-6">
          <h2 className="font-serif text-xl font-semibold">Career Pulse Trajectory</h2>
          <p className="text-xs text-charcoal-muted">Recorded snapshots after each verified milestone or build</p>
          <div role="img" aria-label="Career Pulse trajectory area chart over time" className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.readiness_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3DBD0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#59625F" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#59625F" }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#123C3A"
                  strokeWidth={2.5}
                  fill="#9BAE91"
                  fillOpacity={0.35}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="editorial-card p-6">
          <h2 className="font-serif text-xl font-semibold">Skill Proficiency by Category</h2>
          <p className="text-xs text-charcoal-muted">Average proficiency across your active engineering domains</p>
          <div role="img" aria-label="Skill proficiency bar chart grouped by engineering category" className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.category_breakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3DBD0" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: "#59625F" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#59625F" }} />
                <Tooltip />
                <Bar dataKey="avg_proficiency" fill="#E8B44A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="editorial-card mt-6 p-6">
        <h2 className="font-serif text-xl font-semibold">Target Role Benchmark Comparison</h2>
        <div role="img" aria-label="Target role skill benchmark comparison bar chart" className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.skill_gaps}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E3DBD0" />
              <XAxis dataKey="skill_name" tick={{ fontSize: 10, fill: "#59625F" }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#59625F" }} />
              <Tooltip />
              <Bar dataKey="current" name="Your Level" fill="#123C3A" radius={[4, 4, 0, 0]} />
              <Bar dataKey="target" name="Role Benchmark" fill="#F05A3A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {data.quiz_attempts.map((q) => (
            <Badge key={q.id} variant={q.passed ? "sage" : "vermilion"}>
              Quiz: {q.topic} ({q.score}/{q.total_questions})
            </Badge>
          ))}
        </div>
        <table className="sr-only">
          <caption>Target role skill benchmark comparison data</caption>
          <thead>
            <tr>
              <th scope="col">Skill</th>
              <th scope="col">Current</th>
              <th scope="col">Target</th>
            </tr>
          </thead>
          <tbody>
            {data.skill_gaps.map((g) => (
              <tr key={g.skill_name}>
                <td>{g.skill_name}</td>
                <td>{g.current}%</td>
                <td>{g.target}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6">
        <CareerSimulator />
      </div>

      <div className="mt-6">
        <UnlockMap />
      </div>
    </Layout>
  );
};
