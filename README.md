# ITLib

Для первого сервера без клонирования репозитория и сборки на хосте используйте
[деплой через GHCR](deploy/first-server/README.md). GitHub Actions собирает образы
и архив конфигурации с HTTPS для домена. Локальный запуск описан ниже.

## Структура и два сервера

```text
backend/             Go API: пользователи, каталог, права, поиск (сервер 1)
frontend/            Веб-интерфейс (сервер 1)
ml/                  Отдельный Python-проект: embedder и indexer (сервер 2)
contracts/           Общий gRPC-контракт Go ↔ Python
docker-compose*.yml  Локальный запуск и развёртывание двух серверов
infra/garage/        Конфигурация S3-хранилища
1c/                  Интеграция и отчётность 1С
docs/                Документация проекта
```

На сервере 1 остаются Go API, frontend, PostgreSQL, Redis и Garage. Сервер 2
предназначен для `bge-m3` и фоновой обработки книг. Миграции общей базы остаются
в `backend/migrations/` и запускаются только со стороны сервера 1.

Корневой `docker-compose.yml` запускает весь стек в общей Docker-сети, включая
`bge-m3` на CPU и indexer. Для сервера 1 используется `docker-compose.app.yml`,
для сервера 2 — `docker-compose.ml.yml`. GPU подключается дополнительным
`docker-compose.gpu.yml`. Нужен Docker Compose 2.24.4+; имена существующих томов
сохранены. Все команды выполняйте из корня репозитория с одним project name.

ML-сервис предоставляет gRPC `Encode` и фоновую индексацию текстовых PDF
в PostgreSQL/pgvector. Go API предоставляет гибридный поиск содержимого через
`GET /api/v1/search`. Поиск в интерфейсе пока использует прежний каталог;
OCR и точные координаты подсветки ещё не реализованы.
Подробности: [ML-сервис](ml/README.md), [gRPC-контракт](contracts/README.md),
[развёртывание](infra/compose/README.md).

## Инструкция по запуску проекта

### Клониорование репозитория
```bash
git clone https://github.com/penkkk/16.20_team_mkrtchyan.git
cd 16.20_team_mkrtchyan
```

### Скопировать шаблоны переменных окружения
```bash
cp backend/.env.example backend/.env
cp infra/garage/.env.example infra/garage/.env
cp infra/garage/garage.toml.example infra/garage/garage.toml
cp infra/garage/webui/.env.example infra/garage/webui/.env
```
Заполнить созданные файлы, включая токены в garage.toml и хеш пароля в webui/.env

### Запустить сборку и поднять контейнеры
```bash
docker compose --env-file backend/.env config -q
docker compose --env-file backend/.env up -d --build
```

При первом запуске embedder скачивает фиксированную ревизию `BAAI/bge-m3` в том
`ml_models` (несколько ГБ). Нужен доступ к Hugging Face и запас RAM: для всей
локальной Docker-среды разумно выделить хотя бы 8 ГБ. Индексация на CPU медленнее
GPU; по умолчанию используются небольшие батчи по 4 текста.
Локальный запуск не требует `ml/.env`: адреса и локальный сервисный токен
задаются в Compose, а S3-ключ берётся из существующего `infra/garage/.env`.

PostgreSQL собирается на прежней базе `postgres:18-alpine` с pgvector.
Миграция 000008 создаёт страницы, чанки и очередь. Уже загруженные книги будут
поставлены в очередь автоматически. Новые задачи создаются триггером в той же
транзакции, что и запись книги. `down -v` удаляет данные — для остановки используйте
обычный `docker compose --env-file backend/.env down`.

### Проверка
```bash
docker compose --env-file backend/.env ps --all
curl http://whoami.localhost
curl -fsS http://localhost/ping
curl -fsS -o /dev/null http://localhost/
```

После загрузки модели проверьте реальный gRPC-вызов:

```bash
docker compose --env-file backend/.env exec embedder \
  python -m library_ml.embedder.client "Как устроены индексы PostgreSQL?"
docker compose --env-file backend/.env logs -f embedder indexer
```

Клиент выводит версию модели, число ответов и размерности векторов (1024).
Загруженные текстовые PDF индексируются автоматически; EPUB и сканы без текста
получают статус `not_supported`. Статусы можно посмотреть в таблице `index_jobs`.

## Поиск по содержимому — серверный API

```bash
curl --get http://localhost/api/v1/search \
  --data-urlencode 'q=поиск по смыслу' --data 'limit=20'
```

Для подписных книг передавайте пользовательский JWT через `Authorization: Bearer …`.
Гостям доступны только фрагменты бесплатных книг; действующая подписка открывает
подписные, а администратор имеет доступ ко всем книгам. Отозванный/невалидный
токен даёт 401, а не анонимную выдачу. Роль и подписка проверяются по PostgreSQL
внутри поискового запроса до ограничения кандидатов. Пустая выдача не раскрывает
существование недоступных книг, даже с фильтром `book_id`.

