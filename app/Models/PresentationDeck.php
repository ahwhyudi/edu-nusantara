<?php

namespace App\Models;

use App\Models\PresentationSlide;
use App\Models\TrainingEvent;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PresentationDeck extends Model
{
    protected $fillable = [
        'event_id',
        'title',
        'file_name',
        'file_type',
        'file_size_bytes',
        'original_file_path',
        'original_file_url',
        'conversion_engine',
        'page_count',
        'published',
        'uploaded_by_id',
    ];

    protected function casts(): array
    {
        return [
            'file_size_bytes' => 'integer',
            'page_count' => 'integer',
            'published' => 'boolean',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(TrainingEvent::class, 'event_id');
    }

    public function slides(): HasMany
    {
        return $this->hasMany(PresentationSlide::class, 'source_deck_id')->orderBy('order_index');
    }
}
