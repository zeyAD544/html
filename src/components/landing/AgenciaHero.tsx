import React from 'react';

const services = ['Strategy', 'Branding', 'Web', 'Motion', 'Film', 'Digital'];

/**
 * Full-height hero section with massive display text,
 * spotlight overlay, sub-heading, glassmorphic CTA, and service row.
 */
export const AgenciaHero: React.FC<{
  onCta?: () => void;
}> = ({ onCta }) => {
  return (
    <section className="relative h-screen w-full flex flex-col items-center justify-center overflow-hidden">
      {/* ── Spotlight overlay ── */}
      <div className="agencia-spotlight" />

      {/* ── Background video placeholder (dark gradient fallback) ── */}
      <div
        className="absolute inset-0 z-0"
        style={{
          background: 'linear-gradient(180deg, #060606 0%, #0a0a0a 50%, #060606 100%)',
          filter: 'brightness(0.75)',
        }}
      />

      {/* ── Massive display text ── */}
      <div className="relative z-10 text-center px-8">
        <h1
          className="agencia-text text-white text-center select-none"
          style={{ fontSize: 'clamp(6rem, 15vw, 15rem)' }}
        >
          Agencia
        </h1>

        {/* ── Sub-heading ── */}
        <p
          className="text-white/40 font-light mt-4 max-w-md mx-auto"
          style={{ fontSize: 'clamp(0.85rem, 1.2vw, 1.1rem)', letterSpacing: '0.05em' }}
        >
          Digital design studio crafting bold experiences for brands that refuse to blend in.
        </p>

        {/* ── Glassmorphic CTA Button ── */}
        <div className="mt-12">
          <button onClick={onCta} className="agencia-btn">
            <span>Get Started</span>
            <span className="agencia-btn__circle">
              <svg
                className="w-4 h-4"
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
          </button>
        </div>
      </div>

      {/* ── Bottom service row ── */}
      <div className="absolute bottom-10 left-0 right-0 z-10">
        <div className="flex items-center justify-center gap-10 px-8 overflow-hidden">
          {services.map((s, i) => (
            <span
              key={s}
              className="service-item"
              style={{
                animation: `fade-in-up 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) ${0.6 + i * 0.1}s both`,
              }}
            >
              {s}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};
