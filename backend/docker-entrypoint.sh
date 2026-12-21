#!/bin/sh
# Usage: docker-entrypoint.sh web|worker|beat|<any command>
set -e

wait_for_db() {
  python - <<'PY'
import os, sys, time
import django
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()
from django.db import connection
for attempt in range(60):
    try:
        connection.ensure_connection()
        sys.exit(0)
    except Exception as exc:
        print(f"Waiting for database ({exc.__class__.__name__})…", flush=True)
        time.sleep(2)
sys.exit("Database never became available.")
PY
}

case "$1" in
  web)
    wait_for_db
    python manage.py migrate --noinput
    python manage.py ensure_admin
    if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
      python manage.py seed_demo || echo "Demo data already present – skipping seed."
    fi
    exec gunicorn config.wsgi:application \
      --bind 0.0.0.0:${PORT:-8000} \
      --workers "${GUNICORN_WORKERS:-3}" \
      --threads "${GUNICORN_THREADS:-2}" \
      --timeout "${GUNICORN_TIMEOUT:-90}" \
      --access-logfile - --error-logfile -
    ;;
  worker)
    wait_for_db
    exec celery -A config worker --loglevel=INFO --concurrency "${CELERY_CONCURRENCY:-2}"
    ;;
  beat)
    wait_for_db
    exec celery -A config beat --loglevel=INFO
    ;;
  *)
    exec "$@"
    ;;
esac
