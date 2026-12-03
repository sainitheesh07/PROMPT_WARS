import json
from typing import Any, Dict, List

from app.services.ai_provider import ai_provider
from app.services.catalog import CAREER_ROLES, OPPORTUNITIES_CATALOG, ROLE_BY_ID
from app.services.scoring_engine import compute_career_pulse, score_opportunity_match


def build_agent_response(ctx: Dict[str, Any], user_message: str) -> Dict[str, Any]:
    """Generate a context-aware AI Career Agent response with 1-click actions."""
    user = ctx["user"]
    profile = ctx["profile"]
    skills = ctx["skills"]
    milestones = ctx["milestones"]
    projects = ctx["projects"]
    pulse = compute_career_pulse(ctx)

    target_role_id = profile.get("target_role_id") or "backend-distributed"
    role = ROLE_BY_ID.get(target_role_id, CAREER_ROLES[0])
    gaps = sorted(pulse["skill_gaps"], key=lambda g: g["gap"], reverse=True)
    top_gap = gaps[0] if gaps and gaps[0]["gap"] > 0 else None
    second_gap = gaps[1] if len(gaps) > 1 and gaps[1]["gap"] > 0 else None

    pending_ms = [m for m in milestones if m["status"] != "completed"]
    completed_ms = [m for m in milestones if m["status"] == "completed"]
    verified_skills = [s["skill_name"] for s in skills if s.get("verified")]
    job_matches = sorted(
        [
            {"opp": o, "match": score_opportunity_match(ctx, o)}
            for o in OPPORTUNITIES_CATALOG
            if o.get("is_job")
        ],
        key=lambda x: x["match"]["match_score"],
        reverse=True,
    )
    top_job = job_matches[0] if job_matches else None

    # Build grounded prompt for live LLM if configured
    context_summary = {
        "student": {
            "name": user.get("full_name"),
            "semester": profile.get("semester"),
            "cgpa": profile.get("cgpa"),
            "target_role": role["title"],
            "hours_per_week": profile.get("hours_per_week"),
        },
        "career_pulse": {
            "overall": pulse["overall_score"],
            "dimensions": {d["label"]: d["score"] for d in pulse["dimensions"]},
            "next_best_move": pulse["next_best_move"],
        },
        "top_skill_gaps": [
            {"skill": g["skill_name"], "current": g["current"], "target": g["target"], "gap": g["gap"]}
            for g in gaps[:4]
        ],
        "verified_skills": verified_skills,
        "projects": [
            {"title": p["title"], "status": p["status"], "ai_score": p.get("ai_score"), "github": bool(p.get("github_url"))}
            for p in projects
        ],
        "pending_milestones": [{"week": m["week_number"], "title": m["title"]} for m in pending_ms[:4]],
        "top_job_match": {
            "title": top_job["opp"]["title"],
            "match_score": top_job["match"]["match_score"],
            "missing": [m["skill"] for m in top_job["match"]["missing_skills"]],
        } if top_job else None,
    }

    system_prompt = (
        "You are CareerOS AI Career Agent, a concise, data-driven principal engineering mentor for a B.Tech student. "
        "Always ground every answer in the student's actual JSON state below: cite exact Career Pulse scores, skill percentages, "
        "project names, and pending milestones. Never give generic advice. Keep responses structured with crisp markdown bullets "
        "and explain *why* each recommendation matters.\n\nSTUDENT_STATE:\n" + json.dumps(context_summary)
    )

    llm_res = ai_provider.generate_text(system_prompt, user_message, temperature=0.35)
    suggested_actions = _derive_actions(user_message, pulse, top_gap, pending_ms, role)

    if llm_res["ok"]:
        return {
            "content": llm_res["text"],
            "provider_status": llm_res["status"],
            "metadata": {
                "pulse_at_reply": pulse["overall_score"],
                "referenced_role": role["title"],
                "suggested_actions": suggested_actions,
            },
        }

    # Deterministic Contextual Intelligence Engine (zero generic fluff)
    q = user_message.lower()
    content = _deterministic_answer(q, user, profile, role, pulse, gaps, top_gap, second_gap, projects, pending_ms, completed_ms, verified_skills, top_job)
    return {
        "content": content,
        "provider_status": llm_res["status"],
        "metadata": {
            "pulse_at_reply": pulse["overall_score"],
            "referenced_role": role["title"],
            "suggested_actions": suggested_actions,
        },
    }


