import type { AudioSlot } from '../shared/types';
import {
  apiFetch,
  clearAdminSessionState,
  getAdminSessionToken,
  getCsrfToken,
  refreshSessionCsrf,
} from './firebase';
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

interface ChunkUploadMeta {
  uploadId: string;
  chunkIndex: number;
  totalChunks: number;
}

const SINGLE_UPLOAD_MAX_BYTES = 600 * 1024;
const DEFAULT_CHUNK_BYTES = 512 * 1024;

function sendUploadXhr(
  file: Blob,
  fileName: string,
  storagePath: string,
  csrfToken: string,
  onProgress?: (percent: number) => void,
  options?: StorageUploadOptions,
  chunkMeta?: ChunkUploadMeta
): Promise<{ partial?: boolean; downloadUrl?: string; storagePath?: string }> {
  return new Promise((resolve, reject) => {
    if (options?.signal?.aborted) {
      reject(new StorageUploadError('canceled', 'Unggahan dibatalkan oleh pengguna.', false));
      return;
    }

    const formData = new FormData();
    formData.append('file', file, fileName);
    formData.append('path', storagePath);
    if (chunkMeta) {
      formData.append('uploadId', chunkMeta.uploadId);
      formData.append('chunkIndex', String(chunkMeta.chunkIndex));
      formData.append('totalChunks', String(chunkMeta.totalChunks));
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/app-api/storage/upload', true);
    xhr.withCredentials = true;
    xhr.timeout = options?.timeoutMs ?? 120_000;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    if (csrfToken) {
      xhr.setRequestHeader('X-CSRF-TOKEN', csrfToken);
    }
    const sessionToken = getAdminSessionToken();
    if (sessionToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${sessionToken}`);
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
        if (xhr.status === 401) {
          clearAdminSessionState();
        }
        reject(
          new StorageUploadError(
            'unauthenticated',
            'Sesi admin berakhir atau akses ditolak. Silakan login kembali lalu ulangi unggahan.',
            false
          )
        );
        return;
      }

      if (xhr.status === 413) {
        reject(new RetryableUploadError('Ukuran berkas melebihi batas sekali kirim server.', 413, 'server'));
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
          const data = JSON.parse(rawText) as {
            partial?: boolean;
            downloadUrl?: string;
            storagePath?: string;
          };
          if (chunkMeta && chunkMeta.chunkIndex < chunkMeta.totalChunks - 1 && data?.partial) {
            onProgress?.(100);
            resolve({ partial: true });
            return;
          }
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

async function sendSingleChunkWithRetry(
  chunkBlob: Blob,
  fileName: string,
  storagePath: string,
  onProgress?: (percent: number) => void,
  options?: StorageUploadOptions,
  chunkMeta?: ChunkUploadMeta
): Promise<{ partial?: boolean; downloadUrl?: string; storagePath?: string }> {
  const maxAttempts = 3;
  let csrf = getCsrfToken();

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await sendUploadXhr(
        chunkBlob,
        fileName,
        storagePath,
        csrf,
        onProgress,
        options,
        chunkMeta
      );
    } catch (err) {
      if (err instanceof StorageUploadError) {
        throw err;
      }
      if (err instanceof RetryableUploadError && err.status === 413) {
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
}

async function uploadInChunks(
  memoryFile: File,
  storagePath: string,
  chunkSize: number,
  onProgress?: (percent: number) => void,
  options?: StorageUploadOptions
): Promise<{ downloadUrl: string; storagePath: string }> {
  const totalChunks = Math.max(1, Math.ceil(memoryFile.size / chunkSize));
  const uploadId = `up_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
    if (options?.signal?.aborted) {
      throw new StorageUploadError('canceled', 'Unggahan dibatalkan oleh pengguna.', false);
    }
    const start = chunkIndex * chunkSize;
    const end = Math.min(memoryFile.size, start + chunkSize);
    const slice = memoryFile.slice(start, end, 'application/octet-stream');

    const res = await sendSingleChunkWithRetry(
      slice,
      `${memoryFile.name}.part${chunkIndex}`,
      storagePath,
      (chunkPct) => {
        const overall = Math.min(
          99,
          Math.max(1, Math.round(((chunkIndex + chunkPct / 100) / totalChunks) * 100))
        );
        onProgress?.(overall);
      },
      options,
      { uploadId, chunkIndex, totalChunks }
    );

    if (chunkIndex === totalChunks - 1) {
      if (!res.downloadUrl) {
        throw new StorageUploadError(
          'unknown',
          'Server tidak mengembalikan URL berkas setelah penggabungan potongan unggahan.',
          true
        );
      }
      onProgress?.(100);
      return {
        downloadUrl: res.downloadUrl,
        storagePath: res.storagePath || storagePath,
      };
    }
  }

  throw new StorageUploadError('unknown', 'Gagal menyelesaikan unggahan bertahap.', true);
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
    if (memoryFile.size > SINGLE_UPLOAD_MAX_BYTES) {
      return await uploadInChunks(memoryFile, storagePath, DEFAULT_CHUNK_BYTES, onProgress, options);
    }

    try {
      const res = await sendSingleChunkWithRetry(
        memoryFile,
        fileName,
        storagePath,
        onProgress,
        options
      );
      if (res.downloadUrl) {
        return {
          downloadUrl: res.downloadUrl,
          storagePath: res.storagePath || storagePath,
        };
      }
      throw new StorageUploadError('unknown', 'Respons unggahan server tidak valid.', true);
    } catch (err) {
      if (err instanceof RetryableUploadError && err.status === 413) {
        return await uploadInChunks(
          memoryFile,
          storagePath,
          256 * 1024,
          onProgress,
          options
        );
      }
      throw err;
    }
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
  const slideIsJpeg = slideImageBlob.type === 'image/jpeg';
  const slideIsWebp = slideImageBlob.type === 'image/webp';
  const slideExt = slideIsJpeg ? 'jpg' : slideIsWebp ? 'webp' : 'png';
  const slideMime = slideIsJpeg ? 'image/jpeg' : slideIsWebp ? 'image/webp' : 'image/png';

  // Upload sequentially to avoid concurrent PHP-FPM session lock contention
  const fullRes = await uploadBlobToStorage(
    slideImageBlob,
    `presentations/${eventId}/${deckId}/slides/slide_${padPage}.${slideExt}`,
    slideMime,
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
