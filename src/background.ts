import { controlPlayer } from "./native";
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
  if (d.cmd === "viewer") {
    const state = await send(d);
    if (!state.error)
      try {
        await chrome.windows.create({
          url: url("viewer.html#" + state.session),
          type: "popup",
          width: 1000,
          height: 640,
        });
      } catch (e) {
        await send({ cmd: "endViewer" });
        throw e;
      }
    return state;
  }
  return send(d);
}
chrome.runtime.onMessage.addListener((d, s, reply) => {
  if (
    d?.to === "player" &&
    s.id === chrome.runtime.id &&
    s.url === url("engine.html") &&
    Number.isInteger(d.tab)
  ) {
    chrome.scripting
      .executeScript({
        target: { tabId: d.tab },
        func: controlPlayer,
        args: [d.action, d.key, d.seconds],
      })
      .then(
        (results) => reply(results[0]?.result ?? { phase: "missing" }),
        () => reply({ phase: "permission" }),
      );
    return true;
  }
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
