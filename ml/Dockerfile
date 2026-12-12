FROM python:3.11-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HOME=/models
WORKDIR /app
RUN groupadd --gid 10001 ml && useradd --uid 10001 --gid ml --create-home ml \
    && mkdir /models && chown ml:ml /models
COPY pyproject.toml ./
COPY src ./src

FROM base AS indexer
RUN pip install --no-cache-dir '.[indexer]'
USER ml
CMD ["python", "-m", "library_ml.indexer"]

FROM base AS embedder
ARG TORCH_INDEX_URL=https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir torch==2.9.1 --index-url "$TORCH_INDEX_URL" \
    && pip install --no-cache-dir '.[embedder]'
USER ml
EXPOSE 50051
CMD ["python", "-m", "library_ml.embedder"]
