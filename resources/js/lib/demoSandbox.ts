import type {
  AudioAsset,
  CharacterDialog,
  LeaderboardEntry,
  LiveSession,
  Participant,
  PresentationSlide,
  QuizQuestion,
  QuizSet,
  TrainingEvent,
} from '../shared/types';
import { DEFAULT_AUDIO_SLOTS, DEFAULT_DIALOGS } from './firestoreService';

export const DEMO_EVENT_CODE = 'DEMO26';

export const DEMO_EVENT: TrainingEvent = {
  id: 'demo-event-2026',
  title: 'Simulasi Pelatihan Guru Transformatif (Mode Pratinjau)',
  description:
    'Ruang simulasi lokal untuk mencoba alur peserta, presentasi sinkron, kuis berhadiah bonus kecepatan, coding game blok, karakter pemandu 2D, dan leaderboard.',
  eventDate: '2026-12-01',
  accessCode: DEMO_EVENT_CODE,
  status: 'active',
  requirePin: false,
  ownerUid: 'preview-system',
  participantCount: 8,
};

export const DEMO_PARTICIPANTS: Participant[] = [
  { id: 'demo-p1', eventId: DEMO_EVENT.id, participantCode: 'P001', fullName: 'Ahmad Fauzi', institution: 'SD Negeri 1', city: 'Lahat', province: 'Sumatera Selatan', groupName: 'Gugus 1', hasPin: false, isOnline: true },
  { id: 'demo-p2', eventId: DEMO_EVENT.id, participantCode: 'P002', fullName: 'Siti Rahma', institution: 'SD IT Harapan', city: 'Palembang', province: 'Sumatera Selatan', groupName: 'Gugus 1', hasPin: false, isOnline: true },
  { id: 'demo-p3', eventId: DEMO_EVENT.id, participantCode: 'P003', fullName: 'Budi Santoso', institution: 'SMP Negeri 2', city: 'Muara Enim', province: 'Sumatera Selatan', groupName: 'Gugus 2', hasPin: false, isOnline: true },
  { id: 'demo-p4', eventId: DEMO_EVENT.id, participantCode: 'P004', fullName: 'Dewi Lestari', institution: 'SMA Negeri 3', city: 'Bandung', province: 'Jawa Barat', groupName: 'Gugus 2', hasPin: false, isOnline: true },
  { id: 'demo-p5', eventId: DEMO_EVENT.id, participantCode: 'P005', fullName: 'Rizky Pratama', institution: 'SMK Telkom', city: 'Malang', province: 'Jawa Timur', groupName: 'Gugus 3', hasPin: false, isOnline: false },
  { id: 'demo-p6', eventId: DEMO_EVENT.id, participantCode: 'P006', fullName: 'Nadia Kusuma', institution: 'SD Negeri 4', city: 'Yogyakarta', province: 'DI Yogyakarta', groupName: 'Gugus 3', hasPin: false, isOnline: true },
  { id: 'demo-p7', eventId: DEMO_EVENT.id, participantCode: 'P007', fullName: 'Hendra Wijaya', institution: 'SMP Negeri 1', city: 'Makassar', province: 'Sulawesi Selatan', groupName: 'Gugus 4', hasPin: false, isOnline: false },
  { id: 'demo-p8', eventId: DEMO_EVENT.id, participantCode: 'P008', fullName: 'Putri Maharani', institution: 'SMA Negeri 5', city: 'Denpasar', province: 'Bali', groupName: 'Gugus 4', hasPin: false, isOnline: true },
];

