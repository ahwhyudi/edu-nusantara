<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityReport;
use App\Models\AppSetting;
use App\Models\GameResult;
use App\Models\LeaderboardEntry;
use App\Models\QuizAnswer;
use App\Models\TrainingEvent;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportAndSettingsController extends Controller
{
    public function resetLeaderboard(TrainingEvent $event): RedirectResponse
    {
        DB::transaction(function () use ($event) {
            QuizAnswer::where('event_id', $event->id)->delete();
            GameResult::where('event_id', $event->id)->delete();
            LeaderboardEntry::where('event_id', $event->id)->update([
                'quiz_points' => 0,
                'speed_bonus_total' => 0,
                'game_points' => 0,
                'total_points' => 0,
                'previous_rank' => null,
            ]);
        });

        return back()->with('status', 'Seluruh skor kuis, coding game, dan papan peringkat berhasil direset.');
    }

    public function storeReport(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'summary_notes' => ['nullable', 'string', 'max:4000'],
        ]);

        ActivityReport::create([
            'event_id' => $event->id,
            'title' => $data['title'],
            'summary_notes' => $data['summary_notes'] ?? null,
            'total_participants' => $event->participants()->count(),
            'total_quiz_answers' => QuizAnswer::where('event_id', $event->id)->count(),
            'total_game_completions' => GameResult::where('event_id', $event->id)->count(),
            'generated_by_id' => $request->user()?->id,
        ]);

        return back()->with('status', 'Arsip laporan kegiatan berhasil dibuat.');
    }

    public function exportCsv(TrainingEvent $event): StreamedResponse
    {
        $entries = LeaderboardEntry::where('event_id', $event->id)
            ->orderByDesc('total_points')
            ->get();

        $filename = 'laporan-'.$event->access_code.'-'.date('Ymd').'.csv';

        return response()->streamDownload(function () use ($entries) {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Peringkat', 'Nama Peserta', 'Instansi', 'Poin Kuis', 'Bonus Kecepatan', 'Poin Coding Game', 'Total Poin']);
            foreach ($entries as $idx => $entry) {
                fputcsv($out, [
                    $idx + 1,
                    $entry->full_name,
                    $entry->institution,
                    $entry->quiz_points,
                    $entry->speed_bonus_total,
                    $entry->game_points,
                    $entry->total_points,
                ]);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function updateSettings(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'app_name' => ['required', 'string', 'max:80'],
            'tagline' => ['required', 'string', 'max:160'],
            'primary_color' => ['required', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'host_a_name' => ['required', 'string', 'max:60'],
            'host_b_name' => ['required', 'string', 'max:60'],
            'default_music_volume' => ['required', 'numeric', 'min:0', 'max:1'],
            'default_sfx_volume' => ['required', 'numeric', 'min:0', 'max:1'],
            'default_tts_rate' => ['required', 'numeric', 'min:0.6', 'max:1.5'],
            'logo_file' => ['nullable', 'image:allow_svg', 'max:2048'],
        ]);

        $settings = AppSetting::global();
        $logoUrl = $settings->logo_url;
        if ($request->hasFile('logo_file')) {
            $path = $request->file('logo_file')->store('branding', 'public');
            $logoUrl = \App\Services\PresentationProcessorService::publicStorageUrl($path);
        }

        $settings->update([
            'app_name' => $data['app_name'],
            'tagline' => $data['tagline'],
            'logo_url' => $logoUrl,
            'primary_color' => $data['primary_color'],
            'host_a_name' => $data['host_a_name'],
            'host_b_name' => $data['host_b_name'],
            'default_music_volume' => (float) $data['default_music_volume'],
            'default_sfx_volume' => (float) $data['default_sfx_volume'],
            'default_tts_rate' => (float) $data['default_tts_rate'],
        ]);

        return back()->with('status', 'Pengaturan global aplikasi berhasil disimpan.');
    }

    public function storeStaff(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isSuperAdmin(), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'role' => ['required', 'in:admin,presenter'],
        ]);

        User::create([
            'name' => $data['name'],
            'email' => strtolower($data['email']),
            'password' => Hash::make($data['password']),
            'role' => $data['role'],
        ]);

        return back()->with('status', "Akun staf \"{$data['name']}\" berhasil ditambahkan.");
    }

    public function destroyStaff(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isSuperAdmin(), 403);
        if ($user->isSuperAdmin() || (int) $user->id === (int) $request->user()->id) {
            return back()->withErrors(['staff' => 'Akun Super Admin tidak dapat dihapus.']);
        }

        $user->delete();

        return back()->with('status', 'Akun staf berhasil dihapus.');
    }
}
