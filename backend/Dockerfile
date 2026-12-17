FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Corre sin root.
# media/: logos con STORAGE_BACKEND=local (docker compose monta un volumen).
RUN chmod +x /app/entrypoint.sh \
    && mkdir -p /app/media \
    && useradd --system --uid 10001 --no-create-home app \
    && chown -R app /app
USER app

EXPOSE 8000

ENTRYPOINT ["/app/entrypoint.sh"]
# Escucha en IPv4 e IPv6 en $PORT, en un solo proceso (ver app/serve.py).
CMD ["python", "-m", "app.serve"]
