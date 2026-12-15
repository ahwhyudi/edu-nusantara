<?php

use App\Http\Controllers\Admin\CodingGameController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\EventController;
use App\Http\Controllers\Admin\MediaAndHostController;
use App\Http\Controllers\Admin\ParticipantController as AdminParticipantController;
use App\Http\Controllers\Admin\PresentationController;
use App\Http\Controllers\Admin\QuizController;
use App\Http\Controllers\Admin\ReportAndSettingsController;
use App\Http\Controllers\AppApiController;
use App\Http\Controllers\Auth\AdminAuthController;
use App\Http\Controllers\ParticipantController;
use App\Http\Controllers\PortalController;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

$servePublicMedia = function (string $path) {
    $clean = ltrim(str_replace('\\', '/', $path), '/');
    if ($clean === '' || str_contains($clean, '..')) {
        abort(404);
    }

    $disk = Storage::disk('public');
    if (! $disk->exists($clean)) {
        abort(404);
    }

    $ext = strtolower(pathinfo($clean, PATHINFO_EXTENSION));
    $mimeMap = [
        'svg' => 'image/svg+xml; charset=UTF-8',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'gif' => 'image/gif',
        'pdf' => 'application/pdf',
        'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'mp3' => 'audio/mpeg',
        'wav' => 'audio/wav',
        'ogg' => 'audio/ogg',
        'm4a' => 'audio/mp4',
    ];

    $headers = ['Cache-Control' => 'public, max-age=3600'];
    if (isset($mimeMap[$ext])) {
        $headers['Content-Type'] = $mimeMap[$ext];
    }

    return $disk->response($clean, null, $headers);
};

Route::get('/media/{path}', $servePublicMedia)->where('path', '.*')->name('media.file');
Route::get('/storage/{path}', $servePublicMedia)->where('path', '.*');

// React SPA Routes (Utama, Peserta, dan Admin)
Route::get('/', [PortalController::class, 'index'])->name('portal');
Route::get('/app', [PortalController::class, 'reactApp'])->name('react.app');
Route::get('/join', [PortalController::class, 'reactApp'])->name('participant.join');
Route::get('/admin', [PortalController::class, 'reactApp'])->name('admin.dashboard');
Route::get('/admin/login', [PortalController::class, 'reactApp'])->name('admin.login');

// Classic & Projector Routes
Route::get('/classic', [PortalController::class, 'classicIndex'])->name('portal.classic');
Route::get('/projector/{event}', [PortalController::class, 'projector'])->name('projector.stage');
Route::get('/projector/{event}/state', [PortalController::class, 'projectorState'])->name('projector.state');

