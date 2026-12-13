# Compatibility and verification

CastPhase 1.0 uses Manifest V3 APIs available in desktop Chromium 116 and later. The automated browser suite uses Linux Chromium, real tab capture and generated local broadcasts. It covers automatic alignment, player control, the delayed viewer, interruptions, mixer controls and all six theme combinations.

- [Current build checks](https://github.com/miociallo0721/CastPhase/actions/workflows/verify.yml)
- [Reproduction guide](../CONTRIBUTING.md)
- [Previous reliability audit](https://github.com/miociallo0721/CastPhase/blob/a5394503297aaabfe92cc812fb2731fac34d4f1a/docs/RELIABILITY.md)
- [Archived measurements and engineering reports](https://github.com/miociallo0721/CastPhase/tree/a5394503297aaabfe92cc812fb2731fac34d4f1a/docs)

The 1.0 package uses the same synchronization engine as the final 0.12 development build. Its [six-job validation](https://github.com/miociallo0721/CastPhase/actions/runs/49071370403) passed. Separate resource-constrained runs on that build included timeouts and timing errors beyond 100 ms. In one local comparison the previous release applied 861 ms for a nominal 750 ms offset and the development build timed out. Leave Auto time to gather common sound. If a match never forms, try manual timing.

**In sync** reports an estimate from current evidence and the applied audio delay. No physical screen-to-speaker accuracy is claimed. Bluetooth delay, heavy processing, protected content, background throttling, ads and live-edge jumps can affect the result. The original player is preferred. The optional delayed window re-encodes video and may reduce quality. Edge, sustained 4K playback, HDR, multi-hour live events and individual streaming sites have not been independently certified.
