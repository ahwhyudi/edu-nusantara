<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AudioAsset;
use App\Models\CharacterDialog;
use App\Models\CodingGameConfig;
use App\Models\LiveSession;
use App\Models\TrainingEvent;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class EventController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:140'],
            'description' => ['nullable', 'string', 'max:1000'],
            'event_date' => ['required', 'string', 'max:40'],
            'access_code' => ['required', 'string', 'min:4', 'max:16', 'alpha_num', 'unique:training_events,access_code'],
            'status' => ['required', 'in:draft,active,paused,finished'],
            'require_pin' => ['nullable', 'boolean'],
        ]);

        $event = TrainingEvent::create([
            'title' => $data['title'],
            'description' => $data['description'] ?? '',
            'event_date' => $data['event_date'],
            'access_code' => strtoupper($data['access_code']),
            'status' => $data['status'],
            'require_pin' => $request->boolean('require_pin'),
            'owner_id' => $request->user()->id,
            'participant_count' => 0,
        ]);

        LiveSession::create(['event_id' => $event->id]);
        CodingGameConfig::create([
            'event_id' => $event->id,
            'enabled_levels' => ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
            'base_level_points' => 150,
            'efficiency_bonus' => 50,
        ]);

        $defaultDialogs = [
            ['cue' => 'opening', 'host_a_line' => 'Halo, Bapak dan Ibu Guru! Selamat datang di kegiatan pelatihan hari ini.', 'host_b_line' => 'Sudah siap belajar, bermain, dan mengumpulkan poin?'],
            ['cue' => 'before_quiz', 'host_a_line' => 'Perhatikan pertanyaannya dengan baik. Jawab cepat dan tepat!', 'host_b_line' => 'Semakin cepat dan benar, semakin besar bonus kecepatannya!'],
            ['cue' => 'correct_answer', 'host_a_line' => 'Luar biasa! Jawaban Anda benar!', 'host_b_line' => 'Pertahankan! Poin Anda terus bertambah!'],
            ['cue' => 'wrong_answer', 'host_a_line' => 'Belum tepat. Jangan menyerah, masih ada kesempatan berikutnya!', 'host_b_line' => 'Mari simak pembahasan singkatnya!'],
            ['cue' => 'coding_game', 'host_a_line' => 'Waktunya tantangan Coding Game! Susun blok perintah dengan efisien.', 'host_b_line' => 'Raih 3 bintang dengan jumlah blok paling optimal!'],
            ['cue' => 'leaderboard', 'host_a_line' => 'Berikut adalah peringkat sementara peserta!', 'host_b_line' => 'Persaingan semakin seru!'],
            ['cue' => 'closing', 'host_a_line' => 'Terima kasih atas partisipasi aktif Bapak dan Ibu Guru!', 'host_b_line' => 'Sampai jumpa pada pelatihan berikutnya!'],
        ];
        foreach ($defaultDialogs as $d) {
            CharacterDialog::create($d + ['event_id' => $event->id]);
        }

        $audioSlots = [
            ['slot' => 'opening', 'title' => 'Musik Pembukaan Semangat'],
            ['slot' => 'presentation', 'title' => 'Musik Latar Presentasi Tenang'],
            ['slot' => 'quiz', 'title' => 'Musik Kompetisi Kuis'],
            ['slot' => 'countdown', 'title' => 'Efek Hitung Mundur'],
            ['slot' => 'correct', 'title' => 'Efek Jawaban Benar'],
            ['slot' => 'wrong', 'title' => 'Efek Jawaban Kurang Tepat'],
            ['slot' => 'game', 'title' => 'Musik Tantangan Coding Game'],
            ['slot' => 'victory', 'title' => 'Efek Kemenangan'],
            ['slot' => 'leaderboard', 'title' => 'Musik Pengumuman Peringkat'],
            ['slot' => 'closing', 'title' => 'Musik Penutupan Hangat'],
        ];
        foreach ($audioSlots as $a) {
            AudioAsset::create($a + ['event_id' => $event->id, 'source_type' => 'synth', 'volume' => 0.25, 'enabled' => true]);
        }

        $request->session()->put('admin_active_event_id', $event->id);

        return redirect()->route('admin.dashboard', ['event_id' => $event->id, 'tab' => 'events'])
            ->with('status', "Kegiatan \"{$event->title}\" berhasil dibuat dengan kode {$event->access_code}.");
    }

    public function update(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:140'],
            'description' => ['nullable', 'string', 'max:1000'],
            'event_date' => ['required', 'string', 'max:40'],
            'status' => ['required', 'in:draft,active,paused,finished'],
            'require_pin' => ['nullable', 'boolean'],
        ]);

        $event->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? '',
            'event_date' => $data['event_date'],
            'status' => $data['status'],
            'require_pin' => $request->boolean('require_pin'),
        ]);

        return back()->with('status', 'Data kegiatan berhasil diperbarui.');
    }

    public function duplicate(Request $request, TrainingEvent $event): RedirectResponse
    {
        $suffix = strtoupper(substr(bin2hex(random_bytes(2)), 0, 3));
        $newCode = substr(preg_replace('/[^A-Z0-9]/', '', strtoupper($event->access_code)) ?: 'EVT', 0, 12).$suffix;

        $copy = TrainingEvent::create([
            'title' => $event->title.' (Salinan)',
            'description' => $event->description,
            'event_date' => $event->event_date,
            'access_code' => $newCode,
            'status' => 'draft',
            'require_pin' => $event->require_pin,
            'owner_id' => $request->user()->id,
            'participant_count' => 0,
        ]);

        LiveSession::create(['event_id' => $copy->id]);
        $origCfg = CodingGameConfig::where('event_id', $event->id)->first();
        CodingGameConfig::create([
            'event_id' => $copy->id,
            'enabled_levels' => $origCfg?->enabled_levels ?? ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
            'base_level_points' => $origCfg?->base_level_points ?? 150,
            'efficiency_bonus' => $origCfg?->efficiency_bonus ?? 50,
        ]);

        foreach (CharacterDialog::where('event_id', $event->id)->get() as $d) {
            CharacterDialog::create([
                'event_id' => $copy->id,
                'cue' => $d->cue,
                'host_a_line' => $d->host_a_line,
                'host_b_line' => $d->host_b_line,
            ]);
        }

        foreach (AudioAsset::where('event_id', $event->id)->get() as $a) {
            AudioAsset::create([
                'event_id' => $copy->id,
                'slot' => $a->slot,
                'title' => $a->title,
                'source_type' => $a->source_type,
                'audio_url' => $a->audio_url,
                'storage_path' => $a->storage_path,
                'volume' => $a->volume,
                'enabled' => $a->enabled,
            ]);
        }

        $request->session()->put('admin_active_event_id', $copy->id);

        return redirect()->route('admin.dashboard', ['event_id' => $copy->id, 'tab' => 'events'])
            ->with('status', "Kegiatan diduplikasi dengan kode {$copy->access_code}.");
    }

    public function destroy(TrainingEvent $event): RedirectResponse
    {
        $title = $event->title;
        $event->delete();

        return redirect()->route('admin.dashboard', ['tab' => 'events'])
            ->with('status', "Kegiatan \"{$title}\" telah dihapus.");
    }
}
