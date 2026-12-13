# Compatibility and verification

CastPhase 1.0 uses Manifest V3 APIs available in desktop Chromium 116 and later. The automated browser suite uses Linux Chromium, real tab capture and generated local broadcasts. It covers automatic alignment, player control, the delayed viewer, interruptions, mixer controls and all six theme combinations.

- [Current build checks](https://github.com/miociallo0721/CastPhase/actions/workflows/verify.yml)
- [Reproduction guide](../CONTRIBUTING.md)
- [Previous reliability audit](https://github.com/miociallo0721/CastPhase/blob/a5394503297aaabfe92cc812fb2731fac34d4f1a/docs/RELIABILITY.md)
- [Archived measurements and engineering reports](https://github.com/miociallo0721/CastPhase/tree/a5394503297aaabfe92cc812fb2731fac34d4f1a/docs)

The 1.0 package uses the same synchronization engine as the final 0.12 development build. Its [six-job validation](https://github.com/miociallo0721/CastPhase/actions/runs/49071370403) passed. Separate resource-constrained runs on that build included timeouts and timing errors beyond 100 ms. In one local comparison the previous release applied 861 ms for a nominal 750 ms offset and the development build timed out. Leave Auto time to gather common sound. If a match never forms, try manual timing.

**In sync** reports an estimate from current evidence and the applied audio delay. No physical screen-to-speaker accuracy is claimed. Bluetooth delay, heavy processing, protected content, background throttling, ads and live-edge jumps can affect the result. The original player is preferred. The optional delayed window re-encodes video and may reduce quality. Edge, sustained 4K playback, HDR, multi-hour live events and individual streaming sites have not been independently certified.

## Adaptive history and popup navigation

Local checks on Linux with Chromium 160.0.8195.19, Xvfb and synthetic media tabs, December 13, 2026.

- `ADAPTIVE=1 npm run browser` measured two 48 kHz stereo PCM allocations through the worklet page counters. In manual playback at 310 ms the combined capacity went from 22.71 MiB to 6.23 MiB after 30 seconds. A change to 15 seconds held 310 ms during refill, then reached 15 seconds and returned to 310 ms on request. The former fixed arrays would occupy 132.57 MiB. These numbers exclude all other browser and DSP memory.
- `npm test` includes a sample-index simulation across page reuse, retirement, refill to 180 seconds, crossfade and release. `npm run lint`, `npm run colors`, `npm run build` and `node tests/package.mjs` passed.
- `CLOCKED=1 npm run browser` passed on the final build, including panel navigation, focus restoration, timing controls, worker restart, routing and release. The observed applied delay was 773.7 ms for a nominal 750 ms test. Two earlier runs timed out on initial matching, including a screenshot run and a run overlapping DSP tests. This remains intermittent. No matching thresholds were changed.
- `VISUAL=1 npm run reverse` passed during development with a delayed canvas measurement of 1759 ms and estimated residual of 39 ms, followed by native player recovery. The new audio history policy does not change the video encoding budget. No hardware loopback or live streaming service was tested.

## Playback and analysis follow-up

The [first follow-up build](https://github.com/miociallo0721/CastPhase/actions/runs/49128313658) failed both initial audio acquisition and on-demand tab verification. The [second build](https://github.com/miociallo0721/CastPhase/actions/runs/49128944570) passed all eight playback jobs. Local runs on two shared CPUs also reproduced timeouts under contention. Synthetic locks do not measure speaker-to-screen latency.

For the FFT optimization, a local Node 24 comparison against b9e0dd0 fed 6,000 consecutive 120-sample blocks into Track.add. Sample i was sin(i²/119) with a continuous sample index. Two runs in opposite order took 607 and 380 ms of process CPU time before reuse, 302 and 209 ms after reuse. Features and spectral flatness matched exactly across all blocks. These figures exclude tab capture, matching and playback. The suite also compares the reused transform against direct DFT on two successive tones.
