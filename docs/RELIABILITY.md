# 0.12.0 reliability audit

Base and remote main at the start of this audit were both `ee78b14`. This is a development build. It has no physical loopback measurements. No store publication was made.

## Findings and fixes

| Area | Observed in 0.11.1 | Current implementation |
| --- | --- | --- |
| Health | The badge used a separate condition function and the compact view scraped track labels. A stable auxiliary could outlive its reference. | `health.ts`, `engine.ts`, `compact.ts`, `ui.ts` and `background.ts` share one health projection. Per-track details expose confirmed lag, applied and target taps, intentional trim, score, age and residual. |
| Continuity | The old 500 ms freshness check covered the latest frame, including static frames. An elapsed check timer could reuse earlier observations. | `evidence.ts` and `worker.ts` check input advancement, activity, request, generation and epoch. A one-second absence of activity prevents old content repeatedly voting. Check resets votes while preserving long-lag history. Explicit resets retain an unverified tap. |
| Player | Existing ID and bounded 0.95–1.05× control handled some stalls but a 1900 ms retained delay for a 1000 ms request could end as done. | `native.ts` records +900 ms and over. `correction.ts` requires new evidence and a settled output. It distinguishes compensation, insufficiency, interruption, timeout and lack of evidence. External controls release ownership. |
| Scheduling | Five times measured compute cost could exceed the five-second stability window. | Bounded cadence, a single outstanding request, slow-batch rotation, instance checks and timeout recovery. `dsp.ts` preserves global competition and matching thresholds. At 1900 ms cost the planned interval changes from 9500 to 2600 ms. |
| Timing | Each rapid step used the same old displayed target. | `alignment.ts` and `timing.ts` apply optimistic increments. The engine acknowledges panel sequences and applies deltas against current state. Three +100 ms steps from 750 ms now reach 1050 ms. Separate tests replay duplicated commands across two panels. |
| Mixer | Mono was baked into stored PCM. Ordered presets could silently assign a duplicate site to the wrong input. | `processor.ts` stores stereo and ramps the output matrix in 256 frames (5.33 ms at 48 kHz, excluding messaging). `library.ts` reads legacy formats, saves version 2 and offers explicit assignment. Missing sources can be skipped. Roles and current capture instances are rechecked. |

## Measurements

Local Linux, AMD EPYC 9V74 host with a two-CPU quota, Node 24.22.3, Playwright Chromium 160.0.8195.19 under Xvfb. The extension was loaded unpacked from dist. Browser fixtures use real tab capture with generated media. Simulations do not exercise device drivers. Measurements below are development observations from different machines and runs. They are not paired speed benchmarks.

| Synthetic matcher (12 offsets per row, ±180 s) | 0.11.1 accepted | 0.12.0 accepted | Rejected | Wrong by >20 ms | Accepted MAE / P50 / P95 / P99 (ms) |
| --- | ---: | ---: | ---: | ---: | --- |
| Interference amplitude 0 | 12 | 12 | 0% | 0 | 0 / 0 / 0 / 0 |
| 0.5 | 12 | 12 | 0% | 0 | 0 / 0 / 0 / 0 |
| 1 | 10 | 10 | 16.7% | 0 | 0 / 0 / 0 / 0 |
| 2 | 0 | 0 | 100% | 0 | unavailable |

The 34 accepted lags are exact on these deterministic sample-grid fixtures. The 48-trial test took 31.17 s wall time, 31.39 s user CPU and 2.29 s system CPU with 344148 KiB peak RSS. Maximum estimator call was 166.29 ms. See [benchmark.json](benchmark.json). Both speech-only controls rejected 40/40 each (0/80 false locks total). Shared background with distinct synthetic commentary yielded 40/40. Competing shared voice and background yielded 33/40 with 7 refusals. This small corpus cannot calibrate confidence.

