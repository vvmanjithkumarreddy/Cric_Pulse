from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Team, Player
from app.schemas import TeamCreate, TeamRead, PlayerRead
from app.security import require_admin

router = APIRouter(prefix="/api/teams", tags=["teams"])

DbSession = Annotated[Session, Depends(get_db)]

def get_team_or_404(db: Session, team_id: int) -> Team:
    team = db.get(Team, team_id)
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found")
    return team


@router.get("", response_model=list[TeamRead])
def list_teams(db: DbSession):
    return db.scalars(select(Team).order_by(Team.name)).all()


@router.post("", response_model=TeamRead, status_code=201, dependencies=[Depends(require_admin)])
def create_team(team_in: TeamCreate, db: DbSession):
    team = Team(name=team_in.name, short_name=team_in.short_name, home_ground=team_in.home_ground)
    db.add(team)
    try:
        db.commit()  # the INSERT runs here
    except IntegrityError:  # Postgres refused it: a UNIQUE rule was broken
        db.rollback()
        raise HTTPException(status_code=409, detail="Team name or short name already exists")
    db.refresh(team)  # read the saved row back, including its new id
    return team


@router.get("/{team_id}",response_model=TeamRead)
def show_team(db: DbSession, team_id: int):
    return get_team_or_404(db, team_id)
    

@router.put("/{team_id}",response_model=TeamRead,dependencies=[Depends(require_admin)])
def update_team(db: DbSession, team_id: int, team_in: TeamCreate):
    team=get_team_or_404(db, team_id)
    team.name = team_in.name
    team.short_name = team_in.short_name
    team.home_ground = team_in.home_ground
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code = 409,
            detail = "Team name or short name already exists"
        )
    return team

@router.delete("/{team_id}",status_code=204, dependencies=[Depends(require_admin)])
def delete_team(db: DbSession, team_id: int):
    team=get_team_or_404(db, team_id)
    
    try:
        db.delete(team)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code = 409,
            detail = "Team is in use"
        )
    


@router.get("/{team_id}/players", response_model=list[PlayerRead])
def list_players(db: DbSession, team_id: int):
    get_team_or_404(db, team_id)

    return db.scalars(select(Player).where(Player.team_id == team_id).order_by(Player.id)).all()