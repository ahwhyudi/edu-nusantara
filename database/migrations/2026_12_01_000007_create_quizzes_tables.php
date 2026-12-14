<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('quizzes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->string('title', 160);
            $table->text('description')->nullable();
            $table->enum('speed_formula', ['linear', 'tiered', 'exponential'])->default('linear');
            $table->timestamps();

            $table->index(['event_id', 'created_at']);
        });

        Schema::create('quiz_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->foreignId('quiz_id')->constrained('quizzes')->cascadeOnDelete();
            $table->unsignedInteger('order_index')->default(0);
            $table->enum('type', ['multiple_choice', 'true_false', 'short_answer'])->default('multiple_choice');
            $table->string('prompt', 600);
            $table->json('options');
            $table->string('image_url', 500)->nullable();
            $table->unsignedInteger('duration_seconds')->default(25);
            $table->unsignedInteger('base_points')->default(100);
            $table->unsignedInteger('max_speed_bonus')->default(50);
            $table->enum('speed_formula', ['linear', 'tiered', 'exponential'])->default('linear');
            $table->string('correct_answer', 300);
            $table->string('explanation', 1000)->default('');
            $table->timestamps();

            $table->index(['quiz_id', 'order_index']);
        });

        Schema::create('quiz_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->foreignId('quiz_id')->constrained('quizzes')->cascadeOnDelete();
            $table->foreignId('question_id')->constrained('quiz_questions')->cascadeOnDelete();
            $table->foreignId('participant_id')->constrained('participants')->cascadeOnDelete();
            $table->string('participant_name', 120);
            $table->string('answer', 300);
            $table->boolean('is_correct')->default(false);
            $table->unsignedInteger('base_points')->default(0);
            $table->unsignedInteger('speed_bonus')->default(0);
            $table->unsignedInteger('total_points')->default(0);
            $table->unsignedInteger('response_ms')->default(0);
            $table->string('verification_sig', 128);
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();

            $table->unique(['question_id', 'participant_id']);
            $table->index(['event_id', 'submitted_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('quiz_answers');
        Schema::dropIfExists('quiz_questions');
        Schema::dropIfExists('quizzes');
    }
};
