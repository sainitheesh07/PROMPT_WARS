import os
import time
from collections import defaultdict, deque
from threading import Lock
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import get_db, init_db
from app.routers import agent, auth, discovery, learning, opportunities, profile, projects, roadmap
from app.services.seed_service import ensure_demo_user

app = FastAPI(
    title="CareerOS API",
    description="AI-powered Career Operating System — From Career Confusion to Career Clarity",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"^https://prompt-wars[a-z0-9-]*\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.add_middleware(GZipMiddleware, minimum_size=500)


_RATE_LIMIT_LOCK = Lock()
_RATE_LIMIT_BUCKETS = defaultdict(deque)
_RATE_LIMITED_PATHS = {"/api/auth/login", "/api/auth/register", "/api/auth/demo", "/api/agent/chat"}


def _is_rate_limited(client_ip: str, path: str, max_requests: int = 30, window_seconds: int = 60) -> bool:
    """Sliding-window in-memory rate limit check for sensitive endpoints."""
    now = time.monotonic()
    key = (client_ip, path)
    with _RATE_LIMIT_LOCK:
        bucket = _RATE_LIMIT_BUCKETS[key]
        while bucket and now - bucket[0] > window_seconds:
            bucket.popleft()
        if len(bucket) >= max_requests:
            return True
        bucket.append(now)
        return False


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Enforce rate limiting on auth/AI paths and attach HTTP security headers."""
    if request.method == "POST" and request.url.path in _RATE_LIMITED_PATHS:
        client_ip = request.client.host if request.client else "unknown"
        if _is_rate_limited(client_ip, request.url.path):
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please wait a moment and try again."},
            )
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    return response


@app.on_event("startup")
def on_startup():
    """Initialize relational schema and ensure the demo persona exists."""
    init_db()
    with get_db() as db:
        ensure_demo_user(db)


@app.get("/health")
def health_check():
    """Return service health metadata for readiness probes."""
    return {"status": "ok", "service": "CareerOS"}


app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(profile.portfolio_router)
app.include_router(discovery.router)
app.include_router(roadmap.router)
app.include_router(learning.router)
app.include_router(projects.router)
app.include_router(opportunities.router)
app.include_router(agent.router)

# Serve built Vite SPA when deployed as a single Cloud Run container
FRONTEND_DIST = os.path.abspath(
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "frontend", "dist")
)
ASSETS_DIR = os.path.join(FRONTEND_DIST, "assets")
if os.path.isdir(ASSETS_DIR):
    app.mount("/assets", StaticFiles(directory=ASSETS_DIR), name="assets")


@app.get("/{full_path:path}")
def serve_spa(full_path: str):
    """Serve static frontend assets safely within FRONTEND_DIST or fall back to index.html."""
    if full_path.startswith("api/") or full_path == "api":
        raise HTTPException(status_code=404, detail="API endpoint not found")
    index_file = os.path.join(FRONTEND_DIST, "index.html")
    if os.path.isfile(index_file):
        clean_rel = full_path.lstrip("/\\")
        candidate = os.path.abspath(os.path.join(FRONTEND_DIST, clean_rel))
        if (
            clean_rel
            and os.path.commonpath([FRONTEND_DIST, candidate]) == FRONTEND_DIST
            and os.path.isfile(candidate)
        ):
            return FileResponse(candidate)
        return FileResponse(index_file)
    return {"service": "CareerOS API", "docs": "/docs"}
