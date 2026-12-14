export type Direction = 'N' | 'E' | 'S' | 'W';

export type CommandType =
  | 'MOVE_FORWARD'
  | 'TURN_LEFT'
  | 'TURN_RIGHT'
  | 'MOVE_BACKWARD'
  | 'LOOP';

export interface CommandBlock {
  id: string;
  type: CommandType;
  repeatCount?: number; // For LOOP (2..6)
  children?: CommandBlock[]; // For LOOP body
}

export interface GridCoord {
  x: number;
  y: number;
}

export interface CodingLevel {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  hint: string;
  gridSize: number;
  start: GridCoord;
  startDir: Direction;
  goal: GridCoord;
  obstacles: GridCoord[];
  optimalBlocks: number;
  maxBlocks: number;
  requireLoop?: boolean;
}

export interface SimulationStep {
  x: number;
  y: number;
  dir: Direction;
  action: CommandType;
  hitObstacle: boolean;
  outOfBounds: boolean;
  reachedGoal: boolean;
}

export interface SimulationResult {
  success: boolean;
  reason: 'goal_reached' | 'hit_obstacle' | 'out_of_bounds' | 'did_not_reach_goal' | 'empty_program' | 'loop_required' | 'too_many_blocks';
  steps: SimulationStep[];
  finalPos: GridCoord;
  finalDir: Direction;
  blocksUsed: number;
  stepsExecuted: number;
  stars: number;
  pointsAwarded: number;
}

export const CODING_LEVELS: CodingLevel[] = [
  {
    id: 'level-1',
    number: 1,
    title: 'Langkah Pertama',
    subtitle: 'Pergerakan lurus menuju titik tujuan.',
    hint: 'Gunakan blok Maju untuk menggerakkan robot edukasi ke bendera hijau.',
    gridSize: 5,
    start: { x: 0, y: 2 },
    startDir: 'E',
    goal: { x: 3, y: 2 },
    obstacles: [],
    optimalBlocks: 3,
    maxBlocks: 8,
  },
  {
    id: 'level-2',
    number: 2,
    title: 'Navigasi Belok',
    subtitle: 'Kombinasi maju, belok kiri, dan belok kanan.',
    hint: 'Berjalanlah ke timur lalu belok ke utara menuju tujuan.',
    gridSize: 5,
    start: { x: 0, y: 4 },
    startDir: 'E',
    goal: { x: 3, y: 1 },
    obstacles: [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
    ],
    optimalBlocks: 7,
    maxBlocks: 12,
  },
  {
    id: 'level-3',
    number: 3,
    title: 'Hindari Rintangan',
    subtitle: 'Menghindari rintangan di jalur utama.',
    hint: 'Rintangan menghalangi jalan tengah. Cari jalur memutar yang aman.',
    gridSize: 6,
    start: { x: 0, y: 3 },
    startDir: 'E',
    goal: { x: 5, y: 3 },
    obstacles: [
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 2, y: 2 },
      { x: 4, y: 4 },
    ],
    optimalBlocks: 9,
    maxBlocks: 16,
  },
  {
    id: 'level-4',
    number: 4,
    title: 'Kombinasi Cerdas',
    subtitle: 'Kombinasi maju, mundur, dan belokan presisi.',
    hint: 'Perhatikan arah hadap karakter sebelum menentukan belokan.',
    gridSize: 6,
    start: { x: 1, y: 5 },
    startDir: 'N',
    goal: { x: 4, y: 0 },
    obstacles: [
      { x: 1, y: 3 },
      { x: 2, y: 3 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 0, y: 1 },
    ],
    optimalBlocks: 10,
    maxBlocks: 18,
  },
  {
    id: 'level-5',
    number: 5,
    title: 'Efisiensi LOOP',
    subtitle: 'Gunakan blok Ulangi (LOOP) agar kode ringkas dan hemat blok.',
    hint: 'Gunakan blok Ulangi (LOOP) untuk pola langkah yang berulang-ulang.',
    gridSize: 7,
    start: { x: 0, y: 6 },
    startDir: 'E',
    goal: { x: 6, y: 0 },
    obstacles: [
      { x: 2, y: 6 },
      { x: 4, y: 5 },
      { x: 1, y: 3 },
      { x: 5, y: 3 },
      { x: 3, y: 0 },
    ],
    optimalBlocks: 5,
    maxBlocks: 14,
    requireLoop: true,
  },
];

const TURN_LEFT_MAP: Record<Direction, Direction> = {
  N: 'W',
  W: 'S',
  S: 'E',
  E: 'N',
};

const TURN_RIGHT_MAP: Record<Direction, Direction> = {
  N: 'E',
  E: 'S',
  S: 'W',
  W: 'N',
};

const DIR_DELTA: Record<Direction, GridCoord> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};

export function countBlocks(blocks: CommandBlock[]): number {
  let total = 0;
  for (const block of blocks) {
    total += 1;
    if (block.type === 'LOOP' && Array.isArray(block.children)) {
      total += countBlocks(block.children);
    }
  }
  return total;
}

export function hasLoopBlock(blocks: CommandBlock[]): boolean {
  return blocks.some((b) => b.type === 'LOOP' && Array.isArray(b.children) && b.children.length > 0);
}

