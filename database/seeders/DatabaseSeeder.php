<?php

namespace Database\Seeders;

use App\Models\AppSetting;
use App\Models\AudioAsset;
use App\Models\CharacterDialog;
use App\Models\CodingGameConfig;
use App\Models\LeaderboardEntry;
use App\Models\LiveSession;
use App\Models\Participant;
use App\Models\PresentationSlide;
use App\Models\Quiz;
use App\Models\QuizQuestion;
use App\Models\TrainingEvent;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $superAdmin = User::updateOrCreate(
            ['email' => 'albarokahdesign13@gmail.com'],
            [
                'name' => 'Super Admin NusantaraEdu',
                'password' => Hash::make('Nusantara2026!'),
                'role' => 'super_admin',
            ]
        );

        AppSetting::updateOrCreate(
            ['id' => 1],
            [
                'app_name' => 'NusantaraEdu Live',
                'tagline' => 'Platform Pelatihan Guru Interaktif & Gamifikasi Real-Time',
                'logo_path' => null,
                'primary_color' => '#6D28D9',
                'host_a_name' => 'Kak Raka',
                'host_b_name' => 'Bu Nadia',
                'default_music_volume' => 0.25,
                'default_sfx_volume' => 0.65,
                'default_tts_rate' => 1.0,
            ]
        );

        $demoEvent = TrainingEvent::updateOrCreate(
            ['access_code' => 'DEMO26'],
            [
                'title' => 'Simulasi Pelatihan Guru Transformatif (Mode Lokal)',
                'description' => 'Ruang simulasi lokal Laravel untuk mencoba alur peserta, presentasi sinkron, kuis berhadiah bonus kecepatan, coding game blok, karakter pemandu 2D, dan leaderboard.',
                'event_date' => '2026-12-01',
                'status' => 'active',
                'require_pin' => false,
                'owner_id' => $superAdmin->id,
                'participant_count' => 8,
            ]
        );

        $participantsData = [
            ['participant_code' => 'P001', 'full_name' => 'Ahmad Fauzi', 'institution' => 'SD Negeri 1', 'city' => 'Lahat', 'province' => 'Sumatera Selatan', 'group_name' => 'Gugus 1', 'is_online' => true],
            ['participant_code' => 'P002', 'full_name' => 'Siti Rahma', 'institution' => 'SD IT Harapan', 'city' => 'Palembang', 'province' => 'Sumatera Selatan', 'group_name' => 'Gugus 1', 'is_online' => true],
            ['participant_code' => 'P003', 'full_name' => 'Budi Santoso', 'institution' => 'SMP Negeri 2', 'city' => 'Muara Enim', 'province' => 'Sumatera Selatan', 'group_name' => 'Gugus 2', 'is_online' => true],
            ['participant_code' => 'P004', 'full_name' => 'Dewi Lestari', 'institution' => 'SMA Negeri 3', 'city' => 'Bandung', 'province' => 'Jawa Barat', 'group_name' => 'Gugus 2', 'is_online' => true],
            ['participant_code' => 'P005', 'full_name' => 'Rizky Pratama', 'institution' => 'SMK Telkom', 'city' => 'Malang', 'province' => 'Jawa Timur', 'group_name' => 'Gugus 3', 'is_online' => false],
            ['participant_code' => 'P006', 'full_name' => 'Nadia Kusuma', 'institution' => 'SD Negeri 4', 'city' => 'Yogyakarta', 'province' => 'DI Yogyakarta', 'group_name' => 'Gugus 3', 'is_online' => true],
            ['participant_code' => 'P007', 'full_name' => 'Hendra Wijaya', 'institution' => 'SMP Negeri 1', 'city' => 'Makassar', 'province' => 'Sulawesi Selatan', 'group_name' => 'Gugus 4', 'is_online' => false],
            ['participant_code' => 'P008', 'full_name' => 'Putri Maharani', 'institution' => 'SMA Negeri 5', 'city' => 'Denpasar', 'province' => 'Bali', 'group_name' => 'Gugus 4', 'is_online' => true],
        ];

        $participantMap = [];
        foreach ($participantsData as $row) {
            $participant = Participant::updateOrCreate(
                ['event_id' => $demoEvent->id, 'participant_code' => $row['participant_code']],
                [
                    'full_name' => $row['full_name'],
                    'institution' => $row['institution'],
                    'city' => $row['city'],
                    'province' => $row['province'],
                    'group_name' => $row['group_name'],
                    'has_pin' => false,
                    'pin_hash' => null,
                    'is_online' => $row['is_online'],
                ]
            );
            $participantMap[$row['participant_code']] = $participant;
        }

        $slidesData = [
            [
                'order_index' => 0,
                'module_title' => 'Materi 1: Pedagogi Digital',
                'template' => 'cover',
                'title' => 'Inovasi Pembelajaran Interaktif & Gamifikasi',
                'subtitle' => 'Menciptakan Pengalaman Belajar Bermakna bagi Pendidik Indonesia',
                'body_text' => 'Selamat datang di ruang simulasi! Bapak dan Ibu dapat mencoba seluruh mode interaktif: Presentasi, Kuis Cepat, Coding Game, dan Live Leaderboard.',
                'image_url' => '/images/hero_training_stage_1796018505563.jpg',
                'bg_color' => '#1E1B4B',
                'text_color' => '#FFFFFF',
                'presenter_notes' => 'Slide pembuka kegiatan pelatihan.',
                'host_dialog' => 'Halo, Bapak dan Ibu Guru! Selamat datang di simulasi pelatihan interaktif hari ini.',
                'host_speaker' => 'A',
            ],
            [
                'order_index' => 1,
                'module_title' => 'Materi 1: Pedagogi Digital',
                'template' => 'image_explain',
                'title' => 'Kolaborasi Digital di Ruang Kelas',
                'subtitle' => 'Integrasi Kuis Real-Time dan Umpan Balik Langsung',
                'body_text' => 'Penggunaan mekanika gim yang sehat (poin, bonus kecepatan, tantangan bertahap) membantu guru memetakan pemahaman peserta secara langsung tanpa terasa membosankan.',
                'image_url' => '/images/slide_digital_pedagogy_1796018506127.jpg',
                'bg_color' => '#FFFFFF',
                'text_color' => '#0F172A',
                'presenter_notes' => 'Jelaskan bagaimana bonus kecepatan mendorong fokus peserta.',
                'host_dialog' => 'Sudah siap belajar, bermain, dan mengumpulkan poin bersama?',
                'host_speaker' => 'B',
            ],
            [
                'order_index' => 2,
                'module_title' => 'Materi 2: Berpikir Komputasional',
                'template' => 'main',
                'title' => 'Berpikir Komputasional dengan Blok Perintah',
                'subtitle' => 'Urutan · Percabangan · Pengulangan (LOOP)',
                'body_text' => 'Susun perintah Maju, Belok Kiri, Belok Kanan, dan Ulangi (LOOP) untuk melatih pemecahan masalah algoritmik secara menyenangkan.',
                'image_url' => '/images/slide_coding_logic_1796018505629.jpg',
                'bg_color' => '#F8FAFC',
                'text_color' => '#0F172A',
                'presenter_notes' => 'Arahkan peserta mencoba tab Coding Game.',
                'host_dialog' => 'Mari kita uji kemampuan logika di arena Coding Game!',
                'host_speaker' => 'A',
            ],
            [
                'order_index' => 3,
                'module_title' => 'Materi 2: Berpikir Komputasional',
                'template' => 'reflection',
                'title' => 'Refleksi & Rencana Aksi di Sekolah',
                'subtitle' => 'Dari Ruang Pelatihan Menuju Kelas Nyata',
                'body_text' => "1. Aktivitas interaktif mana yang paling cocok untuk kelas Anda?\n2. Bagaimana Anda membagi peran diskusi dan kuis cepat dalam satu jam pelajaran?",
                'image_url' => null,
                'bg_color' => '#EEF2FF',
                'text_color' => '#0F172A',
                'presenter_notes' => 'Ajak peserta menuliskan 1 rencana aksi konkret setelah sesi berakhir.',
                'host_dialog' => 'Mari kita refleksikan langkah nyata yang akan diterapkan di sekolah masing-masing.',
                'host_speaker' => 'B',
            ],
        ];

        $firstSlide = null;
        foreach ($slidesData as $slideData) {
            $slide = PresentationSlide::updateOrCreate(
                ['event_id' => $demoEvent->id, 'order_index' => $slideData['order_index']],
                $slideData + ['render_mode' => 'template']
            );
            if ($slideData['order_index'] === 0) {
                $firstSlide = $slide;
            }
        }

        $quiz = Quiz::updateOrCreate(
            ['event_id' => $demoEvent->id, 'title' => 'Kuis Simulasi Pedagogi & Komputasi'],
            [
                'description' => 'Kuis uji coba dengan penilaian server-side & bonus kecepatan.',
                'speed_formula' => 'linear',
            ]
        );

        $q1 = QuizQuestion::updateOrCreate(
            ['quiz_id' => $quiz->id, 'order_index' => 0],
            [
                'event_id' => $demoEvent->id,
                'type' => 'multiple_choice',
                'prompt' => 'Apa fungsi utama blok perintah LOOP (Ulangi) dalam pemrograman visual?',
                'options' => [
                    'Menghapus seluruh perintah secara otomatis',
                    'Menjalankan rangkaian perintah berulang dengan lebih ringkas',
                    'Mengubah warna karakter di layar',
                    'Menghentikan simulasi sebelum mencapai tujuan',
                ],
                'duration_seconds' => 25,
                'base_points' => 100,
                'max_speed_bonus' => 50,
                'speed_formula' => 'linear',
                'correct_answer' => 'Menjalankan rangkaian perintah berulang dengan lebih ringkas',
                'explanation' => 'Blok LOOP mengulang serangkaian perintah sebanyak N kali sehingga program menjadi jauh lebih ringkas dan efisien.',
            ]
        );

        QuizQuestion::updateOrCreate(
            ['quiz_id' => $quiz->id, 'order_index' => 1],
            [
                'event_id' => $demoEvent->id,
                'type' => 'true_false',
                'prompt' => 'Bonus kecepatan pada kuis interaktif dihitung berdasarkan waktu server agar adil bagi seluruh peserta.',
                'options' => ['Benar', 'Salah'],
                'duration_seconds' => 20,
                'base_points' => 100,
                'max_speed_bonus' => 50,
                'speed_formula' => 'linear',
                'correct_answer' => 'Benar',
                'explanation' => 'Benar! Menggunakan waktu server mencegah manipulasi jam perangkat dari browser peserta.',
            ]
        );

        CodingGameConfig::updateOrCreate(
            ['event_id' => $demoEvent->id],
            [
                'enabled_levels' => ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
                'base_level_points' => 150,
                'efficiency_bonus' => 50,
            ]
        );

        $leaderboardSeed = [
            ['code' => 'P002', 'quiz_points' => 280, 'speed_bonus_total' => 80, 'game_points' => 195, 'total_points' => 475, 'previous_rank' => 2],
            ['code' => 'P001', 'quiz_points' => 265, 'speed_bonus_total' => 65, 'game_points' => 185, 'total_points' => 450, 'previous_rank' => 1],
            ['code' => 'P004', 'quiz_points' => 240, 'speed_bonus_total' => 40, 'game_points' => 180, 'total_points' => 420, 'previous_rank' => 3],
            ['code' => 'P003', 'quiz_points' => 145, 'speed_bonus_total' => 45, 'game_points' => 170, 'total_points' => 315, 'previous_rank' => 4],
            ['code' => 'P006', 'quiz_points' => 135, 'speed_bonus_total' => 35, 'game_points' => 150, 'total_points' => 285, 'previous_rank' => 5],
        ];

        foreach ($leaderboardSeed as $lb) {
            $p = $participantMap[$lb['code']];
            LeaderboardEntry::updateOrCreate(
                ['event_id' => $demoEvent->id, 'participant_id' => $p->id],
                [
                    'full_name' => $p->full_name,
                    'institution' => $p->institution,
                    'quiz_points' => $lb['quiz_points'],
                    'speed_bonus_total' => $lb['speed_bonus_total'],
                    'game_points' => $lb['game_points'],
                    'total_points' => $lb['total_points'],
                    'previous_rank' => $lb['previous_rank'],
                ]
            );
        }

        $dialogs = [
            ['cue' => 'opening', 'host_a_line' => 'Halo, Bapak dan Ibu Guru! Selamat datang di kegiatan pelatihan hari ini.', 'host_b_line' => 'Sudah siap belajar, bermain, dan mengumpulkan poin?'],
            ['cue' => 'before_quiz', 'host_a_line' => 'Perhatikan pertanyaannya dengan baik. Jawab dengan benar dan jangan lupa perhatikan waktu!', 'host_b_line' => 'Semakin cepat dan tepat, semakin besar peluang mendapatkan poin tambahan!'],
            ['cue' => 'correct_answer', 'host_a_line' => 'Luar biasa! Jawaban Anda benar!', 'host_b_line' => 'Pertahankan! Poin Anda terus bertambah!'],
            ['cue' => 'wrong_answer', 'host_a_line' => 'Belum tepat. Jangan menyerah, masih ada kesempatan berikutnya!', 'host_b_line' => 'Mari simak pembahasan singkat agar makin paham!'],
            ['cue' => 'coding_game', 'host_a_line' => 'Waktunya tantangan Coding Game! Susun blok perintah untuk memandu robot menuju tujuan.', 'host_b_line' => 'Gunakan blok seefisien mungkin untuk meraih tiga bintang dan poin maksimal!'],
            ['cue' => 'leaderboard', 'host_a_line' => 'Berikut adalah peringkat sementara peserta!', 'host_b_line' => 'Persaingan semakin seru. Siapa yang akan menjadi juara?'],
            ['cue' => 'closing', 'host_a_line' => 'Terima kasih atas partisipasi aktif Bapak dan Ibu Guru hebat hari ini!', 'host_b_line' => 'Sampai jumpa pada sesi pelatihan inspiratif berikutnya!'],
        ];

        foreach ($dialogs as $dialog) {
            CharacterDialog::updateOrCreate(
                ['event_id' => $demoEvent->id, 'cue' => $dialog['cue']],
                [
                    'host_a_line' => $dialog['host_a_line'],
                    'host_b_line' => $dialog['host_b_line'],
                ]
            );
        }

        $audioSlots = [
            ['slot' => 'opening', 'title' => 'Musik Pembukaan Semangat'],
            ['slot' => 'presentation', 'title' => 'Musik Latar Presentasi Tenang'],
            ['slot' => 'quiz', 'title' => 'Musik Kompetisi Kuis'],
            ['slot' => 'countdown', 'title' => 'Efek Hitung Mundur'],
            ['slot' => 'correct', 'title' => 'Efek Jawaban Benar'],
            ['slot' => 'wrong', 'title' => 'Efek Jawaban Kurang Tepat'],
            ['slot' => 'game', 'title' => 'Musik Tantangan Coding Game'],
            ['slot' => 'victory', 'title' => 'Efek Kemenangan'],
            ['slot' => 'leaderboard', 'title' => 'Musik Pengumuman Peringkat'],
            ['slot' => 'closing', 'title' => 'Musik Penutupan Hangat'],
        ];

        foreach ($audioSlots as $audio) {
            AudioAsset::updateOrCreate(
                ['event_id' => $demoEvent->id, 'slot' => $audio['slot']],
                [
                    'title' => $audio['title'],
                    'source_type' => 'synth',
                    'volume' => 0.25,
                    'enabled' => true,
                ]
            );
        }

        LiveSession::updateOrCreate(
            ['event_id' => $demoEvent->id],
            [
                'mode' => 'presentation',
                'session_status' => 'live',
                'active_slide_id' => $firstSlide?->id,
                'active_slide_index' => 0,
                'active_quiz_id' => $quiz->id,
                'active_question_id' => $q1->id,
                'quiz_state' => 'idle',
                'active_game_level_id' => 'level-1',
                'game_state' => 'open',
                'leaderboard_visible' => true,
                'leaderboard_mode' => 'interim',
                'hide_scores_temporarily' => false,
                'host_speaker' => 'both',
                'host_expression' => 'happy',
                'host_dialog_text' => $dialogs[0]['host_a_line'],
                'music_track' => 'presentation',
                'music_enabled' => false,
                'sfx_enabled' => true,
            ]
        );
    }
}
