# 0.10.0 verification

Linux, Chromium 160.0.8195.19, local synthetic media. The matching worker, DSP implementation and delay worklet are unchanged. The popup uses a 378 px surface, 12.5 px base type and 13 px source titles. Sync details contain the existing ruler, numerical entry and per-channel settings. Output volume scales the current mix without overwriting individual gains. The toolbar settings button opens the console and appearance controls.

| Test | Observation |
| --- | --- |
| TypeScript, ESLint, worklet simulation, signal tests and palette checks | Passed. 402 palette assertions. The historical benchmark files refer to their original environment. |
| Two captured feeds, English and French synthesized commentary over the same background | A complete browser run passed, including side-channel matching, worker restart, keyboard and pointer controls, language selection, mixing, swap, navigation and release. Nominal 750 ms, observed applied delay 831.17 ms at the first accepted snapshot. |
| Motion fixture and popup regression | Passed. Nominal 800 ms, applied 600 ms at the first accepted snapshot. Checked six popup palettes, output volume, routing and disclosure. The screenshots show actual states at different instants. |
| Standalone Chromium media element | Passed seek range, seek verification, temporary rate change and cancellation, pause and automatic resume, cancellation, simulated player catch-up and missing player checks. |
| Two WebM tabs with the picture ahead | Negative match, real seekable-range probe and nonblank decoded VP8 window observed. Full sequence through closing the window, reacquiring and applying subsequent native controls did not consistently pass. |

Four initial speech runs timed out before a lock. The passing harness used a 44.1 kHz playback context for the 48 kHz test buffer and avoided drawing video in audio-only tests. Some earlier runs overlapped CPU-intensive tests. The cause of the variability is unresolved. The reverse test also lost stable evidence after viewer closure, so the extension withheld the next action. No matching threshold was relaxed. These are individual observations, not percentile estimates or measurements of physical output alignment.

No real DRM service, public live DVR, physical output loopback, Edge, macOS, Windows, sustained 720p performance or multi-hour session was verified. Older visual audits and performance reports are historical. For reproduction see [the test instructions](../CONTRIBUTING.md).
