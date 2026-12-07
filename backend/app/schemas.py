"""Pydantic models: the shape of the JSON the API accepts and returns."""

from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


class TeamCreate(BaseModel):
    # Removes spaces at the start and end before checking the lengths.
    model_config = ConfigDict(str_strip_whitespace=True)

    # No id here: Postgres creates it.
    name: str = Field(min_length=1)
    short_name: str = Field(min_length=2, max_length=5)


class TeamRead(BaseModel):
    # Lets Pydantic read values from a SQLAlchemy object (team.name), not only a dict.
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    short_name: str


class PlayerRead(BaseModel):
    # Lets Pydantic read values from a SQLAlchemy object (Player.name), not only a dict.
    model_config = ConfigDict(from_attributes=True)

    id: int
    team_id: int
    name: str
    role: str

class PlayerCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    # No id here postgres creates it.
    team_id: int
    name: str = Field(min_length=1)
    role: Literal["batter", "bowler", "all_rounder", "wicket_keeper"]

