import React, { useState } from 'react';
import { Save, Volume2 } from 'lucide-react';
import type {
  AdminRole,
  AppSettings,
  CharacterDialog,
  DialogCue,
  HostExpression,
  TrainingEvent,
} from '../../shared/types';
import { canManageEventResources } from '../../shared/adminAuth';
import { DEFAULT_DIALOGS, saveCharacterDialog } from '../../lib/firestoreService';
import { VirtualHostsStage } from '../VirtualHosts';
import { useFeedback } from '../ui/FeedbackProvider';

interface AdminVirtualHostsProps {
  event: TrainingEvent | null;
  appSettings: AppSettings;
  dialogs: CharacterDialog[];
  adminRole?: AdminRole | null;
  currentUserUid?: string;
}

const CUE_LABELS: Record<DialogCue, string> = {
  opening: 'Pembukaan Kegiatan',
  before_quiz: 'Sebelum Kuis Dimulai',
  correct_answer: 'Reaksi Jawaban Benar',
  wrong_answer: 'Reaksi Jawaban Salah',
  coding_game: 'Pengantar Coding Game',
  leaderboard: 'Saat Menampilkan Leaderboard',
  closing: 'Penutupan Kegiatan',
};

const EXPRESSIONS: Array<{ id: HostExpression; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'talking', label: 'Talking' },
  { id: 'happy', label: 'Happy' },
  { id: 'surprised', label: 'Surprised' },
  { id: 'thinking', label: 'Thinking' },
  { id: 'celebrating', label: 'Celebrating' },
  { id: 'encouraging', label: 'Encouraging' },
];

export function AdminVirtualHosts({
  event,
  appSettings,
  dialogs,
  adminRole = null,
  currentUserUid,
}: AdminVirtualHostsProps) {
  const canManage = canManageEventResources(adminRole, event?.ownerUid, currentUserUid);
  const [previewExpr, setPreviewExpr] = useState<HostExpression>('happy');
  const [previewText, setPreviewText] = useState(DEFAULT_DIALOGS[0].hostALine);
  const [previewSecondary, setPreviewSecondary] = useState(DEFAULT_DIALOGS[0].hostBLine);
  const { notifySuccess, notifyError } = useFeedback();
  const [edits, setEdits] = useState<Record<string, { a: string; b: string }>>({});
  const [savingCue, setSavingCue] = useState<string | null>(null);

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih kegiatan terlebih dahulu untuk mengatur dialog karakter pemandu.
      </div>
    );
  }

  const getCueValues = (cue: DialogCue) => {
    if (edits[cue]) return edits[cue];
    const found = dialogs.find((d) => d.cue === cue);
    const def = DEFAULT_DIALOGS.find((d) => d.cue === cue)!;
    return {
      a: found?.hostALine ?? def.hostALine,
      b: found?.hostBLine ?? def.hostBLine,
    };
  };

  const handleSaveCue = async (cue: DialogCue) => {
    const vals = getCueValues(cue);
    setSavingCue(cue);
    try {
      await saveCharacterDialog(event.id, cue, vals.a, vals.b);
      notifySuccess(
        'Dialog Karakter Disimpan',
        `Naskah dialog "${CUE_LABELS[cue]}" berhasil diperbarui.`
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Dialog',
        err instanceof Error ? err.message : 'Tidak dapat menyimpan naskah dialog.'
      );
    } finally {
      setSavingCue(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Karakter Virtual & Dialog TTS</h1>
        <p className="text-sm text-slate-600 mt-1">
          Uji ekspresi karakter 2D original serta sunting naskah dialog Bahasa Indonesia untuk setiap momen kegiatan.
        </p>
      </div>

      {/* Expression Tester */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-bold text-slate-900">Uji Ekspresi & Suara Pemandu</div>
          <div className="flex flex-wrap gap-1.5">
            {EXPRESSIONS.map((exp) => (
              <button
                key={exp.id}
                type="button"
                onClick={() => setPreviewExpr(exp.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  previewExpr === exp.id
                    ? 'bg-violet-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {exp.label}
              </button>
            ))}
          </div>
        </div>

        <VirtualHostsStage
          hostAName={appSettings.hostAName}
          hostBName={appSettings.hostBName}
          speaker="both"
          expression={previewExpr}
          dialogText={previewText}
          secondaryDialogText={previewSecondary}
          ttsRate={appSettings.defaultTtsRate ?? 1.0}
        />
      </div>

      {/* Editable Dialog Scripts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(Object.keys(CUE_LABELS) as DialogCue[]).map((cue) => {
          const vals = getCueValues(cue);
          return (
            <div
              key={cue}
              className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">{CUE_LABELS[cue]}</h2>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewText(vals.a);
                    setPreviewSecondary(vals.b);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Pratinjau
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {appSettings.hostAName} (Host A)
                </label>
                <textarea
                  rows={2}
                  value={vals.a}
                  onChange={(e) =>
                    setEdits((prev) => ({
                      ...prev,
                      [cue]: { ...vals, a: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {appSettings.hostBName} (Co-Host B)
                </label>
                <textarea
                  rows={2}
                  value={vals.b}
                  onChange={(e) =>
                    setEdits((prev) => ({
                      ...prev,
                      [cue]: { ...vals, b: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              {canManage && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingCue === cue}
                    onClick={() => handleSaveCue(cue)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingCue === cue ? 'Menyimpan...' : 'Simpan Dialog'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
