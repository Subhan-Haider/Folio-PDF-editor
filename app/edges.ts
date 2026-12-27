type Point = { x: number; y: number };
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
function chain(points: Point[]) {
  const out: Point[] = [];
  for (const p of points) {
    while (
      out.length > 1 &&
      cross(out[out.length - 2], out[out.length - 1], p) <= 0
    )
      out.pop();
    out.push(p);
  }
  out.pop();
  return out;
}
// Simplify the convex boundary by removing its smallest triangles first.
function quad(points: Point[]) {
  const hull = chain(points).concat(chain(points.reverse()));
  const boundary = hull.slice();
  while (hull.length > 4) {
    let min = Infinity,
      remove = 0;
    hull.forEach((p, i) => {
      const a = Math.abs(
        cross(p, hull[(i + 1) % hull.length], hull[(i + 2) % hull.length]),
      );
      if (a < min) {
        min = a;
        remove = (i + 1) % hull.length;
      }
    });
    hull.splice(remove, 1);
  }
  if (hull.length !== 4) return;
  // Restore true corners lost when simplifying a rounded or blurred outline.
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < 4; i++) {
      const a = hull[(i + 3) % 4],
        b = hull[(i + 1) % 4];
      hull[i] = boundary.reduce(
        (best, p) => (cross(a, p, b) > cross(a, best, b) ? p : best),
        hull[i],
      );
    }
  const first = hull.reduce(
    (j, p, i) => (p.x + p.y < hull[j].x + hull[j].y ? i : j),
    0,
  );
  return hull.slice(first).concat(hull.slice(0, first));
}
export function detect(image: HTMLCanvasElement) {
  const sample = document.createElement("canvas"),
    scale = Math.min(1, 640 / Math.max(image.width, image.height));
  const w = (sample.width = Math.round(image.width * scale)),
    h = (sample.height = Math.round(image.height * scale));
  if (Math.min(w, h) < 24) return;
  const ctx = sample.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  return detectPixels(pixels, w, h);
}
function detectPixels(pixels: Uint8ClampedArray, w: number, h: number) {
  // Some camera drivers embed portrait video inside a wide black frame.
  // Exclude solid bars before estimating the minimum document area.
  function black(start: number, step: number, count: number, fraction = 0.12) {
    let bright = 0;
    for (let k = 0; k < count; k++) {
      const i = (start + k * step) * 4;
      if (
        pixels[i] + pixels[i + 1] + pixels[i + 2] > 42 &&
        ++bright > count * fraction
      )
        return false;
    }
    return true;
  }
  let left = 0,
    right = w - 1,
    top = 0,
    bottom = h - 1;
  while (left < w * 0.44 && black(left, w, h)) left++;
  while (right > w * 0.56 && black(right, w, h)) right--;
  while (top < h * 0.44 && black(top * w, 1, w)) top++;
  while (bottom > h * 0.56 && black(bottom * w, 1, w)) bottom--;
  // A true video bar ends abruptly along most of its length. A sheet
  // sitting on a dark desk typically leaves dark margins on all four sides.
  if (
    black(left + 2, w, h, 0.86) ||
    black(right - 2, w, h, 0.86) ||
    left < 4 ||
    w - 1 - right < 4 ||
    Math.abs(left - (w - 1 - right)) > w * 0.04
  ) {
    left = 0;
    right = w - 1;
  }
  if (
    black((top + 2) * w, 1, w, 0.86) ||
    black((bottom - 2) * w, 1, w, 0.86) ||
    top < 4 ||
    h - 1 - bottom < 4 ||
    Math.abs(top - (h - 1 - bottom)) > h * 0.04
  ) {
    top = 0;
    bottom = h - 1;
  }
  const active = (right - left + 1) * (bottom - top + 1);
  const n = w * h,
    gray = new Float32Array(n),
    strength = new Float32Array(n);
  for (let i = 0; i < n; i++)
    gray[i] = (pixels[i * 4] + pixels[i * 4 + 1] * 2 + pixels[i * 4 + 2]) / 4;
  // Contrast across a narrow strip works with either light or dark paper.
  for (let y = top + 3; y <= bottom - 3; y++)
    for (let x = left + 3; x <= right - 3; x++) {
      const i = y * w + x;
      let dx = 0,
        dy = 0;
      for (let j = -2; j <= 2; j++) {
        dx += gray[i + j * w + 2] - gray[i + j * w - 2];
        dy += gray[i + j + 2 * w] - gray[i + j - 2 * w];
      }
      strength[i] = Math.max(Math.abs(dx), Math.abs(dy)) / 5;
    }
  let best: Point[] | undefined,
    score = 0;
  const queue = new Int32Array(n),
    seen = new Uint8Array(n);
  // A colored card can have the same brightness as the surface behind it.
  // Also search filled regions, independently of the grayscale edge chains.
  const color = new Uint8Array(n);
  let colored = 0;
  for (let y = top + 1; y < bottom; y++)
    for (let x = left + 1; x < right; x++) {
      const i = y * w + x,
        j = 4 * i,
        r = pixels[j],
        g = pixels[j + 1],
        b = pixels[j + 2];
      color[i] = Math.max(r, g, b) - Math.min(r, g, b);
      if (color[i] >= 48) colored++;
    }

  // Suppress narrow background patterns before looking for connected regions.
  const radius = Math.max(
    2,
    Math.round(Math.min(right - left, bottom - top) * 0.018),
  );
  function open(source: Uint8Array) {
    const inner = new Uint8Array(n),
      out = new Uint8Array(n),
      r = radius,
      d = r * w;
    for (let y = top + r + 1; y < bottom - r; y++)
      for (let x = left + r + 1; x < right - r; x++) {
        const i = y * w + x;
        inner[i] = Math.min(
          source[i],
          source[i - r],
          source[i + r],
          source[i - d],
          source[i + d],
          source[i - r - d],
          source[i + r - d],
          source[i - r + d],
          source[i + r + d],
        );
      }
    for (let y = top + 1; y < bottom; y++)
      for (let x = left + 1; x < right; x++) {
        const i = y * w + x;
        out[i] = Math.max(
          inner[i],
          inner[i - r] || 0,
          inner[i + r] || 0,
          inner[i - d] || 0,
          inner[i + d] || 0,
          inner[i - d - r] || 0,
          inner[i - d + r] || 0,
          inner[i + d - r] || 0,
          inner[i + d + r] || 0,
        );
      }
    return out;
  }
  const passes: { mask: Uint8Array | Float32Array; cutoff: number }[] = [
    45, 18, 7,
  ].map((cutoff) => ({ mask: strength, cutoff }));
  if (colored > active * 0.045) {
    const mask = open(color);
    passes.push({ mask, cutoff: 82 }, { mask, cutoff: 48 });
  }
  // Light sheets against busy backgrounds may touch unrelated edge chains.
  // Keep the paper interior as an independent candidate in that case.
  let bright = 0;
  for (let i = 0; i < n; i++) if (gray[i] >= 175) bright++;
  if (bright > active * 0.055 && bright < active * 0.9) {
    passes.push({ mask: open(new Uint8Array(gray)), cutoff: 175 });
  }
  for (const { mask, cutoff } of passes) {
    const filled = mask !== strength;
    const minArea = filled ? 0.045 : 0.055;
    seen.fill(0);
    for (let seed = 0; seed < n; seed++) {
      if (seen[seed] || mask[seed] < cutoff) continue;
      let tail = 1,
        x0 = w,
        x1 = 0,
        y0 = h,
        y1 = 0;
      queue[0] = seed;
      seen[seed] = 1;
      for (let head = 0; head < tail; head++) {
        const i = queue[head],
          x = i % w,
          y = Math.floor(i / w);
        x0 = Math.min(x, x0);
        x1 = Math.max(x, x1);
        y0 = Math.min(y, y0);
        y1 = Math.max(y, y1);
        for (let j = i - w; j <= i + w; j += w)
          for (let k = j - 1; k <= j + 1; k++) {
            if (!seen[k] && mask[k] >= cutoff) {
              seen[k] = 1;
              queue[tail++] = k;
            }
          }
      }
      if ((x1 - x0) * (y1 - y0) < active * minArea) continue;
      if (
        filled &&
        (x0 <= left + 1 || x1 >= right - 1 || y0 <= top + 1 || y1 >= bottom - 1)
      )
        continue;
      const low = new Int32Array(w).fill(h),
        high = new Int32Array(w).fill(-1);
      for (let j = 0; j < tail; j++) {
        const x = queue[j] % w,
          y = Math.floor(queue[j] / w);
        low[x] = Math.min(low[x], y);
        high[x] = Math.max(high[x], y);
      }
      const outline: Point[] = [];
      for (let x = x0; x <= x1; x++)
        if (high[x] >= 0) {
          outline.push({ x, y: low[x] });
          if (high[x] > low[x]) outline.push({ x, y: high[x] });
        }
      const q = quad(outline);
      if (!q) continue;
      const area =
        (cross(q[0], q[1], q[2]) + cross(q[0], q[2], q[3])) / (2 * active);
      if (area < minArea || area > (active < n ? 0.88 : 0.985) || area <= score)
        continue;
      if (
        filled &&
        (tail < area * active * 0.66 || tail > area * active * 1.13)
      )
        continue;
      // Reject curved objects and open contours with unsupported sides.
      const support = q.map((p, i) => {
        const b = q[(i + 1) % 4],
          dx = b.x - p.x,
          dy = b.y - p.y,
          len = Math.hypot(dx, dy);
        if (len < Math.min(w, h) * 0.09) return 0;
        let count = 0;
        for (let j = 1; j <= 40; j++) {
          const x = p.x + (dx * j) / 41,
            y = p.y + (dy * j) / 41;
          if (filled) {
            const offset = radius + 3;
            const at = (k: number) =>
              mask[
                Math.round(y - (k * dx) / len) * w +
                  Math.round(x + (k * dy) / len)
              ];
            if (at(-offset) >= cutoff && at(offset) < cutoff) count++;
            continue;
          }
          for (let k = -4; k <= 4; k++) {
            const u = Math.round(x + (k * dy) / len),
              v = Math.round(y - (k * dx) / len);
            if (u >= 0 && u < w && strength[v * w + u] >= cutoff) {
              count++;
              break;
            }
          }
        }
        return count / 40;
      });
      const confidence = Math.min(...support);
      if (confidence < 0.62 || area * confidence <= score) continue;
      score = area * confidence;
      best = q.map((p) => ({ x: p.x / (w - 1), y: p.y / (h - 1) }));
    }
  }
  return best;
}
