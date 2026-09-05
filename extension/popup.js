const api = globalThis.browser ?? globalThis.chrome;

const TOGGLES = {
  forceUnblock: true,
  overlayButton: true,
  shortcutEnabled: true,
  autoPip: false,
  autoPipReturn: true
};

const DEFAULTS = { ...TOGGLES, shortcut: DEFAULT_SHORTCUT };

const recorder = document.getElementById('recorder');
const primaryHint = document.getElementById('primaryHint');
let recording = false;

/* --------------------------------- settings ------------------------- */

function syncDependants() {
  const autoOn = document.getElementById('autoPip').checked;
  document.getElementById('autoPipReturn').closest('li').classList.toggle('disabled', !autoOn);
  document.getElementById('autoPipReturn').disabled = !autoOn;

  const shortcutOn = document.getElementById('shortcutEnabled').checked;
  recorder.closest('li').classList.toggle('disabled', !shortcutOn);
  recorder.disabled = !shortcutOn;
}

function paintShortcut(shortcut) {
  const label = formatShortcut(shortcut);
  recorder.textContent = label || 'Set';
  primaryHint.textContent = label;
  primaryHint.hidden = !label;
}

async function restore() {
  const settings = await api.storage.local.get(DEFAULTS);
  for (const key of Object.keys(TOGGLES)) {
    document.getElementById(key).checked = settings[key] ?? TOGGLES[key];
  }
  paintShortcut(settings.shortcut ?? DEFAULT_SHORTCUT);
  syncDependants();
}

for (const key of Object.keys(TOGGLES)) {
  document.getElementById(key).addEventListener('change', (event) => {
    api.storage.local.set({ [key]: event.target.checked });
    syncDependants();
  });
}

/* --------------------------------- recorder ------------------------- */

function stopRecording() {
  recording = false;
  recorder.classList.remove('recording');
  api.storage.local.get({ shortcut: DEFAULT_SHORTCUT }).then((s) => paintShortcut(s.shortcut));
}

recorder.addEventListener('click', () => {
  recording = true;
  recorder.classList.add('recording');
  recorder.textContent = 'Press keys…';
});

document.addEventListener('keydown', async (event) => {
  if (!recording) return;
  event.preventDefault();
  event.stopPropagation();

  if (event.key === 'Escape') return stopRecording();
  // Wait for a real key — a modifier on its own is not a shortcut.
  if (['Alt', 'Control', 'Meta', 'Shift'].includes(event.key)) return;

  const shortcut = shortcutFromEvent(event);
  if (!isValidShortcut(shortcut)) {
    recorder.textContent = 'Add ⌥ ⌃ ⌘';
    return;
  }

  await api.storage.local.set({ shortcut });
  stopRecording();
}, true);

window.addEventListener('blur', () => recording && stopRecording());

/* --------------------------------- actions -------------------------- */

document.getElementById('toggle').addEventListener('click', async () => {
  await api.runtime.sendMessage({ type: 'toggle-pip' });
  window.close();
});

// A popup can't follow ordinary links, so open them as tabs instead.
for (const link of document.querySelectorAll('a[data-url]')) {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    api.tabs.create({ url: link.dataset.url });
    window.close();
  });
}

restore();
