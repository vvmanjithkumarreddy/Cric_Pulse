import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm

from app.config import settings
from app.schemas import AdminRead, Token
from app.security import create_access_token, password_hash, require_admin

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=Token)
def login(form_data: Annotated[OAuth2PasswordRequestForm, Depends()]):
    # form_data.username and form_data.password come from the login form.

    # TODO 1: username_ok = compare form_data.username with settings.admin_username
    #         using secrets.compare_digest(a, b)
    username_ok = secrets.compare_digest(form_data.username.encode(),settings.admin_username.encode())

    # TODO 2: password_ok = password_hash.verify(typed password, settings.admin_password_hash)
    password_ok = password_hash.verify(form_data.password, settings.admin_password_hash)

    # TODO 3: if not (username_ok and password_ok): raise HTTPException with
    #         status 401, detail "Incorrect username or password",
    #         headers={"WWW-Authenticate": "Bearer"}
    if not (username_ok and password_ok):
        raise HTTPException(status_code=401, detail="Incorrect username or password", headers={"WWW-Authenticate": "Bearer"})

    # TODO 4: return Token(access_token=create_access_token(...), token_type="bearer")

    return Token(access_token=create_access_token(form_data.username), token_type="bearer")


@router.get("/me", response_model=AdminRead)
def read_me(username: Annotated[str, Depends(require_admin)]):
    # require_admin already did all the checking; if we get here, the token is good.
    # TODO 5: return AdminRead(...)
    return AdminRead(username=username)