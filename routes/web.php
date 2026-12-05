<?php

use App\Http\Controllers\Admin\CodingGameController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\EventController;
use App\Http\Controllers\Admin\MediaAndHostController;
use App\Http\Controllers\Admin\ParticipantController as AdminParticipantController;
use App\Http\Controllers\Admin\PresentationController;
use App\Http\Controllers\Admin\QuizController;
use App\Http\Controllers\Admin\ReportAndSettingsController;
use App\Http\Controllers\Auth\AdminAuthController;
use App\Http\Controllers\ParticipantController;
use App\Http\Controllers\PortalController;
use Illuminate\Support\Facades\Route;

Route::get('/', [PortalController::class, 'index'])->name('portal');
Route::get('/projector/{event}', [PortalController::class, 'projector'])->name('projector.stage');
Route::get('/projector/{event}/state', [PortalController::class, 'projectorState'])->name('projector.state');

// Participant Routes
Route::get('/join', [ParticipantController::class, 'joinForm'])->name('participant.join');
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

// Admin & Presenter Auth
Route::get('/admin/login', [AdminAuthController::class, 'showLogin'])->name('admin.login');
Route::post('/admin/login', [AdminAuthController::class, 'login'])->name('admin.login.post');
Route::post('/admin/logout', [AdminAuthController::class, 'logout'])->name('admin.logout');

// Admin & Presenter Workspace
Route::prefix('admin')->name('admin.')->middleware(['auth', 'staff'])->group(function () {
    Route::get('/', [DashboardController::class, 'index'])->name('dashboard');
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
    Route::delete('/events/{event}/decks/{deck}', [PresentationController::class, 'destroyDeck'])->name('decks.destroy');
    Route::post('/events/{event}/slides', [PresentationController::class, 'storeSlide'])->name('slides.store');
    Route::put('/events/{event}/slides/{slide}', [PresentationController::class, 'updateSlide'])->name('slides.update');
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
