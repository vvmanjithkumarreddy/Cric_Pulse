from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Team, Player
from app.schemas import TeamRead, PlayerRead

router = APIRouter(prefix="/api/teams", tags=["teams"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[TeamRead])
def list_teams(db: DbSession):
    return db.scalars(select(Team).order_by(Team.name)).all()


@router.get("/{team_id}/players", response_model=list[PlayerRead])
def list_players(db: DbSession, team_id: int):
    team=db.get(Team,team_id)
    if team is None:
        raise HTTPException(
            status_code = 404,
            detail = "Team not found"
        )

    return db.scalars(select(Player).where(Player.team_id == team_id).order_by(Player.id)).all()