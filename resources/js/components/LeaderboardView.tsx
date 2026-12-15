import React, { useRef, useState } from 'react';
import { Award, Maximize2, Minimize2, Trophy, TrendingUp, EyeOff } from 'lucide-react';
import type { LeaderboardEntry } from '../shared/types';

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  mode: 'interim' | 'final';
  hideScoresTemporarily?: boolean;
  currentParticipantId?: string;
  allowProjector?: boolean;
}

type FilterCount = 3 | 10 | 20 | 9999;

export function LeaderboardView({
  entries,
  mode,
  hideScoresTemporarily = false,
  currentParticipantId,
  allowProjector = true,
}: LeaderboardViewProps) {
  const [filterCount, setFilterCount] = useState<FilterCount>(10);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const sorted = [...entries].sort(
    (a, b) => b.totalPoints - a.totalPoints || b.speedBonusTotal - a.speedBonusTotal
  );
  const top3 = sorted.slice(0, 3);
  const visibleRows = sorted.slice(0, filterCount);

  return (
    <div
      ref={containerRef}
      className={`bg-white border border-slate-200 rounded-2xl p-4 sm:p-8 ${
        isFullscreen ? 'overflow-y-auto h-screen rounded-none' : ''
      }`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            {mode === 'final' ? 'Peringkat Akhir Pelatihan' : 'Live Leaderboard Sementara'}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Diperbarui otomatis secara real-time · <span className="tabular-nums">{sorted.length} peserta</span> tercatat
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { label: 'Top 3', val: 3 },
                { label: 'Top 10', val: 10 },
                { label: 'Top 20', val: 20 },
                { label: 'Semua', val: 9999 },
              ] as const
            ).map((tab) => (
              <button
                key={tab.val}
                type="button"
                onClick={() => setFilterCount(tab.val)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  filterCount === tab.val
                    ? 'bg-white text-violet-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {allowProjector && (
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Tampilkan leaderboard layar penuh"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              Proyektor
            </button>
          )}
        </div>
      </div>

      {hideScoresTemporarily ? (
        <div className="py-16 text-center">
          <EyeOff className="w-10 h-10 text-violet-600 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-900">Skor Sedang Disembunyikan Sementara</h3>
          <p className="text-sm text-slate-600 mt-1">
            Pemateri sedang menunda penayangan skor untuk menjaga kejutan pengumuman juara.
          </p>
        </div>
      ) : sorted.length === 0 ? (
        <div className="py-14 text-center">
          <Trophy className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-900">Belum Ada Perolehan Poin</h3>
          <p className="text-sm text-slate-600 mt-1">
            Peringkat akan muncul otomatis setelah peserta menjawab kuis atau menyelesaikan Coding Game.
          </p>
        </div>
      ) : (
        <>
          {/* Podium Top 3 */}
          {top3.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-6 items-end">
              {/* Rank 2 */}
              {top3[1] && (
                <div className="order-2 md:order-1 bg-slate-50 border border-slate-200 rounded-xl p-5 text-center">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-slate-200 text-slate-800 font-bold text-base mb-2 tabular-nums">
                    2
                  </div>
                  <div className="text-base font-bold text-slate-900 truncate">{top3[1].fullName}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{top3[1].institution}</div>
                  <div className="mt-3 text-2xl font-bold text-blue-700 font-mono-nums">
                    {top3[1].totalPoints} <span className="text-xs font-sans font-medium text-slate-500">poin</span>
                  </div>
                </div>
              )}

              {/* Rank 1 */}
              <div className="order-1 md:order-2 bg-violet-50 border border-violet-200 rounded-xl p-6 text-center">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-400 text-amber-950 font-bold text-lg mb-2">
                  <Trophy className="w-6 h-6" />
                </div>
                <div className="text-xs font-semibold text-violet-700 mb-0.5">Juara 1</div>
                <div className="text-lg font-bold text-slate-900 truncate">{top3[0].fullName}</div>
                <div className="text-xs text-slate-600 truncate mt-0.5">{top3[0].institution}</div>
                <div className="mt-3 text-3xl font-extrabold text-violet-700 font-mono-nums">
                  {top3[0].totalPoints} <span className="text-xs font-sans font-medium text-slate-600">poin</span>
                </div>
              </div>

              {/* Rank 3 */}
              {top3[2] && (
                <div className="order-3 bg-amber-50/50 border border-amber-200 rounded-xl p-5 text-center">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-200 text-amber-900 font-bold text-base mb-2 tabular-nums">
                    3
                  </div>
                  <div className="text-base font-bold text-slate-900 truncate">{top3[2].fullName}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{top3[2].institution}</div>
                  <div className="mt-3 text-2xl font-bold text-amber-700 font-mono-nums">
                    {top3[2].totalPoints} <span className="text-xs font-sans font-medium text-slate-500">poin</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Full Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full min-w-[560px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-16">Peringkat</th>
                  <th className="py-3 px-4">Nama Peserta</th>
                  <th className="py-3 px-4">Instansi</th>
                  <th className="py-3 px-4 text-right">Kuis</th>
                  <th className="py-3 px-4 text-right">Game</th>
                  <th className="py-3 px-4 text-right">Total Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {visibleRows.map((entry, idx) => {
                  const rank = idx + 1;
                  const isMe = currentParticipantId === entry.participantId;
                  const rankDelta =
                    entry.previousRank && entry.previousRank > 0
                      ? entry.previousRank - rank
                      : 0;
                  return (
                    <tr
                      key={entry.id}
                      className={isMe ? 'bg-violet-50/70 font-semibold' : 'hover:bg-slate-50'}
                    >
                      <td className="py-3 px-4 font-mono-nums font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <span>#{rank}</span>
                          {rankDelta > 0 && (
                            <span className="inline-flex items-center text-xs text-emerald-600" title={`Naik ${rankDelta} posisi`}>
                              <TrendingUp className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-900">
                        {entry.fullName}
                        {isMe && (
                          <span className="ml-2 text-xs font-semibold text-violet-700">(Anda)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{entry.institution}</td>
                      <td className="py-3 px-4 text-right font-mono-nums text-slate-700">
                        {entry.quizPoints}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-slate-700">
                        {entry.gamePoints}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums font-bold text-violet-700">
                        <span className="inline-flex items-center gap-1">
                          {rank <= 3 && <Award className="w-3.5 h-3.5 text-amber-500" />}
                          {entry.totalPoints}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
