const api = globalThis.browser ?? globalThis.chrome;

const MIN_WIDTH = 120;
const MIN_HEIGHT = 90;

let settings = {
  forceUnblock: true,
  overlayButton: true,
  shortcutEnabled: true,
  autoPip: false,
  autoPipReturn: true,
  shortcut: DEFAULT_SHORTCUT
};

/* ------------------------------------------------------------------ *
 * Video discovery
 * ------------------------------------------------------------------ */

/** Collect <video> elements, descending into shadow roots (custom players). */
function collectVideos(root = document, found = new Set(), depth = 0) {
  if (depth > 12) return found;

  for (const video of root.querySelectorAll('video')) found.add(video);

  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) collectVideos(el.shadowRoot, found, depth + 1);
  }
  return found;
}

function isPlaying(video) {
  return !video.paused && !video.ended && video.readyState > 2;
}

/**
 * Higher is better. Area dominates, playing state breaks ties, and an element
 * already in PiP always wins so the toggle can turn it back off.
 */
function scoreVideo(video) {
  if (video.webkitPresentationMode === 'picture-in-picture') return Number.MAX_SAFE_INTEGER;
  if (document.pictureInPictureElement === video) return Number.MAX_SAFE_INTEGER;

  const rect = video.getBoundingClientRect();
  const width = rect.width || video.videoWidth;
  const height = rect.height || video.videoHeight;
  if (width < MIN_WIDTH || height < MIN_HEIGHT) return 0;
  if (video.readyState === 0 && !video.currentSrc && !video.srcObject) return 0;

  let score = width * height;
  if (isPlaying(video)) score *= 4;
  if (video.muted && !isPlaying(video)) score *= 0.25;
  return score;
}

function bestVideo() {
  let best = null;
  let bestScore = 0;
  for (const video of collectVideos()) {
    const score = scoreVideo(video);
    if (score > bestScore) {
      best = video;
      bestScore = score;
    }
  }
  return { video: best, score: bestScore };
}

/* ------------------------------------------------------------------ *
 * Unblocking
 * ------------------------------------------------------------------ */

function unblock(video) {
  if (!settings.forceUnblock) return;
  try {
    video.removeAttribute('disablePictureInPicture');
    video.disablePictureInPicture = false;
  } catch (err) {
    /* prototype already trapped by page.js, or frozen — nothing more to do */
  }
}

function unblockAll() {
  if (!settings.forceUnblock) return;
  for (const video of collectVideos()) unblock(video);
}

function injectPageScript() {
  if (!settings.forceUnblock) return;
  try {
    const script = document.createElement('script');
    script.src = api.runtime.getURL('page.js');
    script.onload = () => script.remove();
    (document.head || document.documentElement).appendChild(script);
  } catch (err) {
    console.warn('[PiP Anywhere] could not inject page script:', err);
  }
}

/* ------------------------------------------------------------------ *
 * Toggle
 * ------------------------------------------------------------------ */

function inPip(video) {
  return video.webkitPresentationMode === 'picture-in-picture' ||
         document.pictureInPictureElement === video;
}

function togglePip(video = bestVideo().video) {
  if (!video) return { ok: false, reason: 'no-video' };

  unblock(video);

  // Safari's own API. The standard requestPictureInPicture() is not
  // implemented in WebKit, so this is the path that actually runs here.
  if (typeof video.webkitSetPresentationMode === 'function') {
    const advertised = typeof video.webkitSupportsPresentationMode === 'function' &&
      video.webkitSupportsPresentationMode('picture-in-picture');

    // Some players report PiP as unsupported even when WebKit will happily do
    // it. With forcing on we ignore that answer and try regardless.
    if (advertised || settings.forceUnblock) {
      const target = inPip(video) ? 'inline' : 'picture-in-picture';
      try {
        video.webkitSetPresentationMode(target);
        return { ok: true, mode: target };
      } catch (err) {
        return { ok: false, reason: 'webkit-rejected: ' + err.message };
      }
    }
  }

  // Standard API, for Chrome/Firefox builds of the same source.
  if (document.pictureInPictureElement === video) {
    document.exitPictureInPicture();
    return { ok: true, mode: 'inline' };
  }
  if (typeof video.requestPictureInPicture === 'function') {
    video.requestPictureInPicture().catch((err) =>
      console.warn('[PiP Anywhere] requestPictureInPicture rejected:', err));
    return { ok: true, mode: 'picture-in-picture' };
  }

  return { ok: false, reason: 'unsupported' };
}

