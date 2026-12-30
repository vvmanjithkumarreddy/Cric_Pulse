from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select, text

from app.models import Player
from app.routers.teams import DbSession, get_team_or_404
from app.schemas import PlayerCreate, PlayerRead, PlayerProfile
from app.security import require_admin
from app.config import PROJECT_ROOT

router = APIRouter(prefix="/api/players", tags=["players"])
QUERIES = PROJECT_ROOT / "db" / "queries"
PLAYER_BATTING_CAREER = text((QUERIES / "player_batting_career.sql").read_text())
PLAYER_BOWLING_CAREER = text((QUERIES / "player_bowling_career.sql").read_text())
PLAYER_RECENT_MATCHES = text((QUERIES / "player_recent_matches.sql").read_text())


@router.post("",response_model=PlayerRead, status_code=201,dependencies=[Depends(require_admin)])
def create_player(db: DbSession, player_in: PlayerCreate):
    get_team_or_404(db,player_in.team_id)
    player=Player(team_id=player_in.team_id,name=player_in.name,role=player_in.role,date_of_birth=player_in.date_of_birth,birth_place=player_in.birth_place,country=player_in.country)
    db.add(player)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409,detail="Player already exists in this team")
    db.refresh(player)
    return player

@router.get("/{player_id}",response_model=PlayerRead)
def show_player(db: DbSession, player_id: int):
    player=db.get(Player,player_id)
    if player is None:
        raise HTTPException(status_code=404,detail="Player not found")
    return player


@router.put("/{player_id}",response_model=PlayerRead,dependencies=[Depends(require_admin)])
def update_player(db: DbSession,player_id:int, player_in: PlayerCreate):
    player=db.get(Player,player_id)
    if player is None:
        raise HTTPException(status_code=404,detail="Player not found")
    get_team_or_404(db,player_in.team_id)
    player.team_id=player_in.team_id
    player.name=player_in.name
    player.role=player_in.role
    player.birth_place=player_in.birth_place
    player.date_of_birth=player_in.date_of_birth
    player.country=player_in.country
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Player already exists in this team"
        )
    return player


@router.delete("/{player_id}",status_code=204,dependencies=[Depends(require_admin)])
def delete_player(db: DbSession, player_id:int):
    player=db.get(Player,player_id)
    if player is None:
        raise HTTPException(status_code=404,detail="Player not found")
    try:
        db.delete(player)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409,detail="Player is in use")


@router.get("/{player_id}/profile",response_model=PlayerProfile)
def show_player_profile(db: DbSession, player_id:int):
    player=db.get(Player,player_id)
    if player is None:
        raise HTTPException(status_code=404,detail="Player not found")
    params = {"player_id": player_id}
    batting_career = db.execute(PLAYER_BATTING_CAREER, params).mappings().one()
    bowling_career = db.execute(PLAYER_BOWLING_CAREER,params).mappings().one()
    recent_matches = db.execute(PLAYER_RECENT_MATCHES,params).mappings().all()
    return {
        "player": player,
        "batting": batting_career,
        "bowling": bowling_career,
        "recent": recent_matches
    }
    






