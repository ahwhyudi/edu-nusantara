@extends('layouts.app')

@section('title', 'Masuk Admin / Pemateri - ' . ($settings->app_name ?? 'NusantaraEdu Live'))

@section('content')
<div class="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 flex items-center justify-center p-4">
    <div class="w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl space-y-6">
        <div class="flex items-center justify-between">
            <a href="{{ route('portal') }}" class="text-xs font-bold text-indigo-600 hover:underline">← Kembali ke Portal</a>
            <span class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-bold">Staf &amp; Pemateri</span>
        </div>

        <div>
            <h1 class="font-display text-2xl font-bold text-slate-900">Masuk Ruang Kontrol</h1>
            <p class="text-sm text-slate-500 mt-1">Gunakan akun Super Admin, Admin, atau Pemateri lokal Anda.</p>
        </div>

        <form action="{{ route('admin.login.post') }}" method="POST" class="space-y-4">
            @csrf
            <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Email</label>
                <input type="email" name="email" required value="{{ old('email') }}" placeholder="admin@sekolah.sch.id" class="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                @error('email')
                    <p class="mt-1 text-xs text-rose-600 font-semibold">{{ $message }}</p>
                @enderror
            </div>

            <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Kata Sandi</label>
                <input type="password" name="password" required placeholder="••••••••" class="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
            </div>

            <label class="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" name="remember" class="rounded border-slate-300">
                Ingat sesi masuk di browser ini
            </label>

            <button type="submit" class="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm shadow-lg transition cursor-pointer">
                Masuk ke Dashboard
            </button>
        </form>

        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
            <div class="font-bold text-slate-800">Akun Bawaan Seeder Lokal:</div>
            <div>Email: <code class="font-mono text-indigo-700">albarokahdesign13@gmail.com</code></div>
            <div>Sandi: <code class="font-mono text-indigo-700">Nusantara2026!</code></div>
        </div>
    </div>
</div>
@endsection
