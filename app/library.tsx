import { useEffect, useRef, useState } from "react";
import { X, Search, Copy, Download } from "lucide-react";
import type { Sheet, Word } from "./engine";
import { range, send, Source } from "./pipeline";
import type { Worker as Reader } from "tesseract.js";
type Entry = { page: number; text: string };
export function Library({
  file,
  pages,
  index,
  go,
  change,
  close,
  start,
}: {
  file: Source;
  pages: Sheet[];
  index: number;
  go: (i: number) => void;
  change: (list: Sheet[]) => void;
  close: () => void;
  start: string;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    stop = useRef(false);
  const [tab, Tab] = useState(start),
    [query, Q] = useState(""),
    [lang, L] = useState("eng"),
    [selection, S] = useState(String(index + 1)),
    [busy, B] = useState(""),
    [error, E] = useState(""),
    [entries, SetEntries] = useState<Entry[]>([]),
    [attachments, Files] = useState<
      { filename: string; content: Uint8Array }[]
    >([]),
    [status, Status] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    let gone = false;
    SetEntries([]);
    E("");
    Status("");
    async function load() {
      if (tab === "OCR") return;
      const results: Entry[] = [];
      if (tab === "Attachments") {
        const files = await file.doc.getAttachments();
        if (!gone)
          Files(
            Object.values(files || {}) as {
              filename: string;
              content: Uint8Array;
            }[],
          );
        return;
      }
      if (tab === "Outline") {
        const outline = await file.doc.getOutline();
        async function visit(items: typeof outline, level = 0) {
          for (const item of items || []) {
            if (gone) return;
            try {
              const dest =
                typeof item.dest === "string"
                  ? await file.doc.getDestination(item.dest)
                  : item.dest;
              if (dest) {
                const source =
                  typeof dest[0] === "number"
                    ? dest[0]
                    : await file.doc.getPageIndex(dest[0]);
                const page = pages.findIndex((p) => p.index === source + 1);
                if (page >= 0)
                  results.push({ page, text: "› ".repeat(level) + item.title });
              }
            } catch {}
            if (item.items.length) await visit(item.items, level + 1);
          }
        }
        await visit(outline);
      } else {
        const cache = new Map<number, string>();
        for (const [page, p] of pages.entries()) {
          if (gone) return;
          if (tab === "Bookmarks") {
            if (p.bookmark) results.push({ page, text: p.bookmark });
            continue;
          }
          if (!cache.has(p.index)) {
            const data = await (
              await file.doc.getPage(p.index)
            ).getTextContent();
            cache.set(
              p.index,
              data.items.map((t) => ("str" in t ? t.str : "")).join(" "),
            );
          }
          const text = [
            cache.get(p.index),
            p.ocr?.text,
            ...p.marks
              .filter((m) => !m.hidden && !m.value.startsWith("data:"))
              .map((m) => m.value),
          ]
            .filter(Boolean)
            .join(" ")
            .trim();
          if (text) results.push({ page, text });
          if (!gone && page % 15 === 0) {
            SetEntries([...results]);
            Status("Reading page " + (page + 1) + " of " + pages.length);
          }
        }
      }
      if (!gone) {
        SetEntries(results);
        Status("");
      }
    }
    load().catch((e) => {
      if (!gone) {
        E(e.message);
        Status("");
      }
    });
    return () => {
      gone = true;
    };
  }, [file, pages, tab]);
  async function recognize() {
    let worker: Reader | undefined;
    stop.current = false;
    B("Loading local OCR…");
    E("");
    Status("");
    try {
      const list = range(selection, pages.length),
        out = pages.slice();
      const { createWorker } = await import("tesseract.js");
      const path = location.origin + "/ocr";
      let current = 0;
      worker = await createWorker(lang, 1, {
        workerPath: path + "/worker.min.js",
        corePath: path,
        langPath: path,
        logger: (m) => {
          if (m.status === "recognizing text")
            B(
              "Page " +
                current +
                " of " +
                list.length +
                " · " +
                Math.round(m.progress * 100) +
                "%",
            );
        },
      });
      let count = 0;
      for (const i of list) {
        if (stop.current) return;
        current++;
        B("Rendering page " + (i + 1));
        const p = pages[i],
          page = await file.doc.getPage(p.index);
        const scale = Math.min(
          3,
          Math.sqrt(8000000 / (p.width * p.height)),
          8192 / Math.max(p.width, p.height),
        );
        const rotation = (((p.rotation + p.angle) % 360) + 360) % 360;
        const viewport = page.getViewport({ scale, rotation });
        const c = document.createElement("canvas");
        c.width = Math.ceil(viewport.width);
        c.height = Math.ceil(viewport.height);
        await page.render({ canvas: c, viewport }).promise;
        const { data } = await worker.recognize(
          c,
          {},
          { text: true, tsv: true },
        );
        c.width = c.height = 0;
        const words: Word[] = [];
        for (const row of data.tsv?.split("\n") || []) {
          const cols = row.split("\t");
          if (cols[0] !== "5" || !cols[11]?.trim()) continue;
          const [x, y, w, h] = cols.slice(6, 10).map(Number);
          const [px, py] = viewport.convertToPdfPoint(x, y + h * 0.9);
          words.push({
            x: px,
            y: py,
            w: w / scale / page.userUnit,
            h: h / scale / page.userUnit,
            value: cols[11].trim(),
            angle: rotation,
          });
        }
        if (data.text.trim()) {
          out[i] = { ...p, ocr: { text: data.text, words } };
          count++;
        }
      }
      if (stop.current) return;
      if (count) change(out);
      Status(
        count
          ? "Recognized " +
              count +
              " of " +
              list.length +
              " pages. Check the text before downloading."
          : "No text found. Try another language or adjust the scan.",
      );
    } catch (e) {
      E(e instanceof Error ? e.message : "Recognition failed");
    } finally {
      await worker?.terminate();
      B("");
    }
  }
  const rows =
    tab === "OCR"
      ? pages.flatMap((p, page) => (p.ocr ? [{ page, text: p.ocr.text }] : []))
      : entries;
  const visible = rows.filter((r) =>
    r.text.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const full = visible.map((v) => v.text).join("\n\n");
  return (
    <dialog
      aria-label="Document navigator"
      className="bench reader"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="benchTitle">
        <h2>
          <Search />
          Document navigator
        </h2>
        <button aria-label="Close navigator" disabled={!!busy} onClick={close}>
          <X />
        </button>
      </div>
      <fieldset disabled={!!busy}>
        <div className="row modeBar">
          {["Search", "OCR", "Bookmarks", "Outline", "Attachments"].map((t) => (
            <button
              className={tab === t ? "active" : ""}
              aria-pressed={tab === t}
              key={t}
              onClick={() => {
                Tab(t);
                Q("");
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === "OCR" && (
          <>
            <p>
              Recognize the underlying page image on this device. Use scanned
              pages to avoid duplicate text. Download includes the searchable
              layer.
            </p>
            <div className="row">
              <label>
                Pages
                <input
                  aria-label="OCR pages"
                  placeholder="All pages"
                  value={selection}
                  onChange={(e) => S(e.target.value)}
                />
              </label>
              <select
                aria-label="Recognition language"
                value={lang}
                onChange={(e) => L(e.target.value)}
              >
                <option value="eng">English</option>
                <option value="spa">Español</option>
                <option value="fra">Français</option>
              </select>
              <button className="primary" onClick={recognize}>
                Recognize text
              </button>
            </div>
          </>
        )}
        {tab === "Bookmarks" && (
          <button
            onClick={() => {
              const bookmark = prompt(
                "Bookmark title (clear to remove)",
                pages[index].bookmark || "Page " + (index + 1),
              );
              if (bookmark !== null)
                change(
                  pages.map((p, i) =>
                    i === index ? { ...p, bookmark: bookmark.trim() } : p,
                  ),
                );
            }}
          >
            Edit session bookmark for page {index + 1}
          </button>
        )}
        {tab === "Attachments" ? (
          <>
            <p>
              Original source attachments only. Open downloads only if you trust
              the sender.
            </p>
            {attachments.map((f, i) => (
              <button
                key={i}
                onClick={() =>
                  send(
                    f.content,
                    f.filename.replace(/[\\/:]/g, "_") + ".download",
                  )
                }
              >
                <Download />
                {f.filename}
              </button>
            ))}
            {!attachments.length && "No attachments in this source."}
          </>
        ) : (
          <>
            <div className="row findBar">
              <Search />
              <input
                type="search"
                aria-label="Find text"
                autoFocus
                placeholder="Find text"
                value={query}
                onChange={(e) => Q(e.target.value)}
              />
              {query.trim() && (
                <small role="status">
                  {visible.length} {visible.length === 1 ? "result" : "results"}
                </small>
              )}
              {full && (
                <>
                  <button
                    onClick={() =>
                      navigator.clipboard
                        .writeText(full)
                        .then(() => Status("Copied"))
                        .catch(() => E("Clipboard unavailable"))
                    }
                  >
                    <Copy />
                    Copy results
                  </button>
                  <button
                    onClick={() =>
                      send(new TextEncoder().encode(full), "Results.txt")
                    }
                  >
                    <Download />
                    TXT
                  </button>
                </>
              )}
            </div>
            {visible.map(({ page, text }, i) => {
              const at = text.toLowerCase().indexOf(query.trim().toLowerCase());
              return (
                <button
                  className="hit"
                  key={i}
                  onClick={() => {
                    go(page);
                    close();
                  }}
                >
                  <b>Page {page + 1}</b>
                  <span>
                    {text.slice(tab === "OCR" ? 0 : Math.max(0, at - 64), at)}
                    <mark>{text.slice(at, at + query.trim().length)}</mark>
                    {text.slice(
                      at + query.trim().length,
                      tab === "OCR" ? undefined : at + query.length + 160,
                    )}
                  </span>
                </button>
              );
            })}
          </>
        )}
      </fieldset>
      {(status || error || busy) && (
        <div className="notice" role="status">
          {busy || error || status}
          {busy && (
            <button
              onClick={() => {
                stop.current = true;
                B("Stopping after current page…");
              }}
            >
              Cancel
            </button>
          )}
        </div>
      )}
    </dialog>
  );
}
