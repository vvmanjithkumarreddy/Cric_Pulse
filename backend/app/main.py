from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import teams, players

app = FastAPI(title="Boundary Board API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5500","http://127.0.0.1:5500"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(teams.router)
app.include_router(players.router)