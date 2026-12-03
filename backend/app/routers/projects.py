import json
import uuid
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.models.schemas import GitHubVerifyInput, ProjectCreate, ProjectUpdate
from app.services.ai_provider import ai_provider
from app.services.auth_service import get_current_user
from app.services.catalog import CAREER_ROLES, ROLE_BY_ID
from app.services.github_verifier import inspect_github_repository
from app.services.scoring_engine import (
    compute_career_pulse,
    evaluate_project_rubric,
    load_student_context,
    utc_now,
)

router = APIRouter(prefix="/api/projects", tags=["Projects & Showcase"])


@router.get("")
def list_projects(current_user=Depends(get_current_user)):
    """Return all projects in the current student's workspace."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        return {"projects": ctx["projects"]}


@router.get("/recommendations")
def project_recommendations(current_user=Depends(get_current_user)):
    """Return role-aligned project blueprints tailored to the student's target role."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        role_id = ctx["profile"].get("target_role_id") or "backend-distributed"
        role = ROLE_BY_ID.get(role_id, CAREER_ROLES[0])
        existing_titles = {p["title"].lower() for p in ctx["projects"]}
        recs = []
        for blueprint in role.get("recommended_projects", []):
            recs.append(
                {
                    **blueprint,
                    "role_title": role["title"],
                    "already_started": blueprint["title"].lower() in existing_titles,
                }
            )
        return {"recommendations": recs, "target_role": role["title"]}


@router.post("")
def create_project(payload: ProjectCreate, current_user=Depends(get_current_user)):
    """Create a new Proof-of-Work project build and log activity."""
    uid = current_user["id"]
    now = utc_now()
    pid = str(uuid.uuid4())
    milestones = payload.milestones or [
        {"id": "m1", "title": "Core architecture & data schema", "done": False},
        {"id": "m2", "title": "Primary feature implementation & tests", "done": False},
        {"id": "m3", "title": "Documentation, benchmarks & GitHub push", "done": False},
    ]
    with get_db() as db:
        db.execute(
            """INSERT INTO projects (
                id, user_id, title, tagline, description, difficulty, tech_stack_json,
                milestones_json, github_url, live_url, status, ai_score, ai_feedback_json,
                verified_badges_json, is_featured, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, '[]', 1, ?, ?)""",
            (
                pid, uid, payload.title.strip(), payload.tagline.strip(), payload.description.strip(),
                payload.difficulty, json.dumps(payload.tech_stack), json.dumps(milestones),
                payload.github_url.strip(), payload.live_url.strip(), payload.status, now, now,
            ),
        )
        ctx = load_student_context(db, uid)
        pulse = compute_career_pulse(ctx)
        db.execute(
            "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, 'project', ?, 2.0, ?, ?)",
            (str(uuid.uuid4()), uid, "Started Project: %s" % payload.title.strip(), pulse["overall_score"], now),
        )
        created = next(p for p in ctx["projects"] if p["id"] == pid)
        return {"project": created, "career_pulse": pulse}


