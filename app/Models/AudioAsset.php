<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AudioAsset extends Model
{
    protected $fillable = [
        'event_id',
        'slot',
        'title',
        'source_type',
        'audio_url',
        'storage_path',
        'volume',
        'enabled',
    ];

    protected function casts(): array
    {
        return [
            'volume' => 'float',
            'enabled' => 'boolean',
        ];
    }
}
