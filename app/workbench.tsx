import { withProperties } from "./metadata";
import { Live, Compare, Crop, ScanPreview } from "./compare";
import { useState, useEffect, useRef } from "react";
import {
  X,
  RotateCw,
  RotateCcw,
  Copy,
  Trash2,
  Scissors,
  ArrowDownUp,
  FilePlus,
  Files,
  LayoutGrid,
  Crop as CropIcon,
  CloudUpload,
  Printer,
  Download,
  FileText,
  FileImage,
  FileSpreadsheet,
  Presentation,
  FileCode,
  Images,
  Check,
  ScanLine,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
} from "lucide-react";
import { zipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import {
  accept,
  source,
  send,
  range,
  processFile,
  join,
  Source,
  label,
  remap,
} from "./pipeline";
import { read, save, Sheet } from "./engine";
import { rotateSheet, uid, dims } from "./art";
import "./scan-pages.css";
import { Sort } from "./sort";
type Props = {
  camera: () => void;
  tool: string;
  file: Source;
  pages: Sheet[];
  index: number;
  initial: File[];
  close: () => void;
  change: (v: Sheet[], i?: number) => void;
  apply: (b: Uint8Array, list: Sheet[], i: number) => Promise<void>;
  sheet: (
    p: Sheet,
    w: number,
    t: boolean,
    doc?: Source["doc"],
  ) => React.ReactNode;
};
const sizes: Record<string, number[]> = {
  A4: [595, 842],
  Letter: [612, 792],
  Legal: [612, 1008],
};
const imageFormats = ["jpg", "png", "webp", "bmp", "svg", "tiff"];
const formats = [
  ...imageFormats,
  "docx",
  "xlsx",
  "pptx",
  "txt",
  "html",
  "images",
];
const exportOptions = [
  ["PDF", "PDF", FileText],
  ["docx", "Word DOCX", FileText],
  ["xlsx", "Excel XLSX", FileSpreadsheet],
  ["pptx", "PowerPoint PPTX", Presentation],
  ["png", "PNG", FileImage],
  ["jpg", "JPEG", FileImage],
  ["webp", "WebP", FileImage],
  ["svg", "SVG", FileImage],
  ["tiff", "TIFF", FileImage],
  ["bmp", "BMP", FileImage],
  ["txt", "Text TXT", FileText],
  ["html", "HTML", FileCode],
  ["images", "Extract images", Images],
] as const;
const explain: Record<string, string> = {
  tiff: "TIFF files download as individual page images. The preview shows the source pages.",
  svg: "SVG text is converted to outlines.",
  docx: "Word pages contain rendered images to preserve appearance.",
  pptx: "One rendered page per slide.",
  xlsx: "Detected tables or selectable text lines, one sheet per page. No OCR.",
  txt: "Selectable text only. Scanned pages need OCR.",
  html: "Self-contained HTML with embedded page images.",
  images: "Embedded image files in a ZIP archive.",
};
const sizeText = (b: number) =>
  b > 1048576
    ? (b / 1048576).toFixed(2) + " MB"
    : (b / 1024).toFixed(1) + " KB";
export function Workbench({
  camera,
  tool,
  file,
  pages,
  index,
  initial,
  close,
  change,
  apply,
  sheet,
}: Props) {
  const directCrop = tool === "Crop";
  const started = useRef(false),
    dialog = useRef<HTMLDialogElement>(null),
    pick = useRef<HTMLInputElement>(null);
  const [editable, Editable] = useState(false);
  const [busy, B] = useState(""),
    [error, E] = useState(""),
    [selected, S] = useState<string[]>([]),
    [imported, F] = useState<Source>(),
    [position, P] = useState(pages.length),
    [text, V] = useState(directCrop ? String(index + 1) : ""),
    [mode, M] = useState(
      directCrop
        ? "Crop"
        : tool === "Split"
          ? "Every page"
          : tool === "Organize"
            ? "Pages"
            : tool === "Filters"
              ? "Auto"
              : tool === "Protect"
                ? "Add password"
                : tool === "Export"
                  ? "PDF"
                  : "jpg",
    );
  const [cuts, C] = useState<number[]>([]),
    [dpi, D] = useState(144),
    [quality, Q] = useState(75),
    [level, L] = useState("Medium"),
    [name, N] = useState(file.name.replace(/\.pdf$/i, "")),
    [password, K] = useState(""),
    [crop, H] = useState([5, 5, 5, 5]),
    [paper, T] = useState("A4"),
    [custom, U] = useState([595, 842]),
    [brightness, A] = useState(0),
    [contrast, G] = useState(1),
    [saturation, setSat] = useState(1),
    [sharpness, setSharp] = useState(0),
    [water, W] = useState("DRAFT");
  const [previousResult, R] = useState<{
    bytes: Uint8Array;
    ext: string;
    preview?: Source;
    original?: number;
    changes?: Sheet[];
    info?: string;
  }>();
  const merge = tool === "Merge",
    split = tool === "Split",
    organize = directCrop || tool === "Organize",
    compress = tool === "Compress",
    protect = tool === "Protect",
    exp = tool === "Export",
    convert = tool === "Convert" || (exp && formats.includes(mode)),
    filter = tool === "Filters",
    scan = tool === "Scan";
  const current = merge ? imported : file,
    items = merge ? imported?.pages || [] : pages,
    n = pages.length;

  const selectedPages = () => range(text, n).map((i) => pages[i]);
  const op = scan ? "scan" : filter ? "filters" : mode.toLowerCase();
  async function run(fn: () => Promise<void>) {
    B("Processing…");
    E("");
    try {
      await fn();
    } catch (e) {
      E(e instanceof Error ? e.message : "Processing failed");
    } finally {
      B("");
    }
  }
  async function add(files: File[]) {
    if (!files.length) return;
    await run(async () => {
      B("Reading files…");
      const src = await source(files);
      if (imported) {
        const bytes = await join([imported.bytes, src.bytes]),
          next = await read(bytes);
        const extra = next.pages.slice(imported.doc.numPages);
        F({ ...next, bytes, name: src.name, pages: [...items, ...extra] });
        S([...selected, ...extra.map((p) => p.id)]);
        src.doc.destroy();
      } else {
        F(src);
        S(src.pages.map((p) => p.id));
      }
    });
  }
  useEffect(() => {
    dialog.current?.showModal();
    if (initial.length && !started.current) {
      started.current = true;
      add(initial);
    }
  }, []);
  useEffect(
    () => () => {
      imported?.doc.destroy();
    },
    [imported?.doc],
  );
  useEffect(
    () => () => {
      previousResult?.preview?.doc.destroy();
    },
    [previousResult?.preview?.doc],
  );
  useEffect(() => {
    R(undefined);
    E("");
  }, [
    mode,
    name,
    text,
    dpi,
    quality,
    level,
    editable,
    password,
    paper,
    custom,
    brightness,
    contrast,
    saturation,
    sharpness,
    crop,
    water,
    selected,
  ]);
  function toggle(id: string) {
    S(
      selected.includes(id)
        ? selected.filter((v) => v !== id)
        : [...selected, id],
    );
  }
  function order(list: Sheet[], focus = pages[index].id) {
    if (!list.length) {
      E("Keep at least one page.");
      return;
    }
    E("");
    R(undefined);
    change(
      list,
      Math.max(
        0,
        list.findIndex((p) => p.id === focus),
      ),
    );
  }
  async function insert() {
    if (!imported || !chosen.length) return;
    const bytes = await save(imported.bytes, chosen);
    const extra = chosen.map((p, i) => ({
      ...p,
      index: file.doc.numPages + i + 1,
    }));
    await apply(
      bytes,
      [...pages.slice(0, position), ...extra, ...pages.slice(position)],
      position,
    );
    close();
  }
  async function blank() {
    const d = await PDFDocument.create();
    d.addPage([595, 842]);
    const bytes = await d.save(),
      data = await read(bytes);
    const page = { ...data.pages[0], index: file.doc.numPages + 1 };
    await apply(
      bytes,
      [...pages.slice(0, position), page, ...pages.slice(position)],
      position,
    );
    data.doc.destroy();
    P(position + 1);
  }
  function groups() {
    if (mode === "Every page") return pages.map((p) => [p]);
    if (mode === "After selected pages") {
      const rows: Sheet[][] = [[]];
      pages.forEach((p, i) => {
        rows[rows.length - 1].push(p);
        if (cuts.includes(i) && i < n - 1) rows.push([]);
      });
      return rows;
    }
    if (mode === "Extract") return [selectedPages()];
    return (text.trim() ? text.split(";") : [""]).map((v) => {
      if (text && !v.trim()) throw Error("Empty range");
      return range(v, n).map((i) => pages[i]);
    });
  }
  let groupsList: Sheet[][] = [],
    invalid = "";
  try {
    groupsList = split ? groups() : [selectedPages()];
  } catch (e) {
    invalid = String(e);
  }
  const chosen = directCrop
    ? (groupsList[0] ?? [])
    : items.filter((p) => selected.includes(p.id));
  const result = invalid ? undefined : previousResult;
  async function zip() {
    const files: Record<string, Uint8Array> = {};
    for (let i = 0; i < groupsList.length; i++) {
      B("Creating PDF " + (i + 1) + " of " + groupsList.length);
      files["Part-" + (i + 1) + ".pdf"] = await withProperties(
        await save(file.bytes, groupsList[i]),
        file,
        name + "-" + (i + 1),
      );
    }
    send(zipSync(files, { level: 0 }), name + ".zip");
  }
  async function removeBlanks() {
    const kept: Sheet[] = [];
    for (const [i, p] of pages.entries()) {
      B("Checking page " + (i + 1) + " of " + n);
      if (p.marks.length) {
        kept.push(p);
        continue;
      }
      const src = await file.doc.getPage(p.index),
        viewport = src.getViewport({
          scale: Math.min(2, 1600 / Math.max(p.width, p.height)),
        });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await src.render({ canvas, viewport }).promise;
      const pixels = canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height).data;
      if (pixels.some((v) => v < 242) || (await src.getAnnotations()).length)
        kept.push(p);
    }
    if (kept.length === n) throw Error("No blank pages found.");
    if (
      kept.length &&
      confirm("Remove " + (n - kept.length) + " blank pages?")
    ) {
      order(kept);
      P(kept.length);
      S([]);
    }
    if (!kept.length) throw Error("All pages appear blank.");
  }
  async function generate() {
    const list = organize ? chosen : selectedPages();
    if (!list.length) throw Error("Select pages first.");
    const edit = organize || filter || scan,
      labels = mode === "Page numbers" || mode === "Watermark";
    if (labels) {
      if (mode === "Watermark" && !water.trim())
        throw Error("Enter watermark text.");
      const changes = await Promise.all(
        list.map((p) =>
          label(
            p,
            mode === "Watermark" ? water : String(pages.indexOf(p) + 1),
            mode === "Watermark",
          ),
        ),
      );
      const bytes = await save(file.bytes, changes);
      R({
        bytes,
        ext: "pdf",
        changes,
        preview: { ...(await read(bytes)), bytes, name },
      });
      return;
    }
    B("Preparing " + list.length + " pages…");
    const input =
      !edit &&
      list.length === file.doc.numPages &&
      list.every(
        (p, i) => p.index === i + 1 && !p.angle && !p.ocr && !p.marks.length,
      )
        ? file.bytes
        : await save(
            file.bytes,
            edit
              ? list.map((p) => ({ ...p, marks: [], ocr: undefined }))
              : list,
          );
    const size = sizes[paper] || custom;
    if (op === "resize" && size.some((v) => v < 20 || v > 10000))
      throw Error("Page dimensions must be 20–10000 pt.");
    if (
      op === "crop" &&
      (crop.some((v) => v < 0) ||
        crop[0] + crop[2] >= 99 ||
        crop[1] + crop[3] >= 99)
    )
      throw Error("Crop margins must leave a visible page.");
    const task = compress
      ? level === "Lossless"
        ? "clean"
        : "compress"
      : protect
        ? mode === "Add password"
          ? "protect"
          : "unlock"
        : exp && !convert
          ? (
              {
                PDF: "pdf",
                "Flatten annotations": "flatten",
                "Remove metadata": "clean",
                Repair: "repair",
              } as Record<string, string>
            )[mode]
          : op;
    if (task === "protect" && !password) throw Error("Enter a password.");
    B("Processing " + task + "…");
    const payload =
      task === "protect" ? await withProperties(input, file, name) : input;
    let bytes =
      task === "pdf" || task === "unlock"
        ? input
        : await processFile(payload, task, {
            dpi,
            quality,
            password,
            crop,
            size,
            mode,
            brightness,
            contrast,
            saturation,
            sharpness,
            editable,
          });
    const ext = convert
      ? mode === "images" || (imageFormats.includes(mode) && list.length > 1)
        ? "zip"
        : mode
      : "pdf";
    if (
      ext === "pdf" &&
      !edit &&
      task !== "protect" &&
      mode !== "Remove metadata"
    )
      bytes = await withProperties(bytes, file, name);
    const preview =
      ext === "pdf" && task !== "protect"
        ? { ...(await read(bytes)), bytes, name }
        : undefined;
    if (edit && preview) {
      const changes = preview.pages.map((p, i) => remap(list[i], p, op, crop));
      preview.pages = changes;
      R({ bytes, ext, preview, changes });
      return;
    }
    R({
      bytes,
      ext,
      preview,
      original: input.length,
      info:
        ext === "txt"
          ? new TextDecoder().decode(bytes).slice(0, 5000)
          : undefined,
    });
  }
  async function confirmChanges() {
    if (!result?.changes) return;
    const labels = ["Page numbers", "Watermark"].includes(mode);
    const list = pages.map((p) => {
      const i = result.changes!.findIndex((v) => v.id === p.id);
      if (i < 0) return p;
      return labels
        ? result.changes![i]
        : { ...result.changes![i], index: file.doc.numPages + i + 1 };
    });
    if (labels) change(list);
    else await apply(result.bytes, list, index);
    close();
  }
  function print(bytes: Uint8Array) {
    const frame = document.createElement("iframe"),
      url = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
      );
    frame.style.cssText =
      "position:fixed;width:1px;height:1px;bottom:0;opacity:0";
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    };
    frame.src = url;
    document.body.appendChild(frame);
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 120000);
  }
  const choices = (values: string[]) => (
    <select
      aria-label="Operation"
      value={mode}
      onChange={(e) => M(e.target.value)}
    >
      {values.map((v) => (
        <option key={v} value={v}>
          {formats.includes(v)
            ? v === "images"
              ? "Extract images"
              : v.toUpperCase()
            : v}
        </option>
      ))}
    </select>
  );
  const insertAt = (
    <label>
      Insert
      <select
        aria-label="Insert position"
        value={position}
        onChange={(e) => P(+e.target.value)}
      >
        {Array.from({ length: n + 1 }, (_, i) => (
          <option key={i} value={i}>
            {i === n ? "At end" : "Before page " + (i + 1)}
          </option>
        ))}
      </select>
    </label>
  );
  const ranges = (
    <label>
      Pages
      <input
        aria-label="Page ranges"
        placeholder={
          split && mode === "Ranges" ? "1-3; 4,6; 7-9" : "All or 1, 3-5"
        }
        value={text}
        onChange={(e) => V(e.target.value)}
      />
    </label>
  );
  const selection = (
    <>
      <button onClick={() => S(items.map((p) => p.id))}>Select all</button>
      <button onClick={() => S([])}>Clear</button>
      <small>{chosen.length} selected</small>
    </>
  );
  const sample = (p: Sheet, i: number) => (
    <button
      className={"sample " + (selected.includes(p.id) ? "picked" : "")}
      onClick={() => toggle(p.id)}
    >
      <div style={{ position: "relative" }}>
        {sheet(p, 108, true, current!.doc)}
        {mode === "Crop" && selected.includes(p.id) && (
          <div
            style={{
              position: "absolute",
              inset: [crop[1], crop[2], crop[3], crop[0]]
                .map((x) => x + "%")
                .join(" "),
              outline: "2px dashed #2464ee",
              background: "#2563eb18",
            }}
          />
        )}
      </div>
      <span>
        {selected.includes(p.id) ? "✓ " : ""}
        {i + 1}
      </span>
    </button>
  );
  const view = (p: Sheet, src = file, width = 108) => (
    <div className="sample" key={p.id}>
      {sheet(p, width, true, src.doc)}
      <span>
        Page{" "}
        {src.pages === pages
          ? pages.indexOf(p) + 1
          : pages.includes(p)
            ? pages.indexOf(p) + 1
            : src.pages.indexOf(p) + 1}
      </span>
    </div>
  );
  const adjustable = organize && mode !== "Pages";
  const raster = filter || (compress && level !== "Lossless");
  const visualOutput =
    result &&
    ((imageFormats.includes(mode) && mode !== "tiff") || mode === "html");
  return (
    <dialog
      className="bench"
      data-task={tool}
      aria-label={tool}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (merge && !busy) add(Array.from(e.dataTransfer.files));
      }}
      onDragOver={(e) => e.preventDefault()}
    >
      <div className="benchTitle">
        <h2>
          {scan ? (
            <ScanLine />
          ) : exp ? (
            <Download />
          ) : merge ? (
            <Files />
          ) : split ? (
            <Scissors />
          ) : directCrop ? (
            <CropIcon />
          ) : organize ? (
            <LayoutGrid />
          ) : null}
          {tool}
          {merge || split || organize || scan ? " pages" : ""}
        </h2>
        <button aria-label="Close tool" disabled={!!busy} onClick={close}>
          <X />
        </button>
      </div>
      <fieldset disabled={!!busy}>
        {scan && (
          <ScanPages
            file={file}
            pages={pages}
            index={index}
            sheet={sheet}
            camera={camera}
            selection={groupsList[0] ?? []}
            text={text}
            setText={V}
            dpi={dpi}
            setDpi={D}
            preview={result?.preview}
            status={busy || error || invalid}
            prepare={() => run(generate)}
            applyScan={() => run(confirmChanges)}
            reset={() => R(undefined)}
          />
        )}
        {merge && (
          <>
            <input
              ref={pick}
              hidden
              type="file"
              multiple
              accept={accept}
              onChange={(e) => {
                add(Array.from(e.target.files || []));
                e.target.value = "";
              }}
            />
            <button className="dropzone" onClick={() => pick.current?.click()}>
              <CloudUpload />
              Add files or drop them here
            </button>
            <p>
              PDF, PNG, JPG, WebP, TIFF, BMP, DOCX, XLSX and PPTX. Office, WebP,
              TIFF and BMP files convert on the local server with simplified
              layout.
            </p>
            <div className="row">
              {selection}
              {insertAt}
              <button
                className="primary"
                disabled={!chosen.length}
                onClick={() => run(insert)}
              >
                Merge selected pages
              </button>
            </div>
          </>
        )}
        {organize && (
          <>
            <div className="row">
              {directCrop ? (
                <>
                  {ranges}
                  <button onClick={() => V(String(index + 1))}>
                    Current page
                  </button>
                  <button onClick={() => V("1-" + n)}>All pages</button>
                  <button onClick={() => H([0, 0, 0, 0])}>Reset margins</button>
                </>
              ) : (
                choices([
                  "Pages",
                  "Crop",
                  "Resize",
                  "Page numbers",
                  "Watermark",
                ])
              )}
              {!directCrop && selection}
            </div>
            {!adjustable && (
              <div className="row">
                <button
                  title="Rotate selection left"
                  disabled={!chosen.length}
                  onClick={() =>
                    order(
                      pages.map((p) =>
                        chosen.includes(p) ? rotateSheet(p, -90) : p,
                      ),
                    )
                  }
                >
                  <RotateCcw />
                </button>
                <button
                  title="Rotate selection right"
                  disabled={!chosen.length}
                  onClick={() =>
                    order(
                      pages.map((p) =>
                        chosen.includes(p) ? rotateSheet(p, 90) : p,
                      ),
                    )
                  }
                >
                  <RotateCw />
                </button>
                <button
                  title="Duplicate selection"
                  disabled={!chosen.length}
                  onClick={() =>
                    order(
                      pages.flatMap((p) =>
                        chosen.includes(p) ? [p, { ...p, id: uid() }] : [p],
                      ),
                    )
                  }
                >
                  <Copy />
                </button>
                <button
                  title="Delete selection"
                  disabled={!chosen.length || chosen.length === n}
                  onClick={() => {
                    order(pages.filter((p) => !chosen.includes(p)));
                    S([]);
                    P(n - chosen.length);
                  }}
                >
                  <Trash2 />
                </button>
                <button onClick={() => order([...pages].reverse())}>
                  <ArrowDownUp />
                  Reverse
                </button>
                <button onClick={() => run(removeBlanks)}>
                  Remove blank pages
                </button>
                {insertAt}
                <button onClick={() => run(blank)}>
                  <FilePlus />
                  Insert blank
                </button>
              </div>
            )}
            {mode === "Crop" && (
              <div className="row margins">
                {["Left", "Top", "Right", "Bottom"].map((v, i) => (
                  <label key={v}>
                    {v} %
                    <input
                      type="number"
                      min="0"
                      max="98"
                      step="0.1"
                      value={crop[i]}
                      onChange={(e) =>
                        H(crop.map((x, j) => (i === j ? +e.target.value : x)))
                      }
                    />
                  </label>
                ))}
              </div>
            )}
            {mode === "Crop" && chosen.length > 0 && (
              <Crop
                page={chosen[0]}
                file={file}
                sheet={sheet}
                crop={crop}
                change={H}
              />
            )}
            {mode === "Resize" && (
              <div className="row">
                <select value={paper} onChange={(e) => T(e.target.value)}>
                  {["A4", "Letter", "Legal", "Custom"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                {paper === "Custom" &&
                  custom.map((v, i) => (
                    <label key={i}>
                      {i ? "Height" : "Width"} pt
                      <input
                        type="number"
                        value={v}
                        onChange={(e) =>
                          U(
                            custom.map((x, j) =>
                              i === j ? +e.target.value : x,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
              </div>
            )}
            {mode === "Watermark" && (
              <input
                aria-label="Watermark"
                value={water}
                onChange={(e) => W(e.target.value)}
              />
            )}
          </>
        )}
        {!directCrop && (organize || merge) && items.length > 0 && (
          <>
            <p>
              Drag the grip to reorder. Select multiple pages to move them
              together.
            </p>
            <div className="tiles">
              <Sort
                items={items}
                selected={
                  merge && selected.length === items.length ? [] : selected
                }
                onSort={(list) =>
                  merge ? F({ ...imported!, pages: list }) : order(list)
                }
                render={sample}
              />
            </div>
          </>
        )}
        {split && (
          <>
            <div className="row">
              {choices([
                "Every page",
                "Ranges",
                "After selected pages",
                "Extract",
              ])}
              {["Ranges", "Extract"].includes(mode) && ranges}
              <button
                className="primary"
                disabled={!!invalid}
                onClick={() => run(zip)}
              >
                <Download /> Download ZIP
              </button>
            </div>
            {mode === "Ranges" && (
              <p>
                Separate PDFs with semicolons. Use commas for pages in the same
                PDF.
              </p>
            )}
            {mode === "After selected pages" && (
              <div className="row">
                {pages.slice(0, -1).map((p, i) => (
                  <button
                    key={p.id}
                    className={cuts.includes(i) ? "active" : ""}
                    onClick={() =>
                      C(
                        cuts.includes(i)
                          ? cuts.filter((v) => v !== i)
                          : [...cuts, i],
                      )
                    }
                  >
                    <Scissors />
                    After {i + 1}
                  </button>
                ))}
              </div>
            )}
            <div className={mode === "Every page" ? "splitGrid" : undefined}>
              {groupsList.map((g, i) => (
                <div className="groupRow" key={i}>
                  <button
                    onClick={() =>
                      run(async () =>
                        send(
                          await withProperties(
                            await save(file.bytes, g),
                            file,
                            name + "-" + (i + 1),
                          ),
                          name + "-" + (i + 1) + ".pdf",
                        ),
                      )
                    }
                  >
                    <Download />
                    PDF {i + 1}
                  </button>
                  <div className="row">{g.map((p) => view(p, file, 85))}</div>
                </div>
              ))}
            </div>
          </>
        )}
        {!split && !merge && !organize && !scan && (
          <>
            {exp && (
              <>
                <div className="exportPreview">
                  <div className="previewCaption">
                    <strong>
                      {visualOutput ||
                      result?.preview ||
                      result?.info !== undefined
                        ? "Output preview"
                        : "Source preview"}
                    </strong>
                    <span>
                      {groupsList[0]?.length || 0}{" "}
                      {groupsList[0]?.length === 1 ? "page" : "pages"}
                    </span>
                  </div>
                  <div
                    className="exportPages"
                    key={mode + text + Boolean(result)}
                  >
                    {invalid ? (
                      <p>Choose a valid page range.</p>
                    ) : result?.info !== undefined ? (
                      <pre>{result.info || "No selectable text found."}</pre>
                    ) : result && visualOutput ? (
                      <Output
                        bytes={result.bytes}
                        ext={result.ext}
                        mode={mode}
                      />
                    ) : result?.preview ? (
                      result.preview.pages.map((p, i) => (
                        <div key={p.id} className="compare">
                          <div>
                            Original
                            {view(groupsList[0][i] ?? pages[0], file, 220)}
                          </div>
                          <div>Result{view(p, result.preview, 220)}</div>
                        </div>
                      ))
                    ) : (
                      groupsList[0]?.map((p) => view(p, file, 240))
                    )}
                  </div>
                </div>
                <div className="exportLabel">
                  <strong>File format</strong>
                  <span>
                    {mode === "PDF"
                      ? "Processed in your browser"
                      : "Processed on the local server"}
                  </span>
                </div>
                <div
                  className="exportFormats"
                  role="group"
                  aria-label="Export format"
                >
                  {exportOptions.map(([value, label, Icon]) => (
                    <button
                      key={value}
                      data-format={value}
                      aria-pressed={value === "PDF" ? !convert : mode === value}
                      onClick={() => M(value)}
                    >
                      <Icon />
                      {["docx", "xlsx", "pptx", "txt"].includes(value) ? (
                        <span>
                          {label.split(" ")[0]}{" "}
                          <small>{label.split(" ")[1]}</small>
                        </span>
                      ) : (
                        label
                      )}
                      {(value === "PDF" ? !convert : mode === value) && (
                        <Check />
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className={exp ? "row exportFields" : "row"}>
              {!exp && convert && choices(formats)}
              {exp &&
                !convert &&
                choices([
                  "PDF",
                  "Flatten annotations",
                  "Remove metadata",
                  "Repair",
                ])}
              {protect && choices(["Add password", "Save unlocked copy"])}
              {filter &&
                choices([
                  "Auto",
                  "Clear text",
                  "Enhanced",
                  "Denoise",
                  "Whiten",
                  "Reduce shadows",
                  "Grayscale",
                  "Black and white",
                  "Invert",
                  "Sharpen",
                  "Color",
                ])}
              {compress && (
                <select
                  aria-label="Compression"
                  value={level}
                  onChange={(e) => {
                    const v = e.target.value;
                    L(v);
                    if (v !== "Custom") {
                      D(v === "Low" ? 200 : v === "High" ? 80 : 144);
                      Q(v === "Low" ? 90 : v === "High" ? 45 : 75);
                    }
                  }}
                >
                  {["Low", "Medium", "High", "Custom", "Lossless"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              )}
              {ranges}
              {exp && (
                <label>
                  Save as
                  <input value={name} onChange={(e) => N(e.target.value)} />
                </label>
              )}
              {protect && mode === "Add password" && (
                <input
                  type="password"
                  aria-label="New password"
                  placeholder="New PDF password"
                  value={password}
                  onChange={(e) => K(e.target.value)}
                />
              )}
            </div>
            {protect && (
              <p>
                Protected files require the original password when opened. The
                working copy and autosave are unlocked. Protection applies only
                to this download.
              </p>
            )}
            {filter && (
              <div className="row filterSliders">
                {mode === "Clear text" && (
                  <span className="autoHint">
                    Darkens faint print and sharpens letter edges. Check small
                    characters against the original before applying.
                  </span>
                )}
                {mode === "Auto" && (
                  <span className="autoHint">
                    Auto adjusts lighting and contrast for each page. Use the
                    sliders to fine-tune the result.
                  </span>
                )}
                <label>
                  Brightness {brightness}
                  <input
                    type="range"
                    min="-100"
                    max="100"
                    value={brightness}
                    onChange={(e) => A(+e.target.value)}
                  />
                </label>
                <label>
                  Saturation {saturation}
                  <input
                    type="range"
                    min="0"
                    max="2"
                    step=".1"
                    value={saturation}
                    onChange={(e) => setSat(+e.target.value)}
                  />
                </label>
                <label>
                  Sharpness {sharpness}
                  <input
                    type="range"
                    min="0"
                    max="2"
                    step=".1"
                    value={sharpness}
                    onChange={(e) => setSharp(+e.target.value)}
                  />
                </label>
                <label>
                  Contrast {contrast}
                  <input
                    type="range"
                    min=".2"
                    step=".1"
                    max="3"
                    value={contrast}
                    onChange={(e) => G(+e.target.value)}
                  />
                </label>
              </div>
            )}
            {convert && mode === "docx" && (
              <label>
                <input
                  type="checkbox"
                  checked={editable}
                  onChange={(e) => Editable(e.target.checked)}
                />
                Editable text instead of page images
              </label>
            )}
            {convert && (explain[mode] || imageFormats.includes(mode)) && (
              <p>
                {mode === "docx" && editable
                  ? "Extracts selectable text. Complex layout, images and scanned text are omitted."
                  : explain[mode] || "One image per selected page."}
                {imageFormats.includes(mode) &&
                  groupsList[0]?.length > 1 &&
                  " Multiple pages download together in a ZIP file."}
              </p>
            )}
            {(raster ||
              (convert &&
                [
                  "jpg",
                  "png",
                  "webp",
                  "bmp",
                  "tiff",
                  "docx",
                  "pptx",
                  "html",
                ].includes(mode) &&
                !(mode === "docx" && editable))) && (
              <div className="row">
                <label>
                  Resolution (DPI)
                  <input
                    type="number"
                    min="36"
                    max="400"
                    value={dpi}
                    onChange={(e) => {
                      D(+e.target.value);
                      if (compress) L("Custom");
                    }}
                  />
                </label>
                {(compress ||
                  (convert &&
                    ["jpg", "webp", "docx", "pptx"].includes(mode))) && (
                  <label>
                    {mode === "webp" ? "WebP" : "JPEG"} quality {quality}%
                    <input
                      type="range"
                      min="10"
                      max="100"
                      value={quality}
                      onChange={(e) => {
                        Q(+e.target.value);
                        if (compress) L("Custom");
                      }}
                    />
                  </label>
                )}
              </div>
            )}
            {raster && (
              <p>
                {compress
                  ? "JPEG compression flattens the selected pages, including text and forms. Choose Lossless to keep vectors."
                  : "The local server rasterizes page backgrounds. Editor objects stay editable."}
              </p>
            )}
          </>
        )}
        {((!organize && !split && !merge && !scan) || adjustable) && (
          <>
            <div
              className={
                directCrop
                  ? "row cropActions"
                  : exp
                    ? "row exportActions"
                    : "row"
              }
            >
              {!(exp && result) && (
                <button
                  disabled={
                    !!invalid ||
                    (adjustable && !chosen.length) ||
                    dpi < 36 ||
                    dpi > 400
                  }
                  className="primary"
                  onClick={() => run(generate)}
                >
                  {adjustable || filter
                    ? "Preview changes"
                    : exp && convert
                      ? "Prepare " +
                        (mode === "images"
                          ? "ZIP"
                          : mode === "jpg"
                            ? "JPEG"
                            : mode.toUpperCase())
                      : convert
                        ? "Convert files"
                        : compress
                          ? "Compress PDF"
                          : "Prepare PDF"}
                </button>
              )}
              {exp && (
                <button
                  onClick={() =>
                    run(async () =>
                      print(await save(file.bytes, selectedPages())),
                    )
                  }
                >
                  <Printer />
                  Print
                </button>
              )}
              {result && (
                <>
                  {result.changes ? (
                    <button
                      className="primary"
                      onClick={() => run(confirmChanges)}
                    >
                      Apply changes
                    </button>
                  ) : (
                    <button
                      className="primary"
                      onClick={() =>
                        send(
                          result.bytes,
                          (name || "Document") + "." + result.ext,
                        )
                      }
                    >
                      <Download />
                      Download {result.ext.toUpperCase()}
                    </button>
                  )}
                  <b>
                    {compress && result.original
                      ? sizeText(result.original) + " → "
                      : ""}
                    {sizeText(result.bytes.length)}{" "}
                    {compress && result.original
                      ? " · " +
                        (
                          (1 - result.bytes.length / result.original) *
                          100
                        ).toFixed(1) +
                        "% saved"
                      : ""}
                  </b>
                </>
              )}
            </div>
            {!(
              filter ||
              exp ||
              (protect && mode === "Save unlocked copy") ||
              ["Page numbers", "Watermark"].includes(mode)
            ) && <p>Uses the local Python server for the selected pages.</p>}
            {!exp && result?.info !== undefined && (
              <pre>{result.info || "No selectable text found."}</pre>
            )}
            {!exp &&
              result &&
              ["jpg", "png", "webp", "bmp", "svg", "html", "zip"].includes(
                result.ext,
              ) &&
              mode !== "tiff" &&
              convert &&
              mode !== "images" && (
                <Output bytes={result.bytes} ext={result.ext} mode={mode} />
              )}
            {exp ? null : result?.preview ? (
              <div className="comparisons">
                {result.preview.pages.map((p, i) =>
                  (filter || compress) && groupsList[0]?.[i] ? (
                    <Compare
                      key={p.id}
                      filtered={filter}
                      page={groupsList[0][i]}
                      file={file}
                      result={p}
                      doc={result.preview!.doc}
                      sheet={sheet}
                    />
                  ) : (
                    <div className="compare" key={p.id}>
                      <div>
                        Original
                        {view(
                          (organize ? chosen : groupsList[0])?.[i] ?? pages[0],
                          file,
                          250,
                        )}
                      </div>
                      <div>Result{view(p, result.preview, 250)}</div>
                    </div>
                  ),
                )}
              </div>
            ) : filter && groupsList[0]?.[0] && dpi >= 36 && dpi <= 400 ? (
              <Live
                key={groupsList[0][0].id}
                pageNumber={pages.indexOf(groupsList[0][0]) + 1}
                page={groupsList[0][0]}
                file={file}
                sheet={sheet}
                settings={JSON.stringify({
                  mode,
                  dpi,
                  brightness,
                  contrast,
                  saturation,
                  sharpness,
                })}
              />
            ) : (
              !organize &&
              !filter && (
                <div className="row">{groupsList[0]?.map((p) => view(p))}</div>
              )
            )}
          </>
        )}
      </fieldset>
      {!scan && (busy || error || invalid) && (
        <div role="status" className="notice">
          {busy || error || invalid}
        </div>
      )}
    </dialog>
  );
}
function Output({
  bytes,
  ext,
  mode,
}: {
  bytes: Uint8Array;
  ext: string;
  mode: string;
}) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    let stopped = false;
    const links: string[] = [];
    async function load() {
      const files =
        ext === "zip"
          ? Object.values((await import("fflate")).unzipSync(bytes))
          : [bytes];
      if (stopped) return;
      for (const f of files)
        links.push(
          URL.createObjectURL(
            new Blob([new Uint8Array(f)], {
              type:
                ext === "html"
                  ? "text/html"
                  : mode === "svg"
                    ? "image/svg+xml"
                    : mode === "webp" || mode === "bmp"
                      ? "image/" + mode
                      : f[0] === 137
                        ? "image/png"
                        : "image/jpeg",
            }),
          ),
        );
      setUrls(links);
    }
    load();
    return () => {
      stopped = true;
      links.forEach((l) => URL.revokeObjectURL(l));
    };
  }, [bytes, ext, mode]);
  return (
    <div className="row">
      {urls.map((u) =>
        ext === "html" ? (
          <iframe sandbox="" key={u} src={u} title="HTML preview" />
        ) : (
          <img key={u} alt="Converted page" width={250} src={u} />
        ),
      )}
    </div>
  );
}

function ScanPages({
  file,
  pages,
  index,
  sheet,
  camera,
  selection,
  text,
  setText,
  dpi,
  setDpi,
  preview,
  prepare,
  applyScan,
  reset,
  status,
}: Pick<Props, "file" | "pages" | "index" | "sheet" | "camera"> & {
  selection: Sheet[];
  text: string;
  setText: (value: string) => void;
  dpi: number;
  setDpi: (value: number) => void;
  preview?: Source;
  prepare: () => void;
  applyScan: () => void;
  reset: () => void;
  status: string;
}) {
  const [active, setActive] = useState(pages[index].id);
  const start = useRef<{ x: number; y: number } | null>(null);
  const offset = Math.max(
    0,
    selection.findIndex((p) => p.id === active),
  );
  const page = selection[offset];
  const result = preview?.pages[offset];
  const current = String(page ? pages.indexOf(page) + 1 : index + 1);
  const validDpi = dpi >= 36 && dpi <= 400;
  return (
    <div className="pdfScan">
      <div
        className="scanWorkspace"
        onTouchStart={(event) => {
          const touch = event.touches[0];
          start.current =
            event.touches.length === 1 &&
            !(event.target as Element).closest("button,input")
              ? { x: touch.clientX, y: touch.clientY }
              : null;
        }}
        onTouchCancel={() => {
          start.current = null;
        }}
        onTouchEnd={(event) => {
          const origin = start.current;
          start.current = null;
          if (!origin) return;
          const touch = event.changedTouches[0];
          const dx = touch.clientX - origin.x;
          const target = selection[offset + (dx < 0 ? 1 : -1)];
          if (
            target &&
            Math.abs(dx) > 48 &&
            Math.abs(dx) > 2 * Math.abs(touch.clientY - origin.y)
          )
            setActive(target.id);
        }}
      >
        {page && result && preview ? (
          <Compare
            key={page.id}
            scan
            page={page}
            file={file}
            result={result}
            doc={preview.doc}
            sheet={sheet}
          />
        ) : page ? (
          <ScanPreview page={page} file={file} sheet={sheet} />
        ) : (
          <div className="emptyScan">
            Enter a valid page range to see the preview.
          </div>
        )}
        {status && (
          <div role="status" className="scanMessage">
            {status}
          </div>
        )}
        {page && (
          <div className="scanPager">
            <button
              aria-label="Previous selected page"
              disabled={!offset}
              onClick={() => setActive(selection[offset - 1].id)}
            >
              <ChevronLeft />
            </button>
            <span aria-live="polite">
              Page {pages.indexOf(page) + 1}{" "}
              <small>{selection.length} selected</small>
            </span>
            <button
              aria-label="Next selected page"
              disabled={offset >= selection.length - 1}
              onClick={() => setActive(selection[offset + 1].id)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className="pdfScanControls">
        {!preview ? (
          <>
            <button className="scanNew" onClick={camera}>
              <Camera />
              Camera or gallery
              <ChevronRight />
            </button>
            <div className="scanHeading">Straighten PDF pages</div>
            <div className="scanScope">
              <button
                aria-pressed={text === current}
                onClick={() => {
                  setActive(page?.id ?? pages[index].id);
                  setText(current);
                }}
              >
                Current page
              </button>
              <button aria-pressed={!text.trim()} onClick={() => setText("")}>
                All pages
              </button>
            </div>
            <div className="scanFields">
              <label>
                Pages
                <input
                  aria-label="Page ranges"
                  placeholder="All or 1, 3-5"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <label>
                Resolution (DPI)
                <input
                  aria-label="Resolution (DPI)"
                  type="number"
                  inputMode="numeric"
                  min="36"
                  max="400"
                  value={dpi || ""}
                  onChange={(e) => setDpi(+e.target.value)}
                />
              </label>
            </div>
            {!validDpi && <span role="alert">Choose 36–400 DPI.</span>}
            <p>The local server corrects tilt and perspective.</p>
          </>
        ) : (
          <>
            <div className="scanHeading">Check the result</div>
            <p>
              Check text and object alignment on each selected page. Drag the
              divider in Compare to see what changed.
            </p>
            <p>
              Page backgrounds become images. Objects stay editable. Run OCR
              again after applying.
            </p>
          </>
        )}
        <div className="scanCommit">
          {preview ? (
            <>
              <button className="outlineBtn" onClick={reset}>
                Adjust
              </button>
              <button className="primary" onClick={applyScan}>
                <Check />
                Apply changes
              </button>
            </>
          ) : (
            <button
              disabled={!page || !validDpi}
              className="primary"
              onClick={prepare}
            >
              <Eye />
              Preview changes
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
