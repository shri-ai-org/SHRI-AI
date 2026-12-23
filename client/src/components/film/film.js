// Shri AI film player: the narrated demo film in a branded pop-up with its own controls, chapters and end screen.
// One file, kept identical in two places: server/DeepISLES_MRI/app/static/film.js (the demo page) and
// client/src/components/film/film.js (shri-ai.org). No framework and no inline styles (the demo's CSP allows only its own
// files; progress is set with style.setProperty, which CSP allows). Styles: film.css.
//
// Use: any <button data-film ...> opens it, with
//   data-film-src, data-film-webm (optional VP9 copy), data-film-poster, data-film-title, data-film-sub, data-film-logo, data-film-length ("0:39"),
//   data-film-chapters ('[{"t":0,"name":"Intro"},...]'), data-film-cta ("label|href"; no href: the button closes the player)
// or call openFilm({ src, poster, title, sub, logo, length, chapters, cta: { label, href } }, opener) from code.

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L18.8 12z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.8 5h3.6v14H6.8zM13.6 5h3.6v14h-3.6z"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.3h3.6L11.8 5v14l-4.7-4.3H3.5z"/><path class="sf-s" d="M15.3 8.8a4.5 4.5 0 010 6.4M18.1 6a8.4 8.4 0 010 12"/></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.3h3.6L11.8 5v14l-4.7-4.3H3.5z"/><path class="sf-s" d="M15.6 9.4l5.2 5.2M20.8 9.4l-5.2 5.2"/></svg>',
  full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sf-s" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
  unfull: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sf-s" d="M9 4v5H4M15 4v5h5M15 20v-5h5M9 20v-5H4"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sf-s" d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  replay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sf-s" d="M4.6 12a7.4 7.4 0 102.2-5.3M4.4 4.2v4.6H9"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sf-s" d="M5 12h14M13 6l6 6-6 6"/></svg>',
};
const clock = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

let ui = null;  // the player, built once on first open

function build() {
  const d = make('dialog', 'sf');
  d.setAttribute('aria-labelledby', 'sf-title');
  d.innerHTML = `
  <div class="sf-sheet">
    <header class="sf-head">
      <img class="sf-logo" alt="" width="30" height="48" draggable="false">
      <div class="sf-titles"><h2 class="sf-title" id="sf-title"></h2><p class="sf-sub"></p></div>
      <span class="sf-chip">${ICON.sound}<span class="sf-chip-t"></span></span>
      <button type="button" class="sf-btn sf-x" aria-label="Close the video">${ICON.close}</button>
    </header>
    <div class="sf-media">
    <div class="sf-stage" data-state="idle">
      <video class="sf-video" playsinline preload="none"></video>
      <button type="button" class="sf-big" aria-label="Play">${ICON.play}</button>
      <span class="sf-spin" aria-hidden="true"></span>
      <p class="sf-error" role="alert" hidden>The video could not be loaded. Check the connection and try again.</p>
      <div class="sf-end">
        <p class="sf-end-t">That was the AI demo</p>
        <div class="sf-end-b"><button type="button" class="sf-pill sf-replay">${ICON.replay}<span>Replay</span></button><a class="sf-pill sf-cta"></a></div>
      </div>
    </div>
      <div class="sf-bar">
        <div class="sf-scrub" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0">
          <div class="sf-track"><i class="sf-buf"></i><i class="sf-prog"></i><span class="sf-ticks"></span></div>
          <span class="sf-knob"></span><span class="sf-tip" aria-hidden="true"><b></b><span></span></span>
        </div>
        <div class="sf-row">
          <button type="button" class="sf-btn sf-play" aria-label="Play">${ICON.play}</button>
          <span class="sf-time"><span class="sf-cur">0:00</span><span class="sf-of"> / </span><span class="sf-dur">0:00</span></span>
          <span class="sf-now"></span>
          <span class="sf-vol"><button type="button" class="sf-btn sf-mute" aria-label="Mute">${ICON.sound}</button><input class="sf-volr" type="range" min="0" max="1" step="0.05" value="1" aria-label="Volume"></span>
          <button type="button" class="sf-btn sf-fs" aria-label="Full screen">${ICON.full}</button>
          <button type="button" class="sf-btn sf-x2" aria-label="Close the video">${ICON.close}</button>
        </div>
      </div>
    </div>
    <nav class="sf-chaps" aria-label="Chapters"><ol></ol></nav>
  </div>`;
  document.body.append(d);
  const q = s => d.querySelector(s);
  ui = { d, media: q('.sf-media'), stage: q('.sf-stage'), v: q('.sf-video'), big: q('.sf-big'), play: q('.sf-play'), mute: q('.sf-mute'), volr: q('.sf-volr'), fs: q('.sf-fs'),
    scrub: q('.sf-scrub'), track: q('.sf-track'), ticks: q('.sf-ticks'), tip: q('.sf-tip'), cur: q('.sf-cur'), dur: q('.sf-dur'), now: q('.sf-now'),
    chaps: q('.sf-chaps ol'), cta: q('.sf-cta'), replay: q('.sf-replay'), error: q('.sf-error'), opts: null, chapters: [], raf: 0, drag: false };
  wire();
}

