import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ConversionEngine } from '../shared/types';
import { parsePptxToSvgSlides, type ParsedPptxSlide } from '../shared/pptxParser';
import { clearAdminSessionState, getAdminSessionToken, getCsrfToken } from './firebase';

export interface ServerPptxSlide {
  slideNumber: number;
  title: string;
  bullets?: string[];
  bodyText: string;
  bgColor?: string;
  textColor?: string;
}

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerSrc;

export interface ProcessedSlidePage {
  localId: string;
  pageNumber: number;
  title: string;
  bodyText: string;
  bgColor: string;
  aspectRatio: number;
  width: number;
  height: number;
  previewDataUrl: string;
  slideImageBlob: Blob;
  thumbnailBlob: Blob;
  selected: boolean;
}

export interface ProcessedPresentationResult {
  fileType: 'pdf' | 'pptx';
  engine: ConversionEngine;
  pages: ProcessedSlidePage[];
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal membuat gambar slide pada browser.'));
          return;
        }
        resolve(blob);
      },
      mime,
      quality
    );
  });
}

async function makeThumbnailFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  targetWidth = 360
): Promise<Blob> {
  const ratio = sourceCanvas.height / sourceCanvas.width;
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = targetWidth;
  thumbCanvas.height = Math.max(120, Math.round(targetWidth * ratio));
  const ctx = thumbCanvas.getContext('2d');
  if (!ctx) {
    return canvasToBlob(sourceCanvas, 'image/jpeg', 0.8);
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
  ctx.drawImage(sourceCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  return canvasToBlob(thumbCanvas, 'image/jpeg', 0.84);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function renderPdfBytesToSlides(
  bytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<ProcessedSlidePage[]> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const totalPages = Math.min(pdf.numPages, 150);
  const pages: ProcessedSlidePage[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    onProgress?.(pageNum, totalPages);
    const page = await pdf.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 1600;
    const scale = Math.max(1.2, Math.min(3.0, targetWidth / Math.max(1, baseViewport.width)));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas 2D tidak tersedia pada browser ini.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvas, canvasContext: ctx, viewport }).promise;

    let extractedText = '';
    try {
      const textContent = await page.getTextContent();
      extractedText = textContent.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 600);
    } catch {
      extractedText = '';
    }

    const slideImageBlob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
    const thumbnailBlob = await makeThumbnailFromCanvas(canvas);
    const previewDataUrl = canvas.toDataURL('image/jpeg', 0.72);

    const firstSentence = extractedText ? extractedText.split(/[.!?\n]/)[0].trim().slice(0, 80) : '';
    const title = firstSentence || `Halaman ${pageNum}`;

    pages.push({
      localId: `page_${pageNum}_${Date.now()}`,
      pageNumber: pageNum,
      title,
      bodyText: extractedText || title,
      bgColor: '#FFFFFF',
      aspectRatio: Number((canvas.width / Math.max(1, canvas.height)).toFixed(4)),
      width: canvas.width,
      height: canvas.height,
      previewDataUrl,
      slideImageBlob,
      thumbnailBlob,
      selected: true,
    });
  }

  return pages;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function renderParsedPptxSvgToCanvasBlobs(
  slide: ParsedPptxSlide
): Promise<ProcessedSlidePage> {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = Math.max(600, Math.round(1600 / Math.max(0.5, slide.aspectRatio)));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas 2D tidak tersedia.');

  ctx.fillStyle = slide.bgColor || '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const svgBlob = new Blob([slide.svg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve();
      };
      img.onerror = () => reject(new Error('Gagal merender SVG slide PPTX.'));
      img.src = svgUrl;
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }

  const slideImageBlob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
  const thumbnailBlob = await makeThumbnailFromCanvas(canvas);
  const previewDataUrl = canvas.toDataURL('image/jpeg', 0.78);

  return {
    localId: `pptx_${slide.pageNumber}_${Date.now()}`,
    pageNumber: slide.pageNumber,
    title: slide.title,
    bodyText: slide.bodyText,
    bgColor: slide.bgColor,
    aspectRatio: slide.aspectRatio,
    width: canvas.width,
    height: canvas.height,
    previewDataUrl,
    slideImageBlob,
    thumbnailBlob,
    selected: true,
  };
}

