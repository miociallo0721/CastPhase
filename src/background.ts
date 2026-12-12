const url = chrome.runtime.getURL;
const send = (d: object) => chrome.runtime.sendMessage({ ...d, to: "engine" });
let starting: Promise<void> | undefined;
async function run(d: any) {
  const exists = (
    await chrome.runtime.getContexts({
      contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    })
  ).length;
  if (d.cmd === "add") {
    const [tab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });
    if (!tab?.id || !/^https?:/.test(tab.url ?? ""))
      throw Error("Open CastPhase on a media tab");
    if (!exists)
      await (starting ??= chrome.offscreen
        .createDocument({
          url: "engine.html",
          reasons: [
            chrome.offscreen.Reason.USER_MEDIA,
            chrome.offscreen.Reason.WORKERS,
          ],
          justification:
            "Mix authorized tab streams and analyze local fingerprints",
        })
        .finally(() => (starting = undefined)));
    const token = await chrome.tabCapture.getMediaStreamId({
      targetTabId: tab.id,
    });
    return send({
      ...d,
      id: tab.id,
      title: tab.title,
      site: new URL(tab.url!).hostname,
      token,
    });
  }
  if (!exists) return { sources: [] };
  if (d.cmd === "seek") {
    const state = await send({ cmd: "get" });
    const item = state.sources.find((s: any) => s.id === d.id);
    if (!item?.stable || item.ms >= 0) throw Error("No confirmed lag");
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: state.ref },
      func: (seconds: number) => {
        const el = Array.from(document.querySelectorAll("video,audio")).find(
          (e) => !(e as HTMLMediaElement).paused,
        ) as HTMLMediaElement;
        if (el)
          for (let i = 0; i < el.seekable.length; i++) {
            const t = el.currentTime - seconds;
            if (t >= el.seekable.start(i) && t <= el.seekable.end(i)) {
              el.currentTime = t;
              return true;
            }
          }
        return false;
      },
      args: [-item.ms / 1000],
    });
    if (!result.result) throw Error("DVR unavailable");
    return send({ cmd: "reset" });
  }
  return send(d);
}
chrome.runtime.onMessage.addListener((d, s, reply) => {
  if (
    s.id !== chrome.runtime.id ||
    !s.url?.startsWith(url("index.html")) ||
    d?.to !== "host"
  )
    return;
  run(d).then(reply, (e) => reply({ error: String(e) }));
  return true;
});
chrome.tabs.onRemoved.addListener((id) => {
  send({ cmd: "remove", id }).catch(() => {});
});
chrome.tabs.onUpdated.addListener((id, c) => {
  if (c.status === "loading") send({ cmd: "navigation", id }).catch(() => {});
});
