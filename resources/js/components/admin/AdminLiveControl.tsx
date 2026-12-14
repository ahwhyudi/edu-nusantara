import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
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
import { isAnswerMatch } from '../../shared/quizScoring';
import { resolveActiveSlide } from '../../shared/presentationHelpers';
import { pushSlideLive, resetEventLeaderboard, updateLiveSession } from '../../lib/firestoreService';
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
  const storageKey = event?.id ? `nel_live_selected_q_${event.id}` : '';
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(() => {
    if (storageKey) {
      try {
        const saved = window.sessionStorage.getItem(storageKey);
        if (saved && questions.some((q) => q.id === saved)) return saved;
      } catch {
        // Ignore storage restrictions
      }
    }
    return session?.activeQuestionId || questions[0]?.id || '';
  });
  const { notifySuccess, notifyError, notifyInfo, confirm } = useFeedback();
  const [selectedLevelId, setSelectedLevelId] = useState<string>('level-1');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!storageKey || !selectedQuestionId) return;
    if (!questions.some((q) => q.id === selectedQuestionId)) return;
    try {
      window.sessionStorage.setItem(storageKey, selectedQuestionId);
    } catch {
      // Ignore storage restrictions
    }
  }, [storageKey, selectedQuestionId, questions]);

  useEffect(() => {
    if (questions.length === 0) {
      if (selectedQuestionId) setSelectedQuestionId('');
      return;
    }
    const stillExists = questions.some((q) => q.id === selectedQuestionId);
    if (!stillExists) {
      let savedId: string | null = null;
      if (storageKey) {
        try {
          savedId = window.sessionStorage.getItem(storageKey);
        } catch {
          savedId = null;
        }
      }
      const fallback =
        (savedId && questions.find((q) => q.id === savedId)?.id) ||
        (session?.activeQuestionId &&
          questions.find((q) => q.id === session.activeQuestionId)?.id) ||
        questions[0].id;
      setSelectedQuestionId(fallback);
    }
  }, [questions, selectedQuestionId, session?.activeQuestionId, storageKey]);

  const onlineCount = useMemo(
    () => participants.filter((p) => p.isOnline).length,
    [participants]
  );
  const { slide: currentSlide, index: activeSlideIndex } = resolveActiveSlide(
    slides,
    session?.activeSlideId,
    session?.activeSlideIndex
  );

  const rawQuestionIndex = questions.findIndex((q) => q.id === selectedQuestionId);
  const activeQuestionIndex = rawQuestionIndex >= 0 ? rawQuestionIndex : 0;
  const activeQuestion = questions[activeQuestionIndex] ?? null;
  const activeQuestionKey = activeQuestion ? questionKeys[activeQuestion.id] : undefined;

  const { currentQuestionAnswers, correctCount } = useMemo(() => {
    if (!activeQuestion) return { currentQuestionAnswers: [] as QuizAnswer[], correctCount: 0 };
    const answers = quizAnswers.filter((a) => a.questionId === activeQuestion.id);
    let correct = 0;
    for (const a of answers) {
      if (a.isCorrect) correct += 1;
    }
    return { currentQuestionAnswers: answers, correctCount: correct };
  }, [activeQuestion, quizAnswers]);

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

  const handleSelectQuestionIndex = (idx: number) => {
    const target = questions[idx];
    if (!target) return;
    setSelectedQuestionId(target.id);
  };

  const handleStartQuiz = async () => {
    const q = activeQuestion;
    if (!q) return;
    const keyDoc = questionKeys[q.id];
    if (!keyDoc) {
      notifyError('Kunci Jawaban Tidak Ditemukan', 'Lengkapi kunci jawaban soal ini terlebih dahulu.');
      return;
    }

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
      notifySuccess(
        'Kuis Live Dimulai',
        `Soal ${activeQuestionIndex + 1} dibuka selama ${q.durationSeconds} detik untuk seluruh peserta.`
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
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Kendali Kuis Real-Time</h2>
            {activeQuestion && (
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  session?.mode === 'quiz' &&
                  session?.activeQuestionId === activeQuestion.id &&
                  session?.quizState === 'open'
                    ? 'bg-emerald-100 text-emerald-800'
                    : session?.activeQuestionId === activeQuestion.id &&
                      session?.quizState === 'closed'
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-violet-50 text-violet-700'
                }`}
              >
                {session?.mode === 'quiz' &&
                session?.activeQuestionId === activeQuestion.id &&
                session?.quizState === 'open'
                  ? 'Sedang Tayang (Dibuka)'
                  : session?.activeQuestionId === activeQuestion.id &&
                    session?.quizState === 'closed'
                  ? 'Soal Ditutup'
                  : 'Siap Ditayangkan'}
              </span>
            )}
          </div>

          {!activeQuestion ? (
            <p className="text-xs text-slate-500">Belum ada soal kuis di kegiatan ini.</p>
          ) : (
            <>
              {/* Detailed Question & Answers Card */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">
                    Soal {activeQuestionIndex + 1} / {questions.length} ·{' '}
                    {activeQuestion.type === 'true_false'
                      ? 'Benar / Salah'
                      : activeQuestion.type === 'short_answer'
                      ? 'Jawaban Singkat'
                      : 'Pilihan Ganda'}
                  </span>
                  <span className="font-mono-nums">
                    {activeQuestion.durationSeconds} dtk · {activeQuestion.basePoints}+
                    {activeQuestion.maxSpeedBonus} poin
                  </span>
                </div>

                <div className="text-sm font-bold text-slate-900 leading-snug">
                  {activeQuestion.prompt}
                </div>

                {sanitizeMediaUrl(activeQuestion.imageUrl) && (
                  <img
                    src={sanitizeMediaUrl(activeQuestion.imageUrl)}
                    alt="Ilustrasi soal aktif"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-36 object-cover rounded-lg border border-slate-200"
                  />
                )}

                {/* Answer Options + Correct Answer Marker */}
                {activeQuestion.type === 'short_answer' ? (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="text-emerald-700 font-semibold block">
                        Jawaban Benar (Jawaban Singkat · Tidak peka huruf besar/kecil):
                      </span>
                      <span className="text-sm font-bold text-emerald-950">
                        {activeQuestionKey?.correctAnswer || '-'}
                      </span>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(activeQuestion.type === 'true_false' && activeQuestion.options.length === 0
                      ? ['Benar', 'Salah']
                      : activeQuestion.options
                    ).map((opt, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isCorrectOpt = Boolean(
                        activeQuestionKey &&
                          isAnswerMatch(activeQuestion.type, opt, activeQuestionKey.correctAnswer)
                      );
                      return (
                        <div
                          key={`${activeQuestion.id}-opt-${idx}`}
                          className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                            isCorrectOpt
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {activeQuestion.type === 'multiple_choice' && (
                              <span
                                className={`w-5 h-5 rounded font-mono-nums font-bold text-[11px] flex items-center justify-center shrink-0 ${
                                  isCorrectOpt
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {letter}
                              </span>
                            )}
                            <span className="truncate">{opt}</span>
                          </div>
                          {isCorrectOpt && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              Benar
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeQuestionKey?.explanation && (
                  <div className="text-[11px] text-slate-600 pt-1 border-t border-slate-200/80">
                    <span className="font-semibold text-slate-700">Pembahasan: </span>
                    {activeQuestionKey.explanation}
                  </div>
                )}
              </div>

              {/* Next / Prev Question Navigation */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeQuestionIndex <= 0}
                  onClick={() => handleSelectQuestionIndex(activeQuestionIndex - 1)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={activeQuestionIndex >= questions.length - 1}
                  onClick={() => handleSelectQuestionIndex(activeQuestionIndex + 1)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40"
                >
                  Soal Berikutnya (Next)
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Live Quiz Start / Close Controls */}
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
                  onClick={async () => {
                    await updateLiveSession(event.id, { quizState: 'closed' });
                    notifyInfo('Soal Ditutup', 'Peserta kini melihat hasil dan pembahasan jawaban.');
                  }}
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
