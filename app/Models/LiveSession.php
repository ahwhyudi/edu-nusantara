<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LiveSession extends Model
{
    protected $fillable = [
        'event_id',
        'mode',
        'session_status',
        'active_slide_id',
        'active_slide_index',
        'active_quiz_id',
        'active_question_id',
        'quiz_state',
        'quiz_started_at_ms',
        'quiz_paused_at_ms',
        'quiz_challenge_token',
        'quiz_sync_immediate',
        'quiz_duration_mode',
        'quiz_session_duration_seconds',
        'active_game_level_id',
        'game_state',
        'leaderboard_visible',
        'leaderboard_mode',
        'hide_scores_temporarily',
        'host_speaker',
        'host_expression',
        'host_dialog_text',
        'music_track',
        'music_enabled',
        'sfx_enabled',
    ];

    protected function casts(): array
    {
        return [
            'active_slide_index' => 'integer',
            'quiz_started_at_ms' => 'integer',
            'quiz_paused_at_ms' => 'integer',
            'quiz_sync_immediate' => 'boolean',
            'quiz_session_duration_seconds' => 'integer',
            'leaderboard_visible' => 'boolean',
            'hide_scores_temporarily' => 'boolean',
            'music_enabled' => 'boolean',
            'sfx_enabled' => 'boolean',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(TrainingEvent::class, 'event_id');
    }
}
