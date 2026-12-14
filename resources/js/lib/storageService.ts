import type { AudioSlot } from '../shared/types';
import { apiFetch, getCsrfToken, refreshSessionCsrf } from './firebase';
import { setBackgroundPollingPaused } from './firestoreService';
import { StorageUploadError } from '../shared/storageError';

export interface StorageUploadOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

function sanitizeFileSegment(name: string): string {
  return (
    name
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 80) || 'file'
  );
}

export function formatStorageError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return 'Gagal mengunggah berkas ke penyimpanan server.';
}

class RetryableUploadError extends Error {
  readonly status: number;
  readonly reason: 'timeout' | 'csrf' | 'network' | 'server';

  constructor(message: string, status: number, reason: 'timeout' | 'csrf' | 'network' | 'server') {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

function sendUploadXhr(
  file: File,
  storagePath: string,
  csrfToken: string,
  onProgress?: (percent: number) => void,
  options?: StorageUploadOptions
): Promise<{ downloadUrl: string; storagePath: string }> {
  return new Promise((resolve, reject) => {
    if (options?.signal?.aborted) {
      reject(new StorageUploadError('canceled', 'Unggahan dibatalkan oleh pengguna.', false));
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('path', storagePath);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/app-api/storage/upload', true);
    xhr.withCredentials = true;
    xhr.timeout = options?.timeoutMs ?? 60_000;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    if (csrfToken) {
      xhr.setRequestHeader('X-CSRF-TOKEN', csrfToken);
    }

    let settled = false;
    const cleanup = () => {
      options?.signal?.removeEventListener('abort', handleExternalAbort);
    };
    const handleExternalAbort = () => {
      if (!settled) {
        xhr.abort();
      }
    };
    options?.signal?.addEventListener('abort', handleExternalAbort, { once: true });

    onProgress?.(5);

    xhr.upload.onprogress = (ev) => {
      if (settled) return;
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(94, Math.max(5, Math.round((ev.loaded / ev.total) * 90) + 5));
        onProgress?.(pct);
      } else {
        onProgress?.(45);
      }
    };

    xhr.upload.onload = () => {
      if (!settled) {
        onProgress?.(96);
      }
    };

    xhr.onload = () => {
      if (settled) return;
      settled = true;
      cleanup();

      const rawText = xhr.responseText || '';
      const trimmed = rawText.trim();
      const contentType = (xhr.getResponseHeader('content-type') || '').toLowerCase();
      const looksLikeHtml =
        contentType.includes('text/html') ||
        trimmed.startsWith('<!DOCTYPE') ||
        trimmed.startsWith('<html') ||
        trimmed.startsWith('<');

      if (xhr.status === 419) {
        reject(
          new RetryableUploadError(
            'Sesi keamanan unggahan (CSRF) kedaluwarsa.',
            419,
            'csrf'
          )
        );
        return;
      }

      if (xhr.status === 401 || xhr.status === 403 || (looksLikeHtml && xhr.responseURL.includes('/login'))) {
        reject(
          new StorageUploadError(
            'unauthenticated',
            'Sesi admin berakhir atau akses ditolak. Silakan muat ulang halaman lalu login kembali.',
            false
          )
        );
        return;
      }

      if (xhr.status === 413) {
        reject(
          new StorageUploadError(
            'unknown',
            'Berkas ditolak server karena melebihi batas ukuran unggah (HTTP 413). Pastikan batas client_max_body_size Nginx dan upload_max_filesize PHP mencukupi.',
            true
          )
        );
        return;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (looksLikeHtml) {
          reject(
            new StorageUploadError(
              'unauthenticated',
              'Server mengembalikan halaman HTML alih-alih respons unggahan JSON. Pastikan sesi admin masih aktif.',
              true
            )
          );
          return;
        }
        try {
          const data = JSON.parse(rawText) as { downloadUrl?: string; storagePath?: string };
          if (!data?.downloadUrl) {
            reject(
              new StorageUploadError(
                'unknown',
                'Respons unggahan server tidak menyertakan URL berkas.',
                true
              )
            );
            return;
          }
          onProgress?.(100);
          resolve({
            downloadUrl: data.downloadUrl,
            storagePath: data.storagePath || storagePath,
          });
        } catch {
          reject(
            new StorageUploadError(
              'unknown',
              'Respons server setelah unggah tidak valid (bukan JSON).',
              true
            )
          );
        }
        return;
      }

      let serverMsg = `Gagal mengunggah berkas ke server (HTTP ${xhr.status}).`;
      if (!looksLikeHtml && trimmed) {
        try {
          const errJson = JSON.parse(rawText) as {
            message?: string;
            error?: string;
            errors?: Record<string, string[]>;
          };
          if (errJson.errors) {
            const firstKey = Object.keys(errJson.errors)[0];
            if (firstKey && errJson.errors[firstKey]?.[0]) {
              serverMsg = errJson.errors[firstKey][0];
            }
          } else if (errJson.message) {
            serverMsg = errJson.message;
          } else if (errJson.error) {
            serverMsg = errJson.error;
          }
        } catch {
          // ignore non-JSON body
        }
      }

      if (xhr.status === 502 || xhr.status === 503 || xhr.status === 504 || xhr.status === 408) {
        reject(new RetryableUploadError(serverMsg, xhr.status, 'server'));
        return;
      }

      reject(new StorageUploadError('unknown', serverMsg, true));
    };

    xhr.ontimeout = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(
        new RetryableUploadError(
          'Waktu unggah ke server habis (timeout). Periksa koneksi atau respons server.',
          408,
          'timeout'
        )
      );
    };

    xhr.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(
        new RetryableUploadError(
          'Koneksi terputus saat mengunggah berkas ke server.',
          0,
          'network'
        )
      );
    };

    xhr.onabort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new StorageUploadError('canceled', 'Unggahan dibatalkan oleh pengguna.', false));
    };

