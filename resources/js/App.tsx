import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Gamepad2,
  HelpCircle,
  Presentation,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { subscribeLaravelAuth, type User } from './lib/firebase';
import {
  DEFAULT_APP_SETTINGS,
  subscribeAppSettings,
} from './lib/firestoreService';
import type { AppSettings } from './shared/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeedbackProvider } from './components/ui/FeedbackProvider';
import { VirtualHostsStage } from './components/VirtualHosts';
import { DEMO_EVENT_CODE } from './lib/demoSandbox';
import { sanitizeMediaUrl } from './lib/urlSafety';

const MODULE_RELOAD_GUARD_KEY = 'nel_module_reload_at';

function isStaleModuleImportError(err: unknown): boolean {
  const msg =
    err instanceof Error ? err.message : typeof err === 'string' ? err : String(err ?? '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('does not provide an export named') ||
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('chunkloaderror')
  );
}

function lazyWithAutoReload<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await loader();
    } catch (err) {
      if (typeof window !== 'undefined' && isStaleModuleImportError(err)) {
        try {
          const lastReload = Number(window.sessionStorage.getItem(MODULE_RELOAD_GUARD_KEY) || '0');
          if (!lastReload || Date.now() - lastReload > 15000) {
            window.sessionStorage.setItem(MODULE_RELOAD_GUARD_KEY, String(Date.now()));
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        } catch {
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw err;
    }
  });
}

const ParticipantFlow = lazyWithAutoReload(() =>
  import('./components/ParticipantFlow').then((m) => ({ default: m.ParticipantFlow }))
);
const AdminDashboard = lazyWithAutoReload(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);

type ViewRoute = 'portal' | 'participant' | 'admin';

const ACTIVE_ROUTE_KEY = 'nel_active_route';

function getInitialRouteState(): { route: ViewRoute; initialCode: string } {
  if (typeof window === 'undefined') {
    return { route: 'portal', initialCode: '' };
  }
  const pathname = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);

  if (params.get('autostart') === '1') {
    return { route: 'participant', initialCode: DEMO_EVENT_CODE };
  }
  if (params.get('mode') === 'admin' || pathname.startsWith('/admin')) {
    return { route: 'admin', initialCode: '' };
  }
  if (pathname.startsWith('/join') || pathname.startsWith('/participant')) {
    return { route: 'participant', initialCode: '' };
  }

  try {
    const saved = window.sessionStorage.getItem(ACTIVE_ROUTE_KEY);
    if (saved === 'admin' || saved === 'participant') {
      return { route: saved, initialCode: '' };
    }
  } catch {
    // Ignore storage restrictions
  }
  return { route: 'portal', initialCode: '' };
}

