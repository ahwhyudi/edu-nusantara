<?php

namespace App\Models;

use App\Models\TrainingEvent;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PresentationSlide extends Model
{
    protected $fillable = [
        'event_id',
        'source_deck_id',
        'order_index',
        'template',
        'render_mode',
        'title',
        'subtitle',
        'body_text',
        'image_url',
        'thumbnail_url',
        'video_url',
        'bg_color',
        'text_color',
        'module_title',
        'page_number',
        'aspect_ratio',
        'attachment_label',
        'attachment_url',
        'presenter_notes',
        'host_dialog',
        'host_speaker',
    ];

    protected function casts(): array
    {
        return [
            'order_index' => 'integer',
            'page_number' => 'integer',
            'aspect_ratio' => 'float',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(TrainingEvent::class, 'event_id');
    }

    public function deck(): BelongsTo
    {
        return $this->belongsTo(PresentationDeck::class, 'source_deck_id');
    }
}
