@props([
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
])

<div
    @if($id) id="{{ $id }}" @endif
    data-virtual-hosts-stage
    data-host-a-name="{{ $hostAName }}"
    data-host-b-name="{{ $hostBName }}"
    data-speaker="{{ $speaker }}"
    data-expression="{{ $expression }}"
    data-dialog-text="{{ $dialogText }}"
    data-secondary-dialog-text="{{ $secondaryDialogText }}"
    data-tts-rate="{{ $ttsRate }}"
    data-compact="{{ $compact ? '1' : '0' }}"
    data-auto-speak="{{ $autoSpeak ? '1' : '0' }}"
></div>
