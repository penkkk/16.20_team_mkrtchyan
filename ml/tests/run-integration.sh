#!/usr/bin/env bash
set -euo pipefail

repo_dir="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$repo_dir"
project="itlib-ml-test-$$"
compose_file="$repo_dir/ml/tests/compose.yml"
test_python="${ML_TEST_PYTHON:-$repo_dir/ml/.venv/bin/python}"

cleanup() {
  docker compose -p "$project" -f "$compose_file" --profile model down --volumes --remove-orphans >/dev/null
}
trap cleanup EXIT

docker build -t itlib-postgres:18-vector infra/postgres
docker volume create itlib-ml-test-models >/dev/null
docker compose -p "$project" -f "$compose_file" up -d --wait postgres
docker compose -p "$project" -f "$compose_file" run --rm migrate
postgres_port="$(docker compose -p "$project" -f "$compose_file" port postgres 5432 | sed 's/.*://')"
export ML_TEST_DATABASE_URL="postgresql://ml_test:ml_test@127.0.0.1:$postgres_port/itlib_ml_test"

if [[ "${1:-}" == "--model" ]]; then
  docker build --target embedder -t itlib-embedder:cpu ml
  docker compose -p "$project" -f "$compose_file" --profile model up -d --wait --wait-timeout 1800 embedder
  grpc_port="$(docker compose -p "$project" -f "$compose_file" port embedder 50051 | sed 's/.*://')"
  export ML_TEST_EMBEDDING_TARGET="127.0.0.1:$grpc_port"
fi

"$test_python" -m pytest ml/tests -q
