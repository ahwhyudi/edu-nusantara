import React, { useState } from 'react';
import { CheckCircle2, Music, Play, Save, Square, Upload } from 'lucide-react';
import type { AdminRole, AudioAsset, AudioSlot, TrainingEvent } from '../../shared/types';
import { canManageEventResources } from '../../shared/adminAuth';
import { DEFAULT_AUDIO_SLOTS, saveAudioAsset } from '../../lib/firestoreService';
import { audioEngine } from '../../lib/audioEngine';
import { uploadAudioFileToStorage } from '../../lib/storageService';

interface AdminAudioProps {
  event: TrainingEvent | null;
  audioAssets: AudioAsset[];
  adminRole?: AdminRole | null;
  currentUserUid?: string;
}

interface SlotEditState {
  sourceType: 'synth' | 'url' | 'upload';
  audioUrl: string;
  storagePath?: string;
  volume: number;
  enabled: boolean;
}

export function AdminAudio({
  event,
  audioAssets,
  adminRole = null,
  currentUserUid,
}: AdminAudioProps) {
  const canManage = canManageEventResources(adminRole, event?.ownerUid, currentUserUid);
  const [edits, setEdits] = useState<Record<string, SlotEditState>>({});
  const [playingSlot, setPlayingSlot] = useState<AudioSlot | null>(null);
  const [savingSlot, setSavingSlot] = useState<AudioSlot | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<AudioSlot | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih kegiatan terlebih dahulu untuk mengatur audio dan backsound adaptif.
      </div>
    );
  }

  const getSlotState = (slot: AudioSlot): SlotEditState => {
    if (edits[slot]) return edits[slot];
    const found = audioAssets.find((a) => a.slot === slot);
    return {
      sourceType: found?.sourceType ?? 'synth',
      audioUrl: found?.audioUrl ?? '',
      storagePath: found?.storagePath,
      volume: found?.volume ?? 0.3,
      enabled: found?.enabled ?? true,
    };
  };

  const handleTest = (slot: AudioSlot) => {
    if (playingSlot === slot) {
      audioEngine.stopMusic();
      setPlayingSlot(null);
      return;
    }

    const st = getSlotState(slot);
    audioEngine.setMusicEnabled(true);
    audioEngine.setSfxEnabled(true);
    audioEngine.setVolumes(st.volume, st.volume);

    if (slot === 'countdown' || slot === 'correct' || slot === 'wrong' || slot === 'victory') {
      audioEngine.playSfx(slot);
      setPlayingSlot(null);
    } else {
      const urlToPlay = st.sourceType === 'url' || st.sourceType === 'upload' ? st.audioUrl : undefined;
      audioEngine.playBackgroundTrack(slot, urlToPlay);
      setPlayingSlot(slot);
    }
  };

  const handleUploadAudioFile = async (slot: AudioSlot, title: string, file: File) => {
    setFeedback(null);
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a)$/i.test(file.name)) {
      setFeedback({ type: 'err', text: 'Format audio harus MP3, WAV, OGG, atau M4A.' });
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setFeedback({ type: 'err', text: 'Ukuran berkas audio maksimal 25 MB.' });
      return;
    }

    setUploadingSlot(slot);
    setUploadPercent(0);
    try {
      const uploaded = await uploadAudioFileToStorage(event.id, slot, file, setUploadPercent);
      const current = getSlotState(slot);
      const nextState: SlotEditState = {
        ...current,
        sourceType: 'upload',
        audioUrl: uploaded.downloadUrl,
        storagePath: uploaded.storagePath,
      };
      setEdits((p) => ({ ...p, [slot]: nextState }));

      await saveAudioAsset({
        eventId: event.id,
        slot,
        title,
        sourceType: 'upload',
        audioUrl: uploaded.downloadUrl,
        storagePath: uploaded.storagePath,
        volume: nextState.volume,
        enabled: nextState.enabled,
      });

      setFeedback({
        type: 'ok',
        text: `Berkas audio "${file.name}" berhasil diunggah ke Storage Laravel dan disimpan untuk slot ${slot}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunggah berkas audio.',
      });
    } finally {
      setUploadingSlot(null);
      setUploadPercent(0);
    }
  };

  const handleSave = async (slot: AudioSlot, title: string) => {
    const st = getSlotState(slot);
    setSavingSlot(slot);
    setFeedback(null);
    try {
      await saveAudioAsset({
        eventId: event.id,
        slot,
        title,
        sourceType: st.sourceType,
        audioUrl: st.sourceType === 'synth' ? undefined : st.audioUrl || undefined,
        storagePath: st.sourceType === 'upload' ? st.storagePath : undefined,
        volume: st.volume,
        enabled: st.enabled,
      });
      setFeedback({ type: 'ok', text: `Pengaturan audio "${title}" tersimpan ke database.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan audio.',
      });
    } finally {
      setSavingSlot(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Audio & Backsound Adaptif</h1>
          <p className="text-sm text-slate-600 mt-1">
            Musik berpindah otomatis dengan fade halus saat aktivitas berubah dan otomatis mengecil (ducking) ketika karakter virtual berbicara.
          </p>
        </div>
        {playingSlot && (
          <button
            type="button"
            onClick={() => {
              audioEngine.stopMusic();
              setPlayingSlot(null);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
          >
            <Square className="w-3.5 h-3.5" />
            Hentikan Pratinjau Audio
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-semibold hover:underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {DEFAULT_AUDIO_SLOTS.map((item) => {
          const st = getSlotState(item.slot);
          const isPlaying = playingSlot === item.slot;
          const isUploading = uploadingSlot === item.slot;

          return (
            <div
              key={item.slot}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">{item.title}</div>
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <span>Slot: {item.slot}</span>
                    {isPlaying && (
                      <span className="text-emerald-700 font-semibold">· Sedang Diputar</span>
                    )}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={st.enabled}
                    onChange={(e) =>
                      setEdits((p) => ({
                        ...p,
                        [item.slot]: { ...st, enabled: e.target.checked },
                      }))
                    }
                    className="rounded border-slate-300 text-violet-700"
                  />
                  Aktif
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Sumber Audio
                  </label>
                  <select
                    value={st.sourceType}
                    onChange={(e) =>
                      setEdits((p) => ({
                        ...p,
                        [item.slot]: {
                          ...st,
                          sourceType: e.target.value as 'synth' | 'url' | 'upload',
                        },
                      }))
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="synth">Bawaan Web Audio Synth</option>
                    <option value="upload">Unggah File Audio (Storage Lokal)</option>
                    <option value="url">URL File Audio Eksternal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Volume ({Math.round(st.volume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={st.volume}
                    onChange={(e) => {
                      const nextVol = Number(e.target.value);
                      setEdits((p) => ({
                        ...p,
                        [item.slot]: { ...st, volume: nextVol },
                      }));
                      if (isPlaying) {
                        audioEngine.setVolumes(nextVol, nextVol);
                      }
                    }}
                    className="w-full accent-violet-700"
                  />
                </div>
              </div>

              {st.sourceType === 'upload' && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 text-violet-700" />
                      {st.audioUrl ? 'File Audio Tersimpan di Storage' : 'Belum Ada File Audio Diunggah'}
                    </span>
                    {canManage && (
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-700 text-white text-[11px] font-semibold hover:bg-violet-800 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {isUploading ? `Mengunggah ${uploadPercent}%` : 'Pilih MP3 / WAV'}
                        <input
                          type="file"
                          accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a"
                          disabled={isUploading}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              void handleUploadAudioFile(item.slot, item.title, file);
                            }
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>
                  {st.audioUrl && (
                    <div className="text-[11px] text-slate-500 truncate">{st.audioUrl}</div>
                  )}
                </div>
              )}

              {st.sourceType === 'url' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    URL Berkas Audio (MP3/OGG/WAV)
                  </label>
                  <input
                    type="url"
                    value={st.audioUrl}
                    onChange={(e) =>
                      setEdits((p) => ({
                        ...p,
                        [item.slot]: { ...st, audioUrl: e.target.value },
                      }))
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleTest(item.slot)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? 'Berhenti' : 'Uji Audio'}
                </button>

                {canManage && (
                  <button
                    type="button"
                    disabled={savingSlot === item.slot || isUploading}
                    onClick={() => handleSave(item.slot, item.title)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingSlot === item.slot ? 'Menyimpan...' : 'Simpan'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
