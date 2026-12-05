<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CodingGameConfig;
use App\Models\GameResult;
use App\Models\LeaderboardEntry;
use App\Models\TrainingEvent;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CodingGameController extends Controller
{
    public function updateConfig(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'enabled_levels' => ['required', 'array', 'min:1'],
            'enabled_levels.*' => ['in:level-1,level-2,level-3,level-4,level-5'],
            'base_level_points' => ['required', 'integer', 'min:50', 'max:1000'],
            'efficiency_bonus' => ['required', 'integer', 'min:0', 'max:500'],
        ]);

        CodingGameConfig::updateOrCreate(
            ['event_id' => $event->id],
            [
                'enabled_levels' => array_values($data['enabled_levels']),
                'base_level_points' => $data['base_level_points'],
                'efficiency_bonus' => $data['efficiency_bonus'],
            ]
        );

        return back()->with('status', 'Konfigurasi Coding Game berhasil diperbarui.');
    }

    public function resetScores(TrainingEvent $event): RedirectResponse
    {
        DB::transaction(function () use ($event) {
            GameResult::where('event_id', $event->id)->delete();
            $entries = LeaderboardEntry::where('event_id', $event->id)->get();
            foreach ($entries as $entry) {
                $entry->update([
                    'game_points' => 0,
                    'total_points' => $entry->quiz_points,
                ]);
            }
        });

        return back()->with('status', 'Seluruh hasil skor Coding Game peserta pada kegiatan ini telah direset.');
    }
}
