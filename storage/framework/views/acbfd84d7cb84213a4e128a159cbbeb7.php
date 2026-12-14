<?php $__env->startSection('title', ($settings->app_name ?? 'NusantaraEdu Live') . ' — Platform Pelatihan Interaktif & Gamifikasi'); ?>

<?php $__env->startSection('content'); ?>
<div class="min-h-screen bg-slate-50 flex flex-col">
    
    <header class="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div class="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
            <a href="<?php echo e(route('portal')); ?>" class="flex items-center gap-2.5 min-w-0">
                <?php if($settings->logo_url): ?>
                    <img src="<?php echo e($settings->logo_url); ?>" alt="<?php echo e($settings->app_name); ?>" class="w-8 h-8 rounded-lg object-cover shrink-0">
                <?php else: ?>
                    <div class="w-7 h-7 rounded-lg flex items-center justify-center text-white font-display font-bold text-sm shrink-0" style="background-color: <?php echo e($settings->primary_color ?: '#6D28D9'); ?>">
                        NE
                    </div>
                <?php endif; ?>
                <span class="font-display font-bold text-base sm:text-lg text-slate-900 truncate whitespace-nowrap">
                    <?php echo e($settings->app_name); ?>

                </span>
            </a>

            <nav class="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
                <a href="#fitur" class="hover:text-violet-700 whitespace-nowrap transition-colors">Fitur Utama</a>
                <a href="#pemandu" class="hover:text-violet-700 whitespace-nowrap transition-colors">Pemandu Virtual</a>
                <a href="<?php echo e(route('participant.join', ['code' => 'DEMO26'])); ?>" class="hover:text-violet-700 whitespace-nowrap transition-colors">Simulasi Peserta</a>
                <a href="<?php echo e(route('admin.login')); ?>" class="hover:text-violet-700 whitespace-nowrap transition-colors">Panel Pemateri</a>
            </nav>

            <a href="<?php echo e(auth()->check() ? route('admin.dashboard') : route('admin.login')); ?>"
               class="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 whitespace-nowrap shrink-0 transition-colors">
                <?php echo e(auth()->check() ? 'Dashboard Admin' : 'Masuk Admin'); ?>

            </a>
        </div>
    </header>

    
    <main class="flex-1">
        <div class="max-w-7xl mx-auto px-6 py-8 sm:py-12 space-y-12">
            
            <section class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div class="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-7 sm:p-10 flex flex-col justify-between">
                    <div>
                        <p class="text-xs font-semibold text-violet-700 tracking-wide">
                            Pelatihan Guru Nasional &middot; Sinkronisasi Real-Time
                        </p>
                        <h1 class="mt-2 font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-900 leading-[1.15] tracking-tight">
                            Platform Pelatihan Interaktif &amp; Gamifikasi Kelas
                        </h1>
                        <p class="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
                            <?php echo e($settings->tagline); ?>. Presentasi sinkron, kuis cepat berhadiah bonus kecepatan, tantangan coding game berbasis blok, pemandu virtual 2D bersuara Bahasa Indonesia, dan leaderboard real-time.
                        </p>

                        <form method="POST" action="<?php echo e(route('participant.lookup')); ?>" class="mt-7 flex flex-col sm:flex-row gap-3">
                            <?php echo csrf_field(); ?>
                            <input
                                type="text"
                                name="access_code"
                                value="<?php echo e(old('access_code')); ?>"
                                placeholder="Contoh: GTK2026"
                                autocomplete="off"
                                required
                                class="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-mono-nums font-bold uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-violet-600"
                            >
                            <button
                                type="submit"
                                class="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-violet-700 text-white text-sm sm:text-base font-semibold hover:bg-violet-800 whitespace-nowrap shrink-0 transition-colors"
                            >
                                Masuk Kegiatan
                                <i data-lucide="arrow-right" class="w-4 h-4"></i>
                            </button>
                        </form>

                        <?php $__errorArgs = ['access_code'];
$__bag = $errors->getBag($__errorArgs[1] ?? 'default');
if ($__bag->has($__errorArgs[0])) :
if (isset($message)) { $__messageOriginal = $message; }
$message = $__bag->first($__errorArgs[0]); ?>
                            <p class="mt-2.5 text-xs font-medium text-rose-600"><?php echo e($message); ?></p>
                        <?php unset($message);
