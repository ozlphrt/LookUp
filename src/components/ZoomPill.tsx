import { Minus, Plus } from 'lucide-react';

interface ZoomPillProps {
  canZoomIn: boolean;
  canZoomOut: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

export function ZoomPill({ canZoomIn, canZoomOut, onZoomIn, onZoomOut }: ZoomPillProps) {
  return (
    <div
      className="fixed right-4 z-[450] lu-control-surface rounded-[14px] flex flex-col overflow-hidden"
      style={{ top: 'calc(max(14px, env(safe-area-inset-top)) + 98px)' }}
      aria-label="Map zoom controls"
    >
      <button
        type="button"
        onClick={onZoomIn}
        disabled={!canZoomIn}
        aria-label="Zoom in"
        title="Zoom in"
        className="w-[38px] h-[38px] flex items-center justify-center transition-colors hover:bg-[var(--lu-hover-bg)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        style={{ color: 'var(--lu-text-primary)' }}
      >
        <Plus className="w-[18px] h-[18px]" strokeWidth={2} />
      </button>
      <div className="h-px w-full" style={{ background: 'var(--lu-divider)' }} />
      <button
        type="button"
        onClick={onZoomOut}
        disabled={!canZoomOut}
        aria-label="Zoom out"
        title="Zoom out"
        className="w-[38px] h-[38px] flex items-center justify-center transition-colors hover:bg-[var(--lu-hover-bg)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        style={{ color: 'var(--lu-text-primary)' }}
      >
        <Minus className="w-[18px] h-[18px]" strokeWidth={2} />
      </button>
    </div>
  );
}
