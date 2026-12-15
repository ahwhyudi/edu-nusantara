import React, { useState } from 'react';
import { Copy, Edit3, Plus, Trash2, Check } from 'lucide-react';
import type { AdminRole, EventStatus, TrainingEvent } from '../../shared/types';
import { canCreateEvents, canEditOrDeleteEvent } from '../../shared/adminAuth';
import {
  createEvent,
  deleteEvent,
  duplicateEvent,
  updateEvent,
} from '../../lib/firestoreService';
import { useFeedback } from '../ui/FeedbackProvider';

interface AdminEventsProps {
  ownerUid: string;
  adminRole?: AdminRole | null;
  events: TrainingEvent[];
  selectedEventId: string | null;
  onSelectEvent: (id: string) => void;
}

const STATUS_LABELS: Record<EventStatus, string> = {
  draft: 'Draf',
  active: 'Aktif',
  paused: 'Dijeda',
  finished: 'Selesai',
};

export function AdminEvents({
  ownerUid,
  adminRole = null,
  events,
  selectedEventId,
  onSelectEvent,
}: AdminEventsProps) {
  const { notifySuccess, notifyError } = useFeedback();
  const { confirm } = useFeedback();
  const canCreate = canCreateEvents(adminRole);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TrainingEvent | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState('2026-12-10');
  const [accessCode, setAccessCode] = useState('');
  const [requirePin, setRequirePin] = useState(false);
  const [status, setStatus] = useState<EventStatus>('active');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setEventDate(new Date().toISOString().slice(0, 10));
    setAccessCode(`GTK${Math.floor(100 + Math.random() * 899)}`);
    setRequirePin(false);
    setStatus('active');
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (evt: TrainingEvent) => {
    setEditing(evt);
    setTitle(evt.title);
    setDescription(evt.description);
    setEventDate(evt.eventDate);
    setAccessCode(evt.accessCode);
    setRequirePin(evt.requirePin);
    setStatus(evt.status);
    setFormError('');
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (title.trim().length < 3) {
      const msg = 'Nama kegiatan minimal 3 karakter.';
      setFormError(msg);
      notifyError('Data Belum Lengkap', msg);
      return;
    }
    const cleanCode = accessCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) {
      const msg = 'Kode akses minimal 4 karakter huruf/angka.';
      setFormError(msg);
      notifyError('Kode Akses Tidak Valid', msg);
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateEvent(editing, {
          title,
          description,
          eventDate,
          status,
          requirePin,
        });
        notifySuccess('Kegiatan Diperbarui', `Detail kegiatan "${title.trim()}" berhasil disimpan.`);
      } else {
        const newId = await createEvent({
          title,
          description,
          eventDate,
          accessCode: cleanCode,
          requirePin,
          ownerUid,
        });
        onSelectEvent(newId);
        notifySuccess('Kegiatan Baru Dibuat', `Kegiatan "${title.trim()}" dengan kode ${cleanCode} siap digunakan.`);
      }
      setShowForm(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan kegiatan.';
      setFormError(msg);
      notifyError('Gagal Menyimpan Kegiatan', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (evt: TrainingEvent) => {
    try {
      const newId = await duplicateEvent(evt, ownerUid);
      onSelectEvent(newId);
      notifySuccess('Kegiatan Diduplikasi', `Salinan kegiatan "${evt.title}" berhasil dibuat.`);
    } catch (err) {
      notifyError(
        'Gagal Menduplikasi',
        err instanceof Error ? err.message : 'Tidak dapat menduplikasi kegiatan.'
      );
    }
  };

  const handleDelete = async (evt: TrainingEvent) => {
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus Kegiatan Ini?',
      message: `Kegiatan "${evt.title}" beserta peserta, materi, kuis, dan riwayat skornya akan dihapus permanen.`,
      confirmLabel: 'Ya, Hapus Kegiatan',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    try {
      await deleteEvent(evt);
      notifySuccess('Kegiatan Dihapus', `Kegiatan "${evt.title}" telah dihapus dari sistem.`);
    } catch (err) {
      notifyError(
        'Gagal Menghapus',
        err instanceof Error ? err.message : 'Tidak dapat menghapus kegiatan.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Kegiatan</h1>
          <p className="text-sm text-slate-600 mt-1">
            Setiap kegiatan memiliki kode akses, database peserta, materi, kuis, dan skor tersendiri.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Buat Kegiatan Baru
          </button>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-slate-900">
            {editing ? 'Ubah Detail Kegiatan' : 'Buat Kegiatan Pelatihan Baru'}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="evt-title" className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Kegiatan
              </label>
              <input
                id="evt-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Bimtek Pembelajaran Mendalam"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="evt-date" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Pelaksanaan
                </label>
                <input
                  id="evt-date"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label htmlFor="evt-code" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kode Akses
                </label>
                <input
                  id="evt-code"
                  type="text"
                  disabled={Boolean(editing)}
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-nums uppercase disabled:bg-slate-100"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="evt-desc" className="block text-xs font-semibold text-slate-700 mb-1">
              Deskripsi Kegiatan
            </label>
            <textarea
              id="evt-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tujuan dan ringkasan materi pelatihan..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={requirePin}
                onChange={(e) => setRequirePin(e.target.checked)}
                className="rounded border-slate-300 text-violet-700"
              />
              Wajibkan PIN Peserta saat masuk
            </label>

            {editing && (
              <div className="flex items-center gap-2">
                <label htmlFor="evt-status" className="text-xs font-semibold text-slate-700">
                  Status:
                </label>
                <select
                  id="evt-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EventStatus)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                >
                  <option value="draft">Draf</option>
                  <option value="active">Aktif</option>
                  <option value="paused">Dijeda</option>
                  <option value="finished">Selesai</option>
                </select>
              </div>
            )}
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Kegiatan'}
            </button>
          </div>
        </form>
      )}

      {/* Event Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {events.map((evt) => {
          const isSelected = evt.id === selectedEventId;
          return (
            <div
              key={evt.id}
              className={`min-w-0 bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                isSelected ? 'border-violet-600 ring-1 ring-violet-600' : 'border-slate-200'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                  <span>{STATUS_LABELS[evt.status]} · {evt.eventDate}</span>
                  <span className="font-mono-nums font-bold text-violet-700">
                    Kode: {evt.accessCode}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 break-words">{evt.title}</h3>
                <p className="text-sm text-slate-600 mt-1 line-clamp-2 break-words">{evt.description}</p>
                <div className="mt-3 text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="tabular-nums">{evt.participantCount} peserta</span>
                  <span aria-hidden="true">·</span>
                  <span>{evt.requirePin ? 'PIN Aktif' : 'Tanpa PIN'}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onSelectEvent(evt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    isSelected
                      ? 'bg-violet-700 text-white'
                      : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5" />}
                  {isSelected ? 'Kegiatan Aktif' : 'Kelola Kegiatan Ini'}
                </button>

                <div className="flex items-center gap-1.5">
                  {canEditOrDeleteEvent(adminRole, evt.ownerUid, ownerUid) && (
                    <button
                      type="button"
                      onClick={() => openEdit(evt)}
                      aria-label={`Edit kegiatan ${evt.title}`}
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  )}
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(evt)}
                      aria-label={`Duplikasi kegiatan ${evt.title}`}
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  )}
                  {canEditOrDeleteEvent(adminRole, evt.ownerUid, ownerUid) && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(evt)}
                      aria-label={`Hapus kegiatan ${evt.title}`}
                      className="p-2 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
