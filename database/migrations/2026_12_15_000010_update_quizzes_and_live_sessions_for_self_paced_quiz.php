<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (DB::getDriverName() === 'mysql') {
            DB::statement("ALTER TABLE `live_sessions` MODIFY COLUMN `quiz_state` ENUM('idle', 'countdown', 'open', 'paused', 'closed') NOT NULL DEFAULT 'idle'");
        } else {
            Schema::table('live_sessions', function (Blueprint $table) {
                $table->string('quiz_state', 20)->default('idle')->change();
            });
        }

        Schema::table('live_sessions', function (Blueprint $table) {
            if (! Schema::hasColumn('live_sessions', 'quiz_simultaneous')) {
                $table->boolean('quiz_simultaneous')->default(true)->after('quiz_challenge_token');
            }
            if (! Schema::hasColumn('live_sessions', 'quiz_duration_mode')) {
                $table->enum('quiz_duration_mode', ['per_question', 'per_session'])->default('per_question')->after('quiz_simultaneous');
            }
            if (! Schema::hasColumn('live_sessions', 'quiz_session_duration_seconds')) {
                $table->unsignedInteger('quiz_session_duration_seconds')->default(300)->after('quiz_duration_mode');
            }
            if (! Schema::hasColumn('live_sessions', 'quiz_paused_at_ms')) {
                $table->unsignedBigInteger('quiz_paused_at_ms')->nullable()->after('quiz_session_duration_seconds');
            }
        });

        Schema::table('quizzes', function (Blueprint $table) {
            if (! Schema::hasColumn('quizzes', 'duration_mode')) {
                $table->enum('duration_mode', ['per_question', 'per_session'])->default('per_question')->after('speed_formula');
            }
            if (! Schema::hasColumn('quizzes', 'session_duration_seconds')) {
                $table->unsignedInteger('session_duration_seconds')->default(300)->after('duration_mode');
            }
        });

        if (! Schema::hasTable('participant_quiz_attempts')) {
            Schema::create('participant_quiz_attempts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
                $table->foreignId('quiz_id')->constrained('quizzes')->cascadeOnDelete();
                $table->foreignId('participant_id')->constrained('participants')->cascadeOnDelete();
                $table->string('challenge_token', 64)->default('');
                $table->unsignedBigInteger('started_at_ms');
                $table->json('question_started_at_ms');
                $table->timestamps();

                $table->unique(
                    ['event_id', 'quiz_id', 'participant_id', 'challenge_token'],
                    'pqa_event_quiz_part_token_uq'
                );
                $table->index(['event_id', 'participant_id'], 'pqa_event_participant_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('participant_quiz_attempts');

        Schema::table('quizzes', function (Blueprint $table) {
            $dropCols = array_filter(
                ['duration_mode', 'session_duration_seconds'],
                fn ($col) => Schema::hasColumn('quizzes', $col)
            );
            if ($dropCols !== []) {
                $table->dropColumn($dropCols);
            }
        });

        Schema::table('live_sessions', function (Blueprint $table) {
            $dropCols = array_filter(
                ['quiz_simultaneous', 'quiz_duration_mode', 'quiz_session_duration_seconds', 'quiz_paused_at_ms'],
                fn ($col) => Schema::hasColumn('live_sessions', $col)
            );
            if ($dropCols !== []) {
                $table->dropColumn($dropCols);
            }
        });

        if (DB::getDriverName() === 'mysql') {
            DB::table('live_sessions')->where('quiz_state', 'paused')->update(['quiz_state' => 'idle']);
            DB::statement("ALTER TABLE `live_sessions` MODIFY COLUMN `quiz_state` ENUM('idle', 'countdown', 'open', 'closed') NOT NULL DEFAULT 'idle'");
        }
    }
};
