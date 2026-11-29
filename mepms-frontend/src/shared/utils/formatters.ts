const SENSITIVE_KEY_PATTERN = /(password|passwd|secret|token|authorization|cookie|credential)/i;

export function formatDateTime(isoString?: string | null): string {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

function redactSensitiveKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactSensitiveKeys);
  }
  if (typeof value === 'object' && value !== null) {
    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key) && typeof entry === 'string') {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = redactSensitiveKeys(entry);
      }
    }
    return sanitized;
  }
  return value;
}

export function formatAuditJsonState(rawJson: string | null): string | null {
  if (rawJson === null || rawJson.trim().length === 0) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    return JSON.stringify(redactSensitiveKeys(parsed), null, 2);
  } catch {
    return rawJson;
  }
}
