#!/usr/bin/env bash
set -euo pipefail

NEW_TAG="${1:?usage: ./deploy.sh <image-tag>}"
APP_DIR="/opt/cricpulse"
HEALTH_URL="http://127.0.0.1:8001/api/health"

cd "$APP_DIR"
PREVIOUS_TAG="$(cat .current_tag 2>/dev/null || echo latest)"
echo "Deploying $NEW_TAG (previous: $PREVIOUS_TAG)"

export TAG="$NEW_TAG"
docker compose pull

echo "Running database migrations..."
docker compose run --rm -T api alembic upgrade head

docker compose up -d --remove-orphans

healthy=false
for i in $(seq 1 15); do
  if curl -fsS "$HEALTH_URL" > /dev/null; then healthy=true; break; fi
  echo "waiting for health check ($i/15)..."
  sleep 4
done

if [ "$healthy" = true ]; then
  echo "$NEW_TAG" > .current_tag
  echo "$PREVIOUS_TAG" > .previous_tag
  docker image prune -f
  echo "Deployed $NEW_TAG successfully"
else
  echo "Health check FAILED - rolling back to $PREVIOUS_TAG"
  docker compose logs --tail 50 api
  export TAG="$PREVIOUS_TAG"
  docker compose up -d
  exit 1
fi