from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.routers import teams, players, matches, innings, auth, health
from app.config import settings, PROJECT_ROOT
app = FastAPI(title="CricPulse")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(teams.router)
app.include_router(players.router)
app.include_router(matches.router)
app.include_router(innings.router)
app.include_router(auth.router)
app.include_router(health.router)

app.mount("/", StaticFiles(directory=PROJECT_ROOT / "frontend", html=True), name="frontend")