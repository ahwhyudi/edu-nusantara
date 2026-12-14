# NusantaraEdu Live — Versi Laravel 11 Lokal

Aplikasi pelatihan interaktif & gamifikasi berbasis **Laravel 11** (Eloquent, Blade, Controller, Migration, Seeder, Route, & Local Storage) yang dapat dijalankan sepenuhnya di komputer lokal (Laragon, XAMPP, Herd, atau PHP CLI + SQLite/MySQL) tanpa bergantung pada Firebase atau layanan cloud eksternal.

## Struktur Lengkap Laravel (`laravel/`)
- **Migrations (`database/migrations/`)**: `users`, `sessions`, `app_settings`, `training_events`, `participants`, `participant_sessions`, `live_sessions`, `presentation_decks`, `presentation_slides`, `quizzes`, `quiz_questions`, `quiz_answers`, `coding_game_configs`, `game_results`, `leaderboard_entries`, `audio_assets`, `character_dialogs`, `activity_reports`.
- **Seeder (`database/seeders/DatabaseSeeder.php`)**: Akun Super Admin bawaan, pengaturan global, dan ruang demo `DEMO26` lengkap (8 peserta, 4 slide, 2 soal kuis, 5 level Coding Game, dialog host, audio slot, leaderboard).
- **Models (`app/Models/`)**: 17 model Eloquent lengkap dengan relasi dan tipe casting.
- **Services (`app/Services/`)**:
  - `QuizScoringService.php` — Verifikasi jawaban & rumus bonus kecepatan (`linear`, `tiered`, `exponential`) di server.
  - `CodingGameEngineService.php` — Eksekutor 5 level Coding Game & blok `LOOP` di server.
  - `PresentationProcessorService.php` — Simpan file `.pptx`/`.pdf` ke penyimpanan lokal (`storage/app/public`) dan ekstrak slide PPTX XML menjadi SVG otomatis.
- **Controllers (`app/Http/Controllers/`)**: `PortalController`, `ParticipantController`, `Auth/AdminAuthController`, dan 7 controller panel admin (`Admin/*`).
- **Blade Views (`resources/views/`)**: Portal utama, halaman gabung & pilih peserta, panggung peserta real-time (Presentasi, Kuis, Coding Game interaktif, Leaderboard, Host Virtual + Web Speech TTS + Web Audio), Layar Proyektor, Mode Pemateri, serta Dashboard Admin lengkap.

## Cara Menjalankan di Komputer Lokal

### Prasyarat
- PHP **>= 8.2** (aktifkan ekstensi `pdo_sqlite` atau `pdo_mysql`, `zip`, `mbstring`, `fileinfo`)
- **Composer**

### Langkah Instalasi Cepat (SQLite Bawaan — Tanpa Setup MySQL)
```bash
cd laravel
cp .env.example .env
composer install
php artisan key:generate
```

Buat file database SQLite kosong:
- **macOS / Linux / Git Bash**:
  ```bash
  touch database/database.sqlite
  ```
- **Windows PowerShell**:
  ```powershell
  New-Item -ItemType File -Path database\database.sqlite -Force
  ```

Lalu jalankan migrasi, seeder, symlink storage, dan server lokal:
```bash
php artisan migrate --seed
php artisan storage:link
php artisan serve
```

Buka browser ke `http://127.0.0.1:8000`.

### Menggunakan MySQL (XAMPP / Laragon)
1. Buat database bernama `nusantaraedu_live` di phpMyAdmin / HeidiSQL.
2. Ubah `.env`:
   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=nusantaraedu_live
   DB_USERNAME=root
   DB_PASSWORD=
   ```
3. Jalankan `php artisan migrate --seed && php artisan storage:link && php artisan serve`.

## Akun & Kode Demo Bawaan
- **Login Admin / Pemateri** (`/admin/login`):
  - Email: `albarokahdesign13@gmail.com`
  - Kata Sandi: `Nusantara2026!`
- **Kode Kegiatan Demo Peserta** (`/join`): `DEMO26`