export async function renderSvgSlideToCanvasBlobs(
  slide: ServerPptxSlide
): Promise<ProcessedSlidePage> {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 900;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas 2D tidak tersedia.');

  const bgColor = slide.bgColor || '#1E1B4B';
  const textColor = slide.textColor || '#FFFFFF';

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 1600, 900);

  ctx.fillStyle = '#6D28D9';
  ctx.fillRect(0, 0, 1600, 14);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 54px "Plus Jakarta Sans", sans-serif';
  const titleLines = wrapTextLines(ctx, slide.title || `Slide ${slide.slideNumber}`, 1360).slice(0, 3);
  let y = 140;
  for (const line of titleLines) {
    ctx.fillText(line, 110, y);
    y += 72;
  }

  y += 28;
  ctx.font = '32px "DM Sans", sans-serif';
  const bullets = (slide.bullets ?? []).slice(0, 10);
  for (const bullet of bullets) {
    const wrapped = wrapTextLines(ctx, `• ${bullet}`, 1340).slice(0, 2);
    for (const line of wrapped) {
      if (y > 820) break;
      ctx.fillText(line, 120, y);
      y += 46;
    }
    y += 10;
  }

  ctx.globalAlpha = 0.55;
  ctx.font = '24px "JetBrains Mono", monospace';
  ctx.fillText(`Slide ${slide.slideNumber}`, 110, 855);
  ctx.globalAlpha = 1;

  const slideImageBlob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
  const thumbnailBlob = await makeThumbnailFromCanvas(canvas);
  const previewDataUrl = canvas.toDataURL('image/jpeg', 0.78);

  return {
    localId: `pptx_${slide.slideNumber}_${Date.now()}`,
    pageNumber: slide.slideNumber,
    title: slide.title,
    bodyText: slide.bodyText,
    bgColor,
    aspectRatio: Number((16 / 9).toFixed(4)),
    width: 1600,
    height: 900,
    previewDataUrl,
    slideImageBlob,
    thumbnailBlob,
    selected: true,
  };
}

export async function processPresentationFile(
  file: File,
  onProgress?: (stage: string, current?: number, total?: number) => void
): Promise<ProcessedPresentationResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) {
    onProgress?.('Membaca halaman PDF dengan PDF.js...', 0, 1);
    const buf = await file.arrayBuffer();
    const pages = await renderPdfBytesToSlides(new Uint8Array(buf), (cur, tot) => {
      onProgress?.(`Merender halaman PDF ${cur} dari ${tot}...`, cur, tot);
    });
    return {
      fileType: 'pdf',
      engine: 'pdfjs',
      pages,
    };
  }

  if (lower.endsWith('.pptx')) {
    onProgress?.('Mengonversi file PowerPoint (.pptx) di browser...');
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const parsed = await parsePptxToSvgSlides(buf);
      const pages: ProcessedSlidePage[] = [];
      for (let i = 0; i < parsed.slides.length; i += 1) {
        onProgress?.(`Merender slide PPTX ${i + 1} dari ${parsed.slides.length}...`, i + 1, parsed.slides.length);
        pages.push(await renderParsedPptxSvgToCanvasBlobs(parsed.slides[i]));
      }
      if (pages.length > 0) {
        return {
          fileType: 'pptx',
          engine: 'xml_svg_fallback',
          pages,
        };
      }
    } catch {
      // Fall back to server Laravel PPTX extraction endpoint
    }

    onProgress?.('Mengonversi file PowerPoint (.pptx) di server...');
    const formData = new FormData();
    formData.append('file', file);
    const sessionToken = getAdminSessionToken();

    const resp = await fetch('/app-api/presentation/convert-pptx', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-CSRF-TOKEN': getCsrfToken(),
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      body: formData,
    });

    if (!resp.ok) {
      if (resp.status === 401) {
        clearAdminSessionState();
      }
      const errBody = (await resp.json().catch(() => ({}))) as { error?: string; message?: string };
      throw new Error(errBody.error || errBody.message || 'Gagal memproses file PowerPoint (.pptx).');
    }

    const data = (await resp.json()) as
      | { engine: 'libreoffice'; pdfBase64: string }
      | { engine: 'xml_svg_fallback'; slides: ServerPptxSlide[] };

    if (data.engine === 'libreoffice') {
      const pdfBytes = base64ToUint8Array(data.pdfBase64);
      const pages = await renderPdfBytesToSlides(pdfBytes, (cur, tot) => {
        onProgress?.(`Merender slide ${cur} dari ${tot}...`, cur, tot);
      });
      return {
        fileType: 'pptx',
        engine: 'libreoffice',
        pages,
      };
    }

    const total = data.slides?.length ?? 0;
    if (total === 0) {
      throw new Error('File PowerPoint (.pptx) tidak memiliki slide yang dapat dibaca.');
    }
    const pages: ProcessedSlidePage[] = [];
    for (let i = 0; i < total; i += 1) {
      onProgress?.(`Membuat gambar & thumbnail slide ${i + 1} dari ${total}...`, i + 1, total);
      pages.push(await renderSvgSlideToCanvasBlobs(data.slides[i]));
    }

    return {
      fileType: 'pptx',
      engine: 'xml_svg_fallback',
      pages,
    };
  }

  throw new Error('Format file tidak didukung. Pilih file .pptx atau .pdf.');
}
