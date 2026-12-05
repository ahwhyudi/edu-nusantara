<?php

namespace App\Http\Controllers;

use App\Models\AppSetting;
use App\Models\LiveSession;
use App\Models\PresentationSlide;
use App\Models\QuizQuestion;
use App\Models\TrainingEvent;
use Illuminate\Http\JsonResponse;
use Illuminate\View\View;

class PortalController extends Controller
{
    public function index(): View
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

        $activeQuestion = $liveSession->active_question_id
            ? QuizQuestion::where('event_id', $event->id)->find($liveSession->active_question_id)
            : null;

        $leaderboard = $event->leaderboardEntries()->orderByDesc('total_points')->limit(20)->get();

        return response()->json([
            'liveSession' => $liveSession,
            'activeSlide' => $activeSlide,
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
