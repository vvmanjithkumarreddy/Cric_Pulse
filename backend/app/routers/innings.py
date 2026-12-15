from fastapi import APIRouter, HTTPException, Depends
from app.security import require_admin
from sqlalchemy import text, select

from app.models import Innings, Delivery, Player
from app.routers.teams import DbSession
from app.schemas import Scorecard, DeliveryRead, DeliveryCreate
from app.config import PROJECT_ROOT

router = APIRouter(prefix="/api/innings", tags=["innings"])
QUERIES = PROJECT_ROOT / "db" / "queries"
TOTAL_SQL = text((QUERIES / "innings_total.sql").read_text())
BATTING_SQL = text((QUERIES / "batting_scorecard.sql").read_text())
BOWLING_SQL = text((QUERIES / "bowling_scorecard.sql").read_text())
#read_text() reads the whole .sql file into a python string
#text() wraps that string so SQLAlchemy can run it


@router.get("/{innings_id}/scorecard",response_model=Scorecard)
def show_scorecard(db: DbSession, innings_id: int):
    innings=db.get(Innings,innings_id)
    if innings is None:
        raise HTTPException(status_code=404, detail="Innings not found")
    params = {"innings_id": innings_id}
    total = db.execute(TOTAL_SQL, params).mappings().one()
    batting = db.execute(BATTING_SQL,params).mappings().all()
    bowling = db.execute(BOWLING_SQL,params).mappings().all()
    return {
        "innings_id": innings_id,
        "total": total,
        "batting": batting,
        "bowling": bowling
    }


@router.get("/{innings_id}/deliveries",response_model=list[DeliveryRead])
def show_deliveries(db: DbSession, innings_id: int):
    innings=db.get(Innings,innings_id)
    if innings is None:
        raise HTTPException(status_code=404, detail="Innings not found")
    query = select(Delivery).where(Delivery.innings_id==innings_id).order_by(Delivery.seq)
    return db.scalars(query).all()


@router.post("/{innings_id}/deliveries",status_code=201,response_model=DeliveryRead, dependencies=[Depends(require_admin)])
def add_delivery(db: DbSession, innings_id: int, delivery_in: DeliveryCreate):
    innings=db.get(Innings,innings_id)
    if innings is None:
        raise HTTPException(status_code=404, detail="Innings not found")

    if(innings.match.status!="live"):
        raise HTTPException(status_code=409, detail="The match is not live so cannot record a ball")

    if(innings.match.innings[-1].id!=innings.id):
        raise HTTPException(status_code=409, detail="Only the latest innings can be scored")

    
    total = db.execute(TOTAL_SQL, {"innings_id": innings_id}).mappings().one()

    overs, balls = total["overs"].split(".")
    legal_balls = int(overs)*6+int(balls)

    innings_over_target = False

    if innings.innings_number ==2:
        first_innings_id = innings.match.innings[0].id
        first_total = db.execute(TOTAL_SQL, {"innings_id": first_innings_id}).mappings().one()
        innings_over_target = total["runs"] > first_total["runs"]

    if legal_balls >= innings.match.overs_limit * 6 or total["wickets"]>=10 or innings_over_target:
        raise HTTPException(status_code=409, detail="The innings is over")


    for batter_id in (delivery_in.striker_id,delivery_in.non_striker_id):
        player = db.get(Player,batter_id)
        if player is None or player.team_id != innings.batting_team_id:
            raise HTTPException(status_code=422, detail="Batters must be from the batting team")

    player = db.get(Player,delivery_in.bowler_id)
    if player is None or player.team_id != innings.bowling_team_id:
        raise HTTPException(status_code=422, detail="Bowler must be from the bowling team")

    query = select(Delivery).where(Delivery.innings_id == innings_id, Delivery.player_out_id.in_([delivery_in.striker_id,delivery_in.non_striker_id])).limit(1)
    res = db.scalars(query).first()

    if res is not None:
        raise HTTPException(status_code=409, detail="A batter in this delivery is already out")


    query = select(Delivery).where(Delivery.innings_id==innings_id).order_by(Delivery.seq.desc()).limit(1)
    last = db.scalars(query).first()

    if last is None:
        seq=1
        over_number=0
        ball_number=1
    elif(last.extra_type=="wide" or last.extra_type=="no_ball"):
        seq=last.seq+1
        over_number=last.over_number
        ball_number=last.ball_number
    elif(last.ball_number==6):
        seq=last.seq+1
        over_number=last.over_number+1
        ball_number=1
    else:
        seq=last.seq+1
        over_number=last.over_number
        ball_number=last.ball_number+1

    new_delivery = Delivery(
        innings_id=innings_id,
        seq=seq,
        over_number=over_number,
        ball_number=ball_number,
        striker_id=delivery_in.striker_id,
        non_striker_id=delivery_in.non_striker_id,
        bowler_id=delivery_in.bowler_id,
        runs_batter=delivery_in.runs_batter,
        runs_extras=delivery_in.runs_extras,
        extra_type=delivery_in.extra_type,
        wicket_type=delivery_in.wicket_type,
        player_out_id=delivery_in.player_out_id
    )

    db.add(new_delivery)
    db.commit()
    db.refresh(new_delivery)
    return new_delivery


@router.delete("/{innings_id}/deliveries/last", status_code=204, dependencies=[Depends(require_admin)])
def undo_last_delivery(db: DbSession, innings_id: int):
    innings=db.get(Innings,innings_id)
    if innings is None:
        raise HTTPException(status_code=404, detail="Innings not found")

    if(innings.match.status!="live"):
            raise HTTPException(status_code=409, detail="The match is not live so cannot undo a ball")
    
    query = select(Delivery).where(Delivery.innings_id==innings_id).order_by(Delivery.seq.desc()).limit(1)
    last = db.scalars(query).first()

    if last is None:
        raise HTTPException(status_code=409, detail="This innings has no deliveries")

    db.delete(last)
    db.commit()