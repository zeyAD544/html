import React, { useRef, useState, useCallback } from 'react';

interface GlowButtonProps {
  children?: React.ReactNode;
  onClick?: () => void;
  /** Link target — when provided, renders as an anchor tag */
  href?: string;
  /** Button label — shown when no children provided */
  label?: string;
  /** Size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Accent color used in glow gradients */
  accent?: string;
  /** Open link in new tab */
  external?: boolean;
}

/**
 * Interactive CTA button with a right-arrow icon and a custom glow
 * effect driven by CSS custom properties for cursor position.
 *
 * Features:
 *  - Cursor-following radial glow via --glow-x / --glow-y
 *  - Breathing idle pulse that draws the eye
 *  - Inner highlight ring masked to a crisp edge
 *  - Subtle dot-grid texture overlay
 *  - Optional href render (renders <a> instead of <button>)
 */
export const GlowButton: React.FC<GlowButtonProps> = ({
  children,
  onClick,
  href,
  label = 'Get Started',
  size = 'md',
  accent = '#ef233c',
  external = false,
}) => {
  const ref = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  const [pos, setPos] = useState({ x: 50, y: 50 });
  const [active, setActive] = useState(false);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLButtonElement & HTMLAnchorElement>) => {
      const rect = ref.current?.getBoundingClientRect();
      if (!rect) return;
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      setPos({ x, y });
    },
    [],
  );

  /* ── Parse accent into rgba components for layered gradients ── */
  const hexToRgba = (hex: string, alpha: number) => {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  const sizeClasses: Record<string, string> = {
    sm: 'px-5 py-2.5 text-xs gap-2',
    md: 'px-8 py-3.5 text-sm gap-2.5',
    lg: 'px-10 py-4 text-base gap-3',
  };

  const Tag: 'a' | 'button' = href ? 'a' : 'button';
  const tagProps = href
    ? { href, target: external ? '_blank' : undefined, rel: external ? 'noopener noreferrer' : undefined }
    : { type: 'button' as const, onClick };

  return (
    <Tag
      ref={ref}
      {...(tagProps as any)}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      className={`
        group relative inline-flex items-center justify-center
        rounded-full font-semibold tracking-wide select-none
        bg-white/[0.06] text-white border border-white/[0.1]
        transition-all duration-300 ease-out
        hover:border-white/[0.18]
        hover:shadow-[0_0_40px_${hexToRgba(accent, 0.2)},0_4px_24px_rgba(0,0,0,0.4)]
        active:scale-[0.97]
        ${sizeClasses[size]}
        ${href ? 'no-underline' : ''}
      `}
      style={{
        '--glow-x': `${pos.x}%`,
        '--glow-y': `${pos.y}%`,
        '--glow-opacity': active ? '1' : '0',
        '--accent': accent,
        animation: active ? 'none' : 'glow-button-breathe 3s ease-in-out infinite',
      } as React.CSSProperties}
    >
      {/* ── Outer glow halo (idle breathing ring) ── */}
      <span
        aria-hidden
        className="
          absolute -inset-[2px] rounded-full pointer-events-none
          opacity-30
          transition-opacity duration-500
        "
        style={{
          background: `conic-gradient(from 0deg, transparent 0%, ${hexToRgba(accent, 0.5)} 25%, transparent 50%, ${hexToRgba(accent, 0.3)} 75%, transparent 100%)`,
          filter: 'blur(6px)',
          animation: active ? 'none' : 'glow-spin 4s linear infinite',
        }}
      />

      {/* ── Cursor-following glow layer ── */}
      <span
        aria-hidden
        className="
          absolute inset-0 rounded-full pointer-events-none
          opacity-[var(--glow-opacity)]
          transition-opacity duration-300
        "
        style={{
          background: `radial-gradient(
            350px circle at var(--glow-x) var(--glow-y),
            ${hexToRgba(accent, 0.22)},
            ${hexToRgba(accent, 0.07)} 40%,
            transparent 70%
          )`,
        }}
      />

      {/* ── Inner highlight ring (masked to edge) ── */}
      <span
        aria-hidden
        className="
          absolute inset-0 rounded-full pointer-events-none
          opacity-[var(--glow-opacity)]
          transition-opacity duration-300
        "
        style={{
          background: `radial-gradient(
            200px circle at var(--glow-x) var(--glow-y),
            ${hexToRgba(accent, 0.30)},
            transparent 60%
          )`,
          mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          maskComposite: 'exclude',
          WebkitMaskComposite: 'xor',
          padding: '1px',
        }}
      />

      {/* ── Dot grid texture ── */}
      <span
        aria-hidden
        className="absolute inset-0 rounded-full pointer-events-none opacity-[0.06]"
        style={{
          backgroundImage: 'radial-gradient(circle, white 0.5px, transparent 0)',
          backgroundSize: '4px 4px',
        }}
      />

      {/* ── Content ── */}
      <span className="relative z-10 flex items-center gap-inherit">
        {children || label}
        <svg
          className="
            w-4 h-4
            transition-all duration-300
            group-hover:translate-x-1
            group-hover:drop-shadow-[0_0_4px_rgba(255,255,255,0.3)]
          "
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </svg>
      </span>

      {/* ── Keyframes injected via style tag (runs once) ── */}
      <style>{`
        @keyframes glow-button-breathe {
          0%, 100% { box-shadow: 0 0 0 0 ${hexToRgba(accent, 0)}, 0 0 0 0 ${hexToRgba(accent, 0)}; }
          50%      { box-shadow: 0 0 18px 0 ${hexToRgba(accent, 0.12)}, 0 0 6px 0 ${hexToRgba(accent, 0.08)}; }
        }
        @keyframes glow-spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </Tag>
  );
};