export function flattenCommands(blocks: CommandBlock[], depth = 0): CommandType[] {
  if (depth > 3) return [];
  const out: CommandType[] = [];
  for (const block of blocks) {
    if (block.type === 'LOOP') {
      const repeats = Math.max(1, Math.min(8, Math.round(block.repeatCount ?? 2)));
      const inner = flattenCommands(block.children ?? [], depth + 1);
      for (let i = 0; i < repeats; i++) {
        for (const cmd of inner) {
          out.push(cmd);
          if (out.length >= 200) return out;
        }
      }
    } else {
      out.push(block.type);
      if (out.length >= 200) return out;
    }
  }
  return out;
}

export function simulateCodingProgram(
  level: CodingLevel,
  blocks: CommandBlock[],
  baseLevelPoints = 150,
  efficiencyBonus = 50,
  elapsedMs = 15000
): SimulationResult {
  const blocksUsed = countBlocks(blocks);
  if (blocksUsed === 0) {
    return {
      success: false,
      reason: 'empty_program',
      steps: [],
      finalPos: { ...level.start },
      finalDir: level.startDir,
      blocksUsed: 0,
      stepsExecuted: 0,
      stars: 0,
      pointsAwarded: 0,
    };
  }

  if (blocksUsed > level.maxBlocks) {
    return {
      success: false,
      reason: 'too_many_blocks',
      steps: [],
      finalPos: { ...level.start },
      finalDir: level.startDir,
      blocksUsed,
      stepsExecuted: 0,
      stars: 0,
      pointsAwarded: 0,
    };
  }

  if (level.requireLoop && !hasLoopBlock(blocks)) {
    return {
      success: false,
      reason: 'loop_required',
      steps: [],
      finalPos: { ...level.start },
      finalDir: level.startDir,
      blocksUsed,
      stepsExecuted: 0,
      stars: 0,
      pointsAwarded: 0,
    };
  }

  const commands = flattenCommands(blocks);
  const obstacleSet = new Set(level.obstacles.map((o) => `${o.x},${o.y}`));
  const steps: SimulationStep[] = [];
  let x = level.start.x;
  let y = level.start.y;
  let dir: Direction = level.startDir;

  for (const action of commands) {
    if (action === 'TURN_LEFT') {
      dir = TURN_LEFT_MAP[dir];
      steps.push({ x, y, dir, action, hitObstacle: false, outOfBounds: false, reachedGoal: x === level.goal.x && y === level.goal.y });
    } else if (action === 'TURN_RIGHT') {
      dir = TURN_RIGHT_MAP[dir];
      steps.push({ x, y, dir, action, hitObstacle: false, outOfBounds: false, reachedGoal: x === level.goal.x && y === level.goal.y });
    } else {
      const delta = DIR_DELTA[dir];
      const mult = action === 'MOVE_BACKWARD' ? -1 : 1;
      const nx = x + delta.x * mult;
      const ny = y + delta.y * mult;

      const outOfBounds = nx < 0 || ny < 0 || nx >= level.gridSize || ny >= level.gridSize;
      if (outOfBounds) {
        steps.push({ x, y, dir, action, hitObstacle: false, outOfBounds: true, reachedGoal: false });
        return {
          success: false,
          reason: 'out_of_bounds',
          steps,
          finalPos: { x, y },
          finalDir: dir,
          blocksUsed,
          stepsExecuted: steps.length,
          stars: 0,
          pointsAwarded: 0,
        };
      }

      if (obstacleSet.has(`${nx},${ny}`)) {
        steps.push({ x: nx, y: ny, dir, action, hitObstacle: true, outOfBounds: false, reachedGoal: false });
        return {
          success: false,
          reason: 'hit_obstacle',
          steps,
          finalPos: { x: nx, y: ny },
          finalDir: dir,
          blocksUsed,
          stepsExecuted: steps.length,
          stars: 0,
          pointsAwarded: 0,
        };
      }

      x = nx;
      y = ny;
      const reachedGoal = x === level.goal.x && y === level.goal.y;
      steps.push({ x, y, dir, action, hitObstacle: false, outOfBounds: false, reachedGoal });

      if (reachedGoal) {
        const efficiencyRatio = Math.min(1, level.optimalBlocks / Math.max(1, blocksUsed));
        const stars = blocksUsed <= level.optimalBlocks + 1 ? 3 : blocksUsed <= level.optimalBlocks + 3 ? 2 : 1;
        const speedBonus = elapsedMs <= 45000 ? Math.round(efficiencyBonus * 0.3) : 0;
        const effPoints = Math.round(efficiencyBonus * 0.7 * efficiencyRatio);
        const pointsAwarded = Math.max(10, Math.round(baseLevelPoints + effPoints + speedBonus));

        return {
          success: true,
          reason: 'goal_reached',
          steps,
          finalPos: { x, y },
          finalDir: dir,
          blocksUsed,
          stepsExecuted: steps.length,
          stars,
          pointsAwarded,
        };
      }
    }
  }

  return {
    success: false,
    reason: 'did_not_reach_goal',
    steps,
    finalPos: { x, y },
    finalDir: dir,
    blocksUsed,
    stepsExecuted: steps.length,
    stars: 0,
    pointsAwarded: 0,
  };
}
