import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { subscribeUnauthorized } from "../../../shared/api/axiosClient";
import { tokenStorage } from "../../../shared/api/tokenStorage";
import { useToast } from "../../../shared/hooks/useToast";
import { authService, type AuthServicePort } from "../services/authService";
import type {
  AuthUser,
  LoginPayload,
  RegisterPayload,
} from "../types/auth.types";
import { AuthContext, type AuthContextValue } from "./authContextDef";

export interface AuthProviderProps {
  children: ReactNode;
  service?: AuthServicePort;
}

export function AuthProvider({
  children,
  service = authService,
}: AuthProviderProps) {
  const { notify } = useToast();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrating, setIsHydrating] = useState<boolean>(
    () => tokenStorage.getToken() !== null
  );

  useEffect(() => {
    const token = tokenStorage.getToken();
    if (!token) {
      return undefined;
    }

    const controller = new AbortController();
    service
      .getProfile(controller.signal)
      .then((profile) => {
        setUser(profile);
        setIsHydrating(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        tokenStorage.clearToken();
        setUser(null);
        setIsHydrating(false);
      });

    return () => {
      controller.abort();
    };
  }, [service]);

  useEffect(() => {
    return subscribeUnauthorized(() => {
      tokenStorage.clearToken();
      setUser(null);
      notify("info", "Tu sesión expiró. Iniciá sesión nuevamente.");
    });
  }, [notify]);

  const login = useCallback(
    async (payload: LoginPayload) => {
      const response = await service.login(payload);
      tokenStorage.setToken(response.access_token);
      setUser(response.user);
      notify("success", `Bienvenido, ${response.user.full_name}.`);
    },
    [notify, service]
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const response = await service.register(payload);
      tokenStorage.setToken(response.access_token);
      setUser(response.user);
      notify("success", "Cuenta creada correctamente.");
    },
    [notify, service]
  );

  const logout = useCallback(() => {
    tokenStorage.clearToken();
    setUser(null);
    notify("info", "Sesión cerrada.");
  }, [notify]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isHydrating,
      login,
      register,
      logout,
    }),
    [isHydrating, login, logout, register, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
