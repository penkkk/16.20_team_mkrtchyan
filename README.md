# ITLib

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
### Проверка
```bash
docker compose --env-file backend/.env ps --all
curl http://whoami.localhost
curl -fsS http://localhost/ping
curl -fsS -o /dev/null http://localhost/
```

### Обмен с 1С

Задайте один сервисный токен в `backend/.env` (`INTEGRATION_1C_TOKEN`) и в константе 1С `ТокенAPIБиблиотеки`. В 1С укажите адрес API с путём `/api/v1/integration/1c`. Под этим путём доступны `GET /books`, `GET /reader-opens` и `GET /users`. Запросы передают токен в заголовке `Authorization: Bearer …`.

Клиент читалки получает книгу через `GET /api/v1/books/:id/read` с пользовательским JWT. После успешной передачи файла Go сохраняет открытие. Книги с доступом по подписке доступны до конца даты `auth.users.subscription_expires_at` включительно по UTC.
