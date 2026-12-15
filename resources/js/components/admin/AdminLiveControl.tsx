import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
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
  QuizDurationMode,
  QuizQuestion,
  QuizQuestionKey,
  QuizSet,
  SessionMode,
  TrainingEvent,
} from '../../shared/types';
import { canResetLeaderboard } from '../../shared/adminAuth';
import { CODING_LEVELS } from '../../shared/codingGameEngine';
import { resolveActiveSlide } from '../../shared/presentationHelpers';
import { pushSlideLive, resetEventLeaderboard, updateLiveSession } from '../../lib/firestoreService';
import { apiFetch } from '../../lib/firebase';
import { useFeedback } from '../ui/FeedbackProvider';

interface AdminLiveControlProps {
  event: TrainingEvent | null;
  adminRole?: AdminRole | null;
  currentUserUid?: string;
  session: LiveSession | null;
  participants: Participant[];
  slides: PresentationSlide[];
  quizzes?: QuizSet[];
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
  quizzes = [],
  questions,
  questionKeys,
  quizAnswers,
  leaderboard,
  onOpenPresenterMode,
}: AdminLiveControlProps) {
  const canResetScores = canResetLeaderboard(adminRole, event?.ownerUid, currentUserUid);
  const { notifySuccess, notifyError, notifyInfo, confirm } = useFeedback();
  const [selectedLevelId, setSelectedLevelId] = useState<string>('level-1');
  const [busy, setBusy] = useState(false);

  const [selectedQuizId, setSelectedQuizId] = useState<string>(
    () => session?.activeQuizId || quizzes[0]?.id || questions[0]?.quizId || ''
  );

  useEffect(() => {
    if (session?.activeQuizId && quizzes.some((q) => q.id === session.activeQuizId)) {
      setSelectedQuizId(session.activeQuizId);
      return;
    }
    if (selectedQuizId && (quizzes.some((q) => q.id === selectedQuizId) || questions.some((q) => q.quizId === selectedQuizId))) {
      return;
    }
    const fallback = quizzes[0]?.id || questions[0]?.quizId || '';
    if (fallback !== selectedQuizId) {
      setSelectedQuizId(fallback);
    }
  }, [session?.activeQuizId, quizzes, questions, selectedQuizId]);

  const activeQuizSet = useMemo(
    () => quizzes.find((qz) => qz.id === selectedQuizId) ?? quizzes[0] ?? null,
    [quizzes, selectedQuizId]
  );

  const [simultaneous, setSimultaneous] = useState<boolean>(
    () => session?.quizSimultaneous !== false
  );
  const [durationMode, setDurationMode] = useState<QuizDurationMode>(
    () => session?.quizDurationMode || activeQuizSet?.durationMode || 'per_question'
  );
  const [sessionDurationMinutes, setSessionDurationMinutes] = useState<number>(() => {
    const secs = session?.quizSessionDurationSeconds ?? activeQuizSet?.sessionDurationSeconds ?? 300;
    return Math.max(1, Math.round(secs / 60));
  });

  useEffect(() => {
    if (typeof session?.quizSimultaneous === 'boolean') {
      setSimultaneous(session.quizSimultaneous);
    }
  }, [session?.quizSimultaneous]);

  useEffect(() => {
    const resolvedMode = session?.quizDurationMode || activeQuizSet?.durationMode || 'per_question';
    setDurationMode(resolvedMode);
  }, [session?.quizDurationMode, activeQuizSet?.durationMode]);

  useEffect(() => {
    const secs = session?.quizSessionDurationSeconds ?? activeQuizSet?.sessionDurationSeconds ?? 300;
    setSessionDurationMinutes(Math.max(1, Math.round(secs / 60)));
  }, [session?.quizSessionDurationSeconds, activeQuizSet?.sessionDurationSeconds]);

  const onlineCount = useMemo(
    () => participants.filter((p) => p.isOnline).length,
    [participants]
  );
  const { slide: currentSlide, index: activeSlideIndex } = resolveActiveSlide(
    slides,
    session?.activeSlideId,
    session?.activeSlideIndex
  );

  const quizQuestions = useMemo(() => {
    const filtered = selectedQuizId
      ? questions.filter((q) => q.quizId === selectedQuizId)
      : questions;
    return [...filtered].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [questions, selectedQuizId]);

  const { activeQuizAnswers, totalCorrectCount, totalPerQuestionSeconds } = useMemo(() => {
    const qIds = new Set(quizQuestions.map((q) => q.id));
    const answers = quizAnswers.filter((a) => qIds.has(a.questionId));
    let correct = 0;
    for (const a of answers) {
      if (a.isCorrect) correct += 1;
    }
    const sumSeconds = quizQuestions.reduce((acc, q) => acc + (q.durationSeconds || 20), 0);
    return {
      activeQuizAnswers: answers,
      totalCorrectCount: correct,
      totalPerQuestionSeconds: sumSeconds,
    };
  }, [quizQuestions, quizAnswers]);

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih kegiatan terlebih dahulu untuk mengendalikan jalannya sesi live.
      </div>
    );
  }

  const setMode = async (mode: SessionMode, extra: Partial<LiveSession> = {}, label?: string) => {
    setBusy(true);
    try {
      await updateLiveSession(event.id, {
        mode,
        sessionStatus: 'live',
        musicTrack: mode === 'waiting' ? 'opening' : mode,
        ...extra,
      });
      notifySuccess(
        label || 'Mode Live Diperbarui',
        `Layar seluruh peserta disinkronkan ke mode ${mode === 'waiting' ? 'Menunggu' : mode}.`
      );
    } catch (err) {
      notifyError(
        'Gagal Mengubah Mode Live',
        err instanceof Error ? err.message : 'Periksa koneksi internet Anda.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoSlide = async (idx: number) => {
    const target = slides[idx];
    if (!target) return;
    try {
      await pushSlideLive(event.id, target, idx);
      notifySuccess('Slide Ditayangkan', `Slide ${idx + 1}: "${target.title}" aktif di layar peserta.`);
    } catch (err) {
      notifyError(
        'Gagal Menayangkan Slide',
        err instanceof Error ? err.message : 'Tidak dapat menyinkronkan slide.'
      );
    }
  };

  const handleToggleSimultaneous = async () => {
    const nextVal = !simultaneous;
    setSimultaneous(nextVal);
    try {
      await updateLiveSession(event.id, { quizSimultaneous: nextVal });
      notifyInfo(
        nextVal ? 'Skema Serentak Diaktifkan' : 'Skema Mulai Saat Peserta Masuk Diaktifkan',
        nextVal
          ? 'Seluruh peserta langsung memulai hitungan waktu saat kuis dimulai pemateri.'
          : 'Waktu pengerjaan baru dimulai ketika masing-masing peserta masuk ke halaman kuis.'
      );
    } catch (err) {
      setSimultaneous(!nextVal);
      notifyError(
        'Gagal Mengubah Skema Mulai',
        err instanceof Error ? err.message : 'Periksa koneksi internet Anda.'
      );
    }
  };

  const handleChangeDurationMode = async (nextMode: QuizDurationMode) => {
    const prevMode = durationMode;
    setDurationMode(nextMode);
    const secs = Math.max(1, Math.min(180, sessionDurationMinutes)) * 60;
    try {
      await updateLiveSession(event.id, {
        quizDurationMode: nextMode,
        quizSessionDurationSeconds: secs,
      });
      notifyInfo(
        nextMode === 'per_session' ? 'Durasi Seluruh Sesi Aktif' : 'Durasi Per Soal Aktif',
        nextMode === 'per_session'
          ? `Total batas waktu sesi diatur ke ${Math.round(secs / 60)} menit untuk semua soal.`
          : 'Waktu menjawab dihitung berdasarkan durasi masing-masing soal.'
      );
    } catch (err) {
      setDurationMode(prevMode);
      notifyError(
        'Gagal Mengubah Mode Durasi',
        err instanceof Error ? err.message : 'Periksa koneksi internet Anda.'
      );
    }
  };

  const handleUpdateSessionMinutes = async (mins: number) => {
    const clamped = Math.max(1, Math.min(180, Math.round(mins) || 1));
    setSessionDurationMinutes(clamped);
    try {
      await updateLiveSession(event.id, {
        quizDurationMode: durationMode,
        quizSessionDurationSeconds: clamped * 60,
      });
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Durasi Sesi',
        err instanceof Error ? err.message : 'Coba lagi.'
      );
    }
  };

  const handleStartQuiz = async () => {
    if (quizQuestions.length === 0) {
      notifyError('Belum Ada Soal', 'Tambahkan minimal 1 soal pada paket kuis ini sebelum memulai.');
      return;
    }

    const missingKey = quizQuestions.find((q) => !questionKeys[q.id]);
    if (missingKey) {
      notifyError(
        'Kunci Jawaban Belum Lengkap',
        `Soal "${missingKey.prompt.slice(0, 50)}..." belum memiliki kunci jawaban.`
      );
      return;
    }

    const resolvedQuizId = activeQuizSet?.id || quizQuestions[0].quizId;
    const isResumingPaused =
      session?.quizState === 'paused' && session?.activeQuizId === resolvedQuizId;
    const sessionSecs = Math.max(1, Math.min(180, sessionDurationMinutes)) * 60;

    setBusy(true);
    try {
      if (isResumingPaused) {
        await updateLiveSession(event.id, {
          mode: 'quiz',
          sessionStatus: 'live',
          quizState: 'open',
          quizSimultaneous: simultaneous,
          quizDurationMode: durationMode,
          quizSessionDurationSeconds: sessionSecs,
          musicTrack: 'quiz',
        });
        notifySuccess(
          'Kuis Dilanjutkan',
          'Peserta dapat kembali mengerjakan dan melanjutkan soal secara mandiri.'
        );
        return;
      }

      const sealed = await apiFetch<{ challengeToken: string; startedAtMs: number }>(
        '/app-api/quiz/seal',
        {
          method: 'POST',
          body: JSON.stringify({
            eventId: event.id,
            quizId: resolvedQuizId,
            questionId: quizQuestions[0]?.id,
            countdownSeconds: simultaneous ? 3 : 0,
          }),
        }
      );

      await updateLiveSession(event.id, {
        mode: 'quiz',
        sessionStatus: 'live',
        activeQuizId: resolvedQuizId,
        activeQuestionId: quizQuestions[0]?.id,
        quizState: 'open',
        quizStartedAtMs: sealed.startedAtMs,
        quizChallengeToken: sealed.challengeToken,
        quizSimultaneous: simultaneous,
        quizDurationMode: durationMode,
        quizSessionDurationSeconds: sessionSecs,
        musicTrack: 'quiz',
        hostSpeaker: 'both',
        hostExpression: 'encouraging',
        hostDialogText: simultaneous
          ? 'Kuis dimulai serentak! Kerjakan seluruh soal dengan cepat dan tepat!'
          : 'Kuis telah dibuka! Silakan masuk dan selesaikan soal sesuai kecepatan Anda!',
      });
      notifySuccess(
        'Kuis Live Dimulai',
        simultaneous
          ? `Seluruh ${quizQuestions.length} soal dibuka serentak (${durationMode === 'per_session' ? `${sessionDurationMinutes} menit sesi` : 'durasi per soal'}).`
          : `Kuis dibuka dengan timer per peserta saat login (${quizQuestions.length} soal).`
      );
    } catch (err) {
      notifyError(
        'Gagal Memulai Kuis',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memulai kuis.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePauseQuiz = async () => {
    setBusy(true);
    try {
      await updateLiveSession(event.id, { quizState: 'paused' });
      notifyInfo(
        'Kuis Dihentikan Sementara',
        'Pengiriman jawaban ditahan sementara hingga Anda menekan Mulai / Lanjutkan.'
      );
    } catch (err) {
      notifyError(
        'Gagal Menghentikan Kuis',
        err instanceof Error ? err.message : 'Tidak dapat mengubah status kuis.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCloseQuiz = async () => {
    setBusy(true);
    try {
      await updateLiveSession(event.id, { quizState: 'closed' });
      notifyInfo(
        'Kuis Ditutup',
        'Sesi kuis selesai. Peserta kini melihat ringkasan hasil dan pembahasan soal.'
      );
    } catch (err) {
      notifyError(
        'Gagal Menutup Kuis',
        err instanceof Error ? err.message : 'Tidak dapat menutup sesi kuis.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleEndEvent = async () => {
    const ok = await confirm({
      tone: 'warning',
      title: 'Akhiri Kegiatan Ini?',
      message: 'Sesi akan beralih ke mode Penutupan dan menampilkan Leaderboard akhir kepada seluruh peserta.',
      confirmLabel: 'Ya, Akhiri Kegiatan',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await updateLiveSession(event.id, {
        mode: 'closing',
        sessionStatus: 'ended',
        leaderboardVisible: true,
        leaderboardMode: 'final',
        musicTrack: 'closing',
      });
      notifySuccess('Kegiatan Diakhiri', 'Layar peserta beralih ke penutupan & leaderboard akhir.');
    } catch (err) {
      notifyError('Gagal Mengakhiri Kegiatan', err instanceof Error ? err.message : 'Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetLeaderboard = async () => {
    const ok = await confirm({
      tone: 'danger',
      title: 'Reset Semua Skor Leaderboard?',
      message: `Seluruh ${leaderboard.length} catatan poin kuis dan coding game pada kegiatan "${event.title}" akan dikembalikan ke 0 secara permanen.`,
      confirmLabel: 'Ya, Reset Semua Skor',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await resetEventLeaderboard(event.id);
      notifySuccess('Skor Berhasil Direset', 'Semua perolehan poin peserta telah dikosongkan.');
    } catch (err) {
      notifyError('Gagal Reset Skor', err instanceof Error ? err.message : 'Tidak dapat mereset skor.');
    } finally {
      setBusy(false);
    }
  };

  const quizState = session?.quizState ?? 'idle';
  const isQuizOpen = session?.mode === 'quiz' && (quizState === 'open' || quizState === 'countdown');
  const isQuizPaused = quizState === 'paused';
  const isQuizClosed = quizState === 'closed';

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
            onClick={async () => {
              await updateLiveSession(event.id, { sessionStatus: 'live' });
              notifySuccess('Sesi Dilanjutkan', 'Status sesi live kini aktif.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Play className="w-3.5 h-3.5" />
            Mulai / Lanjutkan
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await updateLiveSession(event.id, { sessionStatus: 'paused' });
              notifyInfo('Sesi Dijeda', 'Peserta melihat pemberitahuan bahwa sesi sedang dijeda.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-amber-950 text-xs font-semibold hover:bg-amber-600"
          >
            <Pause className="w-3.5 h-3.5" />
            Jeda
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEndEvent()}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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

        {/* Quiz Live Controls (Start / Stop / Close + Timing & Duration Schemes) */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Kendali Kuis Real-Time</h2>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                isQuizOpen
                  ? 'bg-emerald-100 text-emerald-800'
                  : isQuizPaused
                  ? 'bg-amber-100 text-amber-900'
                  : isQuizClosed
                  ? 'bg-slate-200 text-slate-700'
                  : 'bg-violet-50 text-violet-700'
              }`}
            >
              {isQuizOpen
                ? 'Kuis Berlangsung'
                : isQuizPaused
                ? 'Dihentikan Sementara'
                : isQuizClosed
                ? 'Kuis Ditutup'
                : 'Siap Dimulai'}
            </span>
          </div>

          {quizQuestions.length === 0 && quizzes.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada paket atau soal kuis di kegiatan ini.</p>
          ) : (
            <>
              {/* Quiz Set Picker */}
              {quizzes.length > 0 && (
                <div>
                  <label htmlFor="live-quiz-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    Paket Kuis Aktif
                  </label>
                  <select
                    id="live-quiz-select"
                    value={selectedQuizId}
                    disabled={busy || isQuizOpen}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedQuizId(nextId);
                      const picked = quizzes.find((qz) => qz.id === nextId);
                      if (picked?.durationMode) {
                        setDurationMode(picked.durationMode);
                      }
                      if (picked?.sessionDurationSeconds) {
                        setSessionDurationMinutes(
                          Math.max(1, Math.round(picked.sessionDurationSeconds / 60))
                        );
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    {quizzes.map((qz) => {
                      const count = questions.filter((q) => q.quizId === qz.id).length;
                      return (
                        <option key={qz.id} value={qz.id}>
                          {qz.title} ({count} soal)
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Toggle Skema Mulai Kuis */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    Skema Mulai Pengerjaan Kuis
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    {simultaneous
                      ? 'Aktif (Serentak): Semua peserta wajib langsung menjawab saat kuis dimulai pemateri.'
                      : 'Nonaktif (Saat Peserta Masuk): Waktu kuis baru dimulai ketika masing-masing peserta login/membuka kuis.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={simultaneous}
                  aria-label="Skema mulai serentak saat ujian dimulai"
                  disabled={busy}
                  onClick={() => void handleToggleSimultaneous()}
                  className="inline-flex items-center gap-2 shrink-0"
                >
                  <span
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      simultaneous ? 'bg-violet-700' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        simultaneous ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                  <span className="text-xs font-bold text-slate-800 w-16 text-left">
                    {simultaneous ? 'Serentak' : 'Per Login'}
                  </span>
                </button>
              </div>

              {/* Pilihan Mode Durasi (Per Soal / Seluruh Sesi) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Clock className="w-3.5 h-3.5 text-violet-700" />
                    Pengaturan Durasi Kuis
                  </div>
                  <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-200">
                    {(
                      [
                        { id: 'per_question', label: 'Per Soal' },
                        { id: 'per_session', label: 'Seluruh Sesi' },
                      ] as const
                    ).map((opt) => {
                      const active = durationMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleChangeDurationMode(opt.id)}
                          className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-violet-700 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {durationMode === 'per_session' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
                    <div className="flex items-center gap-2">
                      <label htmlFor="live-session-mins" className="text-xs font-medium text-slate-700">
                        Total waktu seluruh soal:
                      </label>
                      <input
                        id="live-session-mins"
                        type="number"
                        min={1}
                        max={180}
                        disabled={busy}
                        value={sessionDurationMinutes}
                        onChange={(e) => setSessionDurationMinutes(Math.max(1, Number(e.target.value) || 1))}
                        onBlur={() => void handleUpdateSessionMinutes(sessionDurationMinutes)}
                        className="w-16 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono-nums font-bold"
                      />
                      <span className="text-xs text-slate-600">menit</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[3, 5, 10, 15].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleUpdateSessionMinutes(preset)}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold border ${
                            sessionDurationMinutes === preset
                              ? 'bg-violet-100 border-violet-300 text-violet-800'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {preset} mnt
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-600">
                    Timer berjalan otomatis untuk tiap soal sesuai durasi masing-masing ({quizQuestions.length} soal, akumulasi {totalPerQuestionSeconds} detik). Peserta berpindah soal secara mandiri lewat tombol <strong>Soal Selanjutnya</strong>.
                  </p>
                )}
              </div>

              {/* 3 Main Actions Only: Mulai, Berhenti, Tutup */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={busy || isQuizOpen || quizQuestions.length === 0}
                  onClick={() => void handleStartQuiz()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-45"
                >
                  <Play className="w-3.5 h-3.5" />
                  {isQuizPaused ? 'Lanjutkan' : 'Mulai'}
                </button>
                <button
                  type="button"
                  disabled={busy || !isQuizOpen}
                  onClick={() => void handlePauseQuiz()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-amber-500 text-amber-950 text-xs font-semibold hover:bg-amber-600 disabled:opacity-45"
                >
                  <Pause className="w-3.5 h-3.5" />
                  Berhenti
                </button>
                <button
                  type="button"
                  disabled={busy || quizState === 'idle' || isQuizClosed}
                  onClick={() => void handleCloseQuiz()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-45"
                >
                  <Square className="w-3.5 h-3.5" />
                  Tutup
                </button>
              </div>

              {/* Read-only Live Progress Summary across Questions */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">
                    Total Soal:{' '}
                    <strong className="font-mono-nums text-slate-900">{quizQuestions.length}</strong>
                  </span>
                  <span className="text-slate-600">
                    Jawaban Masuk:{' '}
                    <strong className="font-mono-nums text-slate-900">
                      {activeQuizAnswers.length}
                    </strong>
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    Benar: <span className="font-mono-nums">{totalCorrectCount}</span>
                  </span>
                </div>

                {quizQuestions.length > 0 && (
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pt-2 border-t border-slate-200/80">
                    {quizQuestions.map((q, idx) => {
                      const ansList = activeQuizAnswers.filter((a) => a.questionId === q.id);
                      const rightCount = ansList.filter((a) => a.isCorrect).length;
                      return (
                        <div
                          key={q.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="font-mono-nums font-bold text-violet-700 shrink-0">
                              #{idx + 1}
                            </span>
                            <span className="truncate text-slate-800">{q.prompt}</span>
                          </div>
                          <span className="font-mono-nums text-[11px] text-slate-500 shrink-0">
                            {ansList.length} jawab ({rightCount} benar)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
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
                void setMode(
                  'game',
                  {
                    activeGameLevelId: selectedLevelId,
                    gameState: 'open',
                  },
                  'Arena Coding Game Dibuka'
                )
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
              onClick={async () => {
                await updateLiveSession(event.id, {
                  mode: 'leaderboard',
                  leaderboardVisible: true,
                  leaderboardMode: 'interim',
                  musicTrack: 'leaderboard',
                });
                notifySuccess('Leaderboard Ditampilkan', 'Peringkat sementara kini tampil di layar peserta.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold"
            >
              <Eye className="w-3.5 h-3.5" />
              Tampilkan Leaderboard
            </button>
            <button
              type="button"
              onClick={async () => {
                await updateLiveSession(event.id, {
                  leaderboardVisible: false,
                });
                notifyInfo('Leaderboard Disembunyikan', 'Panel leaderboard ditutup dari layar peserta.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Sembunyikan
            </button>
            <button
              type="button"
              onClick={async () => {
                const nextHidden = !(session?.hideScoresTemporarily ?? false);
                await updateLiveSession(event.id, {
                  hideScoresTemporarily: nextHidden,
                });
                notifyInfo(
                  nextHidden ? 'Angka Skor Dirahasiakan' : 'Angka Skor Ditampilkan',
                  nextHidden
                    ? 'Nilai poin peserta sementara disembunyikan untuk ketegangan.'
                    : 'Nilai poin peserta kini terlihat kembali.'
                );
              }}
              className="px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-semibold"
            >
              {session?.hideScoresTemporarily ? 'Tampilkan Angka Skor' : 'Rahasiakan Skor Sementara'}
            </button>

            {canResetScores && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleResetLeaderboard()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Skor
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
