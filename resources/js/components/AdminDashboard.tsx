import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bot,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileText,
  Gamepad2,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Music,
  Presentation,
  Radio,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { loginAdminWithLaravel, logoutLaravel, type User } from '../lib/firebase';
import { useFeedback } from './ui/FeedbackProvider';
import type {
  AdminRole,
  AppSettings,
  AudioAsset,
  CharacterDialog,
  CodingGameConfig,
  LeaderboardEntry,
  LiveSession,
  Participant,
  PresentationDeck,
  PresentationSlide,
  QuizAnswer,
  QuizQuestion,
  QuizQuestionKey,
  QuizSet,
  TrainingEvent,
} from '../shared/types';
import { ADMIN_ROLE_LABELS } from '../shared/adminAuth';
import {
  bootstrapAdminSession,
  ensureEventCodeIndexes,
  subscribeAdminEvents,
  subscribeAdminQuestionKeys,
  subscribeAudioAssets,
  subscribeCharacterDialogs,
  subscribeCodingGameConfig,
  subscribeLeaderboard,
  subscribeParticipants,
  subscribePresentationDecks,
  subscribeQuestionAnswers,
  subscribeQuestions,
  subscribeQuizzes,
  subscribeSession,
  subscribeSlides,
} from '../lib/firestoreService';

const AdminOverview = lazy(() =>
  import('./admin/AdminOverview').then((m) => ({ default: m.AdminOverview }))
);
const AdminEvents = lazy(() =>
  import('./admin/AdminEvents').then((m) => ({ default: m.AdminEvents }))
);
const AdminParticipants = lazy(() =>
  import('./admin/AdminParticipants').then((m) => ({ default: m.AdminParticipants }))
);
const AdminPresentations = lazy(() =>
  import('./admin/AdminPresentations').then((m) => ({ default: m.AdminPresentations }))
);
const AdminQuizzes = lazy(() =>
  import('./admin/AdminQuizzes').then((m) => ({ default: m.AdminQuizzes }))
);
const AdminCodingGame = lazy(() =>
  import('./admin/AdminCodingGame').then((m) => ({ default: m.AdminCodingGame }))
);
const AdminVirtualHosts = lazy(() =>
  import('./admin/AdminVirtualHosts').then((m) => ({ default: m.AdminVirtualHosts }))
);
const AdminAudio = lazy(() =>
  import('./admin/AdminAudio').then((m) => ({ default: m.AdminAudio }))
);
const AdminLiveControl = lazy(() =>
  import('./admin/AdminLiveControl').then((m) => ({ default: m.AdminLiveControl }))
);
const AdminReports = lazy(() =>
  import('./admin/AdminReports').then((m) => ({ default: m.AdminReports }))
);
const AdminSettings = lazy(() =>
  import('./admin/AdminSettings').then((m) => ({ default: m.AdminSettings }))
);
const LeaderboardView = lazy(() =>
  import('./LeaderboardView').then((m) => ({ default: m.LeaderboardView }))
);

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  appSettings: AppSettings;
  onBackToPortal: () => void;
}

const MENU_GROUPS = [
  {
    label: 'Utama',
    items: [
      { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'live', label: 'Pusat Kendali Live', icon: Radio },
      { id: 'events', label: 'Manajemen Kegiatan', icon: Calendar },
    ],
  },
  {
    label: 'Konten & Aktivitas',
    items: [
      { id: 'participants', label: 'Database Peserta', icon: Users },
      { id: 'presentations', label: 'Materi Presentasi', icon: Presentation },
      { id: 'quizzes', label: 'Manajemen Kuis', icon: HelpCircle },
      { id: 'game', label: 'Coding Game', icon: Gamepad2 },
      { id: 'hosts', label: 'Karakter Virtual', icon: Bot },
      { id: 'audio', label: 'Audio & Backsound', icon: Music },
    ],
  },
  {
    label: 'Evaluasi & Sistem',
    items: [
      { id: 'leaderboard', label: 'Live Leaderboard', icon: Trophy },
      { id: 'reports', label: 'Laporan & Hasil', icon: FileText },
      { id: 'settings', label: 'Pengaturan Aplikasi', icon: Settings },
    ],
  },
] as const;

