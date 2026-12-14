import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Gamepad2,
  HelpCircle,
  MonitorPlay,
  Pause,
  Play,
  Presentation,
  Radio,
  RotateCcw,
  Square,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  AdminRole,
  LeaderboardEntry,
  LiveSession,
  Participant,
  PresentationSlide,
  QuizAnswer,
  QuizQuestion,
  QuizQuestionKey,
  SessionMode,
  TrainingEvent,
} from '../../shared/types';
import { canResetLeaderboard } from '../../shared/adminAuth';
import { CODING_LEVELS } from '../../shared/codingGameEngine';
import { resolveActiveSlide } from '../../shared/presentationHelpers';
import { pushSlideLive, resetEventLeaderboard, updateLiveSession } from '../../lib/firestoreService';
import { apiFetch } from '../../lib/firebase';

interface AdminLiveControlProps {
  event: TrainingEvent | null;
  adminRole?: AdminRole | null;
  currentUserUid?: string;
  session: LiveSession | null;
  participants: Participant[];
  slides: PresentationSlide[];
  questions: QuizQuestion[];
  questionKeys: Record<string, QuizQuestionKey>;
  quizAnswers: QuizAnswer[];
  leaderboard: LeaderboardEntry[];
  onOpenPresenterMode?: () => void;
}

