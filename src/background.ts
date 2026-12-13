import { markPicture } from "./identity";
import { controlPlayer } from "./native";
const url = chrome.runtime.getURL;
const send = (d: object) => chrome.runtime.sendMessage({ ...d, to: "engine" });
let starting: Promise<void> | undefined;
async function run(d: any) {
  if (d.cmd === "list") {
    const tabs = await chrome.tabs.query({ audible: true });
    for (const capture of await chrome.tabCapture.getCapturedTabs()) {
      if (
        capture.status === "active" &&
        !tabs.some((t) => t.id === capture.tabId)
      ) {
        const tab = await chrome.tabs.get(capture.tabId).catch(() => null);
        if (tab) tabs.push(tab);
      }
    }
    return tabs
      .filter((tab) => tab.id && (!tab.url || /^https?:/.test(tab.url)))
      .map((tab) => ({
        id: tab.id,
        title: tab.title,
        active: tab.active,
        muted: tab.mutedInfo?.muted,
        url: tab.url ? new URL(tab.url).origin : undefined,
      }));
  }
  if (d.cmd === "visit" && Number.isInteger(d.id)) {
    const tab = await chrome.tabs.get(d.id);
    if (
      !tab.audible &&
      !(await chrome.tabCapture.getCapturedTabs()).some(
        (t) => t.tabId === d.id && t.status === "active",
      )
    )
      throw Error("Tab no longer audible");
    await chrome.windows.update(tab.windowId, { focused: true });
    await chrome.tabs.update(d.id, { active: true });
    return { ok: true };
  }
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
    // Chromium can scale a small tab up to the requested bounds. Ask for its
    // current physical viewport and keep the selected profile as a ceiling.
    if (d.hd) {
      const results = await chrome.scripting
        .executeScript({
          target: { tabId: tab.id },
          func: () => [
            Math.ceil(innerWidth * devicePixelRatio),
            Math.ceil(innerHeight * devicePixelRatio),
          ],
        })
        .catch(() => []);
      d.viewport = results[0]?.result;
    }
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
          url: url(
            "viewer.html#" +
              state.viewer.key +
              (state.viewer.selecting ? ":" + state.viewer.delay : ""),
          ),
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
    d?.to === "identify" &&
    s.id === chrome.runtime.id &&
    s.url?.startsWith(url("viewer.html#"))
  ) {
    void (async () => {
      const state = await send({ cmd: "get" });
      const key = state.viewer?.key;
      if (
        !key ||
        !state.viewer.selecting ||
        s.url !== url("viewer.html#" + key + ":" + state.viewer.delay)
      )
        return null;
      const bits = d.clear
        ? []
        : Array.from(crypto.getRandomValues(new Uint8Array(64)), (n) => n & 1);
      const [result] = await chrome.scripting.executeScript({
        target: { tabId: state.ref },
        func: markPicture,
        args: [bits, "castphase-" + key, !!d.alternate],
      });
      return { bits, size: result?.result };
    })().then(reply, () => reply(null));
    return true;
  }
  if (
    d?.to === "badge" &&
    s.id === chrome.runtime.id &&
    s.url === url("engine.html")
  ) {
    const entry: Record<string, string[]> = {
      locked: ["✓", "#277553"],
      attention: ["!", "#995100"],
      grace: ["…", "#595365"],
      holding: ["Ⅱ", "#795D31"],
      acquiring: ["…", "#506BA6"],
      verifying: ["?", "#506BA6"],
      correcting: ["↔", "#995100"],
      buffering: ["…", "#995100"],
      interrupted: ["!", "#B83B4B"],
      conflict: ["!", "#995100"],
      manual: ["M", "#595365"],
      pairing: ["1", "#506BA6"],
    };
    const [text, color] = entry[d.state] ?? ["", "#506BA6"];
    Promise.all([
      chrome.action.setBadgeBackgroundColor({ color }),
      chrome.action.setBadgeText({ text }),
    ]).then(() => reply(true));
    return true;
  }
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
  if (c.status === "complete" || c.title)
    chrome.tabCapture
      .getCapturedTabs()
      .then(async (captures) => {
        if (!captures.some((c) => c.tabId === id && c.status === "active"))
          return;
        const tab = await chrome.tabs.get(id);
        if (tab.url && /^https?:/.test(tab.url))
          return send({
            cmd: "metadata",
            id,
            title: tab.title,
            site: new URL(tab.url).hostname,
          });
      })
      .catch(() => {});
  if (c.status === "loading") send({ cmd: "navigation", id }).catch(() => {});
});
