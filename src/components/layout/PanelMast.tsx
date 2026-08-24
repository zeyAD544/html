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

export const PanelMast: React.FC<PanelMastProps> = ({
  eyebrow,
  title,
  accent = 'flare',
  action,
}) => (
  <header className="boot boot-d2 panel-mast glass-chrome">
    <div className="flex flex-col justify-center gap-px">
      <p
        className={`font-mono text-[9px] uppercase tracking-[0.18em] leading-none ${ACCENT_CLS[accent]}`}
      >
        {eyebrow}
      </p>
      <h1
        className="text-[15px] font-semibold leading-tight text-ink tracking-tight"
        style={{ fontFamily: '"IBM Plex Sans", sans-serif' }}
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
