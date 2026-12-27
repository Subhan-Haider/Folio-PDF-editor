"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  FileText,
  FolderOpen,
  Download,
  Undo2,
  Redo2,
  MousePointer2,
  Hand,
  Type,
  Highlighter,
  ImagePlus,
  RotateCcw,
  RotateCw,
  Copy,
  Trash2,
  FilePlus2,
  FileOutput,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Maximize,
  PanelLeft,
  PanelRight,
  ArrowUp,
  Shrink,
  CheckCircle2,
  GripVertical,
  Layers,
  Scan,
  Sun,
  Moon,
} from "lucide-react";
import { Button } from "../components/button";
import { read, save, Preview, Sheet } from "./engine";
import { PDFDocument } from "pdf-lib";

import { useObjects } from "./objects";
import { rotateSheet } from "./art";
import { get, set, del } from "idb-keyval";
import { Workbench } from "./workbench";
import { join, source, openSource, accept, type DynamicForm } from "./pipeline";
import { FormViewer } from "./form-viewer";
import { PanelDivider } from "./panel-divider";
import { FontDetector } from "./font-detector";
import { ScanText as FontScan } from "lucide-react";
import { Sort } from "./sort";
import {
  Camera,
  Combine,
  Scissors,
  LayoutGrid,
  Crop,
  Repeat2,
  Minimize2,
  ScanLine,
  SlidersHorizontal,
  Shield,
  FileDown,
  Pencil,
  PenTool,
} from "lucide-react";
import { Capture } from "./capture";
import { Library } from "./library";
import { Search, ScanText, BookOpen } from "lucide-react";
import { Brand, Home, Commands, Action } from "../components/studio";
import {
  Keyboard,
  Grid2X2,
  Menu,
  Settings2,
  Bookmark,
  UploadCloud,
} from "lucide-react";
import "./studio.css";
import "./dialogs.css";
import { Ribbon } from "../components/ribbon";
import "./mobile.css";
import "./scanner-mobile.css";
import {
  Properties,
  MetadataSettings,
  readProperties,
  withProperties,
} from "./metadata";
type Draft = {
  properties?: Properties;
  name: string;
  bytes: Uint8Array;
  history: Sheet[][];
  step: number;
  index: number;
};
type Session = Awaited<ReturnType<typeof read>> & {
  properties?: Properties;
  bytes: Uint8Array;
  name: string;
};
export default function Editor() {
  const [file, F] = useState<Session>(),
    [history, H] = useState<Sheet[][]>([]),
    [step, S] = useState(0),
    [index, I] = useState(0),
    [zoom, Z] = useState(100),
    [tool, T] = useState("Select"),
    [left, L] = useState(true),
    [right, R] = useState(true),
    [dark, D] = useState(false),
    [busy, B] = useState(""),
    [error, E] = useState(""),
    [space, W] = useState(700),
    [asset, A] = useState("");
  const input = useRef<HTMLInputElement>(null),
    photo = useRef<HTMLInputElement>(null),
    area = useRef<HTMLElement>(null),
    drag = useRef(0),
    seq = useRef(0);
  const pages = history[step] || [],
    s = pages[index],
    n = pages.length;
  const [editingBar, Bar] = useState(true);
  const [reading, setReading] = useState(false);
  const [task, Task] = useState(0);
  function taskKeys(e: React.KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.stopPropagation();
    e.preventDefault();
    const els = Array.from(e.currentTarget.querySelectorAll("button"));
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? els.length - 1
          : (els.findIndex((button) => button === e.nativeEvent.target) +
              (e.key === "ArrowRight" ? 1 : -1) +
              els.length) %
            els.length;
    Task(next);
    els[next].focus();
  }
  const [panel, Panel] = useState(""),
    [initial, Init] = useState<File[]>([]);
  const [commands, CommandsOpen] = useState(false),
    [recent, Recent] = useState<string[]>([]),
    [over, Over] = useState(false);
  const picker = useRef<HTMLInputElement>(null),
    swipe = useRef<{ x: number; y: number } | null>(null),
    focus = useRef<HTMLElement | null>(null);
  function track(name: string) {
    Recent((old) => [name, ...old.filter((x) => x !== name)].slice(0, 5));
  }
  useEffect(() => {
    if (!panel && !commands) {
      focus.current?.focus();
      focus.current = null;
    }
  }, [panel, commands]);
  function palette() {
    focus.current = document.activeElement as HTMLElement;
    CommandsOpen(true);
  }
  function resume() {
    CommandsOpen(false);
    focus.current?.focus();
  }
  function launch(v: string, files: File[] = []) {
    track(v);
    focus.current = document.activeElement as HTMLElement;
    objects.reset();
    Init(files);
    Panel(v);
  }
  async function apply(b: Uint8Array, list: Sheet[], i: number) {
    if (!file) return;
    const bytes = await join([file.bytes, b]),
      data = await read(bytes);
    F({ ...data, name: file.name, bytes, properties: file.properties });
    change(list, i);
    file.doc.destroy();
  }
  const [view, View] = useState("Single");
  const objects = useObjects({
    pages,
    index,
    tool,
    T,
    asset,
    change,
    error: E,
    show: () => {
      R(true);
      if (innerWidth < 680) L(false);
    },
  });
  type Tab = {
    file: Session;
    history: Sheet[][];
    index: number;
    step: number;
    zoom: number;
    view: string;
  };
  const [tabs, Tabs] = useState<Tab[]>([]);
  function changeTab(next?: Tab, discard = false) {
    if (busy) return;
    if (
      discard &&
      (step || file?.properties?.modified) &&
      !confirm("Close this document and discard unsaved changes?")
    )
      return;
    const others = tabs.filter((t) => t !== next);
    if (file && !discard)
      others.push({ file, history, index, step, zoom, view });
    if (discard) file?.doc.destroy();
    Tabs(others);
    objects.clear();
    E("");
    Auto(false);
    A("");
    F(next?.file);
    H(next?.history || []);
    I(next?.index || 0);
    S(next?.step || 0);
    Z(next?.zoom || 100);
    View(next?.view || "Single");
    requestAnimationFrame(() => {
      area.current?.scrollTo(0, 0);
      if (next?.view === "Continuous")
        area.current
          ?.querySelectorAll(".spreadPage")
          [next.index]?.scrollIntoView({ block: "start" });
    });
  }
  async function duplicateTab() {
    if (!file) return;
    B("Duplicating…");
    try {
      const data = await read(file.bytes);
      Tabs([
        ...tabs,
        {
          file: {
            ...file,
            ...data,
            name: file.name.replace(/\.pdf$/i, "") + " copy.pdf",
          },
          history,
          index,
          step,
          zoom,
          view,
        },
      ]);
    } catch (e) {
      fail(e);
    } finally {
      B("");
    }
  }
  function rename() {
    if (!file) return;
    const value = prompt("Document name", file.name.replace(/\.pdf$/i, ""))
      ?.trim()
      .replace(/[\\/:*?"<>|]/g, "_");
    if (value) F({ ...file, name: value.replace(/\.pdf$/i, "") + ".pdf" });
  }
  const [auto, Auto] = useState(false),
    [saved, Saved] = useState<Draft>();
  useEffect(() => {
    get<Draft>("folio")
      .then(Saved)
      .catch(() => E("Local storage unavailable"));
  }, []);
  useEffect(() => {
    if (!auto || !file) return;
    const draft = {
      properties: file.properties,
      name: file.name,
      bytes: file.bytes,
      history,
      step,
      index,
    };
    const timer = setTimeout(
      () =>
        set("folio", draft)
          .then(() => Saved(draft))
          .catch(() => {
            Auto(false);
            E("Autosave failed. Check browser storage.");
          }),
      250,
    );
    return () => clearTimeout(timer);
  }, [auto, file, history, step, index]);
  async function restore() {
    if (!saved) return;
    try {
      const data = await read(saved.bytes);
      F({
        ...data,
        properties: saved.properties ?? (await readProperties(data.doc)),
        name: saved.name,
        bytes: saved.bytes,
      });
      H(
        saved.history.map((row) =>
          row.map((p, i) => ({ ...p, id: p.id || crypto.randomUUID() })),
        ),
      );
      S(saved.step);
      I(saved.index);
      Auto(true);
    } catch (e) {
      fail(e);
    }
  }
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef({ d: 0, x: 0, y: 0, z: 100 });
  const anchor = useRef<{ page: HTMLElement; u: number; v: number } | null>(
    null,
  );
  // Reposition after the page has resized, keeping the same text under the fingers.
  function followPinch() {
    const point = anchor.current;
    if (!point || !point.page.isConnected) return;
    const rect = point.page.getBoundingClientRect();
    area.current?.scrollBy(
      rect.left + rect.width * point.u - pinch.current.x,
      rect.top + rect.height * point.v - pinch.current.y,
    );
  }
  useLayoutEffect(followPinch, [zoom]);
  function fail(e: unknown) {
    E(e instanceof Error ? e.message : "Unable to process this file");
  }
  const [form, setForm] = useState<DynamicForm>();
  useEffect(() => {
    if (form) return;
    function reopen() {
      // Forward after closing a form has no live PDF document to render.
      if (location.pathname.startsWith("/editor/")) location.reload();
    }
    window.addEventListener("popstate", reopen);
    return () => window.removeEventListener("popstate", reopen);
  }, [form]);
  async function open(f?: File, files?: File[]) {
    if (
      file &&
      (step || file.properties?.modified) &&
      !confirm("Discard edits and open another document?")
    )
      return;
    const id = ++seq.current;
    B("Opening…");
    E("");
    try {
      let data: Session;
      if (!f) {
        const d = await PDFDocument.create();
        d.addPage([595, 842]);
        const bytes = await d.save();
        data = { ...(await read(bytes)), bytes, name: "Untitled.pdf" };
      } else {
        const result = await openSource(files || [f]);
        if ("kind" in result) {
          if (id === seq.current) {
            window.history.pushState(null, "", "/editor/" + encodeURIComponent(result.name));
            setForm(result);
          }
          else await result.doc.destroy();
          return;
        }
        data = result;
      }
      data.properties = await readProperties(data.doc);
      if (id !== seq.current) {
        data.doc.destroy();
        return;
      }
      if (!data.pages.length) throw Error("This PDF has no pages.");
      file?.doc.destroy();
      View("Single");
      objects.clear();
      Auto(false);
      F(data);
      H([data.pages]);
      S(0);
      go(0);
      Bar(true);
      Z(100);
      T("Select");
      return true;
    } catch (e) {
      if (id === seq.current) fail(e);
    } finally {
      if (id === seq.current) B("");
    }
  }
  useEffect(() => {
    const phone = matchMedia("(max-width:679px)");
    const compact = matchMedia("(max-width:959px)");
    function adaptPanels() {
      if (!compact.matches) setReading(false);
      if (compact.matches) R(false);
      if (phone.matches) L(false);
    }
    adaptPanels();
    phone.addEventListener("change", adaptPanels);
    compact.addEventListener("change", adaptPanels);
    const obs = new ResizeObserver(([a]) => W(a.contentRect.width));
    obs.observe(area.current!);
    return () => {
      obs.disconnect();
      phone.removeEventListener("change", adaptPanels);
      compact.removeEventListener("change", adaptPanels);
    };
  }, []);
  function go(i: number) {
    I(i);
    if (view === "Continuous")
      requestAnimationFrame(() =>
        area.current
          ?.querySelectorAll(".spreadPage")
          [i]?.scrollIntoView({ block: "start" }),
      );
    else area.current?.scrollTo(0, 0);
  }
  function change(list: Sheet[], i = index) {
    H([...history.slice(0, step + 1), list]);
    S(step + 1);
    I(Math.min(i, list.length - 1));
  }
  function undo(d: number) {
    if (history[step + d]) {
      S(step + d);
      I(Math.min(index, history[step + d].length - 1));
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        panel ||
        document.querySelector("dialog[open], .formViewer") ||
        e.target instanceof HTMLInputElement
      )
        return;
      if (reading) {
        if (e.key === "Escape") setReading(false);
        else if (e.key === "ArrowRight" && index < n - 1) go(index + 1);
        else if (e.key === "ArrowLeft" && index) go(index - 1);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        palette();
        return;
      }
      if (file && (e.ctrlKey || e.metaKey) && e.key === "f") {
        e.preventDefault();
        launch("Search");
        return;
      }
      if (objects.key(e)) return;
      if (e.ctrlKey || e.metaKey) {
        if (["z", "y", "o", "s"].includes(e.key)) {
          e.preventDefault();
          if (e.key === "o") input.current?.click();
          else if (e.key === "s") download(false);
          else undo(e.shiftKey || e.key === "y" ? 1 : -1);
        }
      } else if (e.key === "ArrowRight" && index < n - 1) go(index + 1);
      else if (e.key === "ArrowLeft" && index) go(index - 1);
      else if (e.key === "Escape") T("Select");
    }
    function warn(e: BeforeUnloadEvent) {
      if (
        step ||
        file?.properties?.modified ||
        tabs.some((t) => t.step || t.file.properties?.modified)
      ) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("keydown", key);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("beforeunload", warn);
    };
  });
  async function download(one: boolean) {
    if (!file || busy) return;
    B("Saving…");
    E("");
    try {
      const content =
        one || step || file.doc.numPages !== n
          ? await save(file.bytes, one ? [s] : pages)
          : file.bytes;
      const bytes = await withProperties(
        content,
        file,
        one ? "Page-" + (index + 1) : file.name,
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
      );
      a.download = one ? "Page-" + (index + 1) + ".pdf" : file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch (e) {
      fail(e);
    } finally {
      B("");
    }
  }
  function patch(p: Partial<Sheet>) {
    change(pages.map((v, i) => (i === index ? { ...v, ...p } : v)));
  }
  function sheet(p: Sheet, w: number, thumb = false, doc = file!.doc) {
    const angle = p.rotation + p.angle,
      odd = angle % 180 !== 0,
      h = w * (odd ? p.width / p.height : p.height / p.width),
      width = odd ? h : w;
    return (
      <div className="paper" style={{ width: w, height: h }}>
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width,
            height: odd ? w : h,
            transform: "translate(-50%,-50%) rotate(" + angle + "deg)",
          }}
        >
          <Preview
            doc={doc}
            accessible={!thumb}
            pageNumber={pages.indexOf(p) + 1}
            s={p}
            width={width}
            onError={() => E("Could not render page " + p.index)}
          />
        </div>
        {objects.layer(p, thumb || reading, w)}
        {!thumb && !reading && tool === "Font detector" && (
          <FontDetector doc={doc} sheet={p} done={() => T("Select")} />
        )}
      </div>
    );
  }
  function btn(
    label: string,
    Icon: typeof Plus,
    fn: () => void,
    disabled = false,
    active = false,
    show = false,
  ) {
    return (
      <Button
        title={label}
        aria-label={label}
        disabled={disabled}
        aria-pressed={
          [
            "Select",
            "Hand",
            "Font detector",
            "Text",
            "Highlight",
            "Image",
            "Toggle pages",
            "Toggle page tools",
          ].includes(label)
            ? active
            : undefined
        }
        className={active ? "active" : ""}
        onClick={fn}
      >
        <Icon />
        {show && label}
      </Button>
    );
  }
  function display() {
    const width = (Math.max(140, Math.min(space - 32, 630)) * zoom) / 100;
    if (view === "Single") return sheet(s, width);
    const start = view === "Facing" ? index - (index % 2) : 0;
    const list = view === "Facing" ? pages.slice(start, start + 2) : pages;
    return (
      <div className={"spread " + view}>
        {list.map((p, j) => (
          <div
            key={p.id}
            className={"spreadPage " + (j + start === index ? "current" : "")}
            onClick={() => {
              if (j + start !== index) I(j + start);
            }}
          >
            {sheet(
              p,
              view === "Facing"
                ? Math.min(width, ((space - 42) * zoom) / 200)
                : width,
              j + start !== index,
            )}
          </div>
        ))}
      </div>
    );
  }
  function toggleReading() {
    objects.reset();
    if (innerWidth < 680) L(false);
    R(false);
    setReading(!reading);
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      if (innerWidth < 960) toggleReading();
      else E("Fullscreen is unavailable in this browser.");
    }
  }
  const actions: Action[] = [
    { name: "Open PDF", hint: "Ctrl O", run: () => input.current?.click() },
    { name: "New blank PDF", run: () => open() },
    { name: "Camera", hint: "Scan photos", run: () => launch("Camera") },
    { name: "Toggle theme", run: () => D(!dark) },
    ...(file
      ? [
          ...[
            "Search",
            "OCR",
            "Merge",
            "Split",
            "Organize",
            "Crop",
            "Convert",
            "Compress",
            "Scan",
            "Filters",
            "Protect",
            "Export",
          ].map((name, i) => ({
            name,
            run: () => launch(name),
            hint: [
              "Ctrl F",
              "Recognize text",
              "Combine files",
              "Extract pages",
              "Resize · watermark",
              "Trim page margins",
              "Change format",
              "Reduce size",
              "Straighten",
              "Enhance",
              "Password",
              "Save as · print",
            ][i],
          })),
          { name: "Rename document", run: rename },
          { name: "Duplicate document", run: duplicateTab },
          { name: "New document tab", run: () => changeTab() },
          { name: "Download PDF", hint: "Ctrl S", run: () => download(false) },
          { name: "Sign", run: objects.sign },
          { name: "Text", run: () => T("Text") },
          { name: "Image", run: () => photo.current?.click() },
          { name: "Highlight", run: () => T("Highlight") },
          {
            name: "Properties and layers",
            run: () => {
              R(true);
              if (innerWidth < 680) L(false);
            },
          },
          {
            name: "Fullscreen",
            run: fullscreen,
          },
          ...(step
            ? [{ name: "Undo", hint: "Ctrl Z", run: () => undo(-1) }]
            : []),
          ...(step < history.length - 1
            ? [{ name: "Redo", hint: "Ctrl Y", run: () => undo(1) }]
            : []),
        ]
      : [{ name: "Merge PDFs", run: () => picker.current?.click() }]),
  ];
  const rotate = (a: number) => patch(rotateSheet(s, a));
  if (form) return (
    <main className={dark ? "dark" : ""}>
      <FormViewer form={form} onClose={() => {
        setForm(undefined);
        void form.doc.destroy();
      }} />
    </main>
  );
  return (
    <main
      className={[
        dark ? "dark" : "",
        file ? "editing" : "landing",
        reading && file ? "reading" : "",
        over ? "dragging" : "",
      ].join(" ")}
      onDragEnter={(e) => {
        if (!form && !panel && e.dataTransfer.types.includes("Files")) Over(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) Over(false);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        Over(false);
        if (panel || form) return;
        const files = Array.from(e.dataTransfer.files);
        if (files.length) {
          if (file) launch("Merge", files);
          else open(files[0], files);
        }
      }}
    >
      <input
        hidden
        type="file"
        accept={accept}
        multiple
        ref={input}
        onChange={(e) => {
          if (e.target.files?.length)
            open(e.target.files[0], Array.from(e.target.files));
          e.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        accept="image/png,image/jpeg"
        ref={photo}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const img = await createImageBitmap(f),
              c = document.createElement("canvas");
            c.width = img.width;
            c.height = img.height;
            c.getContext("2d")!.drawImage(img, 0, 0);
            A(c.toDataURL());
            T("Image");
          } catch {
            E("Invalid image");
          }
        }}
      />
      <input
        type="file"
        multiple
        accept=".pdf"
        hidden
        ref={picker}
        onChange={async (e) => {
          const list = Array.from(e.target.files || []);
          e.target.value = "";
          if (list.length && (await open(list[0], list))) {
            if (list.length > 1) Panel("Organize");
            else Panel("Merge");
          }
        }}
      />
      {commands && (
        <Commands
          actions={actions.map((a) => ({
            ...a,
            run: () => {
              track(a.name);
              a.run();
            },
          }))}
          recent={recent}
          close={resume}
        />
      )}
      {over && (
        <div className="dropveil">
          <UploadCloud />
          {file ? "Drop to merge" : "Drop to open"}
        </div>
      )}
      <header>
        <Brand />
        <i />
        {file ? (
          <>
            <button
              className="docname"
              title="Rename document"
              onClick={rename}
            >
              <FileText />
              <b className="truncate">{file.name}</b>
            </button>
            <button
              title="New document tab"
              disabled={!!busy}
              onClick={() => changeTab()}
            >
              <Plus />
            </button>
          </>
        ) : (
          <span className="product">PDF Editor</span>
        )}
        <div className="grow" />
        <button
          className="launcher"
          title="Find tools (Ctrl K)"
          onClick={palette}
        >
          <Search />
          <span>{file ? "Find tools" : "Quick actions"}</span>
          <kbd>Ctrl K</kbd>
        </button>
        {btn("Toggle theme", dark ? Sun : Moon, () => D(!dark))}
        {file && (
          <>
            <button title="Camera" onClick={() => launch("Camera")}>
              <Camera />
              <span>Camera</span>
            </button>
            <button
              className="outlineBtn"
              title="Open PDF"
              onClick={() => input.current?.click()}
            >
              <FolderOpen />
              <span>Open PDF</span>
            </button>
            <button
              className="primary"
              disabled={!s || !!busy}
              title="Download PDF"
              onClick={() => download(false)}
            >
              <Download />
              <span>Download</span>
            </button>
          </>
        )}
      </header>
      {tabs.length > 0 && (
        <div className="tablist">
          {tabs.map((t, i) => (
            <button disabled={!!busy} key={i} onClick={() => changeTab(t)}>
              {t.file.name}
              {t.step ? " •" : ""}
            </button>
          ))}
          <b>{file?.name || "New document"}</b>
          <button
            disabled={!!busy}
            title="Close tab"
            onClick={() => changeTab(tabs[0], true)}
          >
            ×
          </button>
        </div>
      )}
      {file && (
        <Ribbon label="document tools">
          <div
            data-scroll=""
            className="toolstrip"
            role="toolbar"
            aria-label="Document tools"
            onKeyDown={taskKeys}
            onFocus={(e) => {
              const i = Array.from(
                e.currentTarget.querySelectorAll("button"),
              ).findIndex((button) => button === e.nativeEvent.target);
              if (i >= 0) Task(i);
            }}
          >
            <button
              title="Find in document (Ctrl F)"
              tabIndex={task === 0 ? 0 : -1}
              onClick={() => launch("Search")}
            >
              <Search />
              Search
            </button>
            <button
              tabIndex={task === 1 ? 0 : -1}
              onClick={() => launch("OCR")}
            >
              <ScanText />
              OCR
            </button>
            {[
              "Edit",
              "Sign",
              "Merge",
              "Split",
              "Organize",
              "Crop",
              "Convert",
              "Compress",
              "Scan",
              "Filters",
              "Protect",
              "Export",
            ].map((v, i) => {
              const Icon = [
                Pencil,
                PenTool,
                Combine,
                Scissors,
                LayoutGrid,
                Crop,
                Repeat2,
                Minimize2,
                ScanLine,
                SlidersHorizontal,
                Shield,
                FileDown,
              ][i];
              return (
                <button
                  key={v}
                  data-tool={v}
                  title={
                    i === 1 ? "Signature" : i === 0 ? "Toggle editing tools" : v
                  }
                  aria-expanded={i === 0 ? editingBar : undefined}
                  aria-controls={i === 0 ? "edit-tools" : undefined}
                  tabIndex={task === i + 2 ? 0 : -1}
                  className={i === 0 && editingBar ? "active" : ""}
                  onClick={() => {
                    if (i === 0) {
                      objects.reset();
                      Bar(!editingBar);
                    } else if (i === 1) objects.sign();
                    else launch(v);
                  }}
                >
                  <Icon />
                  {v}
                </button>
              );
            })}
          </div>
        </Ribbon>
      )}
      {panel === "Camera" ? (
        <Capture
          close={() => {
            Panel("");
            focus.current?.focus();
          }}
          submit={async (files) => {
            const data = await source(files);
            if (!file) {
              F({ ...data, name: "Scan.pdf" });
              H([data.pages]);
              S(0);
              go(0);
            } else {
              try {
                await apply(
                  data.bytes,
                  [
                    ...pages,
                    ...data.pages.map((p) => ({
                      ...p,
                      index: p.index + file.doc.numPages,
                    })),
                  ],
                  n,
                );
              } finally {
                data.doc.destroy();
              }
            }
          }}
        />
      ) : file && ["Search", "OCR", "Bookmarks"].includes(panel) ? (
        <Library
          file={file}
          pages={pages}
          index={index}
          go={go}
          change={change}
          start={panel}
          close={() => {
            Panel("");
            focus.current?.focus();
          }}
        />
      ) : (
        file &&
        panel && (
          <Workbench
            key={panel}
            camera={() => Panel("Camera")}
            tool={panel}
            file={file}
            pages={pages}
            index={index}
            initial={initial}
            close={() => {
              Panel("");
              focus.current?.focus();
              Init([]);
            }}
            change={change}
            apply={apply}
            sheet={sheet}
          />
        )
      )}
      {file && (
        <Ribbon label="editing tools">
          <nav
            data-scroll=""
            id="edit-tools"
            aria-label="Editing tools"
            style={editingBar ? undefined : { display: "none" }}
          >
            <div className="historyGroup">
              {btn(
                "Toggle pages",
                PanelLeft,
                () => {
                  L(!left);
                  if (innerWidth < 680) R(false);
                },
                false,
                left,
              )}
              <i />
              {btn("Undo", Undo2, () => undo(-1), !step)}
              {btn("Redo", Redo2, () => undo(1), step >= history.length - 1)}
            </div>
            <div className="editGroup">
              {btn(
                "Select",
                MousePointer2,
                () => T("Select"),
                false,
                tool === "Select",
                true,
              )}
              {btn("Hand", Hand, () => T("Hand"), false, tool === "Hand")}
              <i />
              {objects.controls}
              {btn("Text", Type, () => T("Text"), false, tool === "Text", true)}
              {btn("Font detector", FontScan, () => T(tool === "Font detector" ? "Select" : "Font detector"), false, tool === "Font detector", true)}
              {btn(
                "Highlight",
                Highlighter,
                () => T("Highlight"),
                false,
                tool === "Highlight",
                true,
              )}
              {btn(
                "Image",
                ImagePlus,
                () => photo.current?.click(),
                false,
                tool === "Image",
                true,
              )}
            </div>
            <div className="viewGroup">
              <label className="insert">
                <BookOpen />
                <span>{view}</span>
                <select
                  aria-label="View mode"
                  value={view}
                  onChange={(e) => {
                    View(e.target.value);
                    if (e.target.value === "Continuous")
                      requestAnimationFrame(() =>
                        area.current
                          ?.querySelectorAll(".spreadPage")
                          [index]?.scrollIntoView({ block: "start" }),
                      );
                  }}
                >
                  {["Single", "Continuous", "Facing"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {btn("Fullscreen", Maximize, fullscreen)}
              {btn(
                "Toggle page tools",
                PanelRight,
                () => {
                  R(!right);
                  if (innerWidth < 680) L(false);
                },
                false,
                right,
              )}
            </div>
          </nav>
        </Ribbon>
      )}
      <section>
        {objects.dialog}
        {objects.floating}
        {file && (left || right) && (
          <button
            className="panelShade"
            data-properties={right}
            aria-label="Dismiss panel"
            onClick={() => {
              if (innerWidth < 680) L(false);
              R(false);
            }}
          />
        )}
        {file && left && (
          <aside aria-label="Document pages">
            <div className="sideActions">
              <button title="Find in document" onClick={() => launch("Search")}>
                <Search />
              </button>
              <button
                title="Bookmarks and outline"
                onClick={() => launch("Bookmarks")}
              >
                <Bookmark />
              </button>
              <button
                title="Layers and properties"
                onClick={() => {
                  R(true);
                  if (innerWidth < 680) L(false);
                }}
              >
                <Layers />
              </button>
            </div>
            <h2>
              Pages <small>{n}</small>
              <div className="grow" />
              {btn("New blank PDF", FilePlus2, () => open())}
            </h2>
            <div className="thumbs">
              <Sort
                items={pages}
                selected={[]}
                onSort={(list) =>
                  change(
                    list,
                    list.findIndex((p) => p.id === s.id),
                  )
                }
                render={(p, i) => (
                  <button
                    onClick={() => {
                      go(i);
                      if (innerWidth < 680) L(false);
                    }}
                    aria-current={i === index ? "page" : undefined}
                    aria-label={"Page " + (i + 1)}
                    className={i === index ? "chosen" : ""}
                  >
                    {sheet(p, 112, true)}
                    <span>{i + 1}</span>
                  </button>
                )}
              />
            </div>
          </aside>
        )}
        {file && left && <PanelDivider side="left" />}
        <article
          ref={area}
          aria-label="Document"
          style={{
            cursor:
              tool === "Hand"
                ? "grab"
                : tool === "Select"
                  ? "default"
                  : "crosshair",
            touchAction: file ? "none" : "pan-y",
          }}
          onPointerDownCapture={(e) => {
            swipe.current =
              e.pointerType === "touch" &&
              view === "Single" &&
              zoom <= 100 &&
              tool === "Select" &&
              fingers.current.size === 0 &&
              !(e.target as HTMLElement).closest("[data-id],.handle")
                ? { x: e.clientX, y: e.clientY }
                : null;
            if (e.pointerType === "touch") {
              const map = fingers.current;
              map.set(e.pointerId, { x: e.clientX, y: e.clientY });
              if (map.size === 2) {
                objects.cancel();
                const [a, b] = Array.from(map.values());
                pinch.current = {
                  d: Math.hypot(a.x - b.x, a.y - b.y),
                  x: (a.x + b.x) / 2,
                  y: (a.y + b.y) / 2,
                  z: zoom,
                };
                const { x, y } = pinch.current;
                const page = document
                  .elementFromPoint(x, y)
                  ?.closest<HTMLElement>(".paper");
                if (page) {
                  const r = page.getBoundingClientRect();
                  anchor.current = {
                    page,
                    u: (x - r.left) / r.width,
                    v: (y - r.top) / r.height,
                  };
                }
                e.stopPropagation();
              }
            }
            if (tool === "Hand") e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMoveCapture={(e) => {
            const map = fingers.current,
              prev = map.get(e.pointerId);
            if (prev) {
              map.set(e.pointerId, { x: e.clientX, y: e.clientY });
              if (map.size === 2) {
                const [a, b] = Array.from(map.values()),
                  q = pinch.current,
                  x = (a.x + b.x) / 2,
                  y = (a.y + b.y) / 2;
                Z(
                  Math.max(
                    25,
                    Math.min(
                      300,
                      Math.round(
                        (q.z * Math.hypot(a.x - b.x, a.y - b.y)) /
                          Math.max(q.d, 1),
                      ),
                    ),
                  ),
                );
                if (!anchor.current) e.currentTarget.scrollBy(q.x - x, q.y - y);
                q.x = x;
                q.y = y;
                followPinch();
                e.stopPropagation();
              } else if (
                tool === "Hand" ||
                !(e.target as HTMLElement).closest("[data-id],.handle")
              )
                e.currentTarget.scrollBy(
                  prev.x - e.clientX,
                  prev.y - e.clientY,
                );
            } else if (tool === "Hand" && e.buttons)
              e.currentTarget.scrollBy(-e.movementX, -e.movementY);
          }}
          onPointerUpCapture={(e) => {
            if (swipe.current && file && innerWidth < 960) {
              const dx = e.clientX - swipe.current.x,
                dy = e.clientY - swipe.current.y;
              if (Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 2)
                go(Math.min(n - 1, Math.max(0, index + (dx < 0 ? 1 : -1))));
            }
            swipe.current = null;
            fingers.current.delete(e.pointerId);
            if (fingers.current.size < 2) anchor.current = null;
          }}
          onPointerCancelCapture={(e) => {
            swipe.current = null;
            fingers.current.delete(e.pointerId);
            if (fingers.current.size < 2) anchor.current = null;
          }}
        >
          {s && display()}
          {!file && (
            <Home
              open={() => input.current?.click()}
              blank={() => open()}
              camera={() => launch("Camera")}
              combine={() => picker.current?.click()}
            >
              {saved && (
                <div className="flex flex-wrap justify-center">
                  <button onClick={restore}>Restore {saved.name}</button>
                  <button
                    onClick={() => del("folio").then(() => Saved(undefined))}
                  >
                    Forget saved session
                  </button>
                </div>
              )}
            </Home>
          )}
        </article>
        {right && s && <PanelDivider side="right" />}
        {right && s && (
          <aside aria-label="Properties" className="tools">
            <div className="panelHead">
              <Settings2 />
              {objects.heading}
              <button title="Close properties" onClick={() => R(false)}>
                ×
              </button>
            </div>
            <label className="auto">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => {
                  if (e.target.checked) {
                    if (
                      !saved ||
                      confirm(
                        "Replace the previous saved session on this device?",
                      )
                    )
                      Auto(true);
                  } else {
                    Auto(false);
                    del("folio").then(() => Saved(undefined));
                  }
                }}
              />
              Autosave on this device
            </label>
            {objects.panel}
            <h2>Page tools</h2>
            <div className="grid grid-cols-2 gap-2">
              {btn(
                "Rotate left",
                RotateCcw,
                () => rotate(-90),
                false,
                false,
                true,
              )}
              {btn(
                "Rotate right",
                RotateCw,
                () => rotate(90),
                false,
                false,
                true,
              )}
              {btn(
                "Duplicate",
                Copy,
                () =>
                  change(
                    [
                      ...pages.slice(0, index + 1),
                      { ...s, id: crypto.randomUUID() },
                      ...pages.slice(index + 1),
                    ],
                    index + 1,
                  ),
                false,
                false,
                true,
              )}
              {btn(
                "Extract",
                FileOutput,
                () => download(true),
                false,
                false,
                true,
              )}
              {btn(
                "Move up",
                ArrowUp,
                () => {
                  const a = pages.slice();
                  a.splice(index - 1, 0, ...a.splice(index, 1));
                  change(a, index - 1);
                },
                !index,
                false,
                true,
              )}
              {btn(
                "Delete",
                Trash2,
                () => {
                  if (
                    confirm(
                      "Delete page " +
                        (index + 1) +
                        "? You can undo this change.",
                    )
                  )
                    change(pages.filter((_, i) => i !== index));
                },
                n === 1,
                false,
                true,
              )}
            </div>
            <hr />
            <h2>Document info</h2>
            <MetadataSettings
              properties={file.properties}
              name={file.name}
              update={(properties) => F({ ...file, properties })}
            />
            <button
              className="outlineBtn w-full"
              onClick={duplicateTab}
              disabled={!!busy}
            >
              <Copy />
              Duplicate document
            </button>
            {[
              ["Pages", n],
              ["Source data", (file!.bytes.length / 1024).toFixed(1) + " KB"],
              [
                "Page size",
                ((s.rotation + s.angle) % 180
                  ? [s.height, s.width]
                  : [s.width, s.height]
                )
                  .map(Math.round)
                  .join(" × ") + " pt",
              ],
              [
                "Rotation",
                ((((s.rotation + s.angle) % 360) + 360) % 360) + "°",
              ],
            ].map(([k, v]) => (
              <p key={k}>
                {k}
                <b>{v}</b>
              </p>
            ))}
            <hr />
            <button className="outlineBtn w-full" onClick={() => open()}>
              <FilePlus2 />
              New blank PDF
            </button>
          </aside>
        )}
      </section>
      {file && (
        <footer>
          <div className="status" aria-live="polite">
            <CheckCircle2 />
            {busy ||
              (auto
                ? "Autosave on"
                : step || file.properties?.modified
                  ? "Unsaved changes"
                  : "Processed locally")}
          </div>
          {btn("Previous page", ChevronLeft, () => go(index - 1), !index)}
          <input
            aria-label="Page number"
            type="number"
            min={1}
            max={n}
            key={index + "-" + n}
            defaultValue={n ? index + 1 : 0}
            onBlur={(e) => {
              go(Math.max(0, Math.min(n - 1, Math.round(+e.target.value) - 1)));
              e.target.value = String(
                Math.max(1, Math.min(n, Math.round(+e.target.value))),
              );
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />{" "}
          of {n}
          {btn("Next page", ChevronRight, () => go(index + 1), index >= n - 1)}
          <i />
          {btn("Zoom out", Minus, () => Z(Math.max(25, zoom - 25)), zoom <= 25)}
          <button onClick={() => Z(100)} title="Reset zoom">
            {zoom}%
          </button>
          {btn("Zoom in", Plus, () => Z(Math.min(300, zoom + 25)), zoom >= 300)}
          {btn("Fit width", Scan, () =>
            Z(
              Math.max(
                100,
                Math.min(300, Math.floor(((space - 32) / 630) * 100)),
              ),
            ),
          )}
          {btn("Fit page", Shrink, () => {
            const aspect =
              (s.rotation + s.angle) % 180
                ? s.width / s.height
                : s.height / s.width;
            const maxH = (area.current?.clientHeight || 600) - 56;
            const base = Math.min(
              space - 32,
              630,
              view === "Facing" ? (space - 42) / 2 : Infinity,
            );
            const full = view === "Facing" ? (space - 42) / 2 : space - 32;
            Z(
              Math.max(
                25,
                Math.min(
                  300,
                  Math.floor((Math.min(full, maxH / aspect) * 100) / base),
                ),
              ),
            );
            area.current?.scrollTo(0, 0);
            go(index);
          })}
          <button
            className="readerToggle"
            title={reading ? "Exit reading mode" : "Reading mode"}
            aria-pressed={reading}
            onClick={toggleReading}
          >
            {reading ? <Pencil /> : <BookOpen />}
          </button>
          {!editingBar && (
            <div className="historyButtons">
              {btn("Undo action", Undo2, () => undo(-1), !step)}
              {btn(
                "Redo action",
                Redo2,
                () => undo(1),
                step >= history.length - 1,
              )}
            </div>
          )}
        </footer>
      )}
      {file && (
        <div className="dock" role="group" aria-label="Quick tools">
          <button
            aria-pressed={left}
            onClick={() => {
              L(!left);
              R(false);
            }}
          >
            <Grid2X2 />
            Pages
          </button>
          <button
            aria-pressed={tool === "Text"}
            onClick={() => {
              objects.reset();
              R(false);
              L(false);
              T("Text");
            }}
          >
            <Type />
            Text
          </button>
          <button className="dockCamera" onClick={() => launch("Camera")}>
            <Camera />
            Capture
          </button>
          <button
            aria-pressed={right}
            onClick={() => {
              R(!right);
              L(false);
            }}
          >
            <Settings2 />
            Properties
          </button>
          <button onClick={palette}>
            <Menu />
            Tools
          </button>
        </div>
      )}
      {(error || busy || !["Select", "Hand"].includes(tool)) && (
        <button
          role="status"
          className="toast"
          onClick={() => {
            E("");
            T("Select");
          }}
        >
          {error || busy || "Tap or click to place " + tool.toLowerCase()} ×
        </button>
      )}
    </main>
  );
}
