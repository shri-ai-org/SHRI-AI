/* Endless decorative animations (the gradient words, the sliding hairlines,
   the footer's drifting glass) repaint on every frame, and the glass is
   re-blurred each time it moves. Each one is paused while it is off screen,
   so only what the visitor can see does any work. Elements that mount later
   (lazy pages, the footer's form) are picked up as they appear. */
const SELECTOR = '.hh-banner, .hh-feature, .hh-title-em, .footer-tagline, .fa2-shimmer, .fgl-shape, .sh-title-em';

export function pauseOffscreen() {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.target.isConnected) { io.unobserve(e.target); continue; }
      e.target.classList.toggle('anim-off', !e.isIntersecting);
    }
  }, { rootMargin: '120px 0px' });
  const seen = new WeakSet();
  const scan = () => {
    for (const el of document.querySelectorAll(SELECTOR)) {
      if (!seen.has(el)) { seen.add(el); io.observe(el); }
    }
  };
  scan();
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(); });
  }).observe(document.body, { childList: true, subtree: true });
}