function wire() {
  const { d, stage, v } = ui;
  const toggle = () => (v.paused || v.ended ? go() : v.pause());
  ui.big.onclick = go; ui.play.onclick = toggle;
  d.querySelector('.sf-x').onclick = closeFilm; d.querySelector('.sf-x2').onclick = closeFilm;
  d.addEventListener('click', e => { if (e.target === d) closeFilm(); });  // a click on the dimmed page around the player
  d.addEventListener('close', stopped);
  d.addEventListener('cancel', () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
  ui.replay.onclick = () => { v.currentTime = 0; go(); };
  ui.cta.addEventListener('click', e => { if (!ui.cta.getAttribute('href')) { e.preventDefault(); closeFilm(); } });
  ui.cta.addEventListener('keydown', e => { if (!ui.cta.getAttribute('href') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); closeFilm(); } });

  // the picture: a click or tap plays or pauses
  v.addEventListener('click', toggle);
  for (const ev of ['play', 'pause', 'playing', 'waiting', 'ended', 'seeking', 'seeked']) v.addEventListener(ev, shown);
  v.addEventListener('loadedmetadata', () => { ticks(); paint(); });
  v.addEventListener('durationchange', paint);
  // the buffered line: also once the length is known (a small film can arrive whole before that), and on every paint
  for (const ev of ['progress', 'durationchange', 'loadedmetadata', 'canplaythrough']) v.addEventListener(ev, buffered);
  v.addEventListener('timeupdate', () => { if (!ui.raf) paint(); });
  v.addEventListener('volumechange', sound);
  v.addEventListener('error', () => { if (v.getAttribute('src')) { ui.error.hidden = false; stage.dataset.state = 'error'; } });

  // sound
  ui.mute.onclick = () => { v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 0.6; };
  ui.volr.addEventListener('input', () => { v.volume = +ui.volr.value; v.muted = v.volume === 0; });

  // full screen: the film with its controls where the browser allows it, the phone's own player on an iPhone
  ui.fs.onclick = () => {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    if (ui.media.requestFullscreen) ui.media.requestFullscreen().catch(() => {}); else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
  };
  document.addEventListener('fullscreenchange', () => {
    const on = document.fullscreenElement === ui.media; ui.fs.innerHTML = on ? ICON.unfull : ICON.full;
    ui.fs.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
  });

  // the scrubber: drag, click, hover for the time and chapter, and the keyboard (from the dialog's handler below)
  const at = e => { const r = ui.track.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
  ui.scrub.addEventListener('pointerdown', e => {
    if (!length()) return; ui.drag = true; ui.scrub.setPointerCapture(e.pointerId); seekTo(at(e) * length()); ui.media.classList.add('sf-dragging');
  });
  ui.scrub.addEventListener('pointermove', e => {
    if (!length()) return; const f = at(e); tip(f);
    if (ui.drag) seekTo(f * length());
  });
  const end = () => { ui.drag = false; ui.media.classList.remove('sf-dragging'); };
  ui.scrub.addEventListener('pointerup', end); ui.scrub.addEventListener('pointercancel', end);
  ui.scrub.addEventListener('pointerleave', () => ui.tip.classList.remove('on'));

  d.addEventListener('keydown', e => {
    const t = e.target, key = e.key.toLowerCase();
    if (t.matches && t.matches('input[type=range]')) return;
    const onButton = t.closest && t.closest('button, a');
    if ((key === ' ' || key === 'k') && !(key === ' ' && onButton)) { e.preventDefault(); toggle(); }
    else if (key === 'arrowleft' || key === 'arrowright') { e.preventDefault(); seekTo(v.currentTime + (key === 'arrowleft' ? -5 : 5)); }
    else if ((key === 'home' || key === 'end') && t === ui.scrub) { e.preventDefault(); seekTo(key === 'home' ? 0 : length()); }
    else if (key === 'm') ui.mute.click();
    else if (key === 'f') ui.fs.click();
  });
}

function length() { const v = ui.v; return isFinite(v.duration) && v.duration > 0 ? v.duration : 0; }
function seekTo(s) { const L = length(); if (!L) return; ui.v.currentTime = Math.min(L - 0.05, Math.max(0, s)); paint(); }
function go() { ui.error.hidden = true; const p = ui.v.play(); if (p) p.catch(() => shown()); }

function shown() {
  const { v, stage } = ui;
  const state = v.ended ? 'ended' : v.paused ? 'paused' : v.readyState < 3 && !v.paused ? 'waiting' : 'playing';
  if (stage.dataset.state !== 'error') stage.dataset.state = state;
  const playing = state === 'playing' || state === 'waiting';
  ui.play.innerHTML = playing ? ICON.pause : ICON.play; ui.play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  ui.big.setAttribute('aria-label', state === 'ended' ? 'Play again' : 'Play');
  cancelAnimationFrame(ui.raf); ui.raf = 0;
  if (playing && !still.matches) { const loop = () => { paint(); ui.raf = requestAnimationFrame(loop); }; ui.raf = requestAnimationFrame(loop); }
  paint();
}

function paint() {
  const { v } = ui, L = length() || ui.opts?.seconds || 0, t = v.currentTime || 0, f = L ? Math.min(1, t / L) : 0;
  ui.media.style.setProperty('--p', f.toFixed(4));  // on .sf-media: the bar is beside the stage, not in it
  buffered();
  ui.cur.textContent = clock(t); ui.dur.textContent = L ? clock(L) : (ui.opts?.length || '0:00');
  ui.scrub.setAttribute('aria-valuemax', String(Math.round(L))); ui.scrub.setAttribute('aria-valuenow', String(Math.round(t)));
  const c = chapterAt(t); ui.scrub.setAttribute('aria-valuetext', `${clock(t)} of ${clock(L)}${c ? ', ' + c.name : ''}`);
  if (ui.now.textContent !== (c ? c.name : '')) ui.now.textContent = c ? c.name : '';
  [...ui.chaps.children].forEach((li, i) => { const on = ui.chapters[i] === c; const b = li.firstElementChild; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); if (on && ui.d.open) b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: still.matches ? 'auto' : 'smooth' }); } });
}
function buffered() {
  const { v } = ui, L = length(); if (!L) return; let end = 0;
  for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 0.5) end = Math.max(end, v.buffered.end(i));
  ui.media.style.setProperty('--b', Math.min(1, end / L).toFixed(4));
}
function sound() {
  const { v } = ui, off = v.muted || v.volume === 0;
  ui.mute.innerHTML = off ? ICON.muted : ICON.sound; ui.mute.setAttribute('aria-label', off ? 'Unmute' : 'Mute');
  ui.volr.value = off ? 0 : v.volume; ui.volr.style.setProperty('--v', off ? 0 : v.volume);
}
function chapterAt(t) { let c = null; for (const ch of ui.chapters) if (t + 0.05 >= ch.t) c = ch; return c; }
function tip(f) {
  const L = length(), t = f * L, c = chapterAt(t);
  ui.tip.firstElementChild.textContent = clock(t); ui.tip.lastElementChild.textContent = c ? c.name : '';
  ui.tip.style.setProperty('--x', f.toFixed(4)); ui.tip.classList.add('on');
}
function ticks() {
  const L = length(); ui.ticks.replaceChildren();
  if (!L) return;
  for (const c of ui.chapters) { if (c.t <= 0.2) continue; const i = make('i'); i.style.setProperty('--x', Math.min(1, c.t / L).toFixed(4)); ui.ticks.append(i); }
}

