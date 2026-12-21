from django.db import connection
from django.http import JsonResponse


def health_check(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        db = "ok"
    except Exception:  # pragma: no cover
        db = "error"
    code = 200 if db == "ok" else 503
    return JsonResponse({"status": "ok" if code == 200 else "degraded", "database": db}, status=code)
