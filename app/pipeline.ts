import { PDFDocument } from "pdf-lib";
import { loadPdf, read, Sheet } from "./engine";
import { uid, dims, artwork, turn } from "./art";
export type Source = Awaited<ReturnType<typeof read>> & {
  properties?: import("./metadata").Properties;
  bytes: Uint8Array;
  name: string;
};
export const accept =
  ".pdf,.jpg,.jpeg,.png,.webp,.bmp,.tif,.tiff,.docx,.xlsx,.pptx";
export function send(bytes: Uint8Array, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function processFile(
  bytes: Uint8Array,
  op: string,
  options: Record<string, unknown> = {},
  signal?: AbortSignal,
) {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(bytes)]));
  form.append("options", JSON.stringify({ ...options, op }));
  const r = await fetch("/api/process", { method: "POST", body: form, signal });
  if (!r.ok) throw Error((await r.text()).slice(0, 300));
  return new Uint8Array(await r.arrayBuffer());
}
function password() {
  return new Promise<string>((resolve, reject) => {
    const dialog = document.createElement("dialog");
    dialog.className = "composer";
    dialog.innerHTML =
      '<form method="dialog"><h2>Open protected PDF</h2><label>Enter the password to create an unlocked working copy on the local server.<input type="password" required autofocus class="outlineBtn w-full my-3"/></label><div class="flex gap-3"><button formnovalidate value="cancel">Cancel</button><button class="primary" value="open">Unlock</button></div></form>';
    document.querySelector("main")!.appendChild(dialog);
    dialog.onclose = () => {
      if (dialog.returnValue === "open")
        resolve(dialog.querySelector("input")!.value);
      else reject(Error("Opening cancelled."));
      dialog.remove();
    };
    dialog.showModal();
  });
}
export async function join(parts: Uint8Array[]) {
  if (parts.length === 1) return parts[0];
  const out = await PDFDocument.create();
  for (const b of parts) {
    const src = await PDFDocument.load(b);
    for (const page of await out.copyPages(src, src.getPageIndices()))
      out.addPage(page);
  }
  return out.save();
}
export type DynamicForm = {
  kind: "xfa";
  doc: Source["doc"];
  name: string;
  bytes: Uint8Array;
  password?: string;
  canFill: boolean;
};

export async function source(files: File[]): Promise<Source> {
  const data = await openSource(files);
  if ("kind" in data) {
    await data.doc.destroy();
    throw Error(
      "Dynamic forms cannot be merged. Use Open PDF to open the form separately.",
    );
  }
  return data;
}

