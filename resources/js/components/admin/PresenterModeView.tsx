import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Maximize2,
  Mic,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  AppSettings,
  LiveSession,
  Participant,
  PresentationSlide,
  TrainingEvent,
} from '../../shared/types';
import {
  formatPresenterTimer,
  getAdjacentSlideIndex,
  resolveActiveSlide,
} from '../../shared/presentationHelpers';
import { PresentationStage } from '../PresentationStage';
import { ttsEngine } from '../../lib/ttsEngine';

interface PresenterModeViewProps {
  event: TrainingEvent;
  slides: PresentationSlide[];
  session: LiveSession | null;
  participants: Participant[];
  appSettings: AppSettings;
  onPushSlide: (slide: PresentationSlide, index: number) => Promise<void>;
  onTriggerHostSpeak?: (slide: PresentationSlide) => Promise<void>;
}

export function PresenterModeView({
  event,
  slides,
  session,
  participants,
  appSettings,
  onPushSlide,
  onTriggerHostSpeak,
}: PresenterModeViewProps) {
  const { slide: liveSlide, index: liveIndex } = resolveActiveSlide(
    slides,
    session?.activeSlideId,
    session?.activeSlideIndex
  );

  const [localSlideId, setLocalSlideId] = useState<string | null>(liveSlide?.id ?? null);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [pushing, setPushing] = useState(false);
  const [fsTrigger, setFsTrigger] = useState(0);

  useEffect(() => {
    if (session?.activeSlideId) {
      setLocalSlideId(session.activeSlideId);
    } else if (slides[0] && !localSlideId) {
      setLocalSlideId(slides[0].id);
    }
  }, [session?.activeSlideId, slides]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const activeIdx = Math.max(
    0,
    slides.findIndex((s) => s.id === (localSlideId || liveSlide?.id))
  );
  const currentSlide = slides[activeIdx] ?? slides[0] ?? null;
  const nextSlide = activeIdx + 1 < slides.length ? slides[activeIdx + 1] : null;
  const onlineCount = participants.filter((p) => p.isOnline).length;
  const isSyncedLive =
    session?.mode === 'presentation' &&
    Boolean(currentSlide && session?.activeSlideId === currentSlide.id);

  const goToSlide = async (nextIdx: number) => {
    const target = slides[nextIdx];
    if (!target) return;
    setLocalSlideId(target.id);
    setPushing(true);
    try {
      await onPushSlide(target, nextIdx);
    } finally {
      setPushing(false);
    }
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        const nextIdx = getAdjacentSlideIndex(slides.length, activeIdx, 'next');
        if (nextIdx !== activeIdx) {
          e.preventDefault();
          void goToSlide(nextIdx);
        }
      } else if (e.key === 'ArrowLeft') {
        const prevIdx = getAdjacentSlideIndex(slides.length, activeIdx, 'prev');
        if (prevIdx !== activeIdx) {
          e.preventDefault();
          void goToSlide(prevIdx);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [slides, activeIdx]);

  if (slides.length === 0 || !currentSlide) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-600">
        Belum ada slide pada kegiatan ini. Tambahkan slide terlebih dahulu pada tab Editor Slide & Materi.
      </div>
    );
  }

  const speakerName =
    currentSlide.hostSpeaker === 'B' ? appSettings.hostBName : appSettings.hostAName;

  return (
    <div className="space-y-5">
      {/* Presenter Status & Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className={isSyncedLive ? 'text-emerald-700' : 'text-amber-700'}>
              {isSyncedLive ? 'Sedang Tayang ke Peserta (Real-Time)' : 'Pratinjau Lokal · Klik Tayangkan'}
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="text-slate-600 inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-violet-600" />
              <span className="tabular-nums">{onlineCount}</span>/{participants.length} Online
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono-nums text-violet-700">Kode: {event.accessCode}</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            Mode Pemateri · Slide {activeIdx + 1} dari {slides.length}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono-nums font-bold text-slate-900">
            <Clock className="w-3.5 h-3.5 text-violet-700" />
            <span>{formatPresenterTimer(timerSeconds)}</span>
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              aria-label={timerRunning ? 'Jeda timer pemateri' : 'Lanjutkan timer pemateri'}
              className="p-0.5 text-slate-500 hover:text-slate-900"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setTimerSeconds(0)}
              aria-label="Reset timer pemateri"
              className="p-0.5 text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFsTrigger((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Layar Penuh Proyektor
          </button>

          <button
            type="button"
            disabled={pushing}
            onClick={() => goToSlide(activeIdx)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-50"
          >
            <Radio className="w-3.5 h-3.5" />
            {pushing ? 'Menyinkronkan...' : isSyncedLive ? 'Sinkron Ulang Slide' : 'Tayangkan ke Peserta'}
          </button>
        </div>
      </div>

      {/* Main 2-Column Presenter Console */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 min-w-0 space-y-4">
          <PresentationStage
            slide={currentSlide}
            slideIndex={activeIdx}
            totalSlides={slides.length}
            isLiveSynced={isSyncedLive}
            canPrev={activeIdx > 0}
            canNext={activeIdx < slides.length - 1}
            onPrevSlide={() => goToSlide(activeIdx - 1)}
            onNextSlide={() => goToSlide(activeIdx + 1)}
            externalFullscreenTrigger={fsTrigger}
          />

          {/* Bottom Presenter Navigation Strip */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={activeIdx <= 0 || pushing}
                onClick={() => goToSlide(activeIdx - 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                Slide Sebelumnya
              </button>
              <button
                type="button"
                disabled={activeIdx >= slides.length - 1 || pushing}
                onClick={() => goToSlide(activeIdx + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-40"
              >
                Slide Berikutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-500">
              Pintasan keyboard: Panah Kiri (←) / Panah Kanan (→) · Otomatis menyinkronkan layar peserta
            </div>
          </div>

          {/* Quick Jump Strip */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="text-xs font-semibold text-slate-500 mb-2.5">
              Lompat Cepat ke Slide ({slides.length})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {slides.map((s, idx) => {
                const isViewing = s.id === currentSlide.id;
                const isLiveNow = session?.mode === 'presentation' && session?.activeSlideId === s.id;
                const thumbSrc = s.thumbnailUrl || (s.renderMode === 'image_slide' ? s.imageUrl : undefined);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => goToSlide(idx)}
                    className={`p-2 rounded-xl border text-left transition-colors ${
                      isViewing
                        ? 'border-violet-600 bg-violet-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {thumbSrc && (
                      <div className="aspect-video rounded-md overflow-hidden bg-slate-100 border border-slate-200 mb-1.5">
                        <img
                          src={thumbSrc}
                          alt={s.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain bg-white"
                        />
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] font-mono-nums text-slate-500">
                      <span>Slide {idx + 1}</span>
                      {isLiveNow && <span className="text-emerald-700 font-bold">LIVE</span>}
                    </div>
                    <div className="text-xs font-bold text-slate-900 truncate mt-0.5">
                      {s.title}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Presenter Notes, Next Slide Cue, & Virtual Host Controls */}
        <div className="xl:col-span-4 min-w-0 space-y-4">
          {/* Next Slide Cue */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="text-xs font-semibold text-slate-500 mb-2">
              Pratinjau Slide Berikutnya
            </div>
            {nextSlide ? (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                {(nextSlide.thumbnailUrl || (nextSlide.renderMode === 'image_slide' && nextSlide.imageUrl)) && (
                  <div className="aspect-video rounded-lg overflow-hidden bg-white border border-slate-200">
                    <img
                      src={nextSlide.thumbnailUrl || nextSlide.imageUrl}
                      alt={nextSlide.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}
                <div className="text-[11px] font-mono-nums text-violet-700 font-semibold">
                  Slide {activeIdx + 2} · {nextSlide.moduleTitle || nextSlide.template}
                </div>
                <div className="text-sm font-bold text-slate-900">{nextSlide.title}</div>
                <p className="text-xs text-slate-600 line-clamp-2">{nextSlide.bodyText}</p>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                Ini adalah slide terakhir dalam materi presentasi.
              </div>
            )}
          </div>

          {/* Presenter Speaker Notes */}
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
            <div className="text-xs font-semibold text-amber-900 mb-2">
              Catatan Pemateri (Khusus Layar Pemateri)
            </div>
            <p className="text-sm text-amber-950 leading-relaxed whitespace-pre-line">
              {currentSlide.presenterNotes?.trim()
                ? currentSlide.presenterNotes
                : 'Belum ada catatan khusus untuk slide ini. Anda dapat menambahkannya di Editor Slide & Materi.'}
            </p>
          </div>

          {/* Virtual Host Narration Cue */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-violet-700" />
                Naskah Pemandu ({speakerName})
              </div>
            </div>

            <p className="text-sm text-slate-700 italic break-words">
              {currentSlide.hostDialog?.trim()
                ? `“${currentSlide.hostDialog}”`
                : 'Tidak ada dialog TTS khusus pada slide ini.'}
            </p>

            {currentSlide.hostDialog?.trim() && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    ttsEngine.speak(currentSlide.hostDialog!, currentSlide.hostSpeaker ?? 'A', {
                      enabled: true,
                      rate: appSettings.defaultTtsRate ?? 1.0,
                      volume: 1,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Putar di Perangkat Ini
                </button>
                {onTriggerHostSpeak && (
                  <button
                    type="button"
                    onClick={() => onTriggerHostSpeak(currentSlide)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    Kirim ke Layar Peserta
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
