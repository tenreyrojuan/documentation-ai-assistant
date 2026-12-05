const AUTH_TOKEN_STORAGE_KEY = "doc_ai_assistant_access_token";

export const tokenStorage = {
  getToken(): string | null {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  },

  setToken(token: string): void {
    window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
  },

  clearToken(): void {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  },
};
