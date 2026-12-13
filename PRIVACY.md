# CastPhase privacy policy · 0.12.0

The extension has no network service, accounts, analytics, ad SDK, cookies or telemetry. Websites you choose continue their own network activity. The extension receives the whole audio mix of each tab you explicitly connect, including alerts. Optional video includes everything rendered inside that tab. Avoid navigating captured tabs to private material. Capture may survive navigation. Release the tab first.

During a session the engine keeps tab IDs, display titles, host names, a bounded stereo delay line, short analysis blocks, fingerprints and scores in memory. No recording is written to disk by CastPhase. Stop all ends tracks, closes Web Audio and terminates the analysis worker. Browser-managed memory can take time to be reclaimed. Recent local event times and generic messages may remain until the offscreen page closes.

Local extension storage retains language, appearance, color collection and the video checkbox. It also retains capture quality and the preset recall toggle. Saving a mix stores hostnames, roles, gain, pan, trim, automatic mode, mono, mute, solo, crop, RMS, voice and background levels, routing, output gain, analysis mode and whether to remind you about player control. Forget clears the mix. Uninstall clears extension settings. Presets never restore permissions or start capture.

Export JSON creates a local file on request. It contains channel measurements, timing, feature scores and generic event times, excluding site names, URLs, titles, IDs, PCM, images and credentials. Review before sharing. You control deletion of downloaded files.

Picture options apply to the current capture. The delayed window receives the captured tab image through a session-specific extension BroadcastChannel. Its in-memory VP8 queue stops above a delay-dependent budget capped at 384 MiB of compressed payload, with a separate frame count limit. Closing the window discards the queue. The original capture continues until released. Player control checks playback, seekable ranges and whether MediaKeys is attached. It never reads keys or license data. No additional host permission is requested.


Playing tabs queries audible tabs and active captures. Optional tabs permission allows access to sensitive tab metadata across the browser. CastPhase uses titles and site origins for the picker and connected tabs. The favicon permission displays browser-provided icons. The picker does not persist this list. Its access button also revokes the optional permission. Neither permission grants media capture. High-resolution capture may read the current tab viewport and pixel ratio to avoid upscaling.

Version 2 reads legacy mixes locally. Mapping uses host and role plus temporary capture identifiers in memory. The assignment dialog uses the titles of connected tabs. No tab title, URL path or capture identifier is added to saved mixes. Diagnostics include relative capture watermarks, operation measurements, evidence age and estimated residuals. No new permissions or remote service are required.
