<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class TrainingEvent extends Model
{
    protected $fillable = [
        'title',
        'description',
        'event_date',
        'access_code',
        'status',
        'require_pin',
        'owner_id',
        'participant_count',
    ];

    protected function casts(): array
    {
        return [
            'require_pin' => 'boolean',
            'participant_count' => 'integer',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function liveSession(): HasOne
    {
        return $this->hasOne(LiveSession::class, 'event_id');
    }

    public function participants(): HasMany
    {
        return $this->hasMany(Participant::class, 'event_id');
    }

    public function slides(): HasMany
    {
        return $this->hasMany(PresentationSlide::class, 'event_id')->orderBy('order_index');
    }

    public function decks(): HasMany
    {
        return $this->hasMany(PresentationDeck::class, 'event_id')->latest();
    }

    public function quizzes(): HasMany
    {
        return $this->hasMany(Quiz::class, 'event_id');
    }

    public function codingGameConfig(): HasOne
    {
        return $this->hasOne(CodingGameConfig::class, 'event_id');
    }

    public function leaderboardEntries(): HasMany
    {
        return $this->hasMany(LeaderboardEntry::class, 'event_id')->orderByDesc('total_points');
    }

    public function audioAssets(): HasMany
    {
        return $this->hasMany(AudioAsset::class, 'event_id');
    }

    public function characterDialogs(): HasMany
    {
        return $this->hasMany(CharacterDialog::class, 'event_id');
    }

    public function reports(): HasMany
    {
        return $this->hasMany(ActivityReport::class, 'event_id')->latest();
    }
}
