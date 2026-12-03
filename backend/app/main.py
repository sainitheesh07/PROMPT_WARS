import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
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
    allow_origins=settings.CORS_ORIGINS + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    init_db()
    with get_db() as db:
        ensure_demo_user(db)


@app.get("/health")
def health_check():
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
    if full_path.startswith("api/") or full_path == "api":
        raise HTTPException(status_code=404, detail="API endpoint not found")
    index_file = os.path.join(FRONTEND_DIST, "index.html")
    if os.path.isfile(index_file):
        candidate = os.path.join(FRONTEND_DIST, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(index_file)
    return {"service": "CareerOS API", "docs": "/docs"}
