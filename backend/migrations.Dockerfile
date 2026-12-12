FROM migrate/migrate:v4.20.1

COPY migrations /migrations

ENTRYPOINT ["migrate", "-path", "/migrations"]
