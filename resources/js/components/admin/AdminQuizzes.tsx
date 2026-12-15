import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Pencil,
  X,
  AlertCircle,
} from 'lucide-react';
import type {
  AdminRole,
  QuestionType,
  QuizDurationMode,
  QuizQuestion,
  QuizQuestionKey,
  QuizSet,
  SpeedFormula,
  TrainingEvent,
} from '../../shared/types';
import { canManageEventResources } from '../../shared/adminAuth';
import { isAnswerMatch } from '../../shared/quizScoring';
import {
  createQuizSet,
  deleteQuizQuestion,
  saveQuizQuestion,
  updateQuizSet,
} from '../../lib/firestoreService';
import { useFeedback } from '../ui/FeedbackProvider';

interface AdminQuizzesProps {
  event: TrainingEvent | null;
  quizzes: QuizSet[];
  questions: QuizQuestion[];
  questionKeys: Record<string, QuizQuestionKey>;
  adminRole?: AdminRole | null;
  currentUserUid?: string;
}

const DEFAULT_MC_OPTIONS = ['', '', '', ''];

function getOptionLetter(idx: number): string {
  return String.fromCharCode(65 + idx);
}

function getQuestionTypeLabel(type: QuestionType): string {
  if (type === 'true_false') return 'Benar / Salah';
  if (type === 'short_answer') return 'Jawaban Singkat';
  return 'Pilihan Ganda';
}

