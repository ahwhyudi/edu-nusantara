<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('quizzes', function (Blueprint $table) {
            if (! Schema::hasColumn('quizzes', 'duration_mode')) {
                $table->string('duration_mode', 20)->default('per_question')->after('speed_formula');
            }
            if (! Schema::hasColumn('quizzes', 'session_duration_seconds')) {
                $table->unsignedInteger('session_duration_seconds')->default(180)->after('duration_mode');
            }
        });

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
    }

    public function down(): void
    {
        Schema::dropIfExists('participant_quiz_progress');

        Schema::table('live_sessions', function (Blueprint $table) {
            foreach (['quiz_paused_at_ms', 'quiz_sync_immediate', 'quiz_duration_mode', 'quiz_session_duration_seconds'] as $col) {
                if (Schema::hasColumn('live_sessions', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('quizzes', function (Blueprint $table) {
            foreach (['duration_mode', 'session_duration_seconds'] as $col) {
                if (Schema::hasColumn('quizzes', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
