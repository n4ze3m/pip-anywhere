# PiP Anywhere

A free Safari extension that puts any video into Picture in Picture — including
on sites that deliberately turn it off, like Netflix.

## Why it exists

Safari can already do Picture in Picture, but you have to right-click a video
twice, and plenty of players either swallow that menu or set
`disablePictureInPicture` on the element so the option never appears. The
equivalent Chrome extensions charge for this. This one doesn't.

## Layout

```
extension/            The web extension itself — edit here
  manifest.json
  background.js       Picks the winning frame, drives the toggle
  content.js          Video discovery, unblocking, hover button, ⌥P shortcut
  page.js             Page-world prototype patches (the Netflix unblock)
  options.html/.js    Settings + Ko-fi link
  images/             Icons
PiP Anywhere/         Xcode project (the macOS app that carries the extension)
build.sh              Build and launch
```

The Xcode target references `extension/` in place, so editing a file there and
rebuilding is all you need — no need to re-run `safari-web-extension-converter`.

## Build

```sh
./build.sh            # Debug
./build.sh Release
```

Then in Safari: **Settings → Extensions → enable PiP Anywhere**, and give it
permission on the sites you want. Unsigned dev builds also need
**Develop → Allow Unsigned Extensions** (the Develop menu is enabled under
Settings → Advanced).

## Settings

All settings live in the toolbar popup — Safari buries `options_ui` where
nobody finds it, so the popup is the only surface users actually see.

| Setting | Default |
|---|---|
| Force Picture in Picture | on |
| Auto PiP on tab switch | **off** |
| Put it back when you return | on |
| Show button on hover | on |
| Keyboard shortcut (configurable) | on, <kbd>⌥</kbd><kbd>P</kbd> |

Auto PiP ships off because entering PiP wants transient user activation and a
tab switch happens in the browser chrome, not the page — so Safari may simply
decline. Leaving does not need activation, so the return trip is always
reliable. When an attempt does not take, the content script logs
`navigator.userActivation.isActive`, which is the value that says whether
Safari refused. Flip the default in the `DEFAULTS` object in
`extension/background.js` and `extension/options.js`.

## How it works

Safari does **not** implement the standard `video.requestPictureInPicture()`.
It uses WebKit's own API, so the toggle is:

```js
video.webkitSetPresentationMode('picture-in-picture' | 'inline')
```

Entering PiP needs *transient user activation*, which is why there are three
triggers rather than one:

| Trigger | Activation | Notes |
|---|---|---|
| Hover badge on the video | Real click in the page | Most reliable |
| Keyboard shortcut | Real keydown in the page | Handled by the content script |
| Popup button | Propagated through `scripting.executeScript` | Verify per Safari version |

The shortcut is deliberately *not* a manifest `commands` entry. A background
`onCommand` handler has no page activation to spend, and having both would fire
two toggles that cancel each other out. `shortcut.js` is shared by the popup's
recorder and the content script's matcher so recording and matching can't drift.

Unblocking is two layers: `content.js` strips the `disablePictureInPicture`
attribute (and re-strips it via `MutationObserver`), while `page.js` runs in the
page world and neutralises the property setter and `setAttribute`, so a player
that re-applies it on every re-render never gets it set at all. This changes
where the video draws; it does not touch DRM or decryption.

## Distribution

- **macOS:** Mac App Store, or Developer ID-signed + notarized outside it.
- Team ID: `CH4X77CJ3P` · Bundle IDs: `com.n4ze3m.pipanywhere{,.Extension}`

## Support

Free, every feature unlocked — [ko-fi.com/n4ze3m](https://ko-fi.com/n4ze3m)


## App Store naming

| Field | Limit | Value |
|---|---|---|
| App name | 30 | `Picture in Picture Anywhere` (27) |
| Subtitle | 30 | `Pop out any video in Safari` (27) |
| Keywords | 100 | `pip,popout,pop out,floating video,mini player,video player,overlay,multitask,player,window` (90) |

The name leads with the exact phrase people search, rather than the `PiP
Anywhere` brand, which nobody types. `CFBundleDisplayName` in the app's
`Info.plist` carries it, so the Xcode project keeps its short folder name and
the bundle IDs stay put.

**Trademarks:** keep `Netflix`, `YouTube` and friends out of the name,
subtitle and keywords — it is a routine rejection reason. They are fine as
factual compatibility statements in the long description, and the in-app
helper text still names Netflix because that is genuinely what users are
looking for.

## Links

[github.com/n4ze3m/pip-anywhere](https://github.com/n4ze3m/pip-anywhere) ·
[@n4ze3m](https://x.com/n4ze3m) ·
[Ko-fi](https://ko-fi.com/n4ze3m)

## License

MIT © Muhammed Nazeem. See [LICENSE](LICENSE).