    xhr.send(formData);
  });
}

export async function uploadBlobToStorage(
  blob: Blob,
  storagePath: string,
  contentType: string,
  onProgress?: (percent: number) => void,
  options?: StorageUploadOptions
): Promise<{ downloadUrl: string; storagePath: string }> {
  if (!blob || blob.size <= 0) {
    throw new StorageUploadError(
      'invalid_file',
      'Berkas kosong (0 byte) dan tidak dapat diunggah.',
      false
    );
  }

  if (options?.signal?.aborted) {
    throw new StorageUploadError('canceled', 'Unggahan dibatalkan oleh pengguna.', false);
  }

  const ext = storagePath.split('.').pop() || 'bin';
  const fileName = storagePath.split('/').pop() || `upload.${ext}`;

  // Materialize Blob/File into RAM first so OS/cloud-drive file handle locks never stall XHR mid-upload.
  let memoryFile: File;
  try {
    const buffer = await blob.arrayBuffer();
    memoryFile = new File([buffer], fileName, { type: contentType });
  } catch {
    throw new StorageUploadError(
      'invalid_file',
      'Browser tidak dapat membaca isi berkas dari perangkat. Pilih ulang file lalu coba lagi.',
      false
    );
  }

  setBackgroundPollingPaused(true);
  try {
    const maxAttempts = 3;
    let csrf = getCsrfToken();

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await sendUploadXhr(memoryFile, storagePath, csrf, onProgress, options);
      } catch (err) {
        if (err instanceof StorageUploadError) {
          throw err;
        }
        if (err instanceof RetryableUploadError && attempt < maxAttempts) {
          if (err.reason === 'csrf' || attempt === 1) {
            csrf = await refreshSessionCsrf();
          }
          await new Promise<void>((resolve, reject) => {
            const delayId = window.setTimeout(() => {
              options?.signal?.removeEventListener('abort', onAbort);
              resolve();
            }, 350 * attempt);
            const onAbort = () => {
              window.clearTimeout(delayId);
              reject(new StorageUploadError('canceled', 'Unggahan dibatalkan oleh pengguna.', false));
            };
            if (options?.signal) {
              if (options.signal.aborted) {
                onAbort();
              } else {
                options.signal.addEventListener('abort', onAbort, { once: true });
              }
            }
          });
          continue;
        }
        if (err instanceof RetryableUploadError) {
          throw new StorageUploadError(
            err.reason === 'timeout' ? 'timeout' : 'cors_or_network',
            err.message,
            true
          );
        }
        throw err;
      }
    }

    throw new StorageUploadError('unknown', 'Gagal mengunggah berkas ke penyimpanan server.', true);
  } finally {
    setBackgroundPollingPaused(false);
  }
}

