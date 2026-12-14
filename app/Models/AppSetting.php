<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AppSetting extends Model
{
    protected $fillable = [
        'app_name',
        'tagline',
        'logo_path',
        'primary_color',
        'host_a_name',
        'host_b_name',
        'default_music_volume',
        'default_sfx_volume',
        'default_tts_rate',
    ];

    protected function casts(): array
    {
        return [
            'default_music_volume' => 'float',
            'default_sfx_volume' => 'float',
            'default_tts_rate' => 'float',
        ];
    }

    public static function global(): self
    {
        return static::first() ?? static::create([
            'app_name' => 'NusantaraEdu Live',
            'tagline' => 'Platform Pelatihan Guru Interaktif & Gamifikasi Real-Time',
            'primary_color' => '#6D28D9',
            'host_a_name' => 'Kak Raka',
            'host_b_name' => 'Bu Nadia',
            'default_music_volume' => 0.25,
            'default_sfx_volume' => 0.65,
            'default_tts_rate' => 1.0,
        ]);
    }
}