export function AdminQuizzes({
  event,
  quizzes,
  questions,
  questionKeys,
  adminRole = null,
  currentUserUid,
}: AdminQuizzesProps) {
  const canManage = canManageEventResources(adminRole, event?.ownerUid, currentUserUid);
  const formRef = useRef<HTMLFormElement | null>(null);

  const [quizTitle, setQuizTitle] = useState('');
  const [quizFormula, setQuizFormula] = useState<SpeedFormula>('linear');
  const [quizDurationMode, setQuizDurationMode] = useState<QuizDurationMode>('per_question');
  const [quizSessionDurationSec, setQuizSessionDurationSec] = useState(300);
  const [selectedQuizId, setSelectedQuizId] = useState<string>('');
  const [editSessionDurationInput, setEditSessionDurationInput] = useState<number>(300);

  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qType, setQType] = useState<QuestionType>('multiple_choice');
  const [prompt, setPrompt] = useState('');
  const [mcOptions, setMcOptions] = useState<string[]>(DEFAULT_MC_OPTIONS);
  const [correctOptionIdx, setCorrectOptionIdx] = useState<number>(0);
  const [tfCorrect, setTfCorrect] = useState<'Benar' | 'Salah'>('Benar');
  const [shortAnswerKey, setShortAnswerKey] = useState('');
  const [explanation, setExplanation] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [durationSeconds, setDurationSeconds] = useState(20);
  const [basePoints, setBasePoints] = useState(100);
  const [maxSpeedBonus, setMaxSpeedBonus] = useState(50);
  const { notifySuccess, notifyError, confirm } = useFeedback();
  const [saving, setSaving] = useState(false);

  const activeQuiz = useMemo(
    () => quizzes.find((q) => q.id === selectedQuizId) ?? quizzes[0] ?? null,
    [quizzes, selectedQuizId]
  );

  React.useEffect(() => {
    if (activeQuiz) {
      setEditSessionDurationInput(activeQuiz.sessionDurationSeconds ?? 300);
    }
  }, [activeQuiz?.id, activeQuiz?.sessionDurationSeconds]);
  const quizQuestions = useMemo(
    () => (activeQuiz ? questions.filter((q) => q.quizId === activeQuiz.id) : []),
    [activeQuiz, questions]
  );

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih kegiatan terlebih dahulu untuk membuat kuis dan soal.
      </div>
    );
  }

  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setQType('multiple_choice');
    setPrompt('');
    setMcOptions(DEFAULT_MC_OPTIONS);
    setCorrectOptionIdx(0);
    setTfCorrect('Benar');
    setShortAnswerKey('');
    setExplanation('');
    setImageUrl('');
    setDurationSeconds(20);
    setBasePoints(100);
    setMaxSpeedBonus(50);
  };

  const handleStartEdit = (q: QuizQuestion) => {
    const keyDoc = questionKeys[q.id];
    const savedCorrect = keyDoc?.correctAnswer ?? '';

    setEditingQuestionId(q.id);
    setQType(q.type);
    setPrompt(q.prompt);
    setExplanation(keyDoc?.explanation ?? '');
    setImageUrl(q.imageUrl ?? '');
    setDurationSeconds(q.durationSeconds);
    setBasePoints(q.basePoints);
    setMaxSpeedBonus(q.maxSpeedBonus);

    if (q.type === 'multiple_choice') {
      const opts = q.options.length >= 2 ? [...q.options] : ['', ''];
      setMcOptions(opts);
      const matchedIdx = opts.findIndex((opt) =>
        isAnswerMatch('multiple_choice', opt, savedCorrect)
      );
      setCorrectOptionIdx(matchedIdx >= 0 ? matchedIdx : 0);
      setTfCorrect('Benar');
      setShortAnswerKey('');
    } else if (q.type === 'true_false') {
      setTfCorrect(isAnswerMatch('true_false', savedCorrect, 'Salah') ? 'Salah' : 'Benar');
      setMcOptions(DEFAULT_MC_OPTIONS);
      setCorrectOptionIdx(0);
      setShortAnswerKey('');
    } else {
      setShortAnswerKey(savedCorrect);
      setMcOptions(DEFAULT_MC_OPTIONS);
      setCorrectOptionIdx(0);
      setTfCorrect('Benar');
    }

    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOptionChange = (index: number, value: string) => {
    setMcOptions((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const handleAddOptionRow = () => {
    setMcOptions((prev) => [...prev, '']);
  };

  const handleRemoveOptionRow = (index: number) => {
    if (mcOptions.length <= 2) return;
    setMcOptions((prev) => prev.filter((_, i) => i !== index));
    if (correctOptionIdx === index) {
      setCorrectOptionIdx(0);
    } else if (correctOptionIdx > index) {
      setCorrectOptionIdx((prev) => prev - 1);
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quizTitle.trim().length < 2) {
      notifyError('Judul Paket Wajib Diisi', 'Masukkan nama paket kuis minimal 2 karakter.');
      return;
    }
    setSaving(true);
    try {
      const id = await createQuizSet({
        eventId: event.id,
        title: quizTitle.trim(),
        speedFormula: quizFormula,
        durationMode: quizDurationMode,
        sessionDurationSeconds:
          quizDurationMode === 'per_session'
            ? Math.max(10, Math.min(7200, quizSessionDurationSec || 300))
            : 300,
      });
      setSelectedQuizId(id);
      setQuizTitle('');
      resetQuestionForm();
      notifySuccess('Paket Kuis Dibuat', 'Paket kuis baru berhasil dibuat dan siap diisi soal.');
    } catch (err) {
      notifyError(
        'Gagal Membuat Paket Kuis',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat paket kuis.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateActiveQuizDuration = async (
    nextMode: QuizDurationMode,
    nextSessionSec?: number
  ) => {
    if (!activeQuiz || !canManage) return;
    try {
      await updateQuizSet(activeQuiz.id, event.id, {
        durationMode: nextMode,
        sessionDurationSeconds:
          nextSessionSec !== undefined
            ? Math.max(10, Math.min(7200, nextSessionSec))
            : activeQuiz.sessionDurationSeconds ?? 300,
      });
      notifySuccess(
        'Pengaturan Durasi Disimpan',
        nextMode === 'per_session'
          ? `Durasi seluruh sesi diatur ke ${nextSessionSec ?? activeQuiz.sessionDurationSeconds ?? 300} detik.`
          : 'Kuis kini menggunakan durasi masing-masing per soal.'
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Pengaturan Durasi',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz || prompt.trim().length < 2) {
      notifyError('Pertanyaan Belum Diisi', 'Teks pertanyaan wajib diisi minimal 2 karakter.');
      return;
    }

    let finalOptions: string[] = [];
    let finalCorrectAnswer = '';

    if (qType === 'multiple_choice') {
      const indexedNonEmpty = mcOptions
        .map((opt, idx) => ({ text: opt.trim(), idx }))
        .filter((item) => item.text.length > 0);

      if (indexedNonEmpty.length < 2) {
        notifyError(
          'Pilihan Jawaban Kurang',
          'Isi minimal 2 pilihan jawaban untuk soal Pilihan Ganda.'
        );
        return;
      }

      const selectedEntry = indexedNonEmpty.find((item) => item.idx === correctOptionIdx);
      if (!selectedEntry) {
        notifyError(
          'Jawaban Benar Belum Dipilih',
          'Aktifkan toggle jawaban benar pada pilihan yang sudah terisi.'
        );
        return;
      }

      finalOptions = indexedNonEmpty.map((item) => item.text);
      finalCorrectAnswer = selectedEntry.text;
    } else if (qType === 'true_false') {
      finalOptions = ['Benar', 'Salah'];
      finalCorrectAnswer = tfCorrect;
    } else {
      if (!shortAnswerKey.trim()) {
        notifyError('Kunci Jawaban Wajib Diisi', 'Masukkan kunci jawaban untuk soal jawaban singkat.');
        return;
      }
      finalOptions = [];
      finalCorrectAnswer = shortAnswerKey.trim();
    }

    const editingTarget = editingQuestionId
      ? quizQuestions.find((q) => q.id === editingQuestionId)
      : null;

    setSaving(true);
    try {
      await saveQuizQuestion(
        {
          eventId: event.id,
          quizId: activeQuiz.id,
          orderIndex: editingTarget ? editingTarget.orderIndex : quizQuestions.length,
          type: qType,
          prompt: prompt.trim(),
          options: finalOptions,
          imageUrl: imageUrl.trim() || undefined,
          durationSeconds,
          basePoints,
          maxSpeedBonus,
          speedFormula: activeQuiz.speedFormula,
        },
        finalCorrectAnswer,
        explanation.trim() || 'Pembahasan belum ditambahkan.',
        editingQuestionId ?? undefined
      );

      const wasEditing = Boolean(editingQuestionId);
      resetQuestionForm();
      notifySuccess(
        wasEditing ? 'Soal Kuis Diperbarui' : 'Soal Kuis Disimpan',
        wasEditing
          ? 'Perubahan soal dan kunci jawaban berhasil disimpan.'
          : 'Soal kuis baru beserta kunci jawabannya berhasil disimpan.'
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Soal',
        err instanceof Error ? err.message : 'Tidak dapat menyimpan soal kuis.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQuestion = async (question: QuizQuestion) => {
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus Soal Kuis?',
      message: `Soal "${question.prompt.slice(0, 90)}${question.prompt.length > 90 ? '...' : ''}" akan dihapus dari paket kuis ini.`,
      confirmLabel: 'Ya, Hapus Soal',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    try {
      await deleteQuizQuestion(question.id);
      if (editingQuestionId === question.id) {
        resetQuestionForm();
      }
      notifySuccess('Soal Dihapus', 'Soal kuis berhasil dihapus.');
    } catch (err) {
      notifyError(
        'Gagal Menghapus Soal',
        err instanceof Error ? err.message : 'Tidak dapat menghapus soal kuis.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manajemen Kuis</h1>
        <p className="text-sm text-slate-600 mt-1">
          Buat dan ubah soal pilihan ganda, benar/salah, dan jawaban singkat dengan penentuan kunci jawaban yang praktis.
        </p>
      </div>

      {/* Create Quiz Set */}
      {canManage && (
        <form
          onSubmit={handleCreateQuiz}
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-3 items-end">
            <div
              className={`sm:col-span-2 min-w-0 ${
                quizDurationMode === 'per_session' ? 'xl:col-span-4' : 'xl:col-span-5'
              }`}
            >
              <label htmlFor="quiz-set-title" className="block text-xs font-semibold text-slate-700 mb-1">
                Buat Paket Kuis Baru
              </label>
              <input
                id="quiz-set-title"
                type="text"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                placeholder="Contoh: Kuis Sesi Pagi — Pedagogi Digital"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="xl:col-span-2 min-w-0">
              <label htmlFor="quiz-formula" className="block text-xs font-semibold text-slate-700 mb-1">
                Rumus Bonus Kecepatan
              </label>
              <select
                id="quiz-formula"
                value={quizFormula}
                onChange={(e) => setQuizFormula(e.target.value as SpeedFormula)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="linear">Linear (Proporsional)</option>
                <option value="tiered">Bertingkat (Cepat/Sedang/Lambat)</option>
                <option value="exponential">Eksponensial (Fokus Tercepat)</option>
              </select>
            </div>
            <div className="xl:col-span-2 min-w-0">
              <label htmlFor="quiz-duration-mode" className="block text-xs font-semibold text-slate-700 mb-1">
                Mode Durasi Kuis
              </label>
              <select
                id="quiz-duration-mode"
                value={quizDurationMode}
                onChange={(e) => setQuizDurationMode(e.target.value as QuizDurationMode)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="per_question">Per Soal</option>
                <option value="per_session">Seluruh Sesi</option>
              </select>
            </div>
            {quizDurationMode === 'per_session' && (
              <div className="xl:col-span-2 min-w-0">
                <label htmlFor="quiz-session-sec" className="block text-xs font-semibold text-slate-700 mb-1">
                  Durasi Sesi (detik)
                </label>
                <input
                  id="quiz-session-sec"
                  type="number"
                  min={10}
                  max={7200}
                  value={quizSessionDurationSec}
                  onChange={(e) => setQuizSessionDurationSec(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-nums"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={saving || !quizTitle.trim()}
              className={`sm:col-span-2 ${
                quizDurationMode === 'per_session' ? 'xl:col-span-2' : 'xl:col-span-3'
              } w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-50 whitespace-nowrap`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              Buat Kuis
            </button>
          </div>
          {quizDurationMode === 'per_session' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>Preset durasi sesi:</span>
              {[
                { label: '1 mnt', sec: 60 },
                { label: '3 mnt', sec: 180 },
                { label: '5 mnt', sec: 300 },
                { label: '10 mnt', sec: 600 },
                { label: '15 mnt', sec: 900 },
              ].map((preset) => (
                <button
                  key={preset.sec}
                  type="button"
                  onClick={() => setQuizSessionDurationSec(preset.sec)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                    quizSessionDurationSec === preset.sec
                      ? 'bg-violet-50 border-violet-300 text-violet-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <span className="font-mono-nums text-slate-500">
                ({Math.floor((quizSessionDurationSec || 0) / 60)} mnt {(quizSessionDurationSec || 0) % 60} dtk)
              </span>
            </div>
          )}
        </form>
      )}

      {quizzes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {quizzes.map((qz) => (
            <button
              key={qz.id}
              type="button"
              onClick={() => {
                setSelectedQuizId(qz.id);
                resetQuestionForm();
              }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors text-left break-words max-w-full ${
                activeQuiz?.id === qz.id
                  ? 'bg-violet-700 text-white border-violet-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {qz.title} ({qz.durationMode === 'per_session' ? `${qz.sessionDurationSeconds ?? 300} dtk/sesi` : 'per soal'})
            </button>
          ))}
        </div>
      )}

      {activeQuiz && canManage && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-slate-900">
              Pengaturan Durasi Paket: “{activeQuiz.title}”
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Pilih apakah batas waktu dihitung terpisah per soal atau satu durasi untuk seluruh sesi kuis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50">
              <button
                type="button"
                onClick={() => void handleUpdateActiveQuizDuration('per_question')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  (activeQuiz.durationMode || 'per_question') === 'per_question'
                    ? 'bg-violet-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Per Soal
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleUpdateActiveQuizDuration(
                    'per_session',
                    activeQuiz.sessionDurationSeconds ?? 300
                  )
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeQuiz.durationMode === 'per_session'
                    ? 'bg-violet-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Seluruh Sesi
              </button>
            </div>
            {activeQuiz.durationMode === 'per_session' && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={10}
                  max={7200}
                  aria-label="Durasi seluruh sesi dalam detik"
                  value={editSessionDurationInput}
                  onChange={(e) => setEditSessionDurationInput(Number(e.target.value))}
                  className="w-24 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-mono-nums"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateActiveQuizDuration('per_session', editSessionDurationInput)
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  Terapkan
                </button>
                {[60, 180, 300, 600].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      setEditSessionDurationInput(sec);
                      void handleUpdateActiveQuizDuration('per_session', sec);
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                      editSessionDurationInput === sec
                        ? 'bg-violet-50 border-violet-300 text-violet-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {sec / 60}m
                  </button>
                ))}
                <span className="text-xs text-slate-600">
                  ({Math.floor((editSessionDurationInput || 0) / 60)} mnt{' '}
                  {(editSessionDurationInput || 0) % 60} dtk)
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {activeQuiz && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question Builder / Editor */}
          {canManage && (
            <form
              ref={formRef}
              onSubmit={handleSaveQuestion}
              className={`lg:col-span-6 min-w-0 bg-white border rounded-2xl p-4 sm:p-6 space-y-4 ${
                editingQuestionId ? 'border-violet-400 ring-2 ring-violet-100' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  {editingQuestionId
                    ? `Edit Soal di “${activeQuiz.title}”`
                    : `Tambah Soal ke “${activeQuiz.title}”`}
                </h2>
                {editingQuestionId && (
                  <button
                    type="button"
                    onClick={resetQuestionForm}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    Batal Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="q-type" className="block text-xs font-semibold text-slate-700 mb-1">
                    Jenis Soal
                  </label>
                  <select
                    id="q-type"
                    value={qType}
                    onChange={(e) => {
                      const t = e.target.value as QuestionType;
                      setQType(t);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="multiple_choice">Pilihan Ganda</option>
                    <option value="true_false">Benar / Salah</option>
                    <option value="short_answer">Jawaban Singkat</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="q-dur" className="block text-xs font-semibold text-slate-700 mb-1">
                    Durasi Soal (detik)
                  </label>
                  <input
                    id="q-dur"
                    type="number"
                    min={5}
                    max={600}
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-nums"
                  />
                  {activeQuiz.durationMode === 'per_session' && (
                    <p className="mt-1 text-[11px] text-amber-700">
                      Mode Seluruh Sesi aktif ({activeQuiz.sessionDurationSeconds ?? 300} dtk total).
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="q-prompt" className="block text-xs font-semibold text-slate-700 mb-1">
                  Pertanyaan
                </label>
                <textarea
                  id="q-prompt"
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Tuliskan pertanyaan kuis..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {/* Dynamic Answer Config by Question Type */}
              {qType === 'multiple_choice' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Pilihan Jawaban (aktifkan toggle untuk jawaban yang benar)
                    </span>
                    <button
                      type="button"
                      onClick={handleAddOptionRow}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-50 border border-violet-200 text-xs font-semibold text-violet-700 hover:bg-violet-100 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Pilihan
                    </button>
                  </div>

                  <div className="space-y-2">
                    {mcOptions.map((opt, idx) => {
                      const isCorrect = correctOptionIdx === idx;
                      const letter = getOptionLetter(idx);
                      return (
                        <div
                          key={idx}
                          className={`flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-xl border transition-colors ${
                            isCorrect
                              ? 'bg-emerald-50/70 border-emerald-300'
                              : 'bg-slate-50/50 border-slate-200'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg font-mono-nums font-bold text-xs flex items-center justify-center shrink-0 ${
                              isCorrect
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {letter}
                          </span>

                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => handleOptionChange(idx, e.target.value)}
                            placeholder={`Tulis pilihan ${letter}...`}
                            aria-label={`Pilihan ${letter}`}
                            className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                          />

                          {/* Toggle Correct Answer */}
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isCorrect}
                            aria-label={`Tandai pilihan ${letter} sebagai jawaban benar`}
                            onClick={() => setCorrectOptionIdx(idx)}
                            className="inline-flex items-center gap-1.5 shrink-0 px-2 py-1 rounded-lg hover:bg-white/70 transition-colors"
                            title="Tandai sebagai jawaban benar"
                          >
                            <span
                              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                                isCorrect ? 'bg-emerald-600' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                  isCorrect ? 'translate-x-4.5' : 'translate-x-1'
                                }`}
                              />
                            </span>
                            <span
                              className={`text-[11px] font-semibold ${
                                isCorrect ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {isCorrect ? 'Benar' : 'Pilih'}
                            </span>
                          </button>

                          {mcOptions.length > 2 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveOptionRow(idx)}
                              aria-label={`Hapus pilihan ${letter}`}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {qType === 'true_false' && (
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-700">
                    Pilih Jawaban Benar (aktifkan toggle pada pilihan yang tepat)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(['Benar', 'Salah'] as const).map((choice) => {
                      const isCorrect = tfCorrect === choice;
                      return (
                        <div
                          key={choice}
                          onClick={() => setTfCorrect(choice)}
                          className={`cursor-pointer flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                            isCorrect
                              ? 'bg-emerald-50 border-emerald-300'
                              : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span className="text-sm font-bold text-slate-900">{choice}</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isCorrect}
                            aria-label={`Pilih ${choice} sebagai jawaban benar`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setTfCorrect(choice);
                            }}
                            className="inline-flex items-center gap-1.5 shrink-0"
                          >
                            <span
                              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                                isCorrect ? 'bg-emerald-600' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                  isCorrect ? 'translate-x-4.5' : 'translate-x-1'
                                }`}
                              />
                            </span>
                            <span
                              className={`text-[11px] font-semibold ${
                                isCorrect ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {isCorrect ? 'Benar' : 'Pilih'}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {qType === 'short_answer' && (
                <div>
                  <label htmlFor="q-short-key" className="block text-xs font-semibold text-slate-700 mb-1">
                    Kunci Jawaban Singkat
                  </label>
                  <input
                    id="q-short-key"
                    type="text"
                    value={shortAnswerKey}
                    onChange={(e) => setShortAnswerKey(e.target.value)}
                    placeholder="Contoh: Kurikulum Merdeka"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Selama kalimat jawaban peserta sama, perbedaan huruf besar dan huruf kecil tetap dianggap benar.
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="q-img" className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Gambar Pendukung (Opsional)
                </label>
                <input
                  id="q-img"
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... atau /images/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="q-base" className="block text-xs font-semibold text-slate-700 mb-1">
                    Poin Dasar Benar
                  </label>
                  <input
                    id="q-base"
                    type="number"
                    min={10}
                    max={500}
                    value={basePoints}
                    onChange={(e) => setBasePoints(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label htmlFor="q-bonus" className="block text-xs font-semibold text-slate-700 mb-1">
                    Maks Bonus Kecepatan
                  </label>
                  <input
                    id="q-bonus"
                    type="number"
                    min={0}
                    max={200}
                    value={maxSpeedBonus}
                    onChange={(e) => setMaxSpeedBonus(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="q-exp" className="block text-xs font-semibold text-slate-700 mb-1">
                  Penjelasan Jawaban (Muncul setelah soal ditutup)
                </label>
                <textarea
                  id="q-exp"
                  rows={2}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Mengapa jawaban tersebut benar..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {editingQuestionId ? 'Simpan Perubahan Soal' : 'Simpan Soal Kuis'}
                </button>
                {editingQuestionId && (
                  <button
                    type="button"
                    onClick={resetQuestionForm}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          )}

          {/* Saved Questions List */}
          <div className={`${canManage ? 'lg:col-span-6' : 'lg:col-span-12'} min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3`}>
            <h2 className="text-base font-bold text-slate-900">
              Daftar Soal ({quizQuestions.length})
            </h2>
            {quizQuestions.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Belum ada soal di paket kuis ini.
              </p>
            ) : (
              quizQuestions.map((q, idx) => {
                const keyDoc = questionKeys[q.id];
                const isEditingThis = editingQuestionId === q.id;
                const displayOptions =
                  q.type === 'true_false'
                    ? ['Benar', 'Salah']
                    : q.type === 'multiple_choice'
                    ? q.options
                    : [];

                return (
                  <div
                    key={q.id}
                    className={`p-4 rounded-xl border space-y-2.5 transition-colors ${
                      isEditingThis
                        ? 'border-violet-400 bg-violet-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
                        <span className="font-bold text-slate-700">Soal {idx + 1}</span>
                        <span aria-hidden="true">·</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                          {getQuestionTypeLabel(q.type)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.durationSeconds} dtk</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.basePoints}+{q.maxSpeedBonus} poin</span>
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(q)}
                            aria-label={`Edit soal ${idx + 1}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-violet-700 hover:bg-violet-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteQuestion(q)}
                            aria-label={`Hapus soal ${idx + 1}`}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="text-sm font-bold text-slate-900 break-words">{q.prompt}</div>

                    {displayOptions.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                        {displayOptions.map((opt, optIdx) => {
                          const isCorrectOpt = Boolean(
                            keyDoc && isAnswerMatch(q.type, opt, keyDoc.correctAnswer)
                          );
                          return (
                            <div
                              key={`${q.id}-${optIdx}`}
                              className={`min-w-0 px-2.5 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                                isCorrectOpt
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                              }`}
                            >
                              <span className="min-w-0 truncate">
                                {q.type === 'multiple_choice' ? `${getOptionLetter(optIdx)}. ` : ''}
                                {opt}
                              </span>
                              {isCorrectOpt && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'short_answer' && keyDoc && (
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="min-w-0 break-words">Kunci Jawaban: {keyDoc.correctAnswer}</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
