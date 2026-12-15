import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Gamepad2,
  HelpCircle,
  Lock,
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
import {
  pushSlideLive,
  resetEventLeaderboard,
  restartEventQuiz,
  updateLiveSession,
  updateQuizSet,
} from '../../lib/firestoreService';
import { apiFetch } from '../../lib/firebase';
import { sanitizeMediaUrl } from '../../lib/urlSafety';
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

function formatSecLabel(sec: number): string {
  const clean = Math.max(0, Math.round(sec));
  if (clean < 60) return `${clean} dtk`;
  const m = Math.floor(clean / 60);
  const s = clean % 60;
  return s > 0 ? `${m} mnt ${s} dtk` : `${m} menit`;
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
    const valid =
      (selectedQuizId && quizzes.some((qz) => qz.id === selectedQuizId)) ||
      (selectedQuizId && questions.some((q) => q.quizId === selectedQuizId));
    if (!valid) {
      setSelectedQuizId(session?.activeQuizId || quizzes[0]?.id || questions[0]?.quizId || '');
    }
  }, [quizzes, questions, selectedQuizId, session?.activeQuizId]);

  const activeQuiz = useMemo(
    () => quizzes.find((qz) => qz.id === selectedQuizId) ?? quizzes[0] ?? null,
    [quizzes, selectedQuizId]
  );

  const quizQuestions = useMemo(() => {
    if (!selectedQuizId) return questions;
    return questions
      .filter((q) => q.quizId === selectedQuizId)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }, [questions, selectedQuizId]);

  const syncImmediate = session?.quizSyncImmediate !== false;
  const durationMode: QuizDurationMode =
    session?.quizDurationMode || activeQuiz?.durationMode || 'per_question';
  const defaultSessionSec =
    session?.quizSessionDurationSeconds || activeQuiz?.sessionDurationSeconds || 300;
  const [sessionDurationInput, setSessionDurationInput] = useState<number>(defaultSessionSec);

  useEffect(() => {
    setSessionDurationInput(defaultSessionSec);
  }, [defaultSessionSec]);

  const onlineCount = useMemo(
    () => participants.filter((p) => p.isOnline).length,
    [participants]
  );
  const { slide: currentSlide, index: activeSlideIndex } = resolveActiveSlide(
    slides,
    session?.activeSlideId,
    session?.activeSlideIndex
  );
  const [slideImgFailed, setSlideImgFailed] = useState(false);

  useEffect(() => {
    setSlideImgFailed(false);
  }, [currentSlide?.id, currentSlide?.imageUrl, currentSlide?.thumbnailUrl]);

  const quizProgressStats = useMemo(() => {
    const qIds = new Set(quizQuestions.map((q) => q.id));
    const relevantAnswers = quizAnswers.filter((a) => qIds.has(a.questionId));
    const uniqueParticipants = new Set(relevantAnswers.map((a) => a.participantId));
    let correctTotal = 0;
    const perQuestion = new Map<string, { total: number; correct: number }>();
    for (const a of relevantAnswers) {
      if (a.isCorrect) correctTotal += 1;
      const cur = perQuestion.get(a.questionId) ?? { total: 0, correct: 0 };
      cur.total += 1;
      if (a.isCorrect) cur.correct += 1;
      perQuestion.set(a.questionId, cur);
    }
    return {
      totalAnswers: relevantAnswers.length,
      correctTotal,
      participantCount: uniqueParticipants.size,
      perQuestion,
    };
  }, [quizQuestions, quizAnswers]);

  const leaderboardStats = useMemo(() => {
    const sorted = [...leaderboard].sort(
      (a, b) => b.totalPoints - a.totalPoints || b.speedBonusTotal - a.speedBonusTotal
    );
    return {
      count: sorted.length,
      leader: sorted[0] ?? null,
    };
  }, [leaderboard]);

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

  const handleToggleSyncImmediate = async (nextSyncImmediate: boolean) => {
    setBusy(true);
    try {
      await updateLiveSession(event.id, {
        quizSyncImmediate: nextSyncImmediate,
      });
      notifyInfo(
        nextSyncImmediate
          ? 'Skema: Kerjakan Saat Itu Juga (Serentak)'
          : 'Skema: Mulai Saat Peserta Masuk',
        nextSyncImmediate
          ? 'Seluruh peserta langsung memulai batas waktu saat kuis dimulai admin.'
          : 'Batas waktu soal baru berjalan ketika masing-masing peserta login / masuk ruang kuis.'
      );
    } catch (err) {
      notifyError(
        'Gagal Mengubah Skema Pengerjaan',
        err instanceof Error ? err.message : 'Coba lagi.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleChangeDurationMode = async (
    nextDurationMode: QuizDurationMode,
    nextSeconds?: number
  ) => {
    const cleanSeconds = Math.max(
      10,
      Math.min(7200, Math.round(nextSeconds ?? sessionDurationInput ?? 300))
    );
    setSessionDurationInput(cleanSeconds);
    setBusy(true);
    try {
      await updateLiveSession(event.id, {
        quizDurationMode: nextDurationMode,
        quizSessionDurationSeconds: cleanSeconds,
      });
      if (activeQuiz) {
        await updateQuizSet(activeQuiz.id, event.id, {
          durationMode: nextDurationMode,
          sessionDurationSeconds: cleanSeconds,
        });
      }
      notifySuccess(
        'Mode Durasi Diperbarui',
        nextDurationMode === 'per_session'
          ? `Durasi seluruh sesi ditetapkan ${formatSecLabel(cleanSeconds)} untuk semua soal.`
          : 'Durasi dihitung per masing-masing soal.'
      );
    } catch (err) {
      notifyError(
        'Gagal Mengubah Durasi Kuis',
        err instanceof Error ? err.message : 'Coba lagi.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleStartOrResumeQuiz = async () => {
    if (quizQuestions.length === 0) {
      notifyError('Belum Ada Soal', 'Tambahkan minimal 1 soal pada paket kuis sebelum memulai.');
      return;
    }

    const missingKey = quizQuestions.find((q) => !questionKeys[q.id]);
    if (missingKey) {
      notifyError(
        'Kunci Jawaban Belum Lengkap',
        `Soal "${missingKey.prompt.slice(0, 50)}" belum memiliki kunci jawaban.`
      );
      return;
    }

    const targetQuizId = selectedQuizId || quizQuestions[0].quizId;
    const isResuming =
      session?.quizState === 'paused' &&
      (!session?.activeQuizId || session.activeQuizId === targetQuizId);
    const cleanSessionSeconds = Math.max(
      10,
      Math.min(7200, Math.round(sessionDurationInput || defaultSessionSec || 300))
    );

    setBusy(true);
    try {
      if (isResuming) {
        await updateLiveSession(event.id, {
          mode: 'quiz',
          sessionStatus: 'live',
          activeQuizId: targetQuizId,
          quizState: 'open',
          musicTrack: 'quiz',
          hostSpeaker: 'both',
          hostExpression: 'encouraging',
          hostDialogText: 'Kuis dilanjutkan! Silakan selesaikan soal Anda!',
        });
        notifySuccess('Kuis Dilanjutkan', 'Peserta dapat kembali mengerjakan soal.');
      } else {
        const sealed = await apiFetch<{ challengeToken: string; startedAtMs: number }>(
          '/app-api/quiz/seal',
          {
            method: 'POST',
            body: JSON.stringify({
              eventId: event.id,
              quizId: targetQuizId,
              countdownSeconds: syncImmediate ? 3 : 0,
            }),
          }
        );

        await updateLiveSession(event.id, {
          mode: 'quiz',
          sessionStatus: 'live',
          activeQuizId: targetQuizId,
          activeQuestionId: quizQuestions[0].id,
          quizState: 'open',
          quizStartedAtMs: sealed.startedAtMs,
          quizChallengeToken: sealed.challengeToken,
          quizSyncImmediate: syncImmediate,
          quizDurationMode: durationMode,
          quizSessionDurationSeconds: cleanSessionSeconds,
          musicTrack: 'quiz',
          hostSpeaker: 'both',
          hostExpression: 'encouraging',
          hostDialogText: syncImmediate
            ? 'Kuis dimulai serentak! Jawab soal lalu tekan Soal Selanjutnya untuk lanjut mandiri!'
            : 'Kuis dibuka! Waktu pengerjaan dimulai saat Anda masuk ke ruang kuis!',
          restartQuiz: true,
        } as Partial<LiveSession>);

        notifySuccess(
          'Kuis Dimulai',
          syncImmediate
            ? `${quizQuestions.length} soal dibuka serentak (${durationMode === 'per_session' ? `Sesi ${formatSecLabel(cleanSessionSeconds)}` : 'Durasi per soal'}).`
            : `${quizQuestions.length} soal dibuka — waktu dimulai saat peserta masuk.`
        );
      }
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
        'Peserta tidak dapat mengirim jawaban sampai Anda menekan Mulai / Lanjutkan.'
      );
    } catch (err) {
      notifyError('Gagal Menghentikan Kuis', err instanceof Error ? err.message : 'Coba lagi.');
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
        'Sesi kuis telah ditutup. Peserta kini melihat ringkasan hasil dan pembahasan.'
      );
    } catch (err) {
      notifyError('Gagal Menutup Kuis', err instanceof Error ? err.message : 'Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestartQuiz = async () => {
    if (quizQuestions.length === 0) {
      notifyError('Belum Ada Soal', 'Tambahkan minimal 1 soal pada paket kuis sebelum memulai ulang.');
      return;
    }

    const missingKey = quizQuestions.find((q) => !questionKeys[q.id]);
    if (missingKey) {
      notifyError(
        'Kunci Jawaban Belum Lengkap',
        `Soal "${missingKey.prompt.slice(0, 50)}" belum memiliki kunci jawaban.`
      );
      return;
    }

    const targetQuizId = selectedQuizId || quizQuestions[0].quizId;
    const quizTitle = activeQuiz?.title || 'aktif';
    const ok = await confirm({
      tone: 'warning',
      title: 'Mulai Ulang Kuis?',
      message: `Seluruh jawaban peserta pada paket kuis "${quizTitle}" akan dikosongkan dan timer direset agar semua peserta dapat menjawab lagi dari soal pertama.`,
      confirmLabel: 'Ya, Mulai Ulang',
      cancelLabel: 'Batal',
    });
    if (!ok) return;

    const cleanSessionSeconds = Math.max(
      10,
      Math.min(7200, Math.round(sessionDurationInput || defaultSessionSec || 300))
    );

    setBusy(true);
    try {
      await restartEventQuiz(event.id, {
        quizId: targetQuizId,
        syncImmediate,
        durationMode,
        sessionDurationSeconds: cleanSessionSeconds,
      });
      notifySuccess(
        'Kuis Dimulai Ulang',
        'Jawaban sebelumnya telah dikosongkan. Semua peserta kini dapat menjawab kembali dari soal #1.'
      );
    } catch (err) {
      notifyError(
        'Gagal Memulai Ulang Kuis',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memulai ulang kuis.'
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

  const handleShowLeaderboard = async () => {
    const nextMode = session?.leaderboardMode ?? 'interim';
    setBusy(true);
    try {
      await updateLiveSession(event.id, {
        mode: 'leaderboard',
        sessionStatus: 'live',
        leaderboardVisible: true,
        leaderboardMode: nextMode,
        musicTrack: 'leaderboard',
      });
      notifySuccess(
        'Leaderboard Ditampilkan',
        nextMode === 'final'
          ? 'Podium peringkat akhir kini tayang di layar seluruh peserta.'
          : 'Peringkat sementara kini tayang di layar seluruh peserta.'
      );
    } catch (err) {
      notifyError(
        'Gagal Menampilkan Leaderboard',
        err instanceof Error ? err.message : 'Periksa koneksi internet Anda.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleHideLeaderboard = async () => {
    setBusy(true);
    try {
      await updateLiveSession(event.id, {
        leaderboardVisible: false,
        ...(session?.mode === 'leaderboard'
          ? { mode: 'waiting' as SessionMode, musicTrack: 'opening' }
          : {}),
      });
      notifyInfo(
        'Leaderboard Disembunyikan',
        session?.mode === 'leaderboard'
          ? 'Layar peserta dikembalikan ke mode Menunggu dan panel leaderboard ditutup.'
          : 'Panel leaderboard ditutup dari layar peserta.'
      );
    } catch (err) {
      notifyError(
        'Gagal Menyembunyikan Leaderboard',
        err instanceof Error ? err.message : 'Coba lagi.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleChangeLeaderboardMode = async (nextMode: 'interim' | 'final') => {
    if ((session?.leaderboardMode ?? 'interim') === nextMode) return;
    setBusy(true);
    try {
      await updateLiveSession(event.id, {
        leaderboardMode: nextMode,
      });
      notifyInfo(
        nextMode === 'final' ? 'Mode: Podium Akhir' : 'Mode: Peringkat Sementara',
        nextMode === 'final'
          ? 'Judul leaderboard diubah ke Peringkat Akhir Pelatihan.'
          : 'Judul leaderboard diubah ke Live Leaderboard Sementara.'
      );
    } catch (err) {
      notifyError(
        'Gagal Mengubah Mode Leaderboard',
        err instanceof Error ? err.message : 'Coba lagi.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleHideScores = async (nextHidden: boolean) => {
    setBusy(true);
    try {
      await updateLiveSession(event.id, {
        hideScoresTemporarily: nextHidden,
      });
      notifyInfo(
        nextHidden ? 'Angka Skor Dirahasiakan' : 'Angka Skor Ditampilkan',
        nextHidden
          ? 'Nilai poin peserta sementara disembunyikan untuk menjaga kejutan juara.'
          : 'Nilai poin peserta kini terlihat kembali di leaderboard.'
      );
    } catch (err) {
      notifyError(
        'Gagal Mengubah Visibilitas Skor',
        err instanceof Error ? err.message : 'Coba lagi.'
      );
    } finally {
      setBusy(false);
    }
  };

  const quizStatusBadge = (() => {
    if (session?.mode === 'quiz' && session?.quizState === 'open') {
      return { label: 'Sedang Berjalan', cls: 'bg-emerald-100 text-emerald-800' };
    }
    if (session?.quizState === 'paused') {
      return { label: 'Berhenti Sementara', cls: 'bg-amber-100 text-amber-900' };
    }
    if (session?.quizState === 'closed') {
      return { label: 'Kuis Ditutup', cls: 'bg-slate-200 text-slate-700' };
    }
    return { label: 'Siap Dimulai', cls: 'bg-violet-50 text-violet-700' };
  })();

  const isQuizOpen = session?.quizState === 'open';
  const isQuizPaused = session?.quizState === 'paused';

  const isLeaderboardFullscreen = session?.mode === 'leaderboard';
  const isLeaderboardVisible = Boolean(isLeaderboardFullscreen || session?.leaderboardVisible);
  const currentLeaderboardMode: 'interim' | 'final' = session?.leaderboardMode ?? 'interim';
  const scoresTemporarilyHidden = Boolean(session?.hideScoresTemporarily);

  const isPresentationLive = session?.mode === 'presentation';
  const safeSlidePreviewUrl = sanitizeMediaUrl(
    currentSlide?.thumbnailUrl || currentSlide?.imageUrl
  );
  const slideBgHex = (currentSlide?.bgColor || '#FFFFFF').toLowerCase();
  const isSlideDarkBg =
    slideBgHex.startsWith('#1') ||
    slideBgHex.startsWith('#0') ||
    slideBgHex.startsWith('#2') ||
    slideBgHex.startsWith('#3');
  const slidePreviewTextColor =
    currentSlide?.textColor || (isSlideDarkBg ? '#FFFFFF' : '#0F172A');
  const slidePreviewSubColor = isSlideDarkBg ? '#CBD5E1' : '#475569';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900">Pusat Kendali Live</h1>
          <p className="text-sm text-slate-600 mt-1 break-words">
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
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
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
        <div className="lg:col-span-6 min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">Kendali Presentasi</h2>
              {slides.length > 0 && (
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Slide <strong className="text-slate-900">{activeSlideIndex + 1}</strong> dari{' '}
                  <strong className="text-slate-900">{slides.length}</strong>
                  {' · '}
                  <span className={isPresentationLive ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                    {isPresentationLive ? 'Sedang Tayang ke Peserta' : 'Siap Tayang'}
                  </span>
                </p>
              )}
            </div>
            {onOpenPresenterMode && (
              <button
                type="button"
                onClick={onOpenPresenterMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-50 border border-violet-200 text-xs font-semibold text-violet-700 hover:bg-violet-100 shrink-0 whitespace-nowrap"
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
              {/* Active Slide Page Preview */}
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <div className="relative aspect-video w-full overflow-hidden">
                  {currentSlide?.renderMode === 'image_slide' &&
                  safeSlidePreviewUrl &&
                  !slideImgFailed ? (
                    <img
                      src={safeSlidePreviewUrl}
                      alt={currentSlide.title}
                      referrerPolicy="no-referrer"
                      onError={() => setSlideImgFailed(true)}
                      className="w-full h-full object-contain bg-white select-none"
                    />
                  ) : (
                    <div
                      className="w-full h-full pt-10 px-4 pb-4 sm:pt-11 sm:px-5 sm:pb-5 flex flex-col justify-between overflow-hidden"
                      style={{
                        backgroundColor: currentSlide?.bgColor || '#FFFFFF',
                        color: slidePreviewTextColor,
                      }}
                    >
                      <div className="flex items-start justify-between gap-3 min-w-0">
                        <div className="min-w-0 space-y-1">
                          {currentSlide?.moduleTitle && (
                            <div
                              className="text-[10px] font-semibold truncate opacity-80"
                              style={{ color: slidePreviewSubColor }}
                            >
                              {currentSlide.moduleTitle}
                            </div>
                          )}
                          <div className="text-sm sm:text-base font-bold leading-snug line-clamp-2 break-words">
                            {currentSlide?.title}
                          </div>
                        </div>
                        {safeSlidePreviewUrl && !slideImgFailed && (
                          <img
                            src={safeSlidePreviewUrl}
                            alt={currentSlide?.title || 'Slide'}
                            referrerPolicy="no-referrer"
                            onError={() => setSlideImgFailed(true)}
                            className="w-20 sm:w-24 aspect-video object-cover rounded-lg border border-black/10 shrink-0"
                          />
                        )}
                      </div>

                      <div
                        className="text-xs leading-relaxed line-clamp-3 break-words"
                        style={{ color: slidePreviewSubColor }}
                      >
                        {currentSlide?.subtitle ||
                          currentSlide?.bodyText ||
                          'Halaman slide presentasi aktif.'}
                      </div>
                    </div>
                  )}

                  {/* Active Slide Page Number Overlay */}
                  <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-900/85 text-white text-[11px] font-semibold tabular-nums shadow-sm pointer-events-none">
                    Halaman {activeSlideIndex + 1} / {slides.length}
                  </div>
                  {isPresentationLive && (
                    <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-emerald-600/95 text-white text-[11px] font-semibold shadow-sm pointer-events-none">
                      Tayang Live
                    </div>
                  )}
                </div>

                {/* Active Slide Title & Quick Jump */}
                <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 tabular-nums">
                      Slide Aktif #{activeSlideIndex + 1}
                      {currentSlide?.moduleTitle ? ` · ${currentSlide.moduleTitle}` : ''}
                    </div>
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {currentSlide?.title}
                    </div>
                  </div>
                  <select
                    aria-label="Pilih halaman slide yang ditayangkan"
                    value={activeSlideIndex}
                    onChange={(e) => void handleGoSlide(Number(e.target.value))}
                    className="sm:max-w-[200px] w-full sm:w-auto px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700"
                  >
                    {slides.map((s, idx) => (
                      <option key={s.id} value={idx}>
                        Slide {idx + 1}: {s.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={activeSlideIndex <= 0}
                  onClick={() => handleGoSlide(activeSlideIndex - 1)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  Slide Sebelumnya
                </button>
                <button
                  type="button"
                  onClick={() => handleGoSlide(activeSlideIndex)}
                  className="w-full px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 whitespace-nowrap"
                >
                  Tayangkan
                </button>
                <button
                  type="button"
                  disabled={activeSlideIndex >= slides.length - 1}
                  onClick={() => handleGoSlide(activeSlideIndex + 1)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  Slide Berikutnya
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Quiz Live Controls (Start / Stop / Close + Timing Scheme + Duration Mode) */}
        <div className="lg:col-span-6 min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">Pusat Kendali Kuis</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Peserta melanjutkan soal secara mandiri setelah menjawab.
              </p>
            </div>
            <span className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 ${quizStatusBadge.cls}`}>
              {quizStatusBadge.label}
            </span>
          </div>

          {quizzes.length === 0 && questions.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada paket soal kuis di kegiatan ini.</p>
          ) : (
            <>
              {/* Select Active Quiz Set */}
              {quizzes.length > 0 && (
                <div>
                  <label htmlFor="live-quiz-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    Paket Kuis Aktif ({quizQuestions.length} Soal)
                  </label>
                  <select
                    id="live-quiz-select"
                    value={selectedQuizId}
                    disabled={busy || isQuizOpen}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedQuizId(nextId);
                      const targetQuiz = quizzes.find((qz) => qz.id === nextId);
                      void updateLiveSession(event.id, {
                        activeQuizId: nextId,
                        ...(targetQuiz?.durationMode
                          ? { quizDurationMode: targetQuiz.durationMode }
                          : {}),
                        ...(targetQuiz?.sessionDurationSeconds
                          ? { quizSessionDurationSeconds: targetQuiz.sessionDurationSeconds }
                          : {}),
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white disabled:opacity-60"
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

              {/* Toggle Scheme: Immediate Sync (true) vs On Participant Login (false) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      Skema Waktu Mulai Kuis
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {syncImmediate
                        ? 'Aktif (True): Semua peserta wajib mengerjakan saat kuis dimulai admin.'
                        : 'Nonaktif (False): Soal hanya dimulai ketika masing-masing peserta baru masuk/login.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={syncImmediate}
                    aria-label="Toggle kerjakan serentak saat kuis dimulai"
                    disabled={busy}
                    onClick={() => void handleToggleSyncImmediate(!syncImmediate)}
                    className="inline-flex items-center gap-2 shrink-0 self-start sm:self-center"
                  >
                    <span
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        syncImmediate ? 'bg-violet-700' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          syncImmediate ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </span>
                    <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {syncImmediate ? 'Saat Itu Juga' : 'Saat Masuk'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Duration Mode: Per Soal vs Seluruh Sesi */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                      Pengaturan Durasi Kuis
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {durationMode === 'per_session'
                        ? `Satu timer total ${formatSecLabel(sessionDurationInput)} untuk seluruh soal.`
                        : 'Timer mengikuti durasi masing-masing soal.'}
                    </div>
                  </div>
                  <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-white shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleChangeDurationMode('per_question')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        durationMode === 'per_question'
                          ? 'bg-violet-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Per Soal
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleChangeDurationMode('per_session', sessionDurationInput)
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        durationMode === 'per_session'
                          ? 'bg-violet-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Seluruh Sesi
                    </button>
                  </div>
                </div>

                {durationMode === 'per_session' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/80">
                    <label htmlFor="live-session-duration" className="text-[11px] font-semibold text-slate-700">
                      Durasi Sesi (detik):
                    </label>
                    <input
                      id="live-session-duration"
                      type="number"
                      min={10}
                      max={7200}
                      value={sessionDurationInput}
                      onChange={(e) => setSessionDurationInput(Number(e.target.value))}
                      className="w-24 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono-nums"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleChangeDurationMode('per_session', sessionDurationInput)
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800"
                    >
                      Terapkan
                    </button>
                    <div className="flex flex-wrap items-center gap-1">
                      {[60, 180, 300, 600].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setSessionDurationInput(sec);
                            void handleChangeDurationMode('per_session', sec);
                          }}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold border ${
                            sessionDurationInput === sec
                              ? 'bg-violet-50 border-violet-300 text-violet-700'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {sec / 60}m
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Actions: Mulai, Berhenti, Tutup, Mulai Ulang */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={busy || isQuizOpen}
                  onClick={() => void handleStartOrResumeQuiz()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  {isQuizPaused ? 'Lanjutkan' : 'Mulai'}
                </button>
                <button
                  type="button"
                  disabled={busy || !isQuizOpen}
                  onClick={() => void handlePauseQuiz()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-amber-500 text-amber-950 text-xs font-semibold hover:bg-amber-600 disabled:opacity-40 whitespace-nowrap"
                >
                  <Pause className="w-3.5 h-3.5 shrink-0" />
                  Berhenti
                </button>
                <button
                  type="button"
                  disabled={busy || (!isQuizOpen && !isQuizPaused)}
                  onClick={() => void handleCloseQuiz()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={busy || quizQuestions.length === 0}
                  onClick={() => void handleRestartQuiz()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 disabled:opacity-40 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  Mulai Ulang
                </button>
              </div>

              {/* Real-time Quiz Progress Summary */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    Peserta Menjawab:{' '}
                    <strong className="font-mono-nums text-slate-900">
                      {quizProgressStats.participantCount}
                    </strong>
                    {' · '}Total Jawaban:{' '}
                    <strong className="font-mono-nums text-slate-900">
                      {quizProgressStats.totalAnswers}
                    </strong>
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    Benar: <span className="font-mono-nums">{quizProgressStats.correctTotal}</span>
                  </span>
                </div>
                {quizQuestions.length > 0 && (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1 border-t border-slate-200/80">
                    {quizQuestions.map((q, idx) => {
                      const stat = quizProgressStats.perQuestion.get(q.id) ?? {
                        total: 0,
                        correct: 0,
                      };
                      return (
                        <div
                          key={q.id}
                          className="flex items-center justify-between gap-2 text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/80"
                        >
                          <span className="truncate text-slate-700 font-medium">
                            <strong className="text-slate-900">#{idx + 1}</strong> {q.prompt}
                          </span>
                          <span className="font-mono-nums text-slate-600 shrink-0">
                            {stat.total} jawab ({stat.correct} benar)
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
        <div className="lg:col-span-6 min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Kendali Coding Game</h2>
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              aria-label="Pilih level aktif coding game"
              value={selectedLevelId}
              onChange={(e) => setSelectedLevelId(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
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
        <div className="lg:col-span-6 min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">Kendali Live Leaderboard</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">
                {leaderboardStats.count} peserta tercatat
                {leaderboardStats.leader
                  ? ` · Peringkat 1: ${leaderboardStats.leader.fullName} (${leaderboardStats.leader.totalPoints} poin)`
                  : ' · Belum ada poin masuk'}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                isLeaderboardFullscreen
                  ? 'bg-emerald-100 text-emerald-800'
                  : isLeaderboardVisible
                    ? 'bg-violet-50 text-violet-700'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isLeaderboardFullscreen
                ? 'Tayang Penuh'
                : isLeaderboardVisible
                  ? 'Panel Aktif'
                  : 'Tersembunyi'}
            </span>
          </div>

          {/* Primary Visibility Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              aria-pressed={isLeaderboardFullscreen}
              onClick={() => void handleShowLeaderboard()}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap ${
                isLeaderboardFullscreen
                  ? 'bg-violet-700 text-white ring-2 ring-violet-700/20 shadow-sm hover:bg-violet-800'
                  : 'bg-violet-700 text-white hover:bg-violet-800'
              }`}
            >
              <Eye className="w-4 h-4 shrink-0" />
              {isLeaderboardFullscreen ? 'Sedang Tayang ke Peserta' : 'Tampilkan Leaderboard'}
            </button>
            <button
              type="button"
              disabled={busy || !isLeaderboardVisible}
              aria-pressed={!isLeaderboardVisible}
              onClick={() => void handleHideLeaderboard()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold transition-all duration-150 hover:bg-slate-50 active:scale-[0.98] disabled:opacity-40 whitespace-nowrap"
            >
              <EyeOff className="w-4 h-4 shrink-0" />
              {isLeaderboardVisible ? 'Sembunyikan dari Peserta' : 'Sudah Tersembunyi'}
            </button>
          </div>

          {/* Mode & Score Visibility Controls */}
          <div className="divide-y divide-slate-200/80 rounded-xl bg-slate-50 border border-slate-200">
            <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">Mode Tampilan Peringkat</div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  {currentLeaderboardMode === 'final'
                    ? 'Podium Akhir: Menampilkan judul peringkat akhir pelatihan.'
                    : 'Sementara: Menampilkan progres klasemen live selama sesi.'}
                </div>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-white shrink-0 self-start sm:self-center">
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={currentLeaderboardMode === 'interim'}
                  onClick={() => void handleChangeLeaderboardMode('interim')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    currentLeaderboardMode === 'interim'
                      ? 'bg-violet-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sementara
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={currentLeaderboardMode === 'final'}
                  onClick={() => void handleChangeLeaderboardMode('final')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    currentLeaderboardMode === 'final'
                      ? 'bg-violet-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Podium Akhir
                </button>
              </div>
            </div>

            <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">Rahasiakan Angka Skor</div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  {scoresTemporarilyHidden
                    ? 'Aktif: Angka poin disembunyikan sementara untuk menjaga kejutan juara.'
                    : 'Nonaktif: Seluruh peringkat dan total poin tampil terbuka.'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={scoresTemporarilyHidden}
                aria-label="Toggle rahasiakan angka skor sementara"
                disabled={busy}
                onClick={() => void handleToggleHideScores(!scoresTemporarilyHidden)}
                className="inline-flex items-center gap-2 shrink-0 self-start sm:self-center disabled:opacity-50"
              >
                <span
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    scoresTemporarilyHidden ? 'bg-amber-500' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      scoresTemporarilyHidden ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
                <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                  {scoresTemporarilyHidden ? 'Dirahasiakan' : 'Terlihat'}
                </span>
              </button>
            </div>
          </div>

          {canResetScores && (
            <div className="pt-2 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-[11px] text-slate-500">
                Kembalikan seluruh poin kuis & coding game ke 0 untuk memulai ulang klasemen.
              </p>
              <button
                type="button"
                disabled={busy || leaderboardStats.count === 0}
                onClick={() => void handleResetLeaderboard()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 active:scale-[0.98] transition-all disabled:opacity-40 whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                Reset Skor
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
