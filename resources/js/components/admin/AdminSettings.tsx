import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import type { AdminRole, AdminUser, AppSettings } from '../../shared/types';
import {
  ADMIN_ROLE_LABELS,
  canManageAdminRoles,
  canManageAppSettings,
  SUPER_ADMIN_EMAIL,
} from '../../shared/adminAuth';
import {
  removeAdminAccount,
  saveAppSettings,
  subscribeAdmins,
  upsertAdminAccount,
} from '../../lib/firestoreService';
import { uploadBrandingLogoToStorage } from '../../lib/storageService';
import { useFeedback } from '../ui/FeedbackProvider';

interface AdminSettingsProps {
  settings: AppSettings;
  adminRole?: AdminRole | null;
  currentUserUid?: string;
}

export function AdminSettings({ settings, adminRole = null, currentUserUid }: AdminSettingsProps) {
  const [appName, setAppName] = useState(settings.appName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl ?? '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [primaryColor, setPrimaryColor] = useState(settings.primaryColor);
  const [hostAName, setHostAName] = useState(settings.hostAName);
  const [hostBName, setHostBName] = useState(settings.hostBName);
  const [defaultTtsRate, setDefaultTtsRate] = useState(settings.defaultTtsRate ?? 1.0);
  const { notifySuccess, notifyError, confirm } = useFeedback();
  const [saving, setSaving] = useState(false);

  // Super Admin & Admin RBAC Management
  const isSuperAdmin = canManageAdminRoles(adminRole);
  const canEditSettings = canManageAppSettings(adminRole);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [newPassword, setNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('admin');
  const [adminSaving, setAdminSaving] = useState(false);
  const [adminMsg, setAdminMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setAppName(settings.appName);
    setTagline(settings.tagline);
    setLogoUrl(settings.logoUrl ?? '');
    setPrimaryColor(settings.primaryColor);
    setHostAName(settings.hostAName);
    setHostBName(settings.hostBName);
    setDefaultTtsRate(settings.defaultTtsRate ?? 1.0);
  }, [settings]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    return subscribeAdmins(setAdmins);
  }, [isSuperAdmin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAppSettings({
        appName,
        tagline,
        logoUrl,
        primaryColor,
        hostAName,
        hostBName,
        defaultTtsRate,
      });
      notifySuccess(
        'Pengaturan Disimpan',
        'Pengaturan aplikasi berhasil disimpan dan diterapkan secara global.'
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Pengaturan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan pengaturan.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMsg(null);
    if (!newEmail.trim()) {
      const msg = 'Email akun administrator/pemateri wajib diisi.';
      setAdminMsg({ type: 'err', text: msg });
      notifyError('Email Wajib Diisi', msg);
      return;
    }
    setAdminSaving(true);
    try {
      await upsertAdminAccount({
        uid: newEmail.trim().toLowerCase(),
        email: newEmail.trim(),
        displayName: newName.trim() || newEmail.split('@')[0] || 'Admin',
        role: newRole,
        ...(newPassword.trim() ? { password: newPassword.trim() } : {}),
      });
      setNewPassword('');
      setNewEmail('');
      setNewName('');
      setNewRole('admin');
      notifySuccess(
        'Hak Akses Disimpan',
        'Akun administrator/pemateri berhasil disimpan ke database.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan akun admin.';
      setAdminMsg({
        type: 'err',
        text: msg,
      });
      notifyError('Gagal Menyimpan Akun', msg);
    } finally {
      setAdminSaving(false);
    }
  };

  const handleRemoveAdmin = async (uid: string, label?: string) => {
    const ok = await confirm({
      tone: 'danger',
      title: 'Cabut Akses Administrator?',
      message: `Akun ${label || uid} tidak akan lagi dapat mengakses dashboard admin dan kendali live.`,
      confirmLabel: 'Ya, Cabut Akses',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    setAdminMsg(null);
    try {
      await removeAdminAccount(uid);
      notifySuccess('Akses Admin Dicabut', `Akun ${label || uid} berhasil dihapus dari daftar admin.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus akun admin.';
      setAdminMsg({
        type: 'err',
        text: msg,
      });
      notifyError('Gagal Mencabut Akses', msg);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pengaturan Aplikasi</h1>
        <p className="text-sm text-slate-600 mt-1">
          Ubah nama aplikasi, slogan, logo, warna identitas, dan nama kedua karakter pemandu.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Aplikasi / Platform
            </label>
            <input
              id="set-name"
              type="text"
              required
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="set-color" className="block text-xs font-semibold text-slate-700 mb-1">
              Warna Identitas Utama (Hex)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Pemilih warna"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="w-11 h-10 rounded-lg border border-slate-300 cursor-pointer"
              />
              <input
                id="set-color"
                type="text"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-nums"
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="set-tag" className="block text-xs font-semibold text-slate-700 mb-1">
            Tagline / Deskripsi Singkat
          </label>
          <input
            id="set-tag"
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label htmlFor="set-logo" className="block text-xs font-semibold text-slate-700 mb-1">
            Logo Kustom Platform (Unggah ke Storage atau URL HTTPS)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="set-logo"
              type="text"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://... (kosongkan untuk menggunakan ikon bawaan)"
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            {canEditSettings && (
              <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                {uploadingLogo ? 'Mengunggah...' : 'Unggah Logo'}
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
                  disabled={uploadingLogo}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    const isImg =
                      file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
                    if (!isImg) {
                      const msg = 'Format logo harus gambar (PNG, JPG, WebP, atau SVG).';
                      setLogoError(msg);
                      notifyError('Format Logo Tidak Sesuai', msg);
                      return;
                    }
                    setUploadingLogo(true);
                    setLogoError('');
                    try {
                      const res = await uploadBrandingLogoToStorage(file);
                      setLogoUrl(res.downloadUrl);
                      notifySuccess(
                        'Logo Diunggah',
                        'Logo berhasil diunggah. Klik Simpan Pengaturan untuk menerapkannya.'
                      );
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : 'Gagal mengunggah logo.';
                      setLogoError(msg);
                      notifyError('Gagal Mengunggah Logo', msg);
                    } finally {
                      setUploadingLogo(false);
                    }
                  }}
                  className="sr-only"
                />
              </label>
            )}
          </div>
          {logoError && (
            <div className="mt-1.5 text-xs text-rose-700">{logoError}</div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="set-ha" className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Host A (Utama)
            </label>
            <input
              id="set-ha"
              type="text"
              value={hostAName}
              onChange={(e) => setHostAName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="set-hb" className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Host B (Pendamping)
            </label>
            <input
              id="set-hb"
              type="text"
              value={hostBName}
              onChange={(e) => setHostBName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="set-tts" className="block text-xs font-semibold text-slate-700 mb-1">
              Kecepatan Bicara TTS ({defaultTtsRate}x)
            </label>
            <input
              id="set-tts"
              type="range"
              min={0.7}
              max={1.4}
              step={0.05}
              value={defaultTtsRate}
              onChange={(e) => setDefaultTtsRate(Number(e.target.value))}
              className="w-full mt-2 accent-violet-700"
            />
          </div>
        </div>

        {canEditSettings && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        )}
      </form>

      {isSuperAdmin && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-violet-700 shrink-0" />
                <span>Manajemen Akun Administrator & Role</span>
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Otorisasi admin dan pemateri diverifikasi melalui sesi pengguna di database aplikasi.
              </p>
            </div>
            {currentUserUid && (
              <span className="text-[11px] font-mono-nums text-slate-500 break-all sm:text-right">
                ID Akun Anda: {currentUserUid}
              </span>
            )}
          </div>

          {adminMsg && (
            <div
              className={`p-3 rounded-xl text-xs font-medium border ${
                adminMsg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {adminMsg.text}
            </div>
          )}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {admins.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">
                Belum ada daftar admin tersimpan.
              </div>
            ) : (
              admins.map((adm) => {
                const isPrimary =
                  adm.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() ||
                  adm.uid === currentUserUid;
                return (
                  <div
                    key={adm.uid}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {adm.displayName}
                        </span>
                        <span className="text-[11px] font-semibold text-violet-700">
                          · {ADMIN_ROLE_LABELS[adm.role] ?? adm.role}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 truncate">{adm.email}</div>
                      <div className="text-[11px] font-mono-nums text-slate-400 truncate">
                        ID: {adm.uid}
                      </div>
                    </div>
                    {!isPrimary && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveAdmin(adm.uid, adm.email)}
                        aria-label={`Hapus akses admin ${adm.email}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 self-start sm:self-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Cabut Akses
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={handleAddAdmin} className="pt-2 border-t border-slate-100 space-y-3">
            <div className="text-xs font-bold text-slate-800">
              Tambah / Perbarui Akun Admin atau Pemateri
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email akun (contoh: pemateri@sekolah.id)"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Kata sandi (opsional saat perbarui)"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama tampilan"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as AdminRole)}
                aria-label="Pilih role admin"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              >
                <option value="admin">Admin</option>
                <option value="presenter">Pemateri</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={adminSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {adminSaving ? 'Menyimpan...' : 'Simpan Hak Akses'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