// Unified React <-> Laravel Session/CSRF JSON Bridge (Option B)
Route::prefix('app-api')->group(function () {
    Route::get('/settings', [AppApiController::class, 'getSettings']);
    Route::get('/auth/me', [AppApiController::class, 'authMe']);
    Route::post('/auth/login', [AppApiController::class, 'authLogin']);
    Route::post('/auth/logout', [AppApiController::class, 'authLogout']);

    Route::get('/events/lookup', [AppApiController::class, 'lookupEvent']);
    Route::post('/participant/session/bind', [AppApiController::class, 'bindParticipantSession']);
    Route::get('/participant/session/restore', [AppApiController::class, 'restoreParticipantSession']);
    Route::post('/participant/session/clear', [AppApiController::class, 'clearParticipantSession']);
    Route::post('/participant/verify-pin', [AppApiController::class, 'verifyParticipantPin']);
    Route::post('/participant/presence', [AppApiController::class, 'setParticipantPresence']);
    Route::get('/events/{event}/room-state', [AppApiController::class, 'roomState']);
    Route::post('/participant/quiz/enter', [AppApiController::class, 'enterParticipantQuiz']);
    Route::post('/participant/quiz/submit', [AppApiController::class, 'submitQuizAnswer']);
    Route::post('/participant/game/submit', [AppApiController::class, 'submitGameResult']);
    Route::get('/presentation/capabilities', [AppApiController::class, 'presentationCapabilities']);

    Route::middleware(['auth', 'staff'])->group(function () {
        Route::post('/settings', [AppApiController::class, 'saveSettings']);
        Route::post('/storage/upload', [AppApiController::class, 'uploadStorage']);
        Route::post('/storage/delete', [AppApiController::class, 'deleteStorage']);
        Route::post('/presentation/convert-pptx', [AppApiController::class, 'convertPptx']);
        Route::post('/quiz/seal', [AppApiController::class, 'quizSeal']);

        Route::get('/admin/admins', [AppApiController::class, 'listAdmins']);
        Route::post('/admin/admins', [AppApiController::class, 'upsertAdmin']);
        Route::delete('/admin/admins/{user}', [AppApiController::class, 'removeAdmin']);

        Route::get('/admin/events', [AppApiController::class, 'listEvents']);
        Route::post('/admin/events', [AppApiController::class, 'createEvent']);
        Route::post('/admin/events/seed-sample', [AppApiController::class, 'seedSampleEvent']);
        Route::put('/admin/events/{event}', [AppApiController::class, 'updateEvent']);
        Route::post('/admin/events/{event}/duplicate', [AppApiController::class, 'duplicateEvent']);
        Route::delete('/admin/events/{event}', [AppApiController::class, 'deleteEvent']);

        Route::get('/admin/events/{event}/bundle', [AppApiController::class, 'adminEventBundle']);
        Route::post('/admin/events/{event}/participants/batch', [AppApiController::class, 'importParticipants']);
        Route::put('/admin/participants/{participant}', [AppApiController::class, 'updateParticipant']);
        Route::delete('/admin/participants/{participant}', [AppApiController::class, 'deleteParticipant']);

        Route::post('/admin/events/{event}/live-session', [AppApiController::class, 'updateLiveSession']);
        Route::post('/admin/events/{event}/slides', [AppApiController::class, 'saveSlide']);
        Route::post('/admin/events/{event}/slides/reorder', [AppApiController::class, 'reorderSlides']);
        Route::delete('/admin/slides/{slide}', [AppApiController::class, 'deleteSlide']);
        Route::post('/admin/events/{event}/decks', [AppApiController::class, 'createDeckWithSlides']);
        Route::post('/admin/events/{event}/decks/starter', [AppApiController::class, 'addStarterDeck']);
        Route::delete('/admin/decks/{deck}', [AppApiController::class, 'deleteDeck']);

        Route::post('/admin/events/{event}/quizzes', [AppApiController::class, 'createQuiz']);
        Route::put('/admin/quizzes/{quiz}', [AppApiController::class, 'updateQuiz']);
        Route::post('/admin/events/{event}/questions', [AppApiController::class, 'saveQuestion']);
        Route::delete('/admin/questions/{question}', [AppApiController::class, 'deleteQuestion']);

        Route::post('/admin/events/{event}/coding-game', [AppApiController::class, 'saveCodingGameConfig']);
        Route::post('/admin/events/{event}/quiz/restart', [AppApiController::class, 'restartQuiz']);
        Route::post('/admin/events/{event}/leaderboard/reset', [AppApiController::class, 'resetLeaderboard']);
        Route::post('/admin/events/{event}/dialogs', [AppApiController::class, 'saveDialog']);
        Route::post('/admin/events/{event}/audio', [AppApiController::class, 'saveAudio']);
    });
});

// Classic Participant Routes (Blade)
Route::get('/classic/join', [ParticipantController::class, 'joinForm'])->name('classic.participant.join');
Route::post('/join', [ParticipantController::class, 'lookupCode'])->name('participant.lookup');
Route::get('/participant/select', [ParticipantController::class, 'selectForm'])->name('participant.select');
Route::post('/participant/bind', [ParticipantController::class, 'bindParticipant'])->name('participant.bind');
Route::post('/participant/leave', [ParticipantController::class, 'leave'])->name('participant.leave');

Route::middleware('participant.bound')->group(function () {
    Route::get('/participant/stage', [ParticipantController::class, 'stage'])->name('participant.stage');
    Route::get('/participant/state', [ParticipantController::class, 'state'])->name('participant.state');
    Route::post('/participant/quiz/submit', [ParticipantController::class, 'submitQuizAnswer'])->name('participant.quiz.submit');
    Route::post('/participant/game/submit', [ParticipantController::class, 'submitGameResult'])->name('participant.game.submit');
});

// Classic Admin & Presenter Auth
Route::get('/classic/admin/login', [AdminAuthController::class, 'showLogin'])->name('classic.admin.login');
Route::post('/admin/login', [AdminAuthController::class, 'login'])->name('admin.login.post');
Route::post('/admin/logout', [AdminAuthController::class, 'logout'])->name('admin.logout');

// Classic Admin Dashboard (Blade dipindah ke /classic/admin)
Route::get('/classic/admin', [DashboardController::class, 'index'])
    ->middleware(['auth', 'staff'])
    ->name('classic.admin.dashboard');

