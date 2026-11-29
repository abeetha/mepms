import { httpClient, refreshAccessTokenSingleFlight } from '../../shared/api/httpClient';
import type { AuthResponse, LoginRequest, UserProfile } from './types';

export async function loginApi(credentials: LoginRequest): Promise<AuthResponse> {
  const response = await httpClient.post<AuthResponse>(
    '/auth/login',
    {
      username: credentials.username.trim(),
      password: credentials.password,
    },
    {
      withCredentials: true,
      _skipAuthRefresh: true,
    },
  );
  return response.data;
}

export async function refreshAuthSessionApi(options?: {
  notifyCallbacks?: boolean;
}): Promise<AuthResponse> {
  return refreshAccessTokenSingleFlight(options);
}

export async function logoutApi(): Promise<void> {
  await httpClient.post<void>('/auth/logout', undefined, {
    withCredentials: true,
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
    },
    _skipAuthRefresh: true,
  });
}

export async function getCurrentUserApi(options?: {
  skipAuthRefresh?: boolean;
}): Promise<UserProfile> {
  const response = await httpClient.get<UserProfile>('/auth/me', {
    _skipAuthRefresh: options?.skipAuthRefresh ?? false,
  });
  return response.data;
}
