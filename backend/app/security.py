"""Security helpers for the admin login: password checks, tokens, and the guard.

There are no routes here. The endpoints in routers/auth.py use these to log in, and every
write route uses require_admin to refuse requests without a valid token.
"""

from datetime import datetime, timedelta, timezone
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from pwdlib import PasswordHash

from app.config import settings

# One constant for both encode and decode, so they can never disagree.
ALGORITHM = "HS256"

# Argon2id with today's recommended settings. Made once and reused.
# The login route calls password_hash.verify(typed_password, stored_hash).
password_hash = PasswordHash.recommended()

# Reads the "Authorization: Bearer <token>" header and returns just <token>.
# If the header is missing it answers 401 itself, before our code runs.
# tokenUrl tells the Authorize button in /docs where to send the login form.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def create_access_token(username: str) -> str:
    """Make a signed token that says 'this is <username>' until it expires."""
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.token_expire_minutes)
    # "sub" (subject) = who the token is for; "exp" = when it stops working.
    # PyJWT turns the datetime into a Unix timestamp for us.
    payload = {"sub": username, "exp": expire}
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)


def require_admin(token: Annotated[str, Depends(oauth2_scheme)]) -> str:
    """Dependency for protected routes: returns the admin's username, or raises 401."""
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        # The standard 401 reply tells the client which kind of auth to use.
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        # Checks the signature with our secret, and checks "exp" for us.
        # algorithms is OUR list: never trust the "alg" written in the token,
        # because whoever made the token chose that value.
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[ALGORITHM])
    except jwt.InvalidTokenError:
        # Covers a bad signature, an expired token and plain garbage:
        # they are all subclasses of InvalidTokenError.
        raise credentials_error

    # A valid signature is not enough: the token must be for the current admin.
    # (If ADMIN_USERNAME changes in .env, old tokens stop working.)
    # .get() returns None for a token with no "sub" instead of raising KeyError.
    username = payload.get("sub")
    if username != settings.admin_username:
        raise credentials_error

    return username
