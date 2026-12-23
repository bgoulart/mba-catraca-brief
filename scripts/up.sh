#!/usr/bin/env sh
# Sobe o produto e espera app e banco ficarem saudáveis.
set -eu
cd "$(dirname "$0")/.."

if ! docker compose -f docker-compose.yml up --build --detach --wait; then
  docker compose -f docker-compose.yml logs --tail 50
  exit 1
fi

echo "Catraca no ar em http://localhost:3000"
