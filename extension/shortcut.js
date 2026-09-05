/**
 * Shared shortcut helpers. Loaded by both the popup and the content script,
 * so the combination that gets recorded is matched by exactly the same rules.
 */
const DEFAULT_SHORTCUT = { code: 'KeyP', alt: true, ctrl: false, meta: false, shift: false };

/** A shortcut needs a real modifier, or it would fire while typing. */
function isValidShortcut(shortcut) {
  return Boolean(shortcut?.code) && (shortcut.alt || shortcut.ctrl || shortcut.meta);
}

function shortcutFromEvent(event) {
  return {
    code: event.code,
    alt: event.altKey,
    ctrl: event.ctrlKey,
    meta: event.metaKey,
    shift: event.shiftKey
  };
}

function eventMatchesShortcut(event, shortcut) {
  if (!isValidShortcut(shortcut)) return false;
  return event.code === shortcut.code &&
         event.altKey === !!shortcut.alt &&
         event.ctrlKey === !!shortcut.ctrl &&
         event.metaKey === !!shortcut.meta &&
         event.shiftKey === !!shortcut.shift;
}

/** Turn a KeyboardEvent.code into something a person recognises. */
function keyLabel(code) {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return code.slice(6);
  if (code.startsWith('Arrow')) return { Up: '↑', Down: '↓', Left: '←', Right: '→' }[code.slice(5)];
  return { Space: '␣', Period: '.', Comma: ',', Slash: '/', Backslash: '\\',
           Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
           Minus: '-', Equal: '=', Backquote: '`', Enter: '↩', Escape: '⎋' }[code] || code;
}

function formatShortcut(shortcut) {
  if (!isValidShortcut(shortcut)) return '';
  return (shortcut.ctrl ? '⌃' : '') + (shortcut.alt ? '⌥' : '') +
         (shortcut.shift ? '⇧' : '') + (shortcut.meta ? '⌘' : '') +
         keyLabel(shortcut.code);
}
