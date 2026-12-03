import json
import uuid
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.models.schemas import RoadmapMilestoneCreate, RoadmapMilestoneUpdate
from app.services.auth_service import get_current_user
from app.services.catalog import ROLE_BY_ID
from app.services.scoring_engine import (
    compute_career_pulse,
    generate_adaptive_roadmap,
    load_student_context,
    utc_now,
)

router = APIRouter(prefix="/api/roadmap", tags=["Personalized Roadmap"])


@router.get("")
def get_roadmap(current_user=Depends(get_current_user)):
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        role_id = ctx["profile"].get("target_role_id") or "backend-distributed"
        milestones = ctx["milestones"]
        total = len(milestones)
        done = sum(1 for m in milestones if m["status"] == "completed")
        return {
            "role": ROLE_BY_ID.get(role_id),
            "timeline_weeks": ctx["profile"].get("target_timeline_weeks", 12),
            "hours_per_week": ctx["profile"].get("hours_per_week", 12),
            "completion_pct": round((done / float(total)) * 100.0, 1) if total else 0.0,
            "milestones": milestones,
        }


@router.post("/generate")
def regenerate_roadmap(current_user=Depends(get_current_user)):
    uid = current_user["id"]
    with get_db() as db:
        ctx = load_student_context(db, uid)
        role_id = ctx["profile"].get("target_role_id") or "backend-distributed"
        # Preserve completed milestones and adapt remaining ones
        completed_titles = {m["title"] for m in ctx["milestones"] if m["status"] == "completed"}
        db.execute("DELETE FROM roadmap_milestones WHERE user_id = ? AND status != 'completed'", (uid,))
        fresh = generate_adaptive_roadmap(
            role_id,
            ctx["skills"],
            int(ctx["profile"].get("target_timeline_weeks") or 12),
            int(ctx["profile"].get("hours_per_week") or 12),
        )
        for m in fresh:
            if m["title"] in completed_titles:
                continue
            db.execute(
                """INSERT INTO roadmap_milestones (
                    id, user_id, role_id, phase, week_number, title, description,
                    milestone_type, prerequisites_json, skills_gained_json, estimated_hours, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    m["id"], uid, m["role_id"], m["phase"], m["week_number"], m["title"], m["description"],
                    m["milestone_type"], json.dumps(m["prerequisites"]), json.dumps(m["skills_gained"]),
                    m["estimated_hours"], m["status"],
                ),
            )
        ctx = load_student_context(db, uid)
        return {"milestones": ctx["milestones"], "career_pulse": compute_career_pulse(ctx)}


@router.post("/milestones")
def add_milestone(payload: RoadmapMilestoneCreate, current_user=Depends(get_current_user)):
    uid = current_user["id"]
    with get_db() as db:
        ctx = load_student_context(db, uid)
        role_id = ctx["profile"].get("target_role_id") or "backend-distributed"
        mid = str(uuid.uuid4())
        db.execute(
            """INSERT INTO roadmap_milestones (
                id, user_id, role_id, phase, week_number, title, description,
                milestone_type, prerequisites_json, skills_gained_json, estimated_hours, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, 'pending')""",
            (
                mid, uid, role_id, payload.phase, payload.week_number, payload.title,
                payload.description, payload.milestone_type, json.dumps(payload.skills_gained),
                payload.estimated_hours,
            ),
        )
        ctx = load_student_context(db, uid)
        return {"milestones": ctx["milestones"], "career_pulse": compute_career_pulse(ctx)}


@router.patch("/milestones/{milestone_id}")
def update_milestone(milestone_id: str, payload: RoadmapMilestoneUpdate, current_user=Depends(get_current_user)):
    uid = current_user["id"]
    now = utc_now()
    with get_db() as db:
        ms = db.execute("SELECT * FROM roadmap_milestones WHERE id = ? AND user_id = ?", (milestone_id, uid)).fetchone()
        if not ms:
            raise HTTPException(status_code=404, detail="Milestone not found.")

        comp_at = now if payload.status == "completed" else None
        db.execute(
            "UPDATE roadmap_milestones SET status = ?, completed_at = ? WHERE id = ?",
            (payload.status, comp_at, milestone_id),
        )

        # Closed-loop skill uplift when completing a milestone
        if payload.status == "completed" and ms["status"] != "completed":
            gained = json.loads(ms["skills_gained_json"] or "[]")
            for sk_name in gained:
                existing = db.execute(
                    "SELECT id, proficiency FROM user_skills WHERE user_id = ? AND LOWER(skill_name) = LOWER(?)",
                    (uid, sk_name),
                ).fetchone()
                if existing:
                    new_prof = min(96, int(existing["proficiency"]) + 8)
                    db.execute(
                        "UPDATE user_skills SET proficiency = ?, updated_at = ? WHERE id = ?",
                        (new_prof, now, existing["id"]),
                    )
                else:
                    db.execute(
                        "INSERT INTO user_skills (id, user_id, skill_name, category, proficiency, verified, source, updated_at) VALUES (?, ?, ?, 'Technical', 62, 0, 'roadmap', ?)",
                        (str(uuid.uuid4()), uid, sk_name, now),
                    )
            ctx = load_student_context(db, uid)
            pulse = compute_career_pulse(ctx)
            db.execute(
                "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, 'roadmap', ?, 3.5, ?, ?)",
                (str(uuid.uuid4()), uid, "Completed Milestone: %s" % ms["title"], pulse["overall_score"], now),
            )
        else:
            ctx = load_student_context(db, uid)
            pulse = compute_career_pulse(ctx)

        return {"milestones": ctx["milestones"], "career_pulse": pulse}


@router.delete("/milestones/{milestone_id}")
def delete_milestone(milestone_id: str, current_user=Depends(get_current_user)):
    uid = current_user["id"]
    with get_db() as db:
        db.execute("DELETE FROM roadmap_milestones WHERE id = ? AND user_id = ?", (milestone_id, uid))
        ctx = load_student_context(db, uid)
        return {"milestones": ctx["milestones"], "career_pulse": compute_career_pulse(ctx)}
