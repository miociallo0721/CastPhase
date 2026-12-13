# Contributing to CastPhase

Use Node.js 24, npm, zip and unzip. Run commands from the repository root.

```sh
npm ci
npm run build
npm run lint
npm run colors
npm test
node tests/package.mjs
```

Load `dist/` in Chromium developer mode. Reload the extension after rebuilding. The installable archive is `release/CastPhase.zip`. The package check compares every member with the built extension and verifies manifest versions.

## Project layout

- `src/` contains the extension, matcher, player control and mixer. See [architecture](docs/DESIGN.md).
- `public/` contains the manifest, HTML, styles and packaged icons. Edit source files, then rebuild `dist/`.
- `design/tokens.mjs` generates the theme CSS. Use `node assets/icons.mjs` and `node assets/promo.mjs` to regenerate brand assets.
- `tests/` contains deterministic fixtures, worklet simulations and Chromium integration tests. Results go to `artifacts/results/`, screenshots to `artifacts/screenshots/` and appearance audits to `artifacts/appearance/`. These directories are ignored. Review screenshots before promoting them to `assets/`.

## Browser and media checks

On Linux, install xdotool, Xvfb, xauth, FFmpeg with MP3 encoding and espeak-ng. Install Chromium with `npx playwright install --with-deps chromium`. Use an isolated display and run timing-sensitive tests sequentially. The fixture uses a temporary profile with sandboxing disabled for container execution. Use it only for the local test pages.

```sh
npm run background
node tests/player.mjs
SPEECH=1 xvfb-run -a -s '-screen 0 1500x1000x24' npm run browser
```

Repeat the browser command with the environment flags below in place of `SPEECH=1`.

| Flags | Coverage |
| --- | --- |
| `CLOCKED=1` | Scheduled audio, rapid edits and multi-panel control |
| `REVERSE=1` | Audio-led matching and native picture adjustment |
| `VISUAL=1 REVERSE=1` | Visual matching, delayed window and original player |
| `VISUAL=1 PLUS=1 INTERRUPT=1` | Independent verification, frozen input and recovery |
| `AUDIT=1` | Popup, console, keyboard focus, themes and three-source presets |

Use `npm run soak` for accelerated worklet simulation. `LIVE_SECONDS=10800` runs a real-time browser session with the local fixture. Report rejections, timeouts, source-clock slip and applied delay separately. Internal estimates cannot establish physical playback accuracy.

## Pull requests

Keep changes focused. Include a reproducible case and preserve existing confidence checks. Format touched files with Prettier. Avoid remote scripts, new permissions and persistent media. Review dependency licenses and run `npm audit` when updating packages. Never include private media or tab information in issues.

Version tags run the verification workflow. GitHub Releases distribute the extension ZIP. No browser store publication is configured.


Build the tagged commit with Node 24 and Info-ZIP. Commit both dist and the reproducible ZIP. CI compares a clean rebuild against both tracked outputs. A matching vX.Y.Z tag runs the release job after all checks. It checks the manifest version, CI digest and tracked bytes before attaching the verified archive and its SHA256SUMS to a draft. Existing assets are downloaded and compared, never silently replaced. Publish the draft only after verification. The former release-event uploader has been removed.
