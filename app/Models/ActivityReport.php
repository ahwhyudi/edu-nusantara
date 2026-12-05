<?php

namespace App\Models;

use App\Models\TrainingEvent;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ActivityReport extends Model
{
    protected $fillable = [
        'event_id',
        'title',
        'summary_notes',
        'total_participants',
        'total_quiz_answers',
        'total_game_completions',
        'generated_by_id',
    ];

    protected function casts(): array
    {
        return [
            'total_participants' => 'integer',
            'total_quiz_answers' => 'integer',
            'total_game_completions' => 'integer',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(TrainingEvent::class, 'event_id');
    }

    public function generatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'generated_by_id');
    }
}
