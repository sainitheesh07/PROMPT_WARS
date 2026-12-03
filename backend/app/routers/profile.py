import json
import uuid
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.models.schemas import OnboardingPayload, ProfileUpdate, ResumeMatchInput, SkillUpsert
from app.services.ai_provider import ai_provider
from app.services.auth_service import get_current_user
from app.services.catalog import ROLE_BY_ID
from app.services.scoring_engine import (
    compute_career_pulse,
    generate_adaptive_roadmap,
    insert_roadmap_milestones,
    load_student_context,
    match_resume_to_jd,
    score_career_discovery,
    utc_now,
)

router = APIRouter(prefix="/api/profile", tags=["Profile & Identity"])
portfolio_router = APIRouter(prefix="/api/portfolio", tags=["Public Portfolio"])


@router.get("")
def get_full_profile(current_user=Depends(get_current_user)):
    """Return the authenticated student's profile, skills, projects, and Career Pulse."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        pulse = compute_career_pulse(ctx)
        return {
            "user": ctx["user"],
            "profile": ctx["profile"],
            "skills": ctx["skills"],
            "projects": ctx["projects"],
            "quizzes": ctx["quizzes"],
            "career_pulse": pulse,
        }


@router.put("")
def update_profile(payload: ProfileUpdate, current_user=Depends(get_current_user)):
    """Update profile metadata, cadence settings, and social links."""
    uid = current_user["id"]
    now = utc_now()
    with get_db() as db:
        if payload.full_name is not None:
            db.execute("UPDATE users SET full_name = ? WHERE id = ?", (payload.full_name.strip(), uid))

        db.execute(
            """UPDATE student_profiles
               SET college = COALESCE(?, college),
                   degree = COALESCE(?, degree),
                   semester = COALESCE(?, semester),
                   graduation_year = COALESCE(?, graduation_year),
                   cgpa = COALESCE(?, cgpa),
                   bio = COALESCE(?, bio),
                   headline = COALESCE(?, headline),
                   target_role_id = COALESCE(?, target_role_id),
                   target_timeline_weeks = COALESCE(?, target_timeline_weeks),
                   hours_per_week = COALESCE(?, hours_per_week),
                   daily_learning_goal_mins = COALESCE(?, daily_learning_goal_mins),
                   github_url = COALESCE(?, github_url),
                   linkedin_url = COALESCE(?, linkedin_url),
                   interests_json = COALESCE(?, interests_json),
                   updated_at = ?
               WHERE user_id = ?""",
            (
                payload.college,
                payload.degree,
                payload.semester,
                payload.graduation_year,
                payload.cgpa,
                payload.bio,
                payload.headline,
                payload.target_role_id,
                payload.target_timeline_weeks,
                payload.hours_per_week,
                payload.daily_learning_goal_mins,
                payload.github_url,
                payload.linkedin_url,
                json.dumps(payload.interests) if payload.interests is not None else None,
                now,
                uid,
            ),
        )

        ctx = load_student_context(db, uid)
        return {"user": ctx["user"], "profile": ctx["profile"], "career_pulse": compute_career_pulse(ctx)}


@router.post("/onboarding")
def complete_onboarding(payload: OnboardingPayload, current_user=Depends(get_current_user)):
    """Save initial student academic baseline, skills, and generate starter roadmap."""
    uid = current_user["id"]
    now = utc_now()
    with get_db() as db:
        # Upsert skills first
        for sk in payload.skills:
            name = str(sk.get("skill_name", "")).strip()
            if not name:
                continue
            cat = str(sk.get("category", "Technical"))
            prof = max(0, min(100, int(sk.get("proficiency", 50))))
            existing = db.execute(
                "SELECT id FROM user_skills WHERE user_id = ? AND LOWER(skill_name) = LOWER(?)",
                (uid, name),
            ).fetchone()
            if existing:
                db.execute(
                    "UPDATE user_skills SET proficiency = ?, category = ?, updated_at = ? WHERE id = ?",
                    (prof, cat, now, existing["id"]),
                )
            else:
                db.execute(
                    "INSERT INTO user_skills (id, user_id, skill_name, category, proficiency, verified, source, updated_at) VALUES (?, ?, ?, ?, ?, 0, 'onboarding', ?)",
                    (str(uuid.uuid4()), uid, name, cat, prof, now),
                )

        skills_rows = [dict(r) for r in db.execute("SELECT * FROM user_skills WHERE user_id = ?", (uid,)).fetchall()]
        chosen_role = payload.target_role_id
        if not chosen_role:
            recs = score_career_discovery(skills_rows, {"interests": payload.interests})
            chosen_role = recs[0]["role_id"] if recs else "backend-distributed"

        role = ROLE_BY_ID.get(chosen_role)
        headline = "%s Sem %d | Aspiring %s" % (payload.degree.split()[0], payload.semester, role["title"] if role else "Software Engineer")
        db.execute(
            """UPDATE student_profiles SET
                college = ?, degree = ?, semester = ?, graduation_year = ?, cgpa = ?,
                interests_json = ?, target_role_id = ?, target_timeline_weeks = ?,
                hours_per_week = ?, daily_learning_goal_mins = ?, github_url = ?, linkedin_url = ?,
                bio = CASE WHEN ? != '' THEN ? ELSE bio END,
                headline = CASE WHEN headline = '' THEN ? ELSE headline END,
                onboarding_completed = 1, updated_at = ?
               WHERE user_id = ?""",
            (
                payload.college, payload.degree, payload.semester, payload.graduation_year, payload.cgpa,
                json.dumps(payload.interests), chosen_role, payload.target_timeline_weeks,
                payload.hours_per_week, payload.daily_learning_goal_mins, payload.github_url, payload.linkedin_url,
                payload.bio, payload.bio, headline, now, uid,
            ),
        )

        # Generate initial roadmap if none exists yet
        existing_ms = db.execute("SELECT COUNT(*) AS cnt FROM roadmap_milestones WHERE user_id = ?", (uid,)).fetchone()["cnt"]
        if existing_ms == 0:
            generated = generate_adaptive_roadmap(chosen_role, skills_rows, payload.target_timeline_weeks, payload.hours_per_week)
            insert_roadmap_milestones(db, uid, generated)

        ctx = load_student_context(db, uid)
        pulse = compute_career_pulse(ctx)
        db.execute(
            "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, 'onboarding', ?, ?, ?, ?)",
            (str(uuid.uuid4()), uid, "Completed Student Onboarding & Initialized Roadmap", pulse["overall_score"], pulse["overall_score"], now),
        )
        return {"profile": ctx["profile"], "career_pulse": pulse}


@router.post("/skills")
def upsert_skill(payload: SkillUpsert, current_user=Depends(get_current_user)):
    """Create or update a skill proficiency entry for the current student."""
    uid = current_user["id"]
    now = utc_now()
    with get_db() as db:
        existing = db.execute(
            "SELECT id, verified FROM user_skills WHERE user_id = ? AND LOWER(skill_name) = LOWER(?)",
            (uid, payload.skill_name.strip()),
        ).fetchone()
        if existing:
            db.execute(
                "UPDATE user_skills SET proficiency = ?, category = ?, updated_at = ? WHERE id = ?",
                (payload.proficiency, payload.category, now, existing["id"]),
            )
        else:
            db.execute(
                "INSERT INTO user_skills (id, user_id, skill_name, category, proficiency, verified, source, updated_at) VALUES (?, ?, ?, ?, ?, 0, 'manual', ?)",
                (str(uuid.uuid4()), uid, payload.skill_name.strip(), payload.category, payload.proficiency, now),
            )
        ctx = load_student_context(db, uid)
        return {"skills": ctx["skills"], "career_pulse": compute_career_pulse(ctx)}


@router.delete("/skills/{skill_id}")
def delete_skill(skill_id: str, current_user=Depends(get_current_user)):
    """Remove an owned skill from the student's inventory."""
    uid = current_user["id"]
    with get_db() as db:
        db.execute("DELETE FROM user_skills WHERE id = ? AND user_id = ?", (skill_id, uid))
        ctx = load_student_context(db, uid)
        return {"skills": ctx["skills"], "career_pulse": compute_career_pulse(ctx)}