function stopped() {
  const { v } = ui; v.pause(); cancelAnimationFrame(ui.raf); ui.raf = 0;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  document.documentElement.classList.remove('sf-lock');
}

export function closeFilm() { if (ui && ui.d.open) { ui.d.close(); stopped(); } }

export function openFilm(opts, opener) {
  if (!ui) build();
  const { d, v } = ui;
  ui.opts = opts; ui.chapters = (opts.chapters || []).slice().sort((a, b) => a.t - b.t);
  d.querySelector('.sf-title').textContent = opts.title || 'Demo film';
  d.querySelector('.sf-sub').textContent = opts.sub || '';
  d.querySelector('.sf-sub').hidden = !opts.sub;
  const logo = d.querySelector('.sf-logo'); logo.hidden = !opts.logo; if (opts.logo) logo.src = opts.logo;
  d.querySelector('.sf-chip-t').textContent = [opts.length, 'Sound on'].filter(Boolean).join(' · ');
  const cta = opts.cta || { label: 'Close' };
  ui.cta.innerHTML = `<span></span>${ICON.arrow}`; ui.cta.firstElementChild.textContent = cta.label;
  if (cta.href) { ui.cta.href = cta.href; ui.cta.target = '_blank'; ui.cta.rel = 'noopener'; ui.cta.removeAttribute('role'); }
  else { ui.cta.removeAttribute('href'); ui.cta.removeAttribute('target'); ui.cta.setAttribute('role', 'button'); ui.cta.tabIndex = 0; }
  ui.chaps.replaceChildren(...ui.chapters.map(c => {
    const li = make('li'), b = make('button', 'sf-chap'); b.type = 'button';
    b.append(make('span', 'sf-chap-t'), make('span', 'sf-chap-n')); b.firstChild.textContent = clock(c.t); b.lastChild.textContent = c.name;
    b.onclick = () => { seekTo(c.t); if (v.paused) go(); };
    li.append(b); return li;
  }));
  d.querySelector('.sf-chaps').hidden = !ui.chapters.length;
  const src = pickSource(v, opts);
  if (v.getAttribute('src') !== src) { v.src = src; if (opts.poster) v.poster = opts.poster; }
  ui.error.hidden = true; ui.stage.dataset.state = 'idle'; ui.media.style.setProperty('--b', '0'); ui.media.style.setProperty('--p', '0');
  ui.opener = opener || document.activeElement;
  document.documentElement.classList.add('sf-lock');
  d.showModal();
  try { v.currentTime = 0; } catch { /* not loaded yet */ }
  paint(); sound(); ticks();
  go();
  d.querySelector('.sf-x').focus({ preventScroll: true });
}

// The film is H.264 MP4, which every Safari, Chrome, Edge and Firefox plays. A browser built without H.264
// (some Linux builds) gets the VP9 WebM copy instead, when one is given.
function pickSource(v, opts) {
  const mp4 = v.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"');
  if (!mp4 && opts.webm && v.canPlayType('video/webm; codecs="vp9, opus"')) return opts.webm;
  return opts.src;
}

function fromButton(b) {
  const g = k => b.getAttribute('data-film-' + k) || '';
  let chapters = [];
  try { chapters = JSON.parse(g('chapters') || '[]'); } catch { chapters = []; }
  const [label, href] = g('cta').split('|');
  return { src: g('src'), webm: g('webm'), poster: g('poster'), title: g('title'), sub: g('sub'), logo: g('logo'), length: g('length'), chapters,
    cta: label ? { label, href: href || '' } : null };
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-film]');
    if (b && b.getAttribute('data-film-src')) { e.preventDefault(); openFilm(fromButton(b), b); }
  });
}
