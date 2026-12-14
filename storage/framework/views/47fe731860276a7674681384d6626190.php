<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="<?php echo e(csrf_token()); ?>">
    <title><?php echo $__env->yieldContent('title', ($settings->app_name ?? 'NusantaraEdu Live') . ' — Platform Pelatihan Interaktif & Gamifikasi'); ?></title>
    <meta name="description" content="<?php echo e($settings->tagline ?? 'Platform Pelatihan Guru Interaktif & Gamifikasi Real-Time'); ?>">

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..800;1,9..40,400..700&family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">

    <script src="https://cdn.tailwindcss.com"></script>
    <script>
        tailwind.config = {
            theme: {
                extend: {
                    fontFamily: {
                        sans: ['"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
                        display: ['"Plus Jakarta Sans"', '"DM Sans"', 'system-ui', 'sans-serif'],
                        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
                    },
                },
            },
        };
    </script>
    <script src="https://unpkg.com/lucide@latest"></script>

    <style>
        :root {
            --font-sans: "DM Sans", system-ui, -apple-system, sans-serif;
            --font-display: "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif;
            --font-mono: "JetBrains Mono", ui-monospace, monospace;
            --brand-primary: <?php echo e($settings->primary_color ?? '#6D28D9'); ?>;
        }

        html, body {
            font-family: var(--font-sans);
        }

        h1, h2, h3, h4, .font-display {
            font-family: var(--font-display);
        }

        .font-mono-nums {
            font-family: var(--font-mono);
            font-variant-numeric: tabular-nums;
        }

        @keyframes floatGentle {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-4px); }
        }

        @keyframes hostCelebrate {
            0%, 100% { transform: translateY(0px) scale(1); }
            35% { transform: translateY(-8px) scale(1.03); }
            70% { transform: translateY(-2px) scale(1.01); }
        }

        .animate-host-idle {
            animation: floatGentle 3.6s ease-in-out infinite;
        }

        .animate-host-celebrate {
            animation: hostCelebrate 0.9s ease-in-out 2;
        }

        @media (prefers-reduced-motion: reduce) {
            .animate-host-idle,
            .animate-host-celebrate {
                animation: none !important;
            }
        }

        @media print {
            .no-print { display: none !important; }
            body { background: #ffffff !important; }
        }
    </style>
    <?php echo $__env->yieldPushContent('head'); ?>
</head>
<body class="<?php echo $__env->yieldContent('body_class', 'bg-slate-50 text-slate-900 antialiased selection:bg-violet-200 selection:text-violet-950'); ?>">
    <?php echo $__env->yieldContent('content'); ?>

    <script src="<?php echo e(asset('js/nusantara-audio-hosts.js')); ?>"></script>
    <script>
        window.refreshIcons = function () {
            if (window.lucide && typeof window.lucide.createIcons === 'function') {
                window.lucide.createIcons();
            }
        };
        document.addEventListener('DOMContentLoaded', function () {
            window.refreshIcons();
            if (window.NusantaraHosts && typeof window.NusantaraHosts.hydrateAll === 'function') {
                window.NusantaraHosts.hydrateAll();
            }
        });
    </script>
    <?php echo $__env->yieldPushContent('scripts'); ?>
</body>
</html>
<?php /**PATH C:\Users\Lenovo\Desktop\edu nusantara\edu-nusantara\resources\views/layouts/app.blade.php ENDPATH**/ ?>