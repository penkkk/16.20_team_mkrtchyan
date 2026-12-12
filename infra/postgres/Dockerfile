# Keep Alpine/PG18 to remain compatible with the project's existing data volume.
FROM postgres:18-alpine AS builder
ARG PGVECTOR_VERSION=v0.8.2
RUN apk add --no-cache git build-base
RUN git clone --depth 1 --branch "$PGVECTOR_VERSION" https://github.com/pgvector/pgvector.git /tmp/pgvector
WORKDIR /tmp/pgvector
RUN make OPTFLAGS="" with_llvm=no && make with_llvm=no install

FROM postgres:18-alpine
COPY --from=builder /usr/local/lib/postgresql/vector.so /usr/local/lib/postgresql/vector.so
COPY --from=builder /usr/local/share/postgresql/extension/vector* /usr/local/share/postgresql/extension/
