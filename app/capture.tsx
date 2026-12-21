"use client";
import { useRef, useEffect, useState } from "react";
import { Camera, ImagePlus, Trash2, X, RotateCw } from "lucide-react";
import "./capture.css";
type Point = { x: number; y: number };
type Shot = { image: HTMLCanvasElement; points: Point[]; mode: string };
const full = () => [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
function valid(p: Point[]) {
  return p.every((a, i) => {
    const b = p[(i + 1) % 4],
      c = p[(i + 2) % 4];
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0.003;
  });
}
// Detect a light sheet against a darker border using diagonal extrema.
function edges(c: HTMLCanvasElement) {
  const s = canvas(180, 180),
    ctx = s.getContext("2d")!;
  ctx.drawImage(c, 0, 0, 180, 180);
  const d = ctx.getImageData(0, 0, 180, 180).data;
  const lum = (i: number) => (d[i * 4] + 2 * d[i * 4 + 1] + d[i * 4 + 2]) / 4;
  let sum = 0;
  for (let i = 0; i < 180; i++)
    sum += lum(i) + lum(32220 + i) + lum(i * 180) + lum(i * 180 + 179);
  const threshold = Math.max(135, sum / 720 + 35),
    scores = [-Infinity, -Infinity, -Infinity, -Infinity],
    points = full();
  for (let i = 0; i < 32400; i++) {
    if (lum(i) < threshold) continue;
    const x = (i % 180) / 179,
      y = Math.floor(i / 180) / 179;
    [-x - y, x - y, x + y, y - x].forEach((v, j) => {
      if (v > scores[j]) {
        scores[j] = v;
        points[j] = { x, y };
      }
    });
  }
  return valid(points) &&
    scores.every(Number.isFinite) &&
    points[2].x - points[0].x > 0.18 &&
    points[2].y - points[0].y > 0.18
    ? points
    : full();
}
// Inverse projective map from output unit square to the four source corners.
function correct({ image, points, mode }: Shot, limit: number) {
  const { width: w, height: h } = image;
  const [a, b, c, d] = points.map(({ x, y }) => ({
    x: x * (w - 1),
    y: y * (h - 1),
  }));
  const length = (v: Point, u: Point) => Math.hypot(v.x - u.x, v.y - u.y);
  let width = Math.max(length(a, b), length(d, c)),
    height = Math.max(length(a, d), length(b, c));
  if (mode === "ID card") {
    if (width >= height) height = width / 1.586;
    else width = height / 1.586;
  }
  const scale = Math.min(1, limit / Math.max(width, height));
  const out = canvas(width * scale, height * scale),
    ctx = out.getContext("2d")!,
    pixels = ctx.createImageData(out.width, out.height);
  const data = image.getContext("2d")!.getImageData(0, 0, w, h).data;
  const dx = b.x - c.x,
    dy = b.y - c.y,
    ex = d.x - c.x,
    ey = d.y - c.y,
    x = a.x - b.x + c.x - d.x,
    y = a.y - b.y + c.y - d.y,
    det = dx * ey - ex * dy;
  const g = (x * ey - ex * y) / det,
    k = (dx * y - x * dy) / det;
  for (let j = 0; j < out.height; j++)
    for (let i = 0; i < out.width; i++) {
      const u = i / Math.max(1, out.width - 1),
        v = j / Math.max(1, out.height - 1),
        z = 1 + g * u + k * v;
      const sx = Math.max(
        0,
        Math.min(
          w - 1,
          (a.x * (1 - u - v) + (1 + g) * b.x * u + (1 + k) * d.x * v) / z,
        ),
      );
      const sy = Math.max(
        0,
        Math.min(
          h - 1,
          (a.y * (1 - u - v) + (1 + g) * b.y * u + (1 + k) * d.y * v) / z,
        ),
      );
      const ix = Math.floor(sx),
        iy = Math.floor(sy),
        fx = sx - ix,
        fy = sy - iy,
        idx = (iy * w + ix) * 4,
        t = ix < w - 1 ? 4 : 0,
        r = iy < h - 1 ? w * 4 : 0;
      const offset = (j * out.width + i) * 4;
      for (let l = 0; l < 3; l++) {
        const q = idx + l;
        pixels.data[offset + l] =
          (1 - fy) * ((1 - fx) * data[q] + fx * data[q + t]) +
          fy * ((1 - fx) * data[q + r] + fx * data[q + r + t]);
      }
      if (mode === "Receipt") {
        const value =
          (pixels.data[offset] +
            pixels.data[offset + 1] * 2 +
            pixels.data[offset + 2]) /
          4;
        pixels.data[offset] =
          pixels.data[offset + 1] =
          pixels.data[offset + 2] =
            value * 1.35 - 36;
      }
      pixels.data[offset + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  return out;
}
export function Capture({
  submit,
  close,
}: {
  submit: (files: File[]) => Promise<void>;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    input = useRef<HTMLInputElement>(null),
    original = useRef<HTMLCanvasElement>(null),
    preview = useRef<HTMLCanvasElement>(null);
  const [shots, set] = useState<Shot[]>([]),
    [index, go] = useState(0),
    [mode, choose] = useState("Document"),
    [busy, B] = useState(""),
    [error, E] = useState(""),
    [live, L] = useState(false);
  const shot = shots[index];
  function stop() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    L(false);
  }
  useEffect(() => {
    dialog.current!.showModal();
    return () => {
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(() => {
    if (!shot || live) return;
    const draw = (c: HTMLCanvasElement, image: HTMLCanvasElement) => {
      c.width = image.width;
      c.height = image.height;
      c.getContext("2d")!.drawImage(image, 0, 0);
    };
    draw(original.current!, shot.image);
    draw(preview.current!, correct(shot, 540));
  }, [shot, live]);
  function change(p: Partial<Shot>) {
    set(shots.map((s, i) => (i === index ? { ...s, ...p } : s)));
  }
  async function run(msg: string, fn: () => Promise<void>) {
    E("");
    B(msg);
    try {
      await fn();
    } catch (e) {
      E(e instanceof Error ? e.message : "Unable to read photo");
    } finally {
      B("");
    }
  }
  function start() {
    E("");
    if (!navigator.mediaDevices?.getUserMedia) {
      E("Camera requires HTTPS or localhost. You can upload photos here.");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 2400 } },
      })
      .then(async (s) => {
        if (!video.current || stream.current) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        video.current.srcObject = s;
        L(true);
        await video.current.play();
      })
      .catch(() => {
        stop();
        E("Camera unavailable. Check permissions or upload photos.");
      });
  }
  function take(img: ImageBitmap | HTMLVideoElement) {
    const w = img instanceof HTMLVideoElement ? img.videoWidth : img.width,
      h = img instanceof HTMLVideoElement ? img.videoHeight : img.height;
    if (!w || !h) throw Error("Wait for the live image before capturing.");
    const scale = Math.min(1, 2400 / Math.max(w, h)),
      c = canvas(w * scale, h * scale),
      ctx = c.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { image: c, mode, points: edges(c) };
  }
  function add(batch: Shot[]) {
    stop();
    go(shots.length);
    set([...shots, ...batch]);
  }
  function rotate() {
    const c = canvas(shot.image.height, shot.image.width),
      ctx = c.getContext("2d")!;
    ctx.translate(c.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(shot.image, 0, 0);
    const p = shot.points.map(({ x, y }) => ({ x: 1 - y, y: x }));
    p.unshift(p.pop()!);
    change({ image: c, points: p });
  }
  function update(i: number, x: number, y: number) {
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const points = shot.points.map((p, j) =>
      i === j ? { x: clamp(x), y: clamp(y) } : p,
    );
    if (valid(points)) change({ points });
  }
  async function finish() {
    const files: File[] = [];
    for (const [i, s] of shots.entries()) {
      B("Correcting photo " + (i + 1) + " of " + shots.length);
      const out = correct(s, 2400),
        count = s.mode === "Book spread" ? 2 : 1;
      for (let j = 0; j < count; j++) {
        const page = canvas(out.width / count, out.height);
        page.getContext("2d")!.drawImage(out, -j * page.width, 0);
        const data = await new Promise<Blob | null>((resolve) =>
          page.toBlob(resolve, "image/jpeg", 0.95),
        );
        if (!data) throw Error("Could not encode page.");
        files.push(
          new File([data], "Scan-" + (files.length + 1) + ".jpg", {
            type: "image/jpeg",
          }),
        );
      }
    }
    stop();
    B("Adding pages…");
    await submit(files);
    close();
  }
  return (
    <dialog
      aria-label="Scan pages"
      className="capture"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <fieldset disabled={!!busy}>
        <div className="capRow">
          <h2>Scan pages</h2>
          <button
            style={{ marginLeft: "auto" }}
            aria-label="Close scanner"
            onClick={close}
          >
            <X />
          </button>
        </div>
        <div className="capRow">
          <button
            className="primary"
            onClick={() =>
              live
                ? run("Capturing…", async () => add([take(video.current!)]))
                : start()
            }
            disabled={shots.length >= 12}
          >
            <Camera />
            {live ? "Capture" : "Start camera"}
          </button>
          {live ? (
            <button onClick={stop}>Stop camera</button>
          ) : (
            <button onClick={() => input.current?.click()}>
              <ImagePlus />
              Upload photos
            </button>
          )}
          <input
            type="file"
            hidden
            multiple
            accept="image/png,image/jpeg,image/webp"
            ref={input}
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = "";
              if (files.length)
                run("Reading photos…", async () => {
                  if (files.length + shots.length > 12)
                    throw Error("Import up to 12 photos per batch.");
                  const batch: Shot[] = [];
                  for (const f of files) {
                    if (f.size > 30000000)
                      throw Error("Choose images under 30 MB.");
                    const img = await createImageBitmap(f);
                    try {
                      batch.push(take(img));
                    } finally {
                      img.close();
                    }
                  }
                  add(batch);
                });
            }}
          />
          <select
            aria-label="Scan mode"
            value={live ? mode : shot?.mode || mode}
            onChange={(e) => {
              choose(e.target.value);
              if (shot && !live) change({ mode: e.target.value });
            }}
          >
            {["Document", "ID card", "Receipt", "Book spread"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <video hidden={!live} ref={video} muted playsInline />
        {!live && shot ? (
          <>
            <div className="capRow">
              {shots.map((_, i) => (
                <button
                  className={index === i ? "active" : ""}
                  key={i}
                  onClick={() => go(i)}
                >
                  Photo {i + 1}
                </button>
              ))}
              <button
                aria-label="Remove photo"
                onClick={() => {
                  set(shots.filter((_, i) => i !== index));
                  go(Math.max(0, index - 1));
                }}
              >
                <Trash2 />
              </button>
            </div>
            <p>
              Drag the four corners to outline your page.{" "}
              {shot.mode === "Book spread"
                ? "The center line splits two pages."
                : shot.mode === "Receipt"
                  ? "Contrast is enhanced in grayscale."
                  : shot.mode === "ID card"
                    ? "The crop uses a standard card ratio."
                    : ""}
            </p>
            <div className="capViews">
              <div className="capPhoto">
                <canvas ref={original} />
                <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                  <polygon
                    points={shot.points
                      .map((p) => p.x * 100 + "," + p.y * 100)
                      .join(" ")}
                    fill="#3388ff26"
                    stroke="#2e73ff"
                    strokeWidth=".6"
                  />
                </svg>
                {shot.points.map((p, i) => (
                  <button
                    key={i}
                    className="corner"
                    aria-label={"Corner " + (i + 1)}
                    style={{ left: p.x * 100 + "%", top: p.y * 100 + "%" }}
                    onPointerDown={(e) =>
                      e.currentTarget.setPointerCapture(e.pointerId)
                    }
                    onPointerMove={(e) => {
                      if (!e.currentTarget.hasPointerCapture(e.pointerId))
                        return;
                      const r = original.current!.getBoundingClientRect();
                      update(
                        i,
                        (e.clientX - r.left) / r.width,
                        (e.clientY - r.top) / r.height,
                      );
                    }}
                    onKeyDown={(e) => {
                      if (e.key.startsWith("Arrow")) {
                        e.preventDefault();
                        update(
                          i,
                          p.x +
                            (e.key === "ArrowLeft"
                              ? -0.005
                              : e.key === "ArrowRight"
                                ? 0.005
                                : 0),
                          p.y +
                            (e.key === "ArrowUp"
                              ? -0.005
                              : e.key === "ArrowDown"
                                ? 0.005
                                : 0),
                        );
                      }
                    }}
                  />
                ))}
              </div>
              <div className="capPhoto">
                <canvas aria-label="Corrected preview" ref={preview} />
                {shot.mode === "Book spread" && <div className="spine" />}
              </div>
            </div>
            <div className="capRow">
              <button onClick={() => change({ points: edges(shot.image) })}>
                Detect edges
              </button>
              <button onClick={() => change({ points: full() })}>
                Full image
              </button>
              <button onClick={rotate}>
                <RotateCw />
                Rotate
              </button>
              <button
                className="primary"
                onClick={() => run("Adding…", finish)}
              >
                Add scans
              </button>
            </div>
          </>
        ) : (
          !live && (
            <p>
              Capture or upload up to 12 photos. Review each crop before adding
              pages.
            </p>
          )
        )}
        {(busy || error) && <p role="status">{busy || error}</p>}
      </fieldset>
    </dialog>
  );
}
