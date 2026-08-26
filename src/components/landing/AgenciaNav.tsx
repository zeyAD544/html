import React from 'react';

/**
 * Floating glassmorphic navigation bar with three zones:
 *  - Left: Logo
 *  - Center: Pill-shaped nav menu with backdrop blur
 *  - Right: Glassmorphic CTA button
 */
export const AgenciaNav: React.FC<{
  onChat?: () => void;
}> = ({ onChat }) => {
  return (
    <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 py-5">
      {/* ── Left: Logo ── */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center">
          <span className="agencia-text text-black text-sm">Z</span>
        </div>
        <span className="agencia-text text-white text-xl tracking-[0.15em]">ZeyAD</span>
      </div>

      {/* ── Center: Pill Nav ── */}
      <div
        className="hidden md:flex items-center gap-8 px-8 py-3 rounded-full"
        style={{
          background: 'rgba(21, 21, 21, 0.8)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1px solid rgba(255, 255, 255, 0.06)',
        }}
      >
        {['Work', 'Services', 'About', 'Pricing'].map((item) => (
          <a key={item} href={`#${item.toLowerCase()}`} className="nav-link">
            {item}
          </a>
        ))}
      </div>

      {/* ── Right: Chat CTA ── */}
      <button
        onClick={onChat}
        className="flex items-center gap-3 px-5 py-2.5 rounded-full cursor-pointer"
        style={{
          background: 'rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          transition: 'all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.15)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)';
        }}
      >
        <span className="text-white text-sm font-medium">Chat</span>
        <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center transition-transform duration-300 group-hover:translate-x-1">
          <svg
            className="w-3.5 h-3.5 text-black"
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
        </div>
      </button>
    </nav>
  );
};
