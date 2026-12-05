<?php

namespace App\Models;

use App\Models\TrainingEvent;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Participant extends Model
{
    protected $fillable = [
        'event_id',
        'participant_code',
        'full_name',
        'institution',
        'city',
        'province',
        'group_name',
        'has_pin',
        'pin_hash',
        'is_online',
        'last_seen_at',
    ];

    protected $hidden = [
        'pin_hash',
    ];

    protected function casts(): array
    {
        return [
            'has_pin' => 'boolean',
            'is_online' => 'boolean',
            'last_seen_at' => 'datetime',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(TrainingEvent::class, 'event_id');
    }
}
