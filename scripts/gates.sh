#!/usr/bin/env sh
# Typecheck, lint e testes automatizados, em containers, contra um PostgreSQL efêmero.
set -eu
cd "$(dirname "$0")/.."

compose() {
  docker compose -f docker-compose.test.yml "$@"
}

cleanup() {
  compose down --volumes --remove-orphans
}
trap cleanup EXIT
trap 'exit 130' INT TERM

compose run --build --rm tests
