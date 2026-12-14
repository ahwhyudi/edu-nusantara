<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('app_settings', function (Blueprint $table) {
            $table->id();
            $table->string('app_name', 80)->default('NusantaraEdu Live');
            $table->string('tagline', 160)->default('Platform Pelatihan Guru Interaktif & Gamifikasi Real-Time');
            $table->string('logo_path', 500)->nullable();
            $table->string('primary_color', 20)->default('#6D28D9');
            $table->string('host_a_name', 50)->default('Kak Raka');
            $table->string('host_b_name', 50)->default('Bu Nadia');
            $table->float('default_music_volume')->default(0.25);
            $table->float('default_sfx_volume')->default(0.65);
            $table->float('default_tts_rate')->default(1.0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('app_settings');
    }
};
