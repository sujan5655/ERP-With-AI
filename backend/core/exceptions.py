from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import ProtectedError
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


def exception_handler(exc, context):
    """Return errors as {"detail": str, "errors": {...}} so the UI can show them."""
    if isinstance(exc, ProtectedError):
        return Response(
            {"detail": "This record is used by other records and cannot be deleted. Deactivate it instead."},
            status=status.HTTP_409_CONFLICT,
        )
    if isinstance(exc, DjangoValidationError):
        exc = ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)

    response = drf_exception_handler(exc, context)
    if response is None:
        return None

    data = response.data
    if isinstance(data, dict) and "detail" in data:
        return response
    if isinstance(data, list):
        response.data = {"detail": " ".join(str(item) for item in data), "errors": data}
        return response
    if isinstance(data, dict):
        first = next(iter(data.values()), "")
        if isinstance(first, list) and first:
            first = first[0]
        field = next(iter(data.keys()), "")
        message = str(first) if field in ("non_field_errors",) else f"{field}: {first}"
        response.data = {"detail": message, "errors": data}
    return response