// Admin & Presenter Workspace Endpoints
Route::prefix('admin')->name('admin.')->middleware(['auth', 'staff'])->group(function () {
    Route::post('/events/{event}/live-session', [DashboardController::class, 'updateLiveSession'])->name('live-session.update');

    // Events
    Route::post('/events', [EventController::class, 'store'])->name('events.store');
    Route::put('/events/{event}', [EventController::class, 'update'])->name('events.update');
    Route::post('/events/{event}/duplicate', [EventController::class, 'duplicate'])->name('events.duplicate');
    Route::delete('/events/{event}', [EventController::class, 'destroy'])->name('events.destroy');

    // Participants
    Route::post('/events/{event}/participants', [AdminParticipantController::class, 'store'])->name('participants.store');
    Route::put('/events/{event}/participants/{participant}', [AdminParticipantController::class, 'update'])->name('participants.update');
    Route::post('/events/{event}/participants/import', [AdminParticipantController::class, 'importCsv'])->name('participants.import');
    Route::get('/events/{event}/participants/template', [AdminParticipantController::class, 'downloadTemplate'])->name('participants.template');
    Route::delete('/events/{event}/participants/{participant}', [AdminParticipantController::class, 'destroy'])->name('participants.destroy');

    // Presentations & Presenter Mode
    Route::post('/events/{event}/decks', [PresentationController::class, 'uploadDeck'])->name('decks.upload');
    Route::post('/events/{event}/decks/{deck}/push', [PresentationController::class, 'pushDeck'])->name('decks.push');
    Route::delete('/events/{event}/decks/{deck}', [PresentationController::class, 'destroyDeck'])->name('decks.destroy');
    Route::post('/events/{event}/slides', [PresentationController::class, 'storeSlide'])->name('slides.store');
    Route::put('/events/{event}/slides/{slide}', [PresentationController::class, 'updateSlide'])->name('slides.update');
    Route::post('/events/{event}/slides/{slide}/push', [PresentationController::class, 'pushSlide'])->name('slides.push');
    Route::post('/events/{event}/slides/{slide}/duplicate', [PresentationController::class, 'duplicateSlide'])->name('slides.duplicate');
    Route::post('/events/{event}/slides/{slide}/reorder', [PresentationController::class, 'reorderSlide'])->name('slides.reorder');
    Route::delete('/events/{event}/slides/{slide}', [PresentationController::class, 'destroySlide'])->name('slides.destroy');
    Route::get('/events/{event}/presenter', [PresentationController::class, 'presenterMode'])->name('presenter');

    // Quizzes & Questions
    Route::post('/events/{event}/quizzes', [QuizController::class, 'storeQuiz'])->name('quizzes.store');
    Route::delete('/events/{event}/quizzes/{quiz}', [QuizController::class, 'destroyQuiz'])->name('quizzes.destroy');
    Route::post('/events/{event}/quizzes/{quiz}/questions', [QuizController::class, 'storeQuestion'])->name('questions.store');
    Route::delete('/events/{event}/questions/{question}', [QuizController::class, 'destroyQuestion'])->name('questions.destroy');

    // Coding Game Config
    Route::post('/events/{event}/coding-game', [CodingGameController::class, 'updateConfig'])->name('coding-game.update');
    Route::post('/events/{event}/coding-game/reset', [CodingGameController::class, 'resetScores'])->name('coding-game.reset');

    // Virtual Hosts & Audio
    Route::post('/events/{event}/dialogs', [MediaAndHostController::class, 'updateDialog'])->name('dialogs.update');
    Route::post('/events/{event}/audio', [MediaAndHostController::class, 'updateAudio'])->name('audio.update');

    // Leaderboard, Reports, Settings & Staff
    Route::post('/events/{event}/leaderboard/reset', [ReportAndSettingsController::class, 'resetLeaderboard'])->name('leaderboard.reset');
    Route::post('/events/{event}/reports', [ReportAndSettingsController::class, 'storeReport'])->name('reports.store');
    Route::get('/events/{event}/reports/csv', [ReportAndSettingsController::class, 'exportCsv'])->name('reports.csv');

    Route::post('/settings', [ReportAndSettingsController::class, 'updateSettings'])->name('settings.update');
    Route::post('/staff', [ReportAndSettingsController::class, 'storeStaff'])->name('staff.store');
    Route::delete('/staff/{user}', [ReportAndSettingsController::class, 'destroyStaff'])->name('staff.destroy');
});