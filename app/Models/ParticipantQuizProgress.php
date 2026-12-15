<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ParticipantQuizProgress extends Model
{
    protected $table = 'participant_quiz_progress';

    protected $fillable = [
        'event_id',
        'quiz_id',
        'participant_id',
        'session_started_at_ms',
        'question_started_at_ms',
    ];

    protected function casts(): array
    {
        return [
            'session_started_at_ms' => 'integer',
            'question_started_at_ms' => 'array',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(TrainingEvent::class, 'event_id');
    }

    public function quiz(): BelongsTo
    {
        return $this->belongsTo(Quiz::class, 'quiz_id');
    }

    public function participant(): BelongsTo
    {
        return $this->belongsTo(Participant::class, 'participant_id');
    }
}
