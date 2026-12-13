export const profiles = {
  source: [3840, 2160, 60],
  hd: [1920, 1080, 60],
  economy: [1280, 720, 30],
} as const;
export function budget(
  width: number,
  height: number,
  fps: number,
  delay: number,
) {
  const bitrate = Math.min(
    45000000,
    Math.max(1500000, Math.round(width * height * fps * 0.079)),
  );
  const expected = (bitrate * (delay + 1000)) / 8000;
  const ceiling = 384 * 1024 * 1024;
  return {
    bitrate,
    limit: Math.min(ceiling, Math.ceil(expected * 1.6 + 4194304)),
    frames: Math.ceil(((delay + 2000) * fps) / 1000) + 30,
    allowed: expected < ceiling * 0.9,
  };
}
