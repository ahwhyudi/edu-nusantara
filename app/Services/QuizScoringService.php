<?php

namespace App\Services;

class QuizScoringService
{
    public function normalizeAnswerText(string $raw): string
    {
        $trimmed = trim(mb_strtolower($raw, 'UTF-8'));

        return preg_replace('/\s+/', ' ', $trimmed) ?? '';
    }

    public function isAnswerMatch(string $questionType, string $submitted, string $correct): bool
    {
        $normSub = $this->normalizeAnswerText($submitted);
        $normCor = $this->normalizeAnswerText($correct);

        if ($normSub === '' || $normCor === '') {
            return false;
        }

        if ($questionType === 'true_false') {
            $mapTrue = ['benar', 'true', 'ya', 'b', '1'];
            $mapFalse = ['salah', 'false', 'tidak', 's', '0'];

            if (in_array($normCor, $mapTrue, true)) {
                return in_array($normSub, $mapTrue, true);
            }
            if (in_array($normCor, $mapFalse, true)) {
                return in_array($normSub, $mapFalse, true);
            }
        }

        return $normSub === $normCor;
    }

    public function calculateSpeedBonus(
        int $maxBonus,
        int $durationSeconds,
        int $responseMs,
        string $formula = 'linear'
    ): int {
        if ($maxBonus <= 0 || $durationSeconds <= 0) {
            return 0;
        }

        $durationMs = $durationSeconds * 1000;
        $clampedMs = max(0, min($responseMs, $durationMs));
        $remainingRatio = ($durationMs - $clampedMs) / $durationMs;

        if ($remainingRatio <= 0) {
            return 0;
        }

        if ($formula === 'tiered') {
            if ($remainingRatio >= 0.7) {
                return $maxBonus;
            }
            if ($remainingRatio >= 0.4) {
                return (int) round($maxBonus * 0.5);
            }

            return max(1, (int) round($maxBonus * 0.1));
        }

        if ($formula === 'exponential') {
            return (int) round($maxBonus * pow($remainingRatio, 2));
        }

        return (int) round($maxBonus * $remainingRatio);
    }

    public function gradeSubmission(
        string $questionType,
        string $submittedAnswer,
        string $correctAnswer,
        int $basePoints,
        int $maxSpeedBonus,
        string $speedFormula,
        int $durationSeconds,
        int $responseMs,
        ?int $sessionDurationSeconds = null,
        ?int $sessionElapsedMs = null
    ): array {
        $useSessionLimit = $sessionDurationSeconds !== null && $sessionDurationSeconds > 0 && $sessionElapsedMs !== null;
        $isWithinTime = $useSessionLimit
            ? ($sessionElapsedMs >= 0 && $sessionElapsedMs <= ($sessionDurationSeconds * 1000) + 2000)
            : ($responseMs >= 0 && $responseMs <= ($durationSeconds * 1000) + 1500);

        if (! $isWithinTime) {
            return [
                'isCorrect' => false,
                'isWithinTime' => false,
                'basePoints' => 0,
                'speedBonus' => 0,
                'totalPoints' => 0,
            ];
        }

        $isCorrect = $this->isAnswerMatch($questionType, $submittedAnswer, $correctAnswer);

        if (! $isCorrect) {
            return [
                'isCorrect' => false,
                'isWithinTime' => true,
                'basePoints' => 0,
                'speedBonus' => 0,
                'totalPoints' => 0,
            ];
        }

        $cleanBase = max(0, $basePoints);
        $speedBonus = $this->calculateSpeedBonus($maxSpeedBonus, $durationSeconds, $responseMs, $speedFormula);

        return [
            'isCorrect' => true,
            'isWithinTime' => true,
            'basePoints' => $cleanBase,
            'speedBonus' => $speedBonus,
            'totalPoints' => $cleanBase + $speedBonus,
        ];
    }

    public function signResult(array $payload): string
    {
        return hash_hmac('sha256', json_encode($payload, JSON_THROW_ON_ERROR), (string) config('app.key'));
    }
}
