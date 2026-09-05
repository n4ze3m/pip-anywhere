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


## License

MIT © Muhammed Nazeem. See [LICENSE](LICENSE).
