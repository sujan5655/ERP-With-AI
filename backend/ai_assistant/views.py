from django.conf import settings
from rest_framework import mixins, viewsets
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import AIConversation, AIMessage
from .serializers import (
    AIConversationDetailSerializer,
    AIConversationSerializer,
    AIMessageSerializer,
    ChatRequestSerializer,
)
from .services import ask_ai


class ChatView(APIView):
    module = "ai"
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"

    def get(self, request):
        return Response({"llm_enabled": bool(settings.GROQ_API_KEY), "model": settings.GROQ_MODEL if settings.GROQ_API_KEY else None})

    def post(self, request):
        data = ChatRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        question = data.validated_data["question"].strip()
        conv_id = data.validated_data.get("conversation_id")
        if conv_id:
            conversation = AIConversation.objects.filter(pk=conv_id, user=request.user).first()
            if conversation is None:
                raise NotFound("Conversation not found.")
        else:
            conversation = AIConversation.objects.create(user=request.user, title=question[:60])

        history = [
            {"role": "user" if m.role == AIMessage.Role.USER else "assistant", "content": m.content}
            for m in conversation.messages.all()
        ]
        answer, used = ask_ai(question, request.user, history)
        conversation.messages.create(role=AIMessage.Role.USER, content=question)
        reply = conversation.messages.create(role=AIMessage.Role.ASSISTANT, content=answer, tools_used=used)
        conversation.save(update_fields=["updated_at"])
        return Response({
            "conversation": AIConversationSerializer(conversation).data,
            "message": AIMessageSerializer(reply).data,
        })


class ConversationViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.DestroyModelMixin,
                          viewsets.GenericViewSet):
    module = "ai"
    pagination_class = None

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return AIConversation.objects.none()
        return AIConversation.objects.filter(user=self.request.user)

    def get_serializer_class(self):
        return AIConversationSerializer if self.action == "list" else AIConversationDetailSerializer
