<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityReport;
use App\Models\AppSetting;
use App\Models\AudioAsset;
use App\Models\CharacterDialog;
use App\Models\CodingGameConfig;
use App\Models\GameResult;
use App\Models\LeaderboardEntry;
use App\Models\LiveSession;
use App\Models\Participant;
use App\Models\PresentationDeck;
use App\Models\PresentationSlide;
use App\Models\Quiz;
use App\Models\QuizAnswer;
use App\Models\TrainingEvent;
use App\Models\User;
use App\Services\CodingGameEngineService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function index(Request $request, CodingGameEngineService $engine): View
    {
        $settings = AppSetting::global();
        $events = TrainingEvent::orderByDesc('id')->get();
        $requestedEventId = $request->query('event_id') ?? $request->session()->get('admin_active_event_id');

        $selectedEvent = $events->firstWhere('id', (int) $requestedEventId) ?? $events->first();
        if ($selectedEvent) {
            $request->session()->put('admin_active_event_id', $selectedEvent->id);
        }

        $tab = (string) $request->query('tab', 'overview');

        $liveSession = null;
        $participants = collect();
        $slides = collect();
        $decks = collect();
        $quizzes = collect();
        $gameConfig = null;
        $gameResults = collect();
        $leaderboard = collect();
        $dialogs = collect();
        $audioAssets = collect();
        $reports = collect();
        $quizAnswersCount = 0;

        if ($selectedEvent) {
            $liveSession = LiveSession::firstOrCreate(['event_id' => $selectedEvent->id]);
            $participants = Participant::where('event_id', $selectedEvent->id)->orderBy('full_name')->get();
            $slides = PresentationSlide::where('event_id', $selectedEvent->id)->orderBy('order_index')->get();
            $decks = PresentationDeck::where('event_id', $selectedEvent->id)->latest()->get();
            $quizzes = Quiz::with('questions')->where('event_id', $selectedEvent->id)->latest()->get();
            $gameConfig = CodingGameConfig::firstOrCreate(
                ['event_id' => $selectedEvent->id],
                [
                    'enabled_levels' => ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
                    'base_level_points' => 150,
                    'efficiency_bonus' => 50,
                ]
            );
            $gameResults = GameResult::where('event_id', $selectedEvent->id)->latest()->limit(50)->get();
            $leaderboard = LeaderboardEntry::where('event_id', $selectedEvent->id)->orderByDesc('total_points')->get();
            $dialogs = CharacterDialog::where('event_id', $selectedEvent->id)->get()->keyBy('cue');
            $audioAssets = AudioAsset::where('event_id', $selectedEvent->id)->get()->keyBy('slot');
            $reports = ActivityReport::where('event_id', $selectedEvent->id)->latest()->get();
            $quizAnswersCount = QuizAnswer::where('event_id', $selectedEvent->id)->count();
        }

        $staffUsers = $request->user()?->isSuperAdmin()
            ? User::orderBy('name')->get()
            : collect();

        $gameLevels = $engine->getLevels();

        return view('admin.dashboard', compact(
            'settings',
            'events',
            'selectedEvent',
            'tab',
            'liveSession',
            'participants',
            'slides',
            'decks',
            'quizzes',
            'gameConfig',
            'gameLevels',
            'gameResults',
            'leaderboard',
            'dialogs',
            'audioAssets',
            'reports',
            'quizAnswersCount',
            'staffUsers'
        ));
    }

    public function updateLiveSession(Request $request, TrainingEvent $event): RedirectResponse|JsonResponse
    {
        $session = LiveSession::firstOrCreate(['event_id' => $event->id]);

        $data = $request->validate([
            'mode' => ['nullable', 'in:waiting,presentation,quiz,game,leaderboard,closing'],
            'session_status' => ['nullable', 'in:idle,live,paused,ended'],
            'active_slide_id' => ['nullable', 'integer'],
            'active_slide_index' => ['nullable', 'integer', 'min:0'],
            'active_quiz_id' => ['nullable', 'integer'],
            'active_question_id' => ['nullable', 'integer'],
            'quiz_state' => ['nullable', 'in:idle,countdown,open,paused,closed'],
            'quiz_simultaneous' => ['nullable', 'boolean'],
            'quiz_duration_mode' => ['nullable', 'in:per_question,per_session'],
            'quiz_session_duration_seconds' => ['nullable', 'integer', 'min:30', 'max:7200'],
            'active_game_level_id' => ['nullable', 'string', 'max:40'],
            'game_state' => ['nullable', 'in:idle,open,closed'],
            'leaderboard_visible' => ['nullable', 'boolean'],
            'leaderboard_mode' => ['nullable', 'in:interim,final'],
            'hide_scores_temporarily' => ['nullable', 'boolean'],
            'host_speaker' => ['nullable', 'in:A,B,both'],
            'host_expression' => ['nullable', 'in:idle,talking,happy,surprised,thinking,celebrating,encouraging'],
            'host_dialog_text' => ['nullable', 'string', 'max:400'],
            'music_track' => ['nullable', 'string', 'max:40'],
            'music_enabled' => ['nullable', 'boolean'],
            'sfx_enabled' => ['nullable', 'boolean'],
            'step_slide' => ['nullable', 'in:prev,next'],
        ]);

        if (($data['step_slide'] ?? null) !== null) {
            $slides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get()->values();
            if ($slides->isNotEmpty()) {
                $currentIndex = $slides->search(fn ($s) => (int) $s->id === (int) $session->active_slide_id);
                if ($currentIndex === false) {
                    $currentIndex = 0;
                }
                $nextIndex = $data['step_slide'] === 'next'
                    ? min($slides->count() - 1, $currentIndex + 1)
                    : max(0, $currentIndex - 1);
                $targetSlide = $slides[$nextIndex];
                $data['active_slide_id'] = $targetSlide->id;
                $data['active_slide_index'] = $nextIndex;
                $data['mode'] = 'presentation';
                if ($targetSlide->host_dialog) {
                    $data['host_dialog_text'] = $targetSlide->host_dialog;
                    $data['host_speaker'] = $targetSlide->host_speaker ?? 'A';
                }
            }
            unset($data['step_slide']);
        }

        if (($data['quiz_state'] ?? null) === 'paused') {
            $data['quiz_paused_at_ms'] = (int) round(microtime(true) * 1000);
            $data['mode'] = 'quiz';
        } elseif (($data['quiz_state'] ?? null) === 'open') {
            $nowMs = (int) round(microtime(true) * 1000);
            if ($session->quiz_state === 'paused') {
                $pausedDelta = $session->quiz_paused_at_ms ? max(0, $nowMs - (int) $session->quiz_paused_at_ms) : 0;
                $data['quiz_started_at_ms'] = (int) ($session->quiz_started_at_ms ?: $nowMs) + $pausedDelta;
                $data['quiz_challenge_token'] = $session->quiz_challenge_token ?: Str::random(24);
            } else {
                $data['quiz_started_at_ms'] = $nowMs;
                $data['quiz_challenge_token'] = Str::random(24);
            }
            $data['quiz_paused_at_ms'] = null;
            $data['mode'] = 'quiz';
        } elseif (in_array($data['quiz_state'] ?? null, ['idle', 'closed'], true)) {
            $data['quiz_paused_at_ms'] = null;
        }

        foreach (['quiz_simultaneous', 'leaderboard_visible', 'hide_scores_temporarily', 'music_enabled', 'sfx_enabled'] as $boolField) {
            if ($request->has($boolField)) {
                $data[$boolField] = $request->boolean($boolField);
            }
        }

        $session->update($data);

        if ($request->expectsJson()) {
            return response()->json(['ok' => true, 'liveSession' => $session->fresh()]);
        }

        return back()->with('status', 'Kontrol sesi live berhasil diperbarui.');
    }
}