export async function openSource(files: File[]): Promise<Source | DynamicForm> {
  const parts: Uint8Array[] = [];
  for (const f of files) {
    const ext = f.name.split(".").pop()!.toLowerCase();
    let b: Uint8Array = new Uint8Array(await f.arrayBuffer());
    if (["jpg", "jpeg", "png"].includes(ext)) {
      const pdf = await PDFDocument.create(),
        img = ext === "png" ? await pdf.embedPng(b) : await pdf.embedJpg(b);
      const size = img.scale(
        Math.min(1, 1200 / Math.max(img.width, img.height)),
      );
      pdf
        .addPage([size.width, size.height])
        .drawImage(img, { ...size, x: 0, y: 0 });
      b = await pdf.save();
    } else if (
      ["docx", "xlsx", "pptx", "webp", "bmp", "tiff", "tif"].includes(ext)
    )
      b = await processFile(b, (ext === "tif" ? "tiff" : ext) + "-in");
    else {
      // Resolve dynamic pages before any server unlock or page copying.
      // Both operations can leave only the Adobe Reader placeholder.
      let doc: Source["doc"], key: string | undefined;
      try {
        doc = await loadPdf(b);
      } catch (error) {
        if (error instanceof Error && error.name === "PasswordException") {
          key = await password();
          doc = await loadPdf(b, key);
        } else if (ext !== "pdf") {
          throw Error("Unsupported file type.");
        } else throw error;
      }
      let keep = false;
      try {
        if (doc.isPureXfa) {
          if (files.length !== 1)
            throw Error("Open dynamic forms individually with Open PDF.");
          const flags = await doc.getPermissions();
          const { PermissionFlag } = await import("pdfjs-dist");
          keep = true;
          return {
            kind: "xfa",
            doc,
            name: f.name,
            bytes: b,
            password: key,
            canFill:
              !flags ||
              flags.includes(PermissionFlag.FILL_INTERACTIVE_FORMS) ||
              flags.includes(PermissionFlag.MODIFY_ANNOTATIONS),
          };
        }
        const { info } = await doc.getMetadata();
        const meta = info as {
          IsXFAPresent?: boolean;
          IsAcroFormPresent?: boolean;
          EncryptFilterName?: string;
        };
        if (meta.IsXFAPresent && !meta.IsAcroFormPresent)
          throw Error(
            "Folio cannot render this XFA layout. Open the original in Adobe Acrobat Reader.",
          );
        if (key || meta.EncryptFilterName) {
          b = await processFile(b, "unlock", {
            password: key ?? (await password()),
          });
        } else if (files.length === 1) {
          const data = await read(b, doc);
          keep = true;
          return { ...data, name: f.name, bytes: b };
        }
      } finally {
        if (!keep) await doc.destroy();
      }
    }
    parts.push(b);
  }
  const bytes = await join(parts);
  return {
    ...(await read(bytes)),
    name: files[0].name.replace(/\.[^.]+$/, "") + ".pdf",
    bytes,
  };
}
export function range(text: string, n: number) {
  if (!text.trim()) return Array.from({ length: n }, (_, i) => i);
  const list: number[] = [];
  for (const part of text.split(",")) {
    const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m || +m[1] < 1 || +(m[2] || m[1]) > n || +(m[2] || m[1]) < +m[1])
      throw Error("Choose pages from 1 to " + n + ", for example 1, 3-5.");
    for (let i = +m[1]; i <= +(m[2] || m[1]); i++) list.push(i - 1);
  }
  return [...new Set(list)];
}
export function remap(old: Sheet, next: Sheet, op: string, crop: number[]) {
  const [w, h] = dims(old),
    [nw, nh] = dims(next);
  const k = op === "resize" ? Math.min(nw / w, nh / h) : 1;
  const dx = op === "crop" ? (-w * crop[0]) / 100 : (nw - w * k) / 2,
    dy = op === "crop" ? (-h * crop[1]) / 100 : (nh - h * k) / 2;
  return {
    ...next,
    id: old.id,
    bookmark: old.bookmark,
    ocr:
      old.ocr && op !== "scan"
        ? (() => {
            const a = old.rotation + old.angle;
            const [x, y, right, top] = old.view,
              scale = old.width / (right - x);
            const words = old.ocr.words
              .map((word) => {
                const c = turn(
                  (word.x - (x + right) / 2) * scale,
                  ((y + top) / 2 - word.y) * scale,
                  a,
                );
                return {
                  ...word,
                  x: (c.x + w / 2) * k + dx,
                  y: nh - ((c.y + h / 2) * k + dy),
                  w: word.w * k,
                  h: word.h * k,
                  angle: word.angle - a,
                };
              })
              .filter(
                (word) =>
                  word.x >= 0 && word.y >= 0 && word.x < nw && word.y < nh,
              );
            return { text: words.map((t) => t.value).join(" "), words };
          })()
        : undefined,
    marks: old.marks.map((m) => ({
      ...m,
      x: m.x * k + dx,
      y: m.y * k + dy,
      w: m.w * k,
      h: m.h * k,
    })),
  };
}
export async function label(p: Sheet, value: string, water: boolean) {
  const [w, h] = dims(p),
    kind = water ? "Watermark" : "Text",
    color = "#182d4e",
    art = await artwork(kind, value, color);
  const k = Math.min((w * 0.7) / art.w, water ? 3 : 0.65);
  return {
    ...p,
    marks: [
      ...p.marks,
      {
        ...art,
        id: uid(),
        kind,
        value,
        color,
        x: w / 2,
        y: water ? h / 2 : h - 20,
        w: art.w * k,
        h: art.h * k,
        a: water ? -30 : 0,
        opacity: water ? 0.22 : 1,
      },
    ],
  };
}
