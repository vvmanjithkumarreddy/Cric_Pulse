from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy import select
from typing import Literal
from sqlalchemy.orm import selectinload, Session

from app.models import Match, Innings
from app.routers.teams import DbSession, get_team_or_404
from app.schemas import MatchRead, MatchDetail, MatchCreate, MatchStatusUpdate, InningsRead, InningsCreate
from app.security import require_admin

router = APIRouter(prefix="/api/matches", tags=["matches"])

NEXT_STATUS = {
        "upcoming":"live",
        "live":"completed"
    }


def get_match_or_404(db: Session, match_id: int) -> Match:
    match = db.get(Match, match_id)
    if match is None:
        raise HTTPException(status_code=404, detail="Match not found")
    return match


@router.get("",response_model=list[MatchRead])
def show_matches(db: DbSession,status: Literal["upcoming","live","completed"] | None = None):
    stmt=select(Match).order_by(Match.start_time).options(selectinload(Match.team1),selectinload(Match.team2))
    if status is not None:
        stmt = stmt.where(Match.status==status)
    return db.scalars(stmt).all()

@router.post("",response_model=MatchRead,status_code=201,dependencies=[Depends(require_admin)])
def create_match(db: DbSession, match_in: MatchCreate):
    get_team_or_404(db,match_in.team1_id)
    get_team_or_404(db,match_in.team2_id)
    match=Match(
        team1_id=match_in.team1_id,
        team2_id=match_in.team2_id,
        venue=match_in.venue,
        start_time=match_in.start_time,
        overs_limit=match_in.overs_limit
    )
    db.add(match)
    db.commit()
    db.refresh(match)
    return match


@router.put("/{match_id}",response_model=MatchRead,dependencies=[Depends(require_admin)])
def update_match(db: DbSession, match_in: MatchCreate,match_id:int):
    match = get_match_or_404(db,match_id)
    if(match.status!="upcoming"):
        raise HTTPException(status_code=409,detail="Only upcoming matches can be edited")

    get_team_or_404(db,match_in.team1_id)
    get_team_or_404(db,match_in.team2_id)

    match.team1_id=match_in.team1_id
    match.team2_id=match_in.team2_id
    match.venue=match_in.venue
    match.start_time=match_in.start_time
    match.overs_limit=match_in.overs_limit

    db.commit()
    db.refresh(match)
    return match



@router.get("/{match_id}", response_model=MatchDetail)
def show_match_details(match_id: int, db: DbSession):
    stmt = (
        select(Match)
        .where(Match.id == match_id)
        .options(
            selectinload(Match.team1),
            selectinload(Match.team2),
            selectinload(Match.innings).selectinload(Innings.batting_team),
            selectinload(Match.innings).selectinload(Innings.bowling_team),
        )
    )
    match = db.scalar(stmt)
    if match is None:
        raise HTTPException(status_code=404, detail="Match not found")
    return match


@router.patch("/{match_id}/status", response_model=MatchRead, dependencies=[Depends(require_admin)])
def change_match_status(db: DbSession, match_id: int, status_in: MatchStatusUpdate):
    match=get_match_or_404(db,match_id)

    if NEXT_STATUS.get(match.status)!=status_in.status:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot change status from {match.status} to {status_in.status}"
        )

    match.status = status_in.status
    match.result_text = status_in.result_text

    db.commit()
    db.refresh(match)
    return match


@router.delete("/{match_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_match(db: DbSession, match_id: int):
    match=get_match_or_404(db,match_id)

    if(match.status!="upcoming"):
        raise HTTPException(status_code=409,detail=f"The match is {match.status} and cannot be deleted")

    db.delete(match)
    db.commit()


@router.post("/{match_id}/innings",response_model=InningsRead, status_code=201, dependencies=[Depends(require_admin)])
def create_innings(db: DbSession, match_id: int, innings_in: InningsCreate):
    match=get_match_or_404(db,match_id)

    if(match.status!="live"):
        raise HTTPException(status_code=409,detail="The match is not live so cannot create innings")

    batting_id = innings_in.batting_team_id

    if(batting_id not in (match.team1_id,match.team2_id)):
        raise HTTPException(status_code=422,detail="The batting team is not playing in this match")
    
    innings_count=len(match.innings)

    if(innings_count==2):
        raise HTTPException(status_code=409, detail="The match already has two innings")

    if(innings_count==1 and match.innings[0].batting_team_id==batting_id):
        raise HTTPException(status_code=409, detail="The team has already batted in innings 1")

    bowling_id = match.team2_id if batting_id == match.team1_id else match.team1_id

    innings=Innings(match_id=match_id,innings_number=innings_count+1,batting_team_id=batting_id,bowling_team_id=bowling_id)

    db.add(innings)
    db.commit()
    db.refresh(innings)
    return innings



    
        
        

    

    




