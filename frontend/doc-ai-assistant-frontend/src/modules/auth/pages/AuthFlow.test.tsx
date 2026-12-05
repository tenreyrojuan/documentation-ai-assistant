import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthLayout } from "../../../app/layouts/AuthLayout";
import { AppProviders } from "../../../app/providers/AppProviders";
import { ProtectedRoute } from "../../../app/router/ProtectedRoute";
import { tokenStorage } from "../../../shared/api/tokenStorage";
import type { AuthServicePort } from "../services/authService";
import { LoginPage } from "./LoginPage";
import { RegisterPage } from "./RegisterPage";

afterEach(() => {
  cleanup();
  tokenStorage.clearToken();
});

const SAMPLE_USER = {
  id: "user-1",
  email: "ada@empresa.com",
  full_name: "Ada Lovelace",
  created_at: "2026-11-24T10:00:00Z",
};

function createStubAuthService(): AuthServicePort {
  return {
    login: vi.fn<AuthServicePort["login"]>().mockResolvedValue({
      access_token: "jwt-token-xyz",
      token_type: "bearer",
      user: SAMPLE_USER,
    }),
    register: vi.fn<AuthServicePort["register"]>().mockResolvedValue({
      access_token: "jwt-token-new",
      token_type: "bearer",
      user: SAMPLE_USER,
    }),
    getProfile: vi
      .fn<AuthServicePort["getProfile"]>()
      .mockResolvedValue(SAMPLE_USER),
  };
}

describe("Auth routing, Context & Layouts", () => {
  it("redirects unauthenticated visitors from protected routes to /login and signs in cleanly", async () => {
    const user = userEvent.setup();
    const authService = createStubAuthService();

    render(
      <AppProviders authServiceOverride={authService}>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<div>Private Workspace</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(
      await screen.findByRole("heading", { name: "Iniciar sesión" })
    ).toBeInTheDocument();

    await user.type(
      screen.getByLabelText("Email corporativo"),
      "ada@empresa.com"
    );
    await user.type(screen.getByLabelText("Contraseña"), "StrongPassword123!");
    await user.click(screen.getByRole("button", { name: "Ingresar" }));

    expect(await screen.findByText("Private Workspace")).toBeInTheDocument();
    expect(tokenStorage.getToken()).toBe("jwt-token-xyz");
  });
});
