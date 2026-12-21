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
  const n = w * h,
    gray = new Float32Array(n),
    strength = new Float32Array(n);
  for (let i = 0; i < n; i++)
    gray[i] = (pixels[i * 4] + pixels[i * 4 + 1] * 2 + pixels[i * 4 + 2]) / 4;
  // Contrast across a narrow strip works with either light or dark paper.
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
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
  for (const threshold of [45, 18, 7]) {
    seen.fill(0);
    for (let seed = 0; seed < n; seed++) {
      if (seen[seed] || strength[seed] < threshold) continue;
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
            if (!seen[k] && strength[k] >= threshold) {
              seen[k] = 1;
              queue[tail++] = k;
            }
          }
      }
      if ((x1 - x0) * (y1 - y0) < n * 0.08) continue;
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
        (cross(q[0], q[1], q[2]) + cross(q[0], q[2], q[3])) / (2 * n);
      if (area < 0.08 || area > 0.985 || area <= score) continue;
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
          for (let k = -4; k <= 4; k++) {
            const u = Math.round(x + (k * dy) / len),
              v = Math.round(y - (k * dx) / len);
            if (u >= 0 && u < w && strength[v * w + u] >= threshold) {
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
