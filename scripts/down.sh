#!/usr/bin/env sh
# Derruba o produto e o ambiente de testes. O volume do banco do produto é mantido.
set -eu
cd "$(dirname "$0")/.."

docker compose -f docker-compose.test.yml down --volumes --remove-orphans
docker compose -f docker-compose.yml down --remove-orphans
