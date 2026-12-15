from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    # Reads DATABASE_URL from the .env file in the project root.
    model_config = SettingsConfigDict(env_file=PROJECT_ROOT / ".env", extra="ignore")

    database_url: str
    sql_echo: bool = False  
    admin_username: str
    admin_password_hash: str
    jwt_secret: str
    token_expire_minutes: int = 60
    cors_origins: list[str] = ["http://localhost:5500","http://127.0.0.1:5500"]

settings = Settings()
