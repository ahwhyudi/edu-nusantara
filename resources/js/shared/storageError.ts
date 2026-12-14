export type StorageErrorReason =
  | 'unauthenticated'
  | 'bucket_not_ready'
  | 'unauthorized'
  | 'cors_or_network'
  | 'offline'
  | 'canceled'
  | 'invalid_file'
  | 'timeout'
  | 'unknown';

export class StorageUploadError extends Error {
  reason: StorageErrorReason;
  canOfferFirestoreFallback: boolean;

  constructor(
    reason: StorageErrorReason,
    message: string,
    canOfferFirestoreFallback = false
  ) {
    super(message);
    this.reason = reason;
    this.canOfferFirestoreFallback = canOfferFirestoreFallback;
    this.name = 'StorageUploadError';
  }
}

export interface ClassifyStorageErrorInput {
  error: unknown;
  bucket?: string;
  bucketProbeStatus?: number | null;
  stalledAtZero?: boolean;
  isOnline?: boolean;
}

function extractStorageErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string') return code.toLowerCase();
  }
  return '';
}

function extractStorageHttpStatus(err: unknown): number | null {
  if (typeof err === 'object' && err !== null && 'status_' in err) {
    const st = (err as { status_?: unknown }).status_;
    if (typeof st === 'number' && st > 0) return st;
  }
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const st = (err as { status?: unknown }).status;
    if (typeof st === 'number' && st > 0) return st;
  }
  return null;
}

function extractMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return String(err ?? '');
}

export function classifyStorageError({
  error,
  bucket = '',
  bucketProbeStatus = null,
  stalledAtZero = false,
  isOnline = true,
}: ClassifyStorageErrorInput): {
  reason: StorageErrorReason;
  message: string;
  canOfferFirestoreFallback: boolean;
} {
  if (error instanceof StorageUploadError) {
    return {
      reason: error.reason,
      message: error.message,
      canOfferFirestoreFallback: error.canOfferFirestoreFallback,
    };
  }

  const code = extractStorageErrorCode(error);
  const httpStatus = extractStorageHttpStatus(error);
  const msg = extractMessage(error);
  const lower = msg.toLowerCase();
  const bucketLabel = bucket ? ` (${bucket})` : '';

  if (!isOnline) {
    return {
      reason: 'offline',
      message:
        'Unggahan ke Firebase Storage gagal karena perangkat sedang offline. Periksa koneksi internet Anda.',
      canOfferFirestoreFallback: false,
    };
  }

  if (code === 'storage/unauthenticated' || httpStatus === 401) {
    return {
      reason: 'unauthenticated',
      message:
        'Sesi autentikasi admin tidak valid atau kedaluwarsa. Silakan keluar lalu masuk ulang dengan akun Google.',
      canOfferFirestoreFallback: false,
    };
  }

  if (code === 'storage/unauthorized' || httpStatus === 403 || lower.includes('storage/unauthorized')) {
    return {
      reason: 'unauthorized',
      message:
        'Akses Firebase Storage ditolak. Pastikan Anda masuk sebagai Super Admin, Admin (dengan Custom Claim role), atau Pemateri dan storage.rules sudah di-deploy.',
      canOfferFirestoreFallback: true,
    };
  }

  if (
    bucketProbeStatus === 404 ||
    httpStatus === 404 ||
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found'
  ) {
    return {
      reason: 'bucket_not_ready',
      message: `Bucket Firebase Storage${bucketLabel} belum aktif di Firebase Console (HTTP 404). Aktifkan menu Storage di Firebase Console & deploy storage.rules, atau gunakan tombol simpan slide teks ke Firestore di bawah.`,
      canOfferFirestoreFallback: true,
    };
  }

  if (
    stalledAtZero ||
    code === 'storage/retry-limit-exceeded' ||
    lower.includes('cors') ||
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('preflight')
  ) {
    return {
      reason: 'cors_or_network',
      message: `Unggahan ke Firebase Storage${bucketLabel} terhenti di 0% karena terblokir CORS preflight atau bucket Storage belum dikonfigurasi. Pastikan Firebase Storage aktif dan aturan CORS bucket sudah diterapkan, atau simpan sebagai slide teks ke Firestore.`,
      canOfferFirestoreFallback: true,
    };
  }

  if (code === 'storage/canceled') {
    return {
      reason: 'canceled',
      message: 'Unggahan ke Firebase Storage dibatalkan.',
      canOfferFirestoreFallback: false,
    };
  }

  return {
    reason: 'unknown',
    message: `Gagal mengunggah berkas ke Firebase Storage: ${msg || 'Kesalahan tidak diketahui.'}`,
    canOfferFirestoreFallback: true,
  };
}
