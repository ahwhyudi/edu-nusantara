<?php

namespace App\Http\Controllers;

use App\Models\AppSetting;
use App\Models\AudioAsset;
use App\Models\CharacterDialog;
use App\Models\CodingGameConfig;
use App\Models\GameResult;
use App\Models\LeaderboardEntry;
use App\Models\LiveSession;
use App\Models\Participant;
use App\Models\ParticipantSession;
use App\Models\PresentationSlide;
use App\Models\QuizAnswer;
use App\Models\QuizQuestion;
use App\Models\TrainingEvent;
use App\Services\CodingGameEngineService;
use App\Services\QuizScoringService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\View\View;

class ParticipantController extends Controller
{
    public function joinForm(Request $request): View
    {
        $settings = AppSetting::global();
        $prefillCode = strtoupper((string) $request->query('code', ''));

        return view('participant.join', compact('settings', 'prefillCode'));
    }

    public function lookupCode(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'access_code' => ['required', 'string', 'min:4', 'max:16'],
        ]);

        $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $data['access_code']) ?? '');
        $event = TrainingEvent::where('access_code', $code)->first();

        if (! $event) {
            return back()
                ->withInput()
                ->withErrors(['access_code' => "Kegiatan dengan kode \"{$code}\" tidak ditemukan. Periksa kembali kode kegiatan."]);
        }

        if (in_array($event->status, ['draft', 'finished'], true)) {
            $statusMsg = $event->status === 'draft'
                ? 'Kegiatan masih berstatus draf dan belum dibuka.'
                : 'Kegiatan pelatihan ini telah selesai.';

            return back()->withInput()->withErrors(['access_code' => $statusMsg]);
        }

        $token = Str::random(64);
        ParticipantSession::create([
            'session_token' => $token,
            'event_id' => $event->id,
            'status' => 'selecting',
        ]);

        $request->session()->put('participant_session_token', $token);

        return redirect()->route('participant.select');
    }

    public function selectForm(Request $request): View|RedirectResponse
    {
        $token = $request->session()->get('participant_session_token');
        $ps = $token ? ParticipantSession::with('event')->where('session_token', $token)->first() : null;

        if (! $ps || ! $ps->event) {
            return redirect()->route('participant.join');
        }

        $settings = AppSetting::global();
        $event = $ps->event;
        $search = trim((string) $request->query('q', ''));

        $participants = Participant::where('event_id', $event->id)
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('full_name', 'like', "%{$search}%")
                        ->orWhere('institution', 'like', "%{$search}%")
                        ->orWhere('participant_code', 'like', "%{$search}%");
                });
            })
            ->orderBy('full_name')
            ->get();

        return view('participant.select', compact('settings', 'event', 'participants', 'search'));
    }

    public function bindParticipant(Request $request): RedirectResponse
    {
        $token = $request->session()->get('participant_session_token');
        $ps = $token ? ParticipantSession::with('event')->where('session_token', $token)->first() : null;

        if (! $ps || ! $ps->event) {
            return redirect()->route('participant.join');
        }

        $data = $request->validate([
            'participant_id' => ['required', 'integer'],
            'pin' => ['nullable', 'string', 'max:20'],
        ]);

        $participant = Participant::where('event_id', $ps->event_id)
            ->findOrFail($data['participant_id']);

        if ($ps->event->require_pin || $participant->has_pin) {
            $pin = trim((string) ($data['pin'] ?? ''));
            if ($pin === '' || ! $participant->pin_hash || ! Hash::check($pin, $participant->pin_hash)) {
                return back()->withErrors(['pin' => 'PIN verifikasi peserta tidak cocok. Silakan coba lagi.']);
            }
        }

        DB::transaction(function () use ($ps, $participant) {
            $ps->update([
                'participant_id' => $participant->id,
                'status' => 'bound',
            ]);

            $participant->update([
                'is_online' => true,
                'last_seen_at' => now(),
            ]);

            LeaderboardEntry::firstOrCreate(
                ['event_id' => $ps->event_id, 'participant_id' => $participant->id],
                [
                    'full_name' => $participant->full_name,
                    'institution' => $participant->institution,
                    'quiz_points' => 0,
                    'speed_bonus_total' => 0,
                    'game_points' => 0,
                    'total_points' => 0,
                ]
            );
        });

        return redirect()->route('participant.stage');
    }

    public function stage(Request $request, CodingGameEngineService $engine): View
    {
        /** @var ParticipantSession $ps */
        $ps = $request->attributes->get('participantSession');
        $settings = AppSetting::global();
        $event = $ps->event;
        $participant = $ps->participant;
        $liveSession = LiveSession::firstOrCreate(['event_id' => $event->id]);
        $levels = $engine->getLevels();

        return view('participant.stage', compact('settings', 'event', 'participant', 'liveSession', 'levels'));
    }

    public function state(Request $request, CodingGameEngineService $engine): JsonResponse
    {
        /** @var ParticipantSession $ps */
        $ps = $request->attributes->get('participantSession');
        $event = $ps->event;
        $participant = $ps->participant;

        $participant->update(['is_online' => true, 'last_seen_at' => now()]);

        $liveSession = LiveSession::firstOrCreate(['event_id' => $event->id]);
        $slides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get();
        $activeSlide = $liveSession->active_slide_id
            ? $slides->firstWhere('id', $liveSession->active_slide_id)
            : $slides->first();

        $activeQuestion = $liveSession->active_question_id
            ? QuizQuestion::where('event_id', $event->id)->find($liveSession->active_question_id)
            : null;

        $existingAnswer = $activeQuestion
            ? QuizAnswer::where('question_id', $activeQuestion->id)
                ->where('participant_id', $participant->id)
                ->first()
            : null;

        $gameConfig = CodingGameConfig::firstOrCreate(
            ['event_id' => $event->id],
            [
                'enabled_levels' => ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
                'base_level_points' => 150,
                'efficiency_bonus' => 50,
            ]
        );

        $gameResults = GameResult::where('event_id', $event->id)
            ->where('participant_id', $participant->id)
            ->get()
            ->keyBy('level_id');

        $leaderboard = LeaderboardEntry::where('event_id', $event->id)
            ->orderByDesc('total_points')
            ->orderBy('updated_at')
            ->limit(25)
            ->get();

        $dialogs = CharacterDialog::where('event_id', $event->id)->get()->keyBy('cue');
        $audioAssets = AudioAsset::where('event_id', $event->id)->get()->keyBy('slot');
        $settings = AppSetting::global();

        return response()->json([
            'serverNowMs' => (int) round(microtime(true) * 1000),
            'settings' => $settings,
            'event' => $event,
            'participant' => $participant,
            'liveSession' => $liveSession,
            'slides' => $slides,
            'activeSlide' => $activeSlide,
            'activeQuestion' => $activeQuestion ? [
                'id' => $activeQuestion->id,
                'quiz_id' => $activeQuestion->quiz_id,
                'order_index' => $activeQuestion->order_index,
                'type' => $activeQuestion->type,
                'prompt' => $activeQuestion->prompt,
                'options' => $activeQuestion->options,
                'image_url' => $activeQuestion->image_url,
                'duration_seconds' => $activeQuestion->duration_seconds,
                'base_points' => $activeQuestion->base_points,
                'max_speed_bonus' => $activeQuestion->max_speed_bonus,
                'speed_formula' => $activeQuestion->speed_formula,
                'correct_answer' => ($liveSession->quiz_state === 'closed' || $existingAnswer) ? $activeQuestion->correct_answer : null,
                'explanation' => ($liveSession->quiz_state === 'closed' || $existingAnswer) ? $activeQuestion->explanation : null,
            ] : null,
            'existingAnswer' => $existingAnswer,
            'gameConfig' => $gameConfig,
            'gameLevels' => $engine->getLevels(),
            'gameResults' => $gameResults,
            'leaderboard' => $leaderboard,
            'dialogs' => $dialogs,
            'audioAssets' => $audioAssets,
        ]);
    }

    public function submitQuizAnswer(Request $request, QuizScoringService $scoring): JsonResponse
    {
        /** @var ParticipantSession $ps */
        $ps = $request->attributes->get('participantSession');
        $event = $ps->event;
        $participant = $ps->participant;

        $data = $request->validate([
            'question_id' => ['required', 'integer'],
            'answer' => ['required', 'string', 'max:300'],
        ]);

        $question = QuizQuestion::where('event_id', $event->id)->findOrFail($data['question_id']);

        return DB::transaction(function () use ($event, $participant, $question, $data, $scoring) {
            $liveSession = LiveSession::where('event_id', $event->id)->lockForUpdate()->firstOrFail();

            if ($liveSession->quiz_state !== 'open' || (int) $liveSession->active_question_id !== (int) $question->id) {
                return response()->json(['message' => 'Waktu kuis untuk soal ini sedang tidak dibuka.'], 409);
            }

            $existing = QuizAnswer::where('question_id', $question->id)
                ->where('participant_id', $participant->id)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                return response()->json([
                    'message' => 'Anda sudah mengirimkan jawaban untuk soal ini.',
                    'answer' => $existing,
                    'correct_answer' => $question->correct_answer,
                    'explanation' => $question->explanation,
                ], 409);
            }

            $nowMs = (int) round(microtime(true) * 1000);
            $startedAtMs = (int) ($liveSession->quiz_started_at_ms ?: $nowMs);
            $responseMs = max(250, min(600000, $nowMs - $startedAtMs));

            $grade = $scoring->gradeSubmission(
                $question->type,
                $data['answer'],
                $question->correct_answer,
                $question->base_points,
                $question->max_speed_bonus,
                $question->speed_formula,
                $question->duration_seconds,
                $responseMs
            );

            $sig = $scoring->signResult([
                'eventId' => $event->id,
                'questionId' => $question->id,
                'participantId' => $participant->id,
                'totalPoints' => $grade['totalPoints'],
                'responseMs' => $responseMs,
            ]);

            $quizAnswer = QuizAnswer::create([
                'event_id' => $event->id,
                'quiz_id' => $question->quiz_id,
                'question_id' => $question->id,
                'participant_id' => $participant->id,
                'participant_name' => $participant->full_name,
                'answer' => $data['answer'],
                'is_correct' => $grade['isCorrect'],
                'base_points' => $grade['basePoints'],
                'speed_bonus' => $grade['speedBonus'],
                'total_points' => $grade['totalPoints'],
                'response_ms' => $responseMs,
                'verification_sig' => $sig,
                'submitted_at' => now(),
            ]);

            $entry = LeaderboardEntry::where('event_id', $event->id)
                ->where('participant_id', $participant->id)
                ->lockForUpdate()
                ->first();

            if (! $entry) {
                $entry = LeaderboardEntry::create([
                    'event_id' => $event->id,
                    'participant_id' => $participant->id,
                    'full_name' => $participant->full_name,
                    'institution' => $participant->institution,
                    'quiz_points' => 0,
                    'speed_bonus_total' => 0,
                    'game_points' => 0,
                    'total_points' => 0,
                ]);
            }

            $entry->quiz_points += $grade['totalPoints'];
            $entry->speed_bonus_total += $grade['speedBonus'];
            $entry->total_points = $entry->quiz_points + $entry->game_points;
            $entry->save();

            return response()->json([
                'ok' => true,
                'answer' => $quizAnswer,
                'correct_answer' => $question->correct_answer,
                'explanation' => $question->explanation,
                'leaderboardEntry' => $entry,
            ]);
        });
    }

    public function submitGameResult(Request $request, CodingGameEngineService $engine): JsonResponse
    {
        /** @var ParticipantSession $ps */
        $ps = $request->attributes->get('participantSession');
        $event = $ps->event;
        $participant = $ps->participant;

        $data = $request->validate([
            'level_id' => ['required', 'string', 'max:40'],
            'blocks' => ['required', 'array', 'min:1'],
            'elapsed_ms' => ['required', 'integer', 'min:500', 'max:600000'],
        ]);

        return DB::transaction(function () use ($event, $participant, $data, $engine) {
            $liveSession = LiveSession::where('event_id', $event->id)->lockForUpdate()->first();
            if ($liveSession && $liveSession->game_state === 'closed') {
                return response()->json(['message' => 'Sesi Coding Game saat ini sedang ditutup oleh pemateri.'], 409);
            }

            $config = CodingGameConfig::firstOrCreate(
                ['event_id' => $event->id],
                [
                    'enabled_levels' => ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
                    'base_level_points' => 150,
                    'efficiency_bonus' => 50,
                ]
            );

            $enabledLevels = $config->enabled_levels ?? ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'];
            if (! in_array($data['level_id'], $enabledLevels, true)) {
                return response()->json(['message' => 'Level ini tidak diaktifkan pada kegiatan ini.'], 403);
            }

            $existing = GameResult::where('event_id', $event->id)
                ->where('level_id', $data['level_id'])
                ->where('participant_id', $participant->id)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                return response()->json([
                    'message' => 'Skor level ini sudah tercatat sebelumnya.',
                    'result' => $existing,
                ], 409);
            }

            $sim = $engine->simulate(
                $data['level_id'],
                $data['blocks'],
                $config->base_level_points,
                $config->efficiency_bonus,
                (int) $data['elapsed_ms']
            );

            if (! $sim['success']) {
                return response()->json([
                    'message' => 'Susunan blok belum berhasil menyelesaikan level ini.',
                    'simulation' => $sim,
                ], 422);
            }

            $sig = $engine->signResult([
                'eventId' => $event->id,
                'levelId' => $data['level_id'],
                'participantId' => $participant->id,
                'pointsAwarded' => $sim['pointsAwarded'],
                'stars' => $sim['stars'],
            ]);

            $result = GameResult::create([
                'event_id' => $event->id,
                'level_id' => $data['level_id'],
                'participant_id' => $participant->id,
                'participant_name' => $participant->full_name,
                'blocks_used' => $sim['blocksUsed'],
                'steps_executed' => $sim['stepsExecuted'],
                'elapsed_ms' => (int) $data['elapsed_ms'],
                'stars' => $sim['stars'],
                'points_awarded' => $sim['pointsAwarded'],
                'verification_sig' => $sig,
                'completed_at' => now(),
            ]);

            $entry = LeaderboardEntry::where('event_id', $event->id)
                ->where('participant_id', $participant->id)
                ->lockForUpdate()
                ->first();

            if (! $entry) {
                $entry = LeaderboardEntry::create([
                    'event_id' => $event->id,
                    'participant_id' => $participant->id,
                    'full_name' => $participant->full_name,
                    'institution' => $participant->institution,
                    'quiz_points' => 0,
                    'speed_bonus_total' => 0,
                    'game_points' => 0,
                    'total_points' => 0,
                ]);
            }

            $entry->game_points += $sim['pointsAwarded'];
            $entry->total_points = $entry->quiz_points + $entry->game_points;
            $entry->save();

            return response()->json([
                'ok' => true,
                'result' => $result,
                'leaderboardEntry' => $entry,
            ]);
        });
    }

    public function leave(Request $request): RedirectResponse
    {
        $token = $request->session()->pull('participant_session_token');
        if ($token) {
            $ps = ParticipantSession::with('participant')->where('session_token', $token)->first();
            if ($ps && $ps->participant) {
                $ps->participant->update(['is_online' => false]);
            }
            $ps?->delete();
        }

        return redirect()->route('portal');
    }
}
