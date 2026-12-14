<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('live_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->unique()->constrained('training_events')->cascadeOnDelete();
            $table->enum('mode', ['waiting', 'presentation', 'quiz', 'game', 'leaderboard', 'closing'])->default('waiting');
            $table->enum('session_status', ['idle', 'live', 'paused', 'ended'])->default('idle');
            $table->unsignedBigInteger('active_slide_id')->nullable()->index();
            $table->unsignedInteger('active_slide_index')->default(0);
            $table->unsignedBigInteger('active_quiz_id')->nullable()->index();
            $table->unsignedBigInteger('active_question_id')->nullable()->index();
            $table->enum('quiz_state', ['idle', 'countdown', 'open', 'closed'])->default('idle');
            $table->unsignedBigInteger('quiz_started_at_ms')->nullable();
            $table->string('quiz_challenge_token', 64)->nullable();
            $table->string('active_game_level_id', 40)->nullable()->default('level-1');
            $table->enum('game_state', ['idle', 'open', 'closed'])->default('open');
            $table->boolean('leaderboard_visible')->default(true);
            $table->enum('leaderboard_mode', ['interim', 'final'])->default('interim');
            $table->boolean('hide_scores_temporarily')->default(false);
            $table->enum('host_speaker', ['A', 'B', 'both'])->default('both');
            $table->enum('host_expression', ['idle', 'talking', 'happy', 'surprised', 'thinking', 'celebrating', 'encouraging'])->default('happy');
            $table->string('host_dialog_text', 400)->nullable();
            $table->string('music_track', 40)->nullable()->default('presentation');
            $table->boolean('music_enabled')->default(false);
            $table->boolean('sfx_enabled')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('live_sessions');
    }
};
