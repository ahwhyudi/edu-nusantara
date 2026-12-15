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
use App\Models\ParticipantQuizProgress;
use App\Models\ParticipantSession;
use App\Models\PresentationDeck;
use App\Models\PresentationSlide;
use App\Models\Quiz;
use App\Models\QuizAnswer;
use App\Models\QuizQuestion;
use App\Models\TrainingEvent;
use App\Models\User;
use App\Services\CodingGameEngineService;
use App\Services\PresentationProcessorService;
use App\Services\QuizScoringService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AppApiController extends Controller
{
    private function ensureQuizSchemaReady(): void
    {
        static $checked = false;
        if ($checked) {
            return;
        }
        $checked = true;

        try {
            if (! Schema::hasColumn('quizzes', 'duration_mode') || ! Schema::hasColumn('quizzes', 'session_duration_seconds')) {
                Schema::table('quizzes', function (Blueprint $table) {
                    if (! Schema::hasColumn('quizzes', 'duration_mode')) {
                        $table->string('duration_mode', 20)->default('per_question')->after('speed_formula');
                    }
                    if (! Schema::hasColumn('quizzes', 'session_duration_seconds')) {
                        $table->unsignedInteger('session_duration_seconds')->default(180)->after('duration_mode');
                    }
                });
            }

            if (
                ! Schema::hasColumn('live_sessions', 'quiz_paused_at_ms') ||
                ! Schema::hasColumn('live_sessions', 'quiz_sync_immediate') ||
                ! Schema::hasColumn('live_sessions', 'quiz_duration_mode') ||
                ! Schema::hasColumn('live_sessions', 'quiz_session_duration_seconds')
            ) {
                Schema::table('live_sessions', function (Blueprint $table) {
                    if (! Schema::hasColumn('live_sessions', 'quiz_paused_at_ms')) {
                        $table->unsignedBigInteger('quiz_paused_at_ms')->nullable()->after('quiz_started_at_ms');
                    }
                    if (! Schema::hasColumn('live_sessions', 'quiz_sync_immediate')) {
                        $table->boolean('quiz_sync_immediate')->default(true)->after('quiz_challenge_token');
                    }
                    if (! Schema::hasColumn('live_sessions', 'quiz_duration_mode')) {
                        $table->string('quiz_duration_mode', 20)->default('per_question')->after('quiz_sync_immediate');
                    }
                    if (! Schema::hasColumn('live_sessions', 'quiz_session_duration_seconds')) {
                        $table->unsignedInteger('quiz_session_duration_seconds')->default(180)->after('quiz_duration_mode');
                    }
                });

                $driver = DB::getDriverName();
                if (in_array($driver, ['mysql', 'mariadb'], true)) {
                    DB::statement("ALTER TABLE live_sessions MODIFY COLUMN quiz_state VARCHAR(20) NOT NULL DEFAULT 'idle'");
                } elseif ($driver === 'pgsql') {
                    DB::statement('ALTER TABLE live_sessions ALTER COLUMN quiz_state TYPE VARCHAR(20)');
                }
            }

            if (! Schema::hasTable('participant_quiz_progress')) {
                Schema::create('participant_quiz_progress', function (Blueprint $table) {
                    $table->id();
                    $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
                    $table->foreignId('quiz_id')->constrained('quizzes')->cascadeOnDelete();
                    $table->foreignId('participant_id')->constrained('participants')->cascadeOnDelete();
                    $table->unsignedBigInteger('session_started_at_ms');
                    $table->json('question_started_at_ms')->nullable();
                    $table->timestamps();

                    $table->unique(['event_id', 'quiz_id', 'participant_id'], 'pqp_event_quiz_participant_unique');
                });
            }
        } catch (\Throwable) {
            // Allow normal handling if schema modification is restricted and migration was already applied.
        }
    }

    private function ensureParticipantQuizProgressRecord(
        int $eventId,
        int $quizId,
        int $participantId,
        ?int $questionId = null
    ): ParticipantQuizProgress {
        $nowMs = (int) round(microtime(true) * 1000);
        $progress = ParticipantQuizProgress::where('event_id', $eventId)
            ->where('quiz_id', $quizId)
            ->where('participant_id', $participantId)
            ->first();

        if (! $progress) {
            $map = $questionId ? [(string) $questionId => $nowMs] : [];

            return ParticipantQuizProgress::create([
                'event_id' => $eventId,
                'quiz_id' => $quizId,
                'participant_id' => $participantId,
                'session_started_at_ms' => $nowMs,
                'question_started_at_ms' => $map,
            ]);
        }

        if ($questionId) {
            $map = is_array($progress->question_started_at_ms) ? $progress->question_started_at_ms : [];
            $key = (string) $questionId;
            if (! array_key_exists($key, $map)) {
                $map[$key] = $nowMs;
                $progress->update(['question_started_at_ms' => $map]);
            }
        }

        return $progress;
    }

    private function serializeQuizProgress(ParticipantQuizProgress $pqp): array
    {
        $rawMap = is_array($pqp->question_started_at_ms) ? $pqp->question_started_at_ms : [];
        $cleanMap = [];
        foreach ($rawMap as $k => $v) {
            $cleanMap[(string) $k] = (int) $v;
        }

        return [
            'eventId' => (string) $pqp->event_id,
            'quizId' => (string) $pqp->quiz_id,
            'participantId' => (string) $pqp->participant_id,
            'sessionStartedAtMs' => (int) $pqp->session_started_at_ms,
            'questionStartedAtMs' => (object) $cleanMap,
        ];
    }
    // -------------------------------------------------------------------------
    // DTO Serializers (exact camelCase shapes matching resources/js/shared/types.ts)
    // -------------------------------------------------------------------------
    public static function bootPayload(Request $request): array
    {
        $settings = AppSetting::global();
        $user = $request->user();

        return [
            'csrfToken' => csrf_token(),
            'appSettings' => self::serializeSettings($settings),
            'user' => ($user && $user->isStaff()) ? self::serializeAuthUser($user) : null,
        ];
    }

    public static function serializeAuthUser(User $user): array
    {
        return [
            'uid' => (string) $user->id,
            'email' => $user->email,
            'displayName' => $user->name,
            'role' => $user->role,
            'emailVerified' => true,
            'isAnonymous' => false,
        ];
    }

    public static function serializeSettings(AppSetting $s): array
    {
        return [
            'appName' => $s->app_name,
            'tagline' => $s->tagline,
            'logoUrl' => $s->logo_url ?: '',
            'primaryColor' => $s->primary_color ?: '#6D28D9',
            'hostAName' => $s->host_a_name ?: 'Kak Raka',
            'hostBName' => $s->host_b_name ?: 'Bu Nadia',
            'defaultMusicVolume' => (float) ($s->default_music_volume ?? 0.25),
            'defaultSfxVolume' => (float) ($s->default_sfx_volume ?? 0.65),
            'defaultTtsRate' => (float) ($s->default_tts_rate ?? 1.0),
            'updatedAt' => $s->updated_at?->toISOString(),
        ];
    }

    private function serializeEvent(TrainingEvent $e): array
    {
        return [
            'id' => (string) $e->id,
            'title' => $e->title,
            'description' => $e->description ?? '',
            'eventDate' => $e->event_date,
            'accessCode' => $e->access_code,
            'status' => $e->status,
            'requirePin' => (bool) $e->require_pin,
            'ownerUid' => (string) $e->owner_id,
            'participantCount' => (int) $e->participant_count,
            'createdAt' => $e->created_at?->toISOString(),
            'updatedAt' => $e->updated_at?->toISOString(),
        ];
    }

    private function serializeParticipant(Participant $p): array
    {
        return [
            'id' => (string) $p->id,
            'eventId' => (string) $p->event_id,
            'participantCode' => $p->participant_code,
            'fullName' => $p->full_name,
            'institution' => $p->institution,
            'city' => $p->city ?: '',
            'province' => $p->province ?: '',
            'groupName' => $p->group_name ?: '',
            'hasPin' => (bool) $p->has_pin,
            'isOnline' => (bool) $p->is_online,
            'lastSeenAt' => $p->last_seen_at?->toISOString(),
            'createdAt' => $p->created_at?->toISOString(),
        ];
    }

    private function serializeLiveSession(LiveSession $ls): array
    {
        return [
            'eventId' => (string) $ls->event_id,
            'mode' => $ls->mode,
            'sessionStatus' => $ls->session_status,
            'activeSlideId' => $ls->active_slide_id ? (string) $ls->active_slide_id : undefinedIfNull(),
            'activeSlideIndex' => (int) ($ls->active_slide_index ?? 0),
            'activeQuizId' => $ls->active_quiz_id ? (string) $ls->active_quiz_id : null,
            'activeQuestionId' => $ls->active_question_id ? (string) $ls->active_question_id : null,
            'quizState' => $ls->quiz_state ?? 'idle',
            'quizStartedAtMs' => $ls->quiz_started_at_ms ? (int) $ls->quiz_started_at_ms : null,
            'quizPausedAtMs' => $ls->quiz_paused_at_ms ? (int) $ls->quiz_paused_at_ms : null,
            'quizChallengeToken' => $ls->quiz_challenge_token,
            'quizSyncImmediate' => $ls->quiz_sync_immediate !== false,
            'quizDurationMode' => ($ls->quiz_duration_mode ?? 'per_question') === 'per_session' ? 'per_session' : 'per_question',
            'quizSessionDurationSeconds' => (int) ($ls->quiz_session_duration_seconds ?? 180),
            'activeGameLevelId' => $ls->active_game_level_id ?: 'level-1',
            'gameState' => $ls->game_state ?? 'open',
            'leaderboardVisible' => (bool) $ls->leaderboard_visible,
            'leaderboardMode' => $ls->leaderboard_mode ?? 'interim',
            'hideScoresTemporarily' => (bool) $ls->hide_scores_temporarily,
            'hostSpeaker' => $ls->host_speaker ?? 'both',
            'hostExpression' => $ls->host_expression ?? 'happy',
            'hostDialogText' => $ls->host_dialog_text ?? '',
            'musicTrack' => $ls->music_track ?? 'presentation',
            'musicEnabled' => (bool) $ls->music_enabled,
            'sfxEnabled' => (bool) $ls->sfx_enabled,
            'updatedAt' => $ls->updated_at?->toISOString(),
        ];
    }

    private function serializeSlide(PresentationSlide $s): array
    {
        return [
            'id' => (string) $s->id,
            'eventId' => (string) $s->event_id,
            'orderIndex' => (int) $s->order_index,
            'template' => $s->template,
            'renderMode' => $s->render_mode ?? 'template',
            'title' => $s->title,
            'subtitle' => $s->subtitle ?? '',
            'bodyText' => $s->body_text ?? '',
            'imageUrl' => $s->image_url ?: null,
            'thumbnailUrl' => $s->thumbnail_url ?: null,
            'videoUrl' => $s->video_url ?: null,
            'bgColor' => $s->bg_color ?: '#1E1B4B',
            'textColor' => $s->text_color ?: '#FFFFFF',
            'moduleTitle' => $s->module_title ?? '',
            'sourceDeckId' => $s->source_deck_id ? (string) $s->source_deck_id : null,
            'pageNumber' => $s->page_number ? (int) $s->page_number : null,
            'aspectRatio' => $s->aspect_ratio ? (float) $s->aspect_ratio : null,
            'attachmentLabel' => $s->attachment_label ?? '',
            'attachmentUrl' => $s->attachment_url ?? '',
            'presenterNotes' => $s->presenter_notes ?? '',
            'hostDialog' => $s->host_dialog ?? '',
            'hostSpeaker' => $s->host_speaker ?? 'A',
            'createdAt' => $s->created_at?->toISOString(),
            'updatedAt' => $s->updated_at?->toISOString(),
        ];
    }

    private function serializeDeck(PresentationDeck $d): array
    {
        return [
            'id' => (string) $d->id,
            'eventId' => (string) $d->event_id,
            'title' => $d->title,
            'fileName' => $d->file_name,
            'fileType' => $d->file_type,
            'fileSizeBytes' => (int) $d->file_size_bytes,
            'originalFileUrl' => $d->original_file_url,
            'storagePath' => $d->original_file_path,
            'conversionEngine' => $d->conversion_engine,
            'pageCount' => (int) $d->page_count,
            'published' => (bool) $d->published,
            'uploadedByUid' => $d->uploaded_by_id ? (string) $d->uploaded_by_id : '',
            'createdAt' => $d->created_at?->toISOString(),
            'updatedAt' => $d->updated_at?->toISOString(),
        ];
    }

    private function serializeQuiz(Quiz $q): array
    {
        return [
            'id' => (string) $q->id,
            'eventId' => (string) $q->event_id,
            'title' => $q->title,
            'description' => $q->description ?? '',
            'speedFormula' => $q->speed_formula ?? 'linear',
            'durationMode' => ($q->duration_mode ?? 'per_question') === 'per_session' ? 'per_session' : 'per_question',
            'sessionDurationSeconds' => (int) ($q->session_duration_seconds ?? 180),
            'createdAt' => $q->created_at?->toISOString(),
        ];
    }

    private function serializeQuestion(QuizQuestion $qq): array
    {
        return [
            'id' => (string) $qq->id,
            'eventId' => (string) $qq->event_id,
            'quizId' => (string) $qq->quiz_id,
            'orderIndex' => (int) $qq->order_index,
            'type' => $qq->type,
            'prompt' => $qq->prompt,
            'options' => $qq->options ?? [],
            'imageUrl' => $qq->image_url ?: null,
            'durationSeconds' => (int) $qq->duration_seconds,
            'basePoints' => (int) $qq->base_points,
            'maxSpeedBonus' => (int) $qq->max_speed_bonus,
            'speedFormula' => $qq->speed_formula ?? 'linear',
            'createdAt' => $qq->created_at?->toISOString(),
        ];
    }

    private function serializeQuizAnswer(QuizAnswer $qa): array
    {
        return [
            'id' => (string) $qa->id,
            'eventId' => (string) $qa->event_id,
            'quizId' => (string) $qa->quiz_id,
            'questionId' => (string) $qa->question_id,
            'participantId' => (string) $qa->participant_id,
            'participantName' => $qa->participant_name,
            'answer' => $qa->answer,
            'isCorrect' => (bool) $qa->is_correct,
            'basePoints' => (int) $qa->base_points,
            'speedBonus' => (int) $qa->speed_bonus,
            'totalPoints' => (int) $qa->total_points,
            'responseMs' => (int) $qa->response_ms,
            'verificationSig' => $qa->verification_sig,
            'submittedAt' => $qa->submitted_at?->toISOString(),
        ];
    }

    private function serializeGameConfig(CodingGameConfig $cfg): array
    {
        return [
            'id' => (string) $cfg->id,
            'eventId' => (string) $cfg->event_id,
            'enabledLevels' => $cfg->enabled_levels ?? ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
            'baseLevelPoints' => (int) $cfg->base_level_points,
            'efficiencyBonus' => (int) $cfg->efficiency_bonus,
            'updatedAt' => $cfg->updated_at?->toISOString(),
        ];
    }

    private function serializeGameResult(GameResult $gr): array
    {
        return [
            'id' => (string) $gr->id,
            'eventId' => (string) $gr->event_id,
            'levelId' => $gr->level_id,
            'participantId' => (string) $gr->participant_id,
            'participantName' => $gr->participant_name,
            'blocksUsed' => (int) $gr->blocks_used,
            'stepsExecuted' => (int) $gr->steps_executed,
            'elapsedMs' => (int) $gr->elapsed_ms,
            'stars' => (int) $gr->stars,
            'pointsAwarded' => (int) $gr->points_awarded,
            'verificationSig' => $gr->verification_sig,
            'completedAt' => $gr->completed_at?->toISOString(),
        ];
    }

    private function serializeLeaderboard(LeaderboardEntry $lb): array
    {
        return [
            'id' => (string) $lb->id,
            'eventId' => (string) $lb->event_id,
            'participantId' => (string) $lb->participant_id,
            'fullName' => $lb->full_name,
            'institution' => $lb->institution,
            'quizPoints' => (int) $lb->quiz_points,
            'speedBonusTotal' => (int) $lb->speed_bonus_total,
            'gamePoints' => (int) $lb->game_points,
            'totalPoints' => (int) $lb->total_points,
            'previousRank' => $lb->previous_rank ? (int) $lb->previous_rank : null,
            'updatedAt' => $lb->updated_at?->toISOString(),
        ];
    }

    private function serializeDialog(CharacterDialog $d): array
    {
        return [
            'id' => (string) $d->id,
            'eventId' => (string) $d->event_id,
            'cue' => $d->cue,
            'hostALine' => $d->host_a_line,
            'hostBLine' => $d->host_b_line ?? '',
            'updatedAt' => $d->updated_at?->toISOString(),
        ];
    }

    private function serializeAudio(AudioAsset $a): array
    {
        return [
            'id' => (string) $a->id,
            'eventId' => (string) $a->event_id,
            'slot' => $a->slot,
            'title' => $a->title,
            'sourceType' => $a->source_type,
            'audioUrl' => $a->audio_url ?: '',
            'storagePath' => $a->storage_path ?: '',
            'volume' => (float) $a->volume,
            'enabled' => (bool) $a->enabled,
            'updatedAt' => $a->updated_at?->toISOString(),
        ];
    }

    // -------------------------------------------------------------------------
    // Auth & Settings
    // -------------------------------------------------------------------------
    public function getSettings(): JsonResponse
    {
        return response()->json([
            'settings' => self::serializeSettings(AppSetting::global()),
        ]);
    }

    public function saveSettings(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user && in_array($user->role, ['super_admin', 'admin'], true), 403, 'Hanya Admin atau Super Admin yang dapat mengubah pengaturan aplikasi.');

        $data = $request->validate([
            'appName' => ['required', 'string', 'max:80'],
            'tagline' => ['nullable', 'string', 'max:160'],
            'logoUrl' => ['nullable', 'string', 'max:500'],
            'primaryColor' => ['nullable', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'hostAName' => ['required', 'string', 'max:50'],
            'hostBName' => ['required', 'string', 'max:50'],
            'defaultMusicVolume' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'defaultSfxVolume' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'defaultTtsRate' => ['nullable', 'numeric', 'min:0.5', 'max:2'],
        ]);

        $settings = AppSetting::global();
        $settings->update([
            'app_name' => trim($data['appName']),
            'tagline' => trim((string) ($data['tagline'] ?? '')),
            'logo_url' => trim((string) ($data['logoUrl'] ?? '')) ?: null,
            'primary_color' => $data['primaryColor'] ?? '#6D28D9',
            'host_a_name' => trim($data['hostAName']) ?: 'Kak Raka',
            'host_b_name' => trim($data['hostBName']) ?: 'Bu Nadia',
            'default_music_volume' => (float) ($data['defaultMusicVolume'] ?? $settings->default_music_volume ?? 0.25),
            'default_sfx_volume' => (float) ($data['defaultSfxVolume'] ?? $settings->default_sfx_volume ?? 0.65),
            'default_tts_rate' => (float) ($data['defaultTtsRate'] ?? $settings->default_tts_rate ?? 1.0),
        ]);

        return response()->json(['ok' => true, 'settings' => self::serializeSettings($settings->fresh())]);
    }

    public function authMe(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'user' => ($user && $user->isStaff()) ? self::serializeAuthUser($user) : null,
            'csrfToken' => csrf_token(),
        ]);
    }

    public function authLogin(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::attempt($credentials, true)) {
            return response()->json([
                'message' => 'Email atau kata sandi tidak cocok.',
            ], 422);
        }

        $request->session()->regenerate();
        $user = $request->user();

        if (! $user || ! $user->isStaff()) {
            Auth::logout();

            return response()->json([
                'message' => 'Akun ini belum terdaftar sebagai administrator atau pemateri.',
            ], 403);
        }

        return response()->json([
            'ok' => true,
            'user' => self::serializeAuthUser($user),
            'csrfToken' => csrf_token(),
        ]);
    }

    public function authLogout(Request $request): JsonResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'ok' => true,
            'csrfToken' => csrf_token(),
        ]);
    }

    // -------------------------------------------------------------------------
    // Public / Participant Endpoints
    // -------------------------------------------------------------------------
    public function lookupEvent(Request $request): JsonResponse
    {
        $code = strtoupper(trim((string) $request->query('code', '')));
        if ($code === '' || ! preg_match('/^[A-Z0-9]+$/', $code)) {
            return response()->json(['message' => 'Format kode akses tidak valid.'], 422);
        }

        $event = TrainingEvent::where('access_code', $code)->first();
        if (! $event) {
            return response()->json(['event' => null, 'participants' => []]);
        }

        $participants = Participant::where('event_id', $event->id)
            ->orderBy('full_name')
            ->get()
            ->map(fn ($p) => $this->serializeParticipant($p))
            ->values();

        return response()->json([
            'event' => $this->serializeEvent($event),
            'participants' => $participants,
        ]);
    }

    public function bindParticipantSession(Request $request): JsonResponse
    {
        $data = $request->validate([
            'eventId' => ['required'],
            'participantId' => ['required'],
        ]);

        $event = TrainingEvent::findOrFail((int) $data['eventId']);
        $participant = Participant::where('event_id', $event->id)->findOrFail((int) $data['participantId']);

        $token = $request->session()->get('participant_session_token') ?: Str::random(48);

        DB::transaction(function () use ($token, $event, $participant) {
            ParticipantSession::updateOrCreate(
                ['session_token' => $token],
                [
                    'event_id' => $event->id,
                    'participant_id' => $participant->id,
                    'status' => 'bound',
                ]
            );

            $participant->update([
                'is_online' => true,
                'last_seen_at' => now(),
            ]);

            LeaderboardEntry::firstOrCreate(
                ['event_id' => $event->id, 'participant_id' => $participant->id],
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

        $this->ensureQuizSchemaReady();
        $liveSess = LiveSession::where('event_id', $event->id)->first();
        if (
            $liveSess &&
            $liveSess->mode === 'quiz' &&
            $liveSess->quiz_state === 'open' &&
            $liveSess->quiz_sync_immediate === false
        ) {
            $targetQuizId = (int) ($liveSess->active_quiz_id ?: Quiz::where('event_id', $event->id)->value('id') ?: 0);
            if ($targetQuizId > 0) {
                $firstQId = QuizQuestion::where('event_id', $event->id)
                    ->where('quiz_id', $targetQuizId)
                    ->orderBy('order_index')
                    ->value('id');
                $this->ensureParticipantQuizProgressRecord(
                    $event->id,
                    $targetQuizId,
                    $participant->id,
                    $firstQId ? (int) $firstQId : null
                );
            }
        }

        $request->session()->put('participant_session_token', $token);

        return response()->json([
            'ok' => true,
            'event' => $this->serializeEvent($event),
            'participant' => $this->serializeParticipant($participant->fresh()),
        ]);
    }

    public function restoreParticipantSession(Request $request): JsonResponse
    {
        $token = $request->session()->get('participant_session_token');
        if (! $token) {
            return response()->json(['restored' => null]);
        }

        $ps = ParticipantSession::with(['event', 'participant'])->where('session_token', $token)->first();
        if (! $ps || ! $ps->event || ! $ps->participant || $ps->status !== 'bound') {
            return response()->json(['restored' => null]);
        }

        return response()->json([
            'restored' => [
                'event' => $this->serializeEvent($ps->event),
                'participant' => $this->serializeParticipant($ps->participant),
                'session' => [
                    'uid' => $ps->session_token,
                    'eventId' => (string) $ps->event_id,
                    'accessCode' => $ps->event->access_code,
                    'participantId' => (string) $ps->participant_id,
                    'status' => $ps->status,
                ],
            ],
        ]);
    }

    public function clearParticipantSession(Request $request): JsonResponse
    {
        $token = $request->session()->pull('participant_session_token');
        if ($token) {
            $ps = ParticipantSession::with('participant')->where('session_token', $token)->first();
            if ($ps && $ps->participant) {
                $ps->participant->update(['is_online' => false]);
            }
            $ps?->delete();
        }

        return response()->json(['ok' => true]);
    }

    public function verifyParticipantPin(Request $request): JsonResponse
    {
        $data = $request->validate([
            'participantId' => ['required'],
            'pin' => ['required', 'string', 'max:20'],
        ]);

        $participant = Participant::find((int) $data['participantId']);
        if (! $participant || ! $participant->has_pin || ! $participant->pin_hash) {
            return response()->json(['valid' => false]);
        }

        return response()->json([
            'valid' => Hash::check(trim($data['pin']), $participant->pin_hash),
        ]);
    }

    public function setParticipantPresence(Request $request): JsonResponse
    {
        $data = $request->validate([
            'participantId' => ['required'],
            'isOnline' => ['required', 'boolean'],
        ]);

        $participant = Participant::find((int) $data['participantId']);
        if ($participant) {
            $participant->update([
                'is_online' => (bool) $data['isOnline'],
                'last_seen_at' => now(),
            ]);
        }

        return response()->json(['ok' => true]);
    }

    public function roomState(Request $request, TrainingEvent $event): JsonResponse
    {
        $this->ensureQuizSchemaReady();

        $participantId = (int) $request->query('participant_id', 0);
        if (! $participantId) {
            $token = $request->session()->get('participant_session_token');
            if ($token) {
                $ps = ParticipantSession::where('session_token', $token)->where('event_id', $event->id)->first();
                $participantId = (int) ($ps?->participant_id ?? 0);
            }
        }

        if ($participantId) {
            Participant::where('event_id', $event->id)
                ->where('id', $participantId)
                ->update(['is_online' => true, 'last_seen_at' => now()]);
        }

        $liveSession = LiveSession::firstOrCreate(['event_id' => $event->id]);
        $slides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get();
        $participants = Participant::where('event_id', $event->id)->orderBy('full_name')->get();
        $quizzes = Quiz::where('event_id', $event->id)->orderByDesc('created_at')->get();
        $questions = QuizQuestion::where('event_id', $event->id)->orderBy('order_index')->get();
        $gameConfig = CodingGameConfig::firstOrCreate(
            ['event_id' => $event->id],
            [
                'enabled_levels' => ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
                'base_level_points' => 150,
                'efficiency_bonus' => 50,
            ]
        );
        $leaderboard = LeaderboardEntry::where('event_id', $event->id)
            ->orderByDesc('total_points')
            ->orderBy('updated_at')
            ->limit(250)
            ->get();
        $dialogs = CharacterDialog::where('event_id', $event->id)->get();
        $audioAssets = AudioAsset::where('event_id', $event->id)->get();

        $activeQuizId = (int) ($liveSession->active_quiz_id ?: ($quizzes->first()?->id ?? 0));
        $myQuizProgress = null;
        if ($participantId && $activeQuizId > 0) {
            $pqp = ParticipantQuizProgress::where('event_id', $event->id)
                ->where('quiz_id', $activeQuizId)
                ->where('participant_id', $participantId)
                ->first();
            $myQuizProgress = $pqp ? $this->serializeQuizProgress($pqp) : null;
        }

        $myGameResults = $participantId
            ? GameResult::where('event_id', $event->id)->where('participant_id', $participantId)->get()
            : collect();

        $myQuizAnswers = $participantId
            ? QuizAnswer::where('event_id', $event->id)->where('participant_id', $participantId)->get()
            : collect();

        return response()->json([
            'serverNowMs' => (int) round(microtime(true) * 1000),
            'event' => $this->serializeEvent($event),
            'session' => $this->serializeLiveSession($liveSession),
            'slides' => $slides->map(fn ($s) => $this->serializeSlide($s))->values(),
            'participants' => $participants->map(fn ($p) => $this->serializeParticipant($p))->values(),
            'quizzes' => $quizzes->map(fn ($qz) => $this->serializeQuiz($qz))->values(),
            'questions' => $questions->map(fn ($qq) => $this->serializeQuestion($qq))->values(),
            'gameConfig' => $this->serializeGameConfig($gameConfig),
            'leaderboard' => $leaderboard->map(fn ($lb) => $this->serializeLeaderboard($lb))->values(),
            'dialogs' => $dialogs->map(fn ($d) => $this->serializeDialog($d))->values(),
            'audioAssets' => $audioAssets->map(fn ($a) => $this->serializeAudio($a))->values(),
            'myGameResults' => $myGameResults->map(fn ($gr) => $this->serializeGameResult($gr))->values(),
            'myQuizAnswers' => $myQuizAnswers->map(fn ($qa) => $this->serializeQuizAnswer($qa))->values(),
            'myQuizProgress' => $myQuizProgress,
        ]);
    }

    public function enterParticipantQuiz(Request $request): JsonResponse
    {
        $this->ensureQuizSchemaReady();

        $data = $request->validate([
            'eventId' => ['required'],
            'participantId' => ['required'],
            'quizId' => ['nullable'],
            'questionId' => ['nullable'],
        ]);

        $event = TrainingEvent::find((int) $data['eventId']);
        $participant = $event
            ? Participant::where('event_id', $event->id)->find((int) $data['participantId'])
            : null;
        if (! $event || ! $participant) {
            return response()->json(['message' => 'Data kegiatan atau peserta tidak ditemukan.'], 404);
        }

        $liveSession = LiveSession::where('event_id', $event->id)->first();
        if (! $liveSession || $liveSession->quiz_state !== 'open') {
            return response()->json(['message' => 'Kuis sedang tidak dalam status berjalan.'], 409);
        }

        $activeQuizId = (int) (
            $data['quizId'] ??
            $liveSession->active_quiz_id ??
            Quiz::where('event_id', $event->id)->value('id') ??
            0
        );
        if ($activeQuizId <= 0) {
            return response()->json(['message' => 'Paket kuis aktif tidak ditemukan.'], 404);
        }

        $resolvedQuestionId = ! empty($data['questionId'])
            ? (int) $data['questionId']
            : (int) (QuizQuestion::where('event_id', $event->id)
                ->where('quiz_id', $activeQuizId)
                ->orderBy('order_index')
                ->value('id') ?? 0);

        $progress = $this->ensureParticipantQuizProgressRecord(
            $event->id,
            $activeQuizId,
            $participant->id,
            $resolvedQuestionId > 0 ? $resolvedQuestionId : null
        );

        return response()->json([
            'ok' => true,
            'progress' => $this->serializeQuizProgress($progress),
            'serverNowMs' => (int) round(microtime(true) * 1000),
        ]);
    }

    public function submitQuizAnswer(Request $request, QuizScoringService $scoring): JsonResponse
    {
        $this->ensureQuizSchemaReady();

        $data = $request->validate([
            'eventId' => ['required'],
            'questionId' => ['required'],
            'participantId' => ['required'],
            'answer' => ['required', 'string', 'max:300'],
        ]);

        $event = TrainingEvent::findOrFail((int) $data['eventId']);
        $participant = Participant::where('event_id', $event->id)->findOrFail((int) $data['participantId']);
        $question = QuizQuestion::where('event_id', $event->id)->findOrFail((int) $data['questionId']);

        return DB::transaction(function () use ($event, $participant, $question, $data, $scoring) {
            $liveSession = LiveSession::where('event_id', $event->id)->lockForUpdate()->firstOrFail();

            $existing = QuizAnswer::where('question_id', $question->id)
                ->where('participant_id', $participant->id)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                return response()->json([
                    'answerId' => (string) $existing->id,
                    'isCorrect' => (bool) $existing->is_correct,
                    'basePoints' => (int) $existing->base_points,
                    'speedBonus' => (int) $existing->speed_bonus,
                    'totalPoints' => (int) $existing->total_points,
                    'responseMs' => (int) $existing->response_ms,
                    'alreadyAnswered' => true,
                    'correctAnswer' => (string) ($question->correct_answer ?? ''),
                    'explanation' => (string) ($question->explanation ?? ''),
                ]);
            }

            if ($liveSession->quiz_state !== 'open') {
                $pausedMsg = $liveSession->quiz_state === 'paused'
                    ? 'Kuis sedang dihentikan sementara oleh pemateri.'
                    : 'Waktu kuis untuk soal ini sedang tidak dibuka.';

                return response()->json(['message' => $pausedMsg], 409);
            }

            if ($liveSession->active_quiz_id && (int) $liveSession->active_quiz_id !== (int) $question->quiz_id) {
                return response()->json(['message' => 'Soal ini bukan bagian dari paket kuis yang sedang aktif.'], 409);
            }

            $nowMs = (int) round(microtime(true) * 1000);
            $quiz = Quiz::find($question->quiz_id);
            $durationMode = ($liveSession->quiz_duration_mode ?: ($quiz?->duration_mode ?: 'per_question')) === 'per_session'
                ? 'per_session'
                : 'per_question';
            $syncImmediate = $liveSession->quiz_sync_immediate !== false;

            $progress = $this->ensureParticipantQuizProgressRecord(
                $event->id,
                $question->quiz_id,
                $participant->id,
                $question->id
            );

            $firstQuestionId = (int) (QuizQuestion::where('event_id', $event->id)
                ->where('quiz_id', $question->quiz_id)
                ->orderBy('order_index')
                ->value('id') ?? 0);
            $isFirstQuestion = $firstQuestionId === (int) $question->id;

            $qMap = is_array($progress->question_started_at_ms) ? $progress->question_started_at_ms : [];
            if ($durationMode === 'per_session') {
                $effectiveDurationSeconds = max(
                    10,
                    (int) ($liveSession->quiz_session_duration_seconds ?: ($quiz?->session_duration_seconds ?: 180))
                );
                $startedAtMs = $syncImmediate
                    ? (int) ($liveSession->quiz_started_at_ms ?: $nowMs)
                    : (int) ($progress->session_started_at_ms ?: $nowMs);
            } else {
                $effectiveDurationSeconds = (int) $question->duration_seconds;
                if ($isFirstQuestion && $syncImmediate) {
                    $startedAtMs = (int) ($liveSession->quiz_started_at_ms ?: $nowMs);
                } else {
                    $startedAtMs = (int) ($qMap[(string) $question->id] ?? $progress->session_started_at_ms ?? $nowMs);
                }
            }

            $responseMs = max(250, min(7200000, $nowMs - $startedAtMs));

            $grade = $scoring->gradeSubmission(
                $question->type,
                $data['answer'],
                $question->correct_answer,
                $question->base_points,
                $question->max_speed_bonus,
                $question->speed_formula,
                $effectiveDurationSeconds,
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
                'answerId' => (string) $quizAnswer->id,
                'isCorrect' => $grade['isCorrect'],
                'basePoints' => $grade['basePoints'],
                'speedBonus' => $grade['speedBonus'],
                'totalPoints' => $grade['totalPoints'],
                'responseMs' => $responseMs,
                'alreadyAnswered' => false,
                'correctAnswer' => (string) ($question->correct_answer ?? ''),
                'explanation' => (string) ($question->explanation ?? ''),
            ]);
        });
    }

    public function submitGameResult(Request $request, CodingGameEngineService $engine): JsonResponse
    {
        $data = $request->validate([
            'eventId' => ['required'],
            'levelId' => ['required', 'string', 'max:40'],
            'participantId' => ['required'],
            'blocks' => ['required', 'array', 'min:1'],
            'elapsedMs' => ['required', 'integer', 'min:200', 'max:600000'],
        ]);

        $event = TrainingEvent::findOrFail((int) $data['eventId']);
        $participant = Participant::where('event_id', $event->id)->findOrFail((int) $data['participantId']);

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
            if (! in_array($data['levelId'], $enabledLevels, true)) {
                return response()->json(['message' => 'Level ini tidak diaktifkan pada kegiatan ini.'], 403);
            }

            $existing = GameResult::where('event_id', $event->id)
                ->where('level_id', $data['levelId'])
                ->where('participant_id', $participant->id)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                return response()->json([
                    'resultId' => (string) $existing->id,
                    'pointsAwarded' => (int) $existing->points_awarded,
                    'stars' => (int) $existing->stars,
                    'blocksUsed' => (int) $existing->blocks_used,
                    'stepsExecuted' => (int) $existing->steps_executed,
                    'alreadyCompleted' => true,
                ]);
            }

            $sim = $engine->simulate(
                $data['levelId'],
                $data['blocks'],
                $config->base_level_points,
                $config->efficiency_bonus,
                (int) $data['elapsedMs']
            );

            if (! $sim['success']) {
                return response()->json([
                    'message' => 'Susunan blok belum berhasil menyelesaikan level ini.',
                    'simulation' => $sim,
                ], 422);
            }

            $sig = $engine->signResult([
                'eventId' => $event->id,
                'levelId' => $data['levelId'],
                'participantId' => $participant->id,
                'pointsAwarded' => $sim['pointsAwarded'],
                'stars' => $sim['stars'],
            ]);

            $result = GameResult::create([
                'event_id' => $event->id,
                'level_id' => $data['levelId'],
                'participant_id' => $participant->id,
                'participant_name' => $participant->full_name,
                'blocks_used' => $sim['blocksUsed'],
                'steps_executed' => $sim['stepsExecuted'],
                'elapsed_ms' => (int) $data['elapsedMs'],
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
                'resultId' => (string) $result->id,
                'pointsAwarded' => $sim['pointsAwarded'],
                'stars' => $sim['stars'],
                'blocksUsed' => $sim['blocksUsed'],
                'stepsExecuted' => $sim['stepsExecuted'],
                'alreadyCompleted' => false,
            ]);
        });
    }

    // -------------------------------------------------------------------------
    // Storage & Presentation Helpers
    // -------------------------------------------------------------------------
    public function uploadStorage(Request $request): JsonResponse
    {
        try {
            $uploadedFile = $request->file('file');
            if (! $uploadedFile) {
                return response()->json([
                    'message' => 'Berkas tidak diterima server (kemungkinan melebihi batas upload_max_filesize / post_max_size PHP).',
                ], 422);
            }
            if (! $uploadedFile->isValid()) {
                $errCode = $uploadedFile->getError();
                if ($errCode === UPLOAD_ERR_INI_SIZE || $errCode === UPLOAD_ERR_FORM_SIZE) {
                    return response()->json([
                        'message' => 'Ukuran potongan/berkas melebihi batas PHP server (upload_max_filesize).',
                    ], 413);
                }

                return response()->json([
                    'message' => 'Berkas unggahan gagal diproses oleh server: '.$uploadedFile->getErrorMessage(),
                ], 422);
            }

            $request->validate([
                'path' => ['required', 'string', 'max:380'],
                'uploadId' => ['nullable', 'string', 'max:80'],
                'chunkIndex' => ['nullable', 'integer', 'min:0', 'max:500'],
                'totalChunks' => ['nullable', 'integer', 'min:1', 'max:500'],
            ]);

            if (($uploadedFile->getSize() ?: 0) > 51200 * 1024) {
                return response()->json([
                    'message' => 'Ukuran berkas melebihi batas maksimal 50 MB.',
                ], 422);
            }

            $rawPath = ltrim(str_replace('\\', '/', (string) $request->input('path')), '/');
            if ($rawPath === '' || str_contains($rawPath, '..') || str_starts_with($rawPath, '.chunks')) {
                return response()->json(['message' => 'Path penyimpanan tidak valid.'], 422);
            }

            $dir = dirname($rawPath);
            $name = basename($rawPath);
            $dir = ($dir === '.' || $dir === '') ? 'uploads' : $dir;
            $targetRelative = $dir === '' ? $name : $dir.'/'.$name;

            $uploadId = trim((string) $request->input('uploadId', ''));
            if ($uploadId !== '') {
                if (! preg_match('/^[a-zA-Z0-9_-]{8,80}$/', $uploadId)) {
                    return response()->json(['message' => 'ID sesi unggahan bertahap tidak valid.'], 422);
                }
                $chunkIndex = (int) $request->input('chunkIndex', -1);
                $totalChunks = (int) $request->input('totalChunks', 0);
                if ($totalChunks < 1 || $totalChunks > 500 || $chunkIndex < 0 || $chunkIndex >= $totalChunks) {
                    return response()->json(['message' => 'Metadata potongan unggahan tidak valid.'], 422);
                }

                $chunkDir = 'tmp_chunks/'.$uploadId;
                $chunkDirAbs = Storage::disk('local')->path($chunkDir);
                if (! is_dir($chunkDirAbs)) {
                    @mkdir($chunkDirAbs, 0775, true);
                }
                if (! is_dir($chunkDirAbs) || ! is_writable($chunkDirAbs)) {
                    return response()->json([
                        'message' => 'Direktori sementara storage/app/private tidak dapat ditulis oleh web server (jalankan chmod -R 775 storage dan sesuaikan chown).',
                    ], 500);
                }

                $partName = sprintf('part_%05d.bin', $chunkIndex);
                $realTmpPath = $uploadedFile->getRealPath();
                $chunkBytes = $realTmpPath ? @file_get_contents($realTmpPath) : false;
                if ($chunkBytes === false) {
                    return response()->json([
                        'message' => 'Gagal membaca berkas sementara di server PHP (periksa upload_tmp_dir / open_basedir / izin folder).',
                    ], 500);
                }

                $partAbs = $chunkDirAbs.DIRECTORY_SEPARATOR.$partName;
                if (@file_put_contents($partAbs, $chunkBytes) === false) {
                    return response()->json([
                        'message' => 'Server tidak dapat menulis potongan berkas ke storage/app/private (periksa izin chmod/chown folder storage).',
                    ], 500);
                }

                if ($chunkIndex < $totalChunks - 1) {
                    return response()->json([
                        'partial' => true,
                        'chunkIndex' => $chunkIndex,
                        'totalChunks' => $totalChunks,
                    ]);
                }

                $destAbsolute = Storage::disk('public')->path($targetRelative);
                $destParent = dirname($destAbsolute);
                if (! is_dir($destParent)) {
                    @mkdir($destParent, 0775, true);
                }
                if (! is_dir($destParent) || ! is_writable($destParent)) {
                    return response()->json([
                        'message' => 'Direktori storage/app/public tidak dapat ditulis oleh web server (jalankan chmod -R 775 storage dan sesuaikan chown).',
                    ], 500);
                }

                $outHandle = @fopen($destAbsolute, 'wb');
                if ($outHandle === false) {
                    return response()->json(['message' => 'Gagal membuka berkas tujuan di storage/app/public untuk penggabungan unggahan.'], 500);
                }

                try {
                    for ($i = 0; $i < $totalChunks; $i++) {
                        $pAbs = $chunkDirAbs.DIRECTORY_SEPARATOR.sprintf('part_%05d.bin', $i);
                        if (! is_file($pAbs)) {
                            return response()->json(['message' => 'Potongan berkas ke-'.($i + 1).' tidak ditemukan di server.'], 422);
                        }
                        $partContent = @file_get_contents($pAbs);
                        if ($partContent === false) {
                            return response()->json(['message' => 'Potongan berkas ke-'.($i + 1).' gagal dibaca dari penyimpanan sementara.'], 500);
                        }
                        fwrite($outHandle, $partContent);
                    }
                } finally {
                    fclose($outHandle);
                    for ($i = 0; $i < $totalChunks; $i++) {
                        @unlink($chunkDirAbs.DIRECTORY_SEPARATOR.sprintf('part_%05d.bin', $i));
                    }
                    @rmdir($chunkDirAbs);
                }

                return response()->json([
                    'downloadUrl' => PresentationProcessorService::publicStorageUrl($targetRelative),
                    'storagePath' => $targetRelative,
                ]);
            }

            $destAbsolute = Storage::disk('public')->path($targetRelative);
            $publicDirAbs = dirname($destAbsolute);
            if (! is_dir($publicDirAbs)) {
                @mkdir($publicDirAbs, 0775, true);
            }
            if (! is_dir($publicDirAbs) || ! is_writable($publicDirAbs)) {
                return response()->json([
                    'message' => 'Direktori storage/app/public tidak dapat ditulis oleh web server (periksa izin chmod/chown folder storage).',
                ], 500);
            }

            $moved = false;
            try {
                $uploadedFile->move($publicDirAbs, $name);
                $moved = is_file($destAbsolute);
            } catch (\Throwable) {
                $moved = false;
            }

            if (! $moved) {
                $realTmpPath = $uploadedFile->getRealPath();
                $bytes = $realTmpPath ? @file_get_contents($realTmpPath) : false;
                if ($bytes === false || @file_put_contents($destAbsolute, $bytes) === false) {
                    return response()->json([
                        'message' => 'Gagal menulis berkas ke storage/app/public. Pastikan izin tulis & ruang disk server mencukupi.',
                    ], 500);
                }
            }

            return response()->json([
                'downloadUrl' => PresentationProcessorService::publicStorageUrl($targetRelative),
                'storagePath' => $targetRelative,
            ]);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => $e->errors(),
            ], 422);
        } catch (\Throwable $e) {
            try {
                report($e);
            } catch (\Throwable) {
                // ignore if storage/logs is not writable
            }

            return response()->json([
                'message' => 'Gagal menyimpan berkas di server: '.$e->getMessage(),
            ], 500);
        }
    }

    public function deleteStorage(Request $request): JsonResponse
    {
        $path = ltrim(str_replace('\\', '/', (string) $request->input('path', '')), '/');
        if ($path !== '' && ! str_contains($path, '..')) {
            Storage::disk('public')->delete($path);
        }

        return response()->json(['ok' => true]);
    }

    public function presentationCapabilities(): JsonResponse
    {
        return response()->json([
            'libreofficeAvailable' => false,
            'phpZipAvailable' => class_exists(\ZipArchive::class),
            'chunkedUpload' => true,
            'recommendedChunkBytes' => 512 * 1024,
        ]);
    }

    public function convertPptx(Request $request): JsonResponse
    {
        if (! class_exists(\ZipArchive::class)) {
            return response()->json([
                'error' => 'Ekstensi PHP zip (ZipArchive) belum aktif di server produksi. Aktifkan php-zip lalu reload PHP/web server.',
            ], 500);
        }

        $request->validate([
            'file' => ['required', 'file', 'max:51200'],
        ]);

        $file = $request->file('file');
        $zip = new \ZipArchive();
        if ($zip->open($file->getRealPath()) !== true) {
            return response()->json(['error' => 'Gagal membuka arsip .pptx di server PHP.'], 422);
        }

        $slides = [];
        try {
            $slideNames = [];
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $name = $zip->getNameIndex($i);
                if (preg_match('#^ppt/slides/slide(\d+)\.xml$#i', $name, $m)) {
                    $slideNames[(int) $m[1]] = $name;
                }
            }
            ksort($slideNames);

            $pageNum = 1;
            foreach ($slideNames as $name) {
                $xml = $zip->getFromName($name) ?: '';
                $texts = [];
                if (preg_match_all('/<a:p\b[^>]*>(.*?)<\/a:p>/s', $xml, $pMatches)) {
                    foreach ($pMatches[1] as $pInner) {
                        if (preg_match_all('/<a:t[^>]*>(.*?)<\/a:t>/s', $pInner, $tMatches)) {
                            $line = trim(html_entity_decode(implode('', $tMatches[1]), ENT_QUOTES | ENT_XML1, 'UTF-8'));
                            if ($line !== '') {
                                $texts[] = $line;
                            }
                        }
                    }
                }
                $title = $texts[0] ?? ('Slide '.$pageNum);
                $bullets = array_slice($texts, 1, 10);
                $slides[] = [
                    'slideNumber' => $pageNum,
                    'title' => mb_substr($title, 0, 140),
                    'bullets' => $bullets,
                    'bodyText' => implode("\n", $bullets),
                    'bgColor' => '#1E1B4B',
                    'textColor' => '#FFFFFF',
                ];
                $pageNum++;
            }
        } finally {
            $zip->close();
        }

        return response()->json([
            'engine' => 'xml_svg_fallback',
            'slides' => $slides,
        ]);
    }

    public function quizSeal(Request $request): JsonResponse
    {
        $data = $request->validate([
            'eventId' => ['required'],
            'quizId' => ['nullable'],
            'questionId' => ['nullable'],
            'countdownSeconds' => ['nullable', 'integer', 'min:0', 'max:15'],
        ]);

        $event = TrainingEvent::findOrFail((int) $data['eventId']);

        if (! empty($data['questionId'])) {
            QuizQuestion::where('event_id', $event->id)->findOrFail((int) $data['questionId']);
        } elseif (! empty($data['quizId'])) {
            Quiz::where('event_id', $event->id)->findOrFail((int) $data['quizId']);
        }

        $countdown = (int) ($data['countdownSeconds'] ?? 3);

        return response()->json([
            'challengeToken' => Str::random(24),
            'startedAtMs' => (int) round((microtime(true) + $countdown) * 1000),
            'quizId' => ! empty($data['quizId']) ? (string) $data['quizId'] : null,
            'questionId' => ! empty($data['questionId']) ? (string) $data['questionId'] : null,
        ]);
    }

    // -------------------------------------------------------------------------
    // Admin Endpoints
    // -------------------------------------------------------------------------
    public function listAdmins(Request $request): JsonResponse
    {
        abort_unless($request->user()?->isSuperAdmin(), 403);
        $admins = User::orderBy('name')->get()->map(fn (User $u) => [
            'uid' => (string) $u->id,
            'email' => $u->email,
            'displayName' => $u->name,
            'role' => $u->role,
            'createdAt' => $u->created_at?->toISOString(),
        ])->values();

        return response()->json(['admins' => $admins]);
    }

    public function upsertAdmin(Request $request): JsonResponse
    {
        abort_unless($request->user()?->isSuperAdmin(), 403);
        $data = $request->validate([
            'email' => ['required', 'email', 'max:160'],
            'displayName' => ['required', 'string', 'max:120'],
            'role' => ['required', 'in:super_admin,admin,presenter'],
            'password' => ['nullable', 'string', 'min:6'],
        ]);

        $existing = User::where('email', strtolower(trim($data['email'])))->first();
        if ($existing) {
            $existing->update([
                'name' => trim($data['displayName']),
                'role' => $data['role'],
                ...(! empty($data['password']) ? ['password' => Hash::make($data['password'])] : []),
            ]);
            $u = $existing->fresh();
        } else {
            $u = User::create([
                'email' => strtolower(trim($data['email'])),
                'name' => trim($data['displayName']),
                'role' => $data['role'],
                'password' => Hash::make($data['password'] ?: 'Nusantara2026!'),
            ]);
        }

        return response()->json([
            'ok' => true,
            'admin' => [
                'uid' => (string) $u->id,
                'email' => $u->email,
                'displayName' => $u->name,
                'role' => $u->role,
            ],
        ]);
    }

    public function removeAdmin(Request $request, User $user): JsonResponse
    {
        abort_unless($request->user()?->isSuperAdmin(), 403);
        if ((int) $user->id === (int) $request->user()->id) {
            return response()->json(['message' => 'Akun Super Admin yang sedang aktif tidak dapat dihapus.'], 422);
        }
        $user->delete();

        return response()->json(['ok' => true]);
    }

    public function listEvents(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = TrainingEvent::orderByDesc('id');
        if ($user->role === 'admin') {
            $query->where('owner_id', $user->id);
        }

        $events = $query->get()->map(fn ($e) => $this->serializeEvent($e))->values();

        return response()->json(['events' => $events]);
    }

    public function createEvent(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:140'],
            'description' => ['nullable', 'string', 'max:1000'],
            'eventDate' => ['required', 'string', 'max:40'],
            'accessCode' => ['required', 'string', 'min:4', 'max:16', 'alpha_num', 'unique:training_events,access_code'],
            'status' => ['nullable', 'in:draft,active,paused,finished'],
            'requirePin' => ['nullable', 'boolean'],
        ]);

        $event = TrainingEvent::create([
            'title' => trim($data['title']),
            'description' => trim((string) ($data['description'] ?? '')),
            'event_date' => $data['eventDate'],
            'access_code' => strtoupper(trim($data['accessCode'])),
            'status' => $data['status'] ?? 'active',
            'require_pin' => (bool) ($data['requirePin'] ?? false),
            'owner_id' => $request->user()->id,
            'participant_count' => 0,
        ]);

        $this->seedEventDefaults($event);

        return response()->json(['id' => (string) $event->id, 'event' => $this->serializeEvent($event)]);
    }

    public function updateEvent(Request $request, TrainingEvent $event): JsonResponse
    {
        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:140'],
            'description' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'eventDate' => ['sometimes', 'string', 'max:40'],
            'status' => ['sometimes', 'in:draft,active,paused,finished'],
            'requirePin' => ['sometimes', 'boolean'],
        ]);

        $patch = [];
        if (array_key_exists('title', $data)) {
            $patch['title'] = trim($data['title']);
        }
        if (array_key_exists('description', $data)) {
            $patch['description'] = trim((string) ($data['description'] ?? ''));
        }
        if (array_key_exists('eventDate', $data)) {
            $patch['event_date'] = $data['eventDate'];
        }
        if (array_key_exists('status', $data)) {
            $patch['status'] = $data['status'];
        }
        if (array_key_exists('requirePin', $data)) {
            $patch['require_pin'] = (bool) $data['requirePin'];
        }

        $event->update($patch);

        return response()->json(['ok' => true, 'event' => $this->serializeEvent($event->fresh())]);
    }

    public function duplicateEvent(Request $request, TrainingEvent $event): JsonResponse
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

        $this->seedEventDefaults($copy);

        return response()->json(['id' => (string) $copy->id, 'event' => $this->serializeEvent($copy)]);
    }

    public function deleteEvent(TrainingEvent $event): JsonResponse
    {
        $event->delete();

        return response()->json(['ok' => true]);
    }

    public function seedSampleEvent(Request $request): JsonResponse
    {
        $code = 'GTK'.strtoupper(substr(bin2hex(random_bytes(2)), 0, 4));
        $event = TrainingEvent::create([
            'title' => 'Workshop Pembelajaran Digital & Gamifikasi',
            'description' => 'Kegiatan pelatihan contoh lengkap dengan materi slide, peserta, kuis cepat, dan coding game.',
            'event_date' => now()->format('Y-m-d'),
            'access_code' => $code,
            'status' => 'active',
            'require_pin' => false,
            'owner_id' => $request->user()->id,
            'participant_count' => 3,
        ]);

        $this->seedEventDefaults($event);

        $sampleParticipants = [
            ['participant_code' => 'P001', 'full_name' => 'Rina Kartika', 'institution' => 'SMP Negeri 1 Nusantara', 'city' => 'Bandung', 'province' => 'Jawa Barat', 'group_name' => 'Kelompok A'],
            ['participant_code' => 'P002', 'full_name' => 'Bagus Santoso', 'institution' => 'SMA Negeri 2 Harapan', 'city' => 'Surabaya', 'province' => 'Jawa Timur', 'group_name' => 'Kelompok A'],
            ['participant_code' => 'P003', 'full_name' => 'Siti Aminah', 'institution' => 'SD Negeri 5 Pelita', 'city' => 'Yogyakarta', 'province' => 'DI Yogyakarta', 'group_name' => 'Kelompok B'],
        ];
        foreach ($sampleParticipants as $sp) {
            Participant::create($sp + ['event_id' => $event->id, 'has_pin' => false, 'is_online' => false]);
        }

        $s1 = PresentationSlide::create([
            'event_id' => $event->id,
            'order_index' => 0,
            'template' => 'cover',
            'render_mode' => 'template',
            'module_title' => 'Materi 1: Pedagogi Digital',
            'title' => 'Selamat Datang di Pelatihan Guru Digital',
            'subtitle' => 'Integrasi Presentasi, Kuis Cepat, dan Gamifikasi Kelas',
            'body_text' => 'Siapkan perangkat Anda dan ikuti setiap sesi secara aktif.',
            'image_url' => '/images/hero_training_stage_1796018505563.jpg',
            'bg_color' => '#1E1B4B',
            'text_color' => '#FFFFFF',
            'host_dialog' => 'Halo, Bapak dan Ibu Guru! Mari kita mulai sesi pelatihan interaktif hari ini.',
            'host_speaker' => 'A',
        ]);

        PresentationSlide::create([
            'event_id' => $event->id,
            'order_index' => 1,
            'template' => 'image_explain',
            'render_mode' => 'template',
            'module_title' => 'Materi 1: Pedagogi Digital',
            'title' => 'Pembelajaran Kolaboratif di Era Digital',
            'subtitle' => 'Mengubah Kelas Pasif Menjadi Arena Eksplorasi',
            'body_text' => 'Gunakan umpan balik instan untuk membantu memahami capaian belajar peserta.',
            'image_url' => '/images/slide_digital_pedagogy_1796018506127.jpg',
            'bg_color' => '#FFFFFF',
            'text_color' => '#0F172A',
            'host_dialog' => 'Perhatikan ilustrasi berikut tentang kolaborasi guru di ruang kelas modern.',
            'host_speaker' => 'B',
        ]);

        $quiz = Quiz::create([
            'event_id' => $event->id,
            'title' => 'Kuis Cepat Pedagogi & Komputasi',
            'description' => 'Evaluasi singkat pemahaman materi.',
            'speed_formula' => 'linear',
        ]);

        $q1 = QuizQuestion::create([
            'event_id' => $event->id,
            'quiz_id' => $quiz->id,
            'order_index' => 0,
            'type' => 'multiple_choice',
            'prompt' => 'Apa manfaat utama penggunaan blok perulangan (LOOP) dalam Coding Game?',
            'options' => [
                'Mengurangi jumlah blok perintah agar program lebih efisien',
                'Menambah panjang baris kode tanpa batas',
                'Mengganti warna papan permainan',
                'Menghapus seluruh rintangan di papan',
            ],
            'duration_seconds' => 25,
            'base_points' => 100,
            'max_speed_bonus' => 50,
            'speed_formula' => 'linear',
            'correct_answer' => 'Mengurangi jumlah blok perintah agar program lebih efisien',
            'explanation' => 'Blok LOOP memungkinkan serangkaian instruksi dijalankan berulang kali dengan jumlah blok yang minimal.',
        ]);

        LiveSession::where('event_id', $event->id)->update([
            'mode' => 'presentation',
            'session_status' => 'live',
            'active_slide_id' => $s1->id,
            'active_slide_index' => 0,
            'active_quiz_id' => $quiz->id,
            'active_question_id' => $q1->id,
        ]);

        return response()->json(['id' => (string) $event->id]);
    }

    public function adminEventBundle(TrainingEvent $event): JsonResponse
    {
        $this->ensureQuizSchemaReady();

        $participants = Participant::where('event_id', $event->id)->orderBy('full_name')->get();
        $session = LiveSession::firstOrCreate(['event_id' => $event->id]);
        $slides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get();
        $decks = PresentationDeck::where('event_id', $event->id)->latest()->get();
        $quizzes = Quiz::where('event_id', $event->id)->orderByDesc('created_at')->get();
        $questions = QuizQuestion::where('event_id', $event->id)->orderBy('order_index')->get();
        $quizAnswers = QuizAnswer::where('event_id', $event->id)->orderByDesc('submitted_at')->get();
        $gameConfig = CodingGameConfig::firstOrCreate(
            ['event_id' => $event->id],
            [
                'enabled_levels' => ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
                'base_level_points' => 150,
                'efficiency_bonus' => 50,
            ]
        );
        $gameResults = GameResult::where('event_id', $event->id)->orderByDesc('completed_at')->get();
        $leaderboard = LeaderboardEntry::where('event_id', $event->id)
            ->orderByDesc('total_points')
            ->limit(250)
            ->get();
        $dialogs = CharacterDialog::where('event_id', $event->id)->get();
        $audioAssets = AudioAsset::where('event_id', $event->id)->get();

        $questionKeys = [];
        foreach ($questions as $qq) {
            $questionKeys[(string) $qq->id] = [
                'eventId' => (string) $qq->event_id,
                'questionId' => (string) $qq->id,
                'correctAnswer' => $qq->correct_answer,
                'explanation' => $qq->explanation ?? '',
                'updatedAt' => $qq->updated_at?->toISOString(),
            ];
        }

        return response()->json([
            'participants' => $participants->map(fn ($p) => $this->serializeParticipant($p))->values(),
            'session' => $this->serializeLiveSession($session),
            'slides' => $slides->map(fn ($s) => $this->serializeSlide($s))->values(),
            'decks' => $decks->map(fn ($d) => $this->serializeDeck($d))->values(),
            'quizzes' => $quizzes->map(fn ($q) => $this->serializeQuiz($q))->values(),
            'questions' => $questions->map(fn ($qq) => $this->serializeQuestion($qq))->values(),
            'questionKeys' => $questionKeys,
            'quizAnswers' => $quizAnswers->map(fn ($qa) => $this->serializeQuizAnswer($qa))->values(),
            'gameConfig' => $this->serializeGameConfig($gameConfig),
            'gameResults' => $gameResults->map(fn ($gr) => $this->serializeGameResult($gr))->values(),
            'leaderboard' => $leaderboard->map(fn ($lb) => $this->serializeLeaderboard($lb))->values(),
            'dialogs' => $dialogs->map(fn ($d) => $this->serializeDialog($d))->values(),
            'audioAssets' => $audioAssets->map(fn ($a) => $this->serializeAudio($a))->values(),
        ]);
    }

    public function importParticipants(Request $request, TrainingEvent $event): JsonResponse
    {
        $data = $request->validate([
            'rows' => ['required', 'array', 'min:1'],
            'rows.*.fullName' => ['required', 'string', 'max:120'],
            'rows.*.institution' => ['nullable', 'string', 'max:140'],
            'rows.*.participantCode' => ['nullable', 'string', 'max:40'],
            'rows.*.city' => ['nullable', 'string', 'max:80'],
            'rows.*.province' => ['nullable', 'string', 'max:80'],
            'rows.*.groupName' => ['nullable', 'string', 'max:60'],
            'rows.*.pin' => ['nullable', 'string', 'max:20'],
        ]);

        $count = 0;
        DB::transaction(function () use ($event, $data, &$count) {
            $baseCount = Participant::where('event_id', $event->id)->count();
            foreach ($data['rows'] as $row) {
                $code = trim((string) ($row['participantCode'] ?? ''));
                if ($code === '') {
                    $baseCount++;
                    $code = 'P'.str_pad((string) $baseCount, 3, '0', STR_PAD_LEFT).'_'.substr(bin2hex(random_bytes(2)), 0, 3);
                }
                $pin = trim((string) ($row['pin'] ?? ''));
                Participant::updateOrCreate(
                    ['event_id' => $event->id, 'participant_code' => $code],
                    [
                        'full_name' => trim($row['fullName']),
                        'institution' => trim((string) ($row['institution'] ?? '-')) ?: '-',
                        'city' => trim((string) ($row['city'] ?? '')) ?: null,
                        'province' => trim((string) ($row['province'] ?? '')) ?: null,
                        'group_name' => trim((string) ($row['groupName'] ?? '')) ?: null,
                        'has_pin' => $pin !== '',
                        'pin_hash' => $pin !== '' ? Hash::make($pin) : null,
                    ]
                );
                $count++;
            }

            $event->update(['participant_count' => Participant::where('event_id', $event->id)->count()]);
        });

        return response()->json(['ok' => true, 'imported' => $count]);
    }

    public function updateParticipant(Request $request, Participant $participant): JsonResponse
    {
        $data = $request->validate([
            'fullName' => ['sometimes', 'string', 'max:120'],
            'institution' => ['sometimes', 'nullable', 'string', 'max:140'],
            'city' => ['sometimes', 'nullable', 'string', 'max:80'],
            'province' => ['sometimes', 'nullable', 'string', 'max:80'],
            'groupName' => ['sometimes', 'nullable', 'string', 'max:60'],
            'hasPin' => ['sometimes', 'boolean'],
            'pin' => ['sometimes', 'nullable', 'string', 'max:20'],
        ]);

        $patch = [];
        if (array_key_exists('fullName', $data)) {
            $patch['full_name'] = trim($data['fullName']);
        }
        if (array_key_exists('institution', $data)) {
            $patch['institution'] = trim((string) ($data['institution'] ?? '-')) ?: '-';
        }
        if (array_key_exists('city', $data)) {
            $patch['city'] = trim((string) ($data['city'] ?? '')) ?: null;
        }
        if (array_key_exists('province', $data)) {
            $patch['province'] = trim((string) ($data['province'] ?? '')) ?: null;
        }
        if (array_key_exists('groupName', $data)) {
            $patch['group_name'] = trim((string) ($data['groupName'] ?? '')) ?: null;
        }
        if (! empty($data['pin'])) {
            $patch['has_pin'] = true;
            $patch['pin_hash'] = Hash::make(trim($data['pin']));
        } elseif (array_key_exists('hasPin', $data) && ! $data['hasPin']) {
            $patch['has_pin'] = false;
            $patch['pin_hash'] = null;
        }

        $participant->update($patch);

        return response()->json(['ok' => true, 'participant' => $this->serializeParticipant($participant->fresh())]);
    }

    public function deleteParticipant(Participant $participant): JsonResponse
    {
        $eventId = $participant->event_id;
        $participant->delete();
        TrainingEvent::where('id', $eventId)->update([
            'participant_count' => Participant::where('event_id', $eventId)->count(),
        ]);

        return response()->json(['ok' => true]);
    }

    public function updateLiveSession(Request $request, TrainingEvent $event): JsonResponse
    {
        $this->ensureQuizSchemaReady();

        $session = LiveSession::firstOrCreate(['event_id' => $event->id]);
        $in = $request->all();

        $map = [
            'mode' => 'mode',
            'sessionStatus' => 'session_status',
            'activeSlideId' => 'active_slide_id',
            'activeSlideIndex' => 'active_slide_index',
            'activeQuizId' => 'active_quiz_id',
            'activeQuestionId' => 'active_question_id',
            'quizState' => 'quiz_state',
            'quizStartedAtMs' => 'quiz_started_at_ms',
            'quizPausedAtMs' => 'quiz_paused_at_ms',
            'quizChallengeToken' => 'quiz_challenge_token',
            'quizSyncImmediate' => 'quiz_sync_immediate',
            'quizDurationMode' => 'quiz_duration_mode',
            'quizSessionDurationSeconds' => 'quiz_session_duration_seconds',
            'activeGameLevelId' => 'active_game_level_id',
            'gameState' => 'game_state',
            'leaderboardVisible' => 'leaderboard_visible',
            'leaderboardMode' => 'leaderboard_mode',
            'hideScoresTemporarily' => 'hide_scores_temporarily',
            'hostSpeaker' => 'host_speaker',
            'hostExpression' => 'host_expression',
            'hostDialogText' => 'host_dialog_text',
            'musicTrack' => 'music_track',
            'musicEnabled' => 'music_enabled',
            'sfxEnabled' => 'sfx_enabled',
        ];

        $patch = [];
        foreach ($map as $camel => $snake) {
            if (array_key_exists($camel, $in)) {
                $val = $in[$camel];
                if (in_array($snake, ['active_slide_id', 'active_quiz_id', 'active_question_id'], true)) {
                    $patch[$snake] = ($val === null || $val === '') ? null : (int) $val;
                } elseif (in_array($snake, ['active_slide_index', 'quiz_started_at_ms', 'quiz_paused_at_ms', 'quiz_session_duration_seconds'], true)) {
                    $patch[$snake] = $val === null ? null : (int) $val;
                } elseif ($snake === 'quiz_sync_immediate') {
                    $patch[$snake] = (bool) $val;
                } elseif ($snake === 'quiz_duration_mode') {
                    $patch[$snake] = $val === 'per_session' ? 'per_session' : 'per_question';
                } else {
                    $patch[$snake] = $val;
                }
            }
        }

        $targetQuizId = (int) ($patch['active_quiz_id'] ?? $session->active_quiz_id ?? 0);
        $nowMs = (int) round(microtime(true) * 1000);
        $restartQuiz = ! empty($in['restartQuiz']);

        if (($patch['quiz_state'] ?? null) === 'open') {
            $isResumingFromPause =
                $session->quiz_state === 'paused' &&
                $session->quiz_paused_at_ms !== null &&
                ! $restartQuiz &&
                (! array_key_exists('active_quiz_id', $patch) || (int) $patch['active_quiz_id'] === (int) $session->active_quiz_id);

            if ($isResumingFromPause) {
                $pausedDelta = max(0, $nowMs - (int) $session->quiz_paused_at_ms);
                if ($session->quiz_started_at_ms) {
                    $patch['quiz_started_at_ms'] = (int) $session->quiz_started_at_ms + $pausedDelta;
                }
                if ($targetQuizId > 0 && $pausedDelta > 0) {
                    $rows = ParticipantQuizProgress::where('event_id', $event->id)
                        ->where('quiz_id', $targetQuizId)
                        ->get();
                    foreach ($rows as $row) {
                        $qMap = is_array($row->question_started_at_ms) ? $row->question_started_at_ms : [];
                        foreach ($qMap as $qId => $ts) {
                            $qMap[$qId] = (int) $ts + $pausedDelta;
                        }
                        $row->update([
                            'session_started_at_ms' => (int) $row->session_started_at_ms + $pausedDelta,
                            'question_started_at_ms' => $qMap,
                        ]);
                    }
                }
                $patch['quiz_paused_at_ms'] = null;
            } elseif (empty($patch['quiz_started_at_ms']) || in_array($session->quiz_state, ['closed', 'idle'], true) || $restartQuiz) {
                $syncImmediate = array_key_exists('quiz_sync_immediate', $patch)
                    ? (bool) $patch['quiz_sync_immediate']
                    : ($session->quiz_sync_immediate !== false);
                $patch['quiz_started_at_ms'] = $patch['quiz_started_at_ms'] ?? ($nowMs + ($syncImmediate ? 3000 : 0));
                $patch['quiz_challenge_token'] = $patch['quiz_challenge_token'] ?? Str::random(24);
                $patch['quiz_paused_at_ms'] = null;
                if ($targetQuizId > 0 && (in_array($session->quiz_state, ['idle', 'closed'], true) || $restartQuiz)) {
                    ParticipantQuizProgress::where('event_id', $event->id)
                        ->where('quiz_id', $targetQuizId)
                        ->delete();
                }
            }
        } elseif (($patch['quiz_state'] ?? null) === 'paused') {
            if ($session->quiz_state === 'open') {
                $patch['quiz_paused_at_ms'] = $nowMs;
            }
        } elseif (in_array($patch['quiz_state'] ?? null, ['closed', 'idle'], true)) {
            $patch['quiz_paused_at_ms'] = null;
        }

        $session->update($patch);

        return response()->json(['ok' => true, 'session' => $this->serializeLiveSession($session->fresh())]);
    }

    public function restartQuiz(Request $request, TrainingEvent $event): JsonResponse
    {
        $this->ensureQuizSchemaReady();

        $in = $request->all();

        $session = DB::transaction(function () use ($event, $in) {
            $session = LiveSession::where('event_id', $event->id)->lockForUpdate()->first();
            if (! $session) {
                $session = LiveSession::create(['event_id' => $event->id]);
            }

            $requestedQuizId = ! empty($in['quizId']) ? (int) $in['quizId'] : 0;
            $targetQuizId = $requestedQuizId > 0
                ? $requestedQuizId
                : (int) ($session->active_quiz_id ?: (Quiz::where('event_id', $event->id)->orderByDesc('created_at')->value('id') ?? 0));

            $questionQuery = QuizQuestion::where('event_id', $event->id)->orderBy('order_index');
            if ($targetQuizId > 0) {
                $questionQuery->where('quiz_id', $targetQuizId);
            }
            $quizQuestions = $questionQuery->get();
            $questionIds = $quizQuestions->pluck('id')->all();
            $firstQuestionId = $quizQuestions->first()?->id;

            QuizAnswer::where('event_id', $event->id)
                ->when($targetQuizId > 0, function ($query) use ($targetQuizId, $questionIds) {
                    $query->where(function ($sub) use ($targetQuizId, $questionIds) {
                        $sub->where('quiz_id', $targetQuizId);
                        if (! empty($questionIds)) {
                            $sub->orWhereIn('question_id', $questionIds);
                        }
                    });
                })
                ->delete();

            $progressQuery = ParticipantQuizProgress::where('event_id', $event->id);
            if ($targetQuizId > 0) {
                $progressQuery->where('quiz_id', $targetQuizId);
            }
            $progressQuery->delete();

            $remainingTotals = QuizAnswer::where('event_id', $event->id)
                ->selectRaw('participant_id, COALESCE(SUM(total_points), 0) as quiz_pts, COALESCE(SUM(speed_bonus), 0) as speed_pts')
                ->groupBy('participant_id')
                ->get()
                ->keyBy('participant_id');

            $entries = LeaderboardEntry::where('event_id', $event->id)->lockForUpdate()->get();
            foreach ($entries as $entry) {
                $agg = $remainingTotals->get($entry->participant_id);
                $quizPts = $agg ? (int) $agg->quiz_pts : 0;
                $speedPts = $agg ? (int) $agg->speed_pts : 0;
                $entry->update([
                    'quiz_points' => $quizPts,
                    'speed_bonus_total' => $speedPts,
                    'total_points' => $quizPts + (int) $entry->game_points,
                ]);
            }

            $quiz = $targetQuizId > 0 ? Quiz::find($targetQuizId) : null;
            $syncImmediate = array_key_exists('syncImmediate', $in)
                ? (bool) $in['syncImmediate']
                : ($session->quiz_sync_immediate !== false);
            $durationMode = ($in['durationMode'] ?? $session->quiz_duration_mode ?? $quiz?->duration_mode ?? 'per_question') === 'per_session'
                ? 'per_session'
                : 'per_question';
            $sessionDurationSeconds = max(
                10,
                min(7200, (int) ($in['sessionDurationSeconds'] ?? $session->quiz_session_duration_seconds ?? $quiz?->session_duration_seconds ?? 180))
            );
            $nowMs = (int) round(microtime(true) * 1000);

            $session->update([
                'mode' => 'quiz',
                'session_status' => 'live',
                'active_quiz_id' => $targetQuizId > 0 ? $targetQuizId : null,
                'active_question_id' => $firstQuestionId ? (int) $firstQuestionId : null,
                'quiz_state' => 'open',
                'quiz_started_at_ms' => $nowMs + ($syncImmediate ? 3000 : 0),
                'quiz_paused_at_ms' => null,
                'quiz_challenge_token' => Str::random(24),
                'quiz_sync_immediate' => $syncImmediate,
                'quiz_duration_mode' => $durationMode,
                'quiz_session_duration_seconds' => $sessionDurationSeconds,
                'music_track' => 'quiz',
                'host_speaker' => 'both',
                'host_expression' => 'encouraging',
                'host_dialog_text' => $syncImmediate
                    ? 'Kuis dimulai ulang! Semua peserta dipersilakan menjawab kembali dari soal pertama!'
                    : 'Kuis dimulai ulang! Masuk ruang kuis untuk menjawab kembali dari soal pertama!',
            ]);

            return $session->fresh();
        });

        return response()->json([
            'ok' => true,
            'session' => $this->serializeLiveSession($session),
        ]);
    }

    public function saveSlide(Request $request, TrainingEvent $event): JsonResponse
    {
        $in = $request->all();
        $slideId = ! empty($in['id']) ? (int) $in['id'] : null;

        $attrs = [
            'event_id' => $event->id,
            'order_index' => (int) ($in['orderIndex'] ?? PresentationSlide::where('event_id', $event->id)->count()),
            'template' => $in['template'] ?? 'main',
            'render_mode' => $in['renderMode'] ?? 'template',
            'title' => trim((string) ($in['title'] ?? 'Slide Materi')) ?: 'Slide Materi',
            'subtitle' => $in['subtitle'] ?? null,
            'body_text' => (string) ($in['bodyText'] ?? ''),
            'image_url' => $in['imageUrl'] ?? null,
            'thumbnail_url' => $in['thumbnailUrl'] ?? ($in['imageUrl'] ?? null),
            'video_url' => $in['videoUrl'] ?? null,
            'bg_color' => $in['bgColor'] ?? '#1E1B4B',
            'text_color' => $in['textColor'] ?? '#FFFFFF',
            'module_title' => $in['moduleTitle'] ?? null,
            'presenter_notes' => $in['presenterNotes'] ?? null,
            'host_dialog' => $in['hostDialog'] ?? null,
            'host_speaker' => $in['hostSpeaker'] ?? 'A',
        ];

        if ($slideId) {
            $slide = PresentationSlide::where('event_id', $event->id)->findOrFail($slideId);
            $slide->update($attrs);
        } else {
            $slide = PresentationSlide::create($attrs);
            LiveSession::where('event_id', $event->id)
                ->whereNull('active_slide_id')
                ->update(['active_slide_id' => $slide->id, 'active_slide_index' => 0]);
        }

        return response()->json(['id' => (string) $slide->id, 'slide' => $this->serializeSlide($slide->fresh())]);
    }

    public function createDeckWithSlides(Request $request, TrainingEvent $event): JsonResponse
    {
        $data = $request->validate([
            'deckTitle' => ['required', 'string', 'max:160'],
            'fileName' => ['required', 'string', 'max:200'],
            'fileType' => ['required', 'in:pdf,pptx'],
            'fileSizeBytes' => ['required', 'integer', 'min:0'],
            'originalFileUrl' => ['required', 'string', 'max:500'],
            'storagePath' => ['required', 'string', 'max:400'],
            'conversionEngine' => ['required', 'in:pdfjs,libreoffice,xml_svg_fallback'],
            'pages' => ['required', 'array', 'min:1'],
            'publishLiveNow' => ['nullable', 'boolean'],
            'replaceExisting' => ['nullable', 'boolean'],
        ]);

        return DB::transaction(function () use ($request, $event, $data) {
            if (! empty($data['replaceExisting'])) {
                $oldDecks = PresentationDeck::where('event_id', $event->id)->get();
                foreach ($oldDecks as $od) {
                    if ($od->original_file_path) {
                        Storage::disk('public')->delete($od->original_file_path);
                    }
                    Storage::disk('public')->deleteDirectory("presentations/{$event->id}/deck-{$od->id}");
                    $od->delete();
                }
                PresentationSlide::where('event_id', $event->id)->delete();
            }

            $deck = PresentationDeck::create([
                'event_id' => $event->id,
                'title' => Str::limit(trim($data['deckTitle']), 160, ''),
                'file_name' => Str::limit($data['fileName'], 200, ''),
                'file_type' => $data['fileType'],
                'file_size_bytes' => (int) $data['fileSizeBytes'],
                'original_file_path' => Str::limit($data['storagePath'], 400, ''),
                'original_file_url' => Str::limit($data['originalFileUrl'], 500, ''),
                'conversion_engine' => $data['conversionEngine'],
                'page_count' => count($data['pages']),
                'published' => true,
                'uploaded_by_id' => $request->user()?->id,
            ]);

            $startOrder = (int) (PresentationSlide::where('event_id', $event->id)->max('order_index') ?? -1) + 1;
            $firstSlide = null;

            foreach ($data['pages'] as $idx => $p) {
                $rawTitle = trim((string) ($p['title'] ?? 'Slide '.($idx + 1))) ?: 'Slide '.($idx + 1);
                $slide = PresentationSlide::create([
                    'event_id' => $event->id,
                    'source_deck_id' => $deck->id,
                    'order_index' => $startOrder + $idx,
                    'template' => ! empty($p['renderAsTemplate']) ? ($idx === 0 ? 'cover' : 'main') : 'image_explain',
                    'render_mode' => ! empty($p['renderAsTemplate']) ? 'template' : 'image_slide',
                    'title' => Str::limit($rawTitle, 160, ''),
                    'body_text' => (string) ($p['bodyText'] ?? ''),
                    'image_url' => isset($p['imageUrl']) ? Str::limit((string) $p['imageUrl'], 500, '') : null,
                    'thumbnail_url' => isset($p['thumbnailUrl'])
                        ? Str::limit((string) $p['thumbnailUrl'], 500, '')
                        : (isset($p['imageUrl']) ? Str::limit((string) $p['imageUrl'], 500, '') : null),
                    'bg_color' => Str::limit((string) ($p['bgColor'] ?? '#1E1B4B'), 20, ''),
                    'text_color' => '#FFFFFF',
                    'module_title' => Str::limit(trim($data['deckTitle']), 120, ''),
                    'page_number' => (int) ($p['pageNumber'] ?? ($idx + 1)),
                    'aspect_ratio' => (float) ($p['aspectRatio'] ?? 1.777),
                    'attachment_label' => Str::limit('Unduh File Asli ('.strtoupper($data['fileType']).')', 120, ''),
                    'attachment_url' => Str::limit($data['originalFileUrl'], 500, ''),
                    'host_speaker' => 'A',
                ]);
                if (! $firstSlide) {
                    $firstSlide = $slide;
                }
            }

            if ($firstSlide && ! empty($data['publishLiveNow'])) {
                LiveSession::updateOrCreate(
                    ['event_id' => $event->id],
                    [
                        'mode' => 'presentation',
                        'session_status' => 'live',
                        'active_slide_id' => $firstSlide->id,
                        'active_slide_index' => $startOrder,
                        'music_track' => 'presentation',
                    ]
                );
            }

            return response()->json([
                'deckId' => (string) $deck->id,
                'firstSlideId' => $firstSlide ? (string) $firstSlide->id : null,
            ]);
        });
    }

    public function addStarterDeck(TrainingEvent $event): JsonResponse
    {
        $startOrder = (int) (PresentationSlide::where('event_id', $event->id)->max('order_index') ?? -1) + 1;
        $starter = [
            [
                'template' => 'cover',
                'module_title' => 'Materi 1: Pembukaan',
                'title' => 'Selamat Datang di Pelatihan Guru Interaktif',
                'subtitle' => 'Integrasi Presentasi, Kuis Cepat, dan Gamifikasi Kelas',
                'body_text' => 'Siapkan perangkat Anda dan ikuti setiap sesi dengan aktif.',
                'image_url' => '/images/hero_training_stage_1796018505563.jpg',
                'bg_color' => '#1E1B4B',
                'text_color' => '#FFFFFF',
            ],
            [
                'template' => 'image_explain',
                'module_title' => 'Materi 1: Pembukaan',
                'title' => 'Kolaborasi Digital di Ruang Kelas',
                'subtitle' => 'Umpan Balik Cepat untuk Pemahaman Lebih Baik',
                'body_text' => 'Setiap pertanyaan kuis dan tantangan coding game langsung memetakan kemajuan belajar peserta.',
                'image_url' => '/images/slide_digital_pedagogy_1796018506127.jpg',
                'bg_color' => '#FFFFFF',
                'text_color' => '#0F172A',
            ],
            [
                'template' => 'main',
                'module_title' => 'Materi 2: Berpikir Komputasional',
                'title' => 'Logika Blok Perintah & Efisiensi LOOP',
                'subtitle' => 'Merancang Langkah Terstruktur',
                'body_text' => 'Susun urutan perintah Maju, Belok, dan Ulangi (LOOP) untuk menyelesaikan tantangan dengan jumlah blok minimal.',
                'image_url' => '/images/slide_coding_logic_1796018505629.jpg',
                'bg_color' => '#F8FAFC',
                'text_color' => '#0F172A',
            ],
        ];

        $firstId = null;
        foreach ($starter as $i => $row) {
            $sl = PresentationSlide::create($row + [
                'event_id' => $event->id,
                'order_index' => $startOrder + $i,
                'render_mode' => 'template',
                'host_speaker' => $i % 2 === 0 ? 'A' : 'B',
            ]);
            if (! $firstId) {
                $firstId = $sl->id;
            }
        }

        return response()->json(['ok' => true, 'firstSlideId' => (string) $firstId]);
    }

    public function deleteDeck(PresentationDeck $deck): JsonResponse
    {
        if ($deck->original_file_path) {
            Storage::disk('public')->delete($deck->original_file_path);
        }
        Storage::disk('public')->deleteDirectory("presentations/{$deck->event_id}/deck-{$deck->id}");
        PresentationSlide::where('source_deck_id', $deck->id)->delete();
        $deck->delete();

        return response()->json(['ok' => true]);
    }

    public function deleteSlide(PresentationSlide $slide): JsonResponse
    {
        $eventId = $slide->event_id;
        $slide->delete();
        $remaining = PresentationSlide::where('event_id', $eventId)->orderBy('order_index')->get();
        foreach ($remaining as $idx => $s) {
            $s->update(['order_index' => $idx]);
        }

        return response()->json(['ok' => true]);
    }

    public function reorderSlides(Request $request, TrainingEvent $event): JsonResponse
    {
        $data = $request->validate([
            'orderedIds' => ['required', 'array', 'min:1'],
        ]);

        DB::transaction(function () use ($event, $data) {
            foreach ($data['orderedIds'] as $idx => $id) {
                PresentationSlide::where('event_id', $event->id)
                    ->where('id', (int) $id)
                    ->update(['order_index' => $idx]);
            }
        });

        return response()->json(['ok' => true]);
    }

    public function createQuiz(Request $request, TrainingEvent $event): JsonResponse
    {
        $this->ensureQuizSchemaReady();

        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:1000'],
            'speedFormula' => ['required', 'in:linear,tiered,exponential'],
            'durationMode' => ['nullable', 'in:per_question,per_session'],
            'sessionDurationSeconds' => ['nullable', 'integer', 'min:10', 'max:7200'],
        ]);

        $durationMode = ($data['durationMode'] ?? 'per_question') === 'per_session'
            ? 'per_session'
            : 'per_question';
        $sessionDurationSeconds = max(10, min(7200, (int) ($data['sessionDurationSeconds'] ?? 300)));

        $quiz = Quiz::create([
            'event_id' => $event->id,
            'title' => trim($data['title']),
            'description' => trim((string) ($data['description'] ?? '')) ?: null,
            'speed_formula' => $data['speedFormula'],
            'duration_mode' => $durationMode,
            'session_duration_seconds' => $sessionDurationSeconds,
        ]);

        return response()->json(['id' => (string) $quiz->id, 'quiz' => $this->serializeQuiz($quiz)]);
    }

    public function updateQuiz(Request $request, Quiz $quiz): JsonResponse
    {
        $this->ensureQuizSchemaReady();

        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:160'],
            'speedFormula' => ['sometimes', 'in:linear,tiered,exponential'],
            'durationMode' => ['sometimes', 'in:per_question,per_session'],
            'sessionDurationSeconds' => ['sometimes', 'integer', 'min:10', 'max:7200'],
        ]);

        $patch = [];
        if (array_key_exists('title', $data)) {
            $nextTitle = trim($data['title']);
            if (mb_strlen($nextTitle) >= 2) {
                $patch['title'] = $nextTitle;
            }
        }
        if (array_key_exists('speedFormula', $data)) {
            $patch['speed_formula'] = $data['speedFormula'];
        }
        if (array_key_exists('durationMode', $data)) {
            $patch['duration_mode'] = $data['durationMode'] === 'per_session' ? 'per_session' : 'per_question';
        }
        if (array_key_exists('sessionDurationSeconds', $data)) {
            $patch['session_duration_seconds'] = max(10, min(7200, (int) $data['sessionDurationSeconds']));
        }

        if (! empty($patch)) {
            $quiz->update($patch);
        }

        $fresh = $quiz->fresh();
        $session = LiveSession::where('event_id', $fresh->event_id)->first();
        if ($session && (int) $session->active_quiz_id === (int) $fresh->id && $session->quiz_state !== 'open') {
            $session->update([
                'quiz_duration_mode' => $fresh->duration_mode ?: 'per_question',
                'quiz_session_duration_seconds' => (int) ($fresh->session_duration_seconds ?: 180),
            ]);
        }

        return response()->json(['ok' => true, 'quiz' => $this->serializeQuiz($fresh)]);
    }

    public function saveQuestion(Request $request, TrainingEvent $event): JsonResponse
    {
        $data = $request->validate([
            'id' => ['nullable'],
            'quizId' => ['required'],
            'orderIndex' => ['nullable', 'integer', 'min:0'],
            'type' => ['required', 'in:multiple_choice,true_false,short_answer'],
            'prompt' => ['required', 'string', 'max:600'],
            'options' => ['nullable', 'array'],
            'imageUrl' => ['nullable', 'string', 'max:500'],
            'durationSeconds' => ['required', 'integer', 'min:5', 'max:300'],
            'basePoints' => ['required', 'integer', 'min:10', 'max:1000'],
            'maxSpeedBonus' => ['required', 'integer', 'min:0', 'max:500'],
            'speedFormula' => ['nullable', 'in:linear,tiered,exponential'],
            'correctAnswer' => ['required', 'string', 'max:300'],
            'explanation' => ['nullable', 'string', 'max:1000'],
        ]);

        $quiz = Quiz::where('event_id', $event->id)->findOrFail((int) $data['quizId']);
        $attrs = [
            'event_id' => $event->id,
            'quiz_id' => $quiz->id,
            'order_index' => (int) ($data['orderIndex'] ?? $quiz->questions()->count()),
            'type' => $data['type'],
            'prompt' => trim($data['prompt']),
            'options' => $data['options'] ?? [],
            'image_url' => $data['imageUrl'] ?? null,
            'duration_seconds' => (int) $data['durationSeconds'],
            'base_points' => (int) $data['basePoints'],
            'max_speed_bonus' => (int) $data['maxSpeedBonus'],
            'speed_formula' => $data['speedFormula'] ?? $quiz->speed_formula ?? 'linear',
            'correct_answer' => trim($data['correctAnswer']),
            'explanation' => trim((string) ($data['explanation'] ?? '')),
        ];

        if (! empty($data['id'])) {
            $qq = QuizQuestion::where('event_id', $event->id)->findOrFail((int) $data['id']);
            $qq->update($attrs);
        } else {
            $qq = QuizQuestion::create($attrs);
        }

        return response()->json(['id' => (string) $qq->id, 'question' => $this->serializeQuestion($qq->fresh())]);
    }

    public function deleteQuestion(QuizQuestion $question): JsonResponse
    {
        $question->delete();

        return response()->json(['ok' => true]);
    }

    public function saveCodingGameConfig(Request $request, TrainingEvent $event): JsonResponse
    {
        $data = $request->validate([
            'enabledLevels' => ['required', 'array', 'min:1'],
            'baseLevelPoints' => ['required', 'integer', 'min:50', 'max:1000'],
            'efficiencyBonus' => ['required', 'integer', 'min:0', 'max:500'],
        ]);

        $cfg = CodingGameConfig::updateOrCreate(
            ['event_id' => $event->id],
            [
                'enabled_levels' => array_values($data['enabledLevels']),
                'base_level_points' => (int) $data['baseLevelPoints'],
                'efficiency_bonus' => (int) $data['efficiencyBonus'],
            ]
        );

        return response()->json(['ok' => true, 'gameConfig' => $this->serializeGameConfig($cfg)]);
    }

    public function resetLeaderboard(TrainingEvent $event): JsonResponse
    {
        DB::transaction(function () use ($event) {
            QuizAnswer::where('event_id', $event->id)->delete();
            GameResult::where('event_id', $event->id)->delete();
            ParticipantQuizProgress::where('event_id', $event->id)->delete();
            LeaderboardEntry::where('event_id', $event->id)->update([
                'quiz_points' => 0,
                'speed_bonus_total' => 0,
                'game_points' => 0,
                'total_points' => 0,
                'previous_rank' => null,
            ]);
        });

        return response()->json(['ok' => true]);
    }

    public function saveDialog(Request $request, TrainingEvent $event): JsonResponse
    {
        $data = $request->validate([
            'cue' => ['required', 'in:opening,before_quiz,correct_answer,wrong_answer,coding_game,leaderboard,closing'],
            'hostALine' => ['required', 'string', 'max:400'],
            'hostBLine' => ['nullable', 'string', 'max:400'],
        ]);

        $dialog = CharacterDialog::updateOrCreate(
            ['event_id' => $event->id, 'cue' => $data['cue']],
            [
                'host_a_line' => trim($data['hostALine']),
                'host_b_line' => trim((string) ($data['hostBLine'] ?? '')) ?: null,
            ]
        );

        return response()->json(['ok' => true, 'dialog' => $this->serializeDialog($dialog)]);
    }

    public function saveAudio(Request $request, TrainingEvent $event): JsonResponse
    {
        $data = $request->validate([
            'slot' => ['required', 'in:opening,presentation,quiz,countdown,correct,wrong,game,victory,leaderboard,closing'],
            'title' => ['required', 'string', 'max:160'],
            'sourceType' => ['required', 'in:synth,url,upload'],
            'audioUrl' => ['nullable', 'string', 'max:500'],
            'storagePath' => ['nullable', 'string', 'max:400'],
            'volume' => ['required', 'numeric', 'min:0', 'max:1'],
            'enabled' => ['required', 'boolean'],
        ]);

        $asset = AudioAsset::updateOrCreate(
            ['event_id' => $event->id, 'slot' => $data['slot']],
            [
                'title' => trim($data['title']),
                'source_type' => $data['sourceType'],
                'audio_url' => $data['sourceType'] === 'synth' ? null : (trim((string) ($data['audioUrl'] ?? '')) ?: null),
                'storage_path' => $data['sourceType'] === 'upload' ? (trim((string) ($data['storagePath'] ?? '')) ?: null) : null,
                'volume' => (float) $data['volume'],
                'enabled' => (bool) $data['enabled'],
            ]
        );

        return response()->json(['ok' => true, 'audioAsset' => $this->serializeAudio($asset)]);
    }

    private function seedEventDefaults(TrainingEvent $event): void
    {
        LiveSession::firstOrCreate(['event_id' => $event->id]);
        CodingGameConfig::firstOrCreate(
            ['event_id' => $event->id],
            [
                'enabled_levels' => ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
                'base_level_points' => 150,
                'efficiency_bonus' => 50,
            ]
        );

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
            CharacterDialog::firstOrCreate(['event_id' => $event->id, 'cue' => $d['cue']], $d);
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
            AudioAsset::firstOrCreate(
                ['event_id' => $event->id, 'slot' => $a['slot']],
                ['title' => $a['title'], 'source_type' => 'synth', 'volume' => 0.25, 'enabled' => true]
            );
        }
    }
}

function undefinedIfNull(): ?string
{
    return null;
}
