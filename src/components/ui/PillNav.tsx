/**
 * PillNav — Collapsible pill navigation panel for ZeyAD.
 * Sits on the right side of the toolbar with an arrow toggle.
 * GSAP rising circle animation on hover.
 */

import React, { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type PillNavItem = {
  label: string;
  id: string;
  icon?: React.ReactNode;
};

interface PillNavProps {
  items: PillNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ease?: string;
  className?: string;
}

export const PillNav: React.FC<PillNavProps> = ({
  items,
  activeId,
  onSelect,
  ease = 'power3.out',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(true);

  const circleRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const tlRefs = useRef<Array<gsap.core.Timeline | null>>([]);
  const activeTweenRefs = useRef<Array<gsap.core.Tween | null>>([]);
  const navItemsRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const arrowRef = useRef<HTMLButtonElement | null>(null);

  // GSAP circle layout + hover timelines
  useEffect(() => {
    const layout = () => {
      circleRefs.current.forEach((circle, i) => {
        if (!circle?.parentElement) return;
        const pill = circle.parentElement as HTMLElement;
        const rect = pill.getBoundingClientRect();
        const { width: w, height: h } = rect;
        if (w === 0 || h === 0) return;
        const R = ((w * w) / 4 + h * h) / (2 * h);
        const D = Math.ceil(2 * R) + 2;
        const delta = Math.ceil(R - Math.sqrt(Math.max(0, R * R - (w * w) / 4))) + 1;
        const originY = D - delta;

        circle.style.width = `${D}px`;
        circle.style.height = `${D}px`;
        circle.style.bottom = `-${delta}px`;

        gsap.set(circle, { xPercent: -50, scale: 0, transformOrigin: `50% ${originY}px` });

        const label = pill.querySelector<HTMLElement>('.pill-label');
        const white = pill.querySelector<HTMLElement>('.pill-label-hover');

        if (label) gsap.set(label, { y: 0 });
        if (white) gsap.set(white, { y: h + 12, opacity: 0 });

        tlRefs.current[i]?.kill();
        const tl = gsap.timeline({ paused: true });

        tl.to(circle, { scale: 1.2, xPercent: -50, duration: 0.8, ease, overwrite: 'auto' }, 0);
        if (label) tl.to(label, { y: -(h + 8), duration: 0.6, ease, overwrite: 'auto' }, 0);
        if (white) {
          gsap.set(white, { y: Math.ceil(h + 20), opacity: 0 });
          tl.to(white, { y: 0, opacity: 1, duration: 0.6, ease, overwrite: 'auto' }, 0);
        }

        tlRefs.current[i] = tl;
      });
    };

    const raf = requestAnimationFrame(() => layout());
    window.addEventListener('resize', layout);
    if (document.fonts) document.fonts.ready.then(layout).catch(() => {});

    // Stagger entrance
    if (navItemsRef.current) {
      const listItems = navItemsRef.current.querySelectorAll('li');
      gsap.set(listItems, { opacity: 0, x: 12 });
      gsap.to(listItems, { opacity: 1, x: 0, duration: 0.4, stagger: 0.03, ease: 'power2.out', delay: 0.1 });
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', layout);
    };
  }, [items, ease, isOpen]);

  // Relayout circles when panel opens (items may have been hidden)
  useEffect(() => {
    if (isOpen) {
      const raf = requestAnimationFrame(() => {
        circleRefs.current.forEach((circle, i) => {
          if (!circle?.parentElement) return;
          const pill = circle.parentElement as HTMLElement;
          const rect = pill.getBoundingClientRect();
          const { width: w, height: h } = rect;
          if (w === 0 || h === 0) return;
          const R = ((w * w) / 4 + h * h) / (2 * h);
          const D = Math.ceil(2 * R) + 2;
          const delta = Math.ceil(R - Math.sqrt(Math.max(0, R * R - (w * w) / 4))) + 1;
          const originY = D - delta;
          circle.style.width = `${D}px`;
          circle.style.height = `${D}px`;
          circle.style.bottom = `-${delta}px`;
          gsap.set(circle, { xPercent: -50, scale: 0, transformOrigin: `50% ${originY}px` });

          const label = pill.querySelector<HTMLElement>('.pill-label');
          const white = pill.querySelector<HTMLElement>('.pill-label-hover');
          if (label) gsap.set(label, { y: 0 });
          if (white) gsap.set(white, { y: h + 12, opacity: 0 });

          tlRefs.current[i]?.kill();
          const tl = gsap.timeline({ paused: true });
          tl.to(circle, { scale: 1.2, xPercent: -50, duration: 0.8, ease, overwrite: 'auto' }, 0);
          if (label) tl.to(label, { y: -(h + 8), duration: 0.6, ease, overwrite: 'auto' }, 0);
          if (white) {
            gsap.set(white, { y: Math.ceil(h + 20), opacity: 0 });
            tl.to(white, { y: 0, opacity: 1, duration: 0.6, ease, overwrite: 'auto' }, 0);
          }
          tlRefs.current[i] = tl;
        });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isOpen, ease]);

  const handleEnter = (i: number) => {
    const tl = tlRefs.current[i];
    if (!tl) return;
    activeTweenRefs.current[i]?.kill();
    activeTweenRefs.current[i] = tl.tweenTo(tl.duration(), { duration: 0.4, ease, overwrite: 'auto' });
  };

  const handleLeave = (i: number) => {
    const tl = tlRefs.current[i];
    if (!tl) return;
    activeTweenRefs.current[i]?.kill();
    activeTweenRefs.current[i] = tl.tweenTo(0, { duration: 0.3, ease, overwrite: 'auto' });
  };

  const togglePanel = () => {
    setIsOpen(v => !v);
    // Rotate arrow
    if (arrowRef.current) {
      gsap.to(arrowRef.current, {
        rotate: isOpen ? 180 : 0,
        duration: 0.3,
        ease: 'power2.out',
      });
    }
  };

  return (
    <div ref={containerRef} className={`relative flex items-center shrink-0 ${className}`}>
      {/* Arrow toggle button */}
      <button
        ref={arrowRef}
        onClick={togglePanel}
        aria-label={isOpen ? 'Collapse navigation' : 'Expand navigation'}
        className="flex items-center justify-center w-[28px] h-[28px] rounded-full bg-white/[0.06] border border-white/[0.08] text-zinc-500 hover:text-white hover:bg-white/[0.1] transition-colors shrink-0"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>

      {/* Collapsible pill panel */}
      <div
        style={{
          width: isOpen ? 'auto' : '0px',
          opacity: isOpen ? 1 : 0,
          overflow: isOpen ? 'visible' : 'hidden',
          transition: 'width 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease',
          marginLeft: isOpen ? '6px' : '0px',
        }}
      >
        <div
          ref={navItemsRef}
          className="flex items-center rounded-full shrink-0"
          style={{
            height: '38px',
            padding: '0 6px',
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <ul className="list-none flex items-center m-0 p-0 h-full gap-0">
            {items.map((item, i) => {
              const isActive = activeId === item.id;
              return (
                <li key={item.id} role="none" className="flex items-center h-full">
                  <button
                    role="menuitem"
                    onClick={() => onSelect(item.id)}
                    className="relative overflow-hidden inline-flex items-center justify-center h-full self-center no-underline rounded-full box-border font-medium text-[10px] uppercase tracking-[0.08em] cursor-pointer transition-colors duration-200 hover:z-10 whitespace-nowrap"
                    style={{
                      background: isActive ? 'rgba(239,35,60,0.12)' : 'transparent',
                      color: isActive ? '#ef233c' : '#6B7280',
                      padding: '0 14px',
                    }}
                    onMouseEnter={() => handleEnter(i)}
                    onMouseLeave={() => handleLeave(i)}
                  >
                    <span
                      className="hover-circle absolute left-1/2 bottom-0 rounded-full z-[1] block pointer-events-none"
                      style={{ background: 'rgba(239,35,60,0.15)', willChange: 'transform' }}
                      aria-hidden="true"
                      ref={el => { circleRefs.current[i] = el; }}
                    />
                    <span className="label-stack relative inline-block leading-none z-[2] overflow-hidden py-1">
                      <span className="pill-label relative z-[2] inline-block" style={{ willChange: 'transform' }}>
                        {item.label}
                      </span>
                      <span
                        className="pill-label-hover absolute left-0 top-1 z-[3] inline-block w-full text-center"
                        style={{ color: '#ef233c', willChange: 'transform, opacity' }}
                        aria-hidden="true"
                      >
                        {item.label}
                      </span>
                    </span>
                    {isActive && (
                      <span className="absolute left-1/2 -bottom-0.5 -translate-x-1/2 w-1 h-1 rounded-full z-[4] bg-[#ef233c]" aria-hidden="true" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default PillNav;
