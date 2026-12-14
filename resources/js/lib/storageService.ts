import type { AudioSlot } from '../shared/types';
import { apiFetch, getCsrfToken } from './firebase';
import { StorageUploadError } from '../shared/storageError';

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
  return 'Gagal mengunggah berkas ke penyimpanan Laravel.';
}

export async function uploadBlobToStorage(
  blob: Blob,
  storagePath: string,
  contentType: string,
  onProgress?: (percent: number) => void
): Promise<{ downloadUrl: string; storagePath: string }> {
  if (!blob || blob.size <= 0) {
    throw new StorageUploadError(
      'invalid_file',
      'Berkas kosong (0 byte) dan tidak dapat diunggah.',
      false
    );
  }

  const ext = storagePath.split('.').pop() || 'bin';
  const fileName = storagePath.split('/').pop() || `upload.${ext}`;
  const file = blob instanceof File ? blob : new File([blob], fileName, { type: contentType });

  const formData = new FormData();
  formData.append('file', file);
  formData.append('path', storagePath);

  onProgress?.(20);
  const resp = await fetch('/app-api/storage/upload', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      'X-CSRF-TOKEN': getCsrfToken(),
    },
    body: formData,
  });

  if (!resp.ok) {
    let msg = `Gagal mengunggah berkas (${resp.status}).`;
    try {
      const errBody = (await resp.json()) as { message?: string };
      if (errBody.message) msg = errBody.message;
    } catch {
      // ignore
    }
    throw new StorageUploadError('unknown', msg, false);
  }

  onProgress?.(100);
  const data = (await resp.json()) as { downloadUrl: string; storagePath: string };
  return data;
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
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ downloadUrl: string; storagePath: string }> {
  const safeName = sanitizeFileSegment(file.name);
  const ext = safeName.toLowerCase().endsWith('.pptx') ? 'pptx' : 'pdf';
  const contentType =
    ext === 'pptx'
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : 'application/pdf';
  const storagePath = `presentations/${eventId}/${deckId}/original_${safeName}`;
  return uploadBlobToStorage(file, storagePath, contentType, onProgress);
}

export async function uploadRenderedSlideAssets(
  eventId: string,
  deckId: string,
  pageNumber: number,
  slideImageBlob: Blob,
  thumbnailBlob: Blob
): Promise<{ imageUrl: string; thumbnailUrl: string }> {
  const padPage = String(pageNumber).padStart(3, '0');
  const [fullRes, thumbRes] = await Promise.all([
    uploadBlobToStorage(
      slideImageBlob,
      `presentations/${eventId}/${deckId}/slides/slide_${padPage}.png`,
      'image/png'
    ),
    uploadBlobToStorage(
      thumbnailBlob,
      `presentations/${eventId}/${deckId}/thumbs/thumb_${padPage}.jpg`,
      'image/jpeg'
    ),
  ]);

  return {
    imageUrl: fullRes.downloadUrl,
    thumbnailUrl: thumbRes.downloadUrl,
  };
}

export async function uploadAudioFileToStorage(
  eventId: string,
  slot: AudioSlot,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ downloadUrl: string; storagePath: string }> {
  const safeName = sanitizeFileSegment(file.name);
  const contentType = file.type && file.type.startsWith('audio/') ? file.type : 'audio/mpeg';
  const storagePath = `audio/${eventId}/${slot}_${Date.now()}_${safeName}`;
  return uploadBlobToStorage(file, storagePath, contentType, onProgress);
}

export async function uploadBrandingLogoToStorage(
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ downloadUrl: string; storagePath: string }> {
  const safeName = sanitizeFileSegment(file.name);
  const contentType = file.type && file.type.startsWith('image/') ? file.type : 'image/png';
  const storagePath = `branding/logo_${Date.now()}_${safeName}`;
  return uploadBlobToStorage(file, storagePath, contentType, onProgress);
}