export async function deleteFileFromStorage(storagePath?: string | null): Promise<void> {
  if (!storagePath) return;
  try {
    await apiFetch('/app-api/storage/delete', {
      method: 'POST',
      body: JSON.stringify({ path: storagePath }),
    });
  } catch {
    // ignore cleanup failure
  }
}

export async function uploadOriginalPresentationFile(
  eventId: string,
  deckId: string,
  file: File | Blob,
  onProgress?: (percent: number) => void,
  options?: StorageUploadOptions & { fileName?: string }
): Promise<{ downloadUrl: string; storagePath: string }> {
  const sourceName = options?.fileName || (file instanceof File ? file.name : 'presentasi.pdf');
  const safeName = sanitizeFileSegment(sourceName);
  const ext = safeName.toLowerCase().endsWith('.pptx') ? 'pptx' : 'pdf';
  const contentType =
    ext === 'pptx'
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : 'application/pdf';
  const storagePath = `presentations/${eventId}/${deckId}/original_${safeName}`;
  return uploadBlobToStorage(file, storagePath, contentType, onProgress, options);
}

export async function uploadRenderedSlideAssets(
  eventId: string,
  deckId: string,
  pageNumber: number,
  slideImageBlob: Blob,
  thumbnailBlob: Blob,
  options?: StorageUploadOptions
): Promise<{ imageUrl: string; thumbnailUrl: string }> {
  const padPage = String(pageNumber).padStart(3, '0');
  // Upload sequentially to avoid concurrent PHP-FPM session lock contention
  const fullRes = await uploadBlobToStorage(
    slideImageBlob,
    `presentations/${eventId}/${deckId}/slides/slide_${padPage}.png`,
    'image/png',
    undefined,
    options
  );
  const thumbRes = await uploadBlobToStorage(
    thumbnailBlob,
    `presentations/${eventId}/${deckId}/thumbs/thumb_${padPage}.jpg`,
    'image/jpeg',
    undefined,
    options
  );

  return {
    imageUrl: fullRes.downloadUrl,
    thumbnailUrl: thumbRes.downloadUrl,
  };
}

export async function uploadAudioFileToStorage(
  eventId: string,
  slot: AudioSlot,
  file: File,
  onProgress?: (percent: number) => void,
  options?: StorageUploadOptions
): Promise<{ downloadUrl: string; storagePath: string }> {
  const safeName = sanitizeFileSegment(file.name);
  const contentType = file.type && file.type.startsWith('audio/') ? file.type : 'audio/mpeg';
  const storagePath = `audio/${eventId}/${slot}_${Date.now()}_${safeName}`;
  return uploadBlobToStorage(file, storagePath, contentType, onProgress, options);
}

export async function uploadBrandingLogoToStorage(
  file: File,
  onProgress?: (percent: number) => void,
  options?: StorageUploadOptions
): Promise<{ downloadUrl: string; storagePath: string }> {
  const safeName = sanitizeFileSegment(file.name);
  const contentType = file.type && file.type.startsWith('image/') ? file.type : 'image/png';
  const storagePath = `branding/logo_${Date.now()}_${safeName}`;
  return uploadBlobToStorage(file, storagePath, contentType, onProgress, options);
}
