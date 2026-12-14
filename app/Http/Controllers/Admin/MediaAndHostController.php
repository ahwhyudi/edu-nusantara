<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AudioAsset;
use App\Models\CharacterDialog;
use App\Models\TrainingEvent;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class MediaAndHostController extends Controller
{
    public function updateDialog(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'cue' => ['required', 'in:opening,before_quiz,correct_answer,wrong_answer,coding_game,leaderboard,closing'],
            'host_a_line' => ['required', 'string', 'max:400'],
            'host_b_line' => ['nullable', 'string', 'max:400'],
        ]);

        CharacterDialog::updateOrCreate(
            ['event_id' => $event->id, 'cue' => $data['cue']],
            [
                'host_a_line' => $data['host_a_line'],
                'host_b_line' => $data['host_b_line'] ?? null,
            ]
        );

        return back()->with('status', "Naskah dialog host untuk momen \"{$data['cue']}\" berhasil disimpan.");
    }

    public function updateAudio(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'slot' => ['required', 'in:opening,presentation,quiz,countdown,correct,wrong,game,victory,leaderboard,closing'],
            'title' => ['required', 'string', 'max:160'],
            'source_type' => ['required', 'in:synth,url,upload'],
            'audio_url' => ['nullable', 'string', 'max:500'],
            'audio_file' => ['nullable', 'file', 'mimes:mp3,wav,ogg,m4a', 'max:15360'],
            'volume' => ['required', 'numeric', 'min:0', 'max:1'],
            'enabled' => ['nullable', 'boolean'],
        ]);

        $existing = AudioAsset::where('event_id', $event->id)->where('slot', $data['slot'])->first();
        $audioUrl = $data['audio_url'] ?? $existing?->audio_url;
        $storagePath = $existing?->storage_path;

        if ($request->hasFile('audio_file')) {
            $storagePath = $request->file('audio_file')->store("audio/{$event->id}", 'public');
            $audioUrl = \App\Services\PresentationProcessorService::publicStorageUrl($storagePath);
            $data['source_type'] = 'upload';
        }

        AudioAsset::updateOrCreate(
            ['event_id' => $event->id, 'slot' => $data['slot']],
            [
                'title' => $data['title'],
                'source_type' => $data['source_type'],
                'audio_url' => $audioUrl,
                'storage_path' => $storagePath,
                'volume' => (float) $data['volume'],
                'enabled' => $request->boolean('enabled'),
            ]
        );

        return back()->with('status', "Pengaturan audio \"{$data['title']}\" berhasil diperbarui.");
    }
}
