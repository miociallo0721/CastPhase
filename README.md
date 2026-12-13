# CastPhase

**Your screen. Your commentary. In sync.**

English · [简体中文](README.zh-CN.md) · [Download 0.12.0 development build](https://github.com/miociallo0721/CastPhase/raw/main/release/CastPhase.zip) · [Demo](assets/demo.gif)

Watch a race on one site and listen to commentary from another. CastPhase uses the engine sounds, crowd reactions or game effects shared by both broadcasts to estimate their timing difference. The commentators can speak different languages.

CastPhase runs locally in Chromium. It requires no account or server and uploads no media. [Privacy policy](PRIVACY.md)

![CastPhase mixing two local test broadcasts in Chromium](assets/console.png)

## Appearance

Use the sliders icon in the popup or the console footer to change both views. **Appearance** follows your system by default, or stays light or dark. **Color collection** switches between Signature (rose and blue), Studio (warm neutrals) and Future (cool blue and teal). Use the arrow keys on a swatch to switch collections. Changes take effect immediately, including during a live mix.

![Six CastPhase popup themes with two captured test sources](assets/collections.png)

In Signature, blue marks the reference and pink marks commentary. The lock label stays green across collections. The history plot uses a solid line for offset and a dashed line for score. [Contrast checks and visual audit](docs/APPEARANCE.md)

## Get started

1. Extract [CastPhase.zip](release/CastPhase.zip). Open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, then choose **Load unpacked**. Select the folder containing `manifest.json`. From a checkout, select `dist/` directly.
2. Play the video you want to watch with sound enabled. Open CastPhase from the toolbar or press **Alt+Shift+U**. Choose **Use this picture**. The first connected tab is the picture reference.
3. Open CastPhase in the other tab and select **Use this commentary**. Each tab needs its own authorization. Leave the players unmuted. You can close the popup.
4. Keep **Background** selected. When **In sync** appears, check a whistle, impact or gear change. The second connection selects **Commentary**. Choose **Mix** to hear both. The swap icon exchanges the two sources.
5. Choose **Stop** to release capture. Any player seek you requested stays in effect.

![Compact popup with two local sources](assets/popup.png)

## Stay in sync

- **Playing tabs** lists audible and captured tabs. Titles and icons for other tabs require optional access. Selecting a tab switches to it. Open CastPhase there to authorize capture.
**In sync** requires fresh evidence, a settled delay and an estimated residual within tolerance. The residual accounts for intentional trim. It cannot measure Bluetooth, speaker or screen latency. **Verifying** waits for fresh samples from both sources. **Holding delay** means the old delay is still playing without a current match. After an automatic rewind, CastPhase checks for excess delay and can compensate with audio after a new match.

- **Holding delay** keeps the last confirmed timing through missing evidence. A sustained shift requires repeated confirmation. The toolbar shows ✓ for a confirmed match, Ⅱ for holding, … for matching, ! for attention, M for manual and 1 for an unpaired source.
- **Sync details → Check sync** measures residual timing while holding the current tap. A positive residual means more commentary delay is needed. The result can be inconclusive. **Resync** clears previous matching evidence.
- **Console → Mix → Voice focus** adjusts the commentary channel's estimated voice and background independently. Select Mix in the route selector to hear original audio too. Centered sound effects and mono mixes can leak into the voice band. Leave both sliders at 100% to bypass.
- **Save site mix** stores local settings by site and role. **Recall saved mix on pairing** only restores clear matches. Use **Recall** to assign ambiguous tracks or skip missing sources. **Forget all** clears saved mixes. Capture and player control always need fresh consent.

## When the picture is ahead

[0.12.0 verification and release gates](docs/RELIABILITY.md)


**Align once** slows a normal-speed player to 0.95× for small gaps up to 650 ms. For larger gaps it rewinds within the available range or briefly pauses and resumes. The extension checks for live catch-up and measures again. To allow automatic corrections, opt in under **Picture options** before connecting the first tab or choose **Auto this session** when a lag appears. This applies to a single commentary source. Stop adjustment cancels temporary rate changes or pauses. Completed seeks remain in effect.

After an automatic rewind at normal speed (including **Align once**), CastPhase may briefly use 1.05× to recover an extra 100–600 ms of player delay. An explicit rewind leaves the speed alone. Changing the speed yourself takes priority.

For players without usable controls, enable video capture for delayed playback under **Picture options** before connecting. When a lead is confirmed, choose **Delayed window** and watch that window. Leave the original running. The experimental window locally re-encodes tab pixels as VP8. Source requests the current physical tab size up to 3840×2160 at 60 fps. Lower ceilings are 1080p60 and 720p30. These are requests, not guaranteed output rates. The compressed queue scales with delay and stops at 384 MiB or earlier. If overloaded, reconnect with a lower ceiling. For original HDR, resolution and player controls, use native playback. Capture and decoding add latency. Black or protected video, silent audio, inaccessible players or an overloaded device may prevent alignment. CastPhase cannot bypass DRM.

## Timing and mixing

Open **Sync details** to adjust individual tracks. Drag the ruler or use the arrow keys for 10 ms steps. Hold Shift for 1 ms. The − and + buttons move by 100 ms. Enter `0.75` or `750ms` to set the target, or `+100ms` for a relative change. Press Home on the ruler to reset trim. The readout above the meter shows the applied delay.

| What you see | What to do |
| --- | --- |
| Positive estimate | Commentary arrives early. Auto delays the audio. Use Trim for small signed corrections. |
| Negative estimate | Commentary arrives late. Choose **Align once** or use a delayed window. |
| Buffering | Wait for enough history. A 180-second offset needs more than 180 seconds of capture. |
| No reliable match | Check that both broadcasts include the same event sound. Turn off Auto for a manual delay, or reconnect with **Include video** enabled on both tabs and try Visual or Hybrid. |

The large number shows the delay already applied. The score measures similarity and has no probability interpretation. **Reacquire** clears matching evidence and retains the current delay while searching.

Open **Settings → Console** for per-source gain, pan, mute, solo, mono, RMS leveling, site presets, waveform snapshots, output spectrum, timing history and filtered diagnostic export.

## How background matching works

The Manifest V3 service worker authorizes capture. An offscreen Web Audio graph keeps the mix playing. A worker first checks the stereo channel difference, which can cancel a centered voice. For mono or insufficient stereo evidence, a spectral mask reduces the influence of speech peaks. The matcher compares changes across frequency bands and checks candidate delays in quieter moments on both feeds. This filtering affects analysis only. You still hear the original commentary.

[Architecture and signal processing](docs/DESIGN.md) · [Security](SECURITY.md)

## Test results and limits

These controlled tests used synthetic speech and generated background audio. Each row covers 40 trials. The tests reuse a small set of voices and sounds.

| Input | Result |
| --- | --- |
| Shared background, English and French commentary | 40 matched the background |
| Shared voice and background at competing offsets | 33 matched the background, 7 rejected |
| Same voice, unrelated backgrounds | 40 rejected |
| Voice alone, no background | 40 rejected |

In Linux Chromium 160, two stereo browser trials with a nominal 750 ms difference measured 754.7 and 756.8 ms. A mono trial measured 816.5 ms. These are input estimates from local test pages. Physical playback latency and live sports broadcasts remain unverified. [Full test report in Chinese](docs/REPORT.md) · [Raw data](docs/)

CastPhase uses Chromium 116+ APIs. Chrome Stable, Edge and long sessions need further testing. Each source reserves about 66 MiB for stereo history alone. Protected media may return silence or black video. Large corrections can repeat or skip content. Competing background sounds can cause false matches.

## Build and test

Install Node.js 24 and zip, then run the following from the project root.

```sh
npm ci
npm run lint
npm test
npm run build
```

The build produces `dist/` and `release/CastPhase.zip`. See the [development guide](CONTRIBUTING.md) for speech tests, Chromium automation and contribution instructions.

[MIT License](LICENSE)
