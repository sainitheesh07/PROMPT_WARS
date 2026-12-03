import json
import re
import uuid
from fastapi import APIRouter, Depends, HTTPException, status

from app.database import get_db
from app.models.schemas import UserLogin, UserRegister
from app.services.auth_service import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.services.scoring_engine import load_student_context, utc_now
from app.services.seed_service import ensure_demo_user, seed_demo_user

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug or "student"


@router.post("/register")
def register(payload: UserRegister):
    """Register a new student account and issue an access token."""
    email = payload.email.strip().lower()
    with get_db() as db:
        exists = db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if exists:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

        base_username = _slugify(payload.username or payload.full_name)
        username = base_username
        suffix = 1
        while db.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone():
            username = "%s-%d" % (base_username, suffix)
            suffix += 1

        user_id = str(uuid.uuid4())
        now = utc_now()
        db.execute(
            "INSERT INTO users (id, email, username, password_hash, full_name, is_demo, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
            (user_id, email, username, hash_password(payload.password), payload.full_name.strip(), now),
        )
        db.execute(
            """INSERT INTO student_profiles (
                user_id, portfolio_slug, interests_json, career_personality_json, onboarding_completed, updated_at
            ) VALUES (?, ?, '[]', '{}', 0, ?)""",
            (user_id, username, now),
        )
        token = create_access_token(user_id, email)
        ctx = load_student_context(db, user_id)
        return {"access_token": token, "token_type": "bearer", "user": ctx["user"], "profile": ctx["profile"]}


@router.post("/login")
def login(payload: UserLogin):
    """Authenticate an existing student account and return a JWT token."""
    email = payload.email.strip().lower()
    with get_db() as db:
        row = db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not row or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
        token = create_access_token(row["id"], row["email"])
        ctx = load_student_context(db, row["id"])
        return {"access_token": token, "token_type": "bearer", "user": ctx["user"], "profile": ctx["profile"]}


@router.post("/demo")
def demo_login():
    """Sign in to the seeded demo student workspace."""
    with get_db() as db:
        demo_id = ensure_demo_user(db)
        row = db.execute("SELECT id, email FROM users WHERE id = ?", (demo_id,)).fetchone()
        token = create_access_token(row["id"], row["email"])
        ctx = load_student_context(db, demo_id)
        return {"access_token": token, "token_type": "bearer", "user": ctx["user"], "profile": ctx["profile"]}


@router.post("/demo-reset")
def demo_reset():
    """Reset the demo student workspace to its clean initial state."""
    with get_db() as db:
        demo_id = seed_demo_user(db)
        row = db.execute("SELECT id, email FROM users WHERE id = ?", (demo_id,)).fetchone()
        token = create_access_token(row["id"], row["email"])
        ctx = load_student_context(db, demo_id)
        return {"access_token": token, "token_type": "bearer", "user": ctx["user"], "profile": ctx["profile"]}


@router.get("/me")
def me(current_user=Depends(get_current_user)):
    """Return the authenticated student's user and profile records."""
    with get_db() as db:
        ctx = load_student_context(db, current_user["id"])
        return {"user": ctx["user"], "profile": ctx["profile"]}
