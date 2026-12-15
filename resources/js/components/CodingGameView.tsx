import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  CornerUpLeft,
  CornerUpRight,
  Repeat,
  Play,
  RotateCcw,
  Trash2,
  Flag,
  Star,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  CODING_LEVELS,
  countBlocks,
  simulateCodingProgram,
  type CodingLevel,
  type CommandBlock,
  type CommandType,
  type Direction,
  type GridCoord,
} from '../shared/codingGameEngine';
import type { CodingGameConfig, GameResult, Participant } from '../shared/types';
import { submitGameResultServer } from '../lib/firestoreService';
import { audioEngine } from '../lib/audioEngine';
import { useFeedback } from './ui/FeedbackProvider';

interface CodingGameViewProps {
  eventId: string;
  participant: Participant;
  gameConfig: CodingGameConfig | null;
  completedResults: GameResult[];
  activeLevelId?: string;
  isPreviewMode?: boolean;
  onPreviewResultRecorded?: (res: GameResult) => void;
  onHostReaction?: (won: boolean) => void;
}

const CMD_META: Record<
  CommandType,
  { label: string; colorClass: string; icon: React.ReactNode }
> = {
  MOVE_FORWARD: {
    label: 'Maju 1 Langkah',
    colorClass: 'bg-blue-600 text-white hover:bg-blue-700',
    icon: <ArrowUp className="w-4 h-4" />,
  },
  TURN_LEFT: {
    label: 'Belok Kiri',
    colorClass: 'bg-violet-600 text-white hover:bg-violet-700',
    icon: <CornerUpLeft className="w-4 h-4" />,
  },
  TURN_RIGHT: {
    label: 'Belok Kanan',
    colorClass: 'bg-indigo-600 text-white hover:bg-indigo-700',
    icon: <CornerUpRight className="w-4 h-4" />,
  },
  MOVE_BACKWARD: {
    label: 'Mundur',
    colorClass: 'bg-slate-700 text-white hover:bg-slate-800',
    icon: <ArrowDown className="w-4 h-4" />,
  },
  LOOP: {
    label: 'Ulangi (LOOP)',
    colorClass: 'bg-amber-500 text-amber-950 hover:bg-amber-600',
    icon: <Repeat className="w-4 h-4" />,
  },
};

const DIR_ROTATION: Record<Direction, number> = {
  N: 0,
  E: 90,
  S: 180,
  W: 270,
};

