import axios, { type AxiosError } from "axios";
import { AppRequestError, isApiErrorPayload } from "./errors";
import { tokenStorage } from "./tokenStorage";

const configuredBaseUrl: unknown = import.meta.env.VITE_API_BASE_URL;

export const API_BASE_URL: string =
  typeof configuredBaseUrl === "string" && configuredBaseUrl.length > 0
    ? configuredBaseUrl.endsWith("/")
      ? configuredBaseUrl.slice(0, -1)
      : configuredBaseUrl
    : "";

type UnauthorizedListener = () => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();

export function subscribeUnauthorized(
  listener: UnauthorizedListener
): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export function normalizeAxiosError(error: unknown): unknown {
  if (axios.isCancel(error)) {
    return new DOMException("Request cancelled", "AbortError");
  }
  if (error instanceof DOMException && error.name === "AbortError") {
    return error;
  }
  if (error instanceof AppRequestError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<unknown>;
    const status = axiosError.response?.status ?? 0;
    const responseData = axiosError.response?.data;

    if (status === 401) {
      const requestUrl = axiosError.config?.url ?? "";
      const isAuthCredentialEndpoint =
        requestUrl.includes("/api/v1/auth/login") ||
        requestUrl.includes("/api/v1/auth/register");
      if (!isAuthCredentialEndpoint) {
        notifyUnauthorized();
      }
    }

    if (isApiErrorPayload(responseData)) {
      return new AppRequestError(
        status,
        responseData.code,
        responseData.detail
      );
    }

    if (status === 0) {
      return new AppRequestError(
        0,
        "NETWORK_ERROR",
        "No pudimos conectarnos con el servicio. Verificá tu conexión e intentá nuevamente."
      );
    }

    return new AppRequestError(
      status,
      "HTTP_ERROR",
      "No se pudo completar la solicitud en este momento."
    );
  }

  return error;
}

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30_000,
});

axiosClient.interceptors.request.use((config) => {
  const token = tokenStorage.getToken();
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(normalizeAxiosError(error))
);