if (isset($__messageOriginal)) { $message = $__messageOriginal; }
endif;
unset($__errorArgs, $__bag); ?>
                    </div>

                    <div class="mt-7 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                        <a href="<?php echo e(route('participant.join', ['code' => 'DEMO26'])); ?>" class="text-blue-700 font-semibold hover:underline">
                            Coba Simulasi Pratinjau (DEMO26) tanpa kode panitia
                        </a>
                        <a href="<?php echo e(auth()->check() ? route('admin.dashboard') : route('admin.login')); ?>" class="inline-flex items-center gap-1.5 text-slate-600 font-medium hover:text-violet-700">
                            <i data-lucide="shield-check" class="w-4 h-4 text-violet-700"></i>
                            Dashboard Pemateri / Admin
                        </a>
                    </div>
                </div>

                <div class="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 relative min-h-[320px] bg-indigo-950">
                    <img
                        src="<?php echo e(asset('images/hero_training_stage_1796018505563.jpg')); ?>"
                        alt="Suasana Pelatihan Guru Interaktif Nasional"
                        class="w-full h-full object-cover absolute inset-0"
                    >
                    <div class="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent"></div>
                    <div class="relative z-10 h-full flex flex-col justify-end p-7 sm:p-9">
                        <p class="text-xs font-semibold text-amber-300 tracking-wide">
                            Skala 220&ndash;500 Peserta Aktif Bersamaan
                        </p>
                        <h2 class="mt-1.5 font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                            Presentasi, Kuis Cepat, Coding Game, dan Podium Juara dalam Satu Ruang
                        </h2>
                    </div>
                </div>
            </section>

            
            <section id="fitur" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div class="bg-white border border-slate-200 rounded-xl p-5">
                    <div class="w-10 h-10 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center mb-3.5">
                        <i data-lucide="presentation" class="w-5 h-5"></i>
                    </div>
                    <h3 class="font-display font-bold text-slate-900 text-base">Presentasi Sinkron</h3>
                    <p class="mt-1.5 text-sm text-slate-600 leading-relaxed">
                        Unggah materi PDF/PPTX atau buat slide langsung. Perpindahan slide pemateri tampil otomatis di layar peserta.
                    </p>
                </div>

                <div class="bg-white border border-slate-200 rounded-xl p-5">
                    <div class="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3.5">
                        <i data-lucide="zap" class="w-5 h-5"></i>
                    </div>
                    <h3 class="font-display font-bold text-slate-900 text-base">Kuis Bonus Kecepatan</h3>
                    <p class="mt-1.5 text-sm text-slate-600 leading-relaxed">
                        Hitung mundur serempak dengan penilaian aman di server. Jawaban benar tercepat meraih bonus poin tambahan.
                    </p>
                </div>

                <div class="bg-white border border-slate-200 rounded-xl p-5">
                    <div class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3.5">
                        <i data-lucide="gamepad-2" class="w-5 h-5"></i>
                    </div>
                    <h3 class="font-display font-bold text-slate-900 text-base">Coding Game Blok</h3>
                    <p class="mt-1.5 text-sm text-slate-600 leading-relaxed">
                        5 level tantangan logika robot menggunakan blok Maju, Belok, Mundur, dan LOOP dengan penilaian efisiensi bintang.
                    </p>
                </div>

                <div class="bg-white border border-slate-200 rounded-xl p-5">
                    <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center mb-3.5">
                        <i data-lucide="trophy" class="w-5 h-5"></i>
                    </div>
                    <h3 class="font-display font-bold text-slate-900 text-base">Leaderboard &amp; Laporan</h3>
                    <p class="mt-1.5 text-sm text-slate-600 leading-relaxed">
                        Podium 3 besar interaktif, mode layar proyektor, dan ekspor rekap nilai lengkap ke format CSV/PDF.
                    </p>
                </div>
            </section>

            
            <section id="pemandu" class="space-y-3">
                <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Pemandu Virtual 2D dengan Suara Bahasa Indonesia (Text-to-Speech)
                </p>
                <?php if (isset($component)) { $__componentOriginal7b6499bfcb83172213cd40209d006d5a = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal7b6499bfcb83172213cd40209d006d5a = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'components.virtual-hosts','data' => ['id' => 'portal-hosts','hostAName' => $settings->host_a_name,'hostBName' => $settings->host_b_name,'speaker' => 'both','expression' => 'happy','dialogText' => 'Halo, Bapak dan Ibu Guru! Selamat datang di '.e($settings->app_name).'. Masukkan kode kegiatan dari panitia untuk bergabung.','secondaryDialogText' => 'Atau klik Simulasi Pratinjau (DEMO26) untuk mencoba presentasi, kuis cepat, dan tantangan coding game secara langsung!','ttsRate' => $settings->default_tts_rate ?? 1.0]] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('virtual-hosts'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['id' => 'portal-hosts','host-a-name' => \Illuminate\View\Compilers\BladeCompiler::sanitizeComponentAttribute($settings->host_a_name),'host-b-name' => \Illuminate\View\Compilers\BladeCompiler::sanitizeComponentAttribute($settings->host_b_name),'speaker' => 'both','expression' => 'happy','dialog-text' => 'Halo, Bapak dan Ibu Guru! Selamat datang di '.e($settings->app_name).'. Masukkan kode kegiatan dari panitia untuk bergabung.','secondary-dialog-text' => 'Atau klik Simulasi Pratinjau (DEMO26) untuk mencoba presentasi, kuis cepat, dan tantangan coding game secara langsung!','tts-rate' => \Illuminate\View\Compilers\BladeCompiler::sanitizeComponentAttribute($settings->default_tts_rate ?? 1.0)]); ?>
<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal7b6499bfcb83172213cd40209d006d5a)): ?>
<?php $attributes = $__attributesOriginal7b6499bfcb83172213cd40209d006d5a; ?>
<?php unset($__attributesOriginal7b6499bfcb83172213cd40209d006d5a); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal7b6499bfcb83172213cd40209d006d5a)): ?>
<?php $component = $__componentOriginal7b6499bfcb83172213cd40209d006d5a; ?>
<?php unset($__componentOriginal7b6499bfcb83172213cd40209d006d5a); ?>
<?php endif; ?>
            </section>
        </div>
    </main>

    
    <footer class="bg-white border-t border-slate-200 py-5 px-6">
        <div class="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <p>&copy; 2026 <?php echo e($settings->app_name); ?> &middot; Platform Pelatihan Interaktif &amp; Gamifikasi Pendidikan</p>
            <div class="flex items-center gap-4">
                <a href="<?php echo e(route('participant.join')); ?>" class="hover:text-violet-700 font-medium">Portal Peserta</a>
                <a href="<?php echo e(auth()->check() ? route('admin.dashboard') : route('admin.login')); ?>" class="hover:text-violet-700 font-medium">Dashboard Admin</a>
            </div>
        </div>
    </footer>
</div>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('layouts.app', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH C:\Users\Lenovo\Desktop\edu nusantara\edu-nusantara\resources\views/portal/index.blade.php ENDPATH**/ ?>