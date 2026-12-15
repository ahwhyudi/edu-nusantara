<?php

namespace App\Http\Controllers;

use App\Models\AppSetting;
use App\Models\LiveSession;
use App\Models\PresentationSlide;
use App\Models\Quiz;
use App\Models\QuizAnswer;
use App\Models\QuizQuestion;
use App\Models\TrainingEvent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PortalController extends Controller
{
    public function index(Request $request): View
    {
        $viteReady = file_exists(public_path('hot')) || file_exists(public_path('build/manifest.json'));
        if ($viteReady) {
            return $this->reactApp($request);
        }

        return $this->classicIndex();
    }

    public function reactApp(Request $request): View
    {
        $settings = AppSetting::global();
        $bootPayload = AppApiController::bootPayload($request);

        return view('react', compact('settings', 'bootPayload'));
    }

    public function classicIndex(): View
    {
        $settings = AppSetting::global();
        $activeEvents = TrainingEvent::where('status', 'active')->orderByDesc('id')->get();
        $demoEvent = TrainingEvent::where('access_code', 'DEMO26')->first();

        return view('portal.index', compact('settings', 'activeEvents', 'demoEvent'));
    }

    public function projector(TrainingEvent $event): View
    {
        $settings = AppSetting::global();
        $liveSession = LiveSession::firstOrCreate(['event_id' => $event->id]);
        $slides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get();
        $leaderboard = $event->leaderboardEntries()->orderByDesc('total_points')->limit(20)->get();

        return view('projector.stage', compact('settings', 'event', 'liveSession', 'slides', 'leaderboard'));
    }

    public function projectorState(TrainingEvent $event): JsonResponse
    {
        $liveSession = LiveSession::firstOrCreate(['event_id' => $event->id]);
        $activeSlide = $liveSession->active_slide_id
            ? PresentationSlide::where('event_id', $event->id)->find($liveSession->active_slide_id)
            : PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->first();

        $activeQuiz = $liveSession->active_quiz_id
            ? Quiz::where('event_id', $event->id)->find($liveSession->active_quiz_id)
            : Quiz::where('event_id', $event->id)->orderByDesc('created_at')->first();

        $activeQuizQuestionsCount = $activeQuiz
            ? QuizQuestion::where('quiz_id', $activeQuiz->id)->count()
            : 0;
        $activeQuizAnswersCount = $activeQuiz
            ? QuizAnswer::where('quiz_id', $activeQuiz->id)->count()
            : 0;

        $activeQuestion = $liveSession->active_question_id
            ? QuizQuestion::where('event_id', $event->id)->find($liveSession->active_question_id)
            : null;

        $leaderboard = $event->leaderboardEntries()->orderByDesc('total_points')->limit(20)->get();

        return response()->json([
            'liveSession' => $liveSession,
            'activeSlide' => $activeSlide,
            'activeQuiz' => $activeQuiz ? [
                'id' => $activeQuiz->id,
                'title' => $activeQuiz->title,
                'duration_mode' => $liveSession->quiz_duration_mode ?: ($activeQuiz->duration_mode ?: 'per_question'),
                'session_duration_seconds' => (int) ($liveSession->quiz_session_duration_seconds ?: ($activeQuiz->session_duration_seconds ?: 300)),
                'questions_count' => $activeQuizQuestionsCount,
                'answers_count' => $activeQuizAnswersCount,
            ] : null,
            'activeQuestion' => $activeQuestion ? [
                'id' => $activeQuestion->id,
                'prompt' => $activeQuestion->prompt,
                'type' => $activeQuestion->type,
                'options' => $activeQuestion->options,
                'duration_seconds' => $activeQuestion->duration_seconds,
                'base_points' => $activeQuestion->base_points,
                'max_speed_bonus' => $activeQuestion->max_speed_bonus,
                'correct_answer' => $liveSession->quiz_state === 'closed' ? $activeQuestion->correct_answer : null,
                'explanation' => $liveSession->quiz_state === 'closed' ? $activeQuestion->explanation : null,
            ] : null,
            'leaderboard' => $leaderboard,
            'serverNowMs' => (int) round(microtime(true) * 1000),
        ]);
    }
}
