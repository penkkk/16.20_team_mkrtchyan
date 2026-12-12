# ML-сервис

`embedder` держит единственную копию BGE-M3 и обслуживает gRPC `Encode`.
`indexer` читает очередь PostgreSQL, скачивает PDF из Garage, извлекает страницы,
режет текст по токенам, вызывает embedder и атомарно сохраняет индекс.
Процессы разделены, поэтому воркер не загружает модель в GPU.

## Локальный запуск в Docker

Подготовьте настройки основного стека по корневому README и выполните из корня:

```sh
docker compose --env-file backend/.env up -d --build
docker compose --env-file backend/.env logs -f embedder indexer
docker compose --env-file backend/.env exec embedder \
  python -m library_ml.embedder.client "Тестовый запрос"
```

`ml/.env` локальному Compose не нужен. Он использует `postgres`, `garage` и
`embedder` как адреса внутри общей сети, CPU и локальный сервисный токен.
Первое скачивание модели занимает время; healthcheck становится успешным после
загрузки модели. Кеш сохраняется в `ml_models` независимо от пересборки образов.
Для NVIDIA GPU используется отдельный overlay и NVIDIA Container Toolkit.

Для dense embeddings используется поддерживаемый моделью Sentence Transformers;
выход нормализуется, размерность проверяется (1024). Ревизия зафиксирована.

## Запуск Python непосредственно на компьютере

Поднимите инфраструктуру и миграции без ML-контейнеров:

```sh
docker compose --env-file backend/.env -f docker-compose.app.yml up -d --build
python3 -m venv ml/.venv
ml/.venv/bin/python -m pip install --upgrade pip
ml/.venv/bin/python -m pip install -e './ml[embedder,indexer,dev]'
cp ml/.env.example ml/.env
```

В `ml/.env` для этого режима задайте:

```dotenv
EMBEDDING_GRPC_TARGET=127.0.0.1:50051
EMBEDDING_SERVICE_TOKEN=your-local-token
EMBEDDING_TLS_ENABLED=false
DATABASE_URL=postgresql://opd:opd@127.0.0.1:5432/opd
S3_ENDPOINT=http://127.0.0.1:3900
S3_ACCESS_KEY=your-local-garage-access-key
S3_SECRET_KEY=your-local-garage-secret-key
MODEL_PATH=BAAI/bge-m3
MODEL_DEVICE=cpu
```

Используйте фактический пароль/имя локальной БД и ключ Garage, которому разрешено
читать bucket `books`. `ml/.env` загружается автоматически при editable install;
переменные процесса имеют приоритет. Другой файл можно выбрать через `ML_ENV_FILE`.
На машине без CUDA установка PyTorch может потребовать CPU-колёса для вашей ОС.

В двух терминалах из корня репозитория:

```sh
ml/.venv/bin/python -m library_ml.embedder
ml/.venv/bin/python -m library_ml.indexer
```

После готовности модели:

```sh
ml/.venv/bin/python -m library_ml.embedder.client "Тестовый запрос"
```

## Пакеты и поведение

```text
src/library_ml/
  config.py       # настройки и загрузка .env
  embedder/       # модель, gRPC, healthcheck, CLI-клиент
  indexer/        # очередь, извлечение текста, чанки
  adapters/       # gRPC-клиент, PostgreSQL и lease/heartbeat
  generated/     # код из общего .proto
```

Миграциями владеет Go-проект. Триггер на `books` создаёт задачу или сбрасывает её
при изменении `book_key`; существующие книги также получают задачи. Удаление книги
каскадно удаляет её индекс и задачу. Воркер захватывает задачу короткой транзакцией
с `SKIP LOCKED` и обновляет lease через heartbeat. Просроченный lease допускает
повторный захват, а старый воркер не может перезаписать новые данные.
Публикация страниц, чанков и `indexed` происходит одной транзакцией.

Повторные попытки ограничены пятью. Для ручного перезапуска конкретной задачи:

```sql
UPDATE index_jobs SET state='queued', attempts=0, error=NULL,
  lease_token=NULL, lease_until=NULL, next_attempt_at=now()
WHERE book_id='UUID_КНИГИ';
```

Текущие ограничения: текстовые PDF до 100 MiB, без OCR; EPUB и сканы помечаются
`not_supported`. Чанк принадлежит одной странице. Go API использует индекс через
`GET /api/v1/search`; подключение фронтенда и точные bbox добавляются отдельно.
`EMBEDDING_MAX_TOKENS` проверяется до inference: длинные
тексты отклоняются, а не незаметно обрезаются. Батчи ограничены; при занятой модели
gRPC возвращает `RESOURCE_EXHAUSTED`, задача будет повторена позже.

## Проверки

```sh
ml/.venv/bin/python -m pip install -e './ml[indexer,dev]'
ml/.venv/bin/python -m pytest ml/tests -q
bash ml/tests/run-integration.sh
# Дополнительно скачивает и запускает настоящую BGE-M3 на CPU:
bash ml/tests/run-integration.sh --model
```

Интеграционные тесты используют отдельный Compose-проект, случайные host-порты
и временную базу `itlib_ml_test`; рабочая БД не используется. Контейнеры и тестовая
БД удаляются после запуска. Кеш модели остаётся в `itlib-ml-test-models` для
повторных тестов. Без Docker/БД соответствующие pytest-тесты пропускаются.
