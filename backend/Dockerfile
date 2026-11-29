FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY backend/pyproject.toml backend/pyproject.toml
COPY backend/src/ backend/src/
COPY backend/migrations/ backend/migrations/
COPY backend/alembic.ini backend/alembic.ini

RUN pip install --no-cache-dir ./backend \
    && groupadd --system app \
    && useradd --system --gid app --home-dir /app --no-create-home app

USER app

EXPOSE 8080

CMD ["uvicorn", "app.main:app", "--app-dir", "backend/src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
