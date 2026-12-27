import { useState, useRef, useEffect } from "react";
import { Sheet, read, save } from "./engine";
import { Source, processFile, remap } from "./pipeline";
import { dims } from "./art";
import "./compare.css";

type PageView = {
  page: Sheet;
  file: Source;
  sheet: (
    p: Sheet,
    w: number,
    t: boolean,
    doc?: Source["doc"],
  ) => React.ReactNode;
};
function useWidth(page: Sheet, filtered = false, fit = false) {
  const ref = useRef<HTMLDivElement>(null),
    [width, W] = useState(200),
    [height, setHeight] = useState(490);
  const [w, h] = dims(page);
  useEffect(() => {
    const obs = new ResizeObserver(([r]) => {
      if (r.contentRect.width > 0) W(Math.floor(r.contentRect.width));
      if (fit && r.contentRect.height > 0) setHeight(r.contentRect.height);
    });
    obs.observe(ref.current!);
    function resize() {
      setHeight(
        Math.min(
          490,
          window.innerHeight * (window.innerWidth < 800 ? 0.26 : 0.55),
        ),
      );
    }
    if (filtered && !fit) {
      resize();
      window.addEventListener("resize", resize);
    }
    return () => {
      obs.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [filtered, fit]);
  return { ref, width: Math.max(30, Math.min(width, 620, (height * w) / h)) };
}
export function ScanPreview({ page, file, sheet }: PageView) {
  const { ref, width } = useWidth(page, false, true);
  return (
    <div className="proof" ref={ref}>
      {sheet(page, width, true, file.doc)}
    </div>
  );
}
export function Compare({
  page,
  file,
  sheet,
  result,
  doc,
  filtered = false,
  scan = false,
}: {
  result: Sheet;
  doc: Source["doc"];
  filtered?: boolean;
  scan?: boolean;
} & PageView) {
  const [split, S] = useState(filtered || scan ? 0 : 50),
    { ref, width } = useWidth(page, filtered, scan);
  return (
    <div className="proof" ref={ref}>
      {filtered || scan ? (
        <div className="filterModes">
          <button aria-pressed={split === 100} onClick={() => S(100)}>
            Original
          </button>
          <button aria-pressed={split > 0 && split < 100} onClick={() => S(50)}>
            Compare
          </button>
          <button aria-pressed={split === 0} onClick={() => S(0)}>
            {scan ? "Result" : "Filtered"}
          </button>
        </div>
      ) : (
        <div className="proofRow">
          <span>Original</span>
          <span>Result</span>
        </div>
      )}
      <div className="proofStack">
        {sheet(page, width, true, file.doc)}
        <div
          style={{
            position: "absolute",
            inset: 0,
            clipPath: "inset(0 0 0 " + split + "%)",
          }}
        >
          {sheet(result, width, true, doc)}
        </div>
        {split > 0 && split < 100 && (
          <div className="proofRule" style={{ left: split + "%" }} />
        )}
        <input
          type="range"
          aria-label="Compare original and result"
          min="0"
          max="100"
          value={split}
          onChange={(e) => S(+e.target.value)}
        />
      </div>
    </div>
  );
}
export function Live({
  page,
  file,
  sheet,
  settings,
  pageNumber,
}: PageView & { settings: string; pageNumber: number }) {
  const [draft, D] = useState<{ doc: Source["doc"]; result: Sheet }>(),
    [status, U] = useState("Updating…");
  const source = useRef<Promise<Uint8Array> | null>(null);
  useEffect(() => {
    let stale = false;
    const controller = new AbortController();
    U("Updating…");
    const timer = setTimeout(async () => {
      try {
        source.current ??= save(file.bytes, [{ ...page, marks: [] }]);
        const src = await source.current;
        if (stale) return;
        const bytes = await processFile(
          src,
          "filters",
          JSON.parse(settings),
          controller.signal,
        );
        if (stale) return;
        const data = await read(bytes);
        if (stale) {
          data.doc.destroy();
          return;
        }
        D({ doc: data.doc, result: remap(page, data.pages[0], "filters", []) });
        U("");
      } catch (e) {
        if (!stale) {
          source.current = null;
          D(undefined);
          U(e instanceof Error ? e.message : "Filter preview failed");
        }
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      stale = true;
      controller.abort();
    };
  }, [page, file, settings]);
  useEffect(
    () => () => {
      draft?.doc.destroy();
    },
    [draft?.doc],
  );
  return (
    <div className="liveFilter">
      <div role="status">
        Live preview · Page {pageNumber} {status}
      </div>
      {draft ? (
        <Compare filtered {...{ page, file, sheet, ...draft }} />
      ) : status === "Updating…" ? (
        <div className="filterLoading">Preparing preview…</div>
      ) : null}
    </div>
  );
}
export function Crop({
  page,
  file,
  sheet,
  crop,
  change,
}: PageView & { crop: number[]; change: (v: number[]) => void }) {
  const { ref, width } = useWidth(page),
    box = useRef<HTMLDivElement>(null);
  function set(i: number, x: number, y: number) {
    const parts = crop.slice(),
      h = i === 0 || i === 3 ? 0 : 2,
      v = i < 2 ? 1 : 3;
    const clamp = (m: number, j: number) =>
      Math.min(
        Math.max(0, Math.round(m * 10) / 10),
        Math.max(0, 97 - parts[j]),
      );
    parts[h] = clamp(h ? 100 - x : x, h ? 0 : 2);
    parts[v] = clamp(v === 1 ? y : 100 - y, v === 1 ? 3 : 1);
    change(parts);
  }
  return (
    <div ref={ref} className="proof">
      <p>
        Drag the corners on the first selected page. All selected pages use
        these margins.
      </p>
      <div className="proofStack" ref={box}>
        {sheet(page, width, true, file.doc)}
        <div
          className="cropBounds"
          style={{
            inset: [crop[1], crop[2], crop[3], crop[0]]
              .map((n) => n + "%")
              .join(" "),
          }}
        >
          {["top left", "top right", "bottom right", "bottom left"].map(
            (s, i) => (
              <button
                key={s}
                aria-label={"Crop " + s}
                style={{
                  left: i === 0 || i === 3 ? 0 : "100%",
                  top: i < 2 ? 0 : "100%",
                  cursor: i % 2 ? "nesw-resize" : "nwse-resize",
                }}
                onPointerDown={(e) =>
                  e.currentTarget.setPointerCapture(e.pointerId)
                }
                onPointerMove={(e) => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                  const r = box.current!.getBoundingClientRect();
                  set(
                    i,
                    ((e.clientX - r.left) / r.width) * 100,
                    ((e.clientY - r.top) / r.height) * 100,
                  );
                }}
                onKeyDown={(e) => {
                  if (!e.key.startsWith("Arrow")) return;
                  e.preventDefault();
                  const x = i === 0 || i === 3 ? crop[0] : 100 - crop[2],
                    y = i < 2 ? crop[1] : 100 - crop[3];
                  set(
                    i,
                    x +
                      (e.key === "ArrowLeft"
                        ? -1
                        : e.key === "ArrowRight"
                          ? 1
                          : 0),
                    y +
                      (e.key === "ArrowUp"
                        ? -1
                        : e.key === "ArrowDown"
                          ? 1
                          : 0),
                  );
                }}
              />
            ),
          )}
        </div>
      </div>
    </div>
  );
}
