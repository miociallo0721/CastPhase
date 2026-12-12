# Security

Report vulnerabilities privately via the repository security advisory channel if available, or contact the maintainer privately before disclosure. Avoid including captured content.

The MV3 package contains only bundled local code and applies the extension default CSP. No persistent host permissions, external messaging, page bridge, eval or remote code. activeTab and tabCapture support explicit per-tab grants. scripting runs top-frame isolated player checks and temporary playback adjustments on request or under an explicit session grant. The service worker accepts player requests only from the offscreen engine. offscreen hosts capture and the worker. There is no content script listening to page commands. Internal privileged handlers check sender ID and extension document URL, constrain modes and clamp numeric controls. Tab titles are rendered as text. Treat the full tab and newly navigated pages as sensitive during capture.

The lockfile contains development dependencies only. npm audit returned zero known vulnerabilities during local verification. Lockfile licenses include MIT, BSD, ISC, Apache-2.0, Python-2.0 and BlueOak-1.0.0. No third-party runtime library or TTS voice is packaged. These checks do not constitute an independent security review. Large numbers of streams can exhaust memory.
