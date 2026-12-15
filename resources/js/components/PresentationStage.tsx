import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Maximize2,
  MessageSquare,
  Minimize2,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import type { PresentationSlide, SlideTemplate } from '../shared/types';
import { sanitizeMediaUrl } from '../lib/urlSafety';

interface PresentationStageProps {
  slide: PresentationSlide | null;
  slideIndex: number;
  totalSlides: number;
  isPresenterMode?: boolean;
  isLiveSynced?: boolean;
  canPrev?: boolean;
  canNext?: boolean;
  onPrevSlide?: () => void;
  onNextSlide?: () => void;
  externalFullscreenTrigger?: number;
}

const TEMPLATE_LABELS: Record<SlideTemplate, string> = {
  cover: 'Sampul Materi',
  intro: 'Pengenalan Materi',
  main: 'Materi Utama',
  image_explain: 'Gambar & Penjelasan',
  video: 'Video Pembelajaran',
  discussion: 'Diskusi Kelompok',
  reflection: 'Refleksi',
  conclusion: 'Kesimpulan',
};

function getYoutubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com') && u.searchParams.get('v')) {
      return `https://www.youtube.com/embed/${u.searchParams.get('v')}`;
    }
    if (u.hostname === 'youtu.be') {
      return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function PresentationStage({
  slide,
  slideIndex,
  totalSlides,
  isPresenterMode = false,
  isLiveSynced = false,
  canPrev = false,
  canNext = false,
  onPrevSlide,
  onNextSlide,
  externalFullscreenTrigger,
}: PresentationStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isOverlayFullscreen, setIsOverlayFullscreen] = useState(false);

  const isFullscreen = isNativeFullscreen || isOverlayFullscreen;

  useEffect(() => {
    const handleFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsNativeFullscreen(active);
      if (!active) {
        setIsOverlayFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    if (externalFullscreenTrigger && externalFullscreenTrigger > 0) {
      openProjectorFullscreen();
    }
  }, [externalFullscreenTrigger]);

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeProjectorFullscreen();
      } else if (e.key === 'ArrowRight' && canNext && onNextSlide) {
        e.preventDefault();
        onNextSlide();
      } else if (e.key === 'ArrowLeft' && canPrev && onPrevSlide) {
        e.preventDefault();
        onPrevSlide();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isFullscreen, canNext, canPrev, onNextSlide, onPrevSlide]);

  const openProjectorFullscreen = async () => {
    setIsOverlayFullscreen(true);
    if (containerRef.current && typeof containerRef.current.requestFullscreen === 'function') {
      await containerRef.current.requestFullscreen().catch(() => {
        // Overlay fullscreen remains active seamlessly if native fullscreen is blocked (e.g. iframe)
      });
    }
  };

  const closeProjectorFullscreen = async () => {
    setIsOverlayFullscreen(false);
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
  };

  if (!slide) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
        <BookOpen className="w-10 h-10 text-violet-600 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Belum Ada Slide yang Ditampilkan</h2>
        <p className="text-sm text-slate-600 mt-1">
          Pemateri belum memilih atau menambahkan slide presentasi untuk kegiatan ini.
        </p>
      </div>
    );
  }

  const hex = (slide.bgColor || '#FFFFFF').toLowerCase();
  const isDarkBg =
    hex.startsWith('#1') ||
    hex.startsWith('#0') ||
    hex.startsWith('#2') ||
    hex.startsWith('#3');

  const textColor = slide.textColor || (isDarkBg ? '#FFFFFF' : '#0F172A');
  const subTextColor = isDarkBg ? '#CBD5E1' : '#475569';
  const safeImageUrl = sanitizeMediaUrl(slide.imageUrl);
  const safeVideoUrl = sanitizeMediaUrl(slide.videoUrl);
  const safeAttachmentUrl = sanitizeMediaUrl(slide.attachmentUrl);
  const hasImage = Boolean(safeImageUrl);
  const hasVideo = Boolean(safeVideoUrl);
  const ytEmbed = safeVideoUrl ? getYoutubeEmbedUrl(safeVideoUrl) : null;
  const hasMedia = hasImage || hasVideo || slide.template === 'video';
  const isCenteredCover = slide.template === 'cover' && !hasMedia;

  const renderSlideCard = (projectorMode: boolean) => (
    <div
      className={`overflow-hidden transition-colors duration-300 flex flex-col ${
        projectorMode
          ? 'w-full h-full min-h-screen rounded-none border-0'
          : 'rounded-2xl border border-slate-200 shadow-sm'
      }`}
      style={{ backgroundColor: slide.bgColor || '#FFFFFF', color: textColor }}
    >
      {/* Top Metadata Strip */}
      <div
        className="px-4 sm:px-6 py-3 sm:py-3.5 border-b flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0"
        style={{
          borderColor: isDarkBg ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium min-w-0" style={{ color: subTextColor }}>
          {slide.moduleTitle && (
            <>
              <span className="font-semibold truncate max-w-[180px] sm:max-w-[260px]" style={{ color: textColor }}>
                {slide.moduleTitle}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{TEMPLATE_LABELS[slide.template] ?? 'Materi'}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Slide {slideIndex + 1} dari {Math.max(1, totalSlides)}
          </span>
          {isLiveSynced && (
            <>
              <span aria-hidden="true">·</span>
              <span className={isDarkBg ? 'text-emerald-300 font-semibold' : 'text-emerald-700 font-semibold'}>
                Sinkron Real-Time
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
          {projectorMode && (onPrevSlide || onNextSlide) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={!canPrev}
                onClick={onPrevSlide}
                aria-label="Slide sebelumnya di proyektor"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-35"
                style={{
                  borderColor: isDarkBg ? 'rgba(255,255,255,0.2)' : '#E2E8F0',
                  color: textColor,
                }}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={!canNext}
                onClick={onNextSlide}
                aria-label="Slide berikutnya di proyektor"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-35"
                style={{
                  borderColor: isDarkBg ? 'rgba(255,255,255,0.2)' : '#E2E8F0',
                  color: textColor,
                }}
              >
                Berikutnya
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={projectorMode ? closeProjectorFullscreen : openProjectorFullscreen}
            aria-label={projectorMode ? 'Keluar layar penuh' : 'Tampilkan layar penuh proyektor'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap"
            style={{
              borderColor: isDarkBg ? 'rgba(255,255,255,0.2)' : '#E2E8F0',
              color: textColor,
            }}
          >
            {projectorMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                Keluar Layar Penuh
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                Mode Proyektor
              </>
            )}
          </button>

          {projectorMode && (
            <button
              type="button"
              onClick={closeProjectorFullscreen}
              aria-label="Tutup mode proyektor"
              className="p-1.5 rounded-lg border transition-colors"
              style={{
                borderColor: isDarkBg ? 'rgba(255,255,255,0.2)' : '#E2E8F0',
                color: textColor,
              }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Slide Body */}
      {slide.renderMode === 'image_slide' && hasImage && safeImageUrl ? (
        <div
          className={`flex-1 flex flex-col items-center justify-center ${
            projectorMode ? 'p-4 sm:p-6 bg-slate-950' : 'p-3 sm:p-5 bg-slate-100'
          }`}
        >
          <div
            className={`w-full flex items-center justify-center overflow-hidden rounded-xl border ${
              projectorMode
                ? 'max-w-7xl h-full max-h-[82vh] border-slate-800 bg-black'
                : 'border-slate-200 bg-white shadow-sm'
            }`}
            style={{
              aspectRatio:
                slide.aspectRatio && slide.aspectRatio > 0.4
                  ? String(slide.aspectRatio)
                  : '16 / 9',
            }}
          >
            <img
              src={safeImageUrl}
              alt={slide.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain select-none"
            />
          </div>
          {!projectorMode && safeAttachmentUrl && (
            <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 mt-3 px-1">
              <div className="text-xs font-medium text-slate-600 truncate min-w-0">
                {slide.title}
              </div>
              <a
                href={safeAttachmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 self-start sm:self-auto"
              >
                <FileText className="w-3.5 h-3.5" />
                {slide.attachmentLabel?.trim() || 'Unduh File Asli'}
                <ExternalLink className="w-3 h-3 opacity-75" />
              </a>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`flex-1 flex flex-col justify-center ${
            projectorMode ? 'p-6 sm:p-14 lg:p-20' : 'p-5 sm:p-10 lg:p-12 min-h-[280px] sm:min-h-[380px]'
          }`}
        >
          <div
            className={`w-full mx-auto ${
              projectorMode ? 'max-w-6xl' : 'max-w-none'
            } grid gap-6 sm:gap-8 items-center ${
              hasMedia ? 'lg:grid-cols-12' : isCenteredCover ? 'grid-cols-1 max-w-3xl text-center' : 'grid-cols-1 max-w-4xl'
            }`}
          >
            <div className={hasMedia ? 'lg:col-span-7 min-w-0' : 'min-w-0'}>
              {slide.template === 'discussion' && (
                <div className={`inline-flex items-center gap-2 text-xs font-semibold mb-3 ${isDarkBg ? 'text-blue-300' : 'text-blue-700'}`}>
                  <MessageSquare className="w-4 h-4" />
                  Sesi Diskusi Kelompok
                </div>
              )}
              {slide.template === 'reflection' && (
                <div className={`inline-flex items-center gap-2 text-xs font-semibold mb-3 ${isDarkBg ? 'text-violet-300' : 'text-violet-700'}`}>
                  <Sparkles className="w-4 h-4" />
                  Refleksi Pembelajaran
                </div>
              )}
              {slide.template === 'conclusion' && (
                <div className={`inline-flex items-center gap-2 text-xs font-semibold mb-3 ${isDarkBg ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  <CheckCircle2 className="w-4 h-4" />
                  Rangkuman & Kesimpulan
                </div>
              )}

              <h2
                className={`font-bold tracking-tight leading-tight text-balance ${
                  projectorMode
                    ? 'text-3xl sm:text-5xl lg:text-[52px]'
                    : 'text-2xl sm:text-3xl lg:text-4xl'
                }`}
              >
                {slide.title}
              </h2>

              {slide.subtitle && (
                <p
                  className={`mt-3 font-medium ${
                    projectorMode ? 'text-lg sm:text-2xl' : 'text-base sm:text-lg'
                  }`}
                  style={{ color: subTextColor }}
                >
                  {slide.subtitle}
                </p>
              )}

              <div
                className={`mt-6 leading-relaxed whitespace-pre-line ${
                  projectorMode ? 'text-lg sm:text-2xl' : 'text-base sm:text-lg'
                } ${
                  slide.template === 'discussion' || slide.template === 'reflection'
                    ? 'p-5 rounded-2xl border'
                    : ''
                }`}
                style={{
                  color: textColor,
                  ...(slide.template === 'discussion' || slide.template === 'reflection'
                    ? {
                        borderColor: isDarkBg ? 'rgba(255,255,255,0.16)' : 'rgba(109,40,217,0.18)',
                        backgroundColor: isDarkBg ? 'rgba(255,255,255,0.06)' : 'rgba(109,40,217,0.04)',
                      }
                    : {}),
                }}
              >
                {slide.bodyText}
              </div>

              {safeAttachmentUrl && (
                <div className={`mt-6 ${isCenteredCover ? 'flex justify-center' : ''}`}>
                  <a
                    href={safeAttachmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold transition-colors"
                    style={{
                      borderColor: isDarkBg ? 'rgba(255,255,255,0.24)' : '#CBD5E1',
                      color: textColor,
                      backgroundColor: isDarkBg ? 'rgba(255,255,255,0.08)' : 'rgba(248,250,252,0.9)',
                    }}
                  >
                    <FileText className="w-4 h-4" />
                    {slide.attachmentLabel?.trim() || 'Buka Materi Pendukung'}
                    <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                  </a>
                </div>
              )}
            </div>

            {hasMedia && (
              <div className="lg:col-span-5">
                {hasVideo && safeVideoUrl ? (
                  ytEmbed ? (
                    <div className="aspect-video rounded-xl overflow-hidden border border-slate-200/30 bg-black">
                      <iframe
                        src={ytEmbed}
                        title={slide.title}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : (
                    <video
                      src={safeVideoUrl}
                      controls
                      className="w-full rounded-xl border border-slate-200/30 bg-black max-h-80 object-cover"
                    />
                  )
                ) : hasImage && safeImageUrl ? (
                  <div className="rounded-xl overflow-hidden border border-slate-200/20 bg-slate-100">
                    <img
                      src={safeImageUrl}
                      alt={slide.title}
                      referrerPolicy="no-referrer"
                      className={`w-full object-cover ${projectorMode ? 'h-80 sm:h-96' : 'h-64 sm:h-72'}`}
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-100 p-8 flex flex-col items-center justify-center text-slate-500">
                    {slide.template === 'video' ? (
                      <Video className="w-8 h-8 mb-2" />
                    ) : (
                      <ImageIcon className="w-8 h-8 mb-2" />
                    )}
                    <span className="text-xs">Media Visual Presentasi</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {projectorMode && (
        <div
          className="px-6 py-2.5 border-t text-[11px] flex items-center justify-between shrink-0"
          style={{
            borderColor: isDarkBg ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
            color: subTextColor,
          }}
        >
          <span>Gunakan tombol Esc untuk keluar dari layar penuh</span>
          {(onPrevSlide || onNextSlide) && (
            <span>Navigasi cepat: Panah Kiri (←) dan Panah Kanan (→)</span>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div ref={containerRef} className="w-full">
      {isOverlayFullscreen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Presentasi layar penuh: ${slide.title}`}
          className="fixed inset-0 z-50 bg-slate-950 overflow-auto"
        >
          {renderSlideCard(true)}
        </div>
      ) : (
        renderSlideCard(false)
      )}

      {isPresenterMode && slide.presenterNotes && !isOverlayFullscreen && (
        <div className="mt-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-amber-800 mb-1">
            Catatan Pemateri
          </div>
          <p className="text-sm text-amber-950 whitespace-pre-line">{slide.presenterNotes}</p>
        </div>
      )}
    </div>
  );
}
