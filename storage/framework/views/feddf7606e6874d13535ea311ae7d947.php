<?php $__env->startSection('title', 'Panel Admin — ' . ($settings->app_name ?? 'NusantaraEdu Live')); ?>

<?php $__env->startSection('content'); ?>
<?php
    $user = auth()->user();
    $roleLabels = [
        'super_admin' => 'Super Admin',
        'admin' => 'Admin Panitia',
        'presenter' => 'Pemateri',
    ];
    $navGroups = [
        [
            'label' => 'Utama',
            'items' => [
                ['id' => 'overview', 'label' => 'Dashboard', 'icon' => 'layout-dashboard'],
                ['id' => 'live', 'label' => 'Pusat Kendali Live', 'icon' => 'radio'],
                ['id' => 'events', 'label' => 'Manajemen Kegiatan', 'icon' => 'calendar-days'],
            ],
        ],
        [
            'label' => 'Konten & Aktivitas',
            'items' => [
                ['id' => 'participants', 'label' => 'Database Peserta', 'icon' => 'users'],
                ['id' => 'presentations', 'label' => 'Materi Presentasi', 'icon' => 'presentation'],
                ['id' => 'quizzes', 'label' => 'Manajemen Kuis', 'icon' => 'help-circle'],
                ['id' => 'game', 'label' => 'Coding Game', 'icon' => 'gamepad-2'],
                ['id' => 'hosts', 'label' => 'Karakter Virtual', 'icon' => 'bot'],
                ['id' => 'audio', 'label' => 'Audio & Backsound', 'icon' => 'volume-2'],
            ],
        ],
        [
            'label' => 'Evaluasi & Sistem',
            'items' => [
                ['id' => 'leaderboard', 'label' => 'Live Leaderboard', 'icon' => 'trophy'],
                ['id' => 'reports', 'label' => 'Laporan & Hasil', 'icon' => 'file-spreadsheet'],
                ['id' => 'settings', 'label' => 'Pengaturan Aplikasi', 'icon' => 'settings'],
            ],
        ],
    ];
    $nameSource = trim((string) ($user?->name ?: $user?->email ?: 'Admin'));
    $nameParts = preg_split('/\s+/', $nameSource, -1, PREG_SPLIT_NO_EMPTY);
    $userInitials = count($nameParts) >= 2
        ? strtoupper(substr($nameParts[0], 0, 1) . substr($nameParts[1], 0, 1))
        : strtoupper(substr($nameSource, 0, 2));
?>