def _derive_actions(
    user_message: str,
    pulse: Dict[str, Any],
    top_gap: Any,
    pending_ms: List[Dict[str, Any]],
    role: Dict[str, Any],
) -> List[Dict[str, Any]]:
    actions = []
    q = user_message.lower()
    if top_gap and ("learn" in q or "skill" in q or "week" in q or "roadmap" in q or "stopping" in q):
        actions.append({
            "label": "Add '%s' Sprint to Roadmap" % top_gap["skill_name"],
            "type": "add_milestone",
            "payload": {
                "title": "Focused Sprint: Close %s Gap (%d%% -> %d%%)" % (top_gap["skill_name"], top_gap["current"], top_gap["target"]),
                "description": "Targeted hands-on drill + diagnostic quiz to eliminate your top %s blocker." % role["title"],
                "phase": "Core Build",
                "week_number": (pending_ms[0]["week_number"] if pending_ms else 1),
                "milestone_type": "skill",
                "skills_gained": [top_gap["skill_name"]],
                "estimated_hours": 6,
            },
        })
    actions.append({"label": pulse["next_best_move"]["cta_label"], "type": "navigate", "route": pulse["next_best_move"]["route"]})
    if "interview" in q or "job" in q or "ready" in q or "internship" in q:
        actions.append({"label": "Open Job Readiness & Mock Interview", "type": "navigate", "route": "/jobs"})
    elif "portfolio" in q or "resume" in q or "profile" in q:
        actions.append({"label": "Inspect Professional Identity", "type": "navigate", "route": "/profile"})
    return actions[:3]


