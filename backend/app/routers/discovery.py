import json
import uuid
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.models.schemas import DiscoveryAssessmentInput, SelectTargetRoleInput
from app.services.auth_service import get_current_user
from app.services.catalog import CAREER_ROLES, ROLE_BY_ID
from app.services.scoring_engine import (
    compute_career_pulse,
    generate_adaptive_roadmap,
    insert_roadmap_milestones,
    load_student_context,
    score_career_discovery,
    utc_now,
)

router = APIRouter(prefix="/api/discovery", tags=["Career Discovery"])


@router.get("/roles")
def list_roles(current_user=Depends(get_current_user)):
    """Return all engineering roles ranked for the current student."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        answers = ctx["profile"].get("career_personality") or {"interests": ctx["profile"].get("interests", [])}
        ranked = score_career_discovery(ctx["skills"], answers)
        latest_assessment = db.execute(
            "SELECT * FROM career_assessments WHERE user_id = ? ORDER BY created_at DESC LIMIT 1",
            (current_user["id"],),
        ).fetchone()
        return {
            "roles": ranked,
            "target_role_id": ctx["profile"].get("target_role_id"),
            "last_answers": json.loads(latest_assessment["answers_json"]) if latest_assessment else answers,
        }


@router.post("/assess")
def run_assessment(payload: DiscoveryAssessmentInput, current_user=Depends(get_current_user)):
    """Persist career discovery diagnostic inputs and recompute role rankings."""
    uid = current_user["id"]
    now = utc_now()
    answers = payload.dict()
    with get_db() as db:
        ctx = load_student_context(db, uid)
        recommendations = score_career_discovery(ctx["skills"], answers)
        db.execute(
            "INSERT INTO career_assessments (id, user_id, answers_json, recommendations_json, created_at) VALUES (?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), uid, json.dumps(answers), json.dumps(recommendations), now),
        )
        db.execute(
            "UPDATE student_profiles SET interests_json = ?, career_personality_json = ?, updated_at = ? WHERE user_id = ?",
            (json.dumps(payload.interests), json.dumps(answers), now, uid),
        )
        return {"recommendations": recommendations, "answers": answers}


@router.post("/select-role")
def select_target_role(payload: SelectTargetRoleInput, current_user=Depends(get_current_user)):
    """Set the student's target role and optionally regenerate their roadmap."""
    if payload.role_id not in ROLE_BY_ID:
        raise HTTPException(status_code=404, detail="Career role not found.")
    uid = current_user["id"]
    now = utc_now()
    with get_db() as db:
        db.execute(
            "UPDATE student_profiles SET target_role_id = ?, updated_at = ? WHERE user_id = ?",
            (payload.role_id, now, uid),
        )
        ctx = load_student_context(db, uid)
        if payload.regenerate_roadmap:
            db.execute("DELETE FROM roadmap_milestones WHERE user_id = ?", (uid,))
            milestones = generate_adaptive_roadmap(
                payload.role_id,
                ctx["skills"],
                int(ctx["profile"].get("target_timeline_weeks") or 12),
                int(ctx["profile"].get("hours_per_week") or 12),
            )
            insert_roadmap_milestones(db, uid, milestones)
        ctx = load_student_context(db, uid)
        pulse = compute_career_pulse(ctx)
        role = ROLE_BY_ID[payload.role_id]
        db.execute(
            "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, 'discovery', ?, 0, ?, ?)",
            (str(uuid.uuid4()), uid, "Selected Career Goal: %s" % role["title"], pulse["overall_score"], now),
        )
        return {"target_role": role, "milestones": ctx["milestones"], "career_pulse": pulse}