const SIDEBAR_COLLAPSE_STORAGE_KEY = 'nel_admin_sidebar_collapsed';
const ADMIN_TAB_STORAGE_KEY = 'nel_admin_active_tab';
const ADMIN_EVENT_STORAGE_KEY = 'nel_admin_selected_event';
const ADMIN_PRES_MODE_STORAGE_KEY = 'nel_admin_pres_mode';

const VALID_ADMIN_TABS = new Set<string>(
  MENU_GROUPS.flatMap((group) => group.items.map((item) => item.id))
);

function getInitialAdminTab(): string {
  try {
    const saved = window.sessionStorage.getItem(ADMIN_TAB_STORAGE_KEY);
    if (saved && VALID_ADMIN_TABS.has(saved)) return saved;
  } catch {
    // Ignore storage restrictions
  }
  return 'overview';
}

function getInitialPresViewMode(): 'editor' | 'presenter' {
  try {
    const saved = window.sessionStorage.getItem(ADMIN_PRES_MODE_STORAGE_KEY);
    if (saved === 'presenter') return 'presenter';
  } catch {
    // Ignore storage restrictions
  }
  return 'editor';
}

function getInitialSelectedEventId(): string | null {
  try {
    return window.sessionStorage.getItem(ADMIN_EVENT_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || 'Admin').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AdminDashboard({
  user,
  authReady,
  appSettings,
  onBackToPortal,
}: AdminDashboardProps) {
  const { notifySuccess, notifyError, notifyInfo, confirm } = useFeedback();
  const [activeTab, setActiveTab] = useState<string>(getInitialAdminTab);
  const [presentationViewMode, setPresentationViewMode] = useState<'editor' | 'presenter'>(
    getInitialPresViewMode
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [adminCheckState, setAdminCheckState] = useState<'idle' | 'checking' | 'authorized' | 'denied'>(() =>
    user && !user.isAnonymous && user.role ? 'authorized' : 'idle'
  );
  const [adminRole, setAdminRole] = useState<AdminRole | null>(() =>
    user && !user.isAnonymous ? user.role : null
  );

  const [events, setEvents] = useState<TrainingEvent[]>([]);
  const [eventsLoaded, setEventsLoaded] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(getInitialSelectedEventId);
  const [loadedBundleEventId, setLoadedBundleEventId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [session, setSession] = useState<LiveSession | null>(null);
  const [slides, setSlides] = useState<PresentationSlide[]>([]);
  const [decks, setDecks] = useState<PresentationDeck[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSet[]>([]);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [questionKeys, setQuestionKeys] = useState<Record<string, QuizQuestionKey>>({});
  const [quizAnswers, setQuizAnswers] = useState<QuizAnswer[]>([]);
  const [gameConfig, setGameConfig] = useState<CodingGameConfig | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [dialogs, setDialogs] = useState<CharacterDialog[]>([]);
  const [audioAssets, setAudioAssets] = useState<AudioAsset[]>([]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, activeTab);
    } catch {
      // Ignore storage restrictions
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(ADMIN_PRES_MODE_STORAGE_KEY, presentationViewMode);
    } catch {
      // Ignore storage restrictions
    }
  }, [presentationViewMode]);

  useEffect(() => {
    try {
      if (selectedEventId) {
        window.sessionStorage.setItem(ADMIN_EVENT_STORAGE_KEY, selectedEventId);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [selectedEventId]);

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.isAnonymous) {
      setAdminCheckState('idle');
      setAdminRole(null);
      setEventsLoaded(false);
      setLoadedBundleEventId(null);
      return;
    }
    if (user.role) {
      setAdminRole(user.role);
      setAdminCheckState('authorized');
      return;
    }
    let cancelled = false;
    setAdminCheckState('checking');
    bootstrapAdminSession(user)
      .then((res) => {
        if (cancelled) return;
        if (res.authorized && res.role) {
          setAdminRole(res.role);
          setAdminCheckState('authorized');
        } else {
          setAdminRole(null);
          setAdminCheckState('denied');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAdminRole(null);
          setAdminCheckState('denied');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, user?.isAnonymous, user?.role]);

  useEffect(() => {
    if (!authReady || !user || user.isAnonymous || adminCheckState !== 'authorized') return;
    const unsub = subscribeAdminEvents((list) => {
      const visible =
        adminRole === 'admin' ? list.filter((e) => e.ownerUid === user.uid) : list;
      setEvents(visible);
      setSelectedEventId((cur) =>
        cur && visible.some((e) => e.id === cur) ? cur : visible[0]?.id ?? null
      );
      setEventsLoaded(true);
      if (adminRole === 'super_admin' || adminRole === 'admin') {
        ensureEventCodeIndexes(visible).catch(() => {});
      }
    });
    return unsub;
  }, [authReady, user?.uid, user?.isAnonymous, adminCheckState, adminRole]);

  useEffect(() => {
    if (!authReady || !user || adminCheckState !== 'authorized' || !selectedEventId) return;
    const activeEventId = selectedEventId;
    const unsubs = [
      subscribeParticipants(activeEventId, setParticipants),
      subscribeSession(activeEventId, (sess) => {
        setSession(sess);
        setLoadedBundleEventId(activeEventId);
      }),
      subscribeSlides(activeEventId, setSlides),
      subscribePresentationDecks(activeEventId, setDecks),
      subscribeQuizzes(activeEventId, setQuizzes),
      subscribeQuestions(activeEventId, setQuestions),
      subscribeAdminQuestionKeys(activeEventId, setQuestionKeys),
      subscribeQuestionAnswers(activeEventId, setQuizAnswers),
      subscribeCodingGameConfig(activeEventId, setGameConfig),
      subscribeLeaderboard(activeEventId, setLeaderboard, 250),
      subscribeCharacterDialogs(activeEventId, setDialogs),
      subscribeAudioAssets(activeEventId, setAudioAssets),
    ];
    return () => unsubs.forEach((u) => u());
  }, [authReady, user?.uid, adminCheckState, selectedEventId]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebarOpen]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const handleLaravelLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    try {
      const signedUser = await loginAdminWithLaravel(loginEmail.trim(), loginPassword);
      setLoginPassword('');
      notifySuccess(
        'Login Berhasil',
        `Selamat datang kembali, ${signedUser.displayName || signedUser.email || 'Administrator'}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun administrator.';
      setAuthError(msg);
      notifyError('Gagal Masuk', msg);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogoutClick = async () => {
    const ok = await confirm({
      tone: 'warning',
      title: 'Keluar dari Sesi Admin?',
      message: 'Anda perlu masuk kembali untuk mengakses panel admin dan kendali live.',
      confirmLabel: 'Ya, Keluar',
      cancelLabel: 'Tetap Masuk',
    });
    if (!ok) return;
    await logoutLaravel();
    notifyInfo('Sesi Berakhir', 'Anda telah keluar dari dashboard administrator.');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
        Memeriksa sesi autentikasi admin...
      </div>
    );
  }

  if (!user || user.isAnonymous) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Beranda
          </button>
          <span className="text-sm font-bold text-slate-900">{appSettings.appName}</span>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center mx-auto mb-4">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 text-center">Masuk Dashboard Admin</h1>
            <p className="text-sm text-slate-600 mt-2 text-center">
              Masuk dengan akun administrator atau pemateri untuk mengelola kegiatan, peserta, kuis, dan kendali live.
            </p>

            {authError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 text-left">
                {authError}
              </div>
            )}

            <form onSubmit={handleLaravelLogin} className="mt-6 space-y-4">
              <div>
                <label htmlFor="admin-login-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Administrator / Pemateri
                </label>
                <input
                  id="admin-login-email"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="albarokahdesign13@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>

              <div>
                <label htmlFor="admin-login-password" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kata Sandi
                </label>
                <input
                  id="admin-login-password"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full py-3 px-5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 transition-colors disabled:opacity-50"
              >
                {loggingIn ? 'Memverifikasi...' : 'Masuk Dashboard Admin'}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  if (adminCheckState === 'checking' || adminCheckState === 'idle') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
        Memverifikasi otorisasi akun administrator...
      </div>
    );
  }

  if (adminCheckState === 'denied' || !adminRole) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col overflow-x-hidden">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Beranda
          </button>
          <span className="text-sm font-bold text-slate-900 truncate">{appSettings.appName}</span>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md bg-white border border-rose-200 rounded-2xl p-6 sm:p-8 text-center shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Akses Administrator Dibatasi</h1>
            <p className="text-sm text-slate-600 break-words">
              Akun <span className="font-semibold text-slate-900">{user.email}</span> belum terdaftar sebagai administrator atau pemateri resmi pada sistem ini.
            </p>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs text-slate-600 space-y-1">
              <div>Status Verifikasi Email: {user.emailVerified ? 'Terverifikasi' : 'Belum Terverifikasi'}</div>
              <div className="font-mono-nums break-all">ID Akun: {user.uid}</div>
            </div>
            <p className="text-xs text-slate-500">
              Minta Super Admin menambahkan akun ini pada menu Pengaturan Aplikasi, atau masuk dengan akun Super Admin utama.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2">
              <button
                type="button"
                onClick={onBackToPortal}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Portal Peserta
              </button>
              <button
                type="button"
                onClick={() => void logoutLaravel()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800"
              >
                Ganti Akun Admin
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null;
  const userInitials = getInitials(user.displayName, user.email);
  const isEventDataLoading =
    !eventsLoaded || (selectedEvent !== null && loadedBundleEventId !== selectedEvent.id);
  const needsEventData = activeTab !== 'events' && activeTab !== 'settings';

  return (
    <div className="min-h-screen bg-slate-50 flex overflow-x-clip">
      {/* Mobile & Tablet Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        aria-label="Navigasi Dashboard Admin"
        className={`fixed inset-y-0 left-0 z-50 w-[280px] max-w-[85vw] lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:shrink-0 bg-white border-r border-slate-200 flex flex-col select-none transition-[width,transform] duration-200 ease-out ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[264px]'
        } ${
          sidebarOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Desktop Collapse / Expand Edge Handle */}
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-expanded={!sidebarCollapsed}
          aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          className="hidden lg:inline-flex items-center justify-center w-6 h-6 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-violet-700 hover:border-violet-300 shadow-sm absolute -right-3 top-5 z-40 transition-colors"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>

        {/* Sidebar Brand Header (h-16 aligned seamlessly with top bar) */}
        <div
          className={`h-16 border-b border-slate-200 flex items-center shrink-0 ${
            sidebarCollapsed ? 'px-4 justify-between lg:px-0 lg:justify-center' : 'px-4 justify-between gap-2.5'
          }`}
        >
          <div className={`flex items-center gap-3 min-w-0 ${sidebarCollapsed ? 'lg:justify-center' : ''}`}>
            {appSettings.logoUrl ? (
              <img
                src={appSettings.logoUrl}
                alt={appSettings.appName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-violet-700 text-white font-display font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                NE
              </div>
            )}
            <div className={`min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <div className="text-sm font-bold text-slate-900 truncate leading-tight">
                {appSettings.appName}
              </div>
              <div className="text-[11px] font-medium text-slate-500 truncate leading-tight mt-0.5">
                Panel Admin &amp; Pemateri
              </div>
            </div>
          </div>

          {/* Mobile Drawer Close */}
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Tutup menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav
          className={`flex-1 overflow-y-auto overflow-x-hidden overscroll-contain py-4 space-y-4 ${
            sidebarCollapsed ? 'px-3 lg:px-2 lg:space-y-3' : 'px-3'
          }`}
        >
          {MENU_GROUPS.map((group, groupIndex) => (
            <div key={group.label}>
              <div
                className={`px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 ${
                  sidebarCollapsed ? 'lg:hidden' : ''
                }`}
              >
                {group.label}
              </div>
              {sidebarCollapsed && groupIndex > 0 && (
                <div className="hidden lg:block mx-auto w-7 border-t border-slate-200 mb-2.5" />
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={sidebarCollapsed ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        if (item.id === 'presentations') {
                          setPresentationViewMode('editor');
                        }
                        setActiveTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`group w-full min-h-[44px] lg:min-h-[38px] flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] transition-colors whitespace-nowrap ${
                        sidebarCollapsed
                          ? 'lg:w-11 lg:h-11 lg:min-h-0 lg:mx-auto lg:px-0 lg:justify-center'
                          : ''
                      } ${
                        active
                          ? 'bg-violet-50 text-violet-800 font-semibold ring-1 ring-inset ring-violet-200/80'
                          : 'text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 ${
                          active ? 'text-violet-700' : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                      />
                      <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Docked User Footer */}
        <div
          className={`shrink-0 border-t border-slate-200 bg-slate-50/70 space-y-2.5 ${
            sidebarCollapsed ? 'p-3 lg:px-2 lg:py-3' : 'p-3'
          }`}
        >
          <div
            className={`flex items-center gap-2.5 px-1 ${
              sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
            }`}
          >
            <div
              title={sidebarCollapsed ? `${user.displayName || 'Admin'} (${ADMIN_ROLE_LABELS[adminRole]})` : undefined}
              className="w-9 h-9 rounded-xl bg-violet-100 border border-violet-200/70 text-violet-700 font-bold text-xs flex items-center justify-center shrink-0"
            >
              {userInitials}
            </div>
            <div className={`min-w-0 flex-1 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Admin'}
              </div>
              <div className="text-[11px] text-slate-500 truncate" title={user.email || undefined}>
                {ADMIN_ROLE_LABELS[adminRole]} &middot; {user.email}
              </div>
            </div>
          </div>

          <div
            className={`grid grid-cols-2 gap-2 ${
              sidebarCollapsed ? 'lg:flex lg:flex-col lg:items-center lg:gap-1.5' : ''
            }`}
          >
            <button
              type="button"
              onClick={onBackToPortal}
              title={sidebarCollapsed ? 'Kembali ke Portal' : undefined}
              className={`h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                sidebarCollapsed ? 'lg:w-11 lg:px-0' : ''
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Portal</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogoutClick()}
              aria-label="Keluar akun admin"
              title={sidebarCollapsed ? 'Keluar akun admin' : undefined}
              className={`h-9 px-2.5 rounded-xl border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                sidebarCollapsed ? 'lg:w-11 lg:px-0' : ''
              }`}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0 flex-1 max-w-xs sm:max-w-md">
              <BarChart3 className="w-4 h-4 text-violet-700 shrink-0 hidden sm:block" />
              <label htmlFor="admin-event-switcher" className="sr-only">
                Pilih kegiatan aktif
              </label>
              <select
                id="admin-event-switcher"
                value={selectedEvent?.id ?? ''}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="w-full h-10 text-xs sm:text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-3 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:bg-white truncate"
              >
                {events.length === 0 ? (
                  <option value="">Belum ada kegiatan</option>
                ) : (
                  events.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {evt.title} ({evt.accessCode})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className="h-10 inline-flex items-center gap-1.5 px-3 sm:px-4 rounded-lg bg-violet-700 text-white text-xs sm:text-sm font-semibold hover:bg-violet-800 whitespace-nowrap shrink-0 transition-colors"
          >
            <Radio className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Kendali Live</span>
            <span className="sm:hidden">Live</span>
          </button>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto flex-1 min-w-0">
          {needsEventData && isEventDataLoading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
              Memuat data kegiatan &amp; kendali live...
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
                  Memuat tampilan panel...
                </div>
              }
            >
              {activeTab === 'overview' && (
                <AdminOverview
                  ownerUid={user.uid}
                  adminRole={adminRole}
                  events={events}
                  selectedEvent={selectedEvent}
                  participants={participants}
                  leaderboard={leaderboard}
                  onSelectEvent={setSelectedEventId}
                  onNavigateTab={setActiveTab}
                />
              )}
              {activeTab === 'live' && (
                <AdminLiveControl
                  key={selectedEvent?.id ?? 'no-event'}
                  event={selectedEvent}
                  adminRole={adminRole}
                  currentUserUid={user.uid}
                  session={session}
                  participants={participants}
                  slides={slides}
                  quizzes={quizzes}
                  questions={questions}
                  questionKeys={questionKeys}
                  quizAnswers={quizAnswers}
                  leaderboard={leaderboard}
                  onOpenPresenterMode={() => {
                    setPresentationViewMode('presenter');
                    setActiveTab('presentations');
                  }}
                />
              )}
              {activeTab === 'events' && (
                <AdminEvents
                  ownerUid={user.uid}
                  adminRole={adminRole}
                  events={events}
                  selectedEventId={selectedEventId}
                  onSelectEvent={setSelectedEventId}
                />
              )}
              {activeTab === 'participants' && (
                <AdminParticipants
                  event={selectedEvent}
                  participants={participants}
                  adminRole={adminRole}
                  currentUserUid={user.uid}
                />
              )}
              {activeTab === 'presentations' && (
                <AdminPresentations
                  event={selectedEvent}
                  slides={slides}
                  decks={decks}
                  session={session}
                  participants={participants}
                  appSettings={appSettings}
                  ownerUid={user.uid}
                  adminRole={adminRole}
                  defaultViewMode={presentationViewMode}
                  onViewModeChange={setPresentationViewMode}
                />
              )}
              {activeTab === 'quizzes' && (
                <AdminQuizzes
                  event={selectedEvent}
                  quizzes={quizzes}
                  questions={questions}
                  questionKeys={questionKeys}
                  adminRole={adminRole}
                  currentUserUid={user.uid}
                />
              )}
              {activeTab === 'game' && (
                <AdminCodingGame
                  event={selectedEvent}
                  gameConfig={gameConfig}
                  adminRole={adminRole}
                  currentUserUid={user.uid}
                />
              )}
              {activeTab === 'hosts' && (
                <AdminVirtualHosts
                  event={selectedEvent}
                  appSettings={appSettings}
                  dialogs={dialogs}
                  adminRole={adminRole}
                  currentUserUid={user.uid}
                />
              )}
              {activeTab === 'audio' && (
                <AdminAudio
                  event={selectedEvent}
                  audioAssets={audioAssets}
                  adminRole={adminRole}
                  currentUserUid={user.uid}
                />
              )}
              {activeTab === 'leaderboard' && (
                <LeaderboardView
                  entries={leaderboard}
                  mode={session?.leaderboardMode ?? 'interim'}
                  hideScoresTemporarily={session?.hideScoresTemporarily}
                />
              )}
              {activeTab === 'reports' && (
                <AdminReports
                  event={selectedEvent}
                  participants={participants}
                  leaderboard={leaderboard}
                />
              )}
              {activeTab === 'settings' && (
                <AdminSettings
                  settings={appSettings}
                  adminRole={adminRole}
                  currentUserUid={user.uid}
                />
              )}
            </Suspense>
          )}
        </main>
      </div>
    </div>
  );
}
  