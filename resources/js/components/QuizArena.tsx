import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  HelpCircle,
  ListChecks,
  PauseCircle,
  Send,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  LiveSession,
  Participant,
  ParticipantQuizAttempt,
  QuizAnswer,
  QuizDurationMode,
  QuizQuestion,
  QuizSet,
} from '../shared/types';
import { submitQuizAnswerServer } from '../lib/firestoreService';
import { gradeQuizSubmission, isAnswerMatch } from '../shared/quizScoring';
import { audioEngine } from '../lib/audioEngine';
import { sanitizeMediaUrl } from '../lib/urlSafety';
import { useFeedback } from './ui/FeedbackProvider';

interface QuizArenaProps {
  eventId: string;
  session: LiveSession;
  activeQuiz?: QuizSet | null;
  questions: QuizQuestion[];
  participant: Participant;
  allMyAnswers: QuizAnswer[];
  myAttempt: ParticipantQuizAttempt | null;
  onStartAttempt?: (questionId?: string) => Promise<void> | void;
  isPreviewMode?: boolean;
  previewQuestionsMeta?: Array<{ id: string; correctAnswer: string; explanation: string }>;
  onPreviewAnswerRecorded?: (ans: QuizAnswer) => void;
  onHostReaction?: (isCorrect: boolean) => void;
}

