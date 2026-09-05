/**
 * Runs in the PAGE world (not the isolated content-script world) so it can
 * patch prototypes before the site's player does. Sites like Netflix set
 * `disablePictureInPicture` on their <video> and re-apply it whenever the
 * player re-renders — patching here means they never get it set at all.
 */
(() => {
  if (globalThis.__pipAnywherePagePatched) return;
  globalThis.__pipAnywherePagePatched = true;

  const BLOCKED_ATTR = 'disablepictureinpicture';

  try {
    Object.defineProperty(HTMLVideoElement.prototype, 'disablePictureInPicture', {
      get() { return false; },
      set() { /* swallowed on purpose */ },
      configurable: true,
      enumerable: true
    });
  } catch (err) {
    // Some players freeze the prototype; the attribute traps below still help.
  }

  const nativeSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (this instanceof HTMLVideoElement && String(name).toLowerCase() === BLOCKED_ATTR) return;
    return nativeSetAttribute.call(this, name, value);
  };

  const nativeSetAttributeNS = Element.prototype.setAttributeNS;
  Element.prototype.setAttributeNS = function (ns, name, value) {
    if (this instanceof HTMLVideoElement && String(name).toLowerCase() === BLOCKED_ATTR) return;
    return nativeSetAttributeNS.call(this, ns, name, value);
  };
})();
