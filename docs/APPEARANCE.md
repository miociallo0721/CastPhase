> [0.10.0 verification](REFERENCE.md) covers the compact popup. The original full audit below predates this revision.

# Soft Precision

The paired signals in the fixed mark begin out of phase and share a final horizontal segment. The rose and blue are reserved for the Signature brand. The other collections change the working surface without changing the extension icon.

## Behavior

The popup settings and console footer have independent Appearance and Color collection controls. A new profile starts with Signature and System. The original localStorage key `theme` remains the source of the light, dark or system preference. `collection` defaults to Signature. A blocking extension script resolves both before the stylesheets and listens to OS color scheme and extension storage changes. Native radios provide an accessible name, arrow navigation and a check mark. The visible focus outline follows keyboard focus.

The root attributes select static CSS tokens. The build uses Culori to adjust OKLCH lightness, tint surfaces and emit literal sRGB hex colors. There is no runtime color library and no dependency on CSS relative color syntax. The appearance module never messages the media host. Existing canvases repaint from weakly held series on a palette change. Color transitions last 170–220 ms and honor reduced motion. Canvas traces, meters and delay readouts have no transition of their own.

Source labels and the waveform trace distinguish the reference from commentary. Additional commentary strips have numbers and alternating line patterns. The five additional hues repeat for large sessions. The solid history trace shows offset and the dashed trace shows similarity, each with an independent scale. The small end marks indicate the latest available sample. Meters use sampled peak amplitude. High starts at 0.8, Clip at 1.0. The text accompanies the color change. The display cannot detect every intersample peak.

## Contrast

The build preserves all six base background, surface, border, foreground, accent and secondary values. The light palettes need darker muted text on secondary surfaces. Adjustments below are expressed in sRGB. The special text variants protect labels on tinted surfaces. Their waveform colors retain the supplied base values.

| Light palette | Muted baseline → rendered | Accent text | Secondary text |
| --- | --- | --- | --- |
| Signature | #75687D → #72657A | #9F456C | #4F6AA4 |
| Studio | #6C7165 → #656A5E | #525D4E | #546D67 |
| Future | #57747B → #537077 | #0C6F74 | #506B99 |

[402 measured pairs](contrast.csv) cover normal text, primary button states, tinted status labels, controls, keyboard focus, chart ink and meters. Minima are the lowest measured ratios in each category. The text threshold is 4.5 even for large readouts. Necessary non-text markings use 3.0. Thin decorative panel dividers and grid lines are intentionally quieter.

| Collection | Mode | Text | Non-text |
| --- | --- | ---: | ---: |
| Signature | Dark | 5.790 | 3.093 |
| Signature | Light | 4.554 | 3.097 |
| Studio | Dark | 5.261 | 3.089 |
| Studio | Light | 4.568 | 3.066 |
| Future | Dark | 5.274 | 3.052 |
| Future | Light | 4.554 | 3.061 |

The checks use WCAG relative luminance on generated colors at rest. They do not measure every intermediate transition frame, anti-aliased edge, disabled control or OS-native widget. They are not a WCAG certification.

## Chromium verification

Linux Chromium 160.0.8195.19 loaded the built MV3 extension in a temporary profile. The full stereo run recorded 108 images across two views, six palettes and nine stages. These cover idle, one tab, an invalid capture request from the popup, acquiring with no video signal, locked, manual, buffering, three sources and a disconnection. The invalid request only shows in the requesting view. Both views show disconnection. Full-page screenshots use the real extension popup document at 404 px and the console at 1280 px. Toolbar activation was separately exercised with native shortcuts. The gallery includes 18 three-source console captures using Chromium simulations of protanopia, deuteranopia and tritanopia. Visual review used contact sheets and individual examples. No human color vision study was performed.

System color changes, stored dark preference, radio arrow navigation, reload persistence, live storage propagation, retained trim focus, reduced motion and normal transition durations passed. The session ID stayed constant, the second source buffer advanced from 14.22 to 33.70 seconds and the applied manual delay stayed at 310 ms. The final error wording was separately recaptured across six popup palettes. One earlier mono run timed out waiting 15 seconds for lock. A prior mono run and the full stereo run passed. No algorithm was adjusted.

Separate stereo and visual browser regressions passed, including worker restart, mute and unmute, 310 ms manual delay, source exchange and stop. Stereo measured 762.5 ms for 750 ms nominal. Visual measured 600 ms for 800 ms nominal, exactly at the existing 200 ms tolerance. Worklet simulation, synthetic DSP tests, four background speech suites, ESLint, TypeScript and packaging passed locally. No hardware loopback, Edge, cross-platform font or frame-by-frame first-paint verification was performed.

## 0.9.2 interaction follow-up

The initial matrix describes 0.9.1. The new popup adds a relative ruler and an editable target. Existing commands handle swap, route selection and timing. A local Chromium run verified the commentary route, 320 ms typed entry, +100 ms, left arrow, Shift+right arrow, a 40 px drag, Home reset, session recovery and release. The 0.9.1 main CI passed but the tag run sampled a lost match after locking. Browser diagnostics are now read in the same render as the lock indicator, keeping the existing side-channel and tolerance assertions.
