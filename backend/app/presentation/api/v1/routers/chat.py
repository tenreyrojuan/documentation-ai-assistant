from collections.abc import AsyncIterator
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Body, Depends, Request, Response, status
from fastapi.responses import StreamingResponse

from app.application.use_cases.chat import (
    CreateChatSessionUseCase,
    DeleteChatSessionUseCase,
    GetChatSessionDetailUseCase,
    ListChatSessionsUseCase,
    StreamRagAnswerUseCase,
)
from app.domain.entities.user import User
from app.domain.value_objects.rag import (
    RagCitationsEvent,
    RagDoneEvent,
    RagErrorEvent,
    RagStreamEvent,
    RagTokenEvent,
)
from app.presentation.api.v1.schemas.chat import (
    ChatMessageResponse,
    ChatSessionDetailResponse,
    ChatSessionListResponse,
    ChatSessionResponse,
    CitationSchema,
    CitationsSseEvent,
    CreateChatSessionRequest,
    DoneSseEvent,
    ErrorSseEvent,
    SendChatMessageRequest,
    TokenSseEvent,
)
from app.presentation.dependencies import (
    get_chat_rate_limiter,
    get_create_chat_session_use_case,
    get_current_user,
    get_delete_chat_session_use_case,
    get_get_chat_session_detail_use_case,
    get_list_chat_sessions_use_case,
    get_stream_rag_answer_use_case,
)
from app.presentation.rate_limit import SlidingWindowRateLimiter

router = APIRouter(prefix="/chat", tags=["chat"])


def _serialize_sse_event(event: RagStreamEvent) -> str:
    if isinstance(event, RagCitationsEvent):
        payload = CitationsSseEvent(
            citations=[CitationSchema.model_validate(item) for item in event.citations]
        ).model_dump_json()
    elif isinstance(event, RagTokenEvent):
        payload = TokenSseEvent(content=event.content).model_dump_json()
    elif isinstance(event, RagDoneEvent):
        payload = DoneSseEvent(
            message_id=event.message_id,
            session_title=event.session_title,
        ).model_dump_json()
    elif isinstance(event, RagErrorEvent):
        payload = ErrorSseEvent(code=event.code, detail=event.detail).model_dump_json()
    return f"data: {payload}\n\n"


@router.post(
    "/sessions",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_chat_session(
    current_user: Annotated[User, Depends(get_current_user)],
    use_case: Annotated[CreateChatSessionUseCase, Depends(get_create_chat_session_use_case)],
    body: Annotated[CreateChatSessionRequest | None, Body()] = None,
) -> ChatSessionResponse:
    title = body.title if body is not None else None
    session = await use_case.execute(user_id=current_user.id, title=title)
    return ChatSessionResponse.model_validate(session)


@router.get("/sessions", response_model=ChatSessionListResponse)
async def list_chat_sessions(
    current_user: Annotated[User, Depends(get_current_user)],
    use_case: Annotated[ListChatSessionsUseCase, Depends(get_list_chat_sessions_use_case)],
) -> ChatSessionListResponse:
    sessions = await use_case.execute(user_id=current_user.id)
    return ChatSessionListResponse(
        items=[ChatSessionResponse.model_validate(item) for item in sessions]
    )


@router.get("/sessions/{session_id}", response_model=ChatSessionDetailResponse)
async def get_chat_session_detail(
    session_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    use_case: Annotated[GetChatSessionDetailUseCase, Depends(get_get_chat_session_detail_use_case)],
) -> ChatSessionDetailResponse:
    detail = await use_case.execute(session_id=session_id, user_id=current_user.id)
    return ChatSessionDetailResponse(
        session=ChatSessionResponse.model_validate(detail.session),
        messages=[ChatMessageResponse.model_validate(msg) for msg in detail.messages],
    )


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_chat_session(
    session_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    use_case: Annotated[DeleteChatSessionUseCase, Depends(get_delete_chat_session_use_case)],
) -> Response:
    await use_case.execute(session_id=session_id, user_id=current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/sessions/{session_id}/messages/stream")
async def stream_chat_message(
    request: Request,
    session_id: UUID,
    body: SendChatMessageRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    use_case: Annotated[StreamRagAnswerUseCase, Depends(get_stream_rag_answer_use_case)],
    chat_rate_limiter: Annotated[SlidingWindowRateLimiter, Depends(get_chat_rate_limiter)],
) -> StreamingResponse:
    chat_rate_limiter.check(f"chat:{current_user.id}")
    domain_stream = await use_case.prepare_stream(
        session_id=session_id,
        user_id=current_user.id,
        question=body.question,
        document_ids=body.document_ids,
    )

    async def _sse_stream() -> AsyncIterator[str]:
        async for event in domain_stream:
            if await request.is_disconnected():
                break
            yield _serialize_sse_event(event)

    return StreamingResponse(
        _sse_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
