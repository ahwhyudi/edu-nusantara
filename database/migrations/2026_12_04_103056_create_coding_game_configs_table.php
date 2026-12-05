<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('coding_game_configs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->unique()->constrained('training_events')->cascadeOnDelete();
            $table->json('enabled_levels');
            $table->unsignedInteger('base_level_points')->default(150);
            $table->unsignedInteger('efficiency_bonus')->default(50);
            $table->timestamps();
        });

        Schema::create('game_results', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->string('level_id', 40);
            $table->foreignId('participant_id')->constrained('participants')->cascadeOnDelete();
            $table->string('participant_name', 120);
            $table->unsignedInteger('blocks_used');
            $table->unsignedInteger('steps_executed');
            $table->unsignedInteger('elapsed_ms');
            $table->unsignedTinyInteger('stars');
            $table->unsignedInteger('points_awarded');
            $table->string('verification_sig', 128);
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->unique(['event_id', 'level_id', 'participant_id']);
            $table->index(['event_id', 'participant_id']);
        });

        Schema::create('leaderboard_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->foreignId('participant_id')->constrained('participants')->cascadeOnDelete();
            $table->string('full_name', 120);
            $table->string('institution', 140);
            $table->unsignedInteger('quiz_points')->default(0);
            $table->unsignedInteger('speed_bonus_total')->default(0);
            $table->unsignedInteger('game_points')->default(0);
            $table->unsignedInteger('total_points')->default(0);
            $table->unsignedInteger('previous_rank')->nullable();
            $table->timestamps();

            $table->unique(['event_id', 'participant_id']);
            $table->index(['event_id', 'total_points']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('leaderboard_entries');
        Schema::dropIfExists('game_results');
        Schema::dropIfExists('coding_game_configs');
    }
};
