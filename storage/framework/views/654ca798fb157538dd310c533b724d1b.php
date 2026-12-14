<?php $__env->startSection('title', 'Masuk Dashboard Admin — ' . ($settings->app_name ?? 'NusantaraEdu Live')); ?>

<?php $__env->startSection('content'); ?>
<div class="min-h-screen bg-slate-50 flex flex-col">
    
    <header class="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
        <a href="<?php echo e(route('portal')); ?>" class="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-violet-700 transition-colors">
            <i data-lucide="arrow-left" class="w-4 h-4"></i>
            Kembali ke Beranda
        </a>
        <span class="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
            <?php echo e($settings->app_name); ?>

        </span>
    </header>

    
    <main class="flex-1 flex items-center justify-center p-6">
        <div class="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
            <div class="w-12 h-12 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center mb-4">
                <i data-lucide="shield-check" class="w-6 h-6"></i>
            </div>
            <h1 class="font-display text-2xl font-bold text-slate-900">Masuk Dashboard Admin</h1>
            <p class="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Khusus Super Admin, Admin Panitia, dan Pemateri untuk mengelola kegiatan pelatihan secara real-time.
            </p>

            <?php if($errors->any()): ?>
                <div class="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                    <?php echo e($errors->first()); ?>

                </div>
            <?php endif; ?>

            <form method="POST" action="<?php echo e(route('admin.login.post')); ?>" class="mt-6 space-y-4">
                <?php echo csrf_field(); ?>
                <div>
                    <label for="email" class="block text-xs font-semibold text-slate-700 mb-1.5">Email Akun</label>
                    <input
                        id="email"
                        type="email"
                        name="email"
                        value="<?php echo e(old('email')); ?>"
                        placeholder="admin@instansi.go.id"
                        autocomplete="email"
                        autofocus
                        required
                        class="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-violet-600"
                    >
                </div>

                <div>
                    <label for="password" class="block text-xs font-semibold text-slate-700 mb-1.5">Kata Sandi</label>
                    <input
                        id="password"
                        type="password"
                        name="password"
                        placeholder="Masukkan kata sandi..."
                        autocomplete="current-password"
                        required
                        class="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-violet-600"
                    >
                </div>

                <label class="flex items-center gap-2 text-xs text-slate-600 select-none">
                    <input type="checkbox" name="remember" value="1" class="rounded border-slate-300 text-violet-700 focus:ring-violet-600">
                    Ingat sesi masuk di perangkat ini
                </label>

                <button
                    type="submit"
                    class="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-800 transition-colors"
                >
                    <i data-lucide="log-in" class="w-4 h-4"></i>
                    Masuk ke Panel Admin
                </button>
            </form>

            <div class="mt-6 pt-5 border-t border-slate-100 rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600">
                <div class="font-semibold text-slate-800 mb-1">Akun Bawaan Seeder Lokal:</div>
                <div class="font-mono-nums text-[11px] text-slate-700 break-all">Email: albarokahdesign13@gmail.com</div>
                <div class="font-mono-nums text-[11px] text-slate-700">Sandi: Nusantara2026!</div>
            </div>
        </div>
    </main>
</div>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('layouts.app', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH C:\Users\Lenovo\Desktop\edu nusantara\edu-nusantara\resources\views/admin/login.blade.php ENDPATH**/ ?>