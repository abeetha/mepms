import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearAccessToken,
  getAccessToken,
  hasAccessToken,
  setAccessToken,
} from '../tokenStore';

describe('tokenStore (in-memory access token storage)', () => {
  beforeEach(() => {
    clearAccessToken();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    clearAccessToken();
  });

  it('supports safe set, get, has, and clear operations purely in memory', () => {
    expect(getAccessToken()).toBeNull();
    expect(hasAccessToken()).toBe(false);

    setAccessToken('  test-access-token-value  ');
    expect(getAccessToken()).toBe('test-access-token-value');
    expect(hasAccessToken()).toBe(true);

    // Blank strings normalize to null
    setAccessToken('   ');
    expect(getAccessToken()).toBeNull();
    expect(hasAccessToken()).toBe(false);

    setAccessToken('another-token');
    clearAccessToken();
    expect(getAccessToken()).toBeNull();
    expect(hasAccessToken()).toBe(false);
  });

  it('never persists access tokens to localStorage or sessionStorage', () => {
    const token = 'synthetic-jwt-header.synthetic-payload.synthetic-signature';
    setAccessToken(token);

    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(JSON.stringify(window.localStorage)).not.toContain(token);
    expect(JSON.stringify(window.sessionStorage)).not.toContain(token);
  });
});
