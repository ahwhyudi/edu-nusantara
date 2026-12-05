<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LeaderboardEntry extends Model
{
    protected $fillable = [
        'event_id',
        'participant_id',
        'full_name',
        'institution',
        'quiz_points',
        'speed_bonus_total',
        'game_points',
        'total_points',
        'previous_rank',
    ];

    protected function casts(): array
    {
        return [
            'quiz_points' => 'integer',
            'speed_bonus_total' => 'integer',
            'game_points' => 'integer',
            'total_points' => 'integer',
            'previous_rank' => 'integer',
        ];
    }

    public function participant(): BelongsTo
    {
        return $this->belongsTo(Participant::class, 'participant_id');
    }
}
