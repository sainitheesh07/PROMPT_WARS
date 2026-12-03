import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bot,
  Briefcase,
  Compass,
  FolderGit2,
  GraduationCap,
  Map,
  Search,
  Settings,
  Sparkles,
  UserCheck,
} from "lucide-react";

const COMMANDS = [
  { label: "Career Dashboard & Pulse", hint: "Overview", route: "/dashboard", icon: Activity },
  { label: "Career Discovery Engine", hint: "Module 1", route: "/discover", icon: Compass },
  { label: "Personalized Career Roadmap", hint: "Module 2", route: "/roadmap", icon: Map },
  { label: "Learning Hub & Skill Quizzes", hint: "Module 3", route: "/learn", icon: GraduationCap },
  { label: "Project Workspace & AI Rubric", hint: "Module 4", route: "/projects", icon: FolderGit2 },
  { label: "Opportunity Explorer", hint: "Module 5", route: "/opportunities", icon: Sparkles },
  { label: "Professional Identity & Living Resume", hint: "Module 6", route: "/profile", icon: UserCheck },
  { label: "Job Readiness & Mock Interview", hint: "Module 7", route: "/jobs", icon: Briefcase },
  { label: "AI Career Agent Co-Pilot", hint: "Module 8", route: "/agent", icon: Bot },
  { label: "Progress Analytics", hint: "Telemetry", route: "/analytics", icon: BarChart3 },
  { label: "Settings & AI Provider", hint: "Workspace", route: "/settings", icon: Settings },
];

export const CommandPalette: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIndex(0);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMANDS;
    return COMMANDS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) {
        navigate(target.route);
        onClose();
      }
    }
  };

  const activeOptionId = filtered[activeIndex] ? `cmd-opt-${activeIndex}` : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Jump navigation"
      className="fixed inset-0 z-50 flex items-start justify-center bg-charcoal/40 px-4 pt-24 backdrop-blur-[2px]"
    >
      <button
        type="button"
        aria-label="Close quick jump modal"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-transparent"
      />
      <div
        role="document"
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-ivory-border bg-ivory-paper shadow-2xl"
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-ivory-border px-4 py-3">
          <Search className="h-4 w-4 text-charcoal-muted" aria-hidden="true" />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-listbox"
            aria-activedescendant={activeOptionId}
            aria-label="Search CareerOS modules"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any CareerOS module..."
            className="w-full bg-transparent text-sm text-charcoal placeholder:text-charcoal-muted focus:outline-none"
          />
          <kbd className="rounded border border-ivory-border bg-ivory px-1.5 py-0.5 font-mono text-[11px] text-charcoal-muted">
            ESC
          </kbd>
        </div>
        <div id="command-palette-listbox" role="listbox" aria-label="CareerOS modules" className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-charcoal-muted">
              No matching CareerOS modules.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.route}
                  id={`cmd-opt-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    navigate(item.route);
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition ${
                    isSelected ? "bg-ivory ring-1 ring-petrol/30" : "hover:bg-ivory"
                  }`}
                >
                  <span className="flex items-center gap-3 font-medium text-charcoal">
                    <Icon className="h-4 w-4 text-petrol" aria-hidden="true" />
                    {item.label}
                  </span>
                  <span className="font-mono text-xs text-charcoal-muted">{item.hint}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