Параметры: `q` (1–512 Unicode-символов), `book_id` (необязательный UUID),
`topic` (точная тема без учёта регистра, до 128 символов), `limit` (1–50,
по умолчанию 20), `offset` (0–100, по умолчанию 0).

Пример структуры ответа:

```json
{
  "query": "поиск по смыслу",
  "mode": "hybrid",
  "degraded": false,
  "results": [{
    "book_id": "UUID",
    "title": "Название книги",
    "author": "Автор",
    "topic": "Databases",
    "access_level": "free",
    "score": 0.032,
    "matches": [{
      "page_number": 12,
      "chunk_index": 0,
      "snippet": "Текст найденного фрагмента…",
      "score": 0.032,
      "reader_url": "/reader/UUID?page=12",
      "file_url": "/api/v1/books/UUID/read#page=12"
    }]
  }],
  "limit": 20,
  "offset": 0,
  "has_more": false
}
```

Полнотекстовый поиск использует `websearch_to_tsquery('russian', q)` и
`ts_rank_cd`. Вектор запроса создаётся gRPC-сервисом той же версии модели, что
и в индексе. До 200 кандидатов от каждого способа объединяются через RRF
(`k=60`), затем группируются по книгам с оценкой лучшего чанка. Для книги
возвращаются максимум три разные страницы. `score` — оценка ранжирования RRF,
а не вероятность релевантности. Пагинация и `has_more` относятся к этому
ограниченному набору кандидатов, а не ко всем строкам базы.

Сниппеты возвращаются строками без HTML-маркеров подсветки и ограничены 1000
символами. Клиент должен выводить их как текст. `page_number` — физическая
страница PDF, начиная с 1. `reader_url` содержит номер страницы для будущей
интеграции интерфейса: текущая читалка ещё не обрабатывает `?page=`.
`file_url` требует JWT, как обычное чтение; для администратора используется
защищённый `/admin/books/{id}/download`. При загрузке файла через API надо
передать заголовок авторизации, а переход на страницу выполняет PDF-просмотрщик.

Если модель отключена, занята, недоступна, превысила deadline или вернула
неправильную размерность/ревизию, запрос продолжает работать через FTS:
`mode="fulltext"`, `degraded=true`, `fallback_reason` содержит безопасный код
(`embedding_disabled`, `embedding_busy`, `embedding_timeout`,
`embedding_unavailable`, `embedding_invalid_response`, `model_version_mismatch`).
Занятость/недоступность допускают одну короткую повторную попытку в рамках
общего gRPC deadline. Ошибка PostgreSQL даёт 503; некорректные параметры — 400.
Поиск использует только книги со статусом `indexed`. Поиск каталога по
названию/автору/теме остаётся на `GET /api/v1/books`.

### Настройки и проверка

Локальный Compose сам передаёт Go API адрес `embedder:50051`, общий локальный
токен и правильную версию модели. Для сервера 1 настройте переменные из
`backend/.env.example`: `EMBEDDING_GRPC_TARGET`, `EMBEDDING_SERVICE_TOKEN`,
`EMBEDDING_TIMEOUT_SECONDS` (по умолчанию 3, максимум 5), `SEARCH_MODEL_VERSION`.
Пустой target включает только FTS. Для gRPC через интернет настройте
`EMBEDDING_TLS_ENABLED=true`, при необходимости `EMBEDDING_TLS_CA` и
`EMBEDDING_TLS_SERVER_NAME`. Сертификаты подключаются из `infra/tls/` в `/tls/`
(каталог можно изменить через `APP_TLS_DIR`). Проверка сертификатов включена;
имя сервера должно соответствовать SAN сертификата.

Go API использует `backend/.env`, воркер — `ml/.env`: deadline воркера для
пакетов документов может быть больше, чем deadline интерактивного поиска.
После изменения кода пересоберите API:

```bash
docker compose --env-file backend/.env up -d --build app
```

Проверки: `cd backend && go test ./...`, `bash backend/tests/run-integration.sh`
из корня. Интеграционные тесты создают отдельные PostgreSQL и Redis. Для проверки
реальной модели передайте `OPD_TEST_EMBEDDING_TARGET` (адрес с компьютера)
и `OPD_TEST_EMBEDDING_TOKEN` в окружение запуска интеграционных тестов.
Swagger обновляется из `backend/` командой
`swag init -g cmd/library/main.go --parseInternal --parseDependency`.

### Обмен с 1С

Задайте один сервисный токен в `backend/.env` (`INTEGRATION_1C_TOKEN`) и в константе 1С `ТокенAPIБиблиотеки`. В 1С укажите адрес API с путём `/api/v1/integration/1c`. Под этим путём доступны `GET /books`, `GET /reader-opens` и `GET /users`. Запросы передают токен в заголовке `Authorization: Bearer …`.

Клиент читалки получает книгу через `GET /api/v1/books/:id/read` с пользовательским JWT. После успешной передачи файла Go сохраняет открытие. Книги с доступом по подписке доступны, пока подписка в таблице `subscriptions` не отменена и не истекла.
