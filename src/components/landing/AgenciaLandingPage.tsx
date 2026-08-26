import React from 'react';
import { AgenciaNav } from './AgenciaNav';
import { AgenciaHero } from './AgenciaHero';
import { AgenciaReveal } from './AgenciaReveal';
import { AgenciaFooter } from './AgenciaFooter';

/**
 * Complete Agencia landing page composed of:
 *  - Floating glassmorphic nav
 *  - Full-height hero with massive text + spotlight
 *  - Scroll-reveal content section with text mask + social links
 *  - Minimal footer
 */
export const AgenciaLandingPage: React.FC<{
  onCta?: () => void;
  onChat?: () => void;
}> = ({ onCta, onChat }) => {
  return (
    <div
      className="h-screen w-screen overflow-y-auto overflow-x-hidden"
      style={{ background: '#060606' }}
    >
      <AgenciaNav onChat={onChat} />

      <main>
        <AgenciaHero onCta={onCta} />
        <AgenciaReveal />
      </main>

      <AgenciaFooter />
    </div>
  );
};
