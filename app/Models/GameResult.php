<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GameResult extends Model
{
    protected $fillable = [
        'event_id',
        'level_id',
        'participant_id',
        'participant_name',
        'blocks_used',
        'steps_executed',
        'elapsed_ms',
        'stars',
        'points_awarded',
        'verification_sig',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'blocks_used' => 'integer',
            'steps_executed' => 'integer',
            'elapsed_ms' => 'integer',
            'stars' => 'integer',
            'points_awarded' => 'integer',
            'completed_at' => 'datetime',
        ];
    }

    public function participant(): BelongsTo
    {
        return $this->belongsTo(Participant::class, 'participant_id');
    }
}