<div class="min-h-screen bg-slate-50 flex">
    
    <div id="sidebar-backdrop" class="hidden fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] lg:hidden" aria-hidden="true"></div>

    
    <aside id="admin-sidebar" aria-label="Navigasi Dashboard Admin" class="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 flex flex-col select-none transform -translate-x-full lg:translate-x-0 transition-[width,transform] duration-200 ease-out no-print">
        
        <div id="sidebar-brand-bar" class="h-16 px-4 border-b border-slate-200 flex items-center justify-between gap-2.5 shrink-0">
            <div class="sidebar-label flex items-center gap-2.5 min-w-0">
                <?php if(!empty($settings->logo_url)): ?>
                    <img src="<?php echo e($settings->logo_url); ?>" alt="<?php echo e($settings->app_name); ?>" class="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0">
                <?php else: ?>
                    <div class="w-8 h-8 rounded-lg bg-violet-700 text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                        NE
                    </div>
                <?php endif; ?>
                <div class="min-w-0">
                    <div class="font-display font-bold text-sm text-slate-900 truncate leading-tight">
                        <?php echo e($settings->app_name); ?>

                    </div>
                    <div class="text-[11px] font-medium text-slate-500 truncate leading-tight mt-0.5">
                        Panel Admin &amp; Pemateri
                    </div>
                </div>
            </div>

            <button type="button" id="btn-close-sidebar" aria-label="Tutup menu" class="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0">
                <i data-lucide="x" class="w-5 h-5"></i>
            </button>

            <button type="button" id="btn-collapse-sidebar" aria-label="Ciutkan sidebar" title="Ciutkan sidebar" class="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors shrink-0">
                <span id="icon-collapse-close" class="inline-flex"><i data-lucide="panel-left-close" class="w-4 h-4"></i></span>
                <span id="icon-collapse-open" class="hidden"><i data-lucide="panel-left-open" class="w-4 h-4"></i></span>
            </button>
        </div>

        
        <nav class="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            <?php $__currentLoopData = $navGroups; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $groupIndex => $group): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                <div>
                    <div class="sidebar-label px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        <?php echo e($group['label']); ?>

                    </div>
                    <?php if($groupIndex > 0): ?>
                        <div class="sidebar-divider hidden mx-auto w-8 border-t border-slate-200 mb-2"></div>
                    <?php endif; ?>
                    <div class="space-y-1">
                        <?php $__currentLoopData = $group['items']; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                            <?php
                                $isActive = $tab === $item['id'];
                                $href = route('admin.dashboard', array_filter([
                                    'tab' => $item['id'],
                                    'event_id' => $selectedEvent?->id,
                                ]));
                            ?>
                            <a
                                href="<?php echo e($href); ?>"
                                data-sidebar-link
                                data-label="<?php echo e($item['label']); ?>"
                                <?php if($isActive): ?> aria-current="page" <?php endif; ?>
                                class="sidebar-nav-link group w-full min-h-[40px] flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap <?php echo e($isActive ? 'bg-violet-50 text-violet-700 font-semibold ring-1 ring-inset ring-violet-200/80' : 'text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900'); ?>"
                            >
                                <i data-lucide="<?php echo e($item['icon']); ?>" class="w-[18px] h-[18px] shrink-0 <?php echo e($isActive ? 'text-violet-700' : 'text-slate-400 group-hover:text-slate-600'); ?>"></i>
                                <span class="sidebar-label truncate"><?php echo e($item['label']); ?></span>
                            </a>
                        <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                    </div>
                </div>
            <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        </nav>

        
        <div class="shrink-0 p-3 border-t border-slate-200 bg-slate-50/70 space-y-2.5">
            <div id="sidebar-user-row" class="flex items-center gap-2.5 px-1">
                <div title="<?php echo e(($user?->name ?? 'Admin') . ' (' . ($roleLabels[$user?->role ?? 'admin'] ?? ucfirst($user?->role ?? 'Admin')) . ')'); ?>" class="w-9 h-9 rounded-lg bg-violet-100 text-violet-700 font-bold text-xs flex items-center justify-center shrink-0">
                    <?php echo e($userInitials); ?>

                </div>
                <div class="sidebar-label min-w-0 flex-1">
                    <div class="text-xs font-semibold text-slate-900 truncate"><?php echo e($user?->name ?? 'Admin'); ?></div>
                    <div class="text-[11px] text-slate-500 truncate">
                        <?php echo e($roleLabels[$user?->role ?? 'admin'] ?? ucfirst($user?->role ?? 'Admin')); ?> &middot; <?php echo e($user?->email); ?>

                    </div>
                </div>
            </div>
            <div id="sidebar-footer-actions" class="grid grid-cols-2 gap-2">
                <a href="<?php echo e(route('portal')); ?>" title="Kembali ke Portal" class="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap">
                    <i data-lucide="arrow-left" class="w-3.5 h-3.5 shrink-0"></i>
                    <span class="sidebar-label">Portal</span>
                </a>
                <form method="POST" action="<?php echo e(route('admin.logout')); ?>" class="w-full">
                    <?php echo csrf_field(); ?>
                    <button type="submit" aria-label="Keluar akun admin" title="Keluar akun admin" class="w-full h-9 px-2.5 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap">
                        <i data-lucide="log-out" class="w-3.5 h-3.5 shrink-0"></i>
                        <span class="sidebar-label">Keluar</span>
                    </button>
                </form>
            </div>
        </div>
    </aside>

    
    <div class="flex-1 min-w-0 flex flex-col">
        
        <header class="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 no-print">
            <div class="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <button type="button" id="btn-open-sidebar" aria-label="Buka navigasi" class="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shrink-0">
                    <i data-lucide="menu" class="w-4 h-4"></i>
                </button>
                <i data-lucide="bar-chart-3" class="w-4 h-4 text-violet-700 shrink-0 hidden sm:block"></i>
                <form method="GET" action="<?php echo e(route('admin.dashboard')); ?>" class="min-w-0 flex-1 max-w-xs sm:max-w-md">
                    <input type="hidden" name="tab" value="<?php echo e($tab); ?>">
                    <select
                        name="event_id"
                        onchange="this.form.submit()"
                        aria-label="Pilih Kegiatan Aktif"
                        class="w-full h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-violet-600 focus:bg-white truncate"
                    >
                        <?php $__empty_1 = true; $__currentLoopData = $events; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $ev): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                            <option value="<?php echo e($ev->id); ?>" <?php if($selectedEvent && $selectedEvent->id === $ev->id): echo 'selected'; endif; ?>>
                                <?php echo e($ev->title); ?> (<?php echo e($ev->access_code); ?>)
                            </option>
                        <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                            <option value="">Belum ada kegiatan</option>
                        <?php endif; ?>
                    </select>
                </form>
            </div>

            <div class="flex items-center gap-2 shrink-0">
                <?php if($selectedEvent): ?>
                    <a href="<?php echo e(route('projector.stage', $selectedEvent)); ?>" target="_blank" class="hidden md:inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap">
                        <i data-lucide="monitor" class="w-4 h-4 shrink-0"></i>
                        Proyektor
                    </a>
                    <a href="<?php echo e(route('admin.dashboard', ['tab' => 'live', 'event_id' => $selectedEvent->id])); ?>" class="h-10 inline-flex items-center gap-1.5 px-3 sm:px-4 rounded-lg bg-violet-700 text-white text-xs sm:text-sm font-semibold hover:bg-violet-800 whitespace-nowrap transition-colors">
                        <i data-lucide="radio" class="w-4 h-4 shrink-0"></i>
                        <span class="hidden sm:inline">Kendali Live</span>
                        <span class="sm:hidden">Live</span>
                    </a>
                <?php endif; ?>
            </div>
        </header>

        
        <div class="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 space-y-3 no-print">
            <?php if(session('status')): ?>
                <div class="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium flex items-center justify-between gap-3">
                    <span class="inline-flex items-center gap-2">
                        <i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-600 shrink-0"></i>
                        <?php echo e(session('status')); ?>

                    </span>
                    <button type="button" onclick="this.parentElement.remove()" class="text-emerald-700 hover:text-emerald-900">
                        <i data-lucide="x" class="w-4 h-4"></i>
                    </button>
                </div>
            <?php endif; ?>

            <?php if($errors->any()): ?>
                <div class="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">
                    <div class="font-semibold flex items-center gap-1.5 mb-1">
                        <i data-lucide="alert-circle" class="w-4 h-4 text-rose-600"></i>
                        Periksa kembali data yang dikirim:
                    </div>
                    <ul class="list-disc list-inside text-xs space-y-0.5">
                        <?php $__currentLoopData = $errors->all(); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $err): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                            <li><?php echo e($err); ?></li>
                        <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                    </ul>
                </div>
            <?php endif; ?>
        </div>

        
        <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6">
            <?php if(in_array($tab, ['overview', 'live', 'events'], true)): ?>
                <?php echo $__env->make('admin.partials.overview_live_events', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
            <?php elseif(in_array($tab, ['participants', 'presentations'], true)): ?>
                <?php echo $__env->make('admin.partials.participants_presentations', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
            <?php elseif(in_array($tab, ['quizzes', 'game'], true)): ?>
                <?php echo $__env->make('admin.partials.quizzes_game', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
            <?php else: ?>
                <?php echo $__env->make('admin.partials.media_reports_settings', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
            <?php endif; ?>
        </main>
    </div>
</div>

<?php $__env->startPush('scripts'); ?>
<script>
document.addEventListener('DOMContentLoaded', function () {
    const STORAGE_KEY = 'nel_admin_sidebar_collapsed';
    const sidebar = document.getElementById('admin-sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const openBtn = document.getElementById('btn-open-sidebar');
    const closeBtn = document.getElementById('btn-close-sidebar');
    const collapseBtn = document.getElementById('btn-collapse-sidebar');
    const brandBar = document.getElementById('sidebar-brand-bar');
    const userRow = document.getElementById('sidebar-user-row');
    const footerActions = document.getElementById('sidebar-footer-actions');
    const iconClose = document.getElementById('icon-collapse-close');
    const iconOpen = document.getElementById('icon-collapse-open');
    const labels = document.querySelectorAll('.sidebar-label');
    const dividers = document.querySelectorAll('.sidebar-divider');
    const navLinks = document.querySelectorAll('.sidebar-nav-link');

    function applyCollapsedState(collapsed) {
        if (!sidebar) return;
        if (collapsed) {
            sidebar.classList.remove('lg:w-64');
            sidebar.classList.add('lg:w-[76px]');
            if (brandBar) {
                brandBar.classList.remove('gap-2.5');
                brandBar.classList.add('lg:justify-center', 'lg:px-2');
            }
            if (userRow) {
                userRow.classList.add('lg:justify-center', 'lg:px-0');
            }
            if (footerActions) {
                footerActions.classList.add('lg:grid-cols-1', 'lg:gap-1.5');
            }
            labels.forEach(function (el) { el.classList.add('lg:hidden'); });
            dividers.forEach(function (el) { el.classList.add('lg:block'); });
            navLinks.forEach(function (el) {
                el.classList.add('lg:justify-center', 'lg:px-0');
                const title = el.getAttribute('data-label');
                if (title) el.setAttribute('title', title);
            });
            if (iconClose) iconClose.classList.add('hidden');
            if (iconOpen) iconOpen.classList.remove('hidden');
            if (collapseBtn) {
                collapseBtn.setAttribute('aria-label', 'Perluas sidebar');
                collapseBtn.setAttribute('title', 'Perluas sidebar');
            }
        } else {
            sidebar.classList.remove('lg:w-[76px]');
            sidebar.classList.add('lg:w-64');
            if (brandBar) {
                brandBar.classList.add('gap-2.5');
                brandBar.classList.remove('lg:justify-center', 'lg:px-2');
            }
            if (userRow) {
                userRow.classList.remove('lg:justify-center', 'lg:px-0');
            }
            if (footerActions) {
                footerActions.classList.remove('lg:grid-cols-1', 'lg:gap-1.5');
            }
            labels.forEach(function (el) { el.classList.remove('lg:hidden'); });
            dividers.forEach(function (el) { el.classList.remove('lg:block'); });
            navLinks.forEach(function (el) {
                el.classList.remove('lg:justify-center', 'lg:px-0');
                el.removeAttribute('title');
            });
            if (iconClose) iconClose.classList.remove('hidden');
            if (iconOpen) iconOpen.classList.add('hidden');
            if (collapseBtn) {
                collapseBtn.setAttribute('aria-label', 'Ciutkan sidebar');
                collapseBtn.setAttribute('title', 'Ciutkan sidebar');
            }
        }
    }

    let isCollapsed = false;
    try {
        isCollapsed = window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch (e) {}
    applyCollapsedState(isCollapsed);

    if (collapseBtn) {
        collapseBtn.addEventListener('click', function () {
            isCollapsed = !isCollapsed;
            try {
                window.localStorage.setItem(STORAGE_KEY, isCollapsed ? '1' : '0');
            } catch (e) {}
            applyCollapsedState(isCollapsed);
        });
    }

    let prevOverflow = '';
    function openDrawer() {
        if (!sidebar || !backdrop) return;
        prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        sidebar.classList.remove('-translate-x-full');
        sidebar.classList.add('shadow-2xl', 'lg:shadow-none');
        backdrop.classList.remove('hidden');
    }
    function closeDrawer() {
        if (!sidebar || !backdrop) return;
        document.body.style.overflow = prevOverflow;
        sidebar.classList.add('-translate-x-full');
        sidebar.classList.remove('shadow-2xl');
        backdrop.classList.add('hidden');
    }
    if (openBtn) openBtn.addEventListener('click', openDrawer);
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    if (backdrop) backdrop.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && sidebar && !sidebar.classList.contains('-translate-x-full')) {
            closeDrawer();
        }
    });
});
</script>
<?php $__env->stopPush(); ?>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('layouts.app', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH C:\Users\Lenovo\Desktop\edu nusantara\edu-nusantara\resources\views/admin/dashboard.blade.php ENDPATH**/ ?>