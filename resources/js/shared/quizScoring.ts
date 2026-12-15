import type { QuestionType, SpeedFormula } from './types.ts';

export interface QuizGradeInput {
  questionType: QuestionType;
  submittedAnswer: string;
  correctAnswer: string;
  basePoints: number;
  maxSpeedBonus: number;
  speedFormula: SpeedFormula;
  durationSeconds: number;
  responseMs: number;
  sessionDurationSeconds?: number;
  sessionElapsedMs?: number;
}

export interface QuizGradeResult {
  isCorrect: boolean;
  isWithinTime: boolean;
  basePoints: number;
  speedBonus: number;
  totalPoints: number;
}

export function normalizeAnswerText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function isAnswerMatch(
  questionType: QuestionType,
  submitted: string,
  correct: string
): boolean {
  const normSub = normalizeAnswerText(submitted);
  const normCor = normalizeAnswerText(correct);
  if (!normSub || !normCor) return false;

  if (questionType === 'true_false') {
    const mapTrue = new Set(['benar', 'true', 'ya', 'b', '1']);
    const mapFalse = new Set(['salah', 'false', 'tidak', 's', '0']);
    if (mapTrue.has(normCor)) return mapTrue.has(normSub);
    if (mapFalse.has(normCor)) return mapFalse.has(normSub);
  }

  return normSub === normCor;
}

export function calculateSpeedBonus(
  maxBonus: number,
  durationSeconds: number,
  responseMs: number,
  formula: SpeedFormula
): number {
  if (maxBonus <= 0 || durationSeconds <= 0) return 0;
  const durationMs = durationSeconds * 1000;
  const clampedMs = Math.max(0, Math.min(responseMs, durationMs));
  const remainingRatio = (durationMs - clampedMs) / durationMs;

  if (remainingRatio <= 0) return 0;

  if (formula === 'tiered') {
    if (remainingRatio >= 0.7) return maxBonus;
    if (remainingRatio >= 0.4) return Math.round(maxBonus * 0.5);
    return Math.max(1, Math.round(maxBonus * 0.1));
  }

  if (formula === 'exponential') {
    return Math.round(maxBonus * Math.pow(remainingRatio, 2));
  }

  // Default: linear speed bonus
  return Math.round(maxBonus * remainingRatio);
}

export function gradeQuizSubmission(input: QuizGradeInput): QuizGradeResult {
  const useSessionLimit =
    typeof input.sessionDurationSeconds === 'number' &&
    input.sessionDurationSeconds > 0 &&
    typeof input.sessionElapsedMs === 'number';

  const isWithinTime = useSessionLimit
    ? input.sessionElapsedMs! >= 0 &&
      input.sessionElapsedMs! <= input.sessionDurationSeconds! * 1000 + 2000
    : input.responseMs >= 0 && input.responseMs <= input.durationSeconds * 1000 + 1500;

  if (!isWithinTime) {
    return {
      isCorrect: false,
      isWithinTime: false,
      basePoints: 0,
      speedBonus: 0,
      totalPoints: 0,
    };
  }

  const isCorrect = isAnswerMatch(
    input.questionType,
    input.submittedAnswer,
    input.correctAnswer
  );

  if (!isCorrect) {
    return {
      isCorrect: false,
      isWithinTime: true,
      basePoints: 0,
      speedBonus: 0,
      totalPoints: 0,
    };
  }

  const basePoints = Math.max(0, Math.round(input.basePoints));
  const speedBonus = calculateSpeedBonus(
    input.maxSpeedBonus,
    input.durationSeconds,
    input.responseMs,
    input.speedFormula
  );

  return {
    isCorrect: true,
    isWithinTime: true,
    basePoints,
    speedBonus,
    totalPoints: basePoints + speedBonus,
  };
}
