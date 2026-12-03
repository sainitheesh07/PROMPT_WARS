import json
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.models.schemas import (
    InterviewEvaluateInput,
    InterviewFollowupInput,
    InterviewSessionFinalizeInput,
    OpportunityBookmarkInput,
)
from app.services.ai_provider import ai_provider
from app.services.auth_service import get_current_user
from app.services.catalog import OPPORTUNITIES_CATALOG, ROLE_BY_ID
from app.services.scoring_engine import (
    compute_career_pulse,
    generate_tailored_pitch,
    load_student_context,
    score_opportunity_match,
    utc_now,
)

router = APIRouter(prefix="/api", tags=["Opportunities & Job Readiness"])


@router.get("/opportunities")
def list_opportunities(
    category: Optional[str] = None,
    only_jobs: bool = False,
    eligible_only: bool = False,
    current_user=Depends(get_current_user),
):
    """List opportunities and benchmark internships scored by student eligibility."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        bookmark_map = {b["opportunity_id"]: b for b in ctx["bookmarks"]}
        items = []
        for opp in OPPORTUNITIES_CATALOG:
            if only_jobs and not opp.get("is_job"):
                continue
            if category and category.lower() != "all" and opp["category"].lower() != category.lower():
                continue
            match_info = score_opportunity_match(ctx, opp)
            if eligible_only and not match_info["eligible"]:
                continue
            bm = bookmark_map.get(opp["id"])
            items.append(
                {
                    **opp,
                    "match": match_info,
                    "bookmark_status": bm["status"] if bm else None,
                    "custom_pitch": bm["custom_pitch"] if bm else "",
                }
            )
        items.sort(key=lambda x: x["match"]["match_score"], reverse=True)
        return {"opportunities": items}


@router.post("/opportunities/bookmark")
def bookmark_opportunity(payload: OpportunityBookmarkInput, current_user=Depends(get_current_user)):
    """Save or update application pipeline status for an opportunity."""
    opp = next((o for o in OPPORTUNITIES_CATALOG if o["id"] == payload.opportunity_id), None)
    if not opp:
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    uid = current_user["id"]
    now = utc_now()
    with get_db() as db:
        existing = db.execute(
            "SELECT id FROM opportunity_bookmarks WHERE user_id = ? AND opportunity_id = ?",
            (uid, payload.opportunity_id),
        ).fetchone()
        if existing:
            db.execute(
                "UPDATE opportunity_bookmarks SET status = ?, custom_pitch = COALESCE(?, custom_pitch), updated_at = ? WHERE id = ?",
                (payload.status, payload.custom_pitch, now, existing["id"]),
            )
        else:
            db.execute(
                "INSERT INTO opportunity_bookmarks (id, user_id, opportunity_id, status, custom_pitch, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), uid, payload.opportunity_id, payload.status, payload.custom_pitch or "", now),
            )
        ctx = load_student_context(db, uid)
        pulse = compute_career_pulse(ctx)
        if payload.status == "applied":
            db.execute(
                "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, 'opportunity', ?, 2.0, ?, ?)",
                (str(uuid.uuid4()), uid, "Applied to %s (%s)" % (opp["title"], opp["organization"]), pulse["overall_score"], now),
            )
        return {"status": payload.status, "career_pulse": pulse}


@router.post("/opportunities/{opportunity_id}/pitch")
def create_opportunity_pitch(opportunity_id: str, current_user=Depends(get_current_user)):
    """Generate a tailored application pitch for the selected opportunity."""
    opp = next((o for o in OPPORTUNITIES_CATALOG if o["id"] == opportunity_id), None)
    if not opp:
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    uid = current_user["id"]
    with get_db() as db:
        ctx = load_student_context(db, uid)
        match_info = score_opportunity_match(ctx, opp)
        deterministic_pitch = generate_tailored_pitch(ctx, opp, match_info)
        llm_res = ai_provider.generate_text(
            "Write a tight 4-sentence personalized internship/opportunity pitch grounded strictly in the student's verified proof-of-work.",
            "Opportunity: %s at %s\nRequired skills: %s\nBase facts: %s"
            % (opp["title"], opp["organization"], ", ".join(opp["required_skills"]), deterministic_pitch),
            temperature=0.35,
        )
        pitch = llm_res["text"] if llm_res["ok"] else deterministic_pitch
        return {"pitch": pitch, "provider_status": llm_res["status"]}


@router.get("/jobs/interview-prep")
def get_interview_prep(current_user=Depends(get_current_user)):
    """Return project-grounded, role-specific, and STAR behavioral interview prompts."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        role_id = ctx["profile"].get("target_role_id") or "backend-distributed"
        role = ROLE_BY_ID.get(role_id)
        projects = ctx["projects"]

        # Standout Feature: Project-Grounded Technical Interview Questions tied directly to user's builds!
        project_questions = []
        for p in projects[:2]:
            stack = ", ".join(p.get("tech_stack", [])[:3]) or "your chosen stack"
            project_questions.append(
                {
                    "id": "pq-%s-1" % p["id"][:6],
                    "project_id": p["id"],
                    "project_title": p["title"],
                    "type": "Project Deep-Dive",
                    "question": "In '%s' (%s), what happens under 10x concurrent load or partial dependency failure, and how did you design around that bottleneck?"
                    % (p["title"], stack),
                    "focus_area": "Architecture, failure modes, and measurable trade-offs",
                }
            )
            project_questions.append(
                {
                    "id": "pq-%s-2" % p["id"][:6],
                    "project_id": p["id"],
                    "project_title": p["title"],
                    "type": "Code & Data Design",
                    "question": "Walk through the hardest data structure, query, or state-consistency decision you made in '%s'. What alternative did you reject and why?"
                    % p["title"],
                    "focus_area": "Complexity analysis and schema/algorithm choices",
                }
            )

        role_questions = [
            {
                "id": "rq-1",
                "type": "Technical Systems",
                "question": "Explain how you would diagnose and fix an API endpoint whose p95 latency spiked from 40ms to 1,800ms after a database table crossed 5 million rows.",
                "focus_area": "EXPLAIN ANALYZE, indexing, connection pooling, caching",
            },
            {
                "id": "rq-2",
                "type": "API & Auth Design",
                "question": "How do you guarantee idempotency for retryable POST payment or webhook endpoints without blocking throughput?",
                "focus_area": "Idempotency keys, unique constraints, atomic transactions",
            },
        ]

        behavioral_questions = [
            {
                "id": "bq-1",
                "type": "Behavioral (STAR)",
                "question": "Tell me about a technical bug or performance bottleneck that stumped you initially. How did you isolate root cause and prevent regressions?",
                "focus_area": "Situation, Task, Action, measurable Result",
            },
            {
                "id": "bq-2",
                "type": "Behavioral (Ownership)",
                "question": "Describe a project milestone where requirements were ambiguous. How did you scope an MVP and verify it worked?",
                "focus_area": "Scoping trade-offs, communication, testing discipline",
            },
        ]

        return {
            "target_role": role["title"] if role else "Software Engineer",
            "project_questions": project_questions,
            "role_questions": role_questions,
            "behavioral_questions": behavioral_questions,
        }