export const DEMO_SLIDES: PresentationSlide[] = [
  {
    id: 'demo-slide-1',
    eventId: DEMO_EVENT.id,
    orderIndex: 0,
    moduleTitle: 'Materi 1: Pedagogi Digital',
    template: 'cover',
    title: 'Inovasi Pembelajaran Interaktif & Gamifikasi',
    subtitle: 'Menciptakan Pengalaman Belajar Bermakna bagi Pendidik Indonesia',
    bodyText: 'Selamat datang di ruang simulasi! Bapak dan Ibu dapat mencoba seluruh mode interaktif: Presentasi, Kuis Cepat, Coding Game, dan Live Leaderboard.',
    imageUrl: '/images/hero_training_stage_1796018505563.jpg',
    bgColor: '#1E1B4B',
    textColor: '#FFFFFF',
    presenterNotes: 'Slide pembuka kegiatan pelatihan.',
    hostDialog: 'Halo, Bapak dan Ibu Guru! Selamat datang di simulasi pelatihan interaktif hari ini.',
    hostSpeaker: 'A',
  },
  {
    id: 'demo-slide-2',
    eventId: DEMO_EVENT.id,
    orderIndex: 1,
    moduleTitle: 'Materi 1: Pedagogi Digital',
    template: 'image_explain',
    title: 'Kolaborasi Digital di Ruang Kelas',
    subtitle: 'Integrasi Kuis Real-Time dan Umpan Balik Langsung',
    bodyText: 'Penggunaan mekanika gim yang sehat (poin, bonus kecepatan, tantangan bertahap) membantu guru memetakan pemahaman peserta secara langsung tanpa terasa membosankan.',
    imageUrl: '/images/slide_digital_pedagogy_1796018506127.jpg',
    bgColor: '#FFFFFF',
    textColor: '#0F172A',
    presenterNotes: 'Jelaskan bagaimana bonus kecepatan mendorong fokus peserta.',
    hostDialog: 'Sudah siap belajar, bermain, dan mengumpulkan poin bersama?',
    hostSpeaker: 'B',
  },
  {
    id: 'demo-slide-3',
    eventId: DEMO_EVENT.id,
    orderIndex: 2,
    moduleTitle: 'Materi 2: Berpikir Komputasional',
    template: 'main',
    title: 'Berpikir Komputasional dengan Blok Perintah',
    subtitle: 'Urutan · Percabangan · Pengulangan (LOOP)',
    bodyText: 'Susun perintah Maju, Belok Kiri, Belok Kanan, dan Ulangi (LOOP) untuk melatih pemecahan masalah algoritmik secara menyenangkan.',
    imageUrl: '/images/slide_coding_logic_1796018505629.jpg',
    bgColor: '#F8FAFC',
    textColor: '#0F172A',
    presenterNotes: 'Arahkan peserta mencoba tab Coding Game.',
    hostDialog: 'Mari kita uji kemampuan logika di arena Coding Game!',
    hostSpeaker: 'A',
  },
  {
    id: 'demo-slide-4',
    eventId: DEMO_EVENT.id,
    orderIndex: 3,
    moduleTitle: 'Materi 2: Berpikir Komputasional',
    template: 'reflection',
    title: 'Refleksi & Rencana Aksi di Sekolah',
    subtitle: 'Dari Ruang Pelatihan Menuju Kelas Nyata',
    bodyText: '1. Aktivitas interaktif mana yang paling cocok untuk kelas Anda?\n2. Bagaimana Anda membagi peran diskusi dan kuis cepat dalam satu jam pelajaran?',
    bgColor: '#EEF2FF',
    textColor: '#0F172A',
    presenterNotes: 'Ajak peserta menuliskan 1 rencana aksi konkret setelah sesi berakhir.',
    hostDialog: 'Mari kita refleksikan langkah nyata yang akan diterapkan di sekolah masing-masing.',
    hostSpeaker: 'B',
  },
];

export const DEMO_QUIZ_SET: QuizSet = {
  id: 'demo-quiz-1',
  eventId: DEMO_EVENT.id,
  title: 'Kuis Simulasi Pedagogi & Komputasi',
  description: 'Kuis uji coba dengan penilaian server-side & bonus kecepatan.',
  speedFormula: 'linear',
  durationMode: 'per_question',
  sessionDurationSeconds: 120,
};