function MainApp() {
  const initialRouteState = getInitialRouteState();
  const [route, setRoute] = useState<ViewRoute>(initialRouteState.route);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [quickCode, setQuickCode] = useState('');
  const [participantInitialCode, setParticipantInitialCode] = useState(
    initialRouteState.initialCode
  );

  useEffect(() => {
    let unsubSettings: (() => void) | null = null;
    const unsubAuth = subscribeLaravelAuth((u) => {
      setUser(u);
      setAuthReady(true);
      if (!unsubSettings) {
        unsubSettings = subscribeAppSettings(setAppSettings);
      }
    });

    try {
      window.sessionStorage.setItem(ACTIVE_ROUTE_KEY, route);
    } catch {
      // Ignore storage restrictions
    }

    const expectedPath =
      route === 'admin' ? '/admin' : route === 'participant' ? '/join' : '/';
    if (
      route !== 'portal' &&
      window.location.pathname.toLowerCase() !== expectedPath &&
      !window.location.pathname.toLowerCase().startsWith('/participant')
    ) {
      window.history.replaceState(null, '', expectedPath);
    }

    return () => {
      unsubAuth();
      unsubSettings?.();
    };
  }, []);

  const navigateTo = (nextRoute: ViewRoute) => {
    setRoute(nextRoute);
    try {
      window.sessionStorage.setItem(ACTIVE_ROUTE_KEY, nextRoute);
    } catch {
      // Ignore storage restrictions
    }
    const targetPath =
      nextRoute === 'admin' ? '/admin' : nextRoute === 'participant' ? '/join' : '/';
    if (window.location.pathname !== targetPath || window.location.search) {
      window.history.replaceState(null, '', targetPath);
    }
  };

  const handleQuickJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setParticipantInitialCode(quickCode.trim().toUpperCase());
    navigateTo('participant');
  };

  if (route === 'participant') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
            Memuat ruang peserta...
          </div>
        }
      >
        <ParticipantFlow
          appSettings={appSettings}
          initialAccessCode={participantInitialCode}
          onBackToPortal={() => {
            setParticipantInitialCode('');
            navigateTo('portal');
          }}
        />
      </Suspense>
    );
  }

  if (route === 'admin') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
            Memuat dashboard admin...
          </div>
        }
      >
        <AdminDashboard
          user={user}
          authReady={authReady}
          appSettings={appSettings}
          onBackToPortal={() => navigateTo('portal')}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col overflow-x-clip">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 sm:gap-8">
          <a
            href="#beranda"
            className="flex items-center gap-2 sm:gap-2.5 text-base sm:text-lg font-extrabold tracking-tight text-slate-900 min-w-0"
          >
            {sanitizeMediaUrl(appSettings.logoUrl) ? (
              <img
                src={sanitizeMediaUrl(appSettings.logoUrl)}
                alt={appSettings.appName}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-lg object-cover shrink-0"
              />
            ) : (
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                style={{ backgroundColor: appSettings.primaryColor || '#6D28D9' }}
              >
                NE
              </span>
            )}
            <span className="truncate">{appSettings.appName}</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#fitur" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Fitur Utama
            </a>
            <a href="#pemandu" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Pemandu Virtual
            </a>
            <button
              type="button"
              onClick={() => {
                setParticipantInitialCode(DEMO_EVENT_CODE);
                navigateTo('participant');
              }}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Simulasi Peserta
            </button>
            <button
              type="button"
              onClick={() => navigateTo('admin')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Panel Pemateri
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('admin')}
              className="px-4 py-2 text-xs font-semibold text-white bg-violet-700 rounded-xl hover:bg-violet-800 transition-colors whitespace-nowrap shrink-0"
            >
              Masuk Admin
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <main id="beranda" className="flex-1 min-w-0">
        {/* Virtual Host Intro Stage */}
        <section id="pemandu" className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 lg:py-14">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Bot className="w-4 h-4 text-violet-700 shrink-0" />
            <span>Pemandu Virtual 2D dengan Suara Bahasa Indonesia (Text-to-Speech)</span>
          </div>
          <VirtualHostsStage
            hostAName={appSettings.hostAName}
            hostBName={appSettings.hostBName}
            speaker="both"
            expression="happy"
            dialogText="Halo, Bapak dan Ibu Guru! Selamat datang di kegiatan pelatihan hari ini."
            secondaryDialogText="Sudah siap belajar, bermain, dan mengumpulkan poin?"
            ttsRate={appSettings.defaultTtsRate ?? 1.0}
          />
        </section>
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-10 sm:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
            <div className="lg:col-span-6 min-w-0 bg-white border border-slate-200 rounded-2xl p-5 sm:p-10 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-violet-700 mb-3">
                  Pelatihan Guru Nasional · Sinkronisasi Real-Time
                </div>
                <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-900 tracking-tight leading-[1.12] text-balance">
                  Platform Pelatihan Interaktif & Gamifikasi Kelas
                </h1>
                <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                  {appSettings.tagline}. Sampaikan materi presentasi sinkron, jalankan kuis dengan bonus kecepatan server-side, mainkan Coding Game blok perintah, dan tampilkan leaderboard secara langsung untuk ratusan peserta.
                </p>

                {/* Participant Quick Join Form */}
                <form onSubmit={handleQuickJoin} className="mt-7 space-y-3">
                  <label
                    htmlFor="portal-event-code"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Gabung Sebagai Peserta Pelatihan
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="portal-event-code"
                      type="text"
                      value={quickCode}
                      onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                      placeholder="Contoh: GTK2026"
                      maxLength={16}
                      className="flex-1 px-4 py-3 rounded-xl border border-slate-300 text-sm font-mono-nums uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-violet-600"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 transition-colors whitespace-nowrap"
                    >
                      Masuk Kegiatan
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </div>

              <div className="mt-7 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setParticipantInitialCode(DEMO_EVENT_CODE);
                    navigateTo('participant');
                  }}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Coba Simulasi Pratinjau ({DEMO_EVENT_CODE}) tanpa kode panitia
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('admin')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-violet-700"
                >
                  <ShieldCheck className="w-4 h-4 text-violet-700" />
                  Dashboard Pemateri / Admin
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 relative min-h-[320px] bg-indigo-950">
              <img
                src="/images/hero_training_stage_1796018505563.jpg"
                alt="Panggung Pelatihan Interaktif Modern"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent flex flex-col justify-end p-7 text-white">
                <div className="text-xs font-medium text-amber-300 mb-1">
                  Skala 220–500 Peserta Aktif Bersamaan
                </div>
                <div className="text-xl font-bold leading-snug">
                  Presentasi, Kuis Cepat, Coding Game, dan Podium Juara dalam Satu Ruang
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Column Feature Strip */}
        <section id="fitur" className="max-w-7xl mx-auto px-4 sm:px-6 pb-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <Presentation className="w-5 h-5 text-violet-700 mb-3" />
              <h2 className="text-sm font-bold text-slate-900">Presentasi Sinkron</h2>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Slide berpindah otomatis di seluruh perangkat peserta saat pemateri menekan tombol lanjut.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <HelpCircle className="w-5 h-5 text-blue-600 mb-3" />
              <h2 className="text-sm font-bold text-slate-900">Kuis Bonus Kecepatan</h2>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Validasi kunci dan timer berbasis server untuk mencegah kecurangan dan menghitung skor instan.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <Gamepad2 className="w-5 h-5 text-emerald-600 mb-3" />
              <h2 className="text-sm font-bold text-slate-900">Coding Game Blok</h2>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                5 level tantangan algoritma visual lengkap dengan blok perulangan LOOP dan validasi efisiensi.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <Trophy className="w-5 h-5 text-amber-500 mb-3" />
              <h2 className="text-sm font-bold text-slate-900">Leaderboard & Laporan</h2>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Podium peringkat real-time untuk proyektor serta ekspor rekap hasil ke Excel, CSV, dan PDF.
              </p>
            </div>
          </div>
        </section>

        
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 text-center sm:text-left">
          <span>
            © 2026 {appSettings.appName} · Platform Pelatihan Interaktif & Gamifikasi Pendidikan
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigateTo('participant')}
              className="hover:text-slate-900"
            >
              Portal Peserta
            </button>
            <button
              type="button"
              onClick={() => navigateTo('admin')}
              className="hover:text-slate-900"
            >
              Dashboard Admin
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FeedbackProvider>
        <MainApp />
      </FeedbackProvider>
    </ErrorBoundary>
  );
}
