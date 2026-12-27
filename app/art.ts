import { Transform } from "konva/lib/Util";
import QR from "qrcode";
import type { Sheet } from "./engine";
export type Mark = {
  id: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  a: number;
  opacity: number;
  color: string;
  value: string;
  src: string;
  group?: string;
  font?: string;
  bold?: boolean;
  align?: "left" | "center" | "right";
  italic?: boolean;
  locked?: boolean;
  hidden?: boolean;
};
export const uid = () => crypto.randomUUID();
export function turn(x: number, y: number, angle: number) {
  const t = new Transform();
  t.rotate((angle * Math.PI) / 180);
  return t.point({ x, y });
}
export function dims(s: Sheet) {
  return (s.rotation + s.angle) % 180
    ? [s.height, s.width]
    : [s.width, s.height];
}
export function rotateSheet(s: Sheet, a: number) {
  const [w, h] = dims(s);
  return {
    ...s,
    angle: s.angle + a,
    marks: s.marks.map((m) => ({
      ...m,
      x: a > 0 ? h - m.y : m.y,
      y: a > 0 ? m.x : w - m.x,
      a: m.a + a,
    })),
  };
}
export const signed = (k: string) =>
  ["Signature", "Initials", "Freehand"].includes(k);
export const editable = (m: Mark) =>
  !m.value.startsWith("data:image/") &&
  ![
    "Underline",
    "Strikeout",
    "Rectangle",
    "Ellipse",
    "Arrow",
    "Line",
    "Highlight",
    "Form field",
  ].includes(m.kind);
export async function artwork(
  kind: string,
  value: string,
  color: string,
  style: Partial<Mark> = {},
) {
  const c = document.createElement("canvas"),
    ctx = c.getContext("2d")!;
  let w = 150,
    h = 50;
  if (kind === "QR code") {
    await QR.toCanvas(c, value, { width: 800, color: { dark: color } });
    w = h = 100;
  } else if (value.startsWith("data:image/")) {
    const img = new Image();
    img.src = value;
    await img.decode();
    const scale = Math.min(1, 3000 / Math.max(img.width, img.height));
    c.width = img.width * scale;
    c.height = img.height * scale;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    if (signed(kind)) {
      const data = ctx.getImageData(0, 0, c.width, c.height),
        d = data.data;
      for (let i = 0; i < d.length; i += 4)
        d[i + 3] *= Math.min(
          1,
          (255 - Math.min(d[i], d[i + 1], d[i + 2])) / 160,
        );
      ctx.putImageData(data, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    w = Math.min(180, (180 * c.width) / c.height);
    h = (w * c.height) / c.width;
  } else if (value) {
    const font = signed(kind)
      ? 'italic 38px "Segoe Script", cursive'
      : kind === "Stamp"
        ? "bold 26px Arial"
        : (style.bold ? "bold " : "") +
          (style.italic ? "italic " : "") +
          "22px " +
          (style.font || "Arial");
    // Wait for the selected face before measuring and rasterizing the PDF mark.
    if (style.font?.endsWith(" Variable")) await document.fonts.load(font, value);
    ctx.font = font;
    const lines = value.split("\n"),
      pad = signed(kind) ? 18 : 10,
      lh = signed(kind) ? 55 : 32;
    w = Math.min(
      1400,
      Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width))) +
        2 * pad,
    );
    h = Math.min(1200, lh * lines.length + 2 * pad);
    c.width = w * 3;
    c.height = h * 3;
    ctx.scale(3, 3);
    ctx.font = font;
    if (kind === "Comment") {
      ctx.fillStyle = "#fff1a3";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 3;
    if (kind === "Stamp") ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.textBaseline = "middle";
    ctx.textAlign = style.align || "left";
    const left =
      style.align === "center"
        ? w / 2
        : style.align === "right"
          ? w - pad
          : pad;
    lines.forEach((l, i) =>
      ctx.fillText(l, left, pad + (i + 0.5) * lh, w - 2 * pad),
    );
  } else {
    h = ["Highlight", "Underline", "Strikeout"].includes(kind)
      ? 20
      : kind === "Line"
        ? 10
        : kind === "Arrow"
          ? 25
          : kind === "Form field"
            ? 34
            : 85;
    c.width = w * 4;
    c.height = h * 4;
    ctx.scale(4, 4);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 3;
    if (kind === "Ellipse") {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2 - 2, h / 2 - 2, 0, 0, 7);
      ctx.stroke();
    } else if (kind === "Highlight") ctx.fillRect(0, 0, w, h);
    else if (kind === "Underline" || kind === "Strikeout")
      ctx.fillRect(0, kind === "Underline" ? h - 3 : h / 2 - 1, w, 2);
    else if (["Line", "Arrow"].includes(kind)) {
      ctx.fillRect(0, h / 2 - 2, w - 2, 4);
      if (kind === "Arrow") {
        ctx.beginPath();
        ctx.moveTo(w, h / 2);
        ctx.lineTo(w - 18, 0);
        ctx.lineTo(w - 18, h);
        ctx.fill();
      }
    } else ctx.strokeRect(2, 2, w - 4, h - 4);
  }
  return { src: c.toDataURL(), w, h };
}
export function bounds(ms: Mark[]) {
  const points = ms.flatMap((m) =>
    [-1, 1].flatMap((i) =>
      [-1, 1].map((j) => {
        const p = turn((i * m.w) / 2, (j * m.h) / 2, m.a);
        return { x: m.x + p.x, y: m.y + p.y };
      }),
    ),
  );
  const l = Math.min(...points.map((p) => p.x)),
    r = Math.max(...points.map((p) => p.x)),
    t = Math.min(...points.map((p) => p.y)),
    b = Math.max(...points.map((p) => p.y));
  return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t, a: 0 };
}
