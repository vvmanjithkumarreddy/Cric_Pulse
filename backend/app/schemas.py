"""Pydantic models: the shape of the JSON the API accepts and returns."""

from pydantic import BaseModel, ConfigDict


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
