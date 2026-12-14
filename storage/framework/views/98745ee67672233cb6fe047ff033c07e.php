<?php $attributes ??= new \Illuminate\View\ComponentAttributeBag;

$__newAttributes = [];
$__propNames = \Illuminate\View\ComponentAttributeBag::extractPropNames(([
    'id' => null,
    'hostAName' => 'Kak Raka',
    'hostBName' => 'Bu Nadia',
    'speaker' => 'both',
    'expression' => 'idle',
    'dialogText' => '',
    'secondaryDialogText' => '',
    'ttsRate' => 1.0,
    'compact' => false,
    'autoSpeak' => false,
]));

foreach ($attributes->all() as $__key => $__value) {
    if (in_array($__key, $__propNames)) {
        $$__key = $$__key ?? $__value;
    } else {
        $__newAttributes[$__key] = $__value;
    }
}

$attributes = new \Illuminate\View\ComponentAttributeBag($__newAttributes);

unset($__propNames);
unset($__newAttributes);

foreach (array_filter(([
    'id' => null,
    'hostAName' => 'Kak Raka',
    'hostBName' => 'Bu Nadia',
    'speaker' => 'both',
    'expression' => 'idle',
    'dialogText' => '',
    'secondaryDialogText' => '',
    'ttsRate' => 1.0,
    'compact' => false,
    'autoSpeak' => false,
]), 'is_string', ARRAY_FILTER_USE_KEY) as $__key => $__value) {
    $$__key = $$__key ?? $__value;
}

$__defined_vars = get_defined_vars();

foreach ($attributes->all() as $__key => $__value) {
    if (array_key_exists($__key, $__defined_vars)) unset($$__key);
}

unset($__defined_vars, $__key, $__value); ?>

<div
    <?php if($id): ?> id="<?php echo e($id); ?>" <?php endif; ?>
    data-virtual-hosts-stage
    data-host-a-name="<?php echo e($hostAName); ?>"
    data-host-b-name="<?php echo e($hostBName); ?>"
    data-speaker="<?php echo e($speaker); ?>"
    data-expression="<?php echo e($expression); ?>"
    data-dialog-text="<?php echo e($dialogText); ?>"
    data-secondary-dialog-text="<?php echo e($secondaryDialogText); ?>"
    data-tts-rate="<?php echo e($ttsRate); ?>"
    data-compact="<?php echo e($compact ? '1' : '0'); ?>"
    data-auto-speak="<?php echo e($autoSpeak ? '1' : '0'); ?>"
></div>
<?php /**PATH C:\Users\Lenovo\Desktop\edu nusantara\edu-nusantara\resources\views/components/virtual-hosts.blade.php ENDPATH**/ ?>