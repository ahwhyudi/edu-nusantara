<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CharacterDialog extends Model
{
    protected $fillable = [
        'event_id',
        'cue',
        'host_a_line',
        'host_b_line',
    ];
}
