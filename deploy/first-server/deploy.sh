#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

if [[ ! -f .env || ! -f release.env ]]; then
  echo 'Нужны .env (bash init.sh ДОМЕН EMAIL) и release.env из GitHub Actions.' >&2
  exit 1
fi

compose=(docker compose --env-file .env --env-file release.env -f compose.yml)
"${compose[@]}" config --quiet
"${compose[@]}" pull
"${compose[@]}" up -d --wait --wait-timeout 180 postgres redis garage
# Always run migrations, including when a previous migrate container has exited.
# Stop here on error; never start the new API against a failed migration.
"${compose[@]}" run --rm --no-deps migrate
"${compose[@]}" up -d --wait --wait-timeout 120 --no-deps app frontend traefik

# The backend image is distroless; use the frontend's wget for an internal probe.
# The retry counter belongs to the container shell.
# shellcheck disable=SC2016
"${compose[@]}" exec -T frontend sh -ec '
  attempt=0
  until wget -q -O /dev/null http://app:8080/ping; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 30 ]; then
      echo "API не отвечает на /ping. Проверьте логи app." >&2
      exit 1
    fi
    sleep 2
  done
'
"${compose[@]}" ps
echo 'Контейнеры запущены, внутренний /ping отвечает.'
echo 'Проверьте HTTPS домена: первый выпуск сертификата может занять несколько минут.'