@router.patch("/{project_id}")
def update_project(project_id: str, payload: ProjectUpdate, current_user=Depends(get_current_user)):
    """Update fields, milestones, or GitHub URL on an owned project."""
    uid = current_user["id"]
    now = utc_now()
    with get_db() as db:
        proj = db.execute("SELECT * FROM projects WHERE id = ? AND user_id = ?", (project_id, uid)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found.")

        db.execute(
            """UPDATE projects
               SET title = ?, tagline = ?, description = ?, difficulty = ?,
                   github_url = ?, live_url = ?, status = ?,
                   tech_stack_json = ?, milestones_json = ?, is_featured = ?,
                   updated_at = ?
               WHERE id = ? AND user_id = ?""",
            (
                payload.title if payload.title is not None else proj["title"],
                payload.tagline if payload.tagline is not None else proj["tagline"],
                payload.description if payload.description is not None else proj["description"],
                payload.difficulty if payload.difficulty is not None else proj["difficulty"],
                payload.github_url if payload.github_url is not None else proj["github_url"],
                payload.live_url if payload.live_url is not None else proj["live_url"],
                payload.status if payload.status is not None else proj["status"],
                json.dumps(payload.tech_stack) if payload.tech_stack is not None else proj["tech_stack_json"],
                json.dumps(payload.milestones) if payload.milestones is not None else proj["milestones_json"],
                (1 if payload.is_featured else 0) if payload.is_featured is not None else proj["is_featured"],
                now,
                project_id,
                uid,
            ),
        )

        ctx = load_student_context(db, uid)
        updated = next(p for p in ctx["projects"] if p["id"] == project_id)
        return {"project": updated, "career_pulse": compute_career_pulse(ctx)}


@router.post("/verify-github")
def verify_github_repo(payload: GitHubVerifyInput, current_user=Depends(get_current_user)):
    """Inspect a public GitHub URL for live engineering signals."""
    return inspect_github_repository(payload.github_url)


@router.post("/{project_id}/evaluate")
def evaluate_project(project_id: str, current_user=Depends(get_current_user)):
    """Evaluate an owned project against the role rubric and award verified badges."""
    uid = current_user["id"]
    now = utc_now()
    with get_db() as db:
        ctx = load_student_context(db, uid)
        proj = next((p for p in ctx["projects"] if p["id"] == project_id), None)
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found.")

        role_id = ctx["profile"].get("target_role_id") or "backend-distributed"
        eval_result = evaluate_project_rubric(proj, role_id)

        # Live GitHub inspection if URL provided
        if proj.get("github_url"):
            gh_info = inspect_github_repository(proj["github_url"])
            eval_result["github_inspection"] = gh_info
            if gh_info.get("verified"):
                sigs = gh_info.get("signals", {})
                bonus = (2 if sigs.get("has_readme") else 0) + (3 if sigs.get("has_tests") else 0) + (2 if sigs.get("has_docker") else 0)
                eval_result["score"] = min(100, eval_result["score"] + bonus)
                eval_result["strengths"].append(
                    "Live GitHub verification passed for %s (%s)."
                    % (gh_info.get("full_name"), ", ".join(gh_info.get("languages", [])[:3]) or "detected repo")
                )

        # Optional live LLM enrichment for architectural critique
        llm_res = ai_provider.generate_text(
            "You are a senior staff engineer reviewing a student's project for portfolio readiness. Give 2 crisp sentences of actionable architectural feedback.",
            "Project: %s\nStack: %s\nDescription: %s\nGitHub: %s\nScore: %d/100"
            % (proj["title"], ", ".join(proj.get("tech_stack", [])), proj["description"], proj.get("github_url") or "None", eval_result["score"]),
            temperature=0.3,
        )
        if llm_res["ok"]:
            eval_result["ai_reviewer_note"] = llm_res["text"]

        badges = eval_result["verified_badges"]
        db.execute(
            "UPDATE projects SET ai_score = ?, ai_feedback_json = ?, verified_badges_json = ?, status = CASE WHEN ? >= 75 THEN 'completed' ELSE status END, updated_at = ? WHERE id = ?",
            (eval_result["score"], json.dumps(eval_result), json.dumps(badges), eval_result["score"], now, project_id),
        )

        # Award verified skill upgrades in closed loop
        for badge in badges:
            existing_sk = db.execute(
                "SELECT id, proficiency FROM user_skills WHERE user_id = ? AND LOWER(skill_name) = LOWER(?)",
                (uid, badge),
            ).fetchone()
            if existing_sk:
                new_prof = min(95, max(int(existing_sk["proficiency"]), 72) + 6)
                db.execute(
                    "UPDATE user_skills SET proficiency = ?, verified = 1, source = 'project', updated_at = ? WHERE id = ?",
                    (new_prof, now, existing_sk["id"]),
                )
            else:
                db.execute(
                    "INSERT INTO user_skills (id, user_id, skill_name, category, proficiency, verified, source, updated_at) VALUES (?, ?, ?, 'Technical', 76, 1, 'project', ?)",
                    (str(uuid.uuid4()), uid, badge, now),
                )

        ctx = load_student_context(db, uid)
        pulse = compute_career_pulse(ctx)
        db.execute(
            "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, 'project', ?, 6.0, ?, ?)",
            (str(uuid.uuid4()), uid, "AI Verified Project '%s' (%d/100)" % (proj["title"], eval_result["score"]), pulse["overall_score"], now),
        )
        updated_proj = next(p for p in ctx["projects"] if p["id"] == project_id)
        return {
            "project": updated_proj,
            "evaluation": eval_result,
            "provider_status": llm_res["status"],
            "career_pulse": pulse,
        }


@router.delete("/{project_id}")
def delete_project(project_id: str, current_user=Depends(get_current_user)):
    """Delete an owned project from the workspace."""
    uid = current_user["id"]
    with get_db() as db:
        db.execute("DELETE FROM projects WHERE id = ? AND user_id = ?", (project_id, uid))
        ctx = load_student_context(db, uid)
        return {"projects": ctx["projects"], "career_pulse": compute_career_pulse(ctx)}
