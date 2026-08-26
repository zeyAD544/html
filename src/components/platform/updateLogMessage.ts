/**
 * Update Log entry for the Agencia Red Noir release.
 * Copy this into the admin panel's Update Logs tab, or seed it via the API.
 *
 * Usage:
 *   import { AGENCIA_RELEASE_ENTRY } from './updateLogMessage';
 *   // POST to /api/update-logs with this entry
 */

export const AGENCIA_RELEASE_ENTRY = {
  title: 'Agencia Red Noir — Full Design System Overhaul',
  version: '2.0.0',
  type: 'feature' as const,
  body: `Welcome to **Agencia** — the new ZeyAD IDE design language. This is a ground-up redesign built around a luxury-brutalist aesthetic with the Red Noir color palette.

**Landing Page**
- Brand-new immersive landing page with massive Bebas Neue display typography
- Floating glassmorphic navigation bar with pill-shaped menu
- Scroll-triggered text reveal animations with clip-path masking
- Glassmorphic CTA buttons with cursor-following glow effects
- Full-height hero section with spotlight gradient overlay

**Design System**
- New Red Noir palette — all accents unified to \`#ef233c\`
- Glassmorphism primitives with \`backdrop-filter: blur(12-20px)\`
- Custom CSS variables for theme tokens, shadows, and animations
- Selection color set to vibrant red for brand consistency
- Agencia-specific utility classes for cards, buttons, and text reveals

**Chat Tab**
- File attachment button now fully functional — click the paperclip or paste images directly
- Attachment thumbnail strip with inline preview and remove controls
- Streaming thinking indicator redesigned as a glassmorphic card with animated shimmer dots and pulsing accent bar

**Agent Tab**
- Complete redesign matching the Chat panel's clean, centered layout
- Quick-start prompt cards for faster onboarding
- Active phase indicator (planning / executing / clarifying) with stop control
- Suggested prompt pills below the composer
- Thinking bubbles rebuilt as distinct glassmorphic cards — no longer inline text

**Update Logs Panel**
- Redesigned with vertical timeline layout and date-grouped entries
- Filter chips to browse by type (Features, Fixes, Improvements, Breaking)
- Staggered reveal animations for each entry
- Relative timestamps ("3h ago", "2d ago") on every entry
- Escape key dismiss, glassmorphic card styling, red theme throughout

**Polish**
- Breathing idle pulse on GlowButton for better visual affordance
- Custom accent color support on all interactive elements
- Improved empty states across all panels
- Keyboard shortcuts and better focus management`,
};
