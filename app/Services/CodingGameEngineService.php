<?php

namespace App\Services;

class CodingGameEngineService
{
    public const LEVELS = [
        'level-1' => [
            'id' => 'level-1',
            'number' => 1,
            'title' => 'Langkah Pertama',
            'subtitle' => 'Pergerakan lurus menuju titik tujuan.',
            'hint' => 'Gunakan blok Maju untuk menggerakkan robot edukasi ke bendera hijau.',
            'gridSize' => 5,
            'start' => ['x' => 0, 'y' => 2],
            'startDir' => 'E',
            'goal' => ['x' => 3, 'y' => 2],
            'obstacles' => [],
            'optimalBlocks' => 3,
            'maxBlocks' => 8,
            'requireLoop' => false,
        ],
        'level-2' => [
            'id' => 'level-2',
            'number' => 2,
            'title' => 'Navigasi Belok',
            'subtitle' => 'Kombinasi maju, belok kiri, dan belok kanan.',
            'hint' => 'Berjalanlah ke timur lalu belok ke utara menuju tujuan.',
            'gridSize' => 5,
            'start' => ['x' => 0, 'y' => 4],
            'startDir' => 'E',
            'goal' => ['x' => 3, 'y' => 1],
            'obstacles' => [
                ['x' => 1, 'y' => 2],
                ['x' => 2, 'y' => 2],
            ],
            'optimalBlocks' => 7,
            'maxBlocks' => 12,
            'requireLoop' => false,
        ],
        'level-3' => [
            'id' => 'level-3',
            'number' => 3,
            'title' => 'Hindari Rintangan',
            'subtitle' => 'Menghindari rintangan di jalur utama.',
            'hint' => 'Rintangan menghalangi jalan tengah. Cari jalur memutar yang aman.',
            'gridSize' => 6,
            'start' => ['x' => 0, 'y' => 3],
            'startDir' => 'E',
            'goal' => ['x' => 5, 'y' => 3],
            'obstacles' => [
                ['x' => 2, 'y' => 3],
                ['x' => 3, 'y' => 3],
                ['x' => 2, 'y' => 2],
                ['x' => 4, 'y' => 4],
            ],
            'optimalBlocks' => 9,
            'maxBlocks' => 16,
            'requireLoop' => false,
        ],
        'level-4' => [
            'id' => 'level-4',
            'number' => 4,
            'title' => 'Kombinasi Cerdas',
            'subtitle' => 'Kombinasi maju, mundur, dan belokan presisi.',
            'hint' => 'Perhatikan arah hadap karakter sebelum menentukan belokan.',
            'gridSize' => 6,
            'start' => ['x' => 1, 'y' => 5],
            'startDir' => 'N',
            'goal' => ['x' => 4, 'y' => 0],
            'obstacles' => [
                ['x' => 1, 'y' => 3],
                ['x' => 2, 'y' => 3],
                ['x' => 3, 'y' => 2],
                ['x' => 4, 'y' => 2],
                ['x' => 0, 'y' => 1],
            ],
            'optimalBlocks' => 10,
            'maxBlocks' => 18,
            'requireLoop' => false,
        ],
        'level-5' => [
            'id' => 'level-5',
            'number' => 5,
            'title' => 'Efisiensi LOOP',
            'subtitle' => 'Gunakan blok Ulangi (LOOP) agar kode ringkas dan hemat blok.',
            'hint' => 'Gunakan blok Ulangi (LOOP) untuk pola langkah yang berulang-ulang.',
            'gridSize' => 7,
            'start' => ['x' => 0, 'y' => 6],
            'startDir' => 'E',
            'goal' => ['x' => 6, 'y' => 0],
            'obstacles' => [
                ['x' => 2, 'y' => 6],
                ['x' => 4, 'y' => 5],
                ['x' => 1, 'y' => 3],
                ['x' => 5, 'y' => 3],
                ['x' => 3, 'y' => 0],
            ],
            'optimalBlocks' => 5,
            'maxBlocks' => 14,
            'requireLoop' => true,
        ],
    ];

