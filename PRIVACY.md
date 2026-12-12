# CastPhase privacy policy · 0.10.0

The extension has no network service, accounts, analytics, ad SDK, cookies or telemetry. Websites you choose continue their own network activity. The extension receives the whole audio mix of each tab you explicitly connect, including alerts. Optional video includes everything rendered inside that tab. Avoid navigating captured tabs to private material. Capture may survive navigation. Release the tab first.

During a session the engine keeps tab IDs, display titles, host names, a bounded stereo delay line, short analysis blocks, fingerprints and scores in memory. No recording is written to disk by CastPhase. Stop all ends tracks, closes Web Audio and terminates the analysis worker. Browser-managed memory can take time to be reclaimed. Recent local event times and generic messages may remain until the offscreen page closes.

Local extension storage retains language, appearance, color collection and the video checkbox. Save site mix explicitly stores hostnames, gain, pan, trim, automatic mode, mono and mute. Forget clears the mix. Uninstall clears extension settings. Presets never restore permissions or start capture.

Export JSON creates a local file on request. It contains channel measurements, timing, feature scores and generic event times, excluding site names, URLs, titles, IDs, PCM, images and credentials. Review before sharing. You control deletion of downloaded files.

Picture options apply to the current capture. The delayed window receives the captured tab image through a session-specific extension BroadcastChannel. Its in-memory VP8 queue stops above 96 MiB of compressed payload or 4,750 chunks. Closing the window discards the queue. The original capture continues until released. Player control checks playback, seekable ranges and whether MediaKeys is attached. It never reads keys or license data. No additional host permission is requested.
