# 0.9.0 · prerelease

Initial MV3 implementation with authorized multi-tab mixing, automatic audio matching, experimental visual assistance, manual correction, local diagnostics, synthetic benchmarks and Linux Chromium tests. See docs/REPORT.md for release blockers.

## 0.9.1 · Soft Precision visual update

Added Signature, Studio and Future collections with independent light, dark and system appearance, live cross-window updates, accessible color previews, themed scopes and fixed two-color artwork. Existing appearance preferences carry over. No capture, mixer or matching changes.

## 0.9.2 · Alignment controls

Guided pairing, commentary selection on the second connection, two-source swap, a drag ruler, exact time entry and keyboard trim. Buttons use short press feedback with reduced-motion support.

## 0.10.0 · Compact controls and picture delay (prerelease)

- Compact popup with smaller typography, a shared output slider, listening presets and collapsible timing controls.
- On-demand player checks, session opt-in, short slowdown, range-aware rewind, temporary pause, playback verification and fresh matching.
- Experimental delayed local window for explicitly video-enabled picture tabs. Capture restrictions still apply.
- Added Chromium player tests and two-tab reverse timing fixtures. See [verification](docs/REFERENCE.md) for intermittent full-session failures.

## 0.11.0 · Continuity (prerelease)

- Hold confirmed delays during missing evidence, reject transient timing jumps and estimate drift over a rolling history.
- Check residual timing without moving the current tap. Display status on the toolbar.
- Switch to audible tabs with optional titles and icons. Save and recall multiple ordered site mixes.
- Add experimental voice-band and background sliders, stereo-to-mono background verification and short-window timing votes.
- Request a viewport-sized delayed picture with selectable ceilings, bounded dynamic buffering and optional hardware preference.
- Expand regression and simulated endurance tests. See [results and limitations](docs/CONTINUITY.md).

## 0.11.1 · Seek recovery

- Account for extra player delay after automatic rewind and yield to user playback changes.
- Reject stale capture evidence and verify difficult mono backgrounds across multiple short windows.
- Check playback speed restoration, raw offset and compensated residual separately in the reverse browser test.

## 0.12.0 · Reliability development build

- Derive session and track health from input continuity, evidence age, conflicts, player and viewer progress, buffer fill, executed taps and residual error.
- Require new input from both tabs for Check sync. Ignore superseded analysis and retain unverified audio through timeline resets.
- Measure excess and insufficient rewind. Verify again after native playback changes. Cancel temporary control on external intervention.
- Serialize timing operations, apply relative changes against engine state and keep manual delay separate from automatic trim. Move mono output after the stereo delay.
- Read legacy site mixes and require explicit assignment for ambiguous mappings. Add independent reverse, hold and interaction CI jobs and a scheduled worklet simulation.
- See [verification and open risks](docs/RELIABILITY.md) before using this build for live events.
