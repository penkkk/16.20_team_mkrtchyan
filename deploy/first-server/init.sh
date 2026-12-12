#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

if [[ -e .env ]]; then
  echo '.env уже существует; настройки и секреты сохранены. Для изменения используйте редактор.' >&2
  exit 1
fi

domain=${1:-}
domain=${domain%.}
email=${2:-}
if [[ ! $domain =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$ ]]; then
  echo 'Использование: bash init.sh itlib.site email@example.com (домен без https:// и пути)' >&2
  exit 1
fi
if [[ ! $email =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
  echo "Укажите email для сертификата Let's Encrypt вторым аргументом." >&2
  exit 1
fi
command -v openssl >/dev/null

umask 077
# Generate before writing .env so an OpenSSL error cannot leave partial settings.
postgres_password=$(openssl rand -hex 32)
jwt_secret=$(openssl rand -hex 32)
garage_rpc_secret=$(openssl rand -hex 32)
garage_admin_token=$(openssl rand -hex 32)
garage_metrics_token=$(openssl rand -hex 32)
garage_access_key="GK$(openssl rand -hex 16)"
garage_secret_key=$(openssl rand -hex 32)

set -o noclobber
while IFS= read -r line || [[ -n $line ]]; do
  case "$line" in
    DOMAIN=*) printf 'DOMAIN=%s\n' "$domain" ;;
    ACME_EMAIL=*) printf 'ACME_EMAIL=%s\n' "$email" ;;
    POSTGRES_PASSWORD=*) printf 'POSTGRES_PASSWORD=%s\n' "$postgres_password" ;;
    JWT_SECRET=*) printf 'JWT_SECRET=%s\n' "$jwt_secret" ;;
    GARAGE_RPC_SECRET=*) printf 'GARAGE_RPC_SECRET=%s\n' "$garage_rpc_secret" ;;
    GARAGE_ADMIN_TOKEN=*) printf 'GARAGE_ADMIN_TOKEN=%s\n' "$garage_admin_token" ;;
    GARAGE_METRICS_TOKEN=*) printf 'GARAGE_METRICS_TOKEN=%s\n' "$garage_metrics_token" ;;
    GARAGE_DEFAULT_ACCESS_KEY=*) printf 'GARAGE_DEFAULT_ACCESS_KEY=%s\n' "$garage_access_key" ;;
    GARAGE_DEFAULT_SECRET_KEY=*) printf 'GARAGE_DEFAULT_SECRET_KEY=%s\n' "$garage_secret_key" ;;
    *) printf '%s\n' "$line" ;;
  esac
done < .env.example > .env

echo 'Создан .env с правами 600. Сохраните его резервную копию в безопасном месте.'
echo 'GitHub Actions автоматически авторизуется в GHCR и запустит deploy.sh.'
