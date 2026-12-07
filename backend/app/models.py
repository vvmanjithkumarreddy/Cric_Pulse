"""SQLAlchemy models: the database tables as Python classes. They mirror db/schema.sql."""

from sqlalchemy import ForeignKey, Identity
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    short_name: Mapped[str] = mapped_column(unique=True)

    # passive_deletes="all": when a team is deleted, leave its players alone and
    # let the foreign key in Postgres refuse the delete if the team has any.
    players: Mapped[list["Player"]] = relationship(back_populates="team", passive_deletes="all")


class Player(Base):
    __tablename__ = "players"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))
    name: Mapped[str]
    role: Mapped[str]

    team: Mapped["Team"] = relationship(back_populates="players")
