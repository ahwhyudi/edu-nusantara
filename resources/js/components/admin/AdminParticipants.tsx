import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type { AdminRole, Participant, TrainingEvent } from '../../shared/types';
import { canManageEventResources } from '../../shared/adminAuth';
import {
  addOrImportParticipants,
  deleteParticipantRecord,
  updateParticipantRecord,
} from '../../lib/firestoreService';
import { downloadParticipantTemplate, parseSpreadsheetFile } from '../../lib/exportUtils';
import { normalizeParticipantRows } from '../../shared/participantParser';
import { useFeedback } from '../ui/FeedbackProvider';

interface AdminParticipantsProps {
  event: TrainingEvent | null;
  participants: Participant[];
  adminRole?: AdminRole | null;
  currentUserUid?: string;
}

export function AdminParticipants({
  event,
  participants,
  adminRole = null,
  currentUserUid,
}: AdminParticipantsProps) {
  const canManage = canManageEventResources(adminRole, event?.ownerUid, currentUserUid);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Participant | null>(null);
  const [participantCode, setParticipantCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [institution, setInstitution] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [groupName, setGroupName] = useState('');
  const [pin, setPin] = useState('');

  const { notifySuccess, notifyError, notifyWarning, confirm } = useFeedback();
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => {
    const set = new Set<string>();
    participants.forEach((p) => {
      if (p.groupName) set.add(p.groupName);
    });
    return Array.from(set).sort();
  }, [participants]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants.filter((p) => {
      if (groupFilter !== 'all' && p.groupName !== groupFilter) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.institution.toLowerCase().includes(q) ||
        p.participantCode.toLowerCase().includes(q) ||
        (p.city && p.city.toLowerCase().includes(q))
      );
    });
  }, [participants, search, groupFilter]);

  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih atau buat kegiatan terlebih dahulu untuk mengelola database peserta.
      </div>
    );
  }

  const openAdd = () => {
    setEditing(null);
    setParticipantCode(`P${String(participants.length + 1).padStart(3, '0')}`);
    setFullName('');
    setInstitution('');
    setCity('');
    setProvince('');
    setGroupName('');
    setPin('');
    setShowAdd(true);
  };

  const openEdit = (p: Participant) => {
    setEditing(p);
    setParticipantCode(p.participantCode);
    setFullName(p.fullName);
    setInstitution(p.institution);
    setCity(p.city ?? '');
    setProvince(p.province ?? '');
    setGroupName(p.groupName ?? '');
    setPin('');
    setShowAdd(true);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2 || institution.trim().length < 1) {
      notifyWarning('Data Belum Lengkap', 'Nama lengkap dan instansi peserta wajib diisi.');
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await updateParticipantRecord(editing, {
          participantCode,
          fullName,
          institution,
          city,
          province,
          groupName,
        });
        notifySuccess('Data Peserta Diperbarui', `Data peserta "${fullName.trim()}" berhasil disimpan.`);
      } else {
        await addOrImportParticipants(event.id, [
          {
            participantCode: participantCode || `P${participants.length + 1}`,
            fullName: fullName.trim(),
            institution: institution.trim(),
            city: city.trim(),
            province: province.trim(),
            groupName: groupName.trim(),
            pin: pin.trim() || undefined,
          },
        ]);
        notifySuccess('Peserta Ditambahkan', `Peserta "${fullName.trim()}" berhasil ditambahkan ke kegiatan.`);
      }
      setShowAdd(false);
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Peserta',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan data peserta.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const rawRows = await parseSpreadsheetFile(file);
      const parsed = normalizeParticipantRows(rawRows);
      if (parsed.validRows.length === 0) {
        notifyWarning(
          'Baris Peserta Kosong',
          'Tidak ada baris peserta valid ditemukan. Gunakan template Excel resmi.'
        );
        return;
      }
      const imported = await addOrImportParticipants(event.id, parsed.validRows);
      notifySuccess(
        'Impor Peserta Berhasil',
        `${imported} peserta berhasil diimpor ke "${event.title}"${
          parsed.skippedCount > 0 ? ` (${parsed.skippedCount} baris dilewati)` : ''
        }.`
      );
    } catch {
      notifyError(
        'Gagal Membaca Berkas',
        'Pastikan format berkas Excel (.xlsx/.xls) atau CSV sudah sesuai template.'
      );
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteParticipant = async (p: Participant) => {
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus Peserta?',
      message: `Peserta "${p.fullName}" (${p.participantCode}) akan dihapus dari daftar kegiatan ini.`,
      confirmLabel: 'Ya, Hapus',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    try {
      await deleteParticipantRecord(event.id, p.id);
      notifySuccess('Peserta Dihapus', `Data "${p.fullName}" berhasil dihapus.`);
    } catch (err) {
      notifyError(
        'Gagal Menghapus Peserta',
        err instanceof Error ? err.message : 'Tidak dapat menghapus data peserta.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900">Database Peserta</h1>
          <p className="text-sm text-slate-600 mt-1 break-words">
            Kegiatan: <span className="font-semibold text-slate-900">{event.title}</span> ·{' '}
            <span className="tabular-nums">{participants.length} peserta</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              downloadParticipantTemplate();
              notifySuccess('Template Diunduh', 'Template Excel daftar peserta siap diisi.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            Unduh Template Excel
          </button>

          {canManage && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                {busy ? 'Mengimpor...' : 'Impor Excel / CSV'}
              </button>

              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800"
              >
                <Plus className="w-4 h-4" />
                Tambah Manual
              </button>
            </>
          )}
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleSaveManual}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900">
            {editing ? 'Edit Data Peserta' : 'Tambah Peserta Manual'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prt-code" className="block text-xs font-semibold text-slate-700 mb-1">
                ID Peserta
              </label>
              <input
                id="prt-code"
                type="text"
                value={participantCode}
                onChange={(e) => setParticipantCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-nums"
              />
            </div>
            <div>
              <label htmlFor="prt-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap
              </label>
              <input
                id="prt-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prt-inst" className="block text-xs font-semibold text-slate-700 mb-1">
                Instansi / Sekolah
              </label>
              <input
                id="prt-inst"
                type="text"
                required
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prt-city" className="block text-xs font-semibold text-slate-700 mb-1">
                Kabupaten/Kota
              </label>
              <input
                id="prt-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prt-prov" className="block text-xs font-semibold text-slate-700 mb-1">
                Provinsi
              </label>
              <input
                id="prt-prov"
                type="text"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prt-group" className="block text-xs font-semibold text-slate-700 mb-1">
                Kelompok / Gugus
              </label>
              <input
                id="prt-group"
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            {!editing && (
              <div>
                <label htmlFor="prt-pin" className="block text-xs font-semibold text-slate-700 mb-1">
                  PIN Peserta (Opsional, 4–12 digit)
                </label>
                <input
                  id="prt-pin"
                  type="text"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Kosongkan jika tanpa PIN"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-nums"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800"
            >
              Simpan
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-4">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, ID, instansi, atau kabupaten/kota..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <select
            aria-label="Filter kelompok"
            value={groupFilter}
            onChange={(e) => {
              setGroupFilter(e.target.value);
              setPage(1);
            }}
            className="w-full sm:w-auto px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">Semua Kelompok</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        {paged.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <Users className="w-8 h-8 mx-auto mb-2 text-slate-400" />
            Belum ada peserta. Impor file Excel/CSV atau tambah peserta secara manual.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full min-w-[680px] text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-4">Nama Lengkap</th>
                  <th className="py-2.5 px-4">Instansi</th>
                  <th className="py-2.5 px-4">Kab/Kota</th>
                  <th className="py-2.5 px-4">Kelompok</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paged.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono-nums text-xs text-slate-500">
                      {p.participantCode}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{p.fullName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{p.institution}</td>
                    <td className="py-2.5 px-4 text-slate-600">{p.city || '-'}</td>
                    <td className="py-2.5 px-4 text-slate-600">{p.groupName || '-'}</td>
                    <td className="py-2.5 px-4 text-xs">
                      <span className={p.isOnline ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                        {p.isOnline ? 'Online' : 'Offline'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {canManage ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            aria-label={`Edit ${p.fullName}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteParticipant(p)}
                            aria-label={`Hapus ${p.fullName}`}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Hanya Lihat</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 mt-4 text-xs text-slate-600">
            <span>
              Halaman {page} dari {totalPages} ({filtered.length} peserta)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
