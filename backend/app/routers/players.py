from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select

from app.models import Player
from app.routers.teams import DbSession, get_team_or_404
from app.schemas import PlayerCreate, PlayerRead
from app.security import require_admin

router = APIRouter(prefix="/api/players", tags=["players"])


@router.post("",response_model=PlayerRead, status_code=201,dependencies=[Depends(require_admin)])
def create_player(db: DbSession, player_in: PlayerCreate):
    get_team_or_404(db,player_in.team_id)
    player=Player(team_id=player_in.team_id,name=player_in.name,role=player_in.role)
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