/* ------------------------------------------------------------------ *
 * Hover button — the most reliable trigger, because the click happens
 * inside the page and therefore carries real user activation.
 * ------------------------------------------------------------------ */

let overlayHost = null;
let overlayButton = null;
let hoveredVideo = null;
let hideTimer = null;

function buildOverlay() {
  if (overlayHost) return;

  overlayHost = document.createElement('div');
  overlayHost.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;left:0;';
  const shadow = overlayHost.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = `
    button {
      display: flex; align-items: center; gap: 6px;
      font: 600 12px/1 -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
      color: #fff; background: rgba(20,20,22,.82);
      -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);
      border: 1px solid rgba(255,255,255,.18); border-radius: 8px;
      padding: 7px 10px; cursor: pointer; opacity: 0;
      transition: opacity .15s ease, transform .15s ease;
      transform: translateY(-3px);
    }
    button.visible { opacity: 1; transform: translateY(0); }
    button:hover { background: rgba(38,38,42,.92); }
    svg { display: block; }
  `;

  overlayButton = document.createElement('button');
  overlayButton.type = 'button';
  const hint = formatShortcut(settings.shortcut);
  overlayButton.title = hint ? `Picture in Picture (${hint})` : 'Picture in Picture';
  overlayButton.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1" y="2.5" width="14" height="11" rx="2" stroke="currentColor" stroke-width="1.4"/>
      <rect x="7.5" y="7.5" width="6" height="5" rx="1" fill="currentColor"/>
    </svg>
    <span>PiP</span>`;

  overlayButton.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (hoveredVideo) togglePip(hoveredVideo);
    hideOverlay();
  });

  shadow.append(style, overlayButton);
  (document.body || document.documentElement).appendChild(overlayHost);
}

function positionOverlay(video) {
  const rect = video.getBoundingClientRect();
  overlayHost.style.transform = `translate(${Math.round(rect.right - 68)}px, ${Math.round(rect.top + 12)}px)`;
}

function showOverlay(video) {
  if (!settings.overlayButton) return;
  buildOverlay();
  hoveredVideo = video;
  positionOverlay(video);
  overlayButton.classList.add('visible');
  clearTimeout(hideTimer);
}

function hideOverlay() {
  if (!overlayButton) return;
  overlayButton.classList.remove('visible');
  hoveredVideo = null;
}

function videoUnderPointer(x, y) {
  const stack = document.elementsFromPoint(x, y);
  for (const el of stack) {
    if (el instanceof HTMLVideoElement) return el;
    if (el === overlayHost) return hoveredVideo;
  }
  // Player chrome often sits above the video; fall back to a bounds test.
  for (const video of collectVideos()) {
    const rect = video.getBoundingClientRect();
    if (rect.width >= MIN_WIDTH && rect.height >= MIN_HEIGHT &&
        x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return video;
    }
  }
  return null;
}

let pointerThrottle = 0;
function onPointerMove(event) {
  if (!settings.overlayButton) return;
  const now = Date.now();
  if (now - pointerThrottle < 120) return;
  pointerThrottle = now;

  const video = videoUnderPointer(event.clientX, event.clientY);
  if (video && !inPip(video) && !document.fullscreenElement) {
    showOverlay(video);
  } else if (hoveredVideo) {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideOverlay, 400);
  }
}

/* ------------------------------------------------------------------ *
 * Auto Picture in Picture on tab switch
 *
 * Caveat: entering PiP wants transient user activation, and a tab switch
 * happens in the browser chrome, not in the page — so the page may have no
 * activation left to spend. Exiting never needs one, so the return trip is
 * always reliable. We log `navigator.userActivation` when an attempt does
 * not take, which is what tells us whether Safari is refusing.
 * ------------------------------------------------------------------ */

let autoEnteredVideo = null;

function autoEnter() {
  if (!settings.autoPip || autoEnteredVideo) return;

  const { video } = bestVideo();
  // Muted playback is nearly always an ad or a background loop — not something
  // anyone wants popped out.
  if (!video || !isPlaying(video) || video.muted || inPip(video)) return;

  const hadActivation = navigator.userActivation?.isActive;
  const result = togglePip(video);
  if (!result.ok) {
    console.warn('[PiP Anywhere] auto PiP failed:', result.reason);
    return;
  }

  autoEnteredVideo = video;

  // webkitSetPresentationMode fails silently when activation is missing, so
  // confirm rather than trust the return value. Timers are throttled in a
  // hidden tab, so this lands later than it reads.
  setTimeout(() => {
    if (autoEnteredVideo === video && !inPip(video)) {
      autoEnteredVideo = null;
      console.warn(
        '[PiP Anywhere] auto PiP did not take effect. ' +
        'navigator.userActivation.isActive was ' + hadActivation +
        ' — Safari most likely wants a recent click inside the page.'
      );
    }
  }, 500);
}

function autoExit() {
  const video = autoEnteredVideo;
  autoEnteredVideo = null;
  if (!video || !settings.autoPipReturn) return;
  if (inPip(video)) togglePip(video);
}

function onVisibilityChange() {
  if (document.hidden) autoEnter();
  else autoExit();
}

/* ------------------------------------------------------------------ *
 * Wiring
 * ------------------------------------------------------------------ */

globalThis.__pipAnywhere = {
  probe: () => ({ score: bestVideo().score }),
  toggle: () => togglePip()
};

function onKeyDown(event) {
  if (!settings.shortcutEnabled) return;
  if (!eventMatchesShortcut(event, settings.shortcut)) return;

  const target = event.target;
  const editing = target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
  if (editing) return;

  event.preventDefault();
  togglePip();
}

const observer = new MutationObserver(() => unblockAll());

async function init() {
  try {
    settings = await api.runtime.sendMessage({ type: 'get-settings' }) ?? settings;
  } catch (err) {
    /* background not ready yet — defaults are fine */
  }

  injectPageScript();
  unblockAll();

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributeFilter: ['disablepictureinpicture']
  });

  document.addEventListener('visibilitychange', onVisibilityChange);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('mousemove', onPointerMove, { passive: true });
  document.addEventListener('scroll', () => hoveredVideo && positionOverlay(hoveredVideo), { passive: true, capture: true });

  api.storage.onChanged.addListener((changes) => {
    for (const [key, { newValue }] of Object.entries(changes)) settings[key] = newValue;
    if (!settings.overlayButton) hideOverlay();
  });
}

init();

/* ------------------------------------------------------------------ *
 * Netflix subtitles in PiP
 * ------------------------------------------------------------------ *
 * Netflix draws subtitles as HTML on top of the <video>, and Safari's PiP
 * window only shows the <video> itself. This mirrors the visible subtitle
 * text into a real TextTrack on the video; Safari renders text tracks
 * natively in PiP. The track is only "showing" while in PiP, so it never
 * doubles up with Netflix's own overlay in the page.
 *
 * Text subtitles only: languages Netflix ships as images can't be copied.
 */
(() => {
  if (!/(^|\.)netflix\.com$/.test(location.hostname)) return;
  if (globalThis.__pipAnywhereSubtitles) return;
  globalThis.__pipAnywhereSubtitles = true;

  const SUBTITLE_SELECTOR = '.player-timedtext';
  const HOLD = 1.2;       // seconds a cue stays alive after we last saw its text
  const MAX_SPAN = 12;    // hard cap, so stale text can never linger longer
  const MAX_CUES = 60;
  const INSTANCE_ID = Math.random().toString(36).slice(2);

  let video = null;
  let track = null;
  let activeCue = null;
  let activeStart = 0;
  let lastText = '';
  let pending = null;

  const inPip = (v) => !!v && v.webkitPresentationMode === 'picture-in-picture';

  function isVisible(el) {
    try {
      if (typeof el.checkVisibility === 'function') {
        return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      }
    } catch (err) { /* fall through */ }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  /** Text of the subtitle lines that are actually showing right now. */
  function currentSubtitleText() {
    const root = document.querySelector(SUBTITLE_SELECTOR);
    if (!root || !isVisible(root)) return '';

    const lines = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = (n.nodeValue || '').trim();
      if (t && n.parentElement && isVisible(n.parentElement)) lines.push(t);
    }
    // Netflix can render a line twice (outline + fill); drop exact repeats.
    return lines.filter((l, i) => lines.indexOf(l) === i).join('\n');
  }

  /** Safari only repaints PiP captions reliably after a mode change. */
  function repaint() {
    if (!track || track.mode !== 'showing') return;
    track.mode = 'hidden';
    track.mode = 'showing';
  }

  function applyMode() {
    if (track) track.mode = inPip(video) ? 'showing' : 'hidden';
  }

  function clearActive() {
    if (activeCue && track) {
      try { track.removeCue(activeCue); } catch (err) { /* already gone */ }
    }
    activeCue = null;
    lastText = '';
  }

  function resetAll() {
    if (!track) return;
    for (const cue of Array.from(track.cues || [])) track.removeCue(cue);
    activeCue = null;
    lastText = '';
    repaint();
  }

  function attach(v) {
    if (video === v) return;
    video = v;
    track = null;
    activeCue = null;
    lastText = '';
    if (!video) return;

    // If another copy of this script owns this video, stay out of the way.
    const owner = video.getAttribute('data-pip-anywhere-subs');
    if (owner && owner !== INSTANCE_ID) return;
    video.setAttribute('data-pip-anywhere-subs', INSTANCE_ID);

    track = video.addTextTrack('captions', 'PiP Anywhere subtitles', 'und');
    applyMode();

    video.addEventListener('webkitpresentationmodechanged', () => { applyMode(); update(); });
    video.addEventListener('seeking', () => { resetAll(); update(); });
    video.addEventListener('seeked', update);
    video.addEventListener('emptied', resetAll);
    // timeupdate keeps the cue's lifetime fresh and works while the page is
    // in the background, unlike requestAnimationFrame.
    video.addEventListener('timeupdate', update);
    video.addEventListener('pause', update);
    video.addEventListener('playing', update);
  }

  function update() {
    pending = null;

    const v = document.querySelector('video');
    if (v !== video) attach(v);
    if (!video || !track) return;

    const now = video.currentTime;
    const text = currentSubtitleText();

    if (!text) {
      // Nothing on screen: take the line away immediately.
      if (activeCue) { clearActive(); repaint(); }
      return;
    }

    if (text !== lastText) {
      if (activeCue) clearActive();
      lastText = text;
      activeStart = now;
      activeCue = new VTTCue(now, now + HOLD, text);
      track.addCue(activeCue);
      repaint();

      const cues = track.cues;
      if (cues && cues.length > MAX_CUES) {
        for (const old of Array.from(cues).slice(0, cues.length - MAX_CUES)) {
          if (old !== activeCue) track.removeCue(old);
        }
      }
      return;
    }

    // Same line still on screen: keep the cue alive a little longer.
    if (activeCue) {
      const end = Math.min(now + HOLD, activeStart + MAX_SPAN);
      if (end > activeCue.endTime || end < activeCue.endTime - 0.5) activeCue.endTime = end;
    }
  }

  function schedule() {
    if (pending !== null) return;
    pending = setTimeout(update, 0);
  }

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['style', 'class']
  });

  schedule();
})();
