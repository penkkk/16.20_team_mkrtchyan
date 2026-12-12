# Первый сервер: образы из GHCR

Сайт, Go API, PostgreSQL 18 с pgvector, Redis, Traefik и Garage запускаются
из готовых образов. На сервере не нужны Git, исходники, Go, Bun и сборка.
Конфигурация рассчитана на новый сервер Linux x86_64 с Docker Compose 2.24.4+.
ML пока выключен; каталог, загрузка и чтение книг работают без него.

## 1. Как проходит деплой

Workflow **Publish server images** запускается при push в `main` или вручную
из Actions на ветке `main`. На pull request проверяется сборка без публикации.
Деплой по умолчанию выключен: job `deploy` пропускается, пока repository variable
`DEPLOY_ENABLED` не равна строке `true`. Сборка и публикация образов при этом работают.
После включения деплоя workflow сам подключается к серверу по SSH, передаёт конфигурацию,
скачивает образы, применяет миграции и проверяет публичный HTTPS `/ping`.
Переносить архивы, выполнять `git pull` или собирать проект на сервере не нужно.
Workflow использует встроенный `GITHUB_TOKEN` с `packages: write`: отдельный
PAT для CI не нужен. Если GitHub запрещает публикацию политикой организации,
разрешите Packages для этого репозитория.

Для каждого коммита публикуются образы `linux/amd64`:

```text
ghcr.io/penkkk/16.20_team_mkrtchyan/backend:sha-<полный-SHA>
ghcr.io/penkkk/16.20_team_mkrtchyan/frontend:sha-<полный-SHA>
ghcr.io/penkkk/16.20_team_mkrtchyan/postgres:sha-<полный-SHA>
ghcr.io/penkkk/16.20_team_mkrtchyan/migrations:sha-<полный-SHA>
```

SQL-миграции уже внутри образа `migrations`. Traefik, Redis и Garage скачиваются
из публичных upstream-реестров. Пароли, домен и email не передаются в сборку.

Artifact `itlib-server-<SHA>` содержит конфигурацию и `release.env` с тегом образов;
следующий job автоматически скачивает его и передаёт по SSH в `~/itlib`.
На первом запуске сервер сам генерирует `.env` с правами 600. На следующих
запусках `.env` сохраняется. Пароли БД, JWT и Garage создаются на сервере,
в GitHub их добавлять не нужно.

## 2. Подготовить сервер и домен

DNS-запись `A` для `itlib.site` должна указывать на публичный IPv4 сервера.
Если есть `AAAA`, она должна вести на работающий IPv6 этого же сервера;
иначе удалите её. Для HTTP challenge разрешите входящий TCP на 80 и 443
в firewall хостинга и сервера; сохраните доступ к SSH.

На сервере нужны Docker Engine, системный плагин Compose, Bash, OpenSSL и tar.
Порты 80/443 должны быть свободны: отдельный Nginx/Apache не требуется.
БД, Redis, Garage S3/admin/RPC и dashboard Traefik наружу не публикуются.
Frontend обращается к API через тот же домен; отдельный домен S3 не нужен.

## 3. Один раз настроить SSH и GitHub

Создайте отдельный SSH-ключ на своём компьютере:

```sh
ssh-keygen -t ed25519 -C github-actions-itlib -f ~/.ssh/itlib_actions
```

Оставьте passphrase пустой для использования в CI. Добавьте содержимое
`~/.ssh/itlib_actions.pub` в `~/.ssh/authorized_keys` пользователя сервера.
У этого пользователя должны быть доступ к Docker без интерактивного `sudo`
и право записи в собственный домашний каталог.

В репозитории GitHub откройте **Settings → Environments → New environment**,
создайте `production` и добавьте environment secrets:

| Secret | Значение |
| --- | --- |
| `SSH_HOST` | Публичный IP или SSH-имя сервера |
| `SSH_USER` | Пользователь сервера |
| `SSH_PRIVATE_KEY` | Полное содержимое приватного `~/.ssh/itlib_actions` |
| `SSH_KNOWN_HOSTS` | Необязательно: переопределение ключа из `deploy/first-server/known_hosts` |

В `known_hosts` уже сохранён предоставленный владельцем публичный ключ ED25519
сервера `194.238.57.215`. Для этого сервера на порту 22 дополнительный secret
`SSH_KNOWN_HOSTS` не нужен. При смене адреса/ключа обновите файл или задайте secret.
`SSH_KNOWN_HOSTS` можно взять из локального `~/.ssh/known_hosts` после доверенного
подключения к серверу, например командой `ssh-keygen -F SERVER_IP`.
Нужна строка ключа, без строки-комментария. Имя/IP должно совпадать с `SSH_HOST`;
при нестандартном порте используется запись `[HOST]:PORT`. Ключ сервера
проверяется строго: workflow не отключает проверку и не доверяет новому ключу
из непроверенного `ssh-keyscan`.

