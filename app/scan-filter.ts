export const looks = [
  "Original",
  "Auto",
  "Natural",
  "Sharpen",
  "Vivid",
  "Grayscale",
  "Black & white",
  "Whiten",
] as const;
export type Look = (typeof looks)[number];

// Estimate paper from bright pixels in each tile, then interpolate across
// tile boundaries. Dense lines of ink would bias a simple mean downward.
function paperMap(gray: Uint8Array, w: number, h: number, size: number) {
  const cols = Math.ceil(w / size),
    rows = Math.ceil(h / size);
  const paper = new Uint8Array(cols * rows),
    hist = new Uint32Array(256);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      hist.fill(0);
      let count = 0;
      for (let j = y * size; j < Math.min(h, (y + 1) * size); j++)
        for (let i = x * size; i < Math.min(w, (x + 1) * size); i++) {
          hist[gray[j * w + i]]++;
          count++;
        }
      let v = 255,
        remaining = count * 0.12;
      while (v > 0 && (remaining -= hist[v]) > 0) v--;
      paper[y * cols + x] = v;
    }
  return (x: number, y: number) => {
    const u = Math.min(cols - 1, Math.max(0, x / size - 0.5)),
      v = Math.min(rows - 1, Math.max(0, y / size - 0.5));
    const left = Math.floor(u),
      top = Math.floor(v),
      i = top * cols + left;
    const dx = left + 1 < cols ? 1 : 0,
      dy = top + 1 < rows ? cols : 0;
    const a = u - left,
      b = v - top;
    return (
      (1 - b) * ((1 - a) * paper[i] + a * paper[i + dx]) +
      b * ((1 - a) * paper[i + dy] + a * paper[i + dy + dx])
    );
  };
}

// Summed areas give constant-time local measurements at any scan resolution.
export function scanFilter(image: HTMLCanvasElement, mode: string) {
  const { width: w, height: h } = image;
  const rgba = image.getContext("2d")!.getImageData(0, 0, w, h).data;
  const stride = w + 1,
    sum = new Uint32Array(stride * (h + 1));
  const gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        j = i * 4,
        k = y * stride + x + 1;
      gray[i] =
        (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29 + 128) >> 8;
      row += gray[i];
      sum[k + stride] = sum[k] + row;
    }
  }
  function mean(x: number, y: number, r: number) {
    const l = Math.max(0, x - r),
      right = Math.min(w, x + r + 1),
      t = Math.max(0, y - r),
      b = Math.min(h, y + r + 1);
    return (
      (sum[b * stride + right] -
        sum[t * stride + right] -
        sum[b * stride + l] +
        sum[t * stride + l]) /
      ((right - l) * (b - t))
    );
  }
  const radius = Math.max(6, Math.round(Math.min(w, h) / 32));
  const detailRadius = Math.max(1, Math.round(radius / 10));
  const card = mode === "ID card";
  const paper = paperMap(gray, w, h, radius * 3);
  return (target: HTMLCanvasElement, look: Look, strength = 100) => {
    target.width = w;
    target.height = h;
    const ctx = target.getContext("2d")!;
    if (look === "Original" || strength === 0) {
      ctx.drawImage(image, 0, 0);
      return;
    }
    const pixels = ctx.createImageData(w, h),
      out = pixels.data;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          j = i * 4,
          v = gray[i],
          local = mean(x, y, radius);
        out[j + 3] = 255;
        if (look === "Black & white") {
          // Follow shadows across the page without filling the gaps between bars.
          out[j] =
            out[j + 1] =
            out[j + 2] =
              v < Math.max(62, local - Math.max(8, local * 0.055)) ? 0 : 255;
          continue;
        }
        const edge = v - mean(x, y, detailRadius);
        const sharpen =
          Math.abs(edge) < 3 ? 0 : Math.max(-26, Math.min(12, edge * 0.65));
        const ink = Math.min(85, Math.max(0, local - v - 3));
        // Limit the gain in dark photo regions. Preserve the tint of security
        // printing on cards while removing more of the paper cast on receipts.
        const lift =
          Math.max(0, Math.min(55, 249 - paper(x, y))) * Math.min(1, v / 160);
        let light = v + sharpen,
          saturation = 1;
        if (look === "Natural") {
          // Lift midtones gently without changing hue or clipping highlights.
          light = v + 0.25 * sharpen + 14 * Math.sin((Math.PI * v) / 255);
        } else if (look === "Sharpen") {
          light = v + 1.4 * sharpen;
        } else if (look === "Vivid") {
          light += (v - 130) * 0.09;
          saturation = 1.32;
        } else if (look === "Whiten") {
          light += lift * 1.12 - ink * 0.74;
          saturation = Math.min(1, Math.max(0.12, (238 - v) / 80));
        } else if (look === "Grayscale") {
          light += lift * 0.45 - ink * 0.38;
          saturation = 0;
        } else if (mode === "Receipt") {
          light += lift - ink * 0.95;
          saturation = 0;
        } else {
          light += lift * (card ? 0.28 : 0.62) - ink * (card ? 0.42 : 0.58);
          saturation = card ? 0.94 : 1;
        }
        for (let c = 0; c < 3; c++)
          out[j + c] = light + (rgba[j + c] - v) * saturation;
      }
    if (strength < 100) {
      const amount = strength / 100;
      for (let i = 0; i < out.length; i++)
        out[i] = rgba[i] + amount * (out[i] - rgba[i]);
    }
    ctx.putImageData(pixels, 0, 0);
  };
}
