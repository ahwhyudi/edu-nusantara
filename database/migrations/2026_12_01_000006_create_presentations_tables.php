<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('presentation_decks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->string('title', 160);
            $table->string('file_name', 200);
            $table->enum('file_type', ['pdf', 'pptx']);
            $table->unsignedBigInteger('file_size_bytes')->default(0);
            $table->string('original_file_path', 400);
            $table->string('original_file_url', 500);
            $table->enum('conversion_engine', ['pdfjs', 'libreoffice', 'xml_svg_fallback'])->default('xml_svg_fallback');
            $table->unsignedInteger('page_count')->default(1);
            $table->boolean('published')->default(true);
            $table->foreignId('uploaded_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['event_id', 'created_at']);
        });

        Schema::create('presentation_slides', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('training_events')->cascadeOnDelete();
            $table->foreignId('source_deck_id')->nullable()->constrained('presentation_decks')->cascadeOnDelete();
            $table->unsignedInteger('order_index')->default(0);
            $table->enum('template', ['cover', 'intro', 'main', 'image_explain', 'video', 'discussion', 'reflection', 'conclusion'])->default('main');
            $table->enum('render_mode', ['template', 'image_slide'])->default('template');
            $table->string('title', 160);
            $table->string('subtitle', 255)->nullable();
            $table->text('body_text')->nullable();
            $table->string('image_url', 500)->nullable();
            $table->string('thumbnail_url', 500)->nullable();
            $table->string('video_url', 500)->nullable();
            $table->string('bg_color', 20)->default('#1E1B4B');
            $table->string('text_color', 20)->default('#FFFFFF');
            $table->string('module_title', 120)->nullable();
            $table->unsignedInteger('page_number')->nullable();
            $table->float('aspect_ratio')->nullable();
            $table->string('attachment_label', 120)->nullable();
            $table->string('attachment_url', 500)->nullable();
            $table->text('presenter_notes')->nullable();
            $table->string('host_dialog', 400)->nullable();
            $table->enum('host_speaker', ['A', 'B'])->default('A');
            $table->timestamps();

            $table->index(['event_id', 'order_index']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('presentation_slides');
        Schema::dropIfExists('presentation_decks');
    }
};
