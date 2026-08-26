import React, { useEffect, useRef, useState } from 'react';

const socialLinks = [
  { label: 'Tw', href: '#' },
  { label: 'Ig', href: '#' },
  { label: 'Be', href: '#' },
  { label: 'Li', href: '#' },
];

/**
 * Content section with:
 *  - Massive text-reveal-mask animation (clip-path driven by scroll)
 *  - Two-column grid: description left, social circles right
 *  - Decorative background year text
 */
export const AgenciaReveal: React.FC = () => {
  const revealRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [scrollRevealed, setScrollRevealed] = useState(false);

  useEffect(() => {
    const el = revealRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setRevealed(true);
          setTimeout(() => setScrollRevealed(true), 300);
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      className="relative py-32 px-8 md:px-16 lg:px-24 overflow-hidden"
      style={{ background: '#060606' }}
      id="about"
    >
      {/* ── Massive reveal text ── */}
      <div ref={revealRef} className="mb-20">
        <h2
          className={`text-reveal-mask ${revealed ? 'revealed' : ''} text-white agencia-text`}
          style={{ fontSize: 'clamp(5rem, 14vw, 14rem)', letterSpacing: '0.2em' }}
        >
          Always
        </h2>
      </div>

      {/* ── Two-column grid ── */}
      <div
        className={`scroll-reveal ${scrollRevealed ? 'revealed' : ''} grid grid-cols-1 md:grid-cols-2 gap-16 max-w-6xl mx-auto`}
      >
        {/* Left: Description */}
        <div className="max-w-md">
          <p className="text-white/60 leading-relaxed" style={{ fontSize: '0.95rem' }}>
            We are a digital design studio based in New York, focused on creating bold,
            memorable experiences for brands that refuse to blend in. Our approach merges
            minimalist aesthetics with aggressive typography to craft interfaces that demand
            attention and deliver results.
          </p>
        </div>

        {/* Right: Social links */}
        <div className="flex items-start gap-4 md:justify-end">
          {socialLinks.map((link) => (
            <a key={link.label} href={link.href} className="social-circle">
              <span className="text-xs font-medium" style={{ letterSpacing: '0.05em' }}>
                {link.label}
              </span>
            </a>
          ))}
        </div>
      </div>

      {/* ── Decorative background text ── */}
      <div
        className="agencia-deco-text absolute bottom-0 right-8 select-none pointer-events-none"
        style={{ fontSize: 'clamp(8rem, 18vw, 18rem)' }}
      >
        2026
      </div>
    </section>
  );
};
