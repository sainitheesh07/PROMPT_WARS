import React, { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bot,
  Briefcase,
  Command,
  Compass,
  FolderGit2,
  GraduationCap,
  LogOut,
  Map,
  Menu,
  Settings,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { CommandPalette } from "./CommandPalette";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Career Dashboard", icon: Activity },
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/roadmap", label: "Roadmap", icon: Map },
  { to: "/learn", label: "Learning Hub", icon: GraduationCap },
  { to: "/projects", label: "Build & Showcase", icon: FolderGit2 },
  { to: "/opportunities", label: "Opportunities", icon: Sparkles },
  { to: "/profile", label: "Professional Identity", icon: UserCheck },
  { to: "/jobs", label: "Job Readiness", icon: Briefcase },
  { to: "/agent", label: "AI Career Agent", icon: Bot },
  { to: "/analytics", label: "Progress Analytics", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
];

export const Layout: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, actions, children }) => {
  const { user, profile, pulse, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-petrol text-ivory">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <button
          type="button"
          onClick={() => navigate("/dashboard")}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-vermilion font-serif text-lg font-bold text-white">
            C
          </div>
          <div>
            <div className="font-serif text-lg font-semibold leading-none tracking-tight">
              CareerOS
            </div>
            <div className="mt-1 text-[11px] uppercase tracking-widest text-ivory/80">
              Clarity Engine
            </div>
          </div>
        </button>
        <button
          type="button"
          aria-label="Close navigation menu"
          className="rounded p-1 text-ivory/80 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Career Pulse Mini Status */}
      {pulse && (
        <div className="mx-4 mt-4 rounded-xl border border-white/10 bg-petrol-dark/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-ivory/75">
            <span>Career Pulse</span>
            <span className="font-mono font-semibold text-marigold">
              {pulse.overall_score.toFixed(1)}/100
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Career Pulse overall readiness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pulse.overall_score)}
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10"
          >
            <div
              className="h-full rounded-full bg-marigold transition-all duration-500"
              style={{ width: `${Math.min(100, pulse.overall_score)}%` }}
            />
          </div>
          <div className="mt-2 truncate text-[11px] text-ivory/65">
            Goal: {pulse.target_role.title}
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav aria-label="Primary navigation" className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? "bg-white/15 text-white shadow-sm"
                    : "text-ivory/75 hover:bg-white/5 hover:text-white"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Footer User Pill */}
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-white">
              {user?.full_name}
            </div>
            <div className="truncate text-xs text-ivory/80">
              {profile?.degree ? `Sem ${profile.semester} · ${profile.degree.split(" ")[0]}` : user?.email}
            </div>
          </div>
          <button
            type="button"
            aria-label="Sign out"
            onClick={() => {
              logout();
              navigate("/");
            }}
            title="Sign out"
            className="rounded-lg p-2 text-ivory/80 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-ivory text-charcoal">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-petrol focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ivory"
      >
        Skip to main content
      </a>
      {/* Desktop Sidebar */}
      <aside aria-label="Workspace sidebar" className="no-print hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div role="dialog" aria-modal="true" aria-label="Navigation menu" className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-72">{SidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation menu"
            className="flex-1 bg-charcoal/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 border-b border-ivory-border bg-ivory/90 px-4 py-4 backdrop-blur-sm sm:px-8">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-ivory-border bg-ivory-paper p-2 text-charcoal lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <div>
                <h1 className="font-serif text-xl font-semibold text-charcoal sm:text-2xl">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-0.5 text-xs text-charcoal-muted sm:text-sm">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Open quick jump command palette"
                onClick={() => setPaletteOpen(true)}
                className="hidden items-center gap-2 rounded-lg border border-ivory-border bg-ivory-paper px-3 py-2 text-xs font-medium text-charcoal-muted transition hover:border-petrol/40 sm:inline-flex"
              >
                <Command className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Quick Jump</span>
                <kbd className="rounded bg-ivory px-1.5 py-0.5 font-mono text-[10px]">
                  Ctrl+K
                </kbd>
              </button>
              {actions}
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
};
