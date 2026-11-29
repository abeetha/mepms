import { getAuthSessionEpoch } from '../../shared/api/httpClient';
import { getCurrentUserApi, refreshAuthSessionApi } from './authApi';
import { clearAccessToken } from './tokenStore';
import type { UserProfile } from './types';

/**
 * Shared authentication bootstrap promise.
 *
 * Ensures React 19 StrictMode double-effects in development share a single
 * POST /api/v1/auth/refresh -> GET /api/v1/auth/me initialization flow and
 * never replay a rotating refresh cookie concurrently.
 */
let sharedBootstrapPromise: Promise<UserProfile | null> | null = null;
let sharedBootstrapEpoch: number | null = null;

export function restoreAuthSessionOnce(): Promise<UserProfile | null> {
  const currentEpoch = getAuthSessionEpoch();

  if (sharedBootstrapPromise && sharedBootstrapEpoch === currentEpoch) {
    return sharedBootstrapPromise;
  }

  sharedBootstrapEpoch = currentEpoch;

  sharedBootstrapPromise = (async () => {
    try {
      await refreshAuthSessionApi({ notifyCallbacks: false });
      if (currentEpoch !== getAuthSessionEpoch()) {
        return null;
      }

      const profile = await getCurrentUserApi({ skipAuthRefresh: true });
      if (currentEpoch !== getAuthSessionEpoch()) {
        return null;
      }

      return profile;
    } catch {
      if (currentEpoch === getAuthSessionEpoch()) {
        clearAccessToken();
      }
      return null;
    }
  })();

  return sharedBootstrapPromise;
}

export function invalidateAuthBootstrap(): void {
  sharedBootstrapPromise = null;
  sharedBootstrapEpoch = null;
}

export function resetAuthBootstrapState(): void {
  sharedBootstrapPromise = null;
  sharedBootstrapEpoch = null;
}
