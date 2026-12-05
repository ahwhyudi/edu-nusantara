<?php

namespace App\Models;

use App\Models\TrainingEvent;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CodingGameConfig extends Model
{
    protected $fillable = [
        'event_id',
        'enabled_levels',
        'base_level_points',
        'efficiency_bonus',
    ];

    protected function casts(): array
    {
        return [
            'enabled_levels' => 'array',
            'base_level_points' => 'integer',
            'efficiency_bonus' => 'integer',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(TrainingEvent::class, 'event_id');
    }
}
