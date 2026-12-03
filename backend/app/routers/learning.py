import uuid
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.models.schemas import LearningProgressUpdate, QuizSubmission
from app.services.auth_service import get_current_user
from app.services.catalog import LEARNING_RESOURCES, QUIZ_BANKS, ROLE_BY_ID
from app.services.scoring_engine import compute_career_pulse, load_student_context, utc_now

router = APIRouter(prefix="/api/learning", tags=["Learning Hub"])


@router.get("/resources")
def get_learning_resources(current_user=Depends(get_current_user)):
    """List learning resources prioritized by the student's skill gaps."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        progress_map = {p["resource_id"]: p for p in ctx["learning"]}
        role = ROLE_BY_ID.get(ctx["profile"].get("target_role_id") or "backend-distributed")
        role_skills = {r["name"].lower() for r in (role["required_skills"] if role else [])}
        skill_map = {s["skill_name"].lower(): s for s in ctx["skills"]}

        enriched = []
        for res in LEARNING_RESOURCES:
            prog = progress_map.get(res["id"], {})
            sk_info = skill_map.get(res["skill_name"].lower())
            is_gap_relevant = res["skill_name"].lower() in role_skills and (not sk_info or sk_info["proficiency"] < 75)
            enriched.append(
                {
                    **res,
                    "status": prog.get("status", "not_started"),
                    "minutes_logged": prog.get("minutes_logged", 0),
                    "recommended_for_gap": is_gap_relevant,
                }
            )

        enriched.sort(key=lambda r: (not r["recommended_for_gap"], r["status"] == "completed"))
        total_mins = sum(p.get("minutes_logged", 0) for p in ctx["learning"])
        return {
            "resources": enriched,
            "daily_goal_mins": ctx["profile"].get("daily_learning_goal_mins", 60),
            "total_minutes_logged": total_mins,
            "streak_days": ctx["profile"].get("streak_days", 1),
            "quiz_attempts": ctx["quizzes"],
        }


@router.post("/progress")
def update_learning_progress(payload: LearningProgressUpdate, current_user=Depends(get_current_user)):
    """Log learning minutes and resource completion status."""
    uid = current_user["id"]
    now = utc_now()
    resource = next((r for r in LEARNING_RESOURCES if r["id"] == payload.resource_id), None)
    if not resource:
        raise HTTPException(status_code=404, detail="Learning resource not found.")

    with get_db() as db:
        existing = db.execute(
            "SELECT * FROM learning_progress WHERE user_id = ? AND resource_id = ?",
            (uid, payload.resource_id),
        ).fetchone()
        if existing:
            new_mins = int(existing["minutes_logged"]) + payload.minutes_logged
            db.execute(
                "UPDATE learning_progress SET status = ?, minutes_logged = ?, updated_at = ? WHERE id = ?",
                (payload.status, new_mins, now, existing["id"]),
            )
        else:
            db.execute(
                "INSERT INTO learning_progress (id, user_id, resource_id, status, minutes_logged, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), uid, payload.resource_id, payload.status, payload.minutes_logged, now),
            )

        if payload.status == "completed":
            db.execute(
                "UPDATE student_profiles SET streak_days = streak_days + 1, updated_at = ? WHERE user_id = ?",
                (now, uid),
            )
            ctx = load_student_context(db, uid)
            pulse = compute_career_pulse(ctx)
            db.execute(
                "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, 'learning', ?, 2.5, ?, ?)",
                (str(uuid.uuid4()), uid, "Completed Resource: %s" % resource["title"], pulse["overall_score"], now),
            )
        else:
            ctx = load_student_context(db, uid)
            pulse = compute_career_pulse(ctx)
        return {"career_pulse": pulse}


@router.get("/quizzes")
def list_quizzes():
    """Return available diagnostic skill verification quizzes."""
    quizzes = []
    for topic, bank in QUIZ_BANKS.items():
        quizzes.append(
            {
                "topic": topic,
                "skill_name": bank["skill_name"],
                "question_count": len(bank["questions"]),
                "questions": [
                    {"index": idx, "q": q["q"], "options": q["options"]}
                    for idx, q in enumerate(bank["questions"])
                ],
            }
        )
    return {"quizzes": quizzes}


@router.post("/quizzes/submit")
def submit_quiz(payload: QuizSubmission, current_user=Depends(get_current_user)):
    """Grade a diagnostic quiz and upgrade verified skill state when passed."""
    bank = QUIZ_BANKS.get(payload.topic)
    if not bank:
        raise HTTPException(status_code=404, detail="Quiz topic not found.")
    questions = bank["questions"]
    if len(payload.answers) != len(questions):
        raise HTTPException(status_code=400, detail="Please answer all %d questions." % len(questions))

    correct = 0
    review = []
    for idx, q in enumerate(questions):
        chosen = payload.answers[idx]
        is_right = chosen == q["answer_index"]
        if is_right:
            correct += 1
        review.append(
            {
                "question": q["q"],
                "chosen_index": chosen,
                "correct_index": q["answer_index"],
                "is_correct": is_right,
                "explanation": q["explanation"],
            }
        )

    total = len(questions)
    passed = 1 if (correct / float(total)) >= 0.65 else 0
    uid = current_user["id"]
    now = utc_now()

    with get_db() as db:
        db.execute(
            "INSERT INTO quiz_attempts (id, user_id, topic, skill_name, score, total_questions, passed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), uid, bank["topic"], bank["skill_name"], correct, total, passed, now),
        )
        if passed:
            existing_skill = db.execute(
                "SELECT id, proficiency FROM user_skills WHERE user_id = ? AND LOWER(skill_name) = LOWER(?)",
                (uid, bank["skill_name"]),
            ).fetchone()
            boost = round((correct / float(total)) * 88)
            if existing_skill:
                new_prof = max(int(existing_skill["proficiency"]), boost)
                db.execute(
                    "UPDATE user_skills SET proficiency = ?, verified = 1, source = 'quiz', updated_at = ? WHERE id = ?",
                    (new_prof, now, existing_skill["id"]),
                )
            else:
                db.execute(
                    "INSERT INTO user_skills (id, user_id, skill_name, category, proficiency, verified, source, updated_at) VALUES (?, ?, ?, 'Technical', ?, 1, 'quiz', ?)",
                    (str(uuid.uuid4()), uid, bank["skill_name"], boost, now),
                )
        ctx = load_student_context(db, uid)
        pulse = compute_career_pulse(ctx)
        db.execute(
            "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, 'quiz', ?, ?, ?, ?)",
            (
                str(uuid.uuid4()),
                uid,
                "Diagnostic Quiz %s: %d/%d (%s)" % (bank["topic"], correct, total, "Passed & Verified" if passed else "Needs Review"),
                4.0 if passed else 0.5,
                pulse["overall_score"],
                now,
            ),
        )
        return {
            "topic": bank["topic"],
            "skill_name": bank["skill_name"],
            "score": correct,
            "total": total,
            "passed": bool(passed),
            "verified_skill_unlocked": bool(passed),
            "review": review,
            "career_pulse": pulse,
        }
