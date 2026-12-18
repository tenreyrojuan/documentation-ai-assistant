from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.application.use_cases.auth import LoginUserUseCase, RegisterUserUseCase
from app.domain.entities.user import User
from app.presentation.api.v1.schemas.auth import (
    AuthTokenResponse,
    LoginRequest,
    RegisterRequest,
    UserResponse,
)
from app.presentation.dependencies import (
    enforce_auth_rate_limit,
    get_current_user,
    get_login_user_use_case,
    get_register_user_use_case,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_auth_rate_limit)],
)
async def register_user(
    body: RegisterRequest,
    use_case: Annotated[RegisterUserUseCase, Depends(get_register_user_use_case)],
) -> AuthTokenResponse:
    result = await use_case.execute(
        email=str(body.email),
        full_name=body.full_name,
        password=body.password,
    )
    return AuthTokenResponse(
        access_token=result.access_token,
        user=UserResponse.model_validate(result.user),
    )


@router.post(
    "/login",
    response_model=AuthTokenResponse,
    dependencies=[Depends(enforce_auth_rate_limit)],
)
async def login_user(
    body: LoginRequest,
    use_case: Annotated[LoginUserUseCase, Depends(get_login_user_use_case)],
) -> AuthTokenResponse:
    result = await use_case.execute(email=str(body.email), password=body.password)
    return AuthTokenResponse(
        access_token=result.access_token,
        user=UserResponse.model_validate(result.user),
    )


@router.get("/me", response_model=UserResponse)
async def get_authenticated_profile(
    current_user: Annotated[User, Depends(get_current_user)],
) -> UserResponse:
    return UserResponse.model_validate(current_user)
