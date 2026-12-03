import json
import uuid
from fastapi import APIRouter, Depends

from app.database import get_db
from app.models.schemas import AgentChatInput, CareerSimulationInput
from app.services.agent_service import build_agent_response
from app.services.ai_provider import ai_provider
from app.services.auth_service import get_current_user
from app.services.scoring_engine import (
    build_unlock_graph,
    compute_career_pulse,
    load_student_context,
    simulate_six_month_career,
    utc_now,
)

router = APIRouter(prefix="/api", tags=["AI Career Agent & Analytics"])


@router.get("/dashboard/pulse")
def get_dashboard_pulse(current_user=Depends(get_current_user)):
    """Return the student's live Career Pulse, stats, recent activity, and AI status."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        pulse = compute_career_pulse(ctx)
        recent_logs = [
            dict(r)
            for r in db.execute(
                "SELECT * FROM activity_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 8",
                (current_user["id"],),
            ).fetchall()
        ]
        completed_ms = sum(1 for m in ctx["milestones"] if m["status"] == "completed")
        total_ms = len(ctx["milestones"])
        verified_skills = sum(1 for s in ctx["skills"] if s.get("verified"))
        return {
            "user": ctx["user"],
            "profile": ctx["profile"],
            "career_pulse": pulse,
            "stats": {
                "milestones_completed": completed_ms,
                "milestones_total": total_ms,
                "projects_count": len(ctx["projects"]),
                "verified_projects": sum(1 for p in ctx["projects"] if p.get("ai_score")),
                "verified_skills": verified_skills,
                "total_skills": len(ctx["skills"]),
                "bookmarks_count": len(ctx["bookmarks"]),
                "streak_days": ctx["profile"].get("streak_days", 1),
            },
            "recent_activity": recent_logs,
            "ai_status": ai_provider.get_status(),
        }


@router.get("/analytics/overview")
def get_analytics_overview(current_user=Depends(get_current_user)):
    """Return readiness trend, category averages, skill gaps, and quiz telemetry."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        pulse = compute_career_pulse(ctx)
        logs = [
            dict(r)
            for r in db.execute(
                "SELECT * FROM activity_logs WHERE user_id = ? ORDER BY created_at ASC",
                (current_user["id"],),
            ).fetchall()
        ]
        trend = [
            {
                "date": l["created_at"][:10],
                "label": l["title"][:28],
                "score": round(float(l["pulse_snapshot"]), 1),
            }
            for l in logs
        ]
        if not trend:
            trend = [{"date": utc_now()[:10], "label": "Current Baseline", "score": pulse["overall_score"]}]

        # Skill proficiency by category
        cat_totals = {}
        cat_counts = {}
        for s in ctx["skills"]:
            cat = s["category"]
            cat_totals[cat] = cat_totals.get(cat, 0) + int(s["proficiency"])
            cat_counts[cat] = cat_counts.get(cat, 0) + 1
        category_breakdown = [
            {"category": cat, "avg_proficiency": round(cat_totals[cat] / float(cat_counts[cat]), 1)}
            for cat in cat_totals
        ]

        # Learning minutes by status
        mins_total = sum(l.get("minutes_logged", 0) for l in ctx["learning"])
        return {
            "career_pulse": pulse,
            "readiness_trend": trend,
            "category_breakdown": category_breakdown,
            "skill_gaps": pulse["skill_gaps"],
            "learning_minutes": mins_total,
            "quiz_attempts": ctx["quizzes"],
            "milestones_by_status": {
                "completed": sum(1 for m in ctx["milestones"] if m["status"] == "completed"),
                "in_progress": sum(1 for m in ctx["milestones"] if m["status"] == "in_progress"),
                "pending": sum(1 for m in ctx["milestones"] if m["status"] == "pending"),
            },
        }


@router.post("/analytics/simulate")
def simulate_career_trajectory(payload: CareerSimulationInput, current_user=Depends(get_current_user)):
    """Project 6-month Career Pulse trajectory and opportunity unlocks."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        return simulate_six_month_career(
            ctx,
            hours_per_week=payload.hours_per_week,
            extra_projects=payload.extra_projects,
            extra_quizzes=payload.extra_quizzes,
            target_role_id=payload.target_role_id,
        )


@router.get("/analytics/unlock-graph")
def get_unlock_graph(current_user=Depends(get_current_user)):
    """Build the skill-to-project-to-opportunity dependency unlock graph."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        return build_unlock_graph(ctx)


@router.get("/agent/history")
def get_agent_history(current_user=Depends(get_current_user)):
    """Fetch persisted AI Career Agent chat history and active provider status."""
    with get_db() as db:
        rows = db.execute(
            "SELECT * FROM agent_messages WHERE user_id = ? ORDER BY created_at ASC",
            (current_user["id"],),
        ).fetchall()
        messages = []
        for r in rows:
            d = dict(r)
            d["metadata"] = json.loads(d.pop("metadata_json") or "{}")
            messages.append(d)
        return {"messages": messages, "ai_status": ai_provider.get_status()}


@router.post("/agent/chat")
def chat_with_agent(payload: AgentChatInput, current_user=Depends(get_current_user)):
    """Persist user message, generate context-grounded AI reply, and return actions."""
    uid = current_user["id"]
    now = utc_now()
    with get_db() as db:
        user_msg_id = str(uuid.uuid4())
        db.execute(
            "INSERT INTO agent_messages (id, user_id, role, content, metadata_json, created_at) VALUES (?, ?, 'user', ?, '{}', ?)",
            (user_msg_id, uid, payload.message.strip(), now),
        )
        ctx = load_student_context(db, uid)
        reply = build_agent_response(ctx, payload.message.strip())

        assistant_id = str(uuid.uuid4())
        reply_time = utc_now()
        db.execute(
            "INSERT INTO agent_messages (id, user_id, role, content, metadata_json, created_at) VALUES (?, ?, 'assistant', ?, ?, ?)",
            (assistant_id, uid, reply["content"], json.dumps(reply["metadata"]), reply_time),
        )
        return {
            "reply": {
                "id": assistant_id,
                "role": "assistant",
                "content": reply["content"],
                "metadata": reply["metadata"],
                "created_at": reply_time,
            },
            "provider_status": reply["provider_status"],
        }


@router.delete("/agent/clear")
def clear_agent_history(current_user=Depends(get_current_user)):
    """Delete persisted AI Career Agent messages for the current student."""
    with get_db() as db:
        db.execute("DELETE FROM agent_messages WHERE user_id = ?", (current_user["id"],))
        return {"ok": True}


@router.get("/system/status")
def system_status():
    """Return active AI provider status and application environment metadata."""
    return {
        "service": "CareerOS API",
        "version": "1.0.0",
        "ai": ai_provider.get_status(),
    }
