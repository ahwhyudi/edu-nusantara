<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('participants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->string('participant_code', 40);
            $table->string('full_name', 120);
            $table->string('institution', 140);
            $table->string('city', 80)->nullable();
            $table->string('province', 80)->nullable();
            $table->string('group_name', 60)->nullable();
            $table->boolean('has_pin')->default(false);
            $table->string('pin_hash')->nullable();
            $table->boolean('is_online')->default(false);
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamps();

            $table->index(['event_id', 'full_name']);
            $table->unique(['event_id', 'participant_code']);
        });

        Schema::create('participant_sessions', function (Blueprint $table) {
            $table->id();
            $table->string('session_token', 128)->unique();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->foreignId('participant_id')->nullable()->constrained('participants')->nullOnDelete();
            $table->enum('status', ['selecting', 'bound'])->default('selecting');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('participant_sessions');
        Schema::dropIfExists('participants');
    }
};
