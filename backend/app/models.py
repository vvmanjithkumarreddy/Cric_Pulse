"""SQLAlchemy models: the database tables as Python classes. Alembic compares them with the database."""

from datetime import datetime, date

from sqlalchemy import DateTime, ForeignKey, Identity, Index, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    type_annotation_map = {str: Text}


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    short_name: Mapped[str] = mapped_column(unique=True)
    home_ground: Mapped[str | None]

    # passive_deletes="all": when a team is deleted, leave its players alone and
    # let the foreign key in Postgres refuse the delete if the team has any.
    players: Mapped[list["Player"]] = relationship(back_populates="team", passive_deletes="all")


class Player(Base):
    __tablename__ = "players"
    __table_args__ = (UniqueConstraint("team_id", "name"),)

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))
    name: Mapped[str]
    role: Mapped[str]
    date_of_birth: Mapped[date | None]
    birth_place: Mapped[str | None]
    country: Mapped[str | None]

    team: Mapped["Team"] = relationship(back_populates="players")


class Match(Base):
    __tablename__ = "matches"
    __table_args__ = (Index("matches_status_start_idx", "status", "start_time"),)
    # The CHECK rules (team1 <> team2, overs 1 to 50, status values) live in
    # migrations/versions/. Postgres enforces them, so they are not repeated here.
    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    team1_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))
    team2_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))
    venue: Mapped[str]
    # timezone=True matches timestamptz, so Python gets a datetime that knows its time zone.
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # server_default: Postgres fills these in when the INSERT leaves them out.
    overs_limit: Mapped[int] = mapped_column(server_default="20")
    status: Mapped[str] = mapped_column(server_default="upcoming")
    result_text: Mapped[str | None]

    # Two foreign keys point at teams, so each relationship names the one it uses.
    team1: Mapped["Team"] = relationship(foreign_keys=[team1_id])
    team2: Mapped["Team"] = relationship(foreign_keys=[team2_id])

    innings: Mapped[list["Innings"]] = relationship(back_populates="match", order_by="Innings.innings_number")


class Innings(Base):
    __tablename__ = "innings"
    __table_args__ = (UniqueConstraint("match_id", "innings_number"),)

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    innings_number: Mapped[int]
    batting_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))
    bowling_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))

    batting_team: Mapped["Team"] = relationship(foreign_keys=[batting_team_id])
    bowling_team: Mapped["Team"] = relationship(foreign_keys=[bowling_team_id])

    match: Mapped["Match"] = relationship(back_populates="innings")


class Delivery(Base):
    __tablename__ = "deliveries"
    __table_args__ = (UniqueConstraint("innings_id", "seq"),)

    id: Mapped[int] = mapped_column(Identity(always=True),primary_key=True)
    innings_id: Mapped[int] = mapped_column(ForeignKey("innings.id", ondelete="CASCADE"))
    seq: Mapped[int]
    over_number: Mapped[int]
    ball_number: Mapped[int]
    striker_id: Mapped[int] = mapped_column(ForeignKey("players.id"))
    non_striker_id: Mapped[int] = mapped_column(ForeignKey("players.id"))
    bowler_id: Mapped[int] = mapped_column(ForeignKey("players.id"))
    runs_batter: Mapped[int] = mapped_column(server_default="0")
    runs_extras: Mapped[int] = mapped_column(server_default="0")
    extra_type: Mapped[str | None]
    wicket_type: Mapped[str | None]
    player_out_id: Mapped[int | None] = mapped_column(ForeignKey("players.id"))