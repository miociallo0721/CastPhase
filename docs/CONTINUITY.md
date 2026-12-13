> [0.12.0 可靠性审计、复现步骤与未通过项](RELIABILITY.md)

# CastPhase 0.11.1 · Seek recovery

Linux, Chromium 160.0.8195.19 with the packaged extension loaded unpacked. Two local tabs played generated WebM. Each reverse test opens the local delayed viewer, verifies decoded pixels, returns to the original player, realigns it, checks 1× playback and introduces a second discontinuity to test pause and resume.

| Signal used to match | Initial estimated offset | Raw estimate after reacquisition | Estimated residual after audio delay |
| --- | ---: | ---: | ---: |
| Audio | −1996.5 ms | +18.83 ms | 0 ms |
| Visual | −1400 ms | +100 ms | 0 ms |

These are individual readings, one run per mode. A positive value means commentary leads. Both runs reported seek recovery. Raw offset and compensated residual are separate samples, each required to be under 160 ms in magnitude. A zero reading is an internal estimate at the matcher's resolution. There was no external measurement of speaker-to-display latency. The nominal 1.2 s jump uses sequential player seeks, with variable stalls and scheduling, so it cannot serve as ground truth for precision.

The previous +300 ms raw failure remains documented below. An earlier audio-only attempt timed out acquiring a match before the mono fallback was added. In a simulated worker test, mono noise with controlled sample slips returned −279.33 ms for −280 ms. Synthetic noise does not establish performance on unrelated real broadcasts. Interruption, rate override and cancellation during recovery were tested with a simulated player. Reproduce with `npm test`, `npm run reverse` and `VISUAL=1 npm run reverse` in the [browser test environment](../CONTRIBUTING.md). No third-party live site, DRM, Edge or prolonged live viewing was verified for this patch.

# CastPhase 0.11.0 · Verification and scope

This prerelease keeps the original player's picture whenever native control works. It makes no HDR, frame-rate, speech-isolation or unattended live-event guarantee.

## Behavior

- Confirmed playback delay survives missing evidence. While measurements disagree, the match label drops immediately. Missing evidence for 60 seconds prompts the viewer to check the sources. Changes above 180 ms in audio or 300 ms in visual mode need four consistent stable readings. This can reject short replay cues. Long identical ads can still match. CastPhase cannot identify commercial content or editorial intent.
- A rolling median of pairwise slopes tracks drift. Small audio updates are smoothed and bounded. A deliberate seek or resync clears the old timing baseline. Long scheduling gaps, tab navigation, input mute changes and stalled analysis invalidate matching evidence. Recovery assumes the original capture track remains usable. A lost grant or ended stream needs a new user action.
- **Check sync** holds the output delay during the check. It waits for a new stable reading after at least three seconds for audio or five seconds for vision. It can use existing history for large offsets. After twelve seconds without enough evidence it reports an inconclusive result. Residual is measured content offset plus viewer delay minus applied audio delay. Physical speaker and display latency are outside the measurement.
- The stereo fallback verifies up to 48 short windows on the channel difference. It requires distinctive peaks with support across three time regions. Mixed mono/stereo inputs can also try channel difference against a mono track. The original spectral matcher remains in place. The output-only experimental filter weights centered energy between approximately 150 Hz and 4 kHz by stereo coherence. Centered instruments and effects can remain, off-center speech can be attenuated, and a mono input has no spatial separation.
- The delayed viewer has a compressed payload budget, not a bound on total process memory. The original tab remains captured after closing the viewer. Stop the session to release capture. The reported hardware preference is the requested encoder configuration. It cannot certify which hardware ran.

## Test conditions

Linux, Chromium 160.0.8195.19, two local tabs, generated media. Results below are individual observations during development. The synthetic 750 ms source schedules independent Web Audio contexts against wall time. The WebM test reads one currentTime and then seeks the other player, so the requested gap can differ from the actual captured gap. There was no physical loopback.

- The motion fixture locked at 800 ms for a nominal 800 ms. Its check returned a 0 ms residual. The picker, badge, slider changes, preset recall, worker restart, mixer, navigation, disconnect and release assertions passed in that run. A previous run failed to attach the second tab before the keyboard test was updated to await actual connection.
- Early speech runs included a 1078.17 ms reading for nominal 750 ms and a timeout. These preceded the extra short-window verifier. The verifier's isolated deterministic test recovered −279.67 ms for a −280 ms source with small sample slips. It rejected an unrelated source. That test does not establish performance on actual commentary.
- The reverse WebM fixture showed missing evidence, a failed decoded-pixel check and intermittent loss of matching around a seek during development. After matching the capture request to the physical viewport, a 480×270 window decoded a nonblank image. The capture requested 60 fps and the actual viewer displayed only a few frames per second for the low-motion test. Higher resolutions, hardware acceleration, real DRM, commercial live players, Edge, macOS and Windows remain unverified.
- The accelerated three-hour test exercised one 48 kHz stereo worklet with a simulated port, 540,000 reports and target changes between 0 and 180 seconds. Process RSS after the first ten simulated minutes was approximately 132 MB and finished around 133 MB. This covers the worklet and ring, excluding real-time scheduling, the analysis worker, the viewer and browser memory.

See [reproduction steps](../CONTRIBUTING.md), [design](DESIGN.md) and [previous release observations](REFERENCE.md).

In the later reverse run, native verification reached `done` and the matcher reacquired. The raw offset at the test deadline was +300 ms. The automatic audio tap was reported locked, but the test required a raw offset below 160 ms after seeking and **failed**. A raw source difference and the residual after audio compensation are distinct. No end-to-end accuracy claim is made for this case.