function formatTimerDisplay(totalSeconds: number, mode: QuizDurationMode): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  if (mode === 'per_session' || safe >= 60) {
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${safe} dtk`;
}

export function QuizArena({
  eventId,
  session,
  activeQuiz,
  questions,
  participant,
  allMyAnswers,
  myAttempt,
  onStartAttempt,
  isPreviewMode = false,
  previewQuestionsMeta,
  onPreviewAnswerRecorded,
  onHostReaction,
}: QuizArenaProps) {
  const { notifySuccess, notifyError, notifyInfo } = useFeedback();

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [showSummary, setShowSummary] = useState<boolean>(false);
  const [selectedOption, setSelectedOption] = useState('');
  const [shortAnswerText, setShortAnswerText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [answeredAtMs, setAnsweredAtMs] = useState<number | null>(null);
  const [localResultsMap, setLocalResultsMap] = useState<
    Record<
      string,
      {
        submittedAnswer: string;
        isCorrect: boolean;
        basePoints: number;
        speedBonus: number;
        totalPoints: number;
        explanation: string;
        correctAnswer: string;
      }
    >
  >({});

  const localSessionStartRef = useRef<number>(Date.now());
  const localQuestionStartRef = useRef<Record<string, number>>({});
  const requestedStartKeysRef = useRef<Set<string>>(new Set());
  const lastChallengeKeyRef = useRef<string>('');

  const challengeKey = `${session.activeQuizId || activeQuiz?.id || 'default'}__${session.quizChallengeToken || 'init'}`;

  // Reset local navigation & transient state when a new quiz round starts
  useEffect(() => {
    if (lastChallengeKeyRef.current === challengeKey) return;
    lastChallengeKeyRef.current = challengeKey;

    localSessionStartRef.current = Date.now();
    localQuestionStartRef.current = {};
    requestedStartKeysRef.current.clear();
    setLocalResultsMap({});
    setShowSummary(false);

    const firstUnanswered = questions.findIndex(
      (q) => !allMyAnswers.some((a) => a.questionId === q.id)
    );
    setCurrentIndex(firstUnanswered >= 0 ? firstUnanswered : 0);
  }, [challengeKey, questions, allMyAnswers]);

  // Clamp index when questions change
  useEffect(() => {
    if (questions.length === 0) {
      setCurrentIndex(0);
      return;
    }
    if (currentIndex >= questions.length) {
      setCurrentIndex(questions.length - 1);
    }
  }, [questions.length, currentIndex]);

  // Automatically open summary when quiz is closed by admin (user can click to review)
  useEffect(() => {
    if (session.quizState === 'closed' && questions.length > 0) {
      setShowSummary(true);
    }
  }, [session.quizState, questions.length]);

  const currentQuestion = questions[currentIndex] ?? null;

  const existingAnswer = useMemo(() => {
    if (!currentQuestion) return null;
    return allMyAnswers.find((a) => a.questionId === currentQuestion.id) ?? null;
  }, [allMyAnswers, currentQuestion]);

  const localResult = currentQuestion ? localResultsMap[currentQuestion.id] ?? null : null;
  const alreadySubmitted = Boolean(existingAnswer || localResult);

  useEffect(() => {
    setSelectedOption('');
    setShortAnswerText('');
    setErrorMsg('');
    setAnsweredAtMs(null);
    setNowMs(Date.now());
  }, [currentQuestion?.id]);

  const simultaneous = session.quizSimultaneous !== false;
  const durationMode: QuizDurationMode =
    session.quizDurationMode || activeQuiz?.durationMode || 'per_question';
  const sessionDurationSeconds =
    session.quizSessionDurationSeconds || activeQuiz?.sessionDurationSeconds || 300;

  const globalStartedAtMs = session.quizStartedAtMs ?? nowMs;
  const countdownRemainingSec = simultaneous
    ? Math.max(0, Math.ceil((globalStartedAtMs - nowMs) / 1000))
    : 0;
  const isCountingDown =
    simultaneous &&
    (session.quizState === 'countdown' ||
      (session.quizState === 'open' && globalStartedAtMs > nowMs));

  // Record local start timestamp and trigger server attempt start when participant views a question
  useEffect(() => {
    if (!currentQuestion || session.quizState !== 'open' || isCountingDown) return;

    if (!localQuestionStartRef.current[currentQuestion.id]) {
      localQuestionStartRef.current[currentQuestion.id] = Date.now();
    }

    const reqKey = `${challengeKey}__${currentQuestion.id}`;
    const hasServerStart = Boolean(myAttempt?.questionStartedAtMs?.[currentQuestion.id]);
    if (!hasServerStart && !alreadySubmitted && !requestedStartKeysRef.current.has(reqKey)) {
      requestedStartKeysRef.current.add(reqKey);
      void Promise.resolve(onStartAttempt?.(currentQuestion.id)).catch(() => {
        requestedStartKeysRef.current.delete(reqKey);
      });
    }
  }, [
    currentQuestion?.id,
    session.quizState,
    isCountingDown,
    myAttempt,
    alreadySubmitted,
    challengeKey,
    onStartAttempt,
  ]);

  // Live ticker for countdown & timers
  useEffect(() => {
    if (session.quizState === 'idle' || session.quizState === 'closed' || session.quizState === 'paused') {
      return;
    }
    if (durationMode === 'per_question' && alreadySubmitted && !isCountingDown) {
      return;
    }
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [session.quizState, durationMode, alreadySubmitted, isCountingDown, currentQuestion?.id]);

  const {
    answeredCount,
    correctCount,
    totalQuizPoints,
    totalSpeedBonus,
  } = useMemo(() => {
    const qIds = new Set(questions.map((q) => q.id));
    let count = 0;
    let correct = 0;
    let pts = 0;
    let bonus = 0;
    for (const q of questions) {
      if (!qIds.has(q.id)) continue;
      const ans = allMyAnswers.find((a) => a.questionId === q.id);
      const local = localResultsMap[q.id];
      if (ans) {
        count += 1;
        if (ans.isCorrect) correct += 1;
        pts += ans.totalPoints;
        bonus += ans.speedBonus;
      } else if (local) {
        count += 1;
        if (local.isCorrect) correct += 1;
        pts += local.totalPoints;
        bonus += local.speedBonus;
      }
    }
    return {
      answeredCount: count,
      correctCount: correct,
      totalQuizPoints: pts,
      totalSpeedBonus: bonus,
    };
  }, [questions, allMyAnswers, localResultsMap]);

  if (session.quizState === 'idle' || questions.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
        <HelpCircle className="w-10 h-10 text-violet-600 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Menunggu Pemateri Memulai Kuis</h2>
        <p className="text-sm text-slate-600 mt-1">
          Pemateri akan segera membuka sesi kuis. Siapkan fokus dan kecepatan Anda.
        </p>
      </div>
    );
  }

  if (isCountingDown && countdownRemainingSec > 0) {
    return (
      <div className="bg-violet-950 text-white rounded-2xl p-12 text-center border border-violet-800">
        <div className="text-sm font-medium text-violet-200 mb-3">Bersiaplah! Kuis Dimulai Dalam</div>
        <div className="text-6xl font-extrabold font-mono-nums text-amber-400">
          {countdownRemainingSec}
        </div>
        <p className="text-sm text-violet-200 mt-4">
          {durationMode === 'per_session'
            ? `Total ${questions.length} soal dengan batas waktu ${Math.round(sessionDurationSeconds / 60)} menit seluruh sesi.`
            : `Terdapat ${questions.length} soal. Jawab cepat untuk meraih bonus kecepatan!`}
        </p>
      </div>
    );
  }

  const sessionAnchorMs = simultaneous
    ? globalStartedAtMs
    : (myAttempt?.startedAtMs ?? localSessionStartRef.current);

  const currentQuestionStartMs = currentQuestion
    ? (simultaneous && currentIndex === 0
        ? globalStartedAtMs
        : (myAttempt?.questionStartedAtMs?.[currentQuestion.id] ??
            localQuestionStartRef.current[currentQuestion.id] ??
            nowMs))
    : nowMs;

  const effectiveNowMs =
    durationMode === 'per_question' && alreadySubmitted
      ? answeredAtMs ?? (existingAnswer ? currentQuestionStartMs + existingAnswer.responseMs : nowMs)
      : nowMs;

  const activeTotalSec =
    durationMode === 'per_session'
      ? sessionDurationSeconds
      : (currentQuestion?.durationSeconds ?? 20);

  const activeElapsedSec =
    durationMode === 'per_session'
      ? Math.max(0, (nowMs - sessionAnchorMs) / 1000)
      : Math.max(0, (effectiveNowMs - currentQuestionStartMs) / 1000);

  const remainingSec = Math.max(0, Math.ceil(activeTotalSec - activeElapsedSec));
  const timerRatio = Math.max(0, Math.min(1, (activeTotalSec - activeElapsedSec) / activeTotalSec));

  const isQuizPaused = session.quizState === 'paused';
  const isQuizClosed = session.quizState === 'closed';
  const isTimeExpired = !isCountingDown && remainingSec <= 0;
  const isLocked = !alreadySubmitted && (isQuizClosed || isQuizPaused || isTimeExpired);

  // Summary screen (after finishing all questions, or when closed by admin)
  if (showSummary) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-violet-950 text-white px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-violet-200">
              {isQuizClosed
                ? 'Sesi Kuis Ditutup Pemateri'
                : durationMode === 'per_session' && isTimeExpired
                ? 'Waktu Sesi Kuis Berakhir'
                : 'Ringkasan Pengerjaan Kuis'}
            </div>
            <h2 className="text-2xl font-bold mt-1">
              {activeQuiz?.title || 'Hasil Kuis Anda'}
            </h2>
          </div>
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/10 border border-white/15">
            <Award className="w-7 h-7 text-amber-300 shrink-0" />
            <div>
              <div className="text-[11px] text-violet-200">Total Poin Kuis</div>
              <div className="text-2xl font-extrabold font-mono-nums text-white">
                +{totalQuizPoints}
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {isQuizPaused && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-center gap-2.5">
              <PauseCircle className="w-5 h-5 text-amber-600 shrink-0" />
              <span>Kuis sedang dihentikan sementara oleh pemateri.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Soal Dijawab</div>
              <div className="text-xl font-extrabold font-mono-nums text-slate-900 mt-1">
                {answeredCount} / {questions.length}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs text-emerald-700 font-medium">Jawaban Benar</div>
              <div className="text-xl font-extrabold font-mono-nums text-emerald-900 mt-1">
                {correctCount} Soal
              </div>
            </div>
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-xs text-amber-700 font-medium">Bonus Kecepatan</div>
              <div className="text-xl font-extrabold font-mono-nums text-amber-900 mt-1">
                +{totalSpeedBonus} Poin
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <ListChecks className="w-4 h-4 text-violet-700" />
                Daftar Soal &amp; Status Jawaban
              </h3>
              {!isQuizClosed && !isTimeExpired && answeredCount < questions.length && (
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = questions.findIndex(
                      (q) => !allMyAnswers.some((a) => a.questionId === q.id) && !localResultsMap[q.id]
                    );
                    if (nextIdx >= 0) setCurrentIndex(nextIdx);
                    setShowSummary(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800"
                >
                  Lanjut Mengerjakan
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {questions.map((q, idx) => {
                const ans = allMyAnswers.find((a) => a.questionId === q.id);
                const local = localResultsMap[q.id];
                const record = ans || local;
                const isCorrect = record?.isCorrect ?? false;
                const pts = record?.totalPoints ?? 0;

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setShowSummary(false);
                    }}
                    className="w-full text-left px-4 py-3 bg-white hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 font-mono-nums font-bold text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-medium text-slate-800 truncate">
                        {q.prompt}
                      </span>
                    </div>
                    <div className="shrink-0 flex items-center gap-2 text-xs font-semibold">
                      {record ? (
                        isCorrect ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            +{pts}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-600">
                            <XCircle className="w-4 h-4" />
                            Salah
                          </span>
                        )
                      ) : (
                        <span className="text-slate-400">Belum dijawab</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!currentQuestion) return null;

  const previewMeta = isPreviewMode
    ? previewQuestionsMeta?.find((m) => m.id === currentQuestion.id)
    : undefined;

  const handleSubmit = async (answerToSend: string) => {
    const trimmed = answerToSend.trim();
    if (!trimmed || alreadySubmitted || submitting || isLocked) return;

    setSubmitting(true);
    setErrorMsg('');

    try {
      let outcome: {
        submittedAnswer: string;
        isCorrect: boolean;
        basePoints: number;
        speedBonus: number;
        totalPoints: number;
        explanation: string;
        correctAnswer: string;
      };

      if (isPreviewMode && previewMeta) {
        const responseMs = Math.max(250, Date.now() - currentQuestionStartMs);
        const sessionElapsedMs = Math.max(0, Date.now() - sessionAnchorMs);
        const graded = gradeQuizSubmission({
          questionType: currentQuestion.type,
          submittedAnswer: trimmed,
          correctAnswer: previewMeta.correctAnswer,
          basePoints: currentQuestion.basePoints,
          maxSpeedBonus: currentQuestion.maxSpeedBonus,
          speedFormula: currentQuestion.speedFormula,
          durationSeconds: currentQuestion.durationSeconds,
          responseMs,
          ...(durationMode === 'per_session'
            ? { sessionDurationSeconds, sessionElapsedMs }
            : {}),
        });

        onPreviewAnswerRecorded?.({
          id: `${currentQuestion.id}__${participant.id}`,
          eventId,
          quizId: currentQuestion.quizId,
          questionId: currentQuestion.id,
          participantId: participant.id,
          participantName: participant.fullName,
          answer: trimmed,
          isCorrect: graded.isCorrect,
          basePoints: graded.basePoints,
          speedBonus: graded.speedBonus,
          totalPoints: graded.totalPoints,
          responseMs,
          verificationSig: `preview_${Date.now()}`,
          correctAnswer: previewMeta.correctAnswer,
          explanation: previewMeta.explanation,
        });

        outcome = {
          submittedAnswer: trimmed,
          isCorrect: graded.isCorrect,
          basePoints: graded.basePoints,
          speedBonus: graded.speedBonus,
          totalPoints: graded.totalPoints,
          explanation: previewMeta.explanation,
          correctAnswer: previewMeta.correctAnswer,
        };
      } else {
        const serverResult = await submitQuizAnswerServer({
          eventId,
          quizId: currentQuestion.quizId,
          questionId: currentQuestion.id,
          participantId: participant.id,
          participantName: participant.fullName,
          participantInstitution: participant.institution,
          answer: trimmed,
          challengeToken: session.quizChallengeToken,
        });

        outcome = {
          submittedAnswer: trimmed,
          isCorrect: serverResult.isCorrect,
          basePoints: serverResult.basePoints,
          speedBonus: serverResult.speedBonus,
          totalPoints: serverResult.totalPoints,
          explanation: serverResult.explanation,
          correctAnswer: serverResult.correctAnswer ?? '',
        };
      }

      setAnsweredAtMs(Date.now());
      setLocalResultsMap((prev) => ({ ...prev, [currentQuestion.id]: outcome }));
      audioEngine.playSfx(outcome.isCorrect ? 'correct' : 'wrong');
      onHostReaction?.(outcome.isCorrect);
      if (outcome.isCorrect) {
        notifySuccess(
          'Jawaban Benar!',
          `Anda meraih +${outcome.totalPoints} poin (${outcome.basePoints} dasar + ${outcome.speedBonus} bonus cepat).`
        );
      } else {
        notifyInfo(
          'Jawaban Terkirim',
          'Jawaban Anda telah tercatat. Lihat pembahasan dan lanjutkan ke soal berikutnya.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim jawaban.';
      setErrorMsg(msg);
      notifyError('Gagal Mengirim Jawaban', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const displayOutcome = localResult
    ? localResult
    : existingAnswer
    ? {
        submittedAnswer: existingAnswer.answer,
        isCorrect: existingAnswer.isCorrect,
        basePoints: existingAnswer.basePoints,
        speedBonus: existingAnswer.speedBonus,
        totalPoints: existingAnswer.totalPoints,
        explanation: existingAnswer.explanation || previewMeta?.explanation || '',
        correctAnswer: existingAnswer.correctAnswer || previewMeta?.correctAnswer || '',
      }
    : null;

  const optionList =
    currentQuestion.type === 'true_false' && currentQuestion.options.length === 0
      ? ['Benar', 'Salah']
      : currentQuestion.options;

  const hasNextQuestion = currentIndex < questions.length - 1;
  const canGoNext =
    Boolean(displayOutcome) ||
    isQuizClosed ||
    (durationMode === 'per_question' && isTimeExpired);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Paused Alert Banner */}
      {isQuizPaused && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-amber-900">
          <PauseCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Kuis dihentikan sementara oleh pemateri. Anda tetap dapat meninjau jawaban yang sudah terkirim.
          </span>
        </div>
      )}

      {/* Timer & Progress Bar */}
      <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
          <span className="text-slate-900 font-bold">
            Pertanyaan {currentIndex + 1} dari {questions.length}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Poin Dasar {currentQuestion.basePoints} + Bonus hingga {currentQuestion.maxSpeedBonus}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {durationMode === 'per_session' ? 'Timer Seluruh Sesi' : 'Timer Per Soal'}
          </span>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 text-sm font-bold font-mono-nums ${
            isQuizPaused
              ? 'text-amber-700'
              : alreadySubmitted && durationMode === 'per_question'
              ? 'text-emerald-700'
              : remainingSec <= 10
              ? 'text-rose-600'
              : 'text-violet-700'
          }`}
        >
          {isQuizPaused ? (
            <>
              <PauseCircle className="w-4 h-4" />
              <span>Dijeda Pemateri</span>
            </>
          ) : alreadySubmitted && durationMode === 'per_question' ? (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>Selesai Dijawab</span>
            </>
          ) : (
            <>
              <Clock className="w-4 h-4" />
              <span>
                {isQuizClosed
                  ? 'Kuis Ditutup'
                  : isTimeExpired
                  ? 'Waktu Habis'
                  : `${durationMode === 'per_session' ? 'Sisa Sesi: ' : ''}${formatTimerDisplay(
                      remainingSec,
                      durationMode
                    )}`}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Progress Strip */}
      <div className="h-1.5 bg-slate-100 w-full">
        <div
          className={`h-full transition-all duration-200 ${
            isQuizPaused
              ? 'bg-amber-500'
              : alreadySubmitted && durationMode === 'per_question'
              ? 'bg-emerald-500'
              : remainingSec <= 10
              ? 'bg-rose-500'
              : 'bg-violet-600'
          }`}
          style={{ width: `${isQuizClosed || isTimeExpired ? 0 : timerRatio * 100}%` }}
        />
      </div>

      {/* Question Step Indicators */}
      {questions.length > 1 && (
        <div className="px-6 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex flex-wrap items-center gap-1.5">
            {questions.map((q, idx) => {
              const isAnswered = Boolean(
                allMyAnswers.some((a) => a.questionId === q.id) || localResultsMap[q.id]
              );
              const isCurrent = idx === currentIndex;
              const isUnlocked =
                isAnswered || isCurrent || durationMode === 'per_session' || isQuizClosed;

              return (
                <button
                  key={q.id}
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`Soal ${idx + 1}`}
                  className={`w-7 h-7 rounded-lg font-mono-nums text-xs font-bold flex items-center justify-center transition-colors ${
                    isCurrent
                      ? 'bg-violet-700 text-white'
                      : isAnswered
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200'
                      : isUnlocked
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'bg-slate-50 text-slate-400 border border-slate-200 cursor-not-allowed'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowSummary(true)}
            className="text-xs font-semibold text-violet-700 hover:text-violet-900 inline-flex items-center gap-1"
          >
            <ListChecks className="w-3.5 h-3.5" />
            Ringkasan ({answeredCount}/{questions.length})
          </button>
        </div>
      )}

      <div className="p-6 sm:p-8">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug text-balance">
          {currentQuestion.prompt}
        </h2>

        {sanitizeMediaUrl(currentQuestion.imageUrl) && (
          <div className="mt-4 rounded-xl overflow-hidden border border-slate-200 max-w-md">
            <img
              src={sanitizeMediaUrl(currentQuestion.imageUrl)}
              alt="Ilustrasi soal"
              referrerPolicy="no-referrer"
              className="w-full h-48 object-cover"
            />
          </div>
        )}

        {/* Answer Input Area */}
        {!displayOutcome && (
          <div className="mt-6">
            {currentQuestion.type === 'short_answer' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSubmit(shortAnswerText);
                }}
                className="flex flex-col sm:flex-row gap-3"
              >
                <label htmlFor="short-answer-input" className="sr-only">
                  Jawaban Singkat
                </label>
                <input
                  id="short-answer-input"
                  type="text"
                  value={shortAnswerText}
                  onChange={(e) => setShortAnswerText(e.target.value)}
                  disabled={submitting || isLocked}
                  placeholder="Ketik jawaban singkat Anda..."
                  className="flex-1 px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600 disabled:bg-slate-50"
                />
                <button
                  type="submit"
                  disabled={submitting || isLocked || !shortAnswerText.trim()}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Mengirim...' : 'Kirim Jawaban'}
                </button>
              </form>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {optionList.map((opt, idx) => {
                  const labelPrefix = String.fromCharCode(65 + idx);
                  const isChosen = selectedOption === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={submitting || isLocked}
                      onClick={() => {
                        setSelectedOption(opt);
                        void handleSubmit(opt);
                      }}
                      className={`text-left p-4 rounded-xl border transition-all flex items-start gap-3 ${
                        isChosen
                          ? 'border-violet-600 bg-violet-50 ring-2 ring-violet-600'
                          : 'border-slate-200 bg-white hover:border-violet-400 hover:bg-slate-50'
                      } disabled:opacity-60`}
                    >
                      <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-800 font-mono-nums font-bold text-xs flex items-center justify-center shrink-0">
                        {labelPrefix}
                      </span>
                      <span className="text-sm sm:text-base font-medium text-slate-900">
                        {opt}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {isTimeExpired && !alreadySubmitted && (
              <div className="mt-4 p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm font-medium text-rose-700">
                  {durationMode === 'per_session'
                    ? 'Waktu sesi kuis telah berakhir.'
                    : 'Waktu menjawab telah berakhir untuk soal ini.'}
                </p>
                {durationMode === 'per_question' && hasNextQuestion ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((idx) => Math.min(questions.length - 1, idx + 1))}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 shrink-0"
                  >
                    Soal Selanjutnya
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSummary(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 shrink-0"
                  >
                    Lihat Ringkasan Hasil
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Outcome Feedback Card */}
        {displayOutcome && (
          <div
            className={`mt-6 p-6 rounded-xl border ${
              displayOutcome.isCorrect
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-rose-50 border-rose-200'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {displayOutcome.isCorrect ? (
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-8 h-8 text-rose-600 shrink-0" />
                )}
                <div>
                  <h3
                    className={`text-lg font-bold ${
                      displayOutcome.isCorrect ? 'text-emerald-900' : 'text-rose-900'
                    }`}
                  >
                    {displayOutcome.isCorrect ? 'Jawaban Anda Benar!' : 'Jawaban Belum Tepat'}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Terverifikasi oleh sistem penilaian server
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-xs text-slate-600">Poin Diperoleh</div>
                  <div className="text-2xl font-extrabold font-mono-nums text-violet-700">
                    +{displayOutcome.totalPoints}
                  </div>
                  {displayOutcome.speedBonus > 0 && (
                    <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                      <Sparkles className="w-3.5 h-3.5" />
                      Bonus Kecepatan +{displayOutcome.speedBonus}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Options review with Participant Answer & Correct Answer highlights */}
            {currentQuestion.type !== 'short_answer' && optionList.length > 0 && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {optionList.map((opt, idx) => {
                  const labelPrefix = String.fromCharCode(65 + idx);
                  const isParticipantChoice = isAnswerMatch(
                    currentQuestion.type,
                    opt,
                    displayOutcome.submittedAnswer
                  );
                  const isCorrectChoice = Boolean(
                    displayOutcome.correctAnswer &&
                      isAnswerMatch(currentQuestion.type, opt, displayOutcome.correctAnswer)
                  );

                  let cardStyle = 'bg-white/80 border-slate-200 text-slate-700';
                  let badgeStyle = 'bg-slate-100 text-slate-700';
                  if (isCorrectChoice) {
                    cardStyle = 'bg-white border-emerald-400 ring-1 ring-emerald-400 text-emerald-950 font-semibold';
                    badgeStyle = 'bg-emerald-600 text-white';
                  } else if (isParticipantChoice && !displayOutcome.isCorrect) {
                    cardStyle = 'bg-white border-rose-400 ring-1 ring-rose-400 text-rose-950 font-semibold';
                    badgeStyle = 'bg-rose-600 text-white';
                  }

                  return (
                    <div
                      key={`${currentQuestion.id}-review-${idx}`}
                      className={`p-3 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2 ${cardStyle}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {currentQuestion.type === 'multiple_choice' && (
                          <span
                            className={`w-6 h-6 rounded-md font-mono-nums font-bold text-xs flex items-center justify-center shrink-0 ${badgeStyle}`}
                          >
                            {labelPrefix}
                          </span>
                        )}
                        <span className="break-words">{opt}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                        {isParticipantChoice && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              displayOutcome.isCorrect
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            Jawaban Anda
                          </span>
                        )}
                        {isCorrectChoice && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            Benar
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Explicit Participant Answer & Correct Answer Summary */}
            {(displayOutcome.submittedAnswer || displayOutcome.correctAnswer) && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {displayOutcome.submittedAnswer && (
                  <div
                    className={`p-3.5 rounded-lg bg-white/90 border text-sm ${
                      displayOutcome.isCorrect ? 'border-emerald-200' : 'border-rose-200'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-500 mb-0.5">
                      Jawaban Anda:
                    </div>
                    <div className="font-semibold text-slate-900 break-words">
                      {displayOutcome.submittedAnswer}
                    </div>
                  </div>
                )}
                {displayOutcome.correctAnswer && (
                  <div className="p-3.5 rounded-lg bg-white/90 border border-emerald-300 text-sm">
                    <div className="text-xs font-semibold text-emerald-700 mb-0.5">
                      Jawaban yang Benar:
                    </div>
                    <div className="font-bold text-emerald-950 break-words">
                      {displayOutcome.correctAnswer}
                    </div>
                  </div>
                )}
              </div>
            )}

            {displayOutcome.explanation && (
              <div className="mt-4 pt-4 border-t border-slate-200/70 text-sm text-slate-800">
                <span className="font-semibold">Pembahasan: </span>
                {displayOutcome.explanation}
              </div>
            )}
          </div>
        )}

        {/* Self-paced Participant Navigation Controls */}
        {(canGoNext || currentIndex > 0) && (
          <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            {currentIndex > 0 ? (
              <button
                type="button"
                onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                Soal Sebelumnya
              </button>
            ) : (
              <div />
            )}

            {canGoNext &&
              (hasNextQuestion ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((idx) => Math.min(questions.length - 1, idx + 1))}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-violet-700 text-white text-xs sm:text-sm font-semibold hover:bg-violet-800 transition-colors"
                >
                  Soal Selanjutnya
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSummary(true)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-700 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Selesai &amp; Lihat Ringkasan Hasil
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
