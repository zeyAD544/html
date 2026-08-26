import React, { useRef, useEffect, useState } from 'react';

interface FadeHeadingProps {
  /** Primary line of text */
  line1: string;
  /** Secondary line (optional) */
  line2?: string;
  /** Word/phrase to highlight with accent color */
  highlight?: string;
  /** Accent color */
  accentColor?: string;
  /** Delay before animation starts (ms) */
  delay?: number;
  /** Additional className */
  className?: string;
}

/**
 * Responsive oversized heading with:
 * - Fluid typography via clamp()
 * - Slide-in with CSS clip-path mask reveal
 * - Staggered word-by-word fade-in
 * - Highlighted accent word
 */
export const FadeHeading: React.FC<FadeHeadingProps> = ({
  line1,
  line2,
  highlight,
  accentColor = '#ef233c',
  delay = 0,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);

  /** Split text into words, wrapping the highlighted word */
  const renderWords = (text: string, lineIndex: number) => {
    const words = text.split(' ');
    return words.map((word, i) => {
      const isHighlight = highlight && word.toLowerCase().includes(highlight.toLowerCase());
      const staggerDelay = (lineIndex * words.length + i) * 60;
      return (
        <span
          key={i}
          className="inline-block"
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(100%)',
            transition: `opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1) ${staggerDelay}ms, transform 0.6s cubic-bezier(0.16, 1, 0.3, 1) ${staggerDelay}ms`,
            marginRight: '0.3em',
          }}
        >
          {isHighlight ? (
            <span className="relative inline-block">
              <span style={{ color: accentColor }}>{word}</span>
              {/* Underline accent */}
              <span
                className="absolute bottom-0 left-0 h-[3px] rounded-full"
                style={{
                  width: visible ? '100%' : '0%',
                  background: accentColor,
                  transition: `width 0.8s cubic-bezier(0.16, 1, 0.3, 1) ${staggerDelay + 300}ms`,
                  opacity: 0.6,
                }}
              />
            </span>
          ) : (
            word
          )}
        </span>
      );
    });
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Clipping mask overlay — slides in from left to right */}
      <div
        className="absolute inset-0 z-10 pointer-events-none"
        style={{
          background: '#000',
          clipPath: visible
            ? 'polygon(100% 0, 100% 0, 100% 100%, 100% 100%)'
            : 'polygon(0 0, 100% 0, 100% 100%, 0 100%)',
          transition: 'clip-path 0.9s cubic-bezier(0.77, 0, 0.175, 1)',
        }}
      />

      {/* Line 1 — primary */}
      <div
        className="overflow-hidden leading-[1.05]"
        style={{
          fontSize: 'clamp(2.2rem, 6vw, 4.5rem)',
          fontFamily: '"Manrope", "Inter", sans-serif',
          fontWeight: 800,
          letterSpacing: '-0.03em',
          color: '#FAFAFA',
        }}
      >
        {renderWords(line1, 0)}
      </div>

      {/* Line 2 — secondary */}
      {line2 && (
        <div
          className="overflow-hidden leading-[1.05] mt-1"
          style={{
            fontSize: 'clamp(2.2rem, 6vw, 4.5rem)',
            fontFamily: '"Manrope", "Inter", sans-serif',
            fontWeight: 200,
            letterSpacing: '-0.03em',
            color: '#52525B',
          }}
        >
          {renderWords(line2, 1)}
        </div>
      )}
    </div>
  );
};
