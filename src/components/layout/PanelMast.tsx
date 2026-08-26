import React from 'react';

interface PanelMastProps {
  eyebrow: string;
  title: string;
  accent?: 'flare' | 'ion' | 'spectrum' | 'aurora';
  action?: React.ReactNode;
}

const ACCENT_CLS: Record<NonNullable<PanelMastProps['accent']>, string> = {
  flare:    'text-flare',
  ion:      'text-ion',
  spectrum: 'text-spectrum',
  aurora:   'text-aurora',
};

const ACCENT_GRADIENT: Record<NonNullable<PanelMastProps['accent']>, string> = {
  flare:    'from-flare/40 via-flare/15 to-transparent',
  ion:      'from-ion/40 via-ion/15 to-transparent',
  spectrum: 'from-spectrum/40 via-spectrum/15 to-transparent',
  aurora:   'from-aurora/40 via-aurora/15 to-transparent',
};

export const PanelMast: React.FC<PanelMastProps> = ({
  eyebrow,
  title,
  accent = 'flare',
  action,
}) => (
  <header className="boot boot-d2 panel-mast glass-chrome relative">
    {/* Gradient accent bar at bottom */}
    <div
      className={`absolute bottom-0 left-0 h-[1px] w-32 bg-gradient-to-r ${ACCENT_GRADIENT[accent]}`}
      aria-hidden
    />
    <div className="flex flex-col justify-center gap-px">
      <p
        className={`font-mono text-[9px] uppercase tracking-[0.18em] leading-none ${ACCENT_CLS[accent]}`}
      >
        {eyebrow}
      </p>
      <h1
        className="text-[15px] font-semibold leading-tight text-ink tracking-tight"
        style={{ fontFamily: '"Space Grotesk", "Inter", sans-serif' }}
      >
        {title}
      </h1>
    </div>

    {action && (
      <div className="flex items-center gap-2 shrink-0">
        {action}
      </div>
    )}
  </header>
);
