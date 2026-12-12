# Локальный запуск и два сервера

Для нового первого сервера доступен отдельный [деплой через GHCR](../../deploy/first-server/README.md):
без исходников и сборки на сервере, с HTTPS в Traefik. Описанные ниже корневые
Compose-файлы используются для локального запуска и сборки из репозитория.

Все Compose-файлы находятся в корне. Нужен Docker Compose 2.24.4+.
Корневой файл объединяет две конфигурации и задаёт адреса для локальной сети.

| Файл | Назначение |
| --- | --- |
| `docker-compose.yml` | Весь стек локально, CPU, внутренние порты опубликованы на loopback |
| `docker-compose.app.yml` | Сервер 1: API, frontend, PostgreSQL/pgvector, Redis, Garage |
| `docker-compose.ml.yml` | Сервер 2: embedder и indexer, общий кеш модели |
| `docker-compose.gpu.yml` | CUDA-колёса PyTorch и NVIDIA GPU для embedder |

## Локально

После подготовки существующих env и Garage-конфига по корневому README:

```sh
docker compose --env-file backend/.env up -d --build
```

БД и файлы остаются в прежних томах. Новая миграция поставит существующие книги
в очередь; модель скачивается отдельно в постоянный `ml_models`. Чтобы временно
остановить ML, выполните `docker compose --env-file backend/.env stop indexer embedder`.
Обычный `down` сохраняет данные; `down -v` удаляет тома.

## Сервер 1

```sh
docker compose --env-file backend/.env -f docker-compose.app.yml up -d --build
```

Публикация PostgreSQL/S3 по умолчанию ограничена `127.0.0.1`. Для доступа второго
сервера задайте `APP_BIND_IP` в `backend/.env` (приватный адрес или адрес интерфейса,
защищённого firewall). При передаче через интернет нужны PostgreSQL TLS
с проверкой сертификата и S3 через HTTPS reverse proxy. Redis наружу не публикуется.
Публичный домен, HTTPS и служебные страницы Traefik настраиваются отдельно:
унаследованные роутеры и dashboard относятся к существующему dev-стеку.

При смене Compose-файла сохраняйте прежний project name (`docker compose ls`),
чтобы подключить существующие тома. Все файлы лежат в корне, поэтому по умолчанию
имя проекта совпадает. Перед сменой образа/миграциями сделайте резервную копию.
Образ остаётся PG18/Alpine; pgvector собирается без смены major-версии или libc.

После миграций создайте роль `indexer` через `infra/postgres/indexer-role.sql`,
адаптировав имя БД, если оно отличается от `opd`. Задайте пароль интерактивной
командой `\password indexer` в psql. Выдайте отдельный S3-ключ для чтения `books`.

## Сервер 2

```sh
cp ml/.env.example ml/.env
# Заполнить адреса, токен, учётные данные, TLS-настройки.
docker compose --env-file ml/.env -f docker-compose.ml.yml up -d --build
```

`DATABASE_URL` указывает на PostgreSQL сервера 1 с ролью `indexer`, `S3_ENDPOINT` —
на его Garage. `EMBEDDING_GRPC_TARGET=embedder:50051` используется indexer внутри
Docker-сети сервера 2. Go-клиент с сервера 1 использует DNS/IP сервера 2.
В `backend/.env` сервера 1 задайте `EMBEDDING_GRPC_TARGET` с адресом сервера 2,
тот же `EMBEDDING_SERVICE_TOKEN` и `SEARCH_MODEL_VERSION=bge-m3@<MODEL_REVISION>`.
Пустой target оставляет FTS-поиск. Для внешней сети включите TLS в Go API:
`EMBEDDING_TLS_ENABLED=true`, `EMBEDDING_TLS_CA=/tls/ca.crt` для своего CA,
при необходимости `EMBEDDING_TLS_SERVER_NAME` с именем из SAN. Файлы для API
монтируются из `infra/tls/` (`APP_TLS_DIR`). Deadline интерактивного Go-клиента
задаётся в `backend/.env` через `EMBEDDING_TIMEOUT_SECONDS` (3 по умолчанию,
не больше 5 секунд), отдельно от длительного deadline indexer в `ml/.env`.

Для gRPC через интернет включите `EMBEDDING_TLS_ENABLED=true`, положите PEM-ключ,
сертификат и CA в `ml/tls/`, задайте пути `/tls/...` из `.env.example`.
Сертификат должен включать SAN с именами, которыми пользуются клиенты (например,
`ml.example.com`, `embedder`, `localhost`/`127.0.0.1` для healthcheck).
Для проверки можно задать `EMBEDDING_HEALTH_TARGET` с адресом из SAN.
Токен одинаков у сервиса и клиентов. `ML_BIND_IP` выбирает интерфейс публикации
gRPC; firewall должен разрешать порт 50051 только первому серверу. Пример env
по умолчанию рассчитан на локальную/уже защищённую сеть и не включает TLS.

На Linux с NVIDIA Container Toolkit:

```sh
docker compose --env-file ml/.env \
  -f docker-compose.ml.yml -f docker-compose.gpu.yml up -d --build
```

GPU overlay меняет только embedder: CUDA-колёса PyTorch и `MODEL_DEVICE=cuda`.
Indexer остаётся CPU-процессом. CPU- и CUDA-образы имеют разные теги.
