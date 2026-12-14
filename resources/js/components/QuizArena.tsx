import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Send, Sparkles, XCircle, HelpCircle } from 'lucide-react';
import type { LiveSession, Participant, QuizAnswer, QuizQuestion } from '../shared/types';
import { submitQuizAnswerServer } from '../lib/firestoreService';
import { gradeQuizSubmission, isAnswerMatch } from '../shared/quizScoring';
import { audioEngine } from '../lib/audioEngine';
import { sanitizeMediaUrl } from '../lib/urlSafety';
import { useFeedback } from './ui/FeedbackProvider';

interface QuizArenaProps {
  eventId: string;
  session: LiveSession;
  question: QuizQuestion | null;
  participant: Participant;
  existingAnswer?: QuizAnswer | null;
  isPreviewMode?: boolean;
  previewQuestionMeta?: { correctAnswer: string; explanation: string };
  onPreviewAnswerRecorded?: (ans: QuizAnswer) => void;
  onHostReaction?: (isCorrect: boolean) => void;
}

export function QuizArena({
  eventId,
  session,
  question,
  participant,
  existingAnswer,
  isPreviewMode = false,
  previewQuestionMeta,
  onPreviewAnswerRecorded,
  onHostReaction,
}: QuizArenaProps) {
  const { notifySuccess, notifyError, notifyInfo } = useFeedback();
  const [selectedOption, setSelectedOption] = useState('');
  const [shortAnswerText, setShortAnswerText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [answeredAtMs, setAnsweredAtMs] = useState<number | null>(null);
  const [localResult, setLocalResult] = useState<{
    submittedAnswer: string;
    isCorrect: boolean;
    basePoints: number;
    speedBonus: number;
    totalPoints: number;
    explanation: string;
    correctAnswer: string;
  } | null>(null);

  const alreadySubmitted = Boolean(existingAnswer || localResult);

  useEffect(() => {
    setSelectedOption('');
    setShortAnswerText('');
    setErrorMsg('');
    setLocalResult(null);
    setAnsweredAtMs(null);
    setNowMs(Date.now());
  }, [question?.id]);

  useEffect(() => {
    if (alreadySubmitted || session.quizState === 'closed') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [alreadySubmitted, session.quizState, question?.id]);

  if (!question) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
        <HelpCircle className="w-10 h-10 text-violet-600 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Menunggu Soal Kuis Dimulai</h2>
        <p className="text-sm text-slate-600 mt-1">
          Pemateri akan segera menayangkan pertanyaan. Siapkan fokus dan kecepatan Anda.
        </p>
      </div>
    );
  }

  const startedAtMs = session.quizStartedAtMs ?? nowMs;
  const effectiveNowMs = alreadySubmitted
    ? answeredAtMs ?? (existingAnswer ? startedAtMs + existingAnswer.responseMs : nowMs)
    : nowMs;
  const countdownRemainingSec = Math.max(0, Math.ceil((startedAtMs - effectiveNowMs) / 1000));
  const isCountingDown =
    !alreadySubmitted &&
    (session.quizState === 'countdown' || (startedAtMs > effectiveNowMs && session.quizState === 'open'));
  const elapsedSec = Math.max(0, (effectiveNowMs - startedAtMs) / 1000);
  const remainingSec = Math.max(0, Math.ceil(question.durationSeconds - elapsedSec));
  const timerRatio = Math.max(
    0,
    Math.min(1, (question.durationSeconds - elapsedSec) / question.durationSeconds)
  );

  const isClosed =
    !alreadySubmitted &&
    (session.quizState === 'closed' || (!isCountingDown && remainingSec <= 0));

  const handleSubmit = async (answerToSend: string) => {
    const trimmed = answerToSend.trim();
    if (!trimmed || alreadySubmitted || submitting || isClosed) return;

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

      if (isPreviewMode && previewQuestionMeta) {
        const responseMs = Math.max(0, Date.now() - startedAtMs);
        const graded = gradeQuizSubmission({
          questionType: question.type,
          submittedAnswer: trimmed,
          correctAnswer: previewQuestionMeta.correctAnswer,
          basePoints: question.basePoints,
          maxSpeedBonus: question.maxSpeedBonus,
          speedFormula: question.speedFormula,
          durationSeconds: question.durationSeconds,
          responseMs,
        });

        onPreviewAnswerRecorded?.({
          id: `${question.id}__${participant.id}`,
          eventId,
          quizId: question.quizId,
          questionId: question.id,
          participantId: participant.id,
          participantName: participant.fullName,
          answer: trimmed,
          isCorrect: graded.isCorrect,
          basePoints: graded.basePoints,
          speedBonus: graded.speedBonus,
          totalPoints: graded.totalPoints,
          responseMs,
          verificationSig: `preview_${Date.now()}`,
          correctAnswer: previewQuestionMeta.correctAnswer,
          explanation: previewQuestionMeta.explanation,
        });

        outcome = {
          submittedAnswer: trimmed,
          isCorrect: graded.isCorrect,
          basePoints: graded.basePoints,
          speedBonus: graded.speedBonus,
          totalPoints: graded.totalPoints,
          explanation: previewQuestionMeta.explanation,
          correctAnswer: previewQuestionMeta.correctAnswer,
        };
      } else {
        const serverResult = await submitQuizAnswerServer({
          eventId,
          quizId: question.quizId,
          questionId: question.id,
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
      setLocalResult(outcome);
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
          'Jawaban Anda telah tercatat. Lihat pembahasan dan kunci jawaban di layar.'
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

  if (isCountingDown && countdownRemainingSec > 0) {
    return (
      <div className="bg-violet-950 text-white rounded-2xl p-12 text-center border border-violet-800">
        <div className="text-sm font-medium text-violet-200 mb-3">Bersiaplah! Kuis Dimulai Dalam</div>
        <div className="text-6xl font-extrabold font-mono-nums text-amber-400">
          {countdownRemainingSec}
        </div>
        <p className="text-sm text-violet-200 mt-4">
          Jawab dengan cepat dan tepat untuk meraih bonus kecepatan hingga +{question.maxSpeedBonus} poin.
        </p>
      </div>
    );
  }

  const displayOutcome = localResult
    ? localResult
    : existingAnswer
    ? {
        submittedAnswer: existingAnswer.answer,
        isCorrect: existingAnswer.isCorrect,
        basePoints: existingAnswer.basePoints,
        speedBonus: existingAnswer.speedBonus,
        totalPoints: existingAnswer.totalPoints,
        explanation: existingAnswer.explanation || previewQuestionMeta?.explanation || '',
        correctAnswer: existingAnswer.correctAnswer || previewQuestionMeta?.correctAnswer || '',
      }
    : null;

  const optionList =
    question.type === 'true_false' && question.options.length === 0
      ? ['Benar', 'Salah']
      : question.options;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Timer Bar */}
      <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <span>Pertanyaan {question.orderIndex + 1}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Poin Dasar {question.basePoints} + Bonus hingga {question.maxSpeedBonus}
          </span>
        </div>
        <div
          className={`inline-flex items-center gap-1.5 text-sm font-bold font-mono-nums ${
            alreadySubmitted
              ? 'text-emerald-700'
              : remainingSec <= 5
              ? 'text-rose-600'
              : 'text-violet-700'
          }`}
        >
          {alreadySubmitted ? (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>Selesai Dijawab</span>
            </>
          ) : (
            <>
              <Clock className="w-4 h-4" />
              <span>{isClosed ? 'Waktu Habis' : `${remainingSec} dtk`}</span>
            </>
          )}
        </div>
      </div>

      {/* Progress Strip */}
      <div className="h-1.5 bg-slate-100 w-full">
        <div
          className={`h-full transition-all duration-200 ${
            alreadySubmitted
              ? 'bg-emerald-500'
              : remainingSec <= 5
              ? 'bg-rose-500'
              : 'bg-violet-600'
          }`}
          style={{ width: `${isClosed ? 0 : timerRatio * 100}%` }}
        />
      </div>

      <div className="p-6 sm:p-8">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug text-balance">
          {question.prompt}
        </h2>

        {sanitizeMediaUrl(question.imageUrl) && (
          <div className="mt-4 rounded-xl overflow-hidden border border-slate-200 max-w-md">
            <img
              src={sanitizeMediaUrl(question.imageUrl)}
              alt="Ilustrasi soal"
              referrerPolicy="no-referrer"
              className="w-full h-48 object-cover"
            />
          </div>
        )}

        {/* Answer Input Area */}
        {!displayOutcome && (
          <div className="mt-6">
            {question.type === 'short_answer' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSubmit(shortAnswerText);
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
                  disabled={submitting || isClosed}
                  placeholder="Ketik jawaban singkat Anda..."
                  className="flex-1 px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
                <button
                  type="submit"
                  disabled={submitting || isClosed || !shortAnswerText.trim()}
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
                      disabled={submitting || isClosed}
                      onClick={() => {
                        setSelectedOption(opt);
                        handleSubmit(opt);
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

            {isClosed && !alreadySubmitted && (
              <p className="mt-4 text-sm font-medium text-rose-600">
                Waktu menjawab telah berakhir untuk soal ini.
              </p>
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

            {/* Options review with Participant Answer & Correct Answer highlights for Multiple Choice / True-False */}
            {question.type !== 'short_answer' && optionList.length > 0 && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {optionList.map((opt, idx) => {
                  const labelPrefix = String.fromCharCode(65 + idx);
                  const isParticipantChoice = isAnswerMatch(
                    question.type,
                    opt,
                    displayOutcome.submittedAnswer
                  );
                  const isCorrectChoice = Boolean(
                    displayOutcome.correctAnswer &&
                      isAnswerMatch(question.type, opt, displayOutcome.correctAnswer)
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
                      key={`${question.id}-review-${idx}`}
                      className={`p-3 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2 ${cardStyle}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {question.type === 'multiple_choice' && (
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
      </div>
    </div>
  );
}
