# Build from the repository root:  docker build -f apps/professional/Dockerfile -t sbs-pro .
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 APP_ENV=production WEB_UI_DIR=/srv/web-ui
WORKDIR /srv/backend
COPY apps/professional/backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/professional/backend/ /srv/backend/
COPY apps/web-ui/ /srv/web-ui/
RUN useradd --system --uid 10001 sbs && chown -R sbs /srv
USER sbs
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
