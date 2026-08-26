import React, { useEffect, useRef } from 'react';

export const StarfieldBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stars: { x: number; y: number; r: number; a: number; twinkleSpeed: number; twinklePhase: number }[] = [];
    let nova = { x: 0, y: 0, phase: 0 };
    let auroraPhase = 0;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      stars = Array.from({ length: reducedMotion ? 30 : 70 }, () => ({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: Math.random() * 0.8 + 0.15,
        a: Math.random() * 0.18 + 0.03,
        twinkleSpeed: Math.random() * 0.02 + 0.005,
        twinklePhase: Math.random() * Math.PI * 2,
      }));

      nova.x = window.innerWidth * 0.88;
      nova.y = window.innerHeight * 0.12;
    };

    const draw = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Draw nebula-like background glow (subtle colored clouds)
      if (!reducedMotion) {
        // Deep indigo nebula top-center
        const nebula1 = ctx.createRadialGradient(w * 0.4, h * 0.15, 0, w * 0.4, h * 0.15, w * 0.35);
        nebula1.addColorStop(0, 'rgba(99, 102, 241, 0.04)');
        nebula1.addColorStop(0.5, 'rgba(99, 102, 241, 0.015)');
        nebula1.addColorStop(1, 'rgba(99, 102, 241, 0)');
        ctx.fillStyle = nebula1;
        ctx.fillRect(0, 0, w, h);

        // Green aurora band near bottom
        auroraPhase += 0.003;
        const auroraY = h * 0.75 + Math.sin(auroraPhase) * 20;
        const aurora = ctx.createRadialGradient(w * 0.5, auroraY, 0, w * 0.5, auroraY, w * 0.5);
        aurora.addColorStop(0, `rgba(16, 185, 129, ${0.03 + Math.sin(auroraPhase * 0.7) * 0.01})`);
        aurora.addColorStop(0.6, 'rgba(16, 185, 129, 0.008)');
        aurora.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = aurora;
        ctx.fillRect(0, 0, w, h);

        // Rose nebula bottom-left
        const nebula3 = ctx.createRadialGradient(w * 0.15, h * 0.8, 0, w * 0.15, h * 0.8, w * 0.25);
        nebula3.addColorStop(0, 'rgba(244, 63, 94, 0.025)');
        nebula3.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = nebula3;
        ctx.fillRect(0, 0, w, h);
      }

      // Draw stars with twinkling
      for (const star of stars) {
        if (!reducedMotion) {
          star.twinklePhase += star.twinkleSpeed;
          const twinkle = 0.7 + Math.sin(star.twinklePhase) * 0.3;
          const alpha = star.a * twinkle;
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(232, 236, 247, ${alpha})`;
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(232, 236, 247, ${star.a})`;
          ctx.fill();
        }
      }

      // Nova / bright star glow (top-right)
      if (!reducedMotion) {
        nova.phase += 0.008;
        const glow = 0.3 + Math.sin(nova.phase) * 0.12;

        // Outer halo
        const halo = ctx.createRadialGradient(nova.x, nova.y, 0, nova.x, nova.y, 60);
        halo.addColorStop(0, `rgba(245, 158, 11, ${glow * 0.15})`);
        halo.addColorStop(0.4, `rgba(139, 92, 246, ${glow * 0.04})`);
        halo.addColorStop(1, 'rgba(10, 14, 26, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(nova.x, nova.y, 60, 0, Math.PI * 2);
        ctx.fill();

        // Core bright point
        const gradient = ctx.createRadialGradient(nova.x, nova.y, 0, nova.x, nova.y, 20);
        gradient.addColorStop(0, `rgba(255, 255, 255, ${glow * 0.3})`);
        gradient.addColorStop(0.3, `rgba(245, 158, 11, ${glow * 0.25})`);
        gradient.addColorStop(0.7, `rgba(139, 92, 246, ${glow * 0.06})`);
        gradient.addColorStop(1, 'rgba(10, 14, 26, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(nova.x, nova.y, 20, 0, Math.PI * 2);
        ctx.fill();

        // Subtle lens flare lines
        ctx.save();
        ctx.globalAlpha = glow * 0.06;
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(nova.x - 35, nova.y);
        ctx.lineTo(nova.x + 35, nova.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(nova.x, nova.y - 35);
        ctx.lineTo(nova.x, nova.y + 35);
        ctx.stroke();
        ctx.restore();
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
      className="pointer-events-none fixed inset-0 z-0 opacity-60"
      aria-hidden
    />
  );
};
