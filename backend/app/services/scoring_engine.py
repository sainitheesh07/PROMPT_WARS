import json
import re
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from app.services.catalog import CAREER_ROLES, LEARNING_RESOURCES, OPPORTUNITIES_CATALOG, ROLE_BY_ID

JOB_OPPORTUNITIES = tuple(o for o in OPPORTUNITIES_CATALOG if o.get("is_job"))


def utc_now() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.utcnow().isoformat() + "Z"


def _parse_json(raw: Optional[str], default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return default


def load_student_context(db, user_id: str) -> Dict[str, Any]:
    """Load a student's profile, skills, milestones, projects, quizzes, and activity."""
    user = db.execute(
        "SELECT id, email, username, full_name, is_demo, created_at FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()
    profile = db.execute("SELECT * FROM student_profiles WHERE user_id = ?", (user_id,)).fetchone()
    skills = [dict(r) for r in db.execute("SELECT * FROM user_skills WHERE user_id = ? ORDER BY proficiency DESC", (user_id,)).fetchall()]
    milestones = [
        dict(r)
        for r in db.execute(
            "SELECT * FROM roadmap_milestones WHERE user_id = ? ORDER BY week_number ASC",
            (user_id,),
        ).fetchall()
    ]
    projects = [dict(r) for r in db.execute("SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC", (user_id,)).fetchall()]
    quizzes = [dict(r) for r in db.execute("SELECT * FROM quiz_attempts WHERE user_id = ? ORDER BY created_at DESC", (user_id,)).fetchall()]
    learning = [dict(r) for r in db.execute("SELECT * FROM learning_progress WHERE user_id = ?", (user_id,)).fetchall()]
    bookmarks = [dict(r) for r in db.execute("SELECT * FROM opportunity_bookmarks WHERE user_id = ?", (user_id,)).fetchall()]
    interviews = [
        dict(r)
        for r in db.execute(
            "SELECT * FROM interview_sessions WHERE user_id = ? ORDER BY created_at DESC",
            (user_id,),
        ).fetchall()
    ]

    profile_dict = dict(profile) if profile else {}
    profile_dict["interests"] = _parse_json(profile_dict.get("interests_json"), [])
    profile_dict["career_personality"] = _parse_json(profile_dict.get("career_personality_json"), {})

    for m in milestones:
        m["prerequisites"] = _parse_json(m.get("prerequisites_json"), [])
        m["skills_gained"] = _parse_json(m.get("skills_gained_json"), [])
    for p in projects:
        p["tech_stack"] = _parse_json(p.get("tech_stack_json"), [])
        p["milestones"] = _parse_json(p.get("milestones_json"), [])
        p["ai_feedback"] = _parse_json(p.get("ai_feedback_json"), None)
        p["verified_badges"] = _parse_json(p.get("verified_badges_json"), [])

    return {
        "user": dict(user) if user else {},
        "profile": profile_dict,
        "skills": skills,
        "milestones": milestones,
        "projects": projects,
        "quizzes": quizzes,
        "learning": learning,
        "bookmarks": bookmarks,
        "interviews": interviews,
    }


def compute_skill_coverage(skills: List[Dict[str, Any]], role_id: str) -> Tuple[float, List[Dict[str, Any]]]:
    """Compute weighted skill coverage percentage and gap list for a target role."""
    role = ROLE_BY_ID.get(role_id, CAREER_ROLES[0])
    skill_map = {s["skill_name"].lower(): s for s in skills}
    total_weight = 0.0
    weighted_sum = 0.0
    gap_details = []

    for req in role["required_skills"]:
        name = req["name"]
        target = req["target"]
        weight = req["weight"]
        matched = skill_map.get(name.lower())
        if not matched:
            # Partial fuzzy match on base tokens
            for k, val in skill_map.items():
                if k in name.lower() or name.lower() in k:
                    matched = val
                    break
        current = int(matched["proficiency"]) if matched else 0
        verified = bool(matched["verified"]) if matched else False
        ratio = min(1.0, float(current) / float(max(target, 1)))
        # Verified skills earn full credit; unverified self-assessed cap slightly below 1.0 unless project/quiz verified
        effective_ratio = ratio if verified else ratio * 0.92
        weighted_sum += effective_ratio * weight
        total_weight += weight
        gap_details.append(
            {
                "skill_name": name,
                "category": req["category"],
                "current": current,
                "target": target,
                "gap": max(0, target - current),
                "verified": verified,
                "status": "mastered" if current >= target else ("developing" if current >= target * 0.55 else "gap"),
            }
        )

    score = (weighted_sum / total_weight * 100.0) if total_weight > 0 else 0.0
    return round(score, 1), gap_details


def compute_career_pulse(ctx: Dict[str, Any]) -> Dict[str, Any]:
    """Calculate the 5-dimension weighted Career Pulse readiness score (0-100)."""
    profile = ctx["profile"]
    skills = ctx["skills"]
    milestones = ctx["milestones"]
    projects = ctx["projects"]
    quizzes = ctx["quizzes"]
    learning = ctx["learning"]
    bookmarks = ctx["bookmarks"]

    target_role_id = profile.get("target_role_id") or "backend-distributed"
    role = ROLE_BY_ID.get(target_role_id, CAREER_ROLES[0])

    # 1. Technical Skill Coverage (25%)
    skill_cov, skill_gaps = compute_skill_coverage(skills, target_role_id)

    # 2. Project Portfolio Strength (25%)
    if projects:
        completed_projects = [p for p in projects if p["status"] == "completed"]
        scored_projects = [p["ai_score"] for p in projects if p.get("ai_score") is not None]
        avg_eval = sum(scored_projects) / float(len(scored_projects)) if scored_projects else 55.0
        github_bonus = 10.0 if any(p.get("github_url") for p in projects) else 0.0
        milestone_ratios = []
        for p in projects:
            ms = p.get("milestones") or []
            if ms:
                done = sum(1 for m in ms if m.get("done"))
                milestone_ratios.append(done / float(len(ms)))
        avg_ms_ratio = (sum(milestone_ratios) / float(len(milestone_ratios))) if milestone_ratios else 0.4
        project_score = min(
            100.0,
            (len(completed_projects) * 28.0) + (len(projects) * 10.0) + (avg_eval * 0.35) + (avg_ms_ratio * 15.0) + github_bonus,
        )
    else:
        project_score = 10.0

    # 3. Learning Consistency (20%)
    total_ms = len(milestones)
    completed_ms = sum(1 for m in milestones if m["status"] == "completed")
    in_prog_ms = sum(1 for m in milestones if m["status"] == "in_progress")
    roadmap_pct = ((completed_ms + 0.35 * in_prog_ms) / float(total_ms) * 100.0) if total_ms > 0 else 0.0
    passed_quizzes = sum(1 for q in quizzes if q.get("passed"))
    completed_resources = sum(1 for l in learning if l.get("status") == "completed")
    streak_days = int(profile.get("streak_days") or 1)
    learning_score = min(
        100.0,
        roadmap_pct * 0.55 + min(30.0, passed_quizzes * 12.0 + completed_resources * 6.0) + min(15.0, streak_days * 2.5),
    )

    # 4. Professional Identity Strength (15%)
    identity_pts = 0.0
    if profile.get("headline"):
        identity_pts += 18.0
    if profile.get("bio") and len(profile.get("bio", "")) >= 40:
        identity_pts += 20.0
    if profile.get("github_url"):
        identity_pts += 22.0
    if profile.get("linkedin_url"):
        identity_pts += 20.0
    verified_badges_count = sum(len(p.get("verified_badges") or []) for p in projects)
    identity_pts += min(20.0, verified_badges_count * 7.0 + (10.0 if profile.get("onboarding_completed") else 0.0))
    identity_score = min(100.0, identity_pts)

    # 5. Job Eligibility Progress (15%)
    best_job_match = 0.0
    for opp in JOB_OPPORTUNITIES:
        m = score_opportunity_match(ctx, opp)
        if m["match_score"] > best_job_match:
            best_job_match = m["match_score"]
    applied_or_saved = len(bookmarks)
    interviews_done = len(ctx.get("interviews") or [])
    job_score = min(100.0, best_job_match * 0.72 + min(18.0, applied_or_saved * 4.5) + min(15.0, interviews_done * 7.5))

    overall = round(
        skill_cov * 0.25
        + project_score * 0.25
        + learning_score * 0.20
        + identity_score * 0.15
        + job_score * 0.15,
        1,
    )

    return {
        "overall_score": overall,
        "target_role": {"id": role["id"], "title": role["title"], "category": role["category"]},
        "dimensions": [
            {
                "key": "skill_coverage",
                "label": "Technical Skill Coverage",
                "score": round(skill_cov, 1),
                "weight": "25%",
                "explanation": "Weighted match of your verified and current skills against %s requirements." % role["title"],
            },
            {
                "key": "project_strength",
                "label": "Project Portfolio Strength",
                "score": round(project_score, 1),
                "weight": "25%",
                "explanation": "Based on %d active/completed builds, milestone completion, GitHub links, and rubric scores." % len(projects),
            },
            {
                "key": "learning_consistency",
                "label": "Learning Consistency",
                "score": round(learning_score, 1),
                "weight": "20%",
                "explanation": "Driven by %d/%d roadmap milestones done, %d passed skill quizzes, and %d-day streak." % (completed_ms, total_ms, passed_quizzes, streak_days),
            },
            {
                "key": "identity_strength",
                "label": "Professional Identity Strength",
                "score": round(identity_score, 1),
                "weight": "15%",
                "explanation": "Measures bio, headline, GitHub/LinkedIn links, and %d verified proof-of-work badges." % verified_badges_count,
            },
            {
                "key": "job_eligibility",
                "label": "Job Eligibility Progress",
                "score": round(job_score, 1),
                "weight": "15%",
                "explanation": "Reflects your top role eligibility match (%.0f%%) and active opportunity pipeline (%d tracked)." % (best_job_match, applied_or_saved),
            },
        ],
        "skill_gaps": skill_gaps,
        "next_best_move": compute_next_best_move(ctx, skill_gaps, role),
    }


def compute_next_best_move(ctx: Dict[str, Any], skill_gaps: List[Dict[str, Any]], role: Dict[str, Any]) -> Dict[str, Any]:
    """Identify the highest-impact next action to unblock the student's readiness."""
    projects = ctx["projects"]
    milestones = ctx["milestones"]
    profile = ctx["profile"]
    skills = ctx["skills"]

    mastered = [s["skill_name"] for s in skill_gaps if s["status"] == "mastered"]
    biggest_gaps = sorted([s for s in skill_gaps if s["gap"] > 0], key=lambda x: x["gap"], reverse=True)
    unscored_projects = [p for p in projects if p.get("ai_score") is None]
    pending_ms = [m for m in milestones if m["status"] != "completed"]

    if not profile.get("onboarding_completed"):
        return {
            "action_title": "Complete your Career Diagnostic & Onboarding",
            "reason": "CareerOS needs your semester, existing skills, and work-style preferences to calibrate your Career Pulse.",
            "why_it_matters": "Unlocks accurate role compatibility rankings and a semester-aware roadmap.",
            "expected_outcome": "Instant compatibility map + tailored 12-week execution roadmap",
            "route": "/discover",
            "cta_label": "Run Career Discovery",
            "impact_points": "+15 Career Pulse potential",
        }

    if unscored_projects:
        proj = unscored_projects[0]
        return {
            "action_title": "Submit '%s' for AI Rubric Verification" % proj["title"],
            "reason": "You already have an active project in your workspace that hasn't been evaluated for verified badges yet.",
            "why_it_matters": "Verified project badges directly raise both Project Strength (25%) and Job Eligibility (15%).",
            "expected_outcome": "Earn verified skill badges and boost Career Pulse by ~6–9 points",
            "route": "/projects",
            "cta_label": "Evaluate Project",
            "impact_points": "+8 pts estimated",
        }

    if biggest_gaps:
        top_gap = biggest_gaps[0]
        mastered_text = ("You already have solid footing in %s. " % ", ".join(mastered[:2])) if mastered else ""
        # Suggest building or verifying top gap
        if len(projects) < 2:
            rec_proj = role["recommended_projects"][0] if role.get("recommended_projects") else None
            proj_name = rec_proj["title"] if rec_proj else ("%s Capstone" % top_gap["skill_name"])
            return {
                "action_title": "Close your %s gap (%d%% -> %d%%) by building '%s'" % (top_gap["skill_name"], top_gap["current"], top_gap["target"], proj_name),
                "reason": "%sYour largest role-blocking gap for %s is %s (missing %d points)." % (mastered_text, role["title"], top_gap["skill_name"], top_gap["gap"]),
                "why_it_matters": "Hiring managers screen for applied proof-of-work in %s before shortlisting." % top_gap["skill_name"],
                "expected_outcome": "Closes %s gap and unlocks matching backend/AI internships." % top_gap["skill_name"],
                "route": "/projects",
                "cta_label": "Launch Recommended Build",
                "impact_points": "+9 pts estimated",
            }
        return {
            "action_title": "Verify '%s' via Skill Quiz or Learning Track" % top_gap["skill_name"],
            "reason": "%s%s is currently at %d%% vs the %d%% benchmark for %s." % (mastered_text, top_gap["skill_name"], top_gap["current"], top_gap["target"], role["title"]),
            "why_it_matters": "Verified skills receive full weight in Career Pulse and internship eligibility checks.",
            "expected_outcome": "Increases Technical Skill Coverage and strengthens internship match scores.",
            "route": "/learn",
            "cta_label": "Open Learning Hub",
            "impact_points": "+5 pts estimated",
        }

    if pending_ms:
        ms = pending_ms[0]
        return {
            "action_title": "Complete Week %d Milestone: %s" % (ms["week_number"], ms["title"]),
            "reason": "Your core skills are strong; finishing your next scheduled milestone keeps momentum steady.",
            "why_it_matters": "Consistent milestone execution compounds into job-ready portfolio depth.",
            "expected_outcome": "Advances Roadmap completion & Learning Consistency.",
            "route": "/roadmap",
            "cta_label": "Open Roadmap",
            "impact_points": "+4 pts estimated",
        }

    if not profile.get("github_url") or not profile.get("linkedin_url"):
        return {
            "action_title": "Complete your GitHub & LinkedIn links in Professional Identity",
            "reason": "Your technical work is strong, but recruiters need clickable proof-of-work links.",
            "why_it_matters": "Boosts Professional Identity Strength (15% of Career Pulse) and Living Resume quality.",
            "expected_outcome": "Ready-to-share Living Portfolio & improved recruiter readiness.",
            "route": "/profile",
            "cta_label": "Polish Identity",
            "impact_points": "+6 pts estimated",
        }

    return {
        "action_title": "Run Mock Technical Interview & Apply to Top Matched Roles",
        "reason": "Your core skills and portfolio meet benchmark thresholds for %s." % role["title"],
        "why_it_matters": "Converting readiness into real interviews and tailored applications is the final step.",
        "expected_outcome": "Tailored pitches and interview confidence for shortlisted roles.",
        "route": "/jobs",
        "cta_label": "Enter Job Readiness",
        "impact_points": "Job-ready stage",
    }


def score_career_discovery(skills: List[Dict[str, Any]], answers: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Rank all career roles by skill overlap, interests, work style, and comfort levels."""
    interests = set(i.lower().strip() for i in answers.get("interests", []))
    work_style = answers.get("preferred_work_style", "building_systems")
    math_comfort = int(answers.get("math_comfort", 3))
    coding_comfort = int(answers.get("coding_comfort", 3))
    design_comfort = int(answers.get("design_comfort", 3))
    problem_domain = answers.get("problem_domain", "backend_scale")

    results = []
    for role in CAREER_ROLES:
        skill_cov, gaps = compute_skill_coverage(skills, role["id"])
        role_tags = set(role["interest_tags"])
        overlap = interests.intersection(role_tags)
        interest_score = (len(overlap) / float(max(len(interests), 1)) * 100.0) if interests else 50.0
        interest_score = min(100.0, interest_score + (15.0 if problem_domain.split("_")[0] in role_tags else 0.0))

        style_bonus = 88.0 if work_style in role["work_styles"] else 56.0
        aptitude_score = 70.0
        if role["id"] in ("ai-ml-infra", "data-eng"):
            aptitude_score = (math_comfort * 12.0 + coding_comfort * 8.0)
        elif role["id"] == "fullstack-product":
            aptitude_score = (design_comfort * 10.0 + coding_comfort * 10.0)
        else:
            aptitude_score = (coding_comfort * 14.0 + math_comfort * 6.0)
        aptitude_score = min(100.0, aptitude_score)

        compat = round(skill_cov * 0.42 + interest_score * 0.30 + style_bonus * 0.14 + aptitude_score * 0.14, 1)

        strong_skills = [g["skill_name"] for g in gaps if g["current"] >= 60]
        missing_skills = [g["skill_name"] for g in gaps if g["gap"] > 0]
        reasons = []
        if overlap:
            reasons.append("Aligns directly with your stated interests in %s." % ", ".join(sorted(list(overlap))[:3]))
        if strong_skills:
            reasons.append("You already carry transferable foundation in %s." % ", ".join(strong_skills[:3]))
        if work_style in role["work_styles"]:
            reasons.append("Matches your preference for %s." % work_style.replace("_", " "))
        if not reasons:
            reasons.append("Strong growth trajectory for your academic background with clear milestone progression.")

        results.append(
            {
                "role_id": role["id"],
                "title": role["title"],
                "category": role["category"],
                "tagline": role["tagline"],
                "compatibility_score": compat,
                "skill_coverage": skill_cov,
                "demand_level": role["demand_level"],
                "growth_outlook": role["growth_outlook"],
                "typical_entry_comp": role["typical_entry_comp"],
                "day_in_life": role["day_in_life"],
                "why_it_fits": " ".join(reasons),
                "strong_skills": strong_skills,
                "missing_skills": missing_skills,
                "skill_gaps": gaps,
            }
        )

    results.sort(key=lambda r: r["compatibility_score"], reverse=True)
    return results


def generate_adaptive_roadmap(
    role_id: str,
    skills: List[Dict[str, Any]],
    timeline_weeks: int = 12,
    hours_per_week: int = 12,
) -> List[Dict[str, Any]]:
    """Generate a phased, timeline-aware roadmap closing the student's biggest role gaps."""
    role = ROLE_BY_ID.get(role_id, CAREER_ROLES[0])
    _, gaps = compute_skill_coverage(skills, role_id)

    milestones = []
    week = 1
    step_span = max(1, timeline_weeks // 6)

    # Phase 1: Foundation (prioritize largest gaps)
    ordered_gaps = sorted(gaps, key=lambda g: g["gap"], reverse=True)
    for idx, g in enumerate(ordered_gaps[:3]):
        if g["gap"] <= 5 and idx > 0:
            continue
        milestones.append(
            {
                "id": str(uuid.uuid4()),
                "role_id": role["id"],
                "phase": "Foundation",
                "week_number": min(timeline_weeks, week),
                "title": "Master Core %s Fundamentals" % g["skill_name"],
                "description": "Close your %d-point gap in %s (currently %d%% -> target %d%%) through structured practice and diagnostic verification."
                % (g["gap"], g["skill_name"], g["current"], g["target"]),
                "milestone_type": "skill",
                "prerequisites": ["Basic programming fluency"] if idx == 0 else [ordered_gaps[idx - 1]["skill_name"]],
                "skills_gained": [g["skill_name"]],
                "estimated_hours": max(6, min(hours_per_week, 10)),
                "status": "pending",
            }
        )
        week += step_span

    # Phase 2: Verification Quiz
    primary_skill = ordered_gaps[0]["skill_name"] if ordered_gaps else role["required_skills"][0]["name"]
    milestones.append(
        {
            "id": str(uuid.uuid4()),
            "role_id": role["id"],
            "phase": "Core Build",
            "week_number": min(timeline_weeks, week),
            "title": "Pass Skill Verification Quiz: %s" % primary_skill,
            "description": "Validate conceptual and applied command in the Learning Hub to earn a verified skill check.",
            "milestone_type": "assessment",
            "prerequisites": ["Master Core %s Fundamentals" % primary_skill],
            "skills_gained": [primary_skill],
            "estimated_hours": 3,
            "status": "pending",
        }
    )
    week += max(1, step_span // 2)

    # Phase 3: Recommended Real-World Projects
    for p_idx, proj in enumerate(role.get("recommended_projects", [])[:2]):
        milestones.append(
            {
                "id": str(uuid.uuid4()),
                "role_id": role["id"],
                "phase": "Core Build" if p_idx == 0 else "Production & Scale",
                "week_number": min(timeline_weeks, week),
                "title": "Build & Verify: %s" % proj["title"],
                "description": proj["description"],
                "milestone_type": "project",
                "prerequisites": [primary_skill],
                "skills_gained": proj["tech_stack"][:3],
                "estimated_hours": max(10, hours_per_week),
                "status": "pending",
            }
        )
        week += max(2, step_span)

    # Phase 4: Professional Identity & Job Readiness
    milestones.append(
        {
            "id": str(uuid.uuid4()),
            "role_id": role["id"],
            "phase": "Job Ready",
            "week_number": min(timeline_weeks, max(week, timeline_weeks - 1)),
            "title": "Publish Living Portfolio & Pass Mock Technical Interview",
            "description": "Compile verified projects into your Living Resume, tune LinkedIn/GitHub gaps, and complete 3 technical + STAR interview drills.",
            "milestone_type": "career",
            "prerequisites": ["Build & Verify project"],
            "skills_gained": ["Technical Communication"],
            "estimated_hours": 6,
            "status": "pending",
        }
    )

    return milestones


def insert_roadmap_milestones(db, user_id: str, milestones: List[Dict[str, Any]]) -> None:
    """Batch-insert generated roadmap milestones for a user."""
    if not milestones:
        return
    rows = [
        (
            m["id"],
            user_id,
            m["role_id"],
            m["phase"],
            m["week_number"],
            m["title"],
            m["description"],
            m["milestone_type"],
            json.dumps(m.get("prerequisites", [])),
            json.dumps(m.get("skills_gained", [])),
            m["estimated_hours"],
            m["status"],
        )
        for m in milestones
    ]
    db.executemany(
        """INSERT INTO roadmap_milestones (
            id, user_id, role_id, phase, week_number, title, description,
            milestone_type, prerequisites_json, skills_gained_json, estimated_hours, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        rows,
    )


def evaluate_project_rubric(project: Dict[str, Any], target_role_id: str) -> Dict[str, Any]:
    """Score a project on completeness, role relevance, and technical complexity."""
    role = ROLE_BY_ID.get(target_role_id, CAREER_ROLES[0])
    role_skills = set(r["name"].lower() for r in role["required_skills"])
    stack = [s.lower() for s in project.get("tech_stack", [])]
    milestones = project.get("milestones", [])
    done_ms = sum(1 for m in milestones if m.get("done"))
    total_ms = len(milestones)

    # 1. Completeness (0..35)
    ms_ratio = (done_ms / float(total_ms)) if total_ms > 0 else (1.0 if project.get("status") == "completed" else 0.5)
    has_github = bool(project.get("github_url", "").strip())
    has_desc = len(project.get("description", "").strip()) >= 60
    completeness = round(ms_ratio * 22 + (8 if has_github else 2) + (5 if has_desc else 2))

    # 2. Role Relevance (0..35)
    overlap_count = 0
    matched_badges = []
    for req in role["required_skills"]:
        req_lower = req["name"].lower()
        if any(s in req_lower or req_lower in s for s in stack) or any(s in project.get("description", "").lower() for s in req_lower.split()):
            overlap_count += 1
            matched_badges.append(req["name"])
    relevance = min(35, 14 + overlap_count * 6)

    # 3. Technical Complexity (0..30)
    diff = project.get("difficulty", "Intermediate")
    diff_base = {"Beginner": 14, "Intermediate": 21, "Advanced": 27}.get(diff, 18)
    stack_bonus = min(3, max(0, len(stack) - 2))
    complexity = min(30, diff_base + stack_bonus)

    total_score = min(100, completeness + relevance + complexity)

    strengths = []
    if has_github:
        strengths.append("Public GitHub repository attached for code inspection.")
    if ms_ratio >= 0.75:
        strengths.append("Strong execution discipline (%d/%d engineering milestones completed)." % (done_ms, total_ms or 1))
    if overlap_count >= 2:
        strengths.append("Directly demonstrates %s skills (%s)." % (role["title"], ", ".join(matched_badges[:3])))

    improvements = []
    if not has_github:
        improvements.append("Attach a GitHub repository URL with architecture diagram and benchmark metrics in README.")
    if total_ms > 0 and done_ms < total_ms:
        improvements.append("Finish the remaining %d project milestone(s) to unlock maximum completeness credit." % (total_ms - done_ms))
    if not project.get("live_url"):
        improvements.append("Add a live demo or reproducible Docker/Swagger endpoint link.")
    if not improvements:
        improvements.append("Add load/unit test coverage badges and quantify p95 latency or accuracy gains in your summary.")

    if not matched_badges and stack:
        matched_badges = project.get("tech_stack", [])[:2]

    return {
        "score": total_score,
        "rubric": {
            "completeness": completeness,
            "relevance": relevance,
            "technical_complexity": complexity,
        },
        "strengths": strengths,
        "improvements": improvements,
        "verified_badges": matched_badges[:4] if total_score >= 65 else matched_badges[:2],
        "summary": "Evaluated against %s production engineering rubric: %d/100." % (role["title"], total_score),
    }


def score_opportunity_match(ctx: Dict[str, Any], opp: Dict[str, Any]) -> Dict[str, Any]:
    """Compute student eligibility and skill-match score for an opportunity."""
    profile = ctx["profile"]
    skills = ctx["skills"]
    projects = ctx["projects"]
    skill_map = ctx.get("_skill_map")
    if skill_map is None:
        skill_map = {s["skill_name"].lower(): s for s in skills}
        ctx["_skill_map"] = skill_map
    project_bonus = ctx.get("_project_bonus")
    if project_bonus is None:
        project_bonus = min(10.0, sum(5.0 for p in projects if p.get("ai_score") and p["ai_score"] >= 70))
        ctx["_project_bonus"] = project_bonus

    req_skills = opp.get("required_skills", [])
    matched = []
    missing = []
    verified_hits = 0
    skill_points = 0.0

    for req in req_skills:
        found = skill_map.get(req.lower())
        if not found:
            for k, v in skill_map.items():
                if k in req.lower() or req.lower() in k:
                    found = v
                    break
        if found and found["proficiency"] >= 55:
            matched.append({"skill": req, "proficiency": found["proficiency"], "verified": bool(found["verified"])})
            skill_points += 1.0 if found["verified"] else 0.85
            if found["verified"]:
                verified_hits += 1
        else:
            missing.append({"skill": req, "current": found["proficiency"] if found else 0})

    skill_ratio = (skill_points / float(len(req_skills))) if req_skills else 0.8
    role_bonus = 10.0 if profile.get("target_role_id") in opp.get("target_roles", []) else 0.0

    sem = int(profile.get("semester") or 1)
    cgpa = float(profile.get("cgpa") or 0.0)
    eligible = sem >= int(opp.get("min_semester") or 1) and cgpa >= float(opp.get("min_cgpa") or 0.0)

    raw_score = min(99.0, skill_ratio * 80.0 + role_bonus + project_bonus)
    if not eligible:
        raw_score = min(raw_score, 62.0)

    eligibility_notes = []
    if sem < int(opp.get("min_semester") or 1):
        eligibility_notes.append("Requires Semester %d+ (you are in Semester %d)." % (opp["min_semester"], sem))
    if cgpa < float(opp.get("min_cgpa") or 0.0):
        eligibility_notes.append("Requires CGPA >= %.1f (current: %.2f)." % (opp["min_cgpa"], cgpa))

    if eligible and not missing:
        fit_summary = "Strong match: all required skills covered (%d verified) and academic criteria met." % verified_hits
    elif eligible:
        fit_summary = "Eligible candidate. Closing %s will raise your shortlisting odds significantly." % ", ".join(m["skill"] for m in missing[:2])
    else:
        fit_summary = " ".join(eligibility_notes) + " Prepare target skills now for upcoming cycle."

    return {
        "match_score": round(raw_score, 1),
        "eligible": eligible,
        "eligibility_notes": eligibility_notes,
        "matched_skills": matched,
        "missing_skills": missing,
        "fit_summary": fit_summary,
    }


def generate_tailored_pitch(ctx: Dict[str, Any], opp: Dict[str, Any], match_info: Dict[str, Any]) -> str:
    """Draft a personalized application note grounded in verified skills and projects."""
    user = ctx["user"]
    profile = ctx["profile"]
    projects = ctx["projects"]
    verified_proj = next((p for p in projects if p.get("ai_score")), projects[0] if projects else None)
    matched_names = [m["skill"] for m in match_info.get("matched_skills", [])][:3]

    proj_sentence = ""
    if verified_proj:
        score_txt = (" (verified %d/100)" % verified_proj["ai_score"]) if verified_proj.get("ai_score") else ""
        proj_sentence = "Recently, I engineered %s using %s%s. " % (
            verified_proj["title"],
            ", ".join(verified_proj.get("tech_stack", [])[:3]),
            score_txt,
        )

    return (
        "Hi %s Team — I'm %s, a Semester %s %s student at %s. "
        "I'm excited about %s because my verified strengths in %s align directly with your stack. "
        "%sI'd welcome the chance to contribute reliable engineering work from week one."
    ) % (
        opp["organization"],
        user.get("full_name", "Student"),
        profile.get("semester", 6),
        profile.get("degree", "B.Tech CSE"),
        profile.get("college") or "my engineering university",
        opp["title"],
        ", ".join(matched_names) if matched_names else "software engineering fundamentals",
        proj_sentence,
    )


def match_resume_to_jd(ctx: Dict[str, Any], jd_text: str) -> Dict[str, Any]:
    """Compare a student's verified profile against a pasted job description."""
    jd_lower = jd_text.lower()
    skills = ctx["skills"]
    projects = ctx["projects"]

    # Extract meaningful tech terms from JD
    known_keywords = [
        "python", "java", "go", "typescript", "javascript", "react", "fastapi", "django", "spring",
        "sql", "postgresql", "mysql", "redis", "docker", "kubernetes", "aws", "linux", "git",
        "rest", "api", "microservices", "system design", "caching", "dsa", "algorithms",
        "machine learning", "llm", "rag", "pytorch", "pandas", "etl", "testing", "pytest", "ci/cd",
    ]
    jd_keywords = [kw for kw in known_keywords if re.search(r"\b" + re.escape(kw) + r"\b", jd_lower)]
    if not jd_keywords:
        jd_keywords = ["python", "sql", "rest api", "git"]

    user_corpus = " ".join(
        [s["skill_name"].lower() for s in skills]
        + [p["title"].lower() + " " + p["description"].lower() + " " + " ".join(t.lower() for t in p.get("tech_stack", [])) for p in projects]
        + [ctx["profile"].get("bio", "").lower()]
    )

    matched = [kw for kw in jd_keywords if kw in user_corpus]
    missing = [kw for kw in jd_keywords if kw not in user_corpus]
    score = round((len(matched) / float(max(len(jd_keywords), 1))) * 100.0, 1)

    suggestions = []
    if missing:
        suggestions.append("Highlight or build proof-of-work covering: %s." % ", ".join(missing[:4]))
    if not any(p.get("github_url") for p in projects):
        suggestions.append("Add public GitHub links to your featured projects before submitting.")
    suggestions.append("Quantify impact in project bullets (latency reduced, query speedup, test coverage).")

    return {
        "match_score": score,
        "jd_keywords_detected": jd_keywords,
        "matched_keywords": matched,
        "missing_keywords": missing,
        "suggestions": suggestions,
    }


def simulate_six_month_career(
    ctx: Dict[str, Any],
    hours_per_week: int,
    extra_projects: int,
    extra_quizzes: int,
    target_role_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Project 24-week Career Pulse trajectory & exact internship unlock milestones."""
    role_id = target_role_id or ctx["profile"].get("target_role_id") or "backend-distributed"
    role = ROLE_BY_ID.get(role_id, CAREER_ROLES[0])
    pulse = compute_career_pulse(ctx)
    start_score = float(pulse["overall_score"])

    current_hours = max(4, int(ctx["profile"].get("hours_per_week") or 10))
    baseline_weekly_gain = min(1.8, (current_hours / 12.0) * 0.95)
    sim_weekly_gain = min(
        3.4,
        (hours_per_week / 12.0) * 1.15 + (extra_projects * 0.38) + (extra_quizzes * 0.22),
    )

    timeline = []
    base_val = start_score
    sim_val = start_score
    for wk in range(0, 25, 2):
        if wk > 0:
            # Diminishing returns near 98
            base_val = min(96.0, base_val + baseline_weekly_gain * 2.0 * max(0.25, (100.0 - base_val) / 60.0))
            sim_val = min(98.5, sim_val + sim_weekly_gain * 2.0 * max(0.30, (100.0 - sim_val) / 55.0))
        timeline.append(
            {
                "week": "Wk %d" % wk,
                "week_num": wk,
                "baseline_pulse": round(base_val, 1),
                "simulated_pulse": round(sim_val, 1),
            }
        )

    # Calculate when each job/opportunity unlocks (>= 80% match threshold)
    unlocks = []
    for opp in OPPORTUNITIES_CATALOG:
        m = score_opportunity_match(ctx, opp)
        curr_match = m["match_score"]
        if curr_match >= 82.0:
            unlock_week = 0
            status = "Unlocked Now"
        else:
            gap_pts = 82.0 - curr_match
            # Simulated weekly match gain scales with weekly hours & extra builds
            match_rate_per_wk = max(0.9, (hours_per_week / 10.0) * 1.6 + extra_projects * 0.65)
            unlock_week = max(1, min(24, int(round(gap_pts / match_rate_per_wk))))
            status = "Unlocks Week %d" % unlock_week
        unlocks.append(
            {
                "id": opp["id"],
                "title": opp["title"],
                "organization": opp["organization"],
                "category": opp["category"],
                "current_match": curr_match,
                "unlock_week": unlock_week,
                "status": status,
                "missing_skills": [ms["skill"] for ms in m["missing_skills"]],
            }
        )

    unlocks.sort(key=lambda u: (u["unlock_week"], -u["current_match"]))
    week_80 = next((pt["week_num"] for pt in timeline if pt["simulated_pulse"] >= 80.0), None)
    return {
        "target_role": {"id": role["id"], "title": role["title"]},
        "starting_pulse": round(start_score, 1),
        "six_month_baseline": timeline[-1]["baseline_pulse"],
        "six_month_simulated": timeline[-1]["simulated_pulse"],
        "pulse_delta_6m": round(timeline[-1]["simulated_pulse"] - timeline[-1]["baseline_pulse"], 1),
        "crosses_80_week": week_80,
        "timeline": timeline,
        "opportunity_unlocks": unlocks[:6],
    }


def build_unlock_graph(ctx: Dict[str, Any]) -> Dict[str, Any]:
    """Build structured Skill -> Project -> Opportunity dependency graph for interactive UI."""
    role_id = ctx["profile"].get("target_role_id") or "backend-distributed"
    role = ROLE_BY_ID.get(role_id, CAREER_ROLES[0])
    _, gaps = compute_skill_coverage(ctx["skills"], role_id)
    projects = ctx["projects"]

    skill_nodes = []
    for g in gaps[:6]:
        skill_nodes.append(
            {
                "id": "skill:%s" % g["skill_name"],
                "kind": "skill",
                "label": g["skill_name"],
                "proficiency": g["current"],
                "target": g["target"],
                "verified": g["verified"],
                "status": "verified" if g["status"] == "mastered" and g["verified"] else g["status"],
            }
        )

    project_nodes = []
    for p in projects[:3]:
        project_nodes.append(
            {
                "id": "proj:%s" % p["id"],
                "kind": "project",
                "label": p["title"],
                "score": p.get("ai_score"),
                "tech_stack": p.get("tech_stack", []),
                "status": "verified" if p.get("ai_score") and p["ai_score"] >= 70 else "developing",
            }
        )
    # Include top recommended blueprint if user has fewer than 3 projects
    if len(project_nodes) < 3 and role.get("recommended_projects"):
        existing_labels = {pn["label"].lower() for pn in project_nodes}
        for bp in role["recommended_projects"]:
            if bp["title"].lower() not in existing_labels and len(project_nodes) < 3:
                project_nodes.append(
                    {
                        "id": "blueprint:%s" % bp["title"],
                        "kind": "project",
                        "label": bp["title"] + " (Recommended)",
                        "score": None,
                        "tech_stack": bp["tech_stack"],
                        "status": "gap",
                    }
                )

    opp_nodes = []
    relevant_opps = [o for o in OPPORTUNITIES_CATALOG if role_id in o.get("target_roles", [])][:4]
    for o in relevant_opps:
        m = score_opportunity_match(ctx, o)
        opp_nodes.append(
            {
                "id": "opp:%s" % o["id"],
                "kind": "opportunity",
                "label": o["title"],
                "organization": o["organization"],
                "match_score": m["match_score"],
                "eligible": m["eligible"],
                "required_skills": o.get("required_skills", []),
                "missing_skills": [ms["skill"] for ms in m["missing_skills"]],
                "status": "verified" if m["match_score"] >= 80 and m["eligible"] else ("developing" if m["match_score"] >= 65 else "gap"),
            }
        )

    edges = []
    for sn in skill_nodes:
        s_low = sn["label"].lower()
        for pn in project_nodes:
            if any(t.lower() in s_low or s_low in t.lower() for t in pn.get("tech_stack", [])):
                edges.append({"from": sn["id"], "to": pn["id"]})
        for on in opp_nodes:
            if any(r.lower() in s_low or s_low in r.lower() for r in on.get("required_skills", [])):
                edges.append({"from": sn["id"], "to": on["id"]})

    for pn in project_nodes:
        for on in opp_nodes:
            if any(t.lower() in r.lower() or r.lower() in t.lower() for t in pn.get("tech_stack", []) for r in on.get("required_skills", [])):
                edges.append({"from": pn["id"], "to": on["id"]})

    return {
        "target_role": role["title"],
        "skills": skill_nodes,
        "projects": project_nodes,
        "opportunities": opp_nodes,
        "edges": edges,
    }

