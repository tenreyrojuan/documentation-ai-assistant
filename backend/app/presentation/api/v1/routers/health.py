from typing import Annotated

from fastapi import APIRouter, Depends, Response, status

from app.domain.ports.health import DatabaseHealthPort
from app.presentation.api.v1.schemas.common import HealthResponse
from app.presentation.dependencies import get_health_checker

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def get_health(
    response: Response,
    health_checker: Annotated[DatabaseHealthPort, Depends(get_health_checker)],
) -> HealthResponse:
    db_ok = await health_checker.check_connection()
    if not db_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return HealthResponse(status="degraded", database="unavailable")
    return HealthResponse(status="ok", database="ok")
