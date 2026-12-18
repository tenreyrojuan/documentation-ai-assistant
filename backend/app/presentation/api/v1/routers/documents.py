from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, File, Response, UploadFile, status

from app.application.use_cases.documents import (
    DeleteDocumentUseCase,
    GetDocumentMarkdownUseCase,
    GetDocumentUseCase,
    ListDocumentsUseCase,
    UploadDocumentUseCase,
)
from app.domain.entities.user import User
from app.infrastructure.config.settings import Settings
from app.presentation.api.v1.schemas.documents import (
    DocumentListResponse,
    DocumentMarkdownResponse,
    DocumentPageResponse,
    DocumentResponse,
)
from app.presentation.dependencies import (
    BackgroundIngestionRunner,
    get_app_settings,
    get_background_ingestion_runner,
    get_current_user,
    get_delete_document_use_case,
    get_document_markdown_use_case,
    get_get_document_use_case,
    get_list_documents_use_case,
    get_upload_document_use_case,
    get_upload_rate_limiter,
)
from app.presentation.rate_limit import SlidingWindowRateLimiter

router = APIRouter(prefix="/documents", tags=["documents"])


@router.post("", response_model=DocumentResponse, status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: Annotated[UploadFile, File(...)],
    current_user: Annotated[User, Depends(get_current_user)],
    upload_use_case: Annotated[UploadDocumentUseCase, Depends(get_upload_document_use_case)],
    get_document_use_case: Annotated[GetDocumentUseCase, Depends(get_get_document_use_case)],
    ingestion_runner: Annotated[
        BackgroundIngestionRunner, Depends(get_background_ingestion_runner)
    ],
    upload_rate_limiter: Annotated[SlidingWindowRateLimiter, Depends(get_upload_rate_limiter)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> DocumentResponse:
    upload_rate_limiter.check(f"upload:{current_user.id}")
    job = await upload_use_case.execute(
        user_id=current_user.id,
        filename=file.filename,
        content_type=file.content_type,
        stream=file,
    )
    if settings.run_ingestion_in_background:
        background_tasks.add_task(
            ingestion_runner,
            job.document.id,
            job.document.filename,
            job.temp_file_path,
        )
        return DocumentResponse.model_validate(job.document)

    await ingestion_runner(
        job.document.id,
        job.document.filename,
        job.temp_file_path,
    )
    refreshed = await get_document_use_case.execute(
        document_id=job.document.id,
        user_id=current_user.id,
    )
    return DocumentResponse.model_validate(refreshed)


@router.get("", response_model=DocumentListResponse)
async def list_documents(
    current_user: Annotated[User, Depends(get_current_user)],
    use_case: Annotated[ListDocumentsUseCase, Depends(get_list_documents_use_case)],
) -> DocumentListResponse:
    documents = await use_case.execute(user_id=current_user.id)
    return DocumentListResponse(items=[DocumentResponse.model_validate(doc) for doc in documents])


@router.get("/{document_id}", response_model=DocumentResponse)
async def get_document(
    document_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    use_case: Annotated[GetDocumentUseCase, Depends(get_get_document_use_case)],
) -> DocumentResponse:
    document = await use_case.execute(document_id=document_id, user_id=current_user.id)
    return DocumentResponse.model_validate(document)


@router.get("/{document_id}/markdown", response_model=DocumentMarkdownResponse)
async def get_document_markdown(
    document_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    use_case: Annotated[GetDocumentMarkdownUseCase, Depends(get_document_markdown_use_case)],
) -> DocumentMarkdownResponse:
    result = await use_case.execute(document_id=document_id, user_id=current_user.id)
    return DocumentMarkdownResponse(
        document_id=result.document.id,
        filename=result.document.filename,
        page_count=result.document.page_count,
        pages=[DocumentPageResponse.model_validate(page) for page in result.pages],
        full_markdown=result.render_combined_markdown(),
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    use_case: Annotated[DeleteDocumentUseCase, Depends(get_delete_document_use_case)],
) -> Response:
    await use_case.execute(document_id=document_id, user_id=current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
