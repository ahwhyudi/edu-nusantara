import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Send, Sparkles, XCircle, HelpCircle } from 'lucide-react';
import type { LiveSession, Participant, QuizAnswer, QuizQuestion } from '../shared/types';
import { submitQuizAnswerServer } from '../lib/firestoreService';
import { gradeQuizSubmission } from '../shared/quizScoring';
import { audioEngine } from '../lib/audioEngine';
import { sanitizeMediaUrl } from '../lib/urlSafety';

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
  const [selectedOption, setSelectedOption] = useState('');
  const [shortAnswerText, setShortAnswerText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localResult, setLocalResult] = useState<{
    isCorrect: boolean;
    basePoints: number;
    speedBonus: number;
    totalPoints: number;
    explanation: string;
    correctAnswer: string;
  } | null>(null);

  useEffect(() => {
    setSelectedOption('');
    setShortAnswerText('');
    setErrorMsg('');
    setLocalResult(null);
  }, [question?.id]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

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
  const countdownRemainingSec = Math.max(0, Math.ceil((startedAtMs - nowMs) / 1000));
  const isCountingDown = session.quizState === 'countdown' || (startedAtMs > nowMs && session.quizState === 'open');
  const elapsedSec = Math.max(0, (nowMs - startedAtMs) / 1000);
  const remainingSec = Math.max(0, Math.ceil(question.durationSeconds - elapsedSec));
  const timerRatio = Math.max(0, Math.min(1, (question.durationSeconds - elapsedSec) / question.durationSeconds));

  const alreadySubmitted = Boolean(existingAnswer || localResult);
  const isClosed = session.quizState === 'closed' || (!isCountingDown && remainingSec <= 0);

  const handleSubmit = async (answerToSend: string) => {
    const trimmed = answerToSend.trim();
    if (!trimmed || alreadySubmitted || submitting || isClosed) return;

    setSubmitting(true);
    setErrorMsg('');

    try {
      let outcome: {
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
        });

        outcome = {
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
          isCorrect: serverResult.isCorrect,
          basePoints: serverResult.basePoints,
          speedBonus: serverResult.speedBonus,
          totalPoints: serverResult.totalPoints,
          explanation: serverResult.explanation,
          correctAnswer: serverResult.correctAnswer ?? '',
        };
      }

      setLocalResult(outcome);
      audioEngine.playSfx(outcome.isCorrect ? 'correct' : 'wrong');
      onHostReaction?.(outcome.isCorrect);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim jawaban.');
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
        isCorrect: existingAnswer.isCorrect,
        basePoints: existingAnswer.basePoints,
        speedBonus: existingAnswer.speedBonus,
        totalPoints: existingAnswer.totalPoints,
        explanation: previewQuestionMeta?.explanation || '',
        correctAnswer: previewQuestionMeta?.correctAnswer || '',
      }
    : null;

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
            remainingSec <= 5 && !alreadySubmitted ? 'text-rose-600' : 'text-violet-700'
          }`}
        >
          <Clock className="w-4 h-4" />
          {isClosed ? 'Waktu Habis' : `${remainingSec} dtk`}
        </div>
      </div>

      {/* Progress Strip */}
      <div className="h-1.5 bg-slate-100 w-full">
        <div
          className={`h-full transition-all duration-200 ${
            remainingSec <= 5 ? 'bg-rose-500' : 'bg-violet-600'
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
                {question.options.map((opt, idx) => {
                  const labelPrefix = ['A', 'B', 'C', 'D', 'E', 'F'][idx] ?? String(idx + 1);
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

            {(displayOutcome.explanation || session.quizState === 'closed') && (
              <div className="mt-4 pt-4 border-t border-slate-200/70 text-sm text-slate-800">
                {displayOutcome.correctAnswer && (
                  <p className="font-semibold mb-1">
                    Kunci Jawaban: {displayOutcome.correctAnswer}
                  </p>
                )}
                {displayOutcome.explanation && <p>{displayOutcome.explanation}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
