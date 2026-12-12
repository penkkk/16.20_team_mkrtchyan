#!/usr/bin/env bash
# Runs on the GitHub runner. The server receives configuration over SSH stdin.
set -euo pipefail

bundle=${1:?Usage: bash ssh-deploy.sh path/to/itlib-server.tar.gz}
[[ -f $bundle ]] || { echo 'Не найден архив деплоя.' >&2; exit 1; }
if [[ -z ${SSH_KNOWN_HOSTS:-} ]]; then
  SSH_KNOWN_HOSTS=$(cat -- "$(dirname -- "${BASH_SOURCE[0]}")/known_hosts")
fi
for setting in SSH_HOST SSH_USER SSH_PRIVATE_KEY SSH_KNOWN_HOSTS ACME_EMAIL GHCR_USER GHCR_TOKEN; do
  if [[ -z ${!setting:-} ]]; then
    printf 'Не задана настройка %s в GitHub environment production.\n' "$setting" >&2
    exit 1
  fi
done

SSH_PORT=${SSH_PORT:-22}
DOMAIN=${DOMAIN:-itlib.site}
DOMAIN=${DOMAIN%.}
if [[ ! $SSH_PORT =~ ^[0-9]+$ || ${#SSH_PORT} -gt 5 ]] || (( 10#$SSH_PORT < 1 || 10#$SSH_PORT > 65535 )); then
  echo 'SSH_PORT должен быть числом от 1 до 65535.' >&2; exit 1
fi
[[ $DOMAIN =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$ ]] || {
  echo 'DOMAIN должен быть доменом без https:// и пути.' >&2; exit 1;
}
[[ $ACME_EMAIL =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || {
  echo 'Укажите корректный ACME_EMAIL.' >&2; exit 1;
}
# These values travel as individual lines through stdin, never as shell commands.
for setting in SSH_HOST SSH_USER GHCR_USER GHCR_TOKEN; do
  [[ ${!setting} != *$'\n'* && ${!setting} != *$'\r'* ]] || {
    printf 'Настройка %s должна занимать одну строку.\n' "$setting" >&2; exit 1;
  }
done

umask 077
ssh_files=$(mktemp -d)
trap 'rm -rf -- "$ssh_files"' EXIT
printf '%s\n' "$SSH_PRIVATE_KEY" > "$ssh_files/key"
printf '%s\n' "$SSH_KNOWN_HOSTS" > "$ssh_files/known_hosts"
unset SSH_PRIVATE_KEY SSH_KNOWN_HOSTS
# SSH_HOST is required and validated by the settings loop above.
# shellcheck disable=SC2153
connection=(ssh -F /dev/null -i "$ssh_files/key" -p "$SSH_PORT" -l "$SSH_USER"
  -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes
  -o "UserKnownHostsFile=$ssh_files/known_hosts" -o ConnectTimeout=15
  -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -- "$SSH_HOST")

# No archive to download or unpack manually. The bundle never contains .env.
# HOME is expanded on the server.
# shellcheck disable=SC2016
"${connection[@]}" 'umask 077; mkdir -p "$HOME/itlib" && tar -xzf - -C "$HOME/itlib" --strip-components=1' < "$bundle"

remote_script=$(cat <<'REMOTE'
set -euo pipefail
IFS= read -r ghcr_token
IFS= read -r ghcr_user
IFS= read -r domain
IFS= read -r email
cd "$HOME/itlib"
if [[ ! -e .env ]]; then
  bash init.sh "$domain" "$email"
fi

# Use the job's short-lived GITHUB_TOKEN; remove registry credentials on exit.
umask 077
task_docker_config=$(mktemp -d)
trap 'rm -rf -- "$task_docker_config"' EXIT
export DOCKER_CONFIG="$task_docker_config"
printf '%s' "$ghcr_token" | docker login ghcr.io -u "$ghcr_user" --password-stdin
unset ghcr_token
bash deploy.sh
REMOTE
)
# OpenSSH passes the command through the user's login shell, which can be sh.
# Use POSIX single-quote escaping rather than Bash's $'...' output from %q.
remote_quoted=${remote_script//\'/\'\\\'\'}
remote_command="bash -c '$remote_quoted'"
printf '%s\n' "$GHCR_TOKEN" "$GHCR_USER" "$DOMAIN" "$ACME_EMAIL" | "${connection[@]}" "$remote_command"
unset GHCR_TOKEN

# Verify the real public route and certificate, including the first ACME issuance.
curl --fail --silent --show-error --retry 18 --retry-delay 10 --retry-all-errors \
  --connect-timeout 10 --max-time 15 --output /dev/null --url "https://$DOMAIN/ping"
printf 'Деплой завершён: https://%s, HTTPS и /ping проверены.\n' "$DOMAIN"
