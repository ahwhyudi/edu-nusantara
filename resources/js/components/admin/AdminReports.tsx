import React, { useMemo } from 'react';
import { FileSpreadsheet, FileText, Download } from 'lucide-react';
import type { LeaderboardEntry, Participant, TrainingEvent } from '../../shared/types';
import {
  exportReportToCsv,
  exportReportToExcel,
  exportReportToPdf,
  type ReportRow,
} from '../../lib/exportUtils';
import { useFeedback } from '../ui/FeedbackProvider';

interface AdminReportsProps {
  event: TrainingEvent | null;
  participants: Participant[];
  leaderboard: LeaderboardEntry[];
}

export function AdminReports({ event, participants, leaderboard }: AdminReportsProps) {
  const { notifySuccess, notifyError } = useFeedback();
  const rows: ReportRow[] = useMemo(() => {
    if (!event) return [];
    const lbMap = new Map(leaderboard.map((l) => [l.participantId, l]));
    return participants
      .map((p) => {
        const lb = lbMap.get(p.id);
        return {
          peringkat: 0,
          kodePeserta: p.participantCode,
          namaLengkap: p.fullName,
          instansi: p.institution,
          kabupatenKota: p.city || '-',
          provinsi: p.province || '-',
          poinKuis: lb?.quizPoints ?? 0,
          bonusKecepatan: lb?.speedBonusTotal ?? 0,
          poinGame: lb?.gamePoints ?? 0,
          totalPoin: lb?.totalPoints ?? 0,
        };
      })
      .sort((a, b) => b.totalPoin - a.totalPoin || b.bonusKecepatan - a.bonusKecepatan)
      .map((r, idx) => ({ ...r, peringkat: idx + 1 }));
  }, [event, participants, leaderboard]);

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih kegiatan terlebih dahulu untuk melihat laporan dan mengunduh hasil.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900">Laporan & Hasil Kegiatan</h1>
          <p className="text-sm text-slate-600 mt-1 break-words">
            Rekapitulasi nilai kuis, bonus kecepatan, coding game, dan peringkat akhir untuk{' '}
            <span className="font-semibold text-slate-900">{event.title}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await exportReportToExcel(event.title, rows);
                notifySuccess('Laporan Excel Diunduh', `File .xlsx untuk "${event.title}" berhasil dibuat.`);
              } catch (err) {
                notifyError('Gagal Ekspor Excel', err instanceof Error ? err.message : 'Coba lagi.');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Ekspor Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => {
              try {
                exportReportToCsv(event.title, rows);
                notifySuccess('Laporan CSV Diunduh', `File .csv untuk "${event.title}" berhasil dibuat.`);
              } catch (err) {
                notifyError('Gagal Ekspor CSV', err instanceof Error ? err.message : 'Coba lagi.');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            Ekspor CSV
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await exportReportToPdf(event.title, event.eventDate, rows);
                notifySuccess('Laporan PDF Diunduh', `File .pdf untuk "${event.title}" berhasil dibuat.`);
              } catch (err) {
                notifyError('Gagal Ekspor PDF', err instanceof Error ? err.message : 'Coba lagi.');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800"
          >
            <FileText className="w-4 h-4" />
            Ekspor PDF
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Peringkat</th>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Nama Lengkap</th>
                <th className="py-3 px-4">Instansi</th>
                <th className="py-3 px-4">Kab/Kota</th>
                <th className="py-3 px-4 text-right">Kuis</th>
                <th className="py-3 px-4 text-right">Bonus Cepat</th>
                <th className="py-3 px-4 text-right">Coding Game</th>
                <th className="py-3 px-4 text-right">Total Poin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    Belum ada data peserta pada kegiatan ini.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={`${r.kodePeserta}-${r.peringkat}`} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono-nums font-bold text-slate-900">
                      #{r.peringkat}
                    </td>
                    <td className="py-2.5 px-4 font-mono-nums text-xs text-slate-500">
                      {r.kodePeserta}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{r.namaLengkap}</td>
                    <td className="py-2.5 px-4 text-slate-600">{r.instansi}</td>
                    <td className="py-2.5 px-4 text-slate-600">{r.kabupatenKota}</td>
                    <td className="py-2.5 px-4 text-right font-mono-nums">{r.poinKuis}</td>
                    <td className="py-2.5 px-4 text-right font-mono-nums text-amber-700">
                      {r.bonusKecepatan}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-nums">{r.poinGame}</td>
                    <td className="py-2.5 px-4 text-right font-mono-nums font-bold text-violet-700">
                      {r.totalPoin}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