Там же добавьте environment variables:

| Variable | Значение |
| --- | --- |
| `ACME_EMAIL` | Email для Let's Encrypt |
| `DOMAIN` | `itlib.site` (это значение используется по умолчанию) |
| `SSH_PORT` | `22` (значение по умолчанию) |

Environment не требует ручного подтверждения, если вы сами не настроите
required reviewers. Настройки `DOMAIN` и `ACME_EMAIL` используются для создания
первого `.env`. Чтобы изменить уже запущенный домен/email, отредактируйте `.env`
на сервере перед повторным деплоем.

## 4. Первый запуск и обновления

Когда первый запуск разрешён, добавьте **repository variable** `DEPLOY_ENABLED=true`
в **Settings → Secrets and variables → Actions → Variables**. До этого job `deploy`
будет пропускаться даже при ручном запуске workflow. Это именно переменная репозитория,
а не environment: условие job проверяется до загрузки environment variables.

После включения деплоя отправьте изменения в `main` или запустите
**Actions → Publish server images → Run workflow → main**.
В Actions последовательно выполнятся jobs `images`, `bundle`, `deploy`.
Если сборка не удалась, сервер не обновляется. Повторный запуск workflow
снова применяет миграции; уже выполненные дают `no change`.

Для скачивания приватных образов job передаёт по SSH свой временный
`GITHUB_TOKEN` с `packages: read`. Docker использует отдельный временный
каталог авторизации, который удаляется при завершении команды. Постоянный
PAT и ручной `docker login` на сервере не нужны. Если пакет уже существовал
и не унаследовал доступ репозитория, разрешите этому репозиторию чтение
в настройках пакета **Manage Actions access**.

Публичный HTTPS проверяется автоматически с ожиданием выпуска сертификата.
Дополнительная ручная проверка после успешного job:

```sh
curl -fsS https://itlib.site/ping
curl -fsS -o /dev/null https://itlib.site/
```

Логи на сервере:

```sh
cd ~/itlib
docker compose --env-file .env --env-file release.env -f compose.yml logs --tail=100 app traefik garage
```

Скрипт проверяет Compose, скачивает образы, ждёт готовности PostgreSQL/Redis/Garage,
применяет миграции отдельным контейнером и запускает API, frontend и Traefik.
При ошибке миграции скрипт останавливается до запуска новой версии API.
В конце проверяется `/ping` по внутренней сети. Traefik получает сертификат
Let's Encrypt и сохраняет его в постоянном томе; HTTP перенаправляется на HTTPS.

Сохраните резервную копию `~/itlib/.env`: в нём пароли БД/Garage и секрет JWT.
OAuth и 1С при необходимости настраиваются в нём же; изменения переживают деплой.

Затем проверьте регистрацию, вход и загрузку/чтение книги. Семантический поиск
пока выключен; существующий поиск каталога работает. Наполнение индекса поиска
по содержимому начнётся после подключения ML-сервера.

Чтобы назначить первого администратора, сначала зарегистрируйте свой аккаунт
на сайте, затем откройте psql на сервере:

```sh
docker compose --env-file .env --env-file release.env -f compose.yml exec postgres \
  sh -c 'exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

В psql выполните SQL, подставив email зарегистрированного аккаунта:

```sql
UPDATE auth.users SET role = 'admin'
WHERE email = 'YOUR_EMAIL'
RETURNING username, email, role;
```

Ожидается одна строка. Выйдите из psql командой `\q`, затем заново войдите
на сайт: станет доступна админка `/admin` для загрузки книг.

## 5. Данные и резервные копии

Перед обновлением сделайте резервную копию БД, файлов Garage и `.env`.
Резервное копирование в этом workflow не автоматизировано.

Архив не содержит `.env`, поэтому секреты сохраняются. `release.env` меняет
тег всех четырёх образов на один коммит. Не используйте `latest` для релизов.
Имя Compose-проекта фиксировано: `itlib`; не меняйте его между обновлениями.
Не задавайте другое `COMPOSE_PROJECT_NAME` или `-p`, иначе будут выбраны другие тома.
`docker compose down -v` удалит БД, файлы и сертификаты.

Старая версия приложения может быть несовместима с новой схемой БД: замена тега
образа не откатывает миграции. Не запускайте `migrate down` без отдельного плана.

Garage здесь одноузловой: копии книг и обложек нужно сохранять вне этого сервера.
Второй ML-сервер впоследствии подключается к PostgreSQL/S3 через VPN и отдельные
учётные данные; для него понадобится отдельная конфигурация приватного доступа.

## Источники

- [Публикация Docker-образов в GitHub Actions](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images)
- [GHCR: доступ, видимость и read:packages](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [Traefik: HTTPS и Let's Encrypt](https://doc.traefik.io/traefik/expose/docker/advanced/)
- [Garage: запуск single-node и default bucket](https://garagehq.deuxfleurs.fr/documentation/quick-start/)
