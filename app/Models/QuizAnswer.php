<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuizAnswer extends Model
{
    protected $fillable = [
        'event_id',
        'quiz_id',
        'question_id',
        'participant_id',
        'participant_name',
        'answer',
        'is_correct',
        'base_points',
        'speed_bonus',
        'total_points',
        'response_ms',
        'verification_sig',
        'submitted_at',
    ];

    protected function casts(): array
    {
        return [
            'is_correct' => 'boolean',
            'base_points' => 'integer',
            'speed_bonus' => 'integer',
            'total_points' => 'integer',
            'response_ms' => 'integer',
            'submitted_at' => 'datetime',
        ];
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(QuizQuestion::class, 'question_id');
    }

    public function participant(): BelongsTo
    {
        return $this->belongsTo(Participant::class, 'participant_id');
    }
}
