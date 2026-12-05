import { axiosClient } from "../../../shared/api/axiosClient";
import type {
  AuthTokenResponse,
  AuthUser,
  LoginPayload,
  RegisterPayload,
} from "../types/auth.types";

export interface AuthServicePort {
  login(payload: LoginPayload): Promise<AuthTokenResponse>;
  register(payload: RegisterPayload): Promise<AuthTokenResponse>;
  getProfile(signal?: AbortSignal): Promise<AuthUser>;
}

export const authService: AuthServicePort = {
  async login(payload: LoginPayload): Promise<AuthTokenResponse> {
    const response = await axiosClient.post<AuthTokenResponse>(
      "/api/v1/auth/login",
      payload
    );
    return response.data;
  },

  async register(payload: RegisterPayload): Promise<AuthTokenResponse> {
    const response = await axiosClient.post<AuthTokenResponse>(
      "/api/v1/auth/register",
      payload
    );
    return response.data;
  },

  async getProfile(signal?: AbortSignal): Promise<AuthUser> {
    const response = await axiosClient.get<AuthUser>("/api/v1/auth/me", {
      signal,
    });
    return response.data;
  },
};
