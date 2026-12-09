export type AppErrorCode =
  | 'AUTH_ERROR'
  | 'AUTHORIZATION_ERROR'
  | 'VALIDATION_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR'
  | 'CONFLICT_ERROR'
  | 'NOT_FOUND_ERROR'
  | 'DATABASE_ERROR'
  | 'CONFIGURATION_ERROR'
  | 'UNKNOWN_ERROR';

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly userMessage: string;
  public readonly retryable: boolean;
  public readonly cause?: unknown;

  constructor(options: {
    code: AppErrorCode;
    message: string;
    userMessage: string;
    retryable?: boolean;
    cause?: unknown;
  }) {
    super(options.message);
    this.name = 'AppError';
    this.code = options.code;
    this.userMessage = options.userMessage;
    this.retryable = options.retryable ?? false;
    this.cause = options.cause;
  }
}

interface SupabaseLikeError {
  code?: string;
  message?: string;
  details?: string;
  status?: number;
}

function isSupabaseLikeError(err: unknown): err is SupabaseLikeError {
  return typeof err === 'object' && err !== null && ('message' in err || 'code' in err);
}

/**
 * Converts low-level Supabase, PostgreSQL, or network errors into safe,
 * user-friendly AppError instances without leaking SQL or sensitive data.
 */
export function normalizeError(err: unknown, fallbackMessage?: string): AppError {
  if (err instanceof AppError) {
    return err;
  }

  if (err instanceof Error && err.name === 'AbortError') {
    return new AppError({
      code: 'TIMEOUT_ERROR',
      message: 'Request timed out or was cancelled',
      userMessage: 'The request took too long. Please check your connection and try again.',
      retryable: true,
      cause: err,
    });
  }

  if (isSupabaseLikeError(err)) {
    const rawMsg = err.message ?? '';
    const lower = rawMsg.toLowerCase();
    const pgCode = err.code ?? '';

    if (
      lower.includes('network request failed') ||
      lower.includes('failed to fetch') ||
      lower.includes('internet') ||
      lower.includes('timeout')
    ) {
      return new AppError({
        code: 'NETWORK_ERROR',
        message: rawMsg,
        userMessage: 'Unable to reach the server. Check your internet connection and retry.',
        retryable: true,
        cause: err,
      });
    }

    if (
      err.status === 401 ||
      lower.includes('invalid login credentials') ||
      lower.includes('jwt') ||
      lower.includes('session')
    ) {
      return new AppError({
        code: 'AUTH_ERROR',
        message: rawMsg,
        userMessage: lower.includes('invalid login')
          ? 'Incorrect email or password.'
          : 'Your session has expired. Please sign in again.',
        retryable: false,
        cause: err,
      });
    }

    if (
      pgCode === '42501' ||
      err.status === 403 ||
      lower.includes('insufficient_privilege') ||
      lower.includes('unauthorized') ||
      lower.includes('forbidden') ||
      lower.includes('inactive account')
    ) {
      return new AppError({
        code: 'AUTHORIZATION_ERROR',
        message: rawMsg,
        userMessage: 'You do not have permission to perform this action.',
        retryable: false,
        cause: err,
      });
    }

    if (pgCode === '23505' || lower.includes('duplicate') || lower.includes('already')) {
      return new AppError({
        code: 'CONFLICT_ERROR',
        message: rawMsg,
        userMessage: mapUniqueConstraintMessage(rawMsg),
        retryable: false,
        cause: err,
      });
    }

    if (
      pgCode === '23514' ||
      pgCode === '22023' ||
      lower.includes('invalid') ||
      lower.includes('exceeds')
    ) {
      return new AppError({
        code: 'VALIDATION_ERROR',
        message: rawMsg,
        userMessage: sanitizeBusinessRuleMessage(rawMsg),
        retryable: false,
        cause: err,
      });
    }

    if (pgCode === 'P0002' || pgCode === 'PGRST116' || lower.includes('not found')) {
      return new AppError({
        code: 'NOT_FOUND_ERROR',
        message: rawMsg,
        userMessage: 'The requested record could not be found.',
        retryable: false,
        cause: err,
      });
    }

    return new AppError({
      code: 'DATABASE_ERROR',
      message: rawMsg || 'Database operation failed',
      userMessage:
        fallbackMessage ?? 'Something went wrong while saving your data. Please try again.',
      retryable: true,
      cause: err,
    });
  }

  return new AppError({
    code: 'UNKNOWN_ERROR',
    message: err instanceof Error ? err.message : String(err),
    userMessage: fallbackMessage ?? 'An unexpected error occurred. Please try again.',
    retryable: false,
    cause: err,
  });
}

function mapUniqueConstraintMessage(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('uq_customers_active_phone')) {
    return 'A customer with this phone number already exists.';
  }
  if (lower.includes('uq_customers_active_email')) {
    return 'A customer with this email address already exists.';
  }
  if (lower.includes('uq_vehicles_active_plate')) {
    return 'A vehicle with this license plate is already registered.';
  }
  if (lower.includes('uq_services_active_name')) {
    return 'An active service with this name already exists.';
  }
  if (lower.includes('uq_attendance')) {
    return 'Attendance has already been recorded for today.';
  }
  if (lower.includes('idempotency')) {
    return 'This payment request was already processed.';
  }
  return 'A duplicate record already exists.';
}

function sanitizeBusinessRuleMessage(raw: string): string {
  const safePatterns = [
    'Invalid wash job status transition',
    'Payment amount',
    'Discount',
    'At least one service',
    'Cannot record payment on a cancelled',
    'Void existing payments',
    'Check-out time must be after check-in',
    'You already have an open shift',
    'Owners cannot deactivate',
  ];

  for (const pattern of safePatterns) {
    if (raw.includes(pattern)) {
      return raw;
    }
  }
  return 'Please review the entered details and try again.';
}