    private const TURN_LEFT = ['N' => 'W', 'W' => 'S', 'S' => 'E', 'E' => 'N'];
    private const TURN_RIGHT = ['N' => 'E', 'E' => 'S', 'S' => 'W', 'W' => 'N'];
    private const DIR_DELTA = [
        'N' => ['x' => 0, 'y' => -1],
        'E' => ['x' => 1, 'y' => 0],
        'S' => ['x' => 0, 'y' => 1],
        'W' => ['x' => -1, 'y' => 0],
    ];

    public function getLevels(): array
    {
        return array_values(self::LEVELS);
    }

    public function getLevel(string $levelId): ?array
    {
        return self::LEVELS[$levelId] ?? null;
    }

    public function countBlocks(array $blocks): int
    {
        $total = 0;
        foreach ($blocks as $block) {
            if (! is_array($block)) {
                continue;
            }
            $total++;
            if (($block['type'] ?? '') === 'LOOP' && ! empty($block['children']) && is_array($block['children'])) {
                $total += $this->countBlocks($block['children']);
            }
        }

        return $total;
    }

    public function hasLoopBlock(array $blocks): bool
    {
        foreach ($blocks as $block) {
            if (! is_array($block)) {
                continue;
            }
            if (($block['type'] ?? '') === 'LOOP' && ! empty($block['children']) && is_array($block['children'])) {
                return true;
            }
        }

        return false;
    }

    public function flattenCommands(array $blocks, int $depth = 0): array
    {
        if ($depth > 3) {
            return [];
        }

        $out = [];
        foreach ($blocks as $block) {
            if (! is_array($block)) {
                continue;
            }
            $type = $block['type'] ?? '';
            if ($type === 'LOOP') {
                $repeats = max(1, min(8, (int) round($block['repeatCount'] ?? 2)));
                $inner = $this->flattenCommands($block['children'] ?? [], $depth + 1);
                for ($i = 0; $i < $repeats; $i++) {
                    foreach ($inner as $cmd) {
                        $out[] = $cmd;
                        if (count($out) >= 200) {
                            return $out;
                        }
                    }
                }
            } elseif (in_array($type, ['MOVE_FORWARD', 'TURN_LEFT', 'TURN_RIGHT', 'MOVE_BACKWARD'], true)) {
                $out[] = $type;
                if (count($out) >= 200) {
                    return $out;
                }
            }
        }

        return $out;
    }

