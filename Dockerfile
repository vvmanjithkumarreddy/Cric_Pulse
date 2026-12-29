# Get the base image i.e official linux image which has python 3.12
FROM python:3.12-slim

# copies the uv program out of uv's own image into our's.
COPY --from=ghcr.io/astral-sh/uv:0.13.9 /uv /bin/

# Shows python logs straight away instead of buffering them, and has uv precompile .pyc files so startup is faster.
ENV PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1


# creates this folder and moves into if, from this line every instruction works from this folder
WORKDIR /app/backend

#install exact package versions from uv.lock and skips dev tools like pytest.
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

#copy your code from the project folder into docker image
COPY backend/app ./app
COPY backend/alembic.ini ./
COPY backend/migrations ./migrations
COPY db/queries /app/db/queries
COPY frontend /app/frontend

#lets the shell find uvicorn inside the venv.
ENV PATH="/app/backend/.venv/bin:$PATH"


#creates a normal user and runs as that user instead of root.
RUN useradd --create-home appuser
USER appuser

# Documents which port the app listens on
EXPOSE 8000

#The command that runs when a container starts
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]