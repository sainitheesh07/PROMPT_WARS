import React, { useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Sliders, Sparkles } from "lucide-react";
import { apiRequest } from "../lib/api";
import { CareerSimulationResponse } from "../types/careeros";
import { Badge } from "./ui/Badge";

export const CareerSimulator: React.FC = () => {
  const [hoursPerWeek, setHoursPerWeek] = useState(14);
  const [extraProjects, setExtraProjects] = useState(2);
  const [extraQuizzes, setExtraQuizzes] = useState(3);
  const [sim, setSim] = useState<CareerSimulationResponse | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      apiRequest<CareerSimulationResponse>("/api/analytics/simulate", {
        method: "POST",
        body: JSON.stringify({
          hours_per_week: hoursPerWeek,
          extra_projects: extraProjects,
          extra_quizzes: extraQuizzes,
        }),
      }).then(setSim);
    }, 120);
    return () => clearTimeout(timer);
  }, [hoursPerWeek, extraProjects, extraQuizzes]);

  return (
    <div className="editorial-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ivory-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-vermilion" aria-hidden="true" />
            <h2 className="font-serif text-xl font-semibold">
              6-Month "What-If" Career Simulator
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-charcoal-muted">
            Adjust weekly execution cadence to simulate Career Pulse growth and exact week of internship unlocks.
          </p>
        </div>
        {sim && (
          <div className="flex flex-wrap gap-2">
            <Badge variant="petrol">
              6-Mo Projected: {sim.six_month_simulated}/100 (+{sim.pulse_delta_6m} vs baseline)
            </Badge>
            {sim.crosses_80_week !== null && (
              <Badge variant="sage">
                <Sparkles className="h-3 w-3" aria-hidden="true" /> Crosses 80+ in Week {sim.crosses_80_week}
              </Badge>
            )}
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-ivory-border bg-white p-4">
            <label htmlFor="sim-hours" className="flex justify-between text-xs font-semibold">
              <span>Weekly Study & Build Hours</span>
              <span className="font-mono text-petrol">{hoursPerWeek} hrs/wk</span>
            </label>
            <input
              id="sim-hours"
              type="range"
              min={4}
              max={35}
              value={hoursPerWeek}
              onChange={(e) => setHoursPerWeek(Number(e.target.value))}
              className="mt-2 w-full accent-[#123C3A]"
            />
          </div>

          <div className="rounded-xl border border-ivory-border bg-white p-4">
            <label htmlFor="sim-projects" className="flex justify-between text-xs font-semibold">
              <span>Verified Projects Shipped (6 mo)</span>
              <span className="font-mono text-petrol">{extraProjects} builds</span>
            </label>
            <input
              id="sim-projects"
              type="range"
              min={0}
              max={5}
              value={extraProjects}
              onChange={(e) => setExtraProjects(Number(e.target.value))}
              className="mt-2 w-full accent-[#F05A3A]"
            />
          </div>

          <div className="rounded-xl border border-ivory-border bg-white p-4">
            <label htmlFor="sim-quizzes" className="flex justify-between text-xs font-semibold">
              <span>Skill Quizzes Passed (6 mo)</span>
              <span className="font-mono text-petrol">{extraQuizzes} quizzes</span>
            </label>
            <input
              id="sim-quizzes"
              type="range"
              min={0}
              max={6}
              value={extraQuizzes}
              onChange={(e) => setExtraQuizzes(Number(e.target.value))}
              className="mt-2 w-full accent-[#E8B44A]"
            />
          </div>
        </div>

        <div className="lg:col-span-8">
          {sim && (
            <div role="img" aria-label="6-month Career Pulse simulation line chart" className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sim.timeline}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E3DBD0" />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#59625F" }} />
                  <YAxis domain={[30, 100]} tick={{ fontSize: 11, fill: "#59625F" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line
                    type="monotone"
                    dataKey="baseline_pulse"
                    name="Current Pace"
                    stroke="#9BAE91"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                  />
                  <Line
                    type="monotone"
                    dataKey="simulated_pulse"
                    name="Simulated Sprint"
                    stroke="#F05A3A"
                    strokeWidth={3}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {sim && (
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {sim.opportunity_unlocks.slice(0, 3).map((u) => (
                <div key={u.id} className="rounded-lg border border-ivory-border bg-white p-3 text-xs">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-semibold">{u.title}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-[11px] text-charcoal-muted">Now: {u.current_match}%</span>
                    <Badge variant={u.unlock_week === 0 ? "sage" : "marigold"}>{u.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
