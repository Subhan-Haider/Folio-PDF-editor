"use client";
import {
  type CSSProperties,
  useRef,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import {
  Camera,
  ImagePlus,
  Trash2,
  X,
  RotateCw,
  ScanLine,
  CameraOff,
  Crop,
  Eye,
  Check,
  Maximize,
  Layers,
  SlidersHorizontal,
  FilePlus,
  Zap,
  ZapOff,
  FileText,
  IdCard,
  Receipt,
  BookOpen,
  ZoomIn,
  ZoomOut,
  SwitchCamera,
} from "lucide-react";
import "./capture.css";
import { detect } from "./edges";
import { looks, scanFilter, type Look } from "./scan-filter";
type Point = { x: number; y: number };
const modes = [
  ["Document", FileText],
  ["ID card", IdCard],
  ["Receipt", Receipt],
  ["Book spread", BookOpen],
] as const;
type Shot = {
  filter: Look;
  strength: number;
  image: HTMLCanvasElement;
  points: Point[];
  mode: string;
  missed?: boolean;
};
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
function PhotoThumb({ image }: { image: HTMLCanvasElement }) {
  const url = useMemo(() => {
    const thumb = canvas(88, 68);
    const scale = Math.max(88 / image.width, 68 / image.height);
    const w = image.width * scale,
      h = image.height * scale;
    thumb.getContext("2d")!.drawImage(image, (88 - w) / 2, (68 - h) / 2, w, h);
    return thumb.toDataURL("image/jpeg");
  }, [image]);
  return <img src={url} alt="" />;
}
function valid(p: Point[]) {
  return p.every((a, i) => {
    const b = p[(i + 1) % 4],
      c = p[(i + 2) % 4];
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0.003;
  });
}
function edges(c: HTMLCanvasElement, still = true) {
  const points = detect(c, still);
  return points && valid(points) ? points : undefined;
}
const maxSide = 3200;
function cropGeometry({ image, points, mode }: Shot, limit: number) {
  const { width: w, height: h } = image;
  const [a, b, c, d] = points.map(({ x, y }) => ({
    x: x * (w - 1),
    y: y * (h - 1),
  }));
  const length = (v: Point, u: Point) => Math.hypot(v.x - u.x, v.y - u.y);
  // Distances between pixel centers exclude the final pixel.
  let width = 1 + Math.max(length(a, b), length(d, c)),
    height = 1 + Math.max(length(a, d), length(b, c));
  if (mode === "ID card") {
    if (width >= height) height = width / 1.586;
    else width = height / 1.586;
  }
  const scale = Math.min(
    1,
    limit / Math.max(width, height),
    Math.sqrt(8000000 / (width * height)),
  );
  return {
    a,
    b,
    c,
    d,
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}
// Inverse projective map from output unit square to the four source corners.
function correct(shot: Shot, limit: number) {
  const { image } = shot,
    { width: w, height: h } = image;
  const { a, b, c, d, width, height } = cropGeometry(shot, limit);
  const out = canvas(width, height),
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
      pixels.data[offset + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  return out;
}
type FlashMode = "Off" | "Stay on" | "On capture";

async function setTorch(track: MediaStreamTrack, enabled: boolean) {
  // Preserve continuous focus when replacing the camera's advanced constraints.
  const { advanced = [], ...base } = track.getConstraints();
  await track.applyConstraints({
    ...base,
    advanced: [
      ...advanced.filter((constraint) => !("torch" in constraint)),
      { torch: enabled } as MediaTrackConstraintSet,
    ],
  });
  const actual = track.getSettings().torch;
  if (actual !== undefined && actual !== enabled)
    throw Error("Torch unavailable");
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
    [cameraRatio, setCameraRatio] = useState(3 / 4),
    [index, go] = useState(0),
    [mode, choose] = useState("Document"),
    [busy, B] = useState(""),
    [error, E] = useState(""),
    [live, L] = useState(false);
  const shot = shots[index];
  const geometry = shot && cropGeometry(shot, maxSide);
  const [compareOriginal, compare] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [inspect, setInspect] = useState(false);
  const inspectArea = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = inspectArea.current;
    if (inspect && el) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
    }
  }, [inspect]);
  useEffect(() => setInspect(false), [index, cropping, live, shot?.image]);
  useEffect(() => compare(false), [index, shot, live]);
  const [corner, focusCorner] = useState<number | null>(null);
  const lens = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const target = lens.current,
      source = original.current;
    if (!target || !source || !shot || corner === null) return;
    const point = shot.points[corner];
    function paint() {
      if (!target || !source) return;
      const rect = source.getBoundingClientRect();
      const ctx = target.getContext("2d")!;
      const zoom = (4 * target.width) / target.clientWidth;
      const w = rect.width * zoom,
        h = rect.height * zoom;
      const x = target.width / 2 - point.x * w,
        y = target.height / 2 - point.y * h;
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(shot.image, x, y, w, h);
      ctx.beginPath();
      for (const p of shot.points) ctx.lineTo(x + p.x * w, y + p.y * h);
      ctx.closePath();
      ctx.strokeStyle = "#8c72ff";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(source);
    observer.observe(target);
    return () => observer.disconnect();
  }, [corner, shot]);
  const [connecting, pending] = useState(false);
  const reviewing = !!shot && !live && !connecting;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const current = strip.current?.querySelector<HTMLElement>(
      '[aria-pressed="true"]',
    );
    if (current && strip.current)
      strip.current.scrollLeft =
        current.offsetLeft -
        (strip.current.clientWidth - current.offsetWidth) / 2;
  }, [index, reviewing]);
  const [samples, setSamples] = useState<string[]>([]);
  const [automatic, setAutomatic] = useState(false);
  const [flash, setFlash] = useState<FlashMode>("Off");
  const [torch, setTorchAvailable] = useState(false);
  const [photoCaps, setPhotoCaps] = useState<PhotoCapabilities>();
  const flashAvailable = photoCaps?.fillLightMode?.includes("flash");
  function chooseFlash(next: FlashMode) {
    const track = stream.current?.getVideoTracks()[0];
    if (!track || next === flash || busy) return;
    const id = request.current;
    run("Changing flash…", async () => {
      try {
        if (flash === "Stay on" || next === "Stay on")
          await setTorch(track, next === "Stay on");
        if (request.current === id) setFlash(next);
      } catch {
        if (request.current !== id) return;
        stop();
        notify(
          "Couldn't switch the light. Restart the camera to scan without flash.",
        );
      }
    });
  }
  const [outline, showOutline] = useState<{
    points: Point[];
    w: number;
    h: number;
    progress: number;
  }>();
  function captureFrame(points?: Point[]) {
    if (!stream.current || !video.current || busy || shots.length >= 12) return;
    const id = request.current;
    const feed = video.current,
      track = stream.current.getVideoTracks()[0];
    const useFlash = flash === "On capture" && !!flashAvailable;
    const pulse = flash === "On capture" && !useFlash;
    run("Capturing…", async () => {
      try {
        if (pulse) {
          await setTorch(track, true);
          // Allow the lit frame to reach the video stream and exposure to settle.
          await new Promise((resolve) => window.setTimeout(resolve, 260));
          if (request.current !== id) return;
        }
        // Preserve the shutter frame if a device changes framing for stills.
        let captured = take(feed, points);
        if (
          typeof ImageCapture !== "undefined" &&
          (useFlash ||
            (track.getSettings().deviceId &&
              Math.max(feed.videoWidth, feed.videoHeight) < maxSide))
        ) {
          let timer: number | undefined;
          try {
            const photo = await Promise.race([
              (async () => {
                const camera = new ImageCapture(track);
                const width = photoCaps?.imageWidth?.max;
                const settings: PhotoSettings = {};
                if (useFlash) settings.fillLightMode = "flash";
                else if (
                  flash === "Off" &&
                  photoCaps?.fillLightMode?.includes("off")
                )
                  settings.fillLightMode = "off";
                if (id !== request.current) return null;
                if (width) {
                  try {
                    return await camera.takePhoto({
                      ...settings,
                      imageWidth: Math.min(width, 4096),
                    });
                  } catch (error) {
                    // Never fire a second flash for a failed exposure.
                    if (useFlash) throw error;
                    if (id !== request.current) return null;
                  }
                }
                return camera.takePhoto(settings);
              })(),
              new Promise<null>((resolve) => {
                timer = window.setTimeout(() => resolve(null), 2400);
              }),
            ]);
            if (!photo && useFlash) throw Error("Flash timed out");
            if (photo && request.current === id) {
              const bitmap = await createImageBitmap(photo);
              try {
                if (useFlash) {
                  // Only the still exposure contains the flash. Recheck its crop.
                  captured = take(bitmap);
                } else if (
                  bitmap.width * bitmap.height >
                  feed.videoWidth * feed.videoHeight * 1.1
                ) {
                  const still = take(bitmap);
                  if (
                    !still.missed &&
                    (captured.missed ||
                      still.points.every(
                        (p, i) =>
                          Math.hypot(
                            p.x - captured.points[i].x,
                            p.y - captured.points[i].y,
                          ) < 0.055,
                      ))
                  )
                    captured = still;
                }
              } finally {
                bitmap.close();
              }
            }
          } catch {
            if (useFlash)
              throw Error(
                "Couldn't take a flash photo. Choose Off and try again.",
              );
            // The camera may support video only.
          } finally {
            window.clearTimeout(timer);
          }
        }
        if (id === request.current) add([captured], "camera");
      } catch (error) {
        if (id !== request.current) return;
        setAutomatic(false);
        if (pulse) {
          stop();
          notify(
            "Couldn't capture with the light. Restart the camera and try again.",
          );
          return;
        }
        throw error;
      }
    });
  }
  const snapStable = useEffectEvent((points: Point[]) => captureFrame(points));
  useEffect(() => {
    if (!live) return;
    const feed = video.current!;
    const frame = canvas(1, 1);
    const context = frame.getContext("2d")!;
    let anchor: Point[] | undefined,
      since = 0,
      previous = 0,
      time = -1;
    const timer = window.setInterval(() => {
      const w = feed.videoWidth,
        h = feed.videoHeight,
        now = performance.now();
      if (
        document.hidden ||
        !w ||
        !h ||
        feed.readyState < 2 ||
        feed.currentTime === time
      ) {
        if (now - previous > 450) {
          anchor = undefined;
          showOutline(undefined);
        }
        return;
      }
      time = feed.currentTime;
      if (now - previous > 450) anchor = undefined;
      previous = now;
      const scale = Math.min(1, 360 / Math.max(w, h));
      const width = Math.round(w * scale),
        height = Math.round(h * scale);
      if (frame.width !== width || frame.height !== height) {
        frame.width = width;
        frame.height = height;
        anchor = undefined;
      }
      context.drawImage(feed, 0, 0, width, height);
      const points = edges(frame, false);
      if (!points) {
        anchor = undefined;
        showOutline(undefined);
        return;
      }
      // Compare to the first steady frame so a slow pan cannot trigger a shot.
      const base = anchor;
      if (
        !base ||
        points.some(
          (p, i) => Math.hypot(p.x - base[i].x, p.y - base[i].y) > 0.022,
        )
      ) {
        anchor = points;
        since = now;
      }
      const progress = automatic ? Math.min(1, (now - since) / 1300) : 0;
      showOutline({ points, w, h, progress });
      if (progress === 1) snapStable(points);
    }, 150);
    return () => clearInterval(timer);
  }, [live, automatic, mode, flash]);
  const request = useRef(0);
  const [devices, list] = useState<MediaDeviceInfo[]>([]);
  const [device, select] = useState("");

  const [hint, notify] = useState("Allow camera access to see a live preview.");
  function stop() {
    setFlash("Off");
    setTorchAvailable(false);
    setPhotoCaps(undefined);
    showOutline(undefined);
    request.current++;
    pending(false);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    L(false);
  }
  async function refresh() {
    const id = request.current;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      if (id === request.current)
        list(all.filter((d) => d.kind === "videoinput"));
    } catch {
      if (id === request.current) list([]);
    }
  }
  useEffect(() => {
    dialog.current!.showModal();
    const id = request.current;
    const media = navigator.mediaDevices;
    if (!media?.getUserMedia)
      notify("Camera access requires HTTPS or localhost.");
    else {
      media.addEventListener?.("devicechange", refresh);
      navigator.permissions
        ?.query({ name: "camera" as PermissionName })
        .then((permission) => {
          if (id !== request.current) return;
          if (permission.state === "granted") start();
          if (permission.state === "denied")
            notify(
              "Camera access is blocked. Allow it in browser settings or choose a photo.",
            );
        })
        .catch(() => {});
    }
    return () => {
      request.current++;
      media?.removeEventListener?.("devicechange", refresh);
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  const quickRender = useRef<ReturnType<typeof scanFilter> | null>(null);
  useEffect(() => {
    if (!shot || live || connecting) return;
    const draw = (c: HTMLCanvasElement, image: HTMLCanvasElement) => {
      c.width = image.width;
      c.height = image.height;
      c.getContext("2d")!.drawImage(image, 0, 0);
    };
    if (corner === null) draw(original.current!, shot.image);
    const crop = correct(shot, 540),
      render = scanFilter(crop, shot.mode),
      sample = canvas(1, 1);
    quickRender.current = render;
    if (corner !== null) return;
    setSamples(
      looks.map((look) => {
        render(sample, look);
        const thumb = canvas(132, 76);
        const scale = Math.max(132 / crop.width, 76 / crop.height);
        const w = crop.width * scale,
          h = crop.height * scale;
        thumb
          .getContext("2d")!
          .drawImage(sample, (132 - w) / 2, (76 - h) / 2, w, h);
        return thumb.toDataURL();
      }),
    );
  }, [shot?.image, shot?.points, shot?.mode, live, connecting, corner]);
  useEffect(() => {
    if (!shot || live || connecting) return;
    const look = compareOriginal ? "Original" : shot.filter;
    quickRender.current?.(preview.current!, look, shot.strength);
    if (
      corner === null &&
      Math.max(shot.image.width, shot.image.height) > 540
    ) {
      const timer = setTimeout(
        () =>
          scanFilter(correct(shot, maxSide), shot.mode)(
            preview.current!,
            look,
            shot.strength,
          ),
        180,
      );
      return () => clearTimeout(timer);
    }
  }, [shot, live, connecting, corner, compareOriginal]);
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
  function start(camera = "") {
    stop();
    const id = request.current;
    E("");
    if (!navigator.mediaDevices?.getUserMedia) {
      E("Camera requires HTTPS or localhost. You can upload photos here.");
      return;
    }
    pending(true);
    const portrait = matchMedia(
      "(max-width: 720px) and (orientation: portrait)",
    ).matches;
    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          ...(camera
            ? { deviceId: { exact: camera } }
            : { facingMode: { ideal: "environment" } }),
          width: { ideal: portrait ? 2400 : 3200 },
          height: { ideal: portrait ? 3200 : 2400 },
          ...(portrait && { aspectRatio: { ideal: 3 / 4 } }),
        },
      })
      .then(async (s) => {
        if (id !== request.current || !video.current || stream.current) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        const track = s.getVideoTracks()[0];
        const caps = track.getCapabilities?.() as
          | (MediaTrackCapabilities & { focusMode?: string[]; torch?: boolean })
          | undefined;
        setTorchAvailable(caps?.torch === true);
        if (typeof ImageCapture !== "undefined") {
          try {
            const camera = new ImageCapture(track);
            camera
              .getPhotoCapabilities?.()
              .then((photo) => {
                if (request.current === id) setPhotoCaps(photo);
              })
              .catch(() => {});
          } catch {
            // A video-only stream can still support the torch.
          }
        }
        if (caps?.focusMode?.includes("continuous")) {
          void track
            .applyConstraints({
              advanced: [
                { focusMode: "continuous" } as MediaTrackConstraintSet,
              ],
            })
            .catch(() => {});
        }
        select(track.getSettings().deviceId || "");
        refresh();
        track.onended = () => {
          if (id === request.current) {
            stop();
            notify("Camera disconnected. Reconnect it or choose a photo.");
          }
        };
        video.current.srcObject = s;
        await video.current.play();
        if (id === request.current) {
          pending(false);
          L(true);
        }
      })
      .catch((e) => {
        if (id !== request.current) return;
        stop();
        notify(
          e.name === "NotFoundError"
            ? "No camera found. Connect a camera or choose a photo."
            : e.name === "NotAllowedError"
              ? "Camera access is blocked. Allow it in browser settings or choose a photo."
              : "Camera unavailable. Check other camera apps or choose a photo.",
        );
      });
  }
  function take(
    img: ImageBitmap | HTMLVideoElement,
    livePoints?: Point[],
  ): Shot {
    const w = img instanceof HTMLVideoElement ? img.videoWidth : img.width,
      h = img instanceof HTMLVideoElement ? img.videoHeight : img.height;
    if (!w || !h) throw Error("Wait for the live image before capturing.");
    const scale = Math.min(
        1,
        maxSide / Math.max(w, h),
        Math.sqrt(8000000 / (w * h)),
      ),
      c = canvas(w * scale, h * scale),
      ctx = c.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const detected = livePoints ?? edges(c);
    return {
      image: c,
      mode,
      filter: "Auto",
      strength: 100,
      points: detected ?? full(),
      missed: !detected,
    };
  }
  function add(batch: Shot[], source: "camera" | "gallery") {
    stop();
    setCropping(source === "gallery");
    go(shots.length);
    set([...shots, ...batch]);
    dialog.current?.scrollTo(0, 0);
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
    if (valid(points)) change({ points, missed: false });
  }
  async function finish() {
    const files: File[] = [];
    for (const [i, s] of shots.entries()) {
      B("Correcting photo " + (i + 1) + " of " + shots.length);
      const out = canvas(1, 1);
      scanFilter(correct(s, maxSide), s.mode)(out, s.filter, s.strength);
      const lossless =
        s.filter === "Original" ||
        s.strength === 0 ||
        (s.filter === "Black & white" && s.strength === 100);
      const mime = lossless ? "image/png" : "image/jpeg";
      const count = s.mode === "Book spread" ? 2 : 1;
      for (let j = 0; j < count; j++) {
        const start = Math.floor((j * out.width) / count);
        const page = canvas(
          Math.floor(((j + 1) * out.width) / count) - start,
          out.height,
        );
        page.getContext("2d")!.drawImage(out, -start, 0);
        const data = await new Promise<Blob | null>((resolve) =>
          page.toBlob(resolve, mime, 0.95),
        );
        if (!data) throw Error("Could not encode page.");
        files.push(
          new File(
            [data],
            "Scan-" + (files.length + 1) + (lossless ? ".png" : ".jpg"),
            {
              type: mime,
            },
          ),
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
      data-review={reviewing}
      data-cropping={cropping}
      data-live={live}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <fieldset disabled={!!busy}>
        <div className="scanBody">
          <div className="capRow capTitle">
            <h2>
              <ScanLine />
              {reviewing ? "Review scans" : "Scan pages"}
            </h2>
            <span>{shots.length} / 12 photos</span>
            <button
              style={{ marginLeft: "auto" }}
              aria-label="Close scanner"
              onClick={close}
            >
              <X />
            </button>
          </div>
          <div className="scanSources" data-review={reviewing}>
            <div className="viewfinder" hidden={!!shot && !live && !connecting}>
              <div className="cameraFrame">
                <div
                  className="cameraImage"
                  style={{ "--camera-ratio": cameraRatio } as CSSProperties}
                >
                  <video
                    hidden={!live}
                    ref={video}
                    muted
                    playsInline
                    onResize={({ currentTarget: feed }) => {
                      if (feed.videoWidth && feed.videoHeight)
                        setCameraRatio(feed.videoWidth / feed.videoHeight);
                    }}
                  />
                  {live && outline && (
                    <svg
                      className="liveEdges"
                      aria-hidden="true"
                      viewBox={`0 0 ${outline.w} ${outline.h}`}
                      preserveAspectRatio="xMidYMid meet"
                    >
                      <polygon
                        points={outline.points
                          .map((p) => `${p.x * outline.w},${p.y * outline.h}`)
                          .join(" ")}
                        vectorEffect="non-scaling-stroke"
                      />
                      {outline.points.map((p, i) => (
                        <circle
                          key={i}
                          cx={p.x * outline.w}
                          cy={p.y * outline.h}
                          r={Math.max(outline.w, outline.h) * 0.009}
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </svg>
                  )}
                </div>
                {!live && (
                  <div className="cameraHint" role="status">
                    <Camera />
                    <b>{connecting ? "Connecting…" : "Camera preview"}</b>
                    <span>
                      {connecting ? "Allow camera access if prompted." : hint}
                    </span>
                  </div>
                )}
                {live && (
                  <span className="liveBadge" role="status">
                    {outline
                      ? automatic
                        ? "Hold steady"
                        : Math.hypot(
                              (outline.points[2].x - outline.points[0].x) *
                                outline.w,
                              (outline.points[2].y - outline.points[0].y) *
                                outline.h,
                            ) <
                            Math.min(
                              900,
                              Math.hypot(outline.w, outline.h) * 0.55,
                            )
                          ? "Move closer for finer text"
                          : "Edges detected"
                      : "Finding edges…"}
                  </span>
                )}
                {live && shots.length > 0 && (
                  <span className="liveCount">{shots.length} / 12</span>
                )}
              </div>
              {live && (
                <button
                  className="shutter"
                  aria-label="Take picture"
                  onClick={() => captureFrame(outline?.points)}
                  style={{
                    background: `conic-gradient(#38ebaf ${(outline?.progress ?? 0) * 360}deg,#ffffff73 0deg)`,
                  }}
                >
                  <Camera />
                </button>
              )}
            </div>
            <div className="sourceControls">
              {live && devices.length > 1 && (
                <label className="devicePicker">
                  <SwitchCamera />
                  <select
                    aria-label="Camera device"
                    value={device}
                    onChange={(e) => start(e.target.value)}
                  >
                    {devices.map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || "Camera " + (i + 1)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                className={reviewing ? "outlineBtn" : "primary"}
                aria-label={live ? "Capture" : "Start camera"}
                onClick={() => (live ? captureFrame(outline?.points) : start())}
                disabled={shots.length >= 12 || connecting}
              >
                <Camera />
                <span>{live ? "Capture" : "Start camera"}</span>
              </button>
              {live && (
                <div
                  className="flashControl"
                  role="group"
                  aria-label="Camera flash"
                >
                  <div>
                    {flash === "Off" ? <ZapOff /> : <Zap />}
                    Flash
                    {!torch && !flashAvailable && (
                      <span>Unavailable on this camera</span>
                    )}
                  </div>
                  {(torch || flashAvailable) && (
                    <div className="flashChoices">
                      {(["Off", "Stay on", "On capture"] as const).map(
                        (option) => (
                          <button
                            key={option}
                            aria-pressed={flash === option}
                            disabled={option === "Stay on" && !torch}
                            onClick={() => chooseFlash(option)}
                          >
                            {option}
                          </button>
                        ),
                      )}
                    </div>
                  )}
                </div>
              )}
              {live && (
                <label className="autoSnap">
                  <input
                    type="checkbox"
                    aria-label="Auto capture when steady"
                    checked={automatic}
                    onChange={(e) => setAutomatic(e.target.checked)}
                  />
                  <span>Auto capture when steady</span>
                </label>
              )}
              {(live || connecting) && (
                <button
                  className="stopCamera"
                  aria-label="Stop camera"
                  onClick={() => {
                    stop();
                    notify("Start your camera to resume the preview.");
                  }}
                >
                  <CameraOff />
                  <span>Stop camera</span>
                </button>
              )}
              <button
                className="gallery"
                aria-label="Choose from gallery"
                disabled={shots.length >= 12}
                onClick={() => {
                  stop();
                  notify("Start your camera to resume the preview.");
                  input.current?.click();
                }}
              >
                <ImagePlus />
                <span>Choose from gallery</span>
              </button>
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
                        const img = await createImageBitmap(f, {
                          imageOrientation: "from-image",
                        });
                        try {
                          batch.push(take(img));
                        } finally {
                          img.close();
                        }
                      }
                      add(batch, "gallery");
                    });
                }}
              />
              {!reviewing && (
                <div className="scanModes" role="group" aria-label="Scan mode">
                  {modes.map(([name, Icon]) => (
                    <button
                      key={name}
                      aria-pressed={mode === name}
                      onClick={() => choose(name)}
                    >
                      <Icon />
                      {name}
                    </button>
                  ))}
                </div>
              )}
              <label className="modePicker">
                <span>Scan mode</span>
                <select
                  aria-label="Scan mode"
                  value={live ? mode : shot?.mode || mode}
                  onChange={(e) => {
                    choose(e.target.value);
                    if (shot && !live) change({ mode: e.target.value });
                  }}
                >
                  {modes.map(([v]) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {!shot && (
                <p>
                  Choose up to 12 JPG, PNG or WebP photos. Review the crop
                  before adding pages.
                </p>
              )}
            </div>
          </div>
          {reviewing && shot ? (
            <>
              <div className="photoRail">
                <div
                  ref={strip}
                  className="photoStrip"
                  role="group"
                  aria-label="Captured photos"
                >
                  {shots.map((item, i) => (
                    <button
                      aria-pressed={index === i}
                      className={index === i ? "active" : ""}
                      key={i}
                      onClick={() => go(i)}
                    >
                      <PhotoThumb image={item.image} />
                      <span>Photo {i + 1}</span>
                    </button>
                  ))}
                </div>
                <button
                  aria-label="Remove photo"
                  title="Remove selected photo"
                  onClick={() => {
                    set(shots.filter((_, i) => i !== index));
                    go(Math.max(0, index - 1));
                  }}
                >
                  <Trash2 />
                </button>
              </div>
              <div className="scanNotices">
                {geometry &&
                  Math.min(geometry.width, geometry.height) <
                    (shot.mode === "ID card"
                      ? 450
                      : shot.mode === "Receipt"
                        ? 550
                        : 1000) && (
                    <div className="scanResolution">
                      <span>
                        {geometry.width} × {geometry.height} px
                      </span>
                      <div>
                        Small text may blur. Move closer
                        <span className="scanAdvice">
                          {" "}
                          and keep all four corners in view, or choose a
                          higher-resolution photo
                        </span>
                        .
                      </div>
                    </div>
                  )}
                {shot.missed && (
                  <p role="status" className="cropNotice">
                    No clear paper outline found. Check the crop.
                  </p>
                )}
              </div>
              <div className="scanSwitch" role="group" aria-label="Review view">
                <button
                  aria-pressed={cropping}
                  onClick={() => setCropping(true)}
                >
                  <Crop />
                  Crop
                </button>
                <button
                  aria-pressed={!cropping}
                  onClick={() => setCropping(false)}
                >
                  <SlidersHorizontal />
                  Filters
                </button>
              </div>
              <div className="capViews">
                <div className="scanPanel">
                  <div className="panelHeading">
                    <Crop />
                    Adjust crop<span>Drag the corners</span>
                  </div>
                  <div className="scanSurface">
                    <div className="capPhoto">
                      <canvas ref={original} />
                      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                        <polygon
                          points={shot.points
                            .map((p) => p.x * 100 + "," + p.y * 100)
                            .join(" ")}
                          fill="#7658ff12"
                          stroke="#846aff"
                          strokeWidth=".6"
                        />
                      </svg>
                      {shot.points.map((p, i) => (
                        <button
                          key={i}
                          className="corner"
                          aria-label={"Corner " + (i + 1)}
                          style={{
                            left: p.x * 100 + "%",
                            top: p.y * 100 + "%",
                          }}
                          onPointerDown={(e) => {
                            if (!e.isPrimary || e.button !== 0) return;
                            e.currentTarget.setPointerCapture(e.pointerId);
                            focusCorner(i);
                          }}
                          onLostPointerCapture={() => focusCorner(null)}
                          onPointerCancel={() => focusCorner(null)}
                          onPointerUp={() => focusCorner(null)}
                          onBlur={() => focusCorner(null)}
                          onKeyUp={(e) => {
                            if (e.key.startsWith("Arrow")) focusCorner(null);
                          }}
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
                              focusCorner(i);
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
                    {corner !== null && (
                      <div
                        className="cropLens"
                        data-left={shot.points[corner].x > 0.5}
                        aria-hidden="true"
                      >
                        <canvas ref={lens} width={320} height={320} />
                        <span>4×</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="scanPanel">
                  <div className="panelHeading">
                    <Eye />
                    Preview
                    {shot.filter !== "Original" && (
                      <button
                        className="scanCompare"
                        aria-label="Compare original"
                        aria-pressed={compareOriginal}
                        onClick={() => compare(!compareOriginal)}
                      >
                        {compareOriginal ? "Show filter" : "Compare"}
                      </button>
                    )}
                    <span>
                      {compareOriginal
                        ? ""
                        : shot.mode === "Book spread"
                          ? "Two pages · "
                          : shot.mode === "ID card"
                            ? "Card ratio · "
                            : shot.mode === "Receipt" && shot.filter === "Auto"
                              ? "Grayscale · "
                              : ""}
                      {compareOriginal ? "Unfiltered" : shot.filter}
                    </span>
                    <button
                      className="inspectScan"
                      aria-label={inspect ? "Fit scan" : "Zoom in on scan"}
                      onClick={() => setInspect(!inspect)}
                    >
                      {inspect ? <ZoomOut /> : <ZoomIn />}
                    </button>
                  </div>
                  <div
                    className="scanSurface"
                    ref={inspectArea}
                    data-zoom={inspect}
                  >
                    <div className="capPhoto">
                      <canvas aria-label="Corrected preview" ref={preview} />
                      {shot.mode === "Book spread" && <div className="spine" />}
                    </div>
                  </div>
                </div>
              </div>
              <div className="filterHeading">
                <SlidersHorizontal />
                Filters
                {shots.length > 1 && (
                  <button
                    disabled={shots.every(
                      (s) =>
                        s.filter === shot.filter &&
                        s.strength === shot.strength,
                    )}
                    onClick={() =>
                      set(
                        shots.map((s) => ({
                          ...s,
                          filter: shot.filter,
                          strength: shot.strength,
                        })),
                      )
                    }
                  >
                    <Layers />
                    Apply filter to all
                  </button>
                )}
              </div>
              <div className="scanLooks" role="group" aria-label="Scan filters">
                {looks.map((look, i) => (
                  <button
                    key={look}
                    aria-pressed={shot.filter === look}
                    onClick={() =>
                      change({
                        filter: look,
                        strength: look === shot.filter ? shot.strength : 100,
                      })
                    }
                  >
                    {samples[i] && <img src={samples[i]} alt="" />}
                    {shot.filter === look && <Check />}
                    {look}
                  </button>
                ))}
              </div>
              {shot.filter === "Original" ? (
                <div className="scanStrength">
                  Original colors · Crop and perspective correction only
                </div>
              ) : (
                <label className="scanStrength">
                  Strength
                  <input
                    aria-label="Filter strength"
                    type="range"
                    min="0"
                    max="100"
                    value={shot.strength}
                    onChange={(e) => change({ strength: +e.target.value })}
                  />
                  <output>{shot.strength}%</output>
                </label>
              )}
              <div className="capRow reviewActions">
                <button
                  className="cropAction"
                  onClick={() => {
                    const detected = edges(shot.image);
                    change(
                      detected
                        ? { points: detected, missed: false }
                        : { missed: true },
                    );
                  }}
                >
                  <ScanLine />
                  Detect edges
                </button>
                <button
                  className="cropAction"
                  onClick={() => change({ points: full(), missed: false })}
                >
                  <Maximize />
                  Full image
                </button>
                <button className="rotateScan" onClick={rotate}>
                  <RotateCw />
                  Rotate
                </button>
                <button
                  className="primary addScans"
                  onClick={() => run("Adding…", finish)}
                >
                  <FilePlus />
                  Add scans
                </button>
                <button
                  className="primary previewScan"
                  onClick={() => setCropping(false)}
                >
                  <Eye />
                  Preview
                </button>
              </div>
            </>
          ) : null}
          {(busy || error) && (
            <p className="scanStatus" role="status">
              {busy || error}
            </p>
          )}
        </div>
      </fieldset>
    </dialog>
  );
}