def _deterministic_answer(
    q: str,
    user: Dict[str, Any],
    profile: Dict[str, Any],
    role: Dict[str, Any],
    pulse: Dict[str, Any],
    gaps: List[Dict[str, Any]],
    top_gap: Any,
    second_gap: Any,
    projects: List[Dict[str, Any]],
    pending_ms: List[Dict[str, Any]],
    completed_ms: List[Dict[str, Any]],
    verified_skills: List[str],
    top_job: Any,
) -> str:
    name = (user.get("full_name") or "Student").split()[0]
    overall = pulse["overall_score"]
    dims = {d["key"]: d["score"] for d in pulse["dimensions"]}

    if "stopping" in q or "internship" in q or "ready" in q or "job" in q:
        job_txt = ""
        if top_job:
            missing_names = [m["skill"] for m in top_job["match"]["missing_skills"]]
            job_txt = (
                "\n- **Closest Matched Role:** `%s` at **%.1f%% match** (%s)."
                % (
                    top_job["opp"]["title"],
                    top_job["match"]["match_score"],
                    ("missing: " + ", ".join(missing_names)) if missing_names else "all core skills covered",
                )
            )
        blocker_txt = (
            "**%s** (currently **%d%%** vs **%d%%** target, a **%d-point gap**)"
            % (top_gap["skill_name"], top_gap["current"], top_gap["target"], top_gap["gap"])
            if top_gap
            else "no major technical blockers—focus on interview conversion"
        )
        return (
            "### Internship Readiness Audit for %s\n"
            "Your Career Pulse is **%.1f/100** for **%s** (Job Eligibility sub-score: **%.1f%%**).\n\n"
            "- **Primary Blocker:** %s.%s\n"
            "- **Verified Proof-of-Work:** %d project(s) logged, verified skills: %s.\n"
            "- **Why This Matters:** Hiring filters weigh applied systems proof + verified fundamentals above coursework. Closing **%s** and running the project-grounded mock interview in **Job Readiness** is your fastest path to shortlists."
            % (
                name,
                overall,
                role["title"],
                dims.get("job_eligibility", 0),
                blocker_txt,
                job_txt,
                len(projects),
                ", ".join(verified_skills) if verified_skills else "none verified yet",
                top_gap["skill_name"] if top_gap else "mock interview drills",
            )
        )

    if "project" in q or "build" in q:
        rec = role["recommended_projects"][0] if role.get("recommended_projects") else None
        unscored = [p for p in projects if p.get("ai_score") is None]
        if unscored:
            p = unscored[0]
            done = sum(1 for m in p.get("milestones", []) if m.get("done"))
            tot = len(p.get("milestones", []))
            return (
                "### Project Intelligence Recommendation\n"
                "Before starting a new repo, finish & evaluate your active build **%s** (%d/%d milestones done).\n\n"
                "- **Target Gap Addressed:** %s\n"
                "- **Why First:** Submitting it to the AI Rubric Evaluator awards Verified Skill Badges and immediately raises your Project Strength (**%.1f/100**).\n"
                "- **Next Project After That:** %s (`%s`)."
                % (
                    p["title"],
                    done,
                    tot,
                    top_gap["skill_name"] if top_gap else role["title"],
                    dims.get("project_strength", 0),
                    rec["title"] if rec else "Production Capstone",
                    ", ".join(rec["tech_stack"][:4]) if rec else "FastAPI, PostgreSQL",
                )
            )
        return (
            "### Recommended Build for %s\n"
            "To close **%s**, build **%s**.\n\n"
            "- **Stack:** `%s`\n"
            "- **Why This Project:** %s\n"
            "- **Expected Pulse Impact:** +8 to +10 points once evaluated with a public GitHub README."
            % (
                role["title"],
                top_gap["skill_name"] if top_gap else "role depth",
                rec["title"] if rec else "Production API Capstone",
                ", ".join(rec["tech_stack"]) if rec else "Python, FastAPI, PostgreSQL",
                rec["description"] if rec else "Proves end-to-end engineering rigor.",
            )
        )

    if "portfolio" in q or "resume" in q or "profile" in q or "linkedin" in q or "github" in q:
        missing_links = []
        if not profile.get("github_url"):
            missing_links.append("GitHub URL")
        if not profile.get("linkedin_url"):
            missing_links.append("LinkedIn URL")
        if not profile.get("headline"):
            missing_links.append("Role-targeted Headline")
        return (
            "### Professional Identity Diagnosis (Score: %.1f/100)\n"
            "Your Living Portfolio currently compiles **%d project(s)** and **%d verified skill(s)**.\n\n"
            "- **Missing Profile Signals:** %s\n"
            "- **Actionable Upgrade:** Lead every project bullet with measurable engineering telemetry (e.g., *'14x SQL query speedup on 250k rows'* or *'1,000 req/s atomic Redis rate limiter'*).\n"
            "- **Next Step:** Open **Professional Profile** to run the JD Matcher against your target internship description."
            % (
                dims.get("identity_strength", 0),
                len(projects),
                len(verified_skills),
                ", ".join(missing_links) if missing_links else "Core links present — focus on quantifying impact & adding verified badges",
            )
        )

    if "week" in q or "achieve" in q or "next" in q or "learn" in q:
        ms_lines = "\n".join(
            "- **Week %d:** %s (~%dh)" % (m["week_number"], m["title"], m["estimated_hours"])
            for m in pending_ms[:3]
        ) or "- All current roadmap milestones complete! Generate a new stretch sprint in **Roadmap**."
        return (
            "### This Week's Precision Execution Plan (%d hrs/week budget)\n"
            "Based on your **%.1f/100 Career Pulse** (%d/%d milestones done):\n\n"
            "%s\n\n"
            "- **Skill Focus:** Prioritize **%s**%s.\n"
            "- **Why This Sequence:** %s"
            % (
                int(profile.get("hours_per_week") or 12),
                overall,
                len(completed_ms),
                len(completed_ms) + len(pending_ms),
                ms_lines,
                top_gap["skill_name"] if top_gap else "System reliability & interview drills",
                (" followed by **%s**" % second_gap["skill_name"]) if second_gap else "",
                pulse["next_best_move"]["why_it_matters"],
            )
        )

    # Default comprehensive contextual brief
    return (
        "### Contextual CareerOS Brief for %s\n"
        "Target Track: **%s** | Career Pulse: **%.1f/100**\n\n"
        "- **Strengths:** Verified command in %s; %d/%d roadmap milestones completed.\n"
        "- **Top Bottleneck:** %s.\n"
        "- **Next Best Move:** %s — *%s*"
        % (
            name,
            role["title"],
            overall,
            ", ".join(verified_skills[:3]) if verified_skills else "core academics",
            len(completed_ms),
            len(completed_ms) + len(pending_ms),
            ("%s (%d%% vs %d%% target)" % (top_gap["skill_name"], top_gap["current"], top_gap["target"])) if top_gap else "None—ready for mock interviews",
            pulse["next_best_move"]["action_title"],
            pulse["next_best_move"]["expected_outcome"],
        )
    )
