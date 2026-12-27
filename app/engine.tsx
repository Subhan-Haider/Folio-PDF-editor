import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PDFDocument, degrees } from "pdf-lib";
import { Mark, turn, dims, bounds } from "./art";
export type Word = {
  x: number;
  y: number;
  w: number;
  h: number;
  value: string;
  angle: number;
};
export type Sheet = {
  bookmark?: string;
  ocr?: { text: string; words: Word[] };
  id: string;
  index: number;
  view: number[];
  width: number;
  height: number;
  rotation: number;
  angle: number;
  marks: Mark[];
};
export async function loadPdf(bytes: Uint8Array, password?: string) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdf.getDocument({
    data: bytes.slice(),
    enableXfa: true,
    password,
  });
  try {
    return await task.promise;
  } catch (error) {
    await task.destroy();
    throw error;
  }
}
export async function read(bytes: Uint8Array, loaded?: PDFDocumentProxy) {
  const doc = loaded ?? (await loadPdf(bytes));
  if (doc.isPureXfa) {
    await doc.destroy();
    throw Error("Open this dynamic form separately with Open PDF.");
  }
  const pages: Sheet[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const { width, height } = page.getViewport({ scale: 1, rotation: 0 });
    pages.push({
      index: i,
      id: crypto.randomUUID(),
      view: page.view,
      width,
      height,
      rotation: page.rotate,
      angle: 0,
      marks: [],
    });
  }
  return { doc, pages };
}
export function Preview({
  doc,
  s,
  width,
  onError,
  accessible = false,
  pageNumber,
}: {
  accessible?: boolean;
  pageNumber?: number;
  doc: PDFDocumentProxy;
  s: Sheet;
  width: number;
  onError: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [content, setContent] = useState<{
    doc: PDFDocumentProxy;
    index: number;
    text: string;
  }>();
  useEffect(() => {
    if (!accessible || s.ocr?.text || !ref.current) return;
    let stopped = false;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        doc
          .getPage(s.index)
          .then((page) => page.getTextContent())
          .then(({ items }) => {
            const text = items
              .map((item) =>
                "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
              )
              .join("")
              .trim();
            if (!stopped)
              setContent({
                doc,
                index: s.index,
                text:
                  text ||
                  "No text detected. Use OCR to recognize scanned text.",
              });
          })
          .catch(() => {
            if (!stopped)
              setContent({
                doc,
                index: s.index,
                text: "Page text unavailable.",
              });
          });
      },
      { rootMargin: "300px" },
    );
    io.observe(ref.current);
    return () => {
      stopped = true;
      io.disconnect();
    };
  }, [accessible, doc, s.index, s.ocr?.text]);
  useEffect(() => {
    let task: any,
      stop = false,
      ticket = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        const generation = ++ticket;
        if (!entry.isIntersecting) {
          task?.cancel();
          task = undefined;
          if (ref.current) {
            ref.current.width = 0;
            ref.current.height = 0;
          }
          return;
        }
        doc
          .getPage(s.index)
          .then((page) => {
            if (stop || generation !== ticket) return;
            const canvas = ref.current!,
              scale = Math.min(
                (width * 2) / s.width,
                Math.sqrt(12000000 / (s.width * s.height)),
                8192 / Math.max(s.width, s.height),
              );
            const viewport = page.getViewport({ scale, rotation: 0 });
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            task = page.render({ canvas, viewport });
            return task.promise;
          })
          .catch(() => {
            if (!stop && generation === ticket) onError();
          });
      },
      { rootMargin: "300px" },
    );
    io.observe(ref.current!);
    return () => {
      stop = true;
      io.disconnect();
      task?.cancel();
    };
  }, [doc, s.index, width]);
  return (
    <>
      <canvas aria-hidden="true" ref={ref} className="block w-full h-full" />
      {accessible && (
        <div
          className="sr-only"
          role="group"
          aria-label={pageNumber ? "Page " + pageNumber : "Page text"}
        >
          {s.ocr?.text ||
            (content?.doc === doc && content.index === s.index
              ? content.text
              : "")}
          {s.marks
            .filter(
              (m) =>
                !m.hidden &&
                m.opacity > 0 &&
                m.value &&
                !m.value.startsWith("data:image/"),
            )
            .map((m) => (
              <div key={m.id}>{m.value}</div>
            ))}
        </div>
      )}
    </>
  );
}
export async function save(bytes: Uint8Array, pages: Sheet[]) {
  const src = await PDFDocument.load(bytes),
    out = await PDFDocument.create();
  for (const s of pages) {
    const [p] = await out.copyPages(src, [s.index - 1]);
    out.addPage(p);
    p.setRotation(degrees((s.rotation + s.angle + 360) % 360));
    const [x, y, right, top] = s.view;
    const box = { x, y, width: right - x, height: top - y };
    const [w, h] = dims(s),
      angle = s.rotation + s.angle;
    // Display coordinates are y-down. Undo page rotation around the crop center.
    const point = (x: number, y: number) => {
      const v = turn(x - w / 2, y - h / 2, -angle);
      return {
        x: box.x + box.width / 2 + v.x * scale,
        y: box.y + box.height / 2 - v.y * scale,
      };
    };
    const scale = box.width / s.width;
    if (s.ocr?.words.length) {
      const font = await out.embedFont("Helvetica");
      for (const word of s.ocr.words) {
        const value = word.value.replace(/[^\x20-\x7e\xa0-\xff]/g, " ").trim();
        if (!value) continue;
        const size = Math.min(
          word.h * 1.1,
          word.w / Math.max(0.1, font.widthOfTextAtSize(value, 1)),
        );
        if (size > 0)
          p.drawText(value, {
            x: word.x,
            y: word.y,
            size,
            font,
            rotate: degrees(word.angle),
            opacity: 0,
          });
      }
    }
    for (const m of s.marks) {
      if (m.hidden) continue;
      const d = turn(-m.w / 2, m.h / 2, m.a);
      const origin = point(m.x + d.x, m.y + d.y);
      p.drawImage(await out.embedPng(m.src), {
        ...origin,
        width: m.w * scale,
        height: m.h * scale,
        rotate: degrees(angle - m.a),
        opacity: m.opacity,
      });
      if (
        m.kind === "Text" &&
        /^[\x20-\x7e\xa0-\xff\n]+$/.test(m.value) &&
        m.opacity > 0
      ) {
        // Preserve text extraction for supported glyphs while drawing identical artwork.
        const lines = m.value.split("\n"),
          lh = m.h / (32 * lines.length + 20);
        lines.forEach((line, i) => {
          const offset = turn(
            -m.w / 2 + Math.min(10 * lh, m.w / 4),
            -m.h / 2 + (34 + i * 32) * lh,
            m.a,
          );
          p.drawText(line, {
            ...point(m.x + offset.x, m.y + offset.y),
            size:
              Math.min(lh * 22, (m.w / Math.max(1, line.length)) * 1.6) * scale,
            rotate: degrees(angle - m.a),
            opacity: 0,
          });
        });
      }
      if (m.kind === "Form field") {
        const b = bounds([{ ...m, a: m.a - angle }]),
          center = point(m.x, m.y);
        const field = out
          .getForm()
          .createTextField("Field_" + out.getPageCount() + "_" + m.id);
        const rot = (((angle - m.a) % 360) + 360) % 360;
        const rect =
          rot % 90 === 0
            ? {
                ...origin,
                width: m.w * scale,
                height: m.h * scale,
                rotate: degrees(rot),
              }
            : {
                x: center.x - (b.w * scale) / 2,
                y: center.y - (b.h * scale) / 2,
                width: b.w * scale,
                height: b.h * scale,
                rotate: degrees(0),
              };
        field.addToPage(p, {
          ...rect,
          borderWidth: 0,
          backgroundColor: undefined,
          borderColor: undefined,
        });
      }
    }
  }
  return out.save();
}
