import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  isModuleStale: boolean;
  message: string;
}

const MODULE_RELOAD_GUARD_KEY = 'nel_module_reload_at';

function isStaleModuleMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('does not provide an export named') ||
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('chunkloaderror')
  );
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, isModuleStale: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Terjadi gangguan pada aplikasi.';
    const isModuleStale = isStaleModuleMessage(readable);
    if (isModuleStale) {
      readable =
        'Tampilan aplikasi di browser masih menggunakan modul versi sebelumnya. Muat ulang halaman untuk menyinkronkan dengan versi server terbaru.';
      return { hasError: true, isModuleStale: true, message: readable };
    }
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed && parsed.error) {
        readable = `Akses database ditolak (${parsed.path || 'sistem'}): ${parsed.error}`;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, isModuleStale: false, message: readable };
  }

  componentDidCatch(error: Error) {
    if (typeof window === 'undefined' || !isStaleModuleMessage(error.message || '')) {
      return;
    }
    try {
      const lastReload = Number(window.sessionStorage.getItem(MODULE_RELOAD_GUARD_KEY) || '0');
      if (!lastReload || Date.now() - lastReload > 15000) {
        window.sessionStorage.setItem(MODULE_RELOAD_GUARD_KEY, String(Date.now()));
        window.location.reload();
      }
    } catch {
      // Fall back to visible reload button
    }
  }

  private handleReload = () => {
    try {
      window.sessionStorage.removeItem(MODULE_RELOAD_GUARD_KEY);
    } catch {
      // Ignore storage restrictions
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 mb-2">
              {this.state.isModuleStale
                ? 'Pembaruan Versi Aplikasi Tersedia'
                : 'Terjadi Kendala Koneksi atau Izin Data'}
            </h1>
            <p className="text-sm text-slate-600 mb-6 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