@router.post("/jobs/interview-evaluate")
def evaluate_interview_answer(payload: InterviewEvaluateInput, current_user=Depends(get_current_user)):
    """Evaluate a single interview answer for depth, metrics, and trade-off reasoning."""
    answer = payload.answer.strip()
    words = len(answer.split())
    if words < 8:
        return {
            "score": 35,
            "verdict": "Too Brief",
            "strengths": ["Attempted response."],
            "improvements": [
                "Expand your answer to 60–150 words covering concrete architecture, trade-offs, and metrics (or Situation-Task-Action-Result for behavioral questions)."
            ],
            "provider_status": ai_provider.get_status(),
        }

    llm_res = ai_provider.generate_text(
        "You are a staff technical interviewer. Score this student's interview answer out of 100 and give 2 strengths + 2 specific improvements.",
        "Question (%s): %s\nCandidate Answer: %s" % (payload.context_type, payload.question, answer),
        temperature=0.3,
    )

    signals = ["latency", "index", "cache", "redis", "trade-off", "atomic", "test", "metric", "result", "complexity", "schema", "retry", "idempoten"]
    hit_count = sum(1 for sig in signals if sig in answer.lower())
    score = min(95, 52 + min(24, words // 4) + hit_count * 6)

    return {
        "score": score,
        "verdict": "Strong Engineering Depth" if score >= 78 else ("Solid Foundation" if score >= 62 else "Needs Concrete Trade-offs"),
        "ai_critique": llm_res["text"] if llm_res["ok"] else None,
        "strengths": [
            "Clear explanation length (%d words)." % words,
            "Referenced %d concrete engineering signals (%s)." % (hit_count, ", ".join(s for s in signals if s in answer.lower())[:60])
            if hit_count
            else "Structured narrative progression.",
        ],
        "improvements": [
            "Quantify before/after numbers (e.g., p95 latency, throughput, or time saved)."
            if not any(ch.isdigit() for ch in answer)
            else "Good use of metrics; also explicitly mention failure/edge-case handling.",
            "State one alternative approach you considered and why you rejected it.",
        ],
        "provider_status": llm_res["status"],
    }


@router.post("/jobs/interview-followup")
def generate_interview_followup(payload: InterviewFollowupInput, current_user=Depends(get_current_user)):
    """Detect missing systems signals in turn 1 and generate a targeted follow-up probe."""
    ans = payload.turn1_answer.strip()
    ans_low = ans.lower()
    has_numbers = any(ch.isdigit() for ch in ans)
    mentions_failure = any(w in ans_low for w in ["fail", "timeout", "fallback", "retry", "circuit", "dead", "crash", "error", "lock"])
    mentions_scale = any(w in ans_low for w in ["redis", "cache", "index", "shard", "pool", "queue", "concurrent", "atomic", "throughput"])

    missing_areas = []
    if not mentions_failure:
        missing_areas.append("failure-mode resilience")
    if not has_numbers:
        missing_areas.append("quantitative benchmarks")
    if not mentions_scale:
        missing_areas.append("concurrency / data-layer scaling")

    llm_res = ai_provider.generate_text(
        "You are a staff engineer conducting a 2-turn technical interview. Based on Turn 1's answer, ask ONE crisp follow-up probe targeting what the candidate omitted (failure modes, concurrency, or benchmarks).",
        "Turn 1 Question: %s\nCandidate Turn 1 Answer: %s\nDetected gaps: %s"
        % (payload.question, ans, ", ".join(missing_areas) or "edge-case verification"),
        temperature=0.35,
    )

    if llm_res["ok"]:
        followup_q = llm_res["text"]
    elif not mentions_failure:
        followup_q = "Follow-up Probe: You described the happy path well, but what happens if your primary store or dependency experiences a 3-second timeout or partial outage under load? How do you prevent cascading failures?"
    elif not has_numbers:
        followup_q = "Follow-up Probe: What exact numbers (p95 latency, memory overhead, or throughput req/s) would prove this design works in production, and how would you benchmark it?"
    else:
        followup_q = "Follow-up Probe: If traffic grows 20x overnight, which single component becomes the bottleneck first—and what concrete trade-off would you make to scale past it?"

    return {
        "followup_question": followup_q,
        "detected_gaps": missing_areas or ["edge-case verification"],
        "provider_status": llm_res["status"],
    }


@router.post("/jobs/interview-finalize")
def finalize_interview_session(payload: InterviewSessionFinalizeInput, current_user=Depends(get_current_user)):
    """Score a 2-turn mock interview session, persist verdict, and update Career Pulse."""
    uid = current_user["id"]
    now = utc_now()
    combined = (payload.turn1_answer + " " + payload.turn2_answer).strip()
    words = len(combined.split())
    signals = [
        "latency", "index", "cache", "redis", "trade-off", "atomic", "test", "metric",
        "result", "complexity", "schema", "retry", "idempoten", "timeout", "fallback", "pool", "lock",
    ]
    hits = [s for s in signals if s in combined.lower()]
    has_metrics = any(ch.isdigit() for ch in combined)

    score = min(97, 48 + min(26, words // 5) + len(hits) * 5 + (6 if has_metrics else 0))
    if score >= 82:
        verdict = "Strong Hire"
    elif score >= 68:
        verdict = "Leaning Hire"
    else:
        verdict = "Needs Depth"

    feedback = {
        "signals_detected": hits,
        "has_quantitative_metrics": has_metrics,
        "total_words": words,
        "strengths": [
            "Completed full 2-turn adaptive probe (%d words across both rounds)." % words,
            ("Demonstrated applied vocabulary across %d systems/engineering concepts (%s)." % (len(hits), ", ".join(hits[:5])))
            if hits
            else "Maintained coherent problem breakdown across follow-up.",
        ],
        "improvements": [
            "Keep quantifying latency/throughput numbers in Turn 1 before the interviewer asks."
            if not any(ch.isdigit() for ch in payload.turn1_answer)
            else "Strong metrics upfront; explicitly contrast 2 design alternatives during Turn 1.",
        ],
    }

    session_id = str(uuid.uuid4())
    with get_db() as db:
        db.execute(
            """INSERT INTO interview_sessions (
                id, user_id, project_id, context_type, turn1_question, turn1_answer,
                turn2_question, turn2_answer, final_score, verdict, feedback_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                session_id, uid, payload.project_id, payload.context_type,
                payload.turn1_question, payload.turn1_answer, payload.turn2_question, payload.turn2_answer,
                score, verdict, json.dumps(feedback), now,
            ),
        )
        ctx = load_student_context(db, uid)
        pulse = compute_career_pulse(ctx)
        db.execute(
            "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, 'interview', ?, 4.0, ?, ?)",
            (str(uuid.uuid4()), uid, "Mock Interview (%s): %s (%d/100)" % (payload.context_type, verdict, score), pulse["overall_score"], now),
        )
        return {
            "session_id": session_id,
            "final_score": score,
            "verdict": verdict,
            "feedback": feedback,
            "career_pulse": pulse,
        }


@router.get("/jobs/interview-history")
def get_interview_history(current_user=Depends(get_current_user)):
    """Return past mock interview sessions and committee verdicts for the student."""
    with get_db() as db:
        rows = db.execute(
            "SELECT * FROM interview_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 10",
            (current_user["id"],),
        ).fetchall()
        sessions = []
        for r in rows:
            d = dict(r)
            d["feedback"] = json.loads(d.pop("feedback_json") or "{}")
            sessions.append(d)
        return {"sessions": sessions}