export function CodingGameView({
  eventId,
  participant,
  gameConfig,
  completedResults,
  activeLevelId,
  isPreviewMode = false,
  onPreviewResultRecorded,
  onHostReaction,
}: CodingGameViewProps) {
  const { notifySuccess, notifyError } = useFeedback();
  const enabledIds = gameConfig?.enabledLevels ?? CODING_LEVELS.map((l) => l.id);
  const availableLevels = CODING_LEVELS.filter((l) => enabledIds.includes(l.id));
  const initialLevel =
    availableLevels.find((l) => l.id === activeLevelId) ?? availableLevels[0] ?? CODING_LEVELS[0];

  const [selectedLevelId, setSelectedLevelId] = useState<string>(initialLevel.id);
  const level: CodingLevel =
    availableLevels.find((l) => l.id === selectedLevelId) ?? CODING_LEVELS[0];

  const [program, setProgram] = useState<CommandBlock[]>([]);
  const [activeLoopTargetId, setActiveLoopTargetId] = useState<string | null>(null);
  const [robotPos, setRobotPos] = useState<GridCoord>(level.start);
  const [robotDir, setRobotDir] = useState<Direction>(level.startDir);
  const [trail, setTrail] = useState<GridCoord[]>([level.start]);
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    title: string;
    detail: string;
    stars?: number;
    points?: number;
  } | null>(null);

  const levelStartTimeRef = useRef<number>(Date.now());
  const animTimersRef = useRef<number[]>([]);

  const clearTimers = () => {
    animTimersRef.current.forEach((t) => window.clearTimeout(t));
    animTimersRef.current = [];
  };

  useEffect(() => {
    if (activeLevelId && availableLevels.some((l) => l.id === activeLevelId)) {
      setSelectedLevelId(activeLevelId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLevelId]);

  useEffect(() => {
    clearTimers();
    setRobotPos(level.start);
    setRobotDir(level.startDir);
    setTrail([level.start]);
    setProgram([]);
    setActiveLoopTargetId(null);
    setRunning(false);
    setFeedback(null);
    levelStartTimeRef.current = Date.now();
    return clearTimers;
  }, [level.id, level.start, level.startDir]);

  const totalBlocks = countBlocks(program);
  const alreadyCleared = completedResults.find(
    (r) => r.levelId === level.id && r.participantId === participant.id
  );

  const addBlock = (type: CommandType) => {
    if (running || totalBlocks >= level.maxBlocks) return;
    audioEngine.playSfx('click');

    const newBlock: CommandBlock =
      type === 'LOOP'
        ? { id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, type: 'LOOP', repeatCount: 3, children: [] }
        : { id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, type };

    if (activeLoopTargetId && type !== 'LOOP') {
      setProgram((prev) =>
        prev.map((b) =>
          b.id === activeLoopTargetId
            ? { ...b, children: [...(b.children ?? []), newBlock] }
            : b
        )
      );
      return;
    }

    setProgram((prev) => [...prev, newBlock]);
    if (type === 'LOOP') {
      setActiveLoopTargetId(newBlock.id);
    }
  };

  const removeBlock = (blockId: string, parentLoopId?: string) => {
    if (running) return;
    if (parentLoopId) {
      setProgram((prev) =>
        prev.map((b) =>
          b.id === parentLoopId
            ? { ...b, children: (b.children ?? []).filter((c) => c.id !== blockId) }
            : b
        )
      );
    } else {
      setProgram((prev) => prev.filter((b) => b.id !== blockId));
      if (activeLoopTargetId === blockId) setActiveLoopTargetId(null);
    }
  };

  const updateLoopRepeat = (loopId: string, repeatCount: number) => {
    setProgram((prev) =>
      prev.map((b) =>
        b.id === loopId ? { ...b, repeatCount: Math.max(2, Math.min(8, repeatCount)) } : b
      )
    );
  };

  const resetPosition = () => {
    clearTimers();
    setRunning(false);
    setRobotPos(level.start);
    setRobotDir(level.startDir);
    setTrail([level.start]);
    setFeedback(null);
  };

  const handleRunProgram = async () => {
    if (running) return;
    resetPosition();
    setRunning(true);

    const baseLevelPoints = gameConfig?.baseLevelPoints ?? 150;
    const efficiencyBonus = gameConfig?.efficiencyBonus ?? 50;
    const elapsedMs = Date.now() - levelStartTimeRef.current;

    const simulation = simulateCodingProgram(
      level,
      program,
      baseLevelPoints,
      efficiencyBonus,
      elapsedMs
    );

    const steps = simulation.steps as Array<{ x: number; y: number; dir: Direction }>;
    if (steps.length === 0) {
      setRunning(false);
      const reasonMsg =
        simulation.reason === 'empty_program'
          ? 'Susun minimal 1 blok perintah terlebih dahulu.'
          : simulation.reason === 'loop_required'
          ? 'Level ini mewajibkan penggunaan minimal 1 blok Ulangi (LOOP).'
          : simulation.reason === 'too_many_blocks'
          ? `Jumlah blok (${simulation.blocksUsed}) melebihi batas maksimal ${level.maxBlocks} blok.`
          : 'Program tidak dapat dijalankan.';
      setFeedback({ type: 'error', title: 'Periksa Susunan Blok', detail: reasonMsg });
      audioEngine.playSfx('wrong');
      return;
    }

    steps.forEach((step, idx) => {
      const timer = window.setTimeout(async () => {
        setRobotPos({ x: step.x, y: step.y });
        setRobotDir(step.dir);
        setTrail((prev) => [...prev, { x: step.x, y: step.y }]);
        audioEngine.playSfx('step');

        if (idx === steps.length - 1) {
          if (simulation.success) {
            if (alreadyCleared) {
              setRunning(false);
              audioEngine.playSfx('victory');
              onHostReaction?.(true);
              setFeedback({
                type: 'success',
                title: `Level ${level.number} Selesai!`,
                detail: 'Level ini sudah pernah Anda selesaikan sebelumnya (latihan ulang).',
                stars: simulation.stars,
                points: 0,
              });
              return;
            }

            if (isPreviewMode) {
              setRunning(false);
              audioEngine.playSfx('victory');
              onHostReaction?.(true);
              onPreviewResultRecorded?.({
                id: `${eventId}__${level.id}__${participant.id}`,
                eventId,
                levelId: level.id,
                participantId: participant.id,
                participantName: participant.fullName,
                blocksUsed: simulation.blocksUsed,
                stepsExecuted: simulation.stepsExecuted,
                elapsedMs,
                stars: simulation.stars,
                pointsAwarded: simulation.pointsAwarded,
                verificationSig: `preview_${Date.now()}`,
              });
              setFeedback({
                type: 'success',
                title: `Level ${level.number} Selesai!`,
                detail: `Poin simulasi +${simulation.pointsAwarded} ditambahkan ke skor Anda!`,
                stars: simulation.stars,
                points: simulation.pointsAwarded,
              });
              return;
            }

            try {
              const serverRes = await submitGameResultServer({
                eventId,
                levelId: level.id,
                participantId: participant.id,
                participantName: participant.fullName,
                participantInstitution: participant.institution,
                blocks: program,
                elapsedMs,
                baseLevelPoints: gameConfig?.baseLevelPoints ?? 150,
                efficiencyBonus: gameConfig?.efficiencyBonus ?? 50,
              });
              audioEngine.playSfx('victory');
              onHostReaction?.(true);
              setFeedback({
                type: 'success',
                title: `Level ${level.number} Selesai!`,
                detail: `Poin +${serverRes.pointsAwarded} tersimpan ke leaderboard!`,
                stars: serverRes.stars,
                points: serverRes.pointsAwarded,
              });
              notifySuccess(
                `Level ${level.number} Selesai!`,
                `Poin +${serverRes.pointsAwarded} berhasil disimpan ke leaderboard.`
              );
            } catch (err: unknown) {
              const errCode =
                typeof err === 'object' && err !== null && 'code' in err
                  ? String((err as { code?: unknown }).code ?? '')
                  : '';
              if (errCode === 'functions/already-exists') {
                audioEngine.playSfx('victory');
                onHostReaction?.(true);
                setFeedback({
                  type: 'success',
                  title: `Level ${level.number} Selesai!`,
                  detail: 'Level selesai! (Nilai sudah tercatat sebelumnya)',
                  stars: simulation.stars,
                  points: 0,
                });
                notifySuccess(
                  `Level ${level.number} Selesai!`,
                  'Algoritma benar! Nilai level ini sudah tercatat sebelumnya.'
                );
              } else {
                const errDetail =
                  err instanceof Error
                    ? err.message
                    : 'Gagal memvalidasi hasil Coding Game di server.';
                audioEngine.playSfx('wrong');
                onHostReaction?.(false);
                setFeedback({
                  type: 'error',
                  title: 'Gagal Menyimpan Skor ke Server',
                  detail: errDetail,
                });
                notifyError('Gagal Menyimpan Skor', errDetail);
              }
            } finally {
              setRunning(false);
            }
          } else {
            setRunning(false);
            audioEngine.playSfx('wrong');
            onHostReaction?.(false);
            const reasonMap: Record<string, string> = {
              hit_obstacle: 'Robot menabrak rintangan! Atur belokan sebelum rintangan.',
              out_of_bounds: 'Robot keluar dari batas arena grid.',
              did_not_reach_goal: 'Robot belum sampai di bendera tujuan. Tambahkan atau ubah blok perintah.',
            };
            setFeedback({
              type: 'error',
              title: 'Belum Berhasil',
              detail: reasonMap[simulation.reason] ?? 'Coba susun ulang blok perintah.',
            });
          }
        }
      }, (idx + 1) * 280);
      animTimersRef.current.push(timer);
    });
  };

  const obstacleSet = new Set(level.obstacles.map((o) => `${o.x},${o.y}`));
  const trailSet = new Set(trail.map((t) => `${t.x},${t.y}`));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7">
      {/* Level Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Arena Coding Game · Level {level.number}: {level.title}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">{level.hint}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          {availableLevels.map((lvl) => {
            const done = completedResults.some(
              (r) => r.levelId === lvl.id && r.participantId === participant.id
            );
            return (
              <button
                key={lvl.id}
                type="button"
                disabled={running}
                onClick={() => setSelectedLevelId(lvl.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1 ${
                  lvl.id === level.id
                    ? 'bg-white text-violet-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Lv.{lvl.number}</span>
                {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6 items-start">
        {/* Left: Grid Board */}
        <div className="lg:col-span-6 flex flex-col items-center">
          <div
            data-testid="coding-grid"
            className="w-full max-w-[420px] aspect-square bg-slate-50 border border-slate-200 rounded-2xl p-3 grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${level.gridSize}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: level.gridSize * level.gridSize }).map((_, idx) => {
              const x = idx % level.gridSize;
              const y = Math.floor(idx / level.gridSize);
              const key = `${x},${y}`;
              const isStart = level.start.x === x && level.start.y === y;
              const isGoal = level.goal.x === x && level.goal.y === y;
              const isObstacle = obstacleSet.has(key);
              const isRobot = robotPos.x === x && robotPos.y === y;
              const isTrail = trailSet.has(key);

              return (
                <div
                  key={key}
                  className={`rounded-lg border flex items-center justify-center relative transition-colors ${
                    isObstacle
                      ? 'bg-slate-800 border-slate-900'
                      : isGoal
                      ? 'bg-emerald-50 border-emerald-300'
                      : isTrail
                      ? 'bg-blue-50 border-blue-200'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  {isStart && !isRobot && (
                    <span className="text-[10px] font-mono-nums text-slate-400">MULAI</span>
                  )}
                  {isGoal && !isRobot && (
                    <Flag className="w-5 h-5 text-emerald-600" aria-label="Tujuan" />
                  )}
                  {isObstacle && (
                    <div className="w-3/5 h-3/5 rounded bg-slate-600/80 border border-slate-500" />
                  )}
                  {isRobot && (
                    <div
                      data-testid="coding-robot"
                      className="w-4/5 h-4/5 rounded-xl bg-violet-700 text-white flex items-center justify-center shadow-sm transition-transform duration-200"
                      style={{ transform: `rotate(${DIR_ROTATION[robotDir]}deg)` }}
                    >
                      <ArrowUp className="w-5 h-5 stroke-[2.75]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span>Target Optimal: {level.optimalBlocks} blok</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Terpakai: {totalBlocks}/{level.maxBlocks} blok
            </span>
          </div>
        </div>

        {/* Right: Command Palette & Program Area */}
        <div className="lg:col-span-6 min-w-0 space-y-5">
          <div>
            <div className="text-xs font-semibold text-slate-600 mb-2.5">
              1. Pilih Blok Perintah {activeLoopTargetId ? '(Sedang mengisi di dalam LOOP)' : ''}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(CMD_META) as CommandType[]).map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  disabled={running || totalBlocks >= level.maxBlocks}
                  onClick={() => addBlock(cmd)}
                  className={`px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 ${CMD_META[cmd].colorClass}`}
                >
                  {CMD_META[cmd].icon}
                  <span className="truncate">{CMD_META[cmd].label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Program Sequence */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-600">
                2. Susunan Program Anda
              </span>
              {activeLoopTargetId && (
                <button
                  type="button"
                  onClick={() => setActiveLoopTargetId(null)}
                  className="text-xs font-semibold text-violet-700 hover:underline"
                >
                  Selesai Isi LOOP
                </button>
              )}
            </div>

            <div className="min-h-[160px] max-h-[260px] overflow-y-auto bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              {program.length === 0 ? (
                <div className="h-32 flex items-center justify-center text-xs text-slate-500 text-center px-4">
                  Klik blok perintah di atas untuk menyusun langkah robot menuju bendera hijau.
                </div>
              ) : (
                program.map((blk, i) => (
                  <div
                    key={blk.id}
                    className={`rounded-xl border p-2.5 ${
                      blk.type === 'LOOP'
                        ? activeLoopTargetId === blk.id
                          ? 'bg-amber-50 border-amber-400'
                          : 'bg-amber-50/60 border-amber-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 min-w-0">
                        <span className="font-mono-nums text-slate-400 shrink-0">{i + 1}.</span>
                        <span className="truncate">{CMD_META[blk.type].label}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {blk.type === 'LOOP' && (
                          <>
                            <select
                              aria-label="Jumlah pengulangan LOOP"
                              value={blk.repeatCount ?? 3}
                              disabled={running}
                              onChange={(e) => updateLoopRepeat(blk.id, Number(e.target.value))}
                              className="text-xs font-mono-nums bg-white border border-amber-300 rounded-md px-2 py-1"
                            >
                              {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                                <option key={n} value={n}>
                                  {n}x
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveLoopTargetId(
                                  activeLoopTargetId === blk.id ? null : blk.id
                                )
                              }
                              className="text-[11px] font-semibold px-2 py-1 rounded bg-amber-200/80 text-amber-950 whitespace-nowrap"
                            >
                              {activeLoopTargetId === blk.id ? 'Aktif' : 'Isi Blok'}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={running}
                          onClick={() => removeBlock(blk.id)}
                          aria-label={`Hapus perintah ${CMD_META[blk.type].label}`}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {blk.type === 'LOOP' && (
                      <div className="mt-2 pl-4 border-l-2 border-amber-300 space-y-1.5">
                        {(blk.children ?? []).length === 0 ? (
                          <div className="text-[11px] text-amber-800">
                            Klik perintah Maju/Belok saat LOOP aktif untuk memasukkannya ke sini.
                          </div>
                        ) : (
                          (blk.children ?? []).map((child, ci) => (
                            <div
                              key={child.id}
                              className="flex items-center justify-between gap-2 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800"
                            >
                              <span className="truncate min-w-0">
                                {ci + 1}. {CMD_META[child.type].label}
                              </span>
                              <button
                                type="button"
                                disabled={running}
                                onClick={() => removeBlock(child.id, blk.id)}
                                aria-label={`Hapus sub-perintah ${CMD_META[child.type].label}`}
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={running || program.length === 0}
              onClick={handleRunProgram}
              className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              {running ? 'Sedang Berjalan...' : 'Jalankan'}
            </button>
            <button
              type="button"
              onClick={resetPosition}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="w-4 h-4" />
              Ulangi
            </button>
            <button
              type="button"
              disabled={running || program.length === 0}
              onClick={() => {
                setProgram([]);
                setActiveLoopTargetId(null);
                resetPosition();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-200 text-sm font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
              Hapus
            </button>
          </div>

          {/* Feedback */}
          {feedback && (
            <div
              className={`p-4 rounded-xl border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-3">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <div className="font-bold text-sm">{feedback.title}</div>
                  <p className="text-xs mt-1">{feedback.detail}</p>
                  {feedback.type === 'success' && feedback.stars && (
                    <div className="flex items-center gap-1 mt-2">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`w-4 h-4 ${
                            s <= (feedback.stars ?? 0)
                              ? 'text-amber-500 fill-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
