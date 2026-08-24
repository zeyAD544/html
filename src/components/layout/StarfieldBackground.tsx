import React, { useEffect, useRef } from 'react';

export const StarfieldBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stars: { x: number; y: number; r: number; a: number }[] = [];
    let nova = { x: 0, y: 0, phase: 0 };
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      stars = Array.from({ length: reducedMotion ? 20 : 45 }, () => ({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: Math.random() * 0.7 + 0.2,
        a: Math.random() * 0.15 + 0.03,
      }));

      nova.x = window.innerWidth * 0.88;
      nova.y = window.innerHeight * 0.12;
    };

    const draw = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (const star of stars) {
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(232, 236, 247, ${star.a})`;
        ctx.fill();
      }

      if (!reducedMotion) {
        nova.phase += 0.008;
        const glow = 0.25 + Math.sin(nova.phase) * 0.1;
        const gradient = ctx.createRadialGradient(nova.x, nova.y, 0, nova.x, nova.y, 42);
        gradient.addColorStop(0, `rgba(245, 158, 11, ${glow * 0.4})`);
        gradient.addColorStop(0.5, `rgba(139, 92, 246, ${glow * 0.08})`);
        gradient.addColorStop(1, 'rgba(10, 14, 26, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(nova.x, nova.y, 42, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) rafId = requestAnimationFrame(draw);
    };

    resize();
    draw();

    const onResize = () => {
      resize();
      if (reducedMotion) draw();
    };

    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-0 opacity-50"
      aria-hidden
    />
  );
};
