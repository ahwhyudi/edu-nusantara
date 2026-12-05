<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class QuizQuestion extends Model
{
    protected $fillable = [
        'event_id',
        'quiz_id',
        'order_index',
        'type',
        'prompt',
        'options',
        'image_url',
        'duration_seconds',
        'base_points',
        'max_speed_bonus',
        'speed_formula',
        'correct_answer',
        'explanation',
    ];

    protected $hidden = [
        'correct_answer',
    ];

    protected function casts(): array
    {
        return [
            'order_index' => 'integer',
            'options' => 'array',
            'duration_seconds' => 'integer',
            'base_points' => 'integer',
            'max_speed_bonus' => 'integer',
        ];
    }

    public function quiz(): BelongsTo
    {
        return $this->belongsTo(Quiz::class, 'quiz_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(QuizAnswer::class, 'question_id');
    }
}
