<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('training_events', function (Blueprint $table) {
            $table->id();
            $table->string('title', 140);
            $table->string('description', 1000)->default('');
            $table->string('event_date', 40);
            $table->string('access_code', 16)->unique();
            $table->enum('status', ['draft', 'active', 'paused', 'finished'])->default('active');
            $table->boolean('require_pin')->default(false);
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedInteger('participant_count')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('training_events');
    }
};
