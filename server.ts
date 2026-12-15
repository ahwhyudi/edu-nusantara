import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import type {
  AdminRole,
  AppSettings,
  AudioAsset,
  AudioSlot,
  CharacterDialog,
  CodingGameConfig,
  DialogCue,
  GameResult,
  LeaderboardEntry,
  LiveSession,
  Participant,
  ParticipantQuizProgress,
  ParticipantSession,
  PresentationDeck,
  PresentationSlide,
  QuizAnswer,
  QuizDurationMode,
  QuizQuestion,
  QuizQuestionKey,
  QuizSet,
  TrainingEvent,
} from './resources/js/shared/types.ts';
import { gradeQuizSubmission } from './resources/js/shared/quizScoring.ts';
import {
  CODING_LEVELS,
  simulateCodingProgram,
  type CommandBlock,
} from './resources/js/shared/codingGameEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const APP_KEY = process.env.APP_KEY || 'nusantaraedu-local-signing-key-2026';
const STORAGE_PUBLIC_ROOT = path.resolve(__dirname, 'storage/app/public');
const STORAGE_TMP_CHUNKS_ROOT = path.resolve(__dirname, 'storage/app/tmp_chunks');
const PUBLIC_ROOT = path.resolve(__dirname, 'public');
const DIST_ROOT = path.resolve(__dirname, 'dist');

fs.mkdirSync(STORAGE_PUBLIC_ROOT, { recursive: true });
fs.mkdirSync(STORAGE_TMP_CHUNKS_ROOT, { recursive: true });

// ---------------------------------------------------------------------------
// Password & Signing Helpers (Node native crypto, no native addons)
// ---------------------------------------------------------------------------
function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(plain: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function signPayload(payload: Record<string, unknown>): string {
  return crypto.createHmac('sha256', APP_KEY).update(JSON.stringify(payload)).digest('hex');
}

function randomToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}

interface SignedAdminTokenPayload {
  sid: string;
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  csrfToken: string;
  iat: number;
  exp: number;
}

const revokedAdminSessionIds = new Set<string>();

