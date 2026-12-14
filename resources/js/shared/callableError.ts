const UNAVAILABLE_CALLABLE_CODES = new Set([
  'functions/internal',
  'internal',
  'functions/unimplemented',
  'unimplemented',
  'functions/unavailable',
  'unavailable',
  'functions/not-found',
  'not-found',
]);

export function extractCallableErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const raw = (err as { code?: unknown }).code;
    if (typeof raw === 'string') return raw.toLowerCase().trim();
  }
  return '';
}

export function isCloudFunctionUnavailableError(err: unknown): boolean {
  const code = extractCallableErrorCode(err);
  if (UNAVAILABLE_CALLABLE_CODES.has(code)) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    msg === 'internal' ||
    msg.includes('internal [0]') ||
    msg.includes('cors') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror')
  );
}

export function mapCallableError(
  err: unknown,
  fallbackMessage: string,
  unavailableHintMessage: string
): Error & { code?: string } {
  const code = extractCallableErrorCode(err);
  const rawMessage = err instanceof Error ? err.message : '';

  if (isCloudFunctionUnavailableError(err)) {
    const mapped = new Error(unavailableHintMessage) as Error & { code?: string };
    if (code) mapped.code = code;
    return mapped;
  }

  const cleanMsg = rawMessage.replace(/^FirebaseError:\s*/i, '').trim();
  const mapped = new Error(cleanMsg || fallbackMessage) as Error & { code?: string };
  if (code) mapped.code = code;
  return mapped;
}
