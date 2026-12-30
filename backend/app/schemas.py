"""Pydantic models: the shape of the JSON the API accepts and returns."""

from pydantic import BaseModel, ConfigDict, Field, AwareDatetime, model_validator, field_validator, computed_field
from typing import Literal
from datetime import datetime, date


class TeamCreate(BaseModel):
    # Removes spaces at the start and end before checking the lengths.
    model_config = ConfigDict(str_strip_whitespace=True)

    # No id here: Postgres creates it.
    name: str = Field(min_length=1)
    short_name: str = Field(min_length=2, max_length=5)
    home_ground: str | None = Field(default=None, min_length=1)


class TeamRead(BaseModel):
    # Lets Pydantic read values from a SQLAlchemy object (team.name), not only a dict.
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    short_name: str
    home_ground: str | None


class PlayerCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    # No id here postgres creates it.
    team_id: int
    name: str = Field(min_length=1)
    role: Literal["batter", "bowler", "all_rounder", "wicket_keeper"]
    date_of_birth: date | None = None
    birth_place: str | None = Field(default=None,min_length=1)
    country: str | None = Field(default=None,min_length=1)

    @field_validator("date_of_birth")
    @classmethod
    def check_dob(cls, d: date | None):
        if d is None:
            return d
        elif d > date.today():
            raise ValueError("Player Date of Birth cannot be in the future")
        else:
            return d


class PlayerRead(BaseModel):
    # Lets Pydantic read values from a SQLAlchemy object (Player.name), not only a dict.
    model_config = ConfigDict(from_attributes=True)

    id: int
    team_id: int
    name: str
    role: str
    date_of_birth: date | None
    birth_place: str | None
    country: str | None


class MatchCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    team1_id: int
    team2_id: int
    venue: str = Field(min_length=1)
    start_time: AwareDatetime
    overs_limit: int = Field(20, ge=1,le=50)

    @model_validator(mode="after")
    def check_teams(self):
        if self.team1_id == self.team2_id:
            raise ValueError("Two teams playing should be different")
        return self


class MatchRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    team1: TeamRead
    team2: TeamRead
    venue: str
    start_time: datetime
    overs_limit: int 
    status: str
    result_text: str | None


class InningsCreate(BaseModel):
    batting_team_id: int


class InningsRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    innings_number: int
    batting_team: TeamRead
    bowling_team: TeamRead


class MatchDetail(MatchRead):
    innings: list[InningsRead]


class InningsTotal(BaseModel):
    runs: int
    wickets: int
    overs: str
    extras: int
    wides: int
    no_balls: int
    byes: int
    leg_byes: int


class BattingRow(BaseModel):
    player_id: int
    name: str
    runs: int
    balls: int
    fours: int
    sixes: int
    strike_rate: float | None
    how_out: str
    out_to_bowler: str | None


class BowlingRow(BaseModel):
    player_id: int
    name: str
    overs: str
    maidens: int
    runs: int
    wickets: int
    economy: float | None
    wides: int
    no_balls: int


class Scorecard(BaseModel):
    innings_id: int
    total: InningsTotal
    batting: list[BattingRow]
    bowling: list[BowlingRow]


class Token(BaseModel):
    access_token: str
    token_type: str


class AdminRead(BaseModel):
    username: str


class MatchStatusUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    status: Literal["live","completed"]
    result_text: str | None = None

    @model_validator(mode="after")
    def check_match(self):
        if self.status=="completed" and not self.result_text:
            raise ValueError("The match is completed but there is no result")
        if self.status=="live" and self.result_text is not None:
            raise ValueError("The match is not completed but there is a result")
        return self


class DeliveryCreate(BaseModel):
    striker_id: int
    non_striker_id: int
    bowler_id: int
    runs_batter: int = Field(default=0,ge=0,le=6)
    runs_extras: int = Field(default=0,ge=0)
    extra_type: Literal["wide","no_ball","bye","leg_bye"] | None = None
    wicket_type: Literal["bowled","caught","lbw","run_out","stumped","hit_wicket"] | None = None
    player_out_id: int | None = None

    @model_validator(mode="after")
    def check_delivery(self):
        if(self.striker_id==self.non_striker_id):
            raise ValueError("The striker and non-striker can't be the same player")
        if((self.extra_type is None)!=(self.runs_extras==0)):
            raise ValueError("An extra needs runs_extras above 0, and runs_extras above 0 needs an extra_type")
        if(self.runs_batter>0 and self.extra_type in ("wide","bye","leg_bye")):
            raise ValueError("The batter can't score runs off a wide, bye or leg bye")
        if((self.player_out_id is None)!=(self.wicket_type is None)):
            raise ValueError("A wicket needs both wicket_type and player_out_id")
        if(self.player_out_id is not None):
            if(self.player_out_id not in (self.striker_id,self.non_striker_id)):
                raise ValueError("The player out must be the striker or the non-striker")
            if(self.wicket_type!="run_out" and self.player_out_id!=self.striker_id):
                raise ValueError("Only a run out can dismiss the non-striker")
            if(self.extra_type=="no_ball" and self.wicket_type!="run_out"):
                raise ValueError("The only wicket on a no-ball is a run out")
            if(self.extra_type=="wide" and self.wicket_type not in ("run_out","stumped")):
                raise ValueError("The only wickets on a wide are a run out or a stumping")
            if self.wicket_type != "run_out":
                expected_extras = 1 if self.extra_type == "wide" else 0
                if self.runs_batter!=0 or self.runs_extras!=expected_extras:        
                    raise ValueError("No runs can be scored on a wicket that isn't a run out")
        return self


class DeliveryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id:int
    innings_id: int
    seq: int
    over_number: int
    ball_number: int
    striker_id: int
    non_striker_id: int
    bowler_id: int
    runs_batter: int 
    runs_extras: int 
    extra_type: str | None
    wicket_type: str | None
    player_out_id: int | None 


class BattingCareer(BaseModel):
    matches: int
    innings: int
    runs: int
    balls: int
    not_outs: int
    highest: int | None
    highest_not_out: bool | None
    average: float | None
    strike_rate: float | None
    fours: int 
    sixes: int
    fifties: int
    hundreds: int 


class BowlingCareer(BaseModel):
    matches: int
    innings: int
    overs: str
    runs: int
    wickets: int
    best_wickets: int | None
    best_runs: int | None
    average: float | None
    economy: float | None


class RecentMatch(BaseModel):
    match_id: int
    start_time: AwareDatetime
    status: str
    opponent: str
    runs: int | None
    balls: int | None
    out: bool | None
    wickets: int | None
    runs_conceded: int | None
    overs: str | None


class PlayerWithTeam(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    date_of_birth: date | None
    birth_place: str | None
    role: str
    team: TeamRead
    country: str | None
    @computed_field
    @property
    def age(self) -> int | None:
        if self.date_of_birth is None:
            return None
        t = date.today()
        return t.year - self.date_of_birth.year - ((t.month, t.day) < (self.date_of_birth.month,self.date_of_birth.day))


class PlayerProfile(BaseModel):
    player: PlayerWithTeam
    batting: BattingCareer
    bowling: BowlingCareer
    recent: list[RecentMatch]

