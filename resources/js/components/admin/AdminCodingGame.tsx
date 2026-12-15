import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2 } from 'lucide-react';
import { CODING_LEVELS } from '../../shared/codingGameEngine';
import type { AdminRole, CodingGameConfig, TrainingEvent } from '../../shared/types';
import { canManageEventResources } from '../../shared/adminAuth';
import { saveCodingGameConfig } from '../../lib/firestoreService';
import { CodingGameView } from '../CodingGameView';
import { useFeedback } from '../ui/FeedbackProvider';

interface AdminCodingGameProps {
  event: TrainingEvent | null;
  gameConfig: CodingGameConfig | null;
  adminRole?: AdminRole | null;
  currentUserUid?: string;
}

export function AdminCodingGame({
  event,
  gameConfig,
  adminRole = null,
  currentUserUid,
}: AdminCodingGameProps) {
  const canManage = canManageEventResources(adminRole, event?.ownerUid, currentUserUid);
  const [enabledLevels, setEnabledLevels] = useState<string[]>(
    gameConfig?.enabledLevels ?? CODING_LEVELS.map((l) => l.id)
  );
  const [baseLevelPoints, setBaseLevelPoints] = useState(
    gameConfig?.baseLevelPoints ?? 150
  );
  const [efficiencyBonus, setEfficiencyBonus] = useState(
    gameConfig?.efficiencyBonus ?? 50
  );
  const { notifySuccess, notifyError } = useFeedback();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (gameConfig) {
      setEnabledLevels(gameConfig.enabledLevels);
      setBaseLevelPoints(gameConfig.baseLevelPoints);
      setEfficiencyBonus(gameConfig.efficiencyBonus);
    }
  }, [gameConfig]);

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih kegiatan terlebih dahulu untuk mengatur Coding Game.
      </div>
    );
  }

  const toggleLevel = (id: string) => {
    setEnabledLevels((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveCodingGameConfig({
        eventId: event.id,
        enabledLevels,
        baseLevelPoints,
        efficiencyBonus,
      });
      notifySuccess(
        'Pengaturan Coding Game Disimpan',
        'Daftar level aktif dan bobot nilai efisiensi berhasil disimpan.'
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Coding Game',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan pengaturan.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pengaturan Coding Game</h1>
        <p className="text-sm text-slate-600 mt-1">
          Pilih level tantangan blok perintah (1–5) dan atur bobot nilai efisiensi peserta.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cg-base" className="block text-xs font-semibold text-slate-700 mb-1">
              Poin Dasar per Level
            </label>
            <input
              id="cg-base"
              type="number"
              min={10}
              max={500}
              value={baseLevelPoints}
              onChange={(e) => setBaseLevelPoints(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-nums"
            />
          </div>
          <div>
            <label htmlFor="cg-eff" className="block text-xs font-semibold text-slate-700 mb-1">
              Maksimum Bonus Efisiensi & Kecepatan
            </label>
            <input
              id="cg-eff"
              type="number"
              min={0}
              max={200}
              value={efficiencyBonus}
              onChange={(e) => setEfficiencyBonus(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-nums"
            />
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-700 mb-2">Level Aktif untuk Peserta</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {CODING_LEVELS.map((lvl) => {
              const checked = enabledLevels.includes(lvl.id);
              return (
                <label
                  key={lvl.id}
                  className={`p-3.5 rounded-xl border cursor-pointer flex items-start gap-2.5 ${
                    checked ? 'border-violet-600 bg-violet-50/40' : 'border-slate-200'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleLevel(lvl.id)}
                    className="mt-1 rounded border-slate-300 text-violet-700"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 break-words">
                      Level {lvl.number}: {lvl.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 break-words">{lvl.subtitle}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {canManage && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              Simpan Konfigurasi Game
            </button>
          </div>
        )}
      </form>

      <div>
        <div className="text-xs font-semibold text-slate-500 mb-2">
          Uji Coba Arena Coding Game (Mode Uji Pemateri)
        </div>
        <CodingGameView
          eventId={event.id}
          participant={{
            id: 'admin-tester',
            eventId: event.id,
            participantCode: 'ADMIN',
            fullName: 'Pemateri (Uji Coba)',
            institution: 'Panitia',
            hasPin: false,
            isOnline: true,
          }}
          gameConfig={{
            id: event.id,
            eventId: event.id,
            enabledLevels,
            baseLevelPoints,
            efficiencyBonus,
          }}
          completedResults={[]}
          isPreviewMode
        />
      </div>
    </div>
  );
}