    public function simulate(
        string $levelId,
        array $blocks,
        int $baseLevelPoints = 150,
        int $efficiencyBonus = 50,
        int $elapsedMs = 15000
    ): array {
        $level = $this->getLevel($levelId);
        if (! $level) {
            return ['success' => false, 'reason' => 'invalid_level', 'blocksUsed' => 0, 'stepsExecuted' => 0, 'stars' => 0, 'pointsAwarded' => 0, 'steps' => []];
        }

        $blocksUsed = $this->countBlocks($blocks);
        if ($blocksUsed === 0) {
            return ['success' => false, 'reason' => 'empty_program', 'blocksUsed' => 0, 'stepsExecuted' => 0, 'stars' => 0, 'pointsAwarded' => 0, 'steps' => []];
        }

        if ($blocksUsed > $level['maxBlocks']) {
            return ['success' => false, 'reason' => 'too_many_blocks', 'blocksUsed' => $blocksUsed, 'stepsExecuted' => 0, 'stars' => 0, 'pointsAwarded' => 0, 'steps' => []];
        }

        if ($level['requireLoop'] && ! $this->hasLoopBlock($blocks)) {
            return ['success' => false, 'reason' => 'loop_required', 'blocksUsed' => $blocksUsed, 'stepsExecuted' => 0, 'stars' => 0, 'pointsAwarded' => 0, 'steps' => []];
        }

        $commands = $this->flattenCommands($blocks);
        $obstacleSet = [];
        foreach ($level['obstacles'] as $obs) {
            $obstacleSet[$obs['x'].','.$obs['y']] = true;
        }

        $steps = [];
        $x = $level['start']['x'];
        $y = $level['start']['y'];
        $dir = $level['startDir'];

        foreach ($commands as $action) {
            if ($action === 'TURN_LEFT') {
                $dir = self::TURN_LEFT[$dir];
                $steps[] = ['x' => $x, 'y' => $y, 'dir' => $dir, 'action' => $action, 'hitObstacle' => false, 'outOfBounds' => false, 'reachedGoal' => $x === $level['goal']['x'] && $y === $level['goal']['y']];
            } elseif ($action === 'TURN_RIGHT') {
                $dir = self::TURN_RIGHT[$dir];
                $steps[] = ['x' => $x, 'y' => $y, 'dir' => $dir, 'action' => $action, 'hitObstacle' => false, 'outOfBounds' => false, 'reachedGoal' => $x === $level['goal']['x'] && $y === $level['goal']['y']];
            } else {
                $delta = self::DIR_DELTA[$dir];
                $mult = $action === 'MOVE_BACKWARD' ? -1 : 1;
                $nx = $x + ($delta['x'] * $mult);
                $ny = $y + ($delta['y'] * $mult);

                if ($nx < 0 || $ny < 0 || $nx >= $level['gridSize'] || $ny >= $level['gridSize']) {
                    $steps[] = ['x' => $x, 'y' => $y, 'dir' => $dir, 'action' => $action, 'hitObstacle' => false, 'outOfBounds' => true, 'reachedGoal' => false];

                    return ['success' => false, 'reason' => 'out_of_bounds', 'blocksUsed' => $blocksUsed, 'stepsExecuted' => count($steps), 'stars' => 0, 'pointsAwarded' => 0, 'steps' => $steps];
                }

                if (isset($obstacleSet[$nx.','.$ny])) {
                    $steps[] = ['x' => $nx, 'y' => $ny, 'dir' => $dir, 'action' => $action, 'hitObstacle' => true, 'outOfBounds' => false, 'reachedGoal' => false];

                    return ['success' => false, 'reason' => 'hit_obstacle', 'blocksUsed' => $blocksUsed, 'stepsExecuted' => count($steps), 'stars' => 0, 'pointsAwarded' => 0, 'steps' => $steps];
                }

                $x = $nx;
                $y = $ny;
                $reachedGoal = ($x === $level['goal']['x'] && $y === $level['goal']['y']);
                $steps[] = ['x' => $x, 'y' => $y, 'dir' => $dir, 'action' => $action, 'hitObstacle' => false, 'outOfBounds' => false, 'reachedGoal' => $reachedGoal];

                if ($reachedGoal) {
                    $efficiencyRatio = min(1.0, $level['optimalBlocks'] / max(1, $blocksUsed));
                    $stars = $blocksUsed <= $level['optimalBlocks'] + 1 ? 3 : ($blocksUsed <= $level['optimalBlocks'] + 3 ? 2 : 1);
                    $speedBonus = $elapsedMs <= 45000 ? (int) round($efficiencyBonus * 0.3) : 0;
                    $effPoints = (int) round($efficiencyBonus * 0.7 * $efficiencyRatio);
                    $pointsAwarded = max(10, (int) round($baseLevelPoints + $effPoints + $speedBonus));

                    return [
                        'success' => true,
                        'reason' => 'goal_reached',
                        'blocksUsed' => $blocksUsed,
                        'stepsExecuted' => count($steps),
                        'stars' => $stars,
                        'pointsAwarded' => $pointsAwarded,
                        'steps' => $steps,
                    ];
                }
            }
        }

        return ['success' => false, 'reason' => 'did_not_reach_goal', 'blocksUsed' => $blocksUsed, 'stepsExecuted' => count($steps), 'stars' => 0, 'pointsAwarded' => 0, 'steps' => $steps];
    }

    public function signResult(array $payload): string
    {
        return hash_hmac('sha256', json_encode($payload, JSON_THROW_ON_ERROR), (string) config('app.key'));
    }
}
