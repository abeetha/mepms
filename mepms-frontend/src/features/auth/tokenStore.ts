/**
 * In-memory access token store.
 *
 * Security invariants:
 * - Access tokens exist only in JavaScript memory and are never written to
 *   localStorage, sessionStorage, IndexedDB, or non-HttpOnly cookies.
 * - Refresh tokens are managed exclusively by the backend via HttpOnly cookies
 *   and are never accessible to frontend JavaScript.
 * - Token values are never logged.
 */

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  if (typeof token !== 'string') {
    accessToken = null;
    return;
  }
  const trimmed = token.trim();
  accessToken = trimmed.length > 0 ? trimmed : null;
}

export function clearAccessToken(): void {
  accessToken = null;
}

export function hasAccessToken(): boolean {
  return accessToken !== null;
}
