"""Make the admin password hash for .env.

Run from the backend folder:
    uv run python scripts/hash_password.py

It asks for the password twice (hidden as you type), then prints a line
to paste into .env. The password itself is never saved anywhere: not in
this file, not in your shell history, only its one-way hash.
"""

import sys
from getpass import getpass

from pwdlib import PasswordHash

MIN_LENGTH = 8


def main() -> None:
    # getpass works like input(), but hides what you type
    # (like sudo asking for your password).
    password = getpass("New admin password: ")

    if len(password) < MIN_LENGTH:
        # sys.exit("text") prints the text and stops with an error code.
        sys.exit(f"Too short: use at least {MIN_LENGTH} characters.")

    # You cannot see what you typed, and nobody can recover the password
    # from the hash, so a typo here would lock you out. Ask twice.
    if getpass("Type it again: ") != password:
        sys.exit("The two passwords do not match. Nothing was changed.")

    # recommended() picks Argon2id with today's suggested cost settings.
    # Every call makes a new random salt, so the same password gives a
    # different hash each time; verify() still works because the salt and
    # settings are stored inside the hash string itself.
    password_hash = PasswordHash.recommended().hash(password)

    # Single quotes matter: the hash contains "$", and without quotes a
    # .env reader may treat "$argon2id" as a variable to fill in.
    print("\nPaste this line into .env (replace the old one if there is one):\n")
    print(f"ADMIN_PASSWORD_HASH='{password_hash}'")


if __name__ == "__main__":
    main()
