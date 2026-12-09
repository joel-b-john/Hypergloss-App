import { appConfig } from '@/core/config/env';

type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEYS = new Set([
  'password',
  'newPassword',
  'token',
  'access_token',
  'refresh_token',
  'authorization',
  'apikey',
  'service_role_key',
  'secret',
]);

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key) || key.toLowerCase().includes('token')) {
        output[key] = '[REDACTED]';
      } else {
        output[key] = redactValue(val, depth + 1);
      }
    }
    return output;
  }
  return value;
}

function emitLog(level: LogLevel, event: string, context?: Record<string, unknown>): void {
  const payload = {
    ts: new Date().toISOString(),
    env: appConfig.appEnv,
    level,
    event,
    ...(context ? { context: redactValue(context) } : {}),
  };

  if (level === 'error') {
    console.error(JSON.stringify(payload));
    if (appConfig.errorReportingUrl) {
      void fetch(appConfig.errorReportingUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => undefined);
    }
  } else if (level === 'warn') {
    console.warn(JSON.stringify(payload));
  } else if (appConfig.appEnv !== 'production') {
    // eslint-disable-next-line no-console
    console.info(JSON.stringify(payload));
  }
}

export const logger = {
  info: (event: string, context?: Record<string, unknown>) => emitLog('info', event, context),
  warn: (event: string, context?: Record<string, unknown>) => emitLog('warn', event, context),
  error: (event: string, error?: unknown, context?: Record<string, unknown>) =>
    emitLog('error', event, {
      ...context,
      errorMessage: error instanceof Error ? error.message : String(error ?? ''),
    }),
};
