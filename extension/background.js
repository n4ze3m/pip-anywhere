const api = globalThis.browser ?? globalThis.chrome;

const DEFAULTS = {
  forceUnblock: true,
  overlayButton: true,
  shortcutEnabled: true,
  autoPip: false,
  autoPipReturn: true,
  shortcut: { code: 'KeyP', alt: true, ctrl: false, meta: false, shift: false }
};

async function getSettings() {
  const stored = await api.storage.local.get(DEFAULTS);
  return { ...DEFAULTS, ...stored };
}

/**
 * Ask every frame in the tab to score its best video, then tell the winning
 * frame to toggle. Two phases so a YouTube embed in an iframe wins over an
 * autoplaying ad banner in the top frame.
 */
async function togglePipInTab(tabId) {
  let probes;
  try {
    probes = await api.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => globalThis.__pipAnywhere?.probe() ?? null
    });
  } catch (err) {
    console.warn('[PiP Anywhere] probe failed:', err);
    return { ok: false, reason: 'no-access' };
  }

  const candidates = probes
    .filter((p) => p?.result?.score > 0)
    .map((p) => ({ frameId: p.frameId, score: p.result.score }))
    .sort((a, b) => b.score - a.score);

  if (candidates.length === 0) return { ok: false, reason: 'no-video' };

  const [best] = candidates;
  const [toggled] = await api.scripting.executeScript({
    target: { tabId, frameIds: [best.frameId] },
    func: () => globalThis.__pipAnywhere?.toggle() ?? { ok: false, reason: 'no-script' }
  });

  return toggled?.result ?? { ok: false, reason: 'unknown' };
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'get-settings') {
    getSettings().then(sendResponse);
    return true;
  }

  // Sent by the popup's toggle button. ⌥P and the hover badge are handled
  // inside the content script, where the event carries real user activation.
  if (msg?.type === 'toggle-pip') {
    api.tabs.query({ active: true, currentWindow: true })
      .then(([tab]) => tab?.id ? togglePipInTab(tab.id) : { ok: false, reason: 'no-tab' })
      .then((result) => {
        if (!result.ok) console.warn('[PiP Anywhere] toggle failed:', result.reason);
        sendResponse(result);
      });
    return true;
  }
});

api.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') {
    api.tabs.create({ url: api.runtime.getURL('options.html?welcome=1') });
  }
});