export function AdminLiveControl({
  event,
  adminRole = null,
  currentUserUid,
  session,
  participants,
  slides,
  questions,
  questionKeys,
  quizAnswers,
  leaderboard,
  onOpenPresenterMode,
}: AdminLiveControlProps) {
  const canResetScores = canResetLeaderboard(adminRole, event?.ownerUid, currentUserUid);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(questions[0]?.id ?? '');
  const [selectedLevelId, setSelectedLevelId] = useState<string>('level-1');
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih kegiatan terlebih dahulu untuk mengendalikan jalannya sesi live.
      </div>
    );
  }

  const onlineCount = participants.filter((p) => p.isOnline).length;
  const { slide: currentSlide, index: activeSlideIndex } = resolveActiveSlide(
    slides,
    session?.activeSlideId,
    session?.activeSlideIndex
  );

  const activeQuestion =
    questions.find((q) => q.id === (session?.activeQuestionId || selectedQuestionId)) ??
    questions[0] ??
    null;

  const currentQuestionAnswers = activeQuestion
    ? quizAnswers.filter((a) => a.questionId === activeQuestion.id)
    : [];
  const correctCount = currentQuestionAnswers.filter((a) => a.isCorrect).length;

  const setMode = async (mode: SessionMode, extra: Partial<LiveSession> = {}) => {
    setBusy(true);
    try {
      await updateLiveSession(event.id, {
        mode,
        sessionStatus: 'live',
        musicTrack: mode === 'waiting' ? 'opening' : mode,
        ...extra,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGoSlide = async (idx: number) => {
    const target = slides[idx];
    if (!target) return;
    await pushSlideLive(event.id, target, idx);
  };

  const handleStartQuiz = async () => {
    const q = questions.find((item) => item.id === (selectedQuestionId || questions[0]?.id));
    if (!q) return;
    const keyDoc = questionKeys[q.id];
    if (!keyDoc) return;

    setBusy(true);
    try {
      const sealed = await apiFetch<{ challengeToken: string; startedAtMs: number }>(
        '/app-api/quiz/seal',
        {
          method: 'POST',
          body: JSON.stringify({
            eventId: event.id,
            quizId: q.quizId,
            questionId: q.id,
            questionType: q.type,
            correctAnswer: keyDoc.correctAnswer,
            explanation: keyDoc.explanation,
            basePoints: q.basePoints,
            maxSpeedBonus: q.maxSpeedBonus,
            speedFormula: q.speedFormula,
            durationSeconds: q.durationSeconds,
            countdownSeconds: 3,
          }),
        }
      );

      await updateLiveSession(event.id, {
        mode: 'quiz',
        sessionStatus: 'live',
        activeQuizId: q.quizId,
        activeQuestionId: q.id,
        quizState: 'open',
        quizStartedAtMs: sealed.startedAtMs,
        quizChallengeToken: sealed.challengeToken,
        musicTrack: 'quiz',
        hostSpeaker: 'both',
        hostExpression: 'encouraging',
        hostDialogText: 'Perhatikan pertanyaannya dengan baik! Jawab cepat untuk bonus tambahan!',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pusat Kendali Live</h1>
          <p className="text-sm text-slate-600 mt-1">
            Kegiatan: <span className="font-semibold text-slate-900">{event.title}</span> · Kode Akses:{' '}
            <span className="font-mono-nums font-bold text-violet-700">{event.accessCode}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600" />
            <span className="tabular-nums">{onlineCount}</span>/{participants.length} Online
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => updateLiveSession(event.id, { sessionStatus: 'live' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Play className="w-3.5 h-3.5" />
            Mulai / Lanjutkan
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => updateLiveSession(event.id, { sessionStatus: 'paused' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-amber-950 text-xs font-semibold hover:bg-amber-600"
          >
            <Pause className="w-3.5 h-3.5" />
            Jeda
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              updateLiveSession(event.id, {
                mode: 'closing',
                sessionStatus: 'ended',
                leaderboardVisible: true,
                leaderboardMode: 'final',
                musicTrack: 'closing',
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
          >
            <Square className="w-3.5 h-3.5" />
            Akhiri Kegiatan
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="text-xs font-semibold text-slate-500 mb-3">
          Layar Aktif Seluruh Peserta (Real-Time Sync)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {(
            [
              { id: 'waiting', label: 'Menunggu', icon: Radio },
              { id: 'presentation', label: 'Presentasi', icon: Presentation },
              { id: 'quiz', label: 'Kuis Live', icon: HelpCircle },
              { id: 'game', label: 'Coding Game', icon: Gamepad2 },
              { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
              { id: 'closing', label: 'Penutupan', icon: Square },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            const active = session?.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={busy}
                onClick={() => setMode(m.id)}
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  active
                    ? 'bg-violet-700 text-white border-violet-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Presentation Live Controls */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Kendali Presentasi</h2>
            {onOpenPresenterMode && (
              <button
                type="button"
                onClick={onOpenPresenterMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-50 border border-violet-200 text-xs font-semibold text-violet-700 hover:bg-violet-100"
              >
                <MonitorPlay className="w-3.5 h-3.5" />
                Mode Pemateri
              </button>
            )}
          </div>
          {slides.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada slide presentasi di kegiatan ini.</p>
          ) : (
            <>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">
                  Slide Aktif ({activeSlideIndex + 1}/{slides.length})
                </div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  {currentSlide?.title}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeSlideIndex <= 0}
                  onClick={() => handleGoSlide(activeSlideIndex - 1)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Slide Sebelumnya
                </button>
                <button
                  type="button"
                  onClick={() => handleGoSlide(activeSlideIndex)}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  Tayangkan
                </button>
                <button
                  type="button"
                  disabled={activeSlideIndex >= slides.length - 1}
                  onClick={() => handleGoSlide(activeSlideIndex + 1)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Slide Berikutnya
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Quiz Live Controls */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Kendali Kuis Real-Time</h2>
          {questions.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada soal kuis di kegiatan ini.</p>
          ) : (
            <>
              <div>
                <label htmlFor="live-q-select" className="block text-xs font-semibold text-slate-600 mb-1">
                  Pilih Soal yang Akan Ditayangkan
                </label>
                <select
                  id="live-q-select"
                  value={selectedQuestionId || questions[0]?.id}
                  onChange={(e) => setSelectedQuestionId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {questions.map((q, idx) => (
                    <option key={q.id} value={q.id}>
                      Soal {idx + 1}: {q.prompt.slice(0, 70)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartQuiz}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800"
                >
                  <Play className="w-3.5 h-3.5" />
                  Mulai Kuis (Countdown 3 dtk)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => updateLiveSession(event.id, { quizState: 'closed' })}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Tutup Soal
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-600">
                  Jawaban Masuk:{' '}
                  <strong className="font-mono-nums text-slate-900">
                    {currentQuestionAnswers.length}
                  </strong>
                </span>
                <span className="text-emerald-700 font-semibold">
                  Benar: <span className="font-mono-nums">{correctCount}</span>
                </span>
              </div>
            </>
          )}
        </div>

        {/* Coding Game Live Controls */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Kendali Coding Game</h2>
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              aria-label="Pilih level aktif coding game"
              value={selectedLevelId}
              onChange={(e) => setSelectedLevelId(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {CODING_LEVELS.map((l) => (
                <option key={l.id} value={l.id}>
                  Level {l.number}: {l.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setMode('game', {
                  activeGameLevelId: selectedLevelId,
                  gameState: 'open',
                })
              }
              className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 whitespace-nowrap"
            >
              Buka Arena Game
            </button>
          </div>
        </div>

        {/* Leaderboard Controls */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Kendali Live Leaderboard</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateLiveSession(event.id, {
                  mode: 'leaderboard',
                  leaderboardVisible: true,
                  leaderboardMode: 'interim',
                  musicTrack: 'leaderboard',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold"
            >
              <Eye className="w-3.5 h-3.5" />
              Tampilkan Leaderboard
            </button>
            <button
              type="button"
              onClick={() =>
                updateLiveSession(event.id, {
                  leaderboardVisible: false,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Sembunyikan
            </button>
            <button
              type="button"
              onClick={() =>
                updateLiveSession(event.id, {
                  hideScoresTemporarily: !(session?.hideScoresTemporarily ?? false),
                })
              }
              className="px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-semibold"
            >
              {session?.hideScoresTemporarily ? 'Tampilkan Angka Skor' : 'Rahasiakan Skor Sementara'}
            </button>

            {canResetScores &&
              (confirmReset ? (
                <button
                  type="button"
                  onClick={async () => {
                    await resetEventLeaderboard(event.id);
                    setConfirmReset(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                >
                  Konfirmasi Reset ({leaderboard.length} skor)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Skor
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
