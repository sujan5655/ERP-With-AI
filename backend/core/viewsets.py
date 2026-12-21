import json

from django.core.serializers.json import DjangoJSONEncoder
from rest_framework import viewsets

from audit_logs.models import AuditLog
from audit_logs.services import log_action


def _jsonable(data):
    return json.loads(json.dumps(data, cls=DjangoJSONEncoder, default=str))


class AuditedModelViewSet(viewsets.ModelViewSet):
    """ModelViewSet that writes an audit-log entry for every create/update/delete."""

    module = None
    audit_exclude = ("created_at", "updated_at")

    def _snapshot(self, instance):
        data = self.get_serializer(instance).data
        return {k: v for k, v in _jsonable(data).items() if k not in self.audit_exclude}

    def _model_name(self):
        return self.get_queryset().model.__name__

    def perform_create(self, serializer):
        instance = serializer.save(**self.extra_save_kwargs(create=True))
        log_action(
            request=self.request,
            action=AuditLog.Action.CREATE,
            model_name=self._model_name(),
            object_id=instance.pk,
            description=f"Created {self._model_name()} {instance}",
            new_values=self._snapshot(instance),
        )

    def perform_update(self, serializer):
        old = self._snapshot(serializer.instance)
        instance = serializer.save(**self.extra_save_kwargs(create=False))
        new = self._snapshot(instance)
        changed_old = {k: v for k, v in old.items() if new.get(k) != v}
        changed_new = {k: new[k] for k in changed_old}
        log_action(
            request=self.request,
            action=AuditLog.Action.UPDATE,
            model_name=self._model_name(),
            object_id=instance.pk,
            description=f"Updated {self._model_name()} {instance}",
            old_values=changed_old,
            new_values=changed_new,
        )

    def perform_destroy(self, instance):
        old = self._snapshot(instance)
        pk, label = instance.pk, str(instance)
        instance.delete()
        log_action(
            request=self.request,
            action=AuditLog.Action.DELETE,
            model_name=self._model_name(),
            object_id=pk,
            description=f"Deleted {self._model_name()} {label}",
            old_values=old,
        )

    def extra_save_kwargs(self, create):
        return {}
