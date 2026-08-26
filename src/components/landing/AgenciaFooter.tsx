import React from 'react';

const links = ['Privacy', 'Terms', 'Contact'];

/**
 * Clean, minimal footer with top border, copyright, and utility links.
 */
export const AgenciaFooter: React.FC = () => {
  return (
    <footer
      className="relative px-8 md:px-16 py-8 flex items-center justify-between"
      style={{ borderTop: '1px solid rgba(255, 255, 255, 0.05)' }}
    >
      {/* ── Copyright ── */}
      <span
        className="text-white/30 uppercase"
        style={{ fontSize: '0.65rem', letterSpacing: '0.15em' }}
      >
        &copy; 2026 ZeyAD. All rights reserved.
      </span>

      {/* ── Utility links ── */}
      <div className="flex items-center gap-6">
        {links.map((link) => (
          <a key={link} href={`#${link.toLowerCase()}`} className="nav-link">
            {link}
          </a>
        ))}
      </div>
    </footer>
  );
};