@router.get("/identity-audit")
def identity_audit(current_user=Depends(get_current_user)):
    """Audit LinkedIn and GitHub completeness with actionable recommendations."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        profile = ctx["profile"]
        projects = ctx["projects"]
        skills = ctx["skills"]
        role = ROLE_BY_ID.get(profile.get("target_role_id") or "backend-distributed")

        linkedin_tips = []
        if not profile.get("headline") or len(profile.get("headline", "")) < 20:
            linkedin_tips.append("Craft a keyword-rich headline: e.g. 'B.Tech CSE | %s Builder | Python, SQL, FastAPI'." % (role["title"] if role else "Software"))
        else:
            linkedin_tips.append("Headline looks solid; keep your target role (%s) visible in the first 60 characters." % (role["title"] if role else "Engineering"))

        if not profile.get("bio") or len(profile.get("bio", "")) < 80:
            linkedin_tips.append("Expand your About section to 3 crisp paragraphs: academic focus, 2 quantified builds, and target internship availability.")
        else:
            linkedin_tips.append("Bio length is strong; verify it highlights measurable engineering outcomes.")

        if not profile.get("linkedin_url"):
            linkedin_tips.append("Add your custom LinkedIn URL so recruiters can verify experience in one click.")

        github_tips = []
        if not profile.get("github_url"):
            github_tips.append("Link your GitHub profile to unlock Living Portfolio verification.")
        repos_with_links = [p for p in projects if p.get("github_url")]
        if len(repos_with_links) < 2:
            github_tips.append("Attach GitHub URLs to at least 2 role-relevant projects with architecture diagrams and setup steps.")
        else:
            github_tips.append("%d project repositories linked—ensure each README includes benchmarks, architecture, and test instructions." % len(repos_with_links))
        unscored = [p for p in projects if not p.get("ai_score")]
        if unscored:
            github_tips.append("Run AI Rubric Evaluation on '%s' to earn verified Proof-of-Work badges." % unscored[0]["title"])

        verified_count = sum(1 for s in skills if s.get("verified"))
        return {
            "linkedin_suggestions": linkedin_tips,
            "github_evaluation": {
                "linked_repos_count": len(repos_with_links),
                "verified_skills_count": verified_count,
                "recommendations": github_tips,
            },
        }


@router.post("/summary-generate")
def generate_professional_summary(current_user=Depends(get_current_user)):
    """Generate an executive professional summary grounded in verified builds."""
    uid = current_user["id"]
    with get_db() as db:
        ctx = load_student_context(db, uid)
        user = ctx["user"]
        profile = ctx["profile"]
        skills = ctx["skills"]
        projects = ctx["projects"]
        role = ROLE_BY_ID.get(profile.get("target_role_id") or "backend-distributed")
        top_skills = [s["skill_name"] for s in skills[:5]]
        verified_proj = next((p for p in projects if p.get("ai_score")), projects[0] if projects else None)

        prompt = (
            "Write a concise, high-impact 3-sentence professional resume summary for %s, "
            "Semester %s %s student targeting %s. Verified/top skills: %s. Featured project: %s."
            % (
                user.get("full_name"),
                profile.get("semester"),
                profile.get("degree"),
                role["title"] if role else "Software Engineer",
                ", ".join(top_skills),
                verified_proj["title"] if verified_proj else "systems engineering projects",
            )
        )
        llm_res = ai_provider.generate_text(
            "You are an expert technical recruiter writing crisp, hype-free B.Tech engineering summaries.",
            prompt,
            temperature=0.4,
        )
        if llm_res["ok"]:
            summary = llm_res["text"]
        else:
            proj_txt = (
                "Demonstrated hands-on delivery via %s (%s)."
                % (verified_proj["title"], ", ".join(verified_proj.get("tech_stack", [])[:3]))
                if verified_proj
                else "Actively shipping milestone-driven engineering builds."
            )
            summary = (
                "%s (Sem %s, %s) focused on %s. Brings strong foundation in %s with verified proof-of-work portfolios. %s"
                % (
                    profile.get("degree", "B.Tech CSE undergraduate"),
                    profile.get("semester", 6),
                    profile.get("college") or "Engineering",
                    role["title"] if role else "Software Engineering",
                    ", ".join(top_skills[:4]) if top_skills else "Python, SQL, and Systems",
                    proj_txt,
                )
            )
        db.execute("UPDATE student_profiles SET bio = ?, updated_at = ? WHERE user_id = ?", (summary, utc_now(), uid))
        return {"summary": summary, "provider_status": llm_res["status"]}


@router.post("/jd-match")
def jd_match(payload: ResumeMatchInput, current_user=Depends(get_current_user)):
    """Score keyword and skill alignment between the student's profile and a JD."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        return match_resume_to_jd(ctx, payload.job_description)