The 10800-second accelerated worklet simulation emitted 540000 sequential reports. RSS went from 131661824 bytes after warm-up (600 s) to 132186112 bytes at the end. No missing report was observed. Actual speaker dropouts and live heap growth were not measured. A four-input worker fixture exercises freeze, duplicate queries and disconnect. The browser exercises decoding of a 480×270 delayed window. This does not qualify 4K or HDR.

### Browser observations

[First expanded CI run](https://github.com/miociallo0721/CastPhase/actions/runs/49070409773) on `6f388fb` passed all five jobs. The synthetic bilingual 750 ms fixture applied 735.17 ms (14.83 ms absolute nominal difference). The separately scheduled controls fixture applied 759.5 ms. The reverse runs below sample raw and compensated residual at separate observations. Rewind and playback stalls vary between runs.

| Reverse fixture | 0.11.1 raw | Initial 0.12.0 CI raw | Estimated compensated | Click to raw check |
| --- | ---: | ---: | ---: | ---: |
| Audio | +18.83 ms | +51.67 ms | 0 ms | 7.262 s |
| Picture | +100 ms | 0 ms | 0 ms | 9.411 s |

The first audio run still said verifying at the raw check. The initial freeze test logged implausible recovery in 3 ms. Both prompted tighter checks. The revised tests require a final player verdict, an established lock before freezing, continued hold during freeze and an inconclusive check with no residual before resuming.

The tightened local visual test passed. It held 800 ms, returned inconclusive during the freeze, then locked 6.747 s after motion resumed. A worker sample at initial lock was 3.2 ms.

[The stricter run](https://github.com/miociallo0721/CastPhase/actions/runs/49070845981) on `028719a` also passed five jobs. Recovery from a frozen picture took 5.599 s. The 750 ms bilingual case applied 719.67 ms and the controls fixture applied 750.67 ms. Raw reverse offsets were +95.5 ms for audio and +100 ms for picture. The first compensated readings were 0 and +100 ms respectively. After tap acknowledgement both player results were partial with estimated zero residual at 6.099 and 9.461 s. These observations measure software state only.

A separate local appearance sweep timed out awaiting a green lock after two successful locked theme snapshots. Its final reading showed 1263 ms held and 1403.17 ms tentative. The label correctly remained Holding. The appearance sweep is now a separate CI job with its original assertions. Run `npm run appearance` under Xvfb.

Local Chromium had failures. Two synthetic speech runs applied 1781 and 994.33 ms instead of nominal 750 ms. In the second run, measured source clocks slipped by −498 and −294 ms against wall time. Later speech and separately scheduled controls runs timed out acquiring. Two audio reverse attempts timed out before first lock. One showed a discontinuity on both inputs and an unstable −1539.83 ms reading. These failures remain relevant even when CI passes. No accuracy assertion was relaxed. Local visual reverse playback exercised a 1300 ms request with 1658 ms retained and subsequent reacquisition. External live sites, real stream advertisements, cross-origin player frames, background tab suspension on hardware, Chrome Stable, Edge, DRM, long real-time runs and physical audio/video error are unverified.

## Reproduction

Use [CONTRIBUTING.md](../CONTRIBUTING.md) for Chromium and X11 dependencies. Run browser cases sequentially on a local display. CI uses isolated runners.

```sh
npm run lint
npm run colors
npm test
npm run background
npm run soak
npm run build
node tests/package.mjs
node tests/player.mjs
SPEECH=1 npm run browser
CLOCKED=1 npm run browser
VISUAL=1 PLUS=1 INTERRUPT=1 npm run browser
REVERSE=1 npm run browser
VISUAL=1 REVERSE=1 npm run browser
```

Keep this build out of stable distribution pending repeated resource-constrained browser runs, verified ad and seek behavior on real players, independent display/audio loopback and prolonged multi-source tests. The worklet budget excludes browser capture, video queues and worker history. A worker exceeding the validity deadline can still cause sustained holding. A site can override playback or deny script access. A pause on a player already paused by the extension cannot always be distinguished from the extension's own pause.
