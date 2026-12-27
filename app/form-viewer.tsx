import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { loadPdf } from "./engine";
import { send, type DynamicForm } from "./pipeline";
import "./form-viewer.css";
import { ColorPicker } from "./color-picker";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const controls = (layer: Element) =>
  Array.from(layer.querySelectorAll<Control>("input, textarea, select"));

function valueOf(field: Control) {
  if (
    field instanceof HTMLInputElement &&
    ["checkbox", "radio"].includes(field.type)
  )
    return field.checked;
  return field.value;
}

async function buildLayer(
  doc: PDFDocumentProxy,
  number: number,
  canFill: boolean,
) {
  const { XfaLayer } = await import("pdfjs-dist");
  const page = await doc.getPage(number);
  const xfa = await page.getXfa();
  if (!xfa) throw Error("This form page needs Adobe Acrobat Reader.");
  const viewport = page.getViewport({ scale: 1, dontFlip: true });
  const div = document.createElement("div");
  // PDF.js mutates radio group names and select options during rendering.
  XfaLayer.render({
    div,
    viewport,
    xfaHtml: structuredClone(xfa),
    annotationStorage: doc.annotationStorage,
    linkService: {
      addLinkAttributes(link: HTMLAnchorElement, url: string) {
        if (!/^https?:\/\//i.test(url)) return;
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      },
    } as Parameters<typeof XfaLayer.render>[0]["linkService"],
  });
  // XFA scripts are not executed. Never present a Validate or Submit action as functional.
  for (const button of div.querySelectorAll("button")) {
    button.disabled = true;
    button.title = "Use Adobe Acrobat Reader for form actions.";
  }
  for (const field of controls(div)) {
    if (
      !canFill ||
      field.closest(".xfaDisabled, .xfaNonInteractive, .xfaReadOnly")
    ) {
      field.disabled = true;
    }
    field.autocomplete = "off";
  }
  return { div, width: viewport.width, height: viewport.height };
}

type Edits = Map<number, Map<number, string | boolean>>;

// Some XFA datasets omit fields or normalize their values. Reopen the actual
// bytes and compare edited controls, independent of transient PDF.js IDs.
async function verifiedDraft(form: DynamicForm, edits: Edits) {
  const bytes = await form.doc.saveDocument();
  const check = await loadPdf(bytes, form.password);
  try {
    if (!check.isPureXfa || check.numPages !== form.doc.numPages)
      throw Error(
        "The saved form layout changed. Use the original in Adobe Acrobat Reader.",
      );
    for (const [page, values] of edits) {
      const fields = controls((await buildLayer(check, page, true)).div);
      for (const [i, value] of values) {
        if (!fields[i] || valueOf(fields[i]) !== value)
          throw Error(
            `A field on page ${page} could not be saved. Your entries are still here. Use Adobe Acrobat Reader to complete the original.`,
          );
      }
    }
    return bytes;
  } finally {
    await check.destroy();
  }
}

export function FormViewer({
  form,
  onClose,
}: {
  form: DynamicForm;
  onClose: () => void;
}) {
  const pane = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const edits = useRef<Edits>(new Map());
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState(0);
  const [size, setSize] = useState({ width: 612, height: 792 });
  const scale = Math.min(1.4, available / size.width) * zoom;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setAvailable(entry.contentRect.width),
    );
    observer.observe(pane.current!);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    const host = paper.current!;
    const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    // Isolate the PDF.js form styles from Folio's toolbars and input styles.
    let stopped = false;
    setLoading(true);
    setError("");
    pane.current!.scrollTo(0, 0);
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/pdf_viewer.css";
    const ready = new Promise<void>((resolve, reject) => {
      css.onload = () => resolve();
      css.onerror = () =>
        reject(Error("Missing PDF.js form styles. Run node assets.mjs."));
    });
    root.replaceChildren(css);
    Promise.all([buildLayer(form.doc, page, form.canFill), ready])
      .then(([layer]) => {
        if (stopped) return;
        const { div, width, height } = layer;
        setSize({ width, height });
        const fields = controls(div);
        div.addEventListener("input", (event) => {
          const field = event.target as Control;
          const index = fields.indexOf(field);
          if (index < 0 || !form.canFill || field.disabled) return;
          const values = edits.current.get(page) ?? new Map();
          edits.current.set(page, values);
          values.set(index, valueOf(field));
          if (field.type === "radio") {
            fields.forEach((other, i) => {
              if (other.type === "radio" && other.name === field.name)
                values.set(i, valueOf(other));
            });
          }
          setDirty(true);
          setError("");
        });
        root.append(div);
        setLoading(false);
      })
      .catch((e) => {
        if (!stopped) {
          setLoading(false);
          setError(
            e.message ||
              "Unable to show this form. Open the original in Adobe Acrobat Reader.",
          );
        }
      });
    return () => {
      stopped = true;
      root.replaceChildren();
    };
  }, [form, page]);

  useEffect(() => {
    const path = location.pathname;
    const title = document.title;
    document.title = form.name + " | Folio";
    function back() {
      if (saving || (dirty && !confirm("Close this form and discard unsaved entries?"))) {
        history.pushState(null, "", path);
      } else onClose();
    }
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      document.title = title;
    };
  }, [form.name, dirty, saving, onClose]);

  function close() {
    if (!saving) history.back();
  }
  async function save() {
    if (!dirty || saving || !form.canFill) return;
    setSaving(true);
    setError("");
    try {
      const bytes = await verifiedDraft(form, edits.current);
      send(bytes, form.name.replace(/\.pdf$/i, "") + "-draft.pdf");
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save this draft.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="formViewer"
      role="region"
      aria-label="Dynamic PDF form"
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
        if (
          (event.ctrlKey || event.metaKey) &&
          event.key.toLowerCase() === "s"
        ) {
          event.preventDefault();
          void save();
        }
      }}
    >
      <div className="formActions">
        <FileText />
        <b title={form.name}>{form.name}</b>
        <span>{form.canFill ? "XFA form" : "Read only"}</span>
        <ColorPicker />
        <button
          className="outlineBtn"
          onClick={() => send(form.bytes, form.name)}
        >
          <Download /> Original
        </button>
        {form.canFill && (
          <button
            className="primary"
            disabled={!dirty || saving || loading}
            onClick={save}
          >
            <Download /> {saving ? "Checking…" : "Save draft"}
          </button>
        )}
        <button aria-label="Close form" disabled={saving} onClick={close}>
          <X />
        </button>
      </div>
      <div className="formNotice">
        {form.canFill ? "Draft only. " : "This file restricts form filling. "}
        Use desktop Adobe Acrobat Reader for validation, barcodes and
        signatures. Saving changes may invalidate signatures.
      </div>
      {error && (
        <div className="formNotice" role="alert">
          {error}
        </div>
      )}
      <div className="formPane" ref={pane} inert={saving} aria-busy={loading}>
        {loading && <div role="status">Loading form…</div>}
        <div
          className="formSheet"
          style={{ width: size.width * scale, height: size.height * scale }}
        >
          <div
            ref={paper}
            style={{
              transform: `scale(${scale})`,
              width: size.width,
              height: size.height,
            }}
          />
        </div>
      </div>
      <div className="formNav">
        <button
          aria-label="Previous form page"
          disabled={page === 1 || saving}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft />
        </button>
        <span aria-live="polite">
          {page} / {form.doc.numPages}
        </span>
        <button
          aria-label="Next form page"
          disabled={page === form.doc.numPages || saving}
          onClick={() => setPage(page + 1)}
        >
          <ChevronRight />
        </button>
        <button
          aria-label="Zoom out"
          disabled={zoom <= 0.5}
          onClick={() => setZoom(zoom - 0.25)}
        >
          <Minus />
        </button>
        <button title="Fit width" onClick={() => setZoom(1)}>
          {zoom * 100}%
        </button>
        <button
          aria-label="Zoom in"
          disabled={zoom >= 4}
          onClick={() => setZoom(zoom + 0.25)}
        >
          <Plus />
        </button>
      </div>
    </div>
  );
}
