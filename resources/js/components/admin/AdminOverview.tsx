import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Radio,
  Sparkles,
  Users,
  Wifi,
  ArrowRight,
  PlusCircle,
} from 'lucide-react';
import type { AdminRole, LeaderboardEntry, Participant, TrainingEvent } from '../../shared/types';
import { canCreateEvents } from '../../shared/adminAuth';
import { seedSampleEventToFirestore } from '../../lib/firestoreService';
import { useFeedback } from '../ui/FeedbackProvider';

interface AdminOverviewProps {
  ownerUid: string;
  adminRole?: AdminRole | null;
  events: TrainingEvent[];
  selectedEvent: TrainingEvent | null;
  participants: Participant[];
  leaderboard: LeaderboardEntry[];
  onSelectEvent: (eventId: string) => void;
  onNavigateTab: (tab: string) => void;
}

export function AdminOverview({
  ownerUid,
  adminRole = null,
  events,
  selectedEvent,
  participants,
  leaderboard,
  onSelectEvent,
  onNavigateTab,
}: AdminOverviewProps) {
  const { notifySuccess, notifyError } = useFeedback();
  const canCreate = canCreateEvents(adminRole);
  const [seeding, setSeeding] = useState(false);

  const { activeEventsCount, totalRegistered } = useMemo(() => {
    let active = 0;
    let total = 0;
    for (const e of events) {
      if (e.status === 'active') active += 1;
      total += e.participantCount || 0;
    }
    return { activeEventsCount: active, totalRegistered: total };
  }, [events]);

  const onlineNow = useMemo(
    () => participants.filter((p) => p.isOnline).length,
    [participants]
  );

  const handleSeedSample = async () => {
    setSeeding(true);
    try {
      const newId = await seedSampleEventToFirestore(ownerUid);
      onSelectEvent(newId);
      notifySuccess(
        'Kegiatan Contoh Ditambahkan',
        'Kegiatan contoh beserta materi, peserta, dan kuis berhasil ditambahkan ke database.'
      );
    } catch (err) {
      notifyError(
        'Gagal Menambahkan Kegiatan Contoh',
        err instanceof Error
          ? err.message
          : 'Periksa koneksi dan izin akun administrator Anda.'
      );
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ringkasan Dashboard</h1>
          <p className="text-sm text-slate-600 mt-1">
            Kelola kegiatan pelatihan interaktif, peserta, dan sesi live dalam satu panel kendali.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canCreate && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedSample}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-semibold hover:bg-blue-100 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {seeding ? 'Membuat Contoh...' : 'Isi Kegiatan Contoh'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateTab('live')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800"
          >
            <Radio className="w-4 h-4" />
            Buka Pusat Kendali Live
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Kegiatan</span>
            <Calendar className="w-4 h-4 text-violet-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900 font-mono-nums">
            {events.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            <span className="tabular-nums">{activeEventsCount}</span> kegiatan aktif
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Peserta Terdaftar</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900 font-mono-nums">
            {totalRegistered}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Di seluruh kegiatan tersimpan
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Peserta Online (Kegiatan Ini)</span>
            <Wifi className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-emerald-700 font-mono-nums">
            {onlineNow}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Dari <span className="tabular-nums">{participants.length}</span> peserta di kegiatan aktif
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Skor Tertinggi Kegiatan Ini</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-violet-700 font-mono-nums">
            {leaderboard[0]?.totalPoints ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {leaderboard[0] ? leaderboard[0].fullName : 'Belum ada skor'}
          </div>
        </div>
      </div>

      {/* Selected Event & Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 min-w-0 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-slate-900">Daftar Kegiatan Pelatihan</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('events')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Kelola Kegiatan
            </button>
          </div>

          {events.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Belum ada kegiatan. Klik <strong>Isi Kegiatan Contoh</strong> atau buat kegiatan baru.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {events.slice(0, 6).map((evt) => {
                const isSelected = selectedEvent?.id === evt.id;
                return (
                  <div
                    key={evt.id}
                    className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 ${
                      isSelected ? 'bg-violet-50/50 -mx-2 px-2 sm:-mx-3 sm:px-3 rounded-lg' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {evt.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono-nums font-semibold text-violet-700">
                          {evt.accessCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{evt.eventDate}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{evt.participantCount} peserta</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectEvent(evt.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-center ${
                        isSelected
                          ? 'bg-violet-700 text-white'
                          : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isSelected ? 'Sedang Dipilih' : 'Pilih'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 min-w-0 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h2 className="text-base font-bold text-slate-900 mb-4">Alur Cepat Pemateri</h2>
          <div className="space-y-2.5">
            {[
              { tab: 'participants', title: '1. Impor Database Peserta', desc: 'Unggah file Excel/CSV hingga ratusan peserta' },
              { tab: 'presentations', title: '2. Susun Slide Presentasi', desc: 'Pilih template slide & catatan pemateri' },
              { tab: 'quizzes', title: '3. Siapkan Soal Kuis', desc: 'Atur durasi, kunci jawaban, & bonus kecepatan' },
              { tab: 'live', title: '4. Kendalikan Sesi Live', desc: 'Sinkronisasi slide, kuis, game, & leaderboard' },
            ].map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigateTab(item.tab)}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-violet-400 hover:bg-violet-50/40 transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