@portfolio_router.get("/{username}")
def get_public_portfolio(username: str):
    """Return a student's public Living Portfolio, verified badges, and featured builds."""
    with get_db() as db:
        user = db.execute("SELECT id, username, full_name, created_at FROM users WHERE username = ?", (username,)).fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="Living Portfolio not found.")
        ctx = load_student_context(db, user["id"])
        pulse = compute_career_pulse(ctx)
        return {
            "user": {"username": user["username"], "full_name": user["full_name"]},
            "profile": {
                "college": ctx["profile"].get("college"),
                "degree": ctx["profile"].get("degree"),
                "semester": ctx["profile"].get("semester"),
                "graduation_year": ctx["profile"].get("graduation_year"),
                "cgpa": ctx["profile"].get("cgpa"),
                "headline": ctx["profile"].get("headline"),
                "bio": ctx["profile"].get("bio"),
                "github_url": ctx["profile"].get("github_url"),
                "linkedin_url": ctx["profile"].get("linkedin_url"),
                "target_role": pulse["target_role"],
            },
            "career_pulse_score": pulse["overall_score"],
            "dimensions": pulse["dimensions"],
            "skills": ctx["skills"],
            "projects": [p for p in ctx["projects"] if p.get("is_featured", 1)],
            "verified_badges": sorted(list({b for p in ctx["projects"] for b in (p.get("verified_badges") or [])})),
        }
