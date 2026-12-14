import React, { useState } from 'react';
import { Plus, Trash2, Save, CheckCircle2 } from 'lucide-react';
import type {
  AdminRole,
  QuestionType,
  QuizQuestion,
  QuizQuestionKey,
  QuizSet,
  SpeedFormula,
  TrainingEvent,
} from '../../shared/types';
import { canManageEventResources } from '../../shared/adminAuth';
import {
  createQuizSet,
  deleteQuizQuestion,
  saveQuizQuestion,
} from '../../lib/firestoreService';

interface AdminQuizzesProps {
  event: TrainingEvent | null;
  quizzes: QuizSet[];
  questions: QuizQuestion[];
  questionKeys: Record<string, QuizQuestionKey>;
  adminRole?: AdminRole | null;
  currentUserUid?: string;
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
  const [quizTitle, setQuizTitle] = useState('');
  const [quizFormula, setQuizFormula] = useState<SpeedFormula>('linear');
  const [selectedQuizId, setSelectedQuizId] = useState<string>('');

  const [qType, setQType] = useState<QuestionType>('multiple_choice');
  const [prompt, setPrompt] = useState('');
  const [optionsText, setOptionsText] = useState('Pilihan A\nPilihan B\nPilihan C\nPilihan D');
  const [correctAnswer, setCorrectAnswer] = useState('');
  const [explanation, setExplanation] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [durationSeconds, setDurationSeconds] = useState(20);
  const [basePoints, setBasePoints] = useState(100);
  const [maxSpeedBonus, setMaxSpeedBonus] = useState(50);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih kegiatan terlebih dahulu untuk membuat kuis dan soal.
      </div>
    );
  }

  const activeQuiz = quizzes.find((q) => q.id === selectedQuizId) ?? quizzes[0] ?? null;
  const quizQuestions = activeQuiz
    ? questions.filter((q) => q.quizId === activeQuiz.id)
    : [];

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quizTitle.trim().length < 2) return;
    setSaving(true);
    try {
      const id = await createQuizSet({
        eventId: event.id,
        title: quizTitle.trim(),
        speedFormula: quizFormula,
      });
      setSelectedQuizId(id);
      setQuizTitle('');
      setNotice('Paket kuis baru berhasil dibuat.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz || prompt.trim().length < 2 || !correctAnswer.trim()) {
      setNotice('Pertanyaan dan kunci jawaban wajib diisi.');
      return;
    }

    const opts =
      qType === 'true_false'
        ? ['Benar', 'Salah']
        : qType === 'short_answer'
        ? []
        : optionsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 6);

    setSaving(true);
    try {
      await saveQuizQuestion(
        {
          eventId: event.id,
          quizId: activeQuiz.id,
          orderIndex: quizQuestions.length,
          type: qType,
          prompt: prompt.trim(),
          options: opts,
          imageUrl: imageUrl.trim() || undefined,
          durationSeconds,
          basePoints,
          maxSpeedBonus,
          speedFormula: activeQuiz.speedFormula,
        },
        correctAnswer.trim(),
        explanation.trim() || 'Pembahasan belum ditambahkan.'
      );
      setPrompt('');
      setCorrectAnswer('');
      setExplanation('');
      setImageUrl('');
      setNotice('Soal kuis dan kunci jawaban (terisolasi aman) berhasil disimpan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manajemen Kuis</h1>
        <p className="text-sm text-slate-600 mt-1">
          Buat soal pilihan ganda, benar/salah, dan jawaban singkat dengan bonus kecepatan tervalidasi server.
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {notice}
        </div>
      )}

      {/* Create Quiz Set */}
      {canManage && (
        <form
          onSubmit={handleCreateQuiz}
          className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
        >
          <div className="flex-1">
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
          <div className="sm:w-52">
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
          <button
            type="submit"
            disabled={saving || !quizTitle.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Buat Kuis
          </button>
        </form>
      )}

      {quizzes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {quizzes.map((qz) => (
            <button
              key={qz.id}
              type="button"
              onClick={() => setSelectedQuizId(qz.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                activeQuiz?.id === qz.id
                  ? 'bg-violet-700 text-white border-violet-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {qz.title} ({qz.speedFormula})
            </button>
          ))}
        </div>
      )}

      {activeQuiz && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question Builder */}
          {canManage && (
            <form
              onSubmit={handleAddQuestion}
              className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
            <h2 className="text-base font-bold text-slate-900">
              Tambah Soal ke “{activeQuiz.title}”
            </h2>

            <div className="grid grid-cols-2 gap-3">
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
                    if (t === 'true_false') setCorrectAnswer('Benar');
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
                  Durasi (detik)
                </label>
                <input
                  id="q-dur"
                  type="number"
                  min={5}
                  max={180}
                  value={durationSeconds}
                  onChange={(e) => setDurationSeconds(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-nums"
                />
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

            {qType === 'multiple_choice' && (
              <div>
                <label htmlFor="q-opts" className="block text-xs font-semibold text-slate-700 mb-1">
                  Pilihan Jawaban (satu per baris)
                </label>
                <textarea
                  id="q-opts"
                  rows={4}
                  value={optionsText}
                  onChange={(e) => setOptionsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="q-key" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kunci Jawaban (persis teks pilihan)
                </label>
                {qType === 'true_false' ? (
                  <select
                    id="q-key"
                    value={correctAnswer || 'Benar'}
                    onChange={(e) => setCorrectAnswer(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="Benar">Benar</option>
                    <option value="Salah">Salah</option>
                  </select>
                ) : (
                  <input
                    id="q-key"
                    type="text"
                    value={correctAnswer}
                    onChange={(e) => setCorrectAnswer(e.target.value)}
                    placeholder="Contoh: Pilihan A"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                )}
              </div>
              <div>
                <label htmlFor="q-img" className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Gambar Pendukung (Opsional)
                </label>
                <input
                  id="q-img"
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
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

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              Simpan Soal Kuis
            </button>
            </form>
          )}

          {/* Saved Questions List */}
          <div className={`${canManage ? 'lg:col-span-6' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-2xl p-6 space-y-3`}>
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
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl border border-slate-200 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs text-slate-500 font-medium">
                        Soal {idx + 1} · {q.durationSeconds} dtk · {q.basePoints}+{q.maxSpeedBonus} poin
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => deleteQuizQuestion(q.id)}
                          aria-label={`Hapus soal ${idx + 1}`}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-900">{q.prompt}</div>
                    {keyDoc && (
                      <div className="text-xs text-emerald-700 font-semibold">
                        Kunci: {keyDoc.correctAnswer}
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