export const DEMO_QUESTIONS: Array<QuizQuestion & { correctAnswer: string; explanation: string }> = [
  {
    id: 'demo-q1',
    eventId: DEMO_EVENT.id,
    quizId: DEMO_QUIZ_SET.id,
    orderIndex: 0,
    type: 'multiple_choice',
    prompt: 'Apa fungsi utama blok perintah LOOP (Ulangi) dalam pemrograman visual?',
    options: [
      'Menghapus seluruh perintah secara otomatis',
      'Menjalankan rangkaian perintah berulang dengan lebih ringkas',
      'Mengubah warna karakter di layar',
      'Menghentikan simulasi sebelum mencapai tujuan',
    ],
    durationSeconds: 25,
    basePoints: 100,
    maxSpeedBonus: 50,
    speedFormula: 'linear',
    correctAnswer: 'Menjalankan rangkaian perintah berulang dengan lebih ringkas',
    explanation: 'Blok LOOP mengulang serangkaian perintah sebanyak N kali sehingga program menjadi jauh lebih ringkas dan efisien.',
  },
  {
    id: 'demo-q2',
    eventId: DEMO_EVENT.id,
    quizId: DEMO_QUIZ_SET.id,
    orderIndex: 1,
    type: 'true_false',
    prompt: 'Bonus kecepatan pada kuis interaktif dihitung berdasarkan waktu server agar adil bagi seluruh peserta.',
    options: ['Benar', 'Salah'],
    durationSeconds: 20,
    basePoints: 100,
    maxSpeedBonus: 50,
    speedFormula: 'linear',
    correctAnswer: 'Benar',
    explanation: 'Benar! Menggunakan waktu server mencegah manipulasi jam perangkat dari browser peserta.',
  },
];

export const DEMO_LEADERBOARD: LeaderboardEntry[] = [
  { id: 'demo-lb-2', eventId: DEMO_EVENT.id, participantId: 'demo-p2', fullName: 'Siti Rahma', institution: 'SD IT Harapan', quizPoints: 280, speedBonusTotal: 80, gamePoints: 195, totalPoints: 475, previousRank: 2 },
  { id: 'demo-lb-1', eventId: DEMO_EVENT.id, participantId: 'demo-p1', fullName: 'Ahmad Fauzi', institution: 'SD Negeri 1', quizPoints: 265, speedBonusTotal: 65, gamePoints: 185, totalPoints: 450, previousRank: 1 },
  { id: 'demo-lb-4', eventId: DEMO_EVENT.id, participantId: 'demo-p4', fullName: 'Dewi Lestari', institution: 'SMA Negeri 3', quizPoints: 240, speedBonusTotal: 40, gamePoints: 180, totalPoints: 420, previousRank: 3 },
  { id: 'demo-lb-3', eventId: DEMO_EVENT.id, participantId: 'demo-p3', fullName: 'Budi Santoso', institution: 'SMP Negeri 2', quizPoints: 145, speedBonusTotal: 45, gamePoints: 170, totalPoints: 315, previousRank: 4 },
  { id: 'demo-lb-6', eventId: DEMO_EVENT.id, participantId: 'demo-p6', fullName: 'Nadia Kusuma', institution: 'SD Negeri 4', quizPoints: 135, speedBonusTotal: 35, gamePoints: 150, totalPoints: 285, previousRank: 5 },
];

export const DEMO_SESSION: LiveSession = {
  eventId: DEMO_EVENT.id,
  mode: 'presentation',
  sessionStatus: 'live',
  activeSlideId: DEMO_SLIDES[0].id,
  activeSlideIndex: 0,
  activeQuizId: DEMO_QUIZ_SET.id,
  activeQuestionId: DEMO_QUESTIONS[0].id,
  quizState: 'idle',
  quizSyncImmediate: true,
  quizDurationMode: 'per_question',
  quizSessionDurationSeconds: 120,
  activeGameLevelId: 'level-1',
  gameState: 'open',
  leaderboardVisible: true,
  leaderboardMode: 'interim',
  hideScoresTemporarily: false,
  hostSpeaker: 'both',
  hostExpression: 'happy',
  hostDialogText: DEFAULT_DIALOGS[0].hostALine,
  musicTrack: 'presentation',
  musicEnabled: false,
  sfxEnabled: true,
};

export const DEMO_DIALOGS: CharacterDialog[] = DEFAULT_DIALOGS.map((d) => ({
  id: `demo__${d.cue}`,
  eventId: DEMO_EVENT.id,
  cue: d.cue,
  hostALine: d.hostALine,
  hostBLine: d.hostBLine,
}));

export const DEMO_AUDIO_ASSETS: AudioAsset[] = DEFAULT_AUDIO_SLOTS.map((a) => ({
  id: `demo__${a.slot}`,
  eventId: DEMO_EVENT.id,
  slot: a.slot,
  title: a.title,
  sourceType: 'synth',
  volume: 0.25,
  enabled: true,
}));
