export type ParticipantJoinStatus = 'draft' | 'finished' | 'unavailable';

export class ParticipantJoinStatusError extends Error {
  status: ParticipantJoinStatus;

  constructor(status: ParticipantJoinStatus, message: string) {
    super(message);
    this.status = status;
    this.name = 'ParticipantJoinStatusError';
  }
}

export interface ParsedFirestoreErrorPayload {
  error?: string;
  operationType?: string;
  path?: string | null;
}

export function tryParseFirestoreErrorJson(message: string): ParsedFirestoreErrorPayload | null {
  const trimmed = message.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as ParsedFirestoreErrorPayload;
    if (parsed && typeof parsed === 'object' && typeof parsed.error === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function extractErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

function extractRawMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return '';
}

export function classifyParticipantLookupError(err: unknown, isOnline = true): string {
  if (err instanceof ParticipantJoinStatusError) {
    return err.message;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'ParticipantAuthUnavailableError'
  ) {
    const msg = extractRawMessage(err);
    if (msg) return msg;
  }

  const code = extractErrorCode(err).toLowerCase();
  const rawMessage = extractRawMessage(err);
  const parsedJson = rawMessage ? tryParseFirestoreErrorJson(rawMessage) : null;
  const effectiveMessage = (parsedJson?.error || rawMessage).toLowerCase();

  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
    return 'Anonymous Authentication belum diaktifkan di Firebase Console (Authentication → Sign-in method → Anonymous). Hubungi administrator atau gunakan mode simulasi.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain aplikasi ini belum diizinkan pada Firebase Authentication (Authorized domains). Hubungi administrator untuk menambahkan domain ini di Firebase Console.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Gagal memeriksa kode kegiatan. Periksa koneksi internet Anda.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Terlalu banyak percobaan masuk dari perangkat ini. Tunggu beberapa saat lalu coba lagi.';
  }

  const isOfflineOrUnavailable =
    !isOnline ||
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    effectiveMessage.includes('the client is offline') ||
    effectiveMessage.includes('failed to get document because the client is offline') ||
    effectiveMessage.includes('network error') ||
    effectiveMessage.includes('network-request-failed');

  if (isOfflineOrUnavailable) {
    return 'Gagal memeriksa kode kegiatan. Periksa koneksi internet Anda.';
  }

  const isPermissionDenied =
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    effectiveMessage.includes('missing or insufficient permissions') ||
    effectiveMessage.includes('permission_denied') ||
    effectiveMessage.includes('permission-denied');

  if (isPermissionDenied) {
    return 'Akses pemeriksaan kode kegiatan ditolak oleh aturan keamanan Firestore. Pastikan Firestore Rules terbaru sudah di-deploy dan kegiatan telah diaktifkan oleh admin.';
  }

  return 'Gagal memeriksa kode kegiatan. Silakan coba beberapa saat lagi atau hubungi panitia.';
}

export function formatParticipantActionError(err: unknown, fallbackMessage: string): string {
  if (!(err instanceof Error)) {
    return fallbackMessage;
  }
  const parsed = tryParseFirestoreErrorJson(err.message);
  if (parsed?.error) {
    const lower = parsed.error.toLowerCase();
    if (lower.includes('missing or insufficient permissions') || lower.includes('permission')) {
      return 'Akses ditolak oleh aturan keamanan Firebase. Pastikan kode kegiatan masih aktif atau muat ulang halaman.';
    }
    if (lower.includes('offline') || lower.includes('unavailable')) {
      return 'Koneksi ke server terputus. Periksa koneksi internet Anda dan coba lagi.';
    }
    return fallbackMessage;
  }
  return err.message || fallbackMessage;
}
