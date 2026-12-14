<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('audio_assets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->enum('slot', ['opening', 'presentation', 'quiz', 'countdown', 'correct', 'wrong', 'game', 'victory', 'leaderboard', 'closing']);
            $table->string('title', 160);
            $table->enum('source_type', ['synth', 'url', 'upload'])->default('synth');
            $table->string('audio_url', 500)->nullable();
            $table->string('storage_path', 400)->nullable();
            $table->float('volume')->default(0.25);
            $table->boolean('enabled')->default(true);
            $table->timestamps();

            $table->unique(['event_id', 'slot']);
        });

        Schema::create('character_dialogs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->enum('cue', ['opening', 'before_quiz', 'correct_answer', 'wrong_answer', 'coding_game', 'leaderboard', 'closing']);
            $table->string('host_a_line', 400);
            $table->string('host_b_line', 400)->nullable();
            $table->timestamps();

            $table->unique(['event_id', 'cue']);
        });

        Schema::create('activity_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->string('title', 160);
            $table->text('summary_notes')->nullable();
            $table->unsignedInteger('total_participants')->default(0);
            $table->unsignedInteger('total_quiz_answers')->default(0);
            $table->unsignedInteger('total_game_completions')->default(0);
            $table->foreignId('generated_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_reports');
        Schema::dropIfExists('character_dialogs');
        Schema::dropIfExists('audio_assets');
    }
};
