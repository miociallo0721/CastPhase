// A tab shared through getDisplayMedia has no trustworthy tab ID. Compare
// a one-use pattern rendered in the authorized reference tab before encoding.
export function identifies(data: Uint8ClampedArray, bits: number[]) {
  return (
    bits.length === 64 &&
    data.length === 256 &&
    bits.every((bit, i) => {
      const light = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2];
      return bit ? light > 510 : light < 255;
    })
  );
}

// Serialized by chrome.scripting; keep all dependencies inside this function.
export function markPicture(bits: number[], id: string, alternate: boolean) {
  if (!bits.length) {
    document.getElementById(id)?.remove();
    return;
  }
  const tile = document.createElement("canvas");
  tile.id = id;
  tile.width = 128;
  tile.height = 32;
  tile.style.cssText =
    "all:initial!important;position:fixed!important;left:0!important;top:0!important;width:128px!important;height:32px!important;pointer-events:none!important;z-index:2147483647!important";
  const x = Math.max(0, Math.floor((innerWidth - 128) / 2));
  const y = Math.max(
    0,
    Math.floor((innerHeight - 32) * (alternate ? 0.72 : 0.28)),
  );
  tile.style.setProperty("left", x + "px", "important");
  tile.style.setProperty("top", y + "px", "important");
  const g = tile.getContext("2d")!;
  bits.forEach((bit, i) => {
    g.fillStyle = bit ? "white" : "black";
    g.fillRect((i % 16) * 8, Math.floor(i / 16) * 8, 8, 8);
  });
  tile.popover = "manual";
  (document.fullscreenElement ?? document.documentElement).append(tile);
  tile.showPopover();
  setTimeout(() => tile.remove(), 2500);
  const rect = tile.getBoundingClientRect();
  return [innerWidth, innerHeight, rect.x, rect.y, rect.width, rect.height];
}