function createSignedAdminToken(user: StoredUser, csrfToken: string): string {
  const now = Date.now();
  const payload: SignedAdminTokenPayload = {
    sid: randomToken(16),
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    csrfToken,
    iat: now,
    exp: now + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', APP_KEY).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedAdminToken(token: string | null): SignedAdminTokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', APP_KEY).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SignedAdminTokenPayload;
    if (!parsed || !parsed.sid || !parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    if (revokedAdminSessionIds.has(parsed.sid)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// In-Memory Data Store (seeded with DatabaseSeeder parity)
// ---------------------------------------------------------------------------
interface StoredUser {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  passwordHash: string;
  createdAt: string;
}

interface StoredParticipant extends Participant {
  pinHash?: string | null;
}

interface StoredQuestion extends QuizQuestion {
  correctAnswer: string;
  explanation: string;
}

let idCounter = 100;
function nextId(prefix = ''): string {
  idCounter += 1;
  return prefix ? `${prefix}${idCounter}` : String(idCounter);
}

const DEFAULT_DIALOGS_DATA: Array<{ cue: DialogCue; hostALine: string; hostBLine: string }> = [
  {
    cue: 'opening',
    hostALine: 'Halo, Bapak dan Ibu Guru! Selamat datang di kegiatan pelatihan hari ini.',
    hostBLine: 'Sudah siap belajar, bermain, dan mengumpulkan poin?',
  },
  {
    cue: 'before_quiz',
    hostALine: 'Perhatikan pertanyaannya dengan baik. Jawab dengan benar dan jangan lupa perhatikan waktu!',
    hostBLine: 'Semakin cepat dan tepat, semakin besar peluang mendapatkan poin tambahan!',
  },
  {
    cue: 'correct_answer',
    hostALine: 'Luar biasa! Jawaban Anda benar!',
    hostBLine: 'Pertahankan! Poin Anda terus bertambah!',
  },
  {
    cue: 'wrong_answer',
    hostALine: 'Belum tepat. Jangan menyerah, masih ada kesempatan berikutnya!',
    hostBLine: 'Mari simak pembahasan singkat agar makin paham!',
  },
  {
    cue: 'coding_game',
    hostALine: 'Waktunya tantangan Coding Game! Susun blok perintah untuk memandu robot menuju tujuan.',
    hostBLine: 'Gunakan blok seefisien mungkin untuk meraih tiga bintang dan poin maksimal!',
  },
  {
    cue: 'leaderboard',
    hostALine: 'Berikut adalah peringkat sementara peserta!',
    hostBLine: 'Persaingan semakin seru. Siapa yang akan menjadi juara?',
  },
  {
    cue: 'closing',
    hostALine: 'Terima kasih atas partisipasi aktif Bapak dan Ibu Guru hebat hari ini!',
    hostBLine: 'Sampai jumpa pada sesi pelatihan inspiratif berikutnya!',
  },
];

const DEFAULT_AUDIO_DATA: Array<{ slot: AudioSlot; title: string }> = [
  { slot: 'opening', title: 'Musik Pembukaan Semangat' },
  { slot: 'presentation', title: 'Musik Latar Presentasi Tenang' },
  { slot: 'quiz', title: 'Musik Kompetisi Kuis' },
  { slot: 'countdown', title: 'Efek Hitung Mundur' },
  { slot: 'correct', title: 'Efek Jawaban Benar' },
  { slot: 'wrong', title: 'Efek Jawaban Kurang Tepat' },
  { slot: 'game', title: 'Musik Tantangan Coding Game' },
  { slot: 'victory', title: 'Efek Kemenangan' },
  { slot: 'leaderboard', title: 'Musik Pengumuman Peringkat' },
  { slot: 'closing', title: 'Musik Penutupan Hangat' },
];

let appSettings: AppSettings = {
  appName: 'NusantaraEdu Live',
  tagline: 'Platform Pelatihan Guru Interaktif & Gamifikasi Real-Time',
  logoUrl: '',
  primaryColor: '#6D28D9',
  hostAName: 'Kak Raka',
  hostBName: 'Bu Nadia',
  defaultMusicVolume: 0.25,
  defaultSfxVolume: 0.65,
  defaultTtsRate: 1.0,
  updatedAt: new Date().toISOString(),
};

const users = new Map<string, StoredUser>();
const participantSessions = new Map<string, ParticipantSession>();

const events = new Map<string, TrainingEvent>();
const participants = new Map<string, StoredParticipant>();
const liveSessions = new Map<string, LiveSession>();
const slides = new Map<string, PresentationSlide>();
const decks = new Map<string, PresentationDeck>();
const quizzes = new Map<string, QuizSet>();
const questions = new Map<string, StoredQuestion>();
const quizAnswers = new Map<string, QuizAnswer>();
const participantQuizProgress = new Map<string, ParticipantQuizProgress>();
const gameConfigs = new Map<string, CodingGameConfig>();
const gameResults = new Map<string, GameResult>();
const leaderboardEntries = new Map<string, LeaderboardEntry>();
const characterDialogs = new Map<string, CharacterDialog>();
const audioAssets = new Map<string, AudioAsset>();

let globalEventsVersion = 1;
const eventVersions = new Map<string, number>();
const seededEvents = new Set<string>();

function getEventVersion(eventId: string): number {
  return eventVersions.get(eventId) ?? 1;
}

function bumpEventVersion(eventId: string): number {
  const next = (eventVersions.get(eventId) ?? 1) + 1;
  eventVersions.set(eventId, next);
  return next;
}

function bumpGlobalEventsVersion(): void {
  globalEventsVersion += 1;
}

function seedEventDefaults(eventId: string): void {
  if (seededEvents.has(eventId)) return;
  const nowIso = new Date().toISOString();
  if (!liveSessions.has(eventId)) {
    liveSessions.set(eventId, {
      eventId,
      mode: 'waiting',
      sessionStatus: 'idle',
      activeSlideIndex: 0,
      quizState: 'idle',
      quizSyncImmediate: true,
      quizDurationMode: 'per_question',
      quizSessionDurationSeconds: 180,
      activeGameLevelId: 'level-1',
      gameState: 'open',
      leaderboardVisible: false,
      leaderboardMode: 'interim',
      hideScoresTemporarily: false,
      hostSpeaker: 'both',
      hostExpression: 'happy',
      hostDialogText: DEFAULT_DIALOGS_DATA[0].hostALine,
      musicTrack: 'opening',
      musicEnabled: false,
      sfxEnabled: true,
      updatedAt: nowIso,
    });
  }

  if (!gameConfigs.has(eventId)) {
    gameConfigs.set(eventId, {
      id: eventId,
      eventId,
      enabledLevels: ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
      baseLevelPoints: 150,
      efficiencyBonus: 50,
      updatedAt: nowIso,
    });
  }

  for (const d of DEFAULT_DIALOGS_DATA) {
    const existing = Array.from(characterDialogs.values()).find(
      (item) => item.eventId === eventId && item.cue === d.cue
    );
    if (!existing) {
      const id = nextId();
      characterDialogs.set(id, {
        id,
        eventId,
        cue: d.cue,
        hostALine: d.hostALine,
        hostBLine: d.hostBLine,
        updatedAt: nowIso,
      });
    }
  }

  for (const a of DEFAULT_AUDIO_DATA) {
    const existing = Array.from(audioAssets.values()).find(
      (item) => item.eventId === eventId && item.slot === a.slot
    );
    if (!existing) {
      const id = nextId();
      audioAssets.set(id, {
        id,
        eventId,
        slot: a.slot,
        title: a.title,
        sourceType: 'synth',
        audioUrl: '',
        storagePath: '',
        volume: 0.25,
        enabled: true,
        updatedAt: nowIso,
      });
    }
  }
  seededEvents.add(eventId);
}

function seedInitialData(): void {
  const nowIso = new Date().toISOString();
  const superEmail = (process.env.ADMIN_DEFAULT_EMAIL || 'albarokahdesign13@gmail.com').trim().toLowerCase();
  const superPass = process.env.ADMIN_DEFAULT_PASSWORD || 'Nusantara2026!';

  const superAdmin: StoredUser = {
    uid: '1',
    email: superEmail,
    displayName: 'Super Admin NusantaraEdu',
    role: 'super_admin',
    passwordHash: hashSecret(superPass),
    createdAt: nowIso,
  };
  users.set(superAdmin.uid, superAdmin);

  const demoEventId = '1';
  events.set(demoEventId, {
    id: demoEventId,
    title: 'Simulasi Pelatihan Guru Transformatif (Mode Lokal)',
    description:
      'Ruang simulasi lokal untuk mencoba alur peserta, presentasi sinkron, kuis berhadiah bonus kecepatan, coding game blok, karakter pemandu 2D, dan leaderboard.',
    eventDate: '2026-12-01',
    accessCode: 'DEMO26',
    status: 'active',
    requirePin: false,
    ownerUid: superAdmin.uid,
    participantCount: 8,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const demoParticipants: Array<Omit<StoredParticipant, 'id' | 'eventId' | 'createdAt'>> = [
    { participantCode: 'P001', fullName: 'Ahmad Fauzi', institution: 'SD Negeri 1', city: 'Lahat', province: 'Sumatera Selatan', groupName: 'Gugus 1', hasPin: false, isOnline: true },
    { participantCode: 'P002', fullName: 'Siti Rahma', institution: 'SD IT Harapan', city: 'Palembang', province: 'Sumatera Selatan', groupName: 'Gugus 1', hasPin: false, isOnline: true },
    { participantCode: 'P003', fullName: 'Budi Santoso', institution: 'SMP Negeri 2', city: 'Muara Enim', province: 'Sumatera Selatan', groupName: 'Gugus 2', hasPin: false, isOnline: true },
    { participantCode: 'P004', fullName: 'Dewi Lestari', institution: 'SMA Negeri 3', city: 'Bandung', province: 'Jawa Barat', groupName: 'Gugus 2', hasPin: false, isOnline: true },
    { participantCode: 'P005', fullName: 'Rizky Pratama', institution: 'SMK Telkom', city: 'Malang', province: 'Jawa Timur', groupName: 'Gugus 3', hasPin: false, isOnline: false },
    { participantCode: 'P006', fullName: 'Nadia Kusuma', institution: 'SD Negeri 4', city: 'Yogyakarta', province: 'DI Yogyakarta', groupName: 'Gugus 3', hasPin: false, isOnline: true },
    { participantCode: 'P007', fullName: 'Hendra Wijaya', institution: 'SMP Negeri 1', city: 'Makassar', province: 'Sulawesi Selatan', groupName: 'Gugus 4', hasPin: false, isOnline: false },
    { participantCode: 'P008', fullName: 'Putri Maharani', institution: 'SMA Negeri 5', city: 'Denpasar', province: 'Bali', groupName: 'Gugus 4', hasPin: false, isOnline: true },
  ];

  const participantByCode = new Map<string, StoredParticipant>();
  for (const p of demoParticipants) {
    const id = nextId();
    const record: StoredParticipant = {
      ...p,
      id,
      eventId: demoEventId,
      createdAt: nowIso,
    };
    participants.set(id, record);
    participantByCode.set(p.participantCode, record);
  }

  const slideSeeds: Array<Omit<PresentationSlide, 'id' | 'eventId' | 'createdAt' | 'updatedAt'>> = [
    {
      orderIndex: 0,
      moduleTitle: 'Materi 1: Pedagogi Digital',
      template: 'cover',
      renderMode: 'template',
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
      orderIndex: 1,
      moduleTitle: 'Materi 1: Pedagogi Digital',
      template: 'image_explain',
      renderMode: 'template',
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
      orderIndex: 2,
      moduleTitle: 'Materi 2: Berpikir Komputasional',
      template: 'main',
      renderMode: 'template',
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
      orderIndex: 3,
      moduleTitle: 'Materi 2: Berpikir Komputasional',
      template: 'reflection',
      renderMode: 'template',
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

  let firstSlideId = '';
  for (const s of slideSeeds) {
    const id = nextId();
    if (!firstSlideId) firstSlideId = id;
    slides.set(id, {
      ...s,
      id,
      eventId: demoEventId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const quizId = nextId();
  quizzes.set(quizId, {
    id: quizId,
    eventId: demoEventId,
    title: 'Kuis Simulasi Pedagogi & Komputasi',
    description: 'Kuis uji coba dengan penilaian server-side & bonus kecepatan.',
    speedFormula: 'linear',
    durationMode: 'per_question',
    sessionDurationSeconds: 180,
    createdAt: nowIso,
  });

  const q1Id = nextId();
  questions.set(q1Id, {
    id: q1Id,
    eventId: demoEventId,
    quizId,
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
    createdAt: nowIso,
  });

  const q2Id = nextId();
  questions.set(q2Id, {
    id: q2Id,
    eventId: demoEventId,
    quizId,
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
    createdAt: nowIso,
  });

  const lbSeed = [
    { code: 'P002', quizPoints: 280, speedBonusTotal: 80, gamePoints: 195, totalPoints: 475, previousRank: 2 },
    { code: 'P001', quizPoints: 265, speedBonusTotal: 65, gamePoints: 185, totalPoints: 450, previousRank: 1 },
    { code: 'P004', quizPoints: 240, speedBonusTotal: 40, gamePoints: 180, totalPoints: 420, previousRank: 3 },
    { code: 'P003', quizPoints: 145, speedBonusTotal: 45, gamePoints: 170, totalPoints: 315, previousRank: 4 },
    { code: 'P006', quizPoints: 135, speedBonusTotal: 35, gamePoints: 150, totalPoints: 285, previousRank: 5 },
  ];

  for (const row of lbSeed) {
    const p = participantByCode.get(row.code);
    if (!p) continue;
    const id = nextId();
    leaderboardEntries.set(id, {
      id,
      eventId: demoEventId,
      participantId: p.id,
      fullName: p.fullName,
      institution: p.institution,
      quizPoints: row.quizPoints,
      speedBonusTotal: row.speedBonusTotal,
      gamePoints: row.gamePoints,
      totalPoints: row.totalPoints,
      previousRank: row.previousRank,
      updatedAt: nowIso,
    });
  }

  seedEventDefaults(demoEventId);

  liveSessions.set(demoEventId, {
    eventId: demoEventId,
    mode: 'presentation',
    sessionStatus: 'live',
    activeSlideId: firstSlideId,
    activeSlideIndex: 0,
    activeQuizId: quizId,
    activeQuestionId: q1Id,
    quizState: 'idle',
    quizSyncImmediate: true,
    quizDurationMode: 'per_question',
    quizSessionDurationSeconds: 180,
    activeGameLevelId: 'level-1',
    gameState: 'open',
    leaderboardVisible: true,
    leaderboardMode: 'interim',
    hideScoresTemporarily: false,
    hostSpeaker: 'both',
    hostExpression: 'happy',
    hostDialogText: DEFAULT_DIALOGS_DATA[0].hostALine,
    musicTrack: 'presentation',
    musicEnabled: false,
    sfxEnabled: true,
    updatedAt: nowIso,
  });
}

seedInitialData();

// ---------------------------------------------------------------------------
// Query & Serialization Helpers
// ---------------------------------------------------------------------------
function toPublicParticipant(p: StoredParticipant): Participant {
  const { pinHash: _pinHash, ...pub } = p;
  return pub;
}

function toPublicQuestion(q: StoredQuestion): QuizQuestion {
  const { correctAnswer: _ca, explanation: _ex, ...pub } = q;
  return pub;
}

function toPublicUser(u: StoredUser) {
  return {
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    emailVerified: true,
    isAnonymous: false,
  };
}

function getAdminTokenFromReq(req: Request): string | null {
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieSid = req.cookies?.nel_admin_sid;
  return cookieSid ? String(cookieSid) : null;
}

function getAuthSession(req: Request): StoredUser | null {
  const token = getAdminTokenFromReq(req);
  const verified = verifySignedAdminToken(token);
  if (!verified) return null;
  const existing = users.get(verified.uid);
  if (existing) return existing;
  return {
    uid: verified.uid,
    email: verified.email,
    displayName: verified.displayName,
    role: verified.role,
    passwordHash: '',
    createdAt: new Date(verified.iat).toISOString(),
  };
}

function getOrCreateCsrf(req: Request): string {
  const token = getAdminTokenFromReq(req);
  const verified = verifySignedAdminToken(token);
  if (verified?.csrfToken) {
    return verified.csrfToken;
  }
  return 'local-node-csrf';
}

function cookieOptions(req: Request) {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const forwardedSsl = String(req.headers['x-forwarded-ssl'] || '').toLowerCase();
  const cfVisitor = String(req.headers['cf-visitor'] || '').toLowerCase();
  const isHttps =
    req.secure ||
    forwardedProto.includes('https') ||
    forwardedSsl === 'on' ||
    cfVisitor.includes('"https"');
  return {
    httpOnly: true,
    path: '/',
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    secure: isHttps,
    maxAge: 1000 * 60 * 60 * 24 * 7,
  };
}

function requireStaff(req: Request, res: Response, next: NextFunction): void {
  const user = getAuthSession(req);
  if (!user) {
    res.status(401).json({ message: 'Autentikasi administrator diperlukan.' });
    return;
  }
  next();
}

function getEventSlides(eventId: string): PresentationSlide[] {
  return Array.from(slides.values())
    .filter((s) => s.eventId === eventId)
    .sort((a, b) => a.orderIndex - b.orderIndex);
}

function getEventParticipants(eventId: string): StoredParticipant[] {
  return Array.from(participants.values())
    .filter((p) => p.eventId === eventId)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

function getEventLeaderboard(eventId: string): LeaderboardEntry[] {
  return Array.from(leaderboardEntries.values())
    .filter((lb) => lb.eventId === eventId)
    .sort((a, b) => b.totalPoints - a.totalPoints || String(a.updatedAt || '').localeCompare(String(b.updatedAt || '')))
    .slice(0, 250);
}

function upsertLeaderboardEntry(eventId: string, participant: StoredParticipant): LeaderboardEntry {
  const existing = Array.from(leaderboardEntries.values()).find(
    (lb) => lb.eventId === eventId && lb.participantId === participant.id
  );
  if (existing) return existing;

  const id = nextId();
  const entry: LeaderboardEntry = {
    id,
    eventId,
    participantId: participant.id,
    fullName: participant.fullName,
    institution: participant.institution,
    quizPoints: 0,
    speedBonusTotal: 0,
    gamePoints: 0,
    totalPoints: 0,
    updatedAt: new Date().toISOString(),
  };
  leaderboardEntries.set(id, entry);
  return entry;
}

function refreshEventParticipantCount(eventId: string): void {
  const evt = events.get(eventId);
  if (!evt) return;
  evt.participantCount = getEventParticipants(eventId).length;
}

function getQuizProgressKey(eventId: string, quizId: string, participantId: string): string {
  return `${eventId}:${quizId}:${participantId}`;
}

function getQuizQuestionsOrdered(eventId: string, quizId?: string): StoredQuestion[] {
  return Array.from(questions.values())
    .filter((q) => q.eventId === eventId && (!quizId || q.quizId === quizId))
    .sort((a, b) => a.orderIndex - b.orderIndex);
}

function ensureParticipantQuizProgress(
  eventId: string,
  quizId: string,
  participantId: string,
  questionId?: string
): ParticipantQuizProgress {
  const key = getQuizProgressKey(eventId, quizId, participantId);
  const nowMs = Date.now();
  let prog = participantQuizProgress.get(key);
  if (!prog) {
    prog = {
      eventId,
      quizId,
      participantId,
      sessionStartedAtMs: nowMs,
      questionStartedAtMs: questionId ? { [questionId]: nowMs } : {},
    };
    participantQuizProgress.set(key, prog);
    return prog;
  }
  if (questionId && !prog.questionStartedAtMs[questionId]) {
    prog.questionStartedAtMs[questionId] = nowMs;
  }
  return prog;
}

function shiftQuizProgressTimestamps(eventId: string, quizId: string, deltaMs: number): void {
  if (deltaMs <= 0) return;
  for (const prog of participantQuizProgress.values()) {
    if (prog.eventId === eventId && prog.quizId === quizId) {
      prog.sessionStartedAtMs += deltaMs;
      for (const qId of Object.keys(prog.questionStartedAtMs)) {
        prog.questionStartedAtMs[qId] += deltaMs;
      }
    }
  }
}

function clearQuizProgressForQuiz(eventId: string, quizId?: string): void {
  for (const [key, prog] of participantQuizProgress.entries()) {
    if (prog.eventId === eventId && (!quizId || prog.quizId === quizId)) {
      participantQuizProgress.delete(key);
    }
  }
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------
async function createServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(cookieParser());
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 },
  });

  // Safe static media serving for /media/* and /storage/* -> storage/app/public/*
  const serveStoragePublic = (req: Request, res: Response) => {
    const rawRel = decodeURIComponent(req.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!rawRel || rawRel.includes('..')) {
      res.status(404).end();
      return;
    }
    const target = path.resolve(STORAGE_PUBLIC_ROOT, rawRel);
    if (!target.startsWith(STORAGE_PUBLIC_ROOT + path.sep) && target !== STORAGE_PUBLIC_ROOT) {
      res.status(404).end();
      return;
    }
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(target);
  };

  app.use('/media', serveStoragePublic);
  app.use('/storage', serveStoragePublic);

  if (fs.existsSync(path.join(PUBLIC_ROOT, 'images'))) {
    app.use('/images', express.static(path.join(PUBLIC_ROOT, 'images')));
  }

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: appSettings.appName });
  });

  // -------------------------------------------------------------------------
  // Auth & Settings
  // -------------------------------------------------------------------------
  app.get('/app-api/settings', (_req, res) => {
    res.json({ settings: appSettings });
  });

  app.post('/app-api/settings', requireStaff, (req, res) => {
    const user = getAuthSession(req)!;
    if (user.role !== 'super_admin' && user.role !== 'admin') {
      res.status(403).json({ message: 'Hanya Admin atau Super Admin yang dapat mengubah pengaturan aplikasi.' });
      return;
    }

    const body = req.body as Partial<AppSettings>;
    const appName = String(body.appName || '').trim();
    const hostAName = String(body.hostAName || '').trim();
    const hostBName = String(body.hostBName || '').trim();
    if (!appName || !hostAName || !hostBName) {
      res.status(422).json({ message: 'Nama aplikasi dan nama kedua pemandu wajib diisi.' });
      return;
    }

    appSettings = {
      ...appSettings,
      appName: appName.slice(0, 80),
      tagline: String(body.tagline ?? '').trim().slice(0, 160),
      logoUrl: String(body.logoUrl ?? '').trim().slice(0, 500),
      primaryColor: /^#[0-9a-fA-F]{6}$/.test(String(body.primaryColor || ''))
        ? String(body.primaryColor)
        : appSettings.primaryColor,
      hostAName: hostAName.slice(0, 50) || 'Kak Raka',
      hostBName: hostBName.slice(0, 50) || 'Bu Nadia',
      defaultMusicVolume:
        typeof body.defaultMusicVolume === 'number'
          ? Math.max(0, Math.min(1, body.defaultMusicVolume))
          : appSettings.defaultMusicVolume,
      defaultSfxVolume:
        typeof body.defaultSfxVolume === 'number'
          ? Math.max(0, Math.min(1, body.defaultSfxVolume))
          : appSettings.defaultSfxVolume,
      defaultTtsRate:
        typeof body.defaultTtsRate === 'number'
          ? Math.max(0.5, Math.min(2, body.defaultTtsRate))
          : appSettings.defaultTtsRate,
      updatedAt: new Date().toISOString(),
    };

    bumpGlobalEventsVersion();
    res.json({ ok: true, settings: appSettings });
  });

  app.get('/app-api/auth/me', (req, res) => {
    const sid = getAdminTokenFromReq(req);
    const user = getAuthSession(req);
    res.json({
      user: user ? toPublicUser(user) : null,
      csrfToken: getOrCreateCsrf(req),
      sessionToken: user && sid ? sid : undefined,
      settings: appSettings,
    });
  });

  app.post('/app-api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const user = Array.from(users.values()).find((u) => u.email.toLowerCase() === email);
    if (!user || !verifySecret(password, user.passwordHash)) {
      res.status(422).json({ message: 'Email atau kata sandi tidak cocok.' });
      return;
    }

    const csrfToken = randomToken(16);
    const sid = createSignedAdminToken(user, csrfToken);
    res.cookie('nel_admin_sid', sid, cookieOptions(req));

    res.json({
      ok: true,
      user: toPublicUser(user),
      csrfToken,
      sessionToken: sid,
    });
  });

  app.post('/app-api/auth/logout', (req, res) => {
    const token = getAdminTokenFromReq(req);
    const verified = verifySignedAdminToken(token);
    if (verified?.sid) {
      revokedAdminSessionIds.add(verified.sid);
    }
    res.clearCookie('nel_admin_sid', { path: '/' });
    res.json({ ok: true, csrfToken: 'local-node-csrf' });
  });

  // -------------------------------------------------------------------------
  // Public / Participant Endpoints
  // -------------------------------------------------------------------------
  app.get('/app-api/events/lookup', (req, res) => {
    const code = String(req.query.code || '').trim().toUpperCase();
    if (!code || !/^[A-Z0-9]+$/.test(code)) {
      res.status(422).json({ message: 'Format kode akses tidak valid.' });
      return;
    }

    const event = Array.from(events.values()).find((e) => e.accessCode === code) ?? null;
    if (!event) {
      res.json({ event: null, participants: [] });
      return;
    }

    const eventParticipants = getEventParticipants(event.id).map(toPublicParticipant);
    res.json({ event, participants: eventParticipants });
  });

  app.post('/app-api/participant/session/bind', (req, res) => {
    const eventId = String(req.body?.eventId || '');
    const participantId = String(req.body?.participantId || '');
    const event = events.get(eventId);
    const participant = participants.get(participantId);
    if (!event || !participant || participant.eventId !== event.id) {
      res.status(404).json({ message: 'Data kegiatan atau peserta tidak ditemukan.' });
      return;
    }

    const token = req.cookies?.nel_participant_sid || randomToken(24);
    participant.isOnline = true;
    participant.lastSeenAt = new Date().toISOString();

    participantSessions.set(token, {
      uid: token,
      eventId: event.id,
      accessCode: event.accessCode,
      participantId: participant.id,
      status: 'bound',
      updatedAt: new Date().toISOString(),
    });

    upsertLeaderboardEntry(event.id, participant);
    const liveSess = liveSessions.get(event.id);
    if (
      liveSess &&
      liveSess.mode === 'quiz' &&
      liveSess.quizState === 'open' &&
      liveSess.quizSyncImmediate === false
    ) {
      const targetQuizId =
        liveSess.activeQuizId ||
        Array.from(quizzes.values()).find((qz) => qz.eventId === event.id)?.id ||
        '';
      if (targetQuizId) {
        const firstQ = getQuizQuestionsOrdered(event.id, targetQuizId)[0];
        ensureParticipantQuizProgress(event.id, targetQuizId, participant.id, firstQ?.id);
      }
    }
    bumpEventVersion(event.id);
    res.cookie('nel_participant_sid', token, cookieOptions(req));
    res.json({ ok: true, event, participant: toPublicParticipant(participant) });
  });

  app.get('/app-api/participant/session/restore', (req, res) => {
    const token = req.cookies?.nel_participant_sid;
    if (!token) {
      res.json({ restored: null });
      return;
    }
    const ps = participantSessions.get(token);
    if (!ps || ps.status !== 'bound') {
      res.json({ restored: null });
      return;
    }
    const event = events.get(ps.eventId);
    const participant = participants.get(ps.participantId);
    if (!event || !participant) {
      res.json({ restored: null });
      return;
    }
    res.json({
      restored: {
        event,
        participant: toPublicParticipant(participant),
        session: ps,
      },
    });
  });

  app.post('/app-api/participant/session/clear', (req, res) => {
    const token = req.cookies?.nel_participant_sid;
    if (token) {
      const ps = participantSessions.get(token);
      if (ps) {
        const participant = participants.get(ps.participantId);
        if (participant) participant.isOnline = false;
        participantSessions.delete(token);
        bumpEventVersion(ps.eventId);
      }
      res.clearCookie('nel_participant_sid', { path: '/' });
    }
    res.json({ ok: true });
  });

  app.post('/app-api/participant/verify-pin', (req, res) => {
    const participantId = String(req.body?.participantId || '');
    const pin = String(req.body?.pin || '').trim();
    const participant = participants.get(participantId);
    if (!participant || !participant.hasPin || !participant.pinHash) {
      res.json({ valid: false });
      return;
    }
    res.json({ valid: verifySecret(pin, participant.pinHash) });
  });

  app.post('/app-api/participant/presence', (req, res) => {
    const participantId = String(req.body?.participantId || '');
    const isOnline = Boolean(req.body?.isOnline);
    const participant = participants.get(participantId);
    if (participant) {
      const changed = participant.isOnline !== isOnline;
      participant.isOnline = isOnline;
      participant.lastSeenAt = new Date().toISOString();
      if (changed) bumpEventVersion(participant.eventId);
    }
    res.json({ ok: true });
  });

  app.get('/app-api/events/:eventId/room-state', (req, res) => {
    const event = events.get(String(req.params.eventId));
    if (!event) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }

    let participantId = String(req.query.participant_id || '');
    if (!participantId && req.cookies?.nel_participant_sid) {
      const ps = participantSessions.get(req.cookies.nel_participant_sid);
      if (ps && ps.eventId === event.id) {
        participantId = ps.participantId;
      }
    }

    if (participantId) {
      const p = participants.get(participantId);
      if (p && p.eventId === event.id) {
        const wasOffline = !p.isOnline;
        p.isOnline = true;
        p.lastSeenAt = new Date().toISOString();
        if (wasOffline) bumpEventVersion(event.id);
      }
    }

    seedEventDefaults(event.id);
    const currentVersion = getEventVersion(event.id);
    const sinceRaw = req.query.sinceVersion;
    if (sinceRaw !== undefined && Number(sinceRaw) === currentVersion) {
      res.json({
        unchanged: true,
        version: currentVersion,
        serverNowMs: Date.now(),
      });
      return;
    }

    const session = liveSessions.get(event.id)!;
    const eventSlides = getEventSlides(event.id);
    const eventParticipants = getEventParticipants(event.id).map(toPublicParticipant);
    const eventQuizzes = Array.from(quizzes.values()).filter((qz) => qz.eventId === event.id);
    const eventQuestions = Array.from(questions.values())
      .filter((q) => q.eventId === event.id)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map(toPublicQuestion);
    const gameConfig = gameConfigs.get(event.id)!;
    const leaderboard = getEventLeaderboard(event.id);
    const dialogs = Array.from(characterDialogs.values()).filter((d) => d.eventId === event.id);
    const assets = Array.from(audioAssets.values()).filter((a) => a.eventId === event.id);

    const activeQuizId = session.activeQuizId || eventQuizzes[0]?.id || '';
    const myQuizProgress =
      participantId && activeQuizId
        ? participantQuizProgress.get(getQuizProgressKey(event.id, activeQuizId, participantId)) ?? null
        : null;

    const myGameResults = participantId
      ? Array.from(gameResults.values()).filter(
          (gr) => gr.eventId === event.id && gr.participantId === participantId
        )
      : [];
    const myQuizAnswers = participantId
      ? Array.from(quizAnswers.values())
          .filter((qa) => qa.eventId === event.id && qa.participantId === participantId)
          .map((qa) => {
            const q = questions.get(qa.questionId);
            return {
              ...qa,
              correctAnswer: q?.correctAnswer,
              explanation: q?.explanation,
            };
          })
      : [];

    res.json({
      version: currentVersion,
      serverNowMs: Date.now(),
      event,
      session,
      slides: eventSlides,
      participants: eventParticipants,
      quizzes: eventQuizzes,
      questions: eventQuestions,
      gameConfig,
      leaderboard,
      dialogs,
      audioAssets: assets,
      myGameResults,
      myQuizAnswers,
      myQuizProgress,
    });
  });

  app.post('/app-api/participant/quiz/enter', (req, res) => {
    const eventId = String(req.body?.eventId || '');
    const participantId = String(req.body?.participantId || '');
    const quizIdRaw = String(req.body?.quizId || '');
    const questionId = req.body?.questionId ? String(req.body.questionId) : undefined;

    const event = events.get(eventId);
    const participant = participants.get(participantId);
    if (!event || !participant || participant.eventId !== event.id) {
      res.status(404).json({ message: 'Data kegiatan atau peserta tidak ditemukan.' });
      return;
    }

    const liveSession = liveSessions.get(event.id);
    if (!liveSession || liveSession.quizState !== 'open') {
      res.status(409).json({ message: 'Kuis sedang tidak dalam status berjalan.' });
      return;
    }

    const activeQuizId =
      quizIdRaw ||
      liveSession.activeQuizId ||
      Array.from(quizzes.values()).find((qz) => qz.eventId === event.id)?.id ||
      '';
    if (!activeQuizId) {
      res.status(404).json({ message: 'Paket kuis aktif tidak ditemukan.' });
      return;
    }

    const orderedQuestions = getQuizQuestionsOrdered(event.id, activeQuizId);
    const resolvedQuestionId = questionId || orderedQuestions[0]?.id;
    const progress = ensureParticipantQuizProgress(
      event.id,
      activeQuizId,
      participant.id,
      resolvedQuestionId
    );

    res.json({
      ok: true,
      progress,
      serverNowMs: Date.now(),
    });
  });

  app.post('/app-api/participant/quiz/submit', (req, res) => {
    const eventId = String(req.body?.eventId || '');
    const questionId = String(req.body?.questionId || '');
    const participantId = String(req.body?.participantId || '');
    const answer = String(req.body?.answer || '');

    const event = events.get(eventId);
    const participant = participants.get(participantId);
    const question = questions.get(questionId);
    if (!event || !participant || participant.eventId !== event.id || !question || question.eventId !== event.id) {
      res.status(404).json({ message: 'Data soal atau peserta tidak ditemukan.' });
      return;
    }

    const existing = Array.from(quizAnswers.values()).find(
      (qa) => qa.questionId === question.id && qa.participantId === participant.id
    );
    if (existing) {
      res.json({
        answerId: existing.id,
        isCorrect: existing.isCorrect,
        basePoints: existing.basePoints,
        speedBonus: existing.speedBonus,
        totalPoints: existing.totalPoints,
        responseMs: existing.responseMs,
        alreadyAnswered: true,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation,
      });
      return;
    }

    const liveSession = liveSessions.get(event.id);
    if (!liveSession || liveSession.quizState !== 'open') {
      const pausedMsg =
        liveSession?.quizState === 'paused'
          ? 'Kuis sedang dihentikan sementara oleh pemateri.'
          : 'Waktu kuis untuk soal ini sedang tidak dibuka.';
      res.status(409).json({ message: pausedMsg });
      return;
    }

    if (liveSession.activeQuizId && liveSession.activeQuizId !== question.quizId) {
      res.status(409).json({ message: 'Soal ini bukan bagian dari paket kuis yang sedang aktif.' });
      return;
    }

    const nowMs = Date.now();
    const quiz = quizzes.get(question.quizId);
    const durationMode: QuizDurationMode =
      liveSession.quizDurationMode || quiz?.durationMode || 'per_question';
    const syncImmediate = liveSession.quizSyncImmediate !== false;
    const progress = ensureParticipantQuizProgress(
      event.id,
      question.quizId,
      participant.id,
      question.id
    );
    const orderedQuizQuestions = getQuizQuestionsOrdered(event.id, question.quizId);
    const isFirstQuestion = orderedQuizQuestions[0]?.id === question.id;

    let effectiveDurationSeconds = question.durationSeconds;
    let startedAtMs = nowMs;

    if (durationMode === 'per_session') {
      effectiveDurationSeconds = Math.max(
        10,
        Number(liveSession.quizSessionDurationSeconds || quiz?.sessionDurationSeconds || 180)
      );
      startedAtMs = syncImmediate
        ? liveSession.quizStartedAtMs || nowMs
        : progress.sessionStartedAtMs;
    } else {
      effectiveDurationSeconds = question.durationSeconds;
      if (isFirstQuestion && syncImmediate) {
        startedAtMs = liveSession.quizStartedAtMs || nowMs;
      } else {
        startedAtMs =
          progress.questionStartedAtMs[question.id] ?? progress.sessionStartedAtMs ?? nowMs;
      }
    }

    const responseMs = Math.max(250, Math.min(7200000, nowMs - startedAtMs));

    const grade = gradeQuizSubmission({
      questionType: question.type,
      submittedAnswer: answer,
      correctAnswer: question.correctAnswer,
      basePoints: question.basePoints,
      maxSpeedBonus: question.maxSpeedBonus,
      speedFormula: question.speedFormula,
      durationSeconds: effectiveDurationSeconds,
      responseMs,
    });

    const sig = signPayload({
      eventId: event.id,
      questionId: question.id,
      participantId: participant.id,
      totalPoints: grade.totalPoints,
      responseMs,
    });

    const answerId = nextId();
    const newAnswer: QuizAnswer = {
      id: answerId,
      eventId: event.id,
      quizId: question.quizId,
      questionId: question.id,
      participantId: participant.id,
      participantName: participant.fullName,
      answer,
      isCorrect: grade.isCorrect,
      basePoints: grade.basePoints,
      speedBonus: grade.speedBonus,
      totalPoints: grade.totalPoints,
      responseMs,
      verificationSig: sig,
      submittedAt: new Date().toISOString(),
    };
    quizAnswers.set(answerId, newAnswer);

    const entry = upsertLeaderboardEntry(event.id, participant);
    entry.quizPoints += grade.totalPoints;
    entry.speedBonusTotal += grade.speedBonus;
    entry.totalPoints = entry.quizPoints + entry.gamePoints;
    entry.updatedAt = new Date().toISOString();
    bumpEventVersion(event.id);

    res.json({
      answerId,
      isCorrect: grade.isCorrect,
      basePoints: grade.basePoints,
      speedBonus: grade.speedBonus,
      totalPoints: grade.totalPoints,
      responseMs,
      alreadyAnswered: false,
      correctAnswer: question.correctAnswer,
      explanation: question.explanation,
    });
  });

  app.post('/app-api/participant/game/submit', (req, res) => {
    const eventId = String(req.body?.eventId || '');
    const levelId = String(req.body?.levelId || '');
    const participantId = String(req.body?.participantId || '');
    const blocks = Array.isArray(req.body?.blocks) ? (req.body.blocks as CommandBlock[]) : [];
    const elapsedMs = Math.max(200, Math.min(600000, Number(req.body?.elapsedMs || 15000)));

    const event = events.get(eventId);
    const participant = participants.get(participantId);
    if (!event || !participant || participant.eventId !== event.id) {
      res.status(404).json({ message: 'Data kegiatan atau peserta tidak ditemukan.' });
      return;
    }

    const liveSession = liveSessions.get(event.id);
    if (liveSession && liveSession.gameState === 'closed') {
      res.status(409).json({ message: 'Sesi Coding Game saat ini sedang ditutup oleh pemateri.' });
      return;
    }

    seedEventDefaults(event.id);
    const config = gameConfigs.get(event.id)!;
    if (!config.enabledLevels.includes(levelId)) {
      res.status(403).json({ message: 'Level ini tidak diaktifkan pada kegiatan ini.' });
      return;
    }

    const existing = Array.from(gameResults.values()).find(
      (gr) => gr.eventId === event.id && gr.levelId === levelId && gr.participantId === participant.id
    );
    if (existing) {
      res.json({
        resultId: existing.id,
        pointsAwarded: existing.pointsAwarded,
        stars: existing.stars,
        blocksUsed: existing.blocksUsed,
        stepsExecuted: existing.stepsExecuted,
        alreadyCompleted: true,
      });
      return;
    }

    const level = CODING_LEVELS.find((l) => l.id === levelId);
    if (!level) {
      res.status(422).json({ message: 'Level Coding Game tidak ditemukan.' });
      return;
    }

    const sim = simulateCodingProgram(
      level,
      blocks,
      config.baseLevelPoints,
      config.efficiencyBonus,
      elapsedMs
    );

    if (!sim.success) {
      res.status(422).json({
        message: 'Susunan blok belum berhasil menyelesaikan level ini.',
        simulation: sim,
      });
      return;
    }

    const sig = signPayload({
      eventId: event.id,
      levelId,
      participantId: participant.id,
      pointsAwarded: sim.pointsAwarded,
      stars: sim.stars,
    });

    const resultId = nextId();
    const record: GameResult = {
      id: resultId,
      eventId: event.id,
      levelId,
      participantId: participant.id,
      participantName: participant.fullName,
      blocksUsed: sim.blocksUsed,
      stepsExecuted: sim.stepsExecuted,
      elapsedMs,
      stars: sim.stars,
      pointsAwarded: sim.pointsAwarded,
      verificationSig: sig,
      completedAt: new Date().toISOString(),
    };
    gameResults.set(resultId, record);

    const entry = upsertLeaderboardEntry(event.id, participant);
    entry.gamePoints += sim.pointsAwarded;
    entry.totalPoints = entry.quizPoints + entry.gamePoints;
    entry.updatedAt = new Date().toISOString();
    bumpEventVersion(event.id);

    res.json({
      resultId,
      pointsAwarded: sim.pointsAwarded,
      stars: sim.stars,
      blocksUsed: sim.blocksUsed,
      stepsExecuted: sim.stepsExecuted,
      alreadyCompleted: false,
    });
  });

  app.get('/app-api/presentation/capabilities', (_req, res) => {
    res.json({
      libreofficeAvailable: false,
      phpZipAvailable: true,
      chunkedUpload: true,
      recommendedChunkBytes: 512 * 1024,
    });
  });

  // -------------------------------------------------------------------------
  // Staff Storage, PPTX & Quiz Seal Endpoints
  // -------------------------------------------------------------------------
  app.post('/app-api/storage/upload', requireStaff, upload.single('file'), (req, res) => {
    const file = req.file;
    const rawPath = String(req.body?.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!file || !rawPath || rawPath.includes('..') || rawPath.startsWith('.chunks')) {
      res.status(422).json({ message: 'Berkas atau path penyimpanan tidak valid.' });
      return;
    }

    const dest = path.resolve(STORAGE_PUBLIC_ROOT, rawPath);
    if (!dest.startsWith(STORAGE_PUBLIC_ROOT + path.sep)) {
      res.status(422).json({ message: 'Path penyimpanan tidak valid.' });
      return;
    }

    const uploadId = String(req.body?.uploadId || '').trim();
    if (uploadId) {
      if (!/^[a-zA-Z0-9_-]{8,80}$/.test(uploadId)) {
        res.status(422).json({ message: 'ID sesi unggahan bertahap tidak valid.' });
        return;
      }
      const chunkIndex = Number(req.body?.chunkIndex);
      const totalChunks = Number(req.body?.totalChunks);
      if (
        !Number.isInteger(chunkIndex) ||
        !Number.isInteger(totalChunks) ||
        totalChunks < 1 ||
        totalChunks > 500 ||
        chunkIndex < 0 ||
        chunkIndex >= totalChunks
      ) {
        res.status(422).json({ message: 'Metadata potongan unggahan tidak valid.' });
        return;
      }

      const chunkDir = path.resolve(STORAGE_TMP_CHUNKS_ROOT, uploadId);
      if (!chunkDir.startsWith(STORAGE_TMP_CHUNKS_ROOT + path.sep)) {
        res.status(422).json({ message: 'Direktori potongan unggahan tidak valid.' });
        return;
      }
      fs.mkdirSync(chunkDir, { recursive: true });
      const partName = `part_${String(chunkIndex).padStart(5, '0')}.bin`;
      fs.writeFileSync(path.join(chunkDir, partName), file.buffer);

      if (chunkIndex < totalChunks - 1) {
        res.json({
          partial: true,
          chunkIndex,
          totalChunks,
        });
        return;
      }

      const partBuffers: Buffer[] = [];
      for (let i = 0; i < totalChunks; i += 1) {
        const p = path.join(chunkDir, `part_${String(i).padStart(5, '0')}.bin`);
        if (!fs.existsSync(p)) {
          res.status(422).json({ message: `Potongan berkas ke-${i + 1} tidak ditemukan di server.` });
          return;
        }
        partBuffers.push(fs.readFileSync(p));
      }

      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, Buffer.concat(partBuffers));
      fs.rmSync(chunkDir, { recursive: true, force: true });

      res.json({
        downloadUrl: `/storage/${rawPath}`,
        storagePath: rawPath,
      });
      return;
    }

    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, file.buffer);

    res.json({
      downloadUrl: `/storage/${rawPath}`,
      storagePath: rawPath,
    });
  });

  app.post('/app-api/storage/delete', requireStaff, (req, res) => {
    const rawPath = String(req.body?.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (rawPath && !rawPath.includes('..')) {
      const target = path.resolve(STORAGE_PUBLIC_ROOT, rawPath);
      if (target.startsWith(STORAGE_PUBLIC_ROOT + path.sep) && fs.existsSync(target)) {
        fs.rmSync(target, { force: true });
      }
    }
    res.json({ ok: true });
  });

  app.post('/app-api/presentation/convert-pptx', requireStaff, upload.single('file'), async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(422).json({ error: 'Berkas .pptx wajib diunggah.' });
      return;
    }

    try {
      const zip = await JSZip.loadAsync(file.buffer);
      const slideEntries: Array<{ num: number; name: string }> = [];
      zip.forEach((relativePath) => {
        const match = relativePath.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
        if (match) {
          slideEntries.push({ num: Number(match[1]), name: relativePath });
        }
      });
      slideEntries.sort((a, b) => a.num - b.num);

      const parsedSlides: Array<{
        slideNumber: number;
        title: string;
        bullets: string[];
        bodyText: string;
        bgColor: string;
        textColor: string;
      }> = [];

      for (let idx = 0; idx < slideEntries.length; idx += 1) {
        const entry = slideEntries[idx];
        const xml = (await zip.file(entry.name)?.async('text')) || '';
        const texts: string[] = [];
        const pRegex = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
        let pMatch: RegExpExecArray | null;
        while ((pMatch = pRegex.exec(xml)) !== null) {
          const pInner = pMatch[1];
          const tRegex = /<a:t[^>]*>([\s\S]*?)<\/a:t>/g;
          let tMatch: RegExpExecArray | null;
          let line = '';
          while ((tMatch = tRegex.exec(pInner)) !== null) {
            line += tMatch[1];
          }
          const clean = line
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .trim();
          if (clean) texts.push(clean);
        }

        const pageNum = idx + 1;
        const title = (texts[0] || `Slide ${pageNum}`).slice(0, 140);
        const bullets = texts.slice(1, 11);
        parsedSlides.push({
          slideNumber: pageNum,
          title,
          bullets,
          bodyText: bullets.join('\n'),
          bgColor: '#1E1B4B',
          textColor: '#FFFFFF',
        });
      }

      res.json({
        engine: 'xml_svg_fallback',
        slides: parsedSlides,
      });
    } catch {
      res.status(422).json({ error: 'Gagal membuka arsip .pptx di server.' });
    }
  });

  app.post('/app-api/quiz/seal', requireStaff, (req, res) => {
    const eventId = String(req.body?.eventId || '');
    const quizId = String(req.body?.quizId || '');
    const questionId = String(req.body?.questionId || '');
    const countdown = Math.max(0, Math.min(15, Number(req.body?.countdownSeconds ?? 3)));

    const event = events.get(eventId);
    if (!event) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }

    if (questionId) {
      const q = questions.get(questionId);
      if (!q || q.eventId !== eventId) {
        res.status(404).json({ message: 'Soal tidak ditemukan.' });
        return;
      }
    } else if (quizId) {
      const qz = quizzes.get(quizId);
      if (!qz || qz.eventId !== eventId) {
        res.status(404).json({ message: 'Paket kuis tidak ditemukan.' });
        return;
      }
    }

    res.json({
      challengeToken: randomToken(12),
      startedAtMs: Date.now() + countdown * 1000,
      quizId: quizId || undefined,
      questionId: questionId || undefined,
    });
  });

  // -------------------------------------------------------------------------
  // Admin Account Management
  // -------------------------------------------------------------------------
  app.get('/app-api/admin/admins', requireStaff, (req, res) => {
    const current = getAuthSession(req)!;
    if (current.role !== 'super_admin') {
      res.status(403).json({ message: 'Hanya Super Admin yang dapat mengelola akun admin.' });
      return;
    }
    const admins = Array.from(users.values())
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .map((u) => ({
        uid: u.uid,
        email: u.email,
        displayName: u.displayName,
        role: u.role,
        createdAt: u.createdAt,
      }));
    res.json({ admins });
  });

  app.post('/app-api/admin/admins', requireStaff, (req, res) => {
    const current = getAuthSession(req)!;
    if (current.role !== 'super_admin') {
      res.status(403).json({ message: 'Hanya Super Admin yang dapat mengelola akun admin.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const displayName = String(req.body?.displayName || '').trim();
    const role = String(req.body?.role || 'admin') as AdminRole;
    const password = String(req.body?.password || '');
    if (!email || !displayName || !['super_admin', 'admin', 'presenter'].includes(role)) {
      res.status(422).json({ message: 'Data akun admin tidak valid.' });
      return;
    }

    let user = Array.from(users.values()).find((u) => u.email.toLowerCase() === email);
    if (user) {
      user.displayName = displayName;
      user.role = role;
      if (password) user.passwordHash = hashSecret(password);
    } else {
      const uid = nextId();
      user = {
        uid,
        email,
        displayName,
        role,
        passwordHash: hashSecret(password || 'Nusantara2026!'),
        createdAt: new Date().toISOString(),
      };
      users.set(uid, user);
    }

    res.json({
      ok: true,
      admin: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
      },
    });
  });

  app.delete('/app-api/admin/admins/:uid', requireStaff, (req, res) => {
    const current = getAuthSession(req)!;
    if (current.role !== 'super_admin') {
      res.status(403).json({ message: 'Hanya Super Admin yang dapat menghapus akun admin.' });
      return;
    }
    const targetUid = String(req.params.uid);
    if (targetUid === current.uid) {
      res.status(422).json({ message: 'Akun Super Admin yang sedang aktif tidak dapat dihapus.' });
      return;
    }
    users.delete(targetUid);
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Admin Event CRUD & Bundle
  // -------------------------------------------------------------------------
  app.get('/app-api/admin/events', requireStaff, (req, res) => {
    const sinceRaw = req.query.sinceVersion;
    if (sinceRaw !== undefined && Number(sinceRaw) === globalEventsVersion) {
      res.json({ unchanged: true, version: globalEventsVersion });
      return;
    }
    const user = getAuthSession(req)!;
    let list = Array.from(events.values()).sort((a, b) => Number(b.id) - Number(a.id));
    if (user.role === 'admin') {
      list = list.filter((e) => e.ownerUid === user.uid);
    }
    res.json({ version: globalEventsVersion, events: list });
  });

  app.post('/app-api/admin/events', requireStaff, (req, res) => {
    const user = getAuthSession(req)!;
    const title = String(req.body?.title || '').trim();
    const accessCode = String(req.body?.accessCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const eventDate = String(req.body?.eventDate || new Date().toISOString().slice(0, 10));

    if (title.length < 3 || accessCode.length < 4) {
      res.status(422).json({ message: 'Judul kegiatan dan kode akses minimal 4 karakter wajib diisi.' });
      return;
    }
    const duplicateCode = Array.from(events.values()).some((e) => e.accessCode === accessCode);
    if (duplicateCode) {
      res.status(422).json({ message: `Kode akses ${accessCode} sudah digunakan oleh kegiatan lain.` });
      return;
    }

    const id = nextId();
    const nowIso = new Date().toISOString();
    const event: TrainingEvent = {
      id,
      title,
      description: String(req.body?.description ?? '').trim(),
      eventDate,
      accessCode,
      status: (req.body?.status as TrainingEvent['status']) || 'active',
      requirePin: Boolean(req.body?.requirePin),
      ownerUid: user.uid,
      participantCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    events.set(id, event);
    seedEventDefaults(id);
    bumpGlobalEventsVersion();
    bumpEventVersion(id);

    res.json({ id, event });
  });

  app.post('/app-api/admin/events/seed-sample', requireStaff, (req, res) => {
    const user = getAuthSession(req)!;
    const nowIso = new Date().toISOString();
    const code = `GTK${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const eventId = nextId();

    const event: TrainingEvent = {
      id: eventId,
      title: 'Workshop Pembelajaran Digital & Gamifikasi',
      description: 'Kegiatan pelatihan contoh lengkap dengan materi slide, peserta, kuis cepat, dan coding game.',
      eventDate: nowIso.slice(0, 10),
      accessCode: code,
      status: 'active',
      requirePin: false,
      ownerUid: user.uid,
      participantCount: 3,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    events.set(eventId, event);
    seedEventDefaults(eventId);

    const sampleParts = [
      { participantCode: 'P001', fullName: 'Rina Kartika', institution: 'SMP Negeri 1 Nusantara', city: 'Bandung', province: 'Jawa Barat', groupName: 'Kelompok A' },
      { participantCode: 'P002', fullName: 'Bagus Santoso', institution: 'SMA Negeri 2 Harapan', city: 'Surabaya', province: 'Jawa Timur', groupName: 'Kelompok A' },
      { participantCode: 'P003', fullName: 'Siti Aminah', institution: 'SD Negeri 5 Pelita', city: 'Yogyakarta', province: 'DI Yogyakarta', groupName: 'Kelompok B' },
    ];
    for (const sp of sampleParts) {
      const pid = nextId();
      participants.set(pid, {
        ...sp,
        id: pid,
        eventId,
        hasPin: false,
        isOnline: false,
        createdAt: nowIso,
      });
    }

    const s1Id = nextId();
    slides.set(s1Id, {
      id: s1Id,
      eventId,
      orderIndex: 0,
      template: 'cover',
      renderMode: 'template',
      moduleTitle: 'Materi 1: Pedagogi Digital',
      title: 'Selamat Datang di Pelatihan Guru Digital',
      subtitle: 'Integrasi Presentasi, Kuis Cepat, dan Gamifikasi Kelas',
      bodyText: 'Siapkan perangkat Anda dan ikuti setiap sesi secara aktif.',
      imageUrl: '/images/hero_training_stage_1796018505563.jpg',
      bgColor: '#1E1B4B',
      textColor: '#FFFFFF',
      hostDialog: 'Halo, Bapak dan Ibu Guru! Mari kita mulai sesi pelatihan interaktif hari ini.',
      hostSpeaker: 'A',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const s2Id = nextId();
    slides.set(s2Id, {
      id: s2Id,
      eventId,
      orderIndex: 1,
      template: 'image_explain',
      renderMode: 'template',
      moduleTitle: 'Materi 1: Pedagogi Digital',
      title: 'Pembelajaran Kolaboratif di Era Digital',
      subtitle: 'Mengubah Kelas Pasif Menjadi Arena Eksplorasi',
      bodyText: 'Gunakan umpan balik instan untuk membantu memahami capaian belajar peserta.',
      imageUrl: '/images/slide_digital_pedagogy_1796018506127.jpg',
      bgColor: '#FFFFFF',
      textColor: '#0F172A',
      hostDialog: 'Perhatikan ilustrasi berikut tentang kolaborasi guru di ruang kelas modern.',
      hostSpeaker: 'B',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const qzId = nextId();
    quizzes.set(qzId, {
      id: qzId,
      eventId,
      title: 'Kuis Cepat Pedagogi & Komputasi',
      description: 'Evaluasi singkat pemahaman materi.',
      speedFormula: 'linear',
      durationMode: 'per_question',
      sessionDurationSeconds: 180,
      createdAt: nowIso,
    });

    const qqId = nextId();
    questions.set(qqId, {
      id: qqId,
      eventId,
      quizId: qzId,
      orderIndex: 0,
      type: 'multiple_choice',
      prompt: 'Apa manfaat utama penggunaan blok perulangan (LOOP) dalam Coding Game?',
      options: [
        'Mengurangi jumlah blok perintah agar program lebih efisien',
        'Menambah panjang baris kode tanpa batas',
        'Mengganti warna papan permainan',
        'Menghapus seluruh rintangan di papan',
      ],
      durationSeconds: 25,
      basePoints: 100,
      maxSpeedBonus: 50,
      speedFormula: 'linear',
      correctAnswer: 'Mengurangi jumlah blok perintah agar program lebih efisien',
      explanation: 'Blok LOOP memungkinkan serangkaian instruksi dijalankan berulang kali dengan jumlah blok yang minimal.',
      createdAt: nowIso,
    });

    const sess = liveSessions.get(eventId)!;
    sess.mode = 'presentation';
    sess.sessionStatus = 'live';
    sess.activeSlideId = s1Id;
    sess.activeSlideIndex = 0;
    sess.activeQuizId = qzId;
    sess.activeQuestionId = qqId;
    bumpGlobalEventsVersion();
    bumpEventVersion(eventId);

    res.json({ id: eventId });
  });

  app.put('/app-api/admin/events/:eventId', requireStaff, (req, res) => {
    const event = events.get(String(req.params.eventId));
    if (!event) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }

    const body = req.body as Partial<TrainingEvent>;
    if (body.title !== undefined) event.title = String(body.title).trim();
    if (body.description !== undefined) event.description = String(body.description || '').trim();
    if (body.eventDate !== undefined) event.eventDate = String(body.eventDate);
    if (body.status !== undefined) event.status = body.status;
    if (body.requirePin !== undefined) event.requirePin = Boolean(body.requirePin);
    event.updatedAt = new Date().toISOString();
    bumpGlobalEventsVersion();
    bumpEventVersion(event.id);

    res.json({ ok: true, event });
  });

  app.post('/app-api/admin/events/:eventId/duplicate', requireStaff, (req, res) => {
    const user = getAuthSession(req)!;
    const source = events.get(String(req.params.eventId));
    if (!source) {
      res.status(404).json({ message: 'Kegiatan sumber tidak ditemukan.' });
      return;
    }

    const suffix = crypto.randomBytes(2).toString('hex').slice(0, 3).toUpperCase();
    const newCode = `${source.accessCode.slice(0, 12)}${suffix}`;
    const newId = nextId();
    const nowIso = new Date().toISOString();

    const copy: TrainingEvent = {
      id: newId,
      title: `${source.title} (Salinan)`,
      description: source.description,
      eventDate: source.eventDate,
      accessCode: newCode,
      status: 'draft',
      requirePin: source.requirePin,
      ownerUid: user.uid,
      participantCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    events.set(newId, copy);
    seedEventDefaults(newId);
    bumpGlobalEventsVersion();
    bumpEventVersion(newId);

    res.json({ id: newId, event: copy });
  });

  app.delete('/app-api/admin/events/:eventId', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    events.delete(eventId);
    liveSessions.delete(eventId);
    gameConfigs.delete(eventId);
    seededEvents.delete(eventId);
    eventVersions.delete(eventId);
    bumpGlobalEventsVersion();
    for (const [k, v] of participants) if (v.eventId === eventId) participants.delete(k);
    for (const [k, v] of slides) if (v.eventId === eventId) slides.delete(k);
    for (const [k, v] of decks) if (v.eventId === eventId) decks.delete(k);
    for (const [k, v] of quizzes) if (v.eventId === eventId) quizzes.delete(k);
    for (const [k, v] of questions) if (v.eventId === eventId) questions.delete(k);
    for (const [k, v] of quizAnswers) if (v.eventId === eventId) quizAnswers.delete(k);
    for (const [k, v] of gameResults) if (v.eventId === eventId) gameResults.delete(k);
    for (const [k, v] of leaderboardEntries) if (v.eventId === eventId) leaderboardEntries.delete(k);
    for (const [k, v] of characterDialogs) if (v.eventId === eventId) characterDialogs.delete(k);
    for (const [k, v] of audioAssets) if (v.eventId === eventId) audioAssets.delete(k);
    res.json({ ok: true });
  });

  app.get('/app-api/admin/events/:eventId/bundle', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    const event = events.get(eventId);
    if (!event) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }

    seedEventDefaults(eventId);
    const currentVersion = getEventVersion(eventId);
    const sinceRaw = req.query.sinceVersion;
    if (sinceRaw !== undefined && Number(sinceRaw) === currentVersion) {
      res.json({ unchanged: true, version: currentVersion });
      return;
    }

    const eventQuestions = Array.from(questions.values())
      .filter((q) => q.eventId === eventId)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    const questionKeys: Record<string, QuizQuestionKey> = {};
    for (const qq of eventQuestions) {
      questionKeys[qq.id] = {
        eventId,
        questionId: qq.id,
        correctAnswer: qq.correctAnswer,
        explanation: qq.explanation,
        updatedAt: qq.createdAt,
      };
    }

    res.json({
      version: currentVersion,
      participants: getEventParticipants(eventId).map(toPublicParticipant),
      session: liveSessions.get(eventId)!,
      slides: getEventSlides(eventId),
      decks: Array.from(decks.values()).filter((d) => d.eventId === eventId),
      quizzes: Array.from(quizzes.values()).filter((q) => q.eventId === eventId),
      questions: eventQuestions.map(toPublicQuestion),
      questionKeys,
      quizAnswers: Array.from(quizAnswers.values()).filter((qa) => qa.eventId === eventId),
      gameConfig: gameConfigs.get(eventId)!,
      gameResults: Array.from(gameResults.values()).filter((gr) => gr.eventId === eventId),
      leaderboard: getEventLeaderboard(eventId),
      dialogs: Array.from(characterDialogs.values()).filter((d) => d.eventId === eventId),
      audioAssets: Array.from(audioAssets.values()).filter((a) => a.eventId === eventId),
    });
  });

  // -------------------------------------------------------------------------
  // Admin Participants
  // -------------------------------------------------------------------------
  app.post('/app-api/admin/events/:eventId/participants/batch', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    const event = events.get(eventId);
    if (!event) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }

    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const existingByCode = new Map<string, StoredParticipant>();
    for (const p of participants.values()) {
      if (p.eventId === eventId) {
        existingByCode.set(p.participantCode, p);
      }
    }

    let count = 0;
    let baseCount = existingByCode.size;
    const nowIso = new Date().toISOString();

    for (const row of rows) {
      const fullName = String(row?.fullName || '').trim();
      if (!fullName) continue;
      let code = String(row?.participantCode || '').trim();
      if (!code) {
        baseCount += 1;
        code = `P${String(baseCount).padStart(3, '0')}_${crypto.randomBytes(2).toString('hex').slice(0, 3)}`;
      }
      const pin = String(row?.pin || '').trim();

      const existing = existingByCode.get(code);
      if (existing) {
        existing.fullName = fullName;
        existing.institution = String(row?.institution || '-').trim() || '-';
        existing.city = String(row?.city || '').trim();
        existing.province = String(row?.province || '').trim();
        existing.groupName = String(row?.groupName || '').trim();
        existing.hasPin = Boolean(pin);
        existing.pinHash = pin ? hashSecret(pin) : null;
      } else {
        const pid = nextId();
        const created: StoredParticipant = {
          id: pid,
          eventId,
          participantCode: code,
          fullName,
          institution: String(row?.institution || '-').trim() || '-',
          city: String(row?.city || '').trim(),
          province: String(row?.province || '').trim(),
          groupName: String(row?.groupName || '').trim(),
          hasPin: Boolean(pin),
          pinHash: pin ? hashSecret(pin) : null,
          isOnline: false,
          createdAt: nowIso,
        };
        participants.set(pid, created);
        existingByCode.set(code, created);
      }
      count += 1;
    }

    refreshEventParticipantCount(eventId);
    bumpEventVersion(eventId);
    bumpGlobalEventsVersion();
    res.json({ ok: true, imported: count });
  });

  app.put('/app-api/admin/participants/:participantId', requireStaff, (req, res) => {
    const participant = participants.get(String(req.params.participantId));
    if (!participant) {
      res.status(404).json({ message: 'Peserta tidak ditemukan.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    if (body.fullName !== undefined) participant.fullName = String(body.fullName).trim();
    if (body.institution !== undefined) participant.institution = String(body.institution || '-').trim() || '-';
    if (body.city !== undefined) participant.city = String(body.city || '').trim();
    if (body.province !== undefined) participant.province = String(body.province || '').trim();
    if (body.groupName !== undefined) participant.groupName = String(body.groupName || '').trim();
    if (body.participantCode !== undefined) participant.participantCode = String(body.participantCode).trim();
    if (body.pin && String(body.pin).trim()) {
      participant.hasPin = true;
      participant.pinHash = hashSecret(String(body.pin).trim());
    } else if (body.hasPin === false) {
      participant.hasPin = false;
      participant.pinHash = null;
    }

    bumpEventVersion(participant.eventId);
    res.json({ ok: true, participant: toPublicParticipant(participant) });
  });

  app.delete('/app-api/admin/participants/:participantId', requireStaff, (req, res) => {
    const pid = String(req.params.participantId);
    const participant = participants.get(pid);
    if (participant) {
      participants.delete(pid);
      refreshEventParticipantCount(participant.eventId);
      bumpEventVersion(participant.eventId);
      bumpGlobalEventsVersion();
    }
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Live Session, Slides, Decks
  // -------------------------------------------------------------------------
  app.post('/app-api/admin/events/:eventId/live-session', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    if (!events.has(eventId)) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }
    seedEventDefaults(eventId);
    const current = liveSessions.get(eventId)!;
    const patch = req.body as Partial<LiveSession> & { restartQuiz?: boolean };

    const next: LiveSession = {
      ...current,
      ...patch,
      eventId,
      updatedAt: new Date().toISOString(),
    };

    const targetQuizId = next.activeQuizId || current.activeQuizId || '';
    if (patch.quizState === 'open') {
      const isResumingFromPause =
        current.quizState === 'paused' &&
        typeof current.quizPausedAtMs === 'number' &&
        !patch.restartQuiz &&
        (!patch.activeQuizId || patch.activeQuizId === current.activeQuizId);

      if (isResumingFromPause) {
        const pausedDelta = Math.max(0, Date.now() - (current.quizPausedAtMs || Date.now()));
        if (current.quizStartedAtMs) {
          next.quizStartedAtMs = current.quizStartedAtMs + pausedDelta;
        }
        if (targetQuizId) {
          shiftQuizProgressTimestamps(eventId, targetQuizId, pausedDelta);
        }
        next.quizPausedAtMs = undefined;
      } else if (!patch.quizStartedAtMs || current.quizState === 'closed' || current.quizState === 'idle' || patch.restartQuiz) {
        const syncImmediate = next.quizSyncImmediate !== false;
        next.quizStartedAtMs =
          patch.quizStartedAtMs ?? Date.now() + (syncImmediate ? 3000 : 0);
        next.quizChallengeToken = patch.quizChallengeToken || randomToken(12);
        next.quizPausedAtMs = undefined;
        if (targetQuizId && (current.quizState === 'idle' || current.quizState === 'closed' || patch.restartQuiz)) {
          clearQuizProgressForQuiz(eventId, targetQuizId);
        }
      }
    } else if (patch.quizState === 'paused') {
      if (current.quizState === 'open') {
        next.quizPausedAtMs = Date.now();
      }
    } else if (patch.quizState === 'closed' || patch.quizState === 'idle') {
      next.quizPausedAtMs = undefined;
    }

    delete (next as { restartQuiz?: boolean }).restartQuiz;
    liveSessions.set(eventId, next);
    bumpEventVersion(eventId);
    res.json({ ok: true, session: next });
  });

  app.post('/app-api/admin/events/:eventId/slides', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    if (!events.has(eventId)) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }
    const body = req.body as Partial<PresentationSlide> & { id?: string };
    const nowIso = new Date().toISOString();

    if (body.id && slides.has(String(body.id))) {
      const existing = slides.get(String(body.id))!;
      const updated: PresentationSlide = {
        ...existing,
        ...body,
        id: existing.id,
        eventId,
        updatedAt: nowIso,
      };
      slides.set(existing.id, updated);
      bumpEventVersion(eventId);
      res.json({ id: existing.id, slide: updated });
      return;
    }

    const slideId = nextId();
    const slide: PresentationSlide = {
      id: slideId,
      eventId,
      orderIndex: typeof body.orderIndex === 'number' ? body.orderIndex : getEventSlides(eventId).length,
      template: body.template || 'main',
      renderMode: body.renderMode || 'template',
      title: String(body.title || 'Slide Materi').trim() || 'Slide Materi',
      subtitle: body.subtitle || '',
      bodyText: body.bodyText || '',
      imageUrl: body.imageUrl || undefined,
      thumbnailUrl: body.thumbnailUrl || body.imageUrl || undefined,
      videoUrl: body.videoUrl || undefined,
      bgColor: body.bgColor || '#1E1B4B',
      textColor: body.textColor || '#FFFFFF',
      moduleTitle: body.moduleTitle || '',
      presenterNotes: body.presenterNotes || '',
      hostDialog: body.hostDialog || '',
      hostSpeaker: body.hostSpeaker || 'A',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    slides.set(slideId, slide);

    const sess = liveSessions.get(eventId);
    if (sess && !sess.activeSlideId) {
      sess.activeSlideId = slideId;
      sess.activeSlideIndex = 0;
    }
    bumpEventVersion(eventId);

    res.json({ id: slideId, slide });
  });

  app.post('/app-api/admin/events/:eventId/slides/reorder', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds.map(String) : [];
    orderedIds.forEach((id: string, idx: number) => {
      const s = slides.get(id);
      if (s && s.eventId === eventId) {
        s.orderIndex = idx;
      }
    });
    bumpEventVersion(eventId);
    res.json({ ok: true });
  });

  app.delete('/app-api/admin/slides/:slideId', requireStaff, (req, res) => {
    const slideId = String(req.params.slideId);
    const s = slides.get(slideId);
    if (s) {
      const eventId = s.eventId;
      slides.delete(slideId);
      getEventSlides(eventId).forEach((rem, idx) => {
        rem.orderIndex = idx;
      });
      bumpEventVersion(eventId);
    }
    res.json({ ok: true });
  });

  app.post('/app-api/admin/events/:eventId/decks', requireStaff, (req, res) => {
    const user = getAuthSession(req)!;
    const eventId = String(req.params.eventId);
    if (!events.has(eventId)) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }

    const body = req.body as {
      deckTitle: string;
      fileName: string;
      fileType: 'pdf' | 'pptx';
      fileSizeBytes: number;
      originalFileUrl: string;
      storagePath: string;
      conversionEngine: PresentationDeck['conversionEngine'];
      pages: Array<{
        pageNumber?: number;
        title?: string;
        bodyText?: string;
        bgColor?: string;
        aspectRatio?: number;
        imageUrl?: string;
        thumbnailUrl?: string;
        renderAsTemplate?: boolean;
      }>;
      publishLiveNow?: boolean;
      replaceExisting?: boolean;
    };

    const nowIso = new Date().toISOString();
    if (body.replaceExisting) {
      for (const [k, d] of decks) if (d.eventId === eventId) decks.delete(k);
      for (const [k, s] of slides) if (s.eventId === eventId) slides.delete(k);
    }

    const deckId = nextId();
    decks.set(deckId, {
      id: deckId,
      eventId,
      title: String(body.deckTitle || 'Presentasi').trim(),
      fileName: String(body.fileName || 'deck.pdf'),
      fileType: body.fileType || 'pdf',
      fileSizeBytes: Number(body.fileSizeBytes || 0),
      originalFileUrl: String(body.originalFileUrl || ''),
      storagePath: String(body.storagePath || ''),
      conversionEngine: body.conversionEngine || 'pdfjs',
      pageCount: body.pages?.length || 0,
      published: true,
      uploadedByUid: user.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const existingSlides = getEventSlides(eventId);
    const startOrder = existingSlides.length > 0 ? existingSlides[existingSlides.length - 1].orderIndex + 1 : 0;
    let firstSlideId: string | null = null;

    (body.pages || []).forEach((p, idx) => {
      const sid = nextId();
      if (!firstSlideId) firstSlideId = sid;
      slides.set(sid, {
        id: sid,
        eventId,
        sourceDeckId: deckId,
        orderIndex: startOrder + idx,
        template: p.renderAsTemplate ? (idx === 0 ? 'cover' : 'main') : 'image_explain',
        renderMode: p.renderAsTemplate ? 'template' : 'image_slide',
        title: String(p.title || `Slide ${idx + 1}`).trim() || `Slide ${idx + 1}`,
        bodyText: String(p.bodyText || ''),
        imageUrl: p.imageUrl || undefined,
        thumbnailUrl: p.thumbnailUrl || p.imageUrl || undefined,
        bgColor: p.bgColor || '#1E1B4B',
        textColor: '#FFFFFF',
        moduleTitle: String(body.deckTitle || '').trim(),
        pageNumber: p.pageNumber ?? idx + 1,
        aspectRatio: p.aspectRatio ?? 1.777,
        attachmentLabel: `Unduh File Asli (${String(body.fileType || 'PDF').toUpperCase()})`,
        attachmentUrl: body.originalFileUrl,
        hostSpeaker: 'A',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    });

    if (firstSlideId && body.publishLiveNow) {
      seedEventDefaults(eventId);
      const sess = liveSessions.get(eventId)!;
      sess.mode = 'presentation';
      sess.sessionStatus = 'live';
      sess.activeSlideId = firstSlideId;
      sess.activeSlideIndex = startOrder;
      sess.musicTrack = 'presentation';
      sess.updatedAt = nowIso;
    }

    bumpEventVersion(eventId);
    res.json({ deckId, firstSlideId });
  });

  app.post('/app-api/admin/events/:eventId/decks/starter', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    if (!events.has(eventId)) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }

    const existing = getEventSlides(eventId);
    const startOrder = existing.length > 0 ? existing[existing.length - 1].orderIndex + 1 : 0;
    const nowIso = new Date().toISOString();
    const starter: Array<Partial<PresentationSlide>> = [
      {
        template: 'cover',
        moduleTitle: 'Materi 1: Pembukaan',
        title: 'Selamat Datang di Pelatihan Guru Interaktif',
        subtitle: 'Integrasi Presentasi, Kuis Cepat, dan Gamifikasi Kelas',
        bodyText: 'Siapkan perangkat Anda dan ikuti setiap sesi dengan aktif.',
        imageUrl: '/images/hero_training_stage_1796018505563.jpg',
        bgColor: '#1E1B4B',
        textColor: '#FFFFFF',
      },
      {
        template: 'image_explain',
        moduleTitle: 'Materi 1: Pembukaan',
        title: 'Kolaborasi Digital di Ruang Kelas',
        subtitle: 'Umpan Balik Cepat untuk Pemahaman Lebih Baik',
        bodyText: 'Setiap pertanyaan kuis dan tantangan coding game langsung memetakan kemajuan belajar peserta.',
        imageUrl: '/images/slide_digital_pedagogy_1796018506127.jpg',
        bgColor: '#FFFFFF',
        textColor: '#0F172A',
      },
      {
        template: 'main',
        moduleTitle: 'Materi 2: Berpikir Komputasional',
        title: 'Logika Blok Perintah & Efisiensi LOOP',
        subtitle: 'Merancang Langkah Terstruktur',
        bodyText: 'Susun urutan perintah Maju, Belok, dan Ulangi (LOOP) untuk menyelesaikan tantangan dengan jumlah blok minimal.',
        imageUrl: '/images/slide_coding_logic_1796018505629.jpg',
        bgColor: '#F8FAFC',
        textColor: '#0F172A',
      },
    ];

    let firstSlideId: string | null = null;
    starter.forEach((row, i) => {
      const sid = nextId();
      if (!firstSlideId) firstSlideId = sid;
      slides.set(sid, {
        id: sid,
        eventId,
        orderIndex: startOrder + i,
        template: row.template || 'main',
        renderMode: 'template',
        moduleTitle: row.moduleTitle,
        title: row.title || 'Slide',
        subtitle: row.subtitle,
        bodyText: row.bodyText || '',
        imageUrl: row.imageUrl,
        bgColor: row.bgColor || '#1E1B4B',
        textColor: row.textColor || '#FFFFFF',
        hostSpeaker: i % 2 === 0 ? 'A' : 'B',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    });

    bumpEventVersion(eventId);
    res.json({ ok: true, firstSlideId });
  });

  app.delete('/app-api/admin/decks/:deckId', requireStaff, (req, res) => {
    const deckId = String(req.params.deckId);
    const existingDeck = decks.get(deckId);
    decks.delete(deckId);
    for (const [k, s] of slides) {
      if (s.sourceDeckId === deckId) slides.delete(k);
    }
    if (existingDeck) bumpEventVersion(existingDeck.eventId);
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Quizzes, Questions, Coding Game, Leaderboard, Dialogs, Audio
  // -------------------------------------------------------------------------
  app.post('/app-api/admin/events/:eventId/quizzes', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    if (!events.has(eventId)) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }
    const id = nextId();
    const durationMode: QuizDurationMode =
      req.body?.durationMode === 'per_session' ? 'per_session' : 'per_question';
    const sessionDurationSeconds = Math.max(
      10,
      Math.min(7200, Number(req.body?.sessionDurationSeconds || 300))
    );
    const quiz: QuizSet = {
      id,
      eventId,
      title: String(req.body?.title || 'Kuis Baru').trim(),
      description: String(req.body?.description || '').trim(),
      speedFormula: req.body?.speedFormula || 'linear',
      durationMode,
      sessionDurationSeconds,
      createdAt: new Date().toISOString(),
    };
    quizzes.set(id, quiz);
    bumpEventVersion(eventId);
    res.json({ id, quiz });
  });

  app.put('/app-api/admin/quizzes/:quizId', requireStaff, (req, res) => {
    const quizId = String(req.params.quizId);
    const existing = quizzes.get(quizId);
    if (!existing) {
      res.status(404).json({ message: 'Paket kuis tidak ditemukan.' });
      return;
    }
    if (req.body?.title !== undefined) {
      const nextTitle = String(req.body.title).trim();
      if (nextTitle.length >= 2) existing.title = nextTitle;
    }
    if (req.body?.speedFormula !== undefined) {
      existing.speedFormula = req.body.speedFormula;
    }
    if (req.body?.durationMode !== undefined) {
      existing.durationMode =
        req.body.durationMode === 'per_session' ? 'per_session' : 'per_question';
    }
    if (req.body?.sessionDurationSeconds !== undefined) {
      existing.sessionDurationSeconds = Math.max(
        10,
        Math.min(7200, Number(req.body.sessionDurationSeconds || 300))
      );
    }

    const sess = liveSessions.get(existing.eventId);
    if (sess && sess.activeQuizId === existing.id && sess.quizState !== 'open') {
      sess.quizDurationMode = existing.durationMode;
      sess.quizSessionDurationSeconds = existing.sessionDurationSeconds;
      sess.updatedAt = new Date().toISOString();
    }

    bumpEventVersion(existing.eventId);
    res.json({ ok: true, quiz: existing });
  });

  app.post('/app-api/admin/events/:eventId/questions', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    if (!events.has(eventId)) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }

    const body = req.body as Partial<StoredQuestion>;
    const quizId = String(body.quizId || '');
    const quiz = quizzes.get(quizId);
    if (!quiz || quiz.eventId !== eventId) {
      res.status(404).json({ message: 'Set kuis tidak ditemukan.' });
      return;
    }

    const existingId = body.id ? String(body.id) : null;
    if (existingId && questions.has(existingId)) {
      const existing = questions.get(existingId)!;
      const nextType = body.type || existing.type;
      const nextOptions = Array.isArray(body.options)
        ? body.options.map((opt) => String(opt).trim()).filter(Boolean)
        : existing.options;
      const updated: StoredQuestion = {
        ...existing,
        id: existing.id,
        eventId,
        quizId,
        orderIndex: typeof body.orderIndex === 'number' ? body.orderIndex : existing.orderIndex,
        type: nextType,
        prompt: body.prompt !== undefined ? String(body.prompt).trim() : existing.prompt,
        options: nextType === 'short_answer' ? [] : nextType === 'true_false' ? ['Benar', 'Salah'] : nextOptions,
        imageUrl: body.imageUrl ? String(body.imageUrl).trim() : undefined,
        durationSeconds: body.durationSeconds !== undefined ? Number(body.durationSeconds) : existing.durationSeconds,
        basePoints: body.basePoints !== undefined ? Number(body.basePoints) : existing.basePoints,
        maxSpeedBonus: body.maxSpeedBonus !== undefined ? Number(body.maxSpeedBonus) : existing.maxSpeedBonus,
        speedFormula: body.speedFormula || existing.speedFormula,
        correctAnswer: String(body.correctAnswer ?? existing.correctAnswer).trim(),
        explanation: String(body.explanation ?? existing.explanation).trim(),
      };
      questions.set(existing.id, updated);
      bumpEventVersion(eventId);
      res.json({ id: existing.id, question: toPublicQuestion(updated) });
      return;
    }

    const qId = nextId();
    const quizQuestionCount = Array.from(questions.values()).filter((q) => q.quizId === quizId).length;
    const qq: StoredQuestion = {
      id: qId,
      eventId,
      quizId,
      orderIndex: typeof body.orderIndex === 'number' ? body.orderIndex : quizQuestionCount,
      type: body.type || 'multiple_choice',
      prompt: String(body.prompt || '').trim(),
      options: Array.isArray(body.options) ? body.options : [],
      imageUrl: body.imageUrl || undefined,
      durationSeconds: Number(body.durationSeconds || 25),
      basePoints: Number(body.basePoints || 100),
      maxSpeedBonus: Number(body.maxSpeedBonus || 50),
      speedFormula: body.speedFormula || quiz.speedFormula || 'linear',
      correctAnswer: String(body.correctAnswer || '').trim(),
      explanation: String(body.explanation || '').trim(),
      createdAt: new Date().toISOString(),
    };
    questions.set(qId, qq);
    bumpEventVersion(eventId);
    res.json({ id: qId, question: toPublicQuestion(qq) });
  });

  app.delete('/app-api/admin/questions/:questionId', requireStaff, (req, res) => {
    const qId = String(req.params.questionId);
    const existing = questions.get(qId);
    questions.delete(qId);
    if (existing) bumpEventVersion(existing.eventId);
    res.json({ ok: true });
  });

  app.post('/app-api/admin/events/:eventId/coding-game', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    if (!events.has(eventId)) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }
    const cfg: CodingGameConfig = {
      id: eventId,
      eventId,
      enabledLevels: Array.isArray(req.body?.enabledLevels)
        ? req.body.enabledLevels
        : ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'],
      baseLevelPoints: Number(req.body?.baseLevelPoints ?? 150),
      efficiencyBonus: Number(req.body?.efficiencyBonus ?? 50),
      updatedAt: new Date().toISOString(),
    };
    gameConfigs.set(eventId, cfg);
    bumpEventVersion(eventId);
    res.json({ ok: true, gameConfig: cfg });
  });

  app.post('/app-api/admin/events/:eventId/quiz/restart', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    if (!events.has(eventId)) {
      res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
      return;
    }
    seedEventDefaults(eventId);
    const current = liveSessions.get(eventId)!;
    const body = (req.body || {}) as {
      quizId?: string;
      syncImmediate?: boolean;
      durationMode?: QuizDurationMode;
      sessionDurationSeconds?: number;
    };

    const eventQuizzes = Array.from(quizzes.values()).filter((qz) => qz.eventId === eventId);
    const targetQuizId = String(body.quizId || current.activeQuizId || eventQuizzes[0]?.id || '');
    const orderedQuestions = getQuizQuestionsOrdered(eventId, targetQuizId || undefined);
    const questionIdSet = new Set(orderedQuestions.map((q) => q.id));

    for (const [k, ans] of quizAnswers) {
      if (
        ans.eventId === eventId &&
        (!targetQuizId || ans.quizId === targetQuizId || questionIdSet.has(ans.questionId))
      ) {
        quizAnswers.delete(k);
      }
    }

    if (targetQuizId) {
      clearQuizProgressForQuiz(eventId, targetQuizId);
    } else {
      for (const [k, p] of participantQuizProgress) {
        if (p.eventId === eventId) participantQuizProgress.delete(k);
      }
    }

    const remainingTotals = new Map<string, { quizPoints: number; speedBonusTotal: number }>();
    for (const ans of quizAnswers.values()) {
      if (ans.eventId !== eventId) continue;
      const cur = remainingTotals.get(ans.participantId) || { quizPoints: 0, speedBonusTotal: 0 };
      cur.quizPoints += ans.totalPoints;
      cur.speedBonusTotal += ans.speedBonus;
      remainingTotals.set(ans.participantId, cur);
    }

    for (const entry of leaderboardEntries.values()) {
      if (entry.eventId !== eventId) continue;
      const agg = remainingTotals.get(entry.participantId) || { quizPoints: 0, speedBonusTotal: 0 };
      entry.quizPoints = agg.quizPoints;
      entry.speedBonusTotal = agg.speedBonusTotal;
      entry.totalPoints = entry.quizPoints + entry.gamePoints;
      entry.updatedAt = new Date().toISOString();
    }

    const targetQuiz = targetQuizId ? quizzes.get(targetQuizId) : undefined;
    const syncImmediate =
      typeof body.syncImmediate === 'boolean'
        ? body.syncImmediate
        : current.quizSyncImmediate !== false;
    const durationMode: QuizDurationMode =
      (body.durationMode || current.quizDurationMode || targetQuiz?.durationMode) === 'per_session'
        ? 'per_session'
        : 'per_question';
    const sessionDurationSeconds = Math.max(
      10,
      Math.min(
        7200,
        Math.round(
          Number(
            body.sessionDurationSeconds ??
              current.quizSessionDurationSeconds ??
              targetQuiz?.sessionDurationSeconds ??
              180
          ) || 180
        )
      )
    );
    const nowMs = Date.now();

    const next: LiveSession = {
      ...current,
      eventId,
      mode: 'quiz',
      sessionStatus: 'live',
      activeQuizId: targetQuizId || undefined,
      activeQuestionId: orderedQuestions[0]?.id,
      quizState: 'open',
      quizStartedAtMs: nowMs + (syncImmediate ? 3000 : 0),
      quizPausedAtMs: undefined,
      quizChallengeToken: randomToken(12),
      quizSyncImmediate: syncImmediate,
      quizDurationMode: durationMode,
      quizSessionDurationSeconds: sessionDurationSeconds,
      musicTrack: 'quiz',
      hostSpeaker: 'both',
      hostExpression: 'encouraging',
      hostDialogText: syncImmediate
        ? 'Kuis dimulai ulang! Semua peserta dipersilakan menjawab kembali dari soal pertama!'
        : 'Kuis dimulai ulang! Masuk ruang kuis untuk menjawab kembali dari soal pertama!',
      updatedAt: new Date().toISOString(),
    };

    liveSessions.set(eventId, next);
    bumpEventVersion(eventId);
    res.json({ ok: true, session: next });
  });

  app.post('/app-api/admin/events/:eventId/leaderboard/reset', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    for (const [k, v] of quizAnswers) if (v.eventId === eventId) quizAnswers.delete(k);
    for (const [k, v] of gameResults) if (v.eventId === eventId) gameResults.delete(k);
    for (const [k, v] of participantQuizProgress) if (v.eventId === eventId) participantQuizProgress.delete(k);
    for (const entry of leaderboardEntries.values()) {
      if (entry.eventId === eventId) {
        entry.quizPoints = 0;
        entry.speedBonusTotal = 0;
        entry.gamePoints = 0;
        entry.totalPoints = 0;
        entry.previousRank = undefined;
      }
    }
    bumpEventVersion(eventId);
    res.json({ ok: true });
  });

  app.post('/app-api/admin/events/:eventId/dialogs', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    const cue = String(req.body?.cue || '') as DialogCue;
    const hostALine = String(req.body?.hostALine || '').trim();
    const hostBLine = String(req.body?.hostBLine || '').trim();
    const nowIso = new Date().toISOString();

    let existing = Array.from(characterDialogs.values()).find(
      (d) => d.eventId === eventId && d.cue === cue
    );
    if (existing) {
      existing.hostALine = hostALine;
      existing.hostBLine = hostBLine;
      existing.updatedAt = nowIso;
    } else {
      const id = nextId();
      existing = { id, eventId, cue, hostALine, hostBLine, updatedAt: nowIso };
      characterDialogs.set(id, existing);
    }
    bumpEventVersion(eventId);
    res.json({ ok: true, dialog: existing });
  });

  app.post('/app-api/admin/events/:eventId/audio', requireStaff, (req, res) => {
    const eventId = String(req.params.eventId);
    const slot = String(req.body?.slot || '') as AudioSlot;
    const title = String(req.body?.title || '').trim();
    const sourceType = (req.body?.sourceType || 'synth') as AudioAsset['sourceType'];
    const audioUrl = sourceType === 'synth' ? '' : String(req.body?.audioUrl || '').trim();
    const storagePath = sourceType === 'upload' ? String(req.body?.storagePath || '').trim() : '';
    const volume = Number(req.body?.volume ?? 0.25);
    const enabled = Boolean(req.body?.enabled ?? true);
    const nowIso = new Date().toISOString();

    let existing = Array.from(audioAssets.values()).find(
      (a) => a.eventId === eventId && a.slot === slot
    );
    if (existing) {
      existing.title = title;
      existing.sourceType = sourceType;
      existing.audioUrl = audioUrl;
      existing.storagePath = storagePath;
      existing.volume = volume;
      existing.enabled = enabled;
      existing.updatedAt = nowIso;
    } else {
      const id = nextId();
      existing = {
        id,
        eventId,
        slot,
        title,
        sourceType,
        audioUrl,
        storagePath,
        volume,
        enabled,
        updatedAt: nowIso,
      };
      audioAssets.set(id, existing);
    }
    bumpEventVersion(eventId);
    res.json({ ok: true, audioAsset: existing });
  });

  // -------------------------------------------------------------------------
  // Vite Dev Middleware vs Static Production Build
  // -------------------------------------------------------------------------
  if (process.env.NODE_ENV === 'production' && fs.existsSync(DIST_ROOT)) {
    app.use(express.static(DIST_ROOT));
    if (fs.existsSync(PUBLIC_ROOT)) {
      app.use(express.static(PUBLIC_ROOT));
    }
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(DIST_ROOT, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      if (!req.path.startsWith('/node_modules/.vite/')) {
        delete req.headers['if-none-match'];
        delete req.headers['if-modified-since'];
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });
    app.use(vite.middlewares);
  }

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ message: 'Ukuran berkas melebihi batas maksimal 50 MB di server.' });
        return;
      }
      res.status(400).json({ message: `Gagal membaca berkas unggahan: ${err.message}` });
      return;
    }
    next(err);
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NusantaraEdu Live server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
