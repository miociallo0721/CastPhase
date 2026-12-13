# Development guide

Use Node 24, npm ci, npm run lint, npm test and npm run build. The last step uses esbuild and the system zip utility. Load dist as an unpacked extension. Reload after rebuilding. Format with npx prettier --write src tests. Keep remote scripts, persistent content permissions and raw recordings out of the extension.

On Linux install Chromium via npx playwright install --with-deps chromium. Install xdotool, xvfb, xauth and zip. Use an isolated display without other windows. Run xvfb-run -a -s '-screen 0 1500x1000x24' npm run browser. The test uses a temporary browser profile with sandbox disabled for the container and serves only its loopback fixture. Do not reuse it for normal browsing. Set VISUAL=1 to test video or add SLOW=1 for the challenging slow-motion case. The latter can time out. npm run speech requires espeak-ng and FFmpeg with MP3 encoding. COMPETING=1 npm test repeats the intentionally competing-signal experiment. Tests regenerate result files. Inspect all counts, including rejections.

Use small PRs with a deterministic regression and signed ground truth. Run npm audit and review package-lock license changes. Playwright can regenerate icons and promotions with node assets/icons.mjs and node assets/promo.mjs. The CI workflow prepares a draft GitHub Release on version tags. No store publication is configured.

For background regression testing run npm run background. The default bilingual fixture shares only the bed. CONTROL=1 shares the voice and changes the bed. DUEL=1 places the same voice at a competing offset. DRY=1 removes the bed. SPEECH=1 npm run browser adds independent centered English and French TTS to a shared stereo bed and checks that the side path actually won. Avoid running CPU-intensive encoders during browser timing measurements.

## Appearance regression

Run npm run colors to check the design tokens and regenerate docs/contrast.csv. Build before testing. Run SPEECH=1 xvfb-run -a -s '-screen 0 1500x1000x24' npm run appearance with the same Linux dependencies as the browser and speech suites. The default output is artifacts/appearance. AUDIT_DIR overrides it. The headed browser starts in a temporary profile, captures local tabs using the actual toolbar shortcut and saves both extension views. Do not interact with the test display during capture. A lock timeout fails the test.

Modify design/tokens.mjs to change palette roles. The build emits literal sRGB values in dist/tokens.css. Culori runs only in Node. Keep the brand SVG fixed across collections. Rebuild icons with node assets/icons.mjs before building the package. Regenerate the promotional assets with node assets/promo.mjs after capturing the new console.

Run `node tests/player.mjs` for real media-element controls in Chromium. With Xvfb, xdotool and FFmpeg available, `REVERSE=1 npm run browser` exercises negative offset detection on two synthetic WebM streams. `SHOTS=1 VISUAL=1 npm run browser` also captures the six popup variants. Run browser and benchmark jobs sequentially on limited CPUs. Timing failures are meaningful and should be reported separately from player-control assertions.

For the 0.11 checks run `npm run soak` to exercise three simulated hours in the production worklet. For wall-clock testing run `LIVE_SECONDS=10800 npm run browser` on an otherwise idle machine with a display. This logs progress, synchronization state, timestamp gaps and worker time. Use `VISUAL=1 PLUS=1 INTERRUPT=1 npm run browser` to test the picker, saved mix, voice sliders, toolbar badge, residual check and a frozen source. `VISUAL=1 npm run reverse` runs the WebM fixture with a changing image and real seeks. Keep the browser in the foreground during automation.
