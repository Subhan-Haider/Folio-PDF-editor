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
function useWidth(page: Sheet) {
  const ref = useRef<HTMLDivElement>(null),
    [width, W] = useState(200);
  const [w, h] = dims(page);
  useEffect(() => {
    const obs = new ResizeObserver(([r]) => {
      if (r.contentRect.width > 0) W(Math.floor(r.contentRect.width));
    });
    obs.observe(ref.current!);
    return () => obs.disconnect();
  }, []);
  return { ref, width: Math.max(30, Math.min(width, 620, (490 * w) / h)) };
}
export function Compare({
  page,
  file,
  sheet,
  result,
  doc,
}: { result: Sheet; doc: Source["doc"] } & PageView) {
  const [split, S] = useState(50),
    { ref, width } = useWidth(page);
  return (
    <div className="proof" ref={ref}>
      <div className="proofRow">
        <span>Original</span>
        <span>Result</span>
      </div>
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
        <div className="proofRule" style={{ left: split + "%" }} />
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
}: PageView & { settings: string }) {
  const [draft, D] = useState<{ doc: Source["doc"]; result: Sheet }>(),
    [status, U] = useState("");
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      U("Updating first selected page…");
      try {
        const src = await save(file.bytes, [{ ...page, marks: [] }]);
        if (stale) return;
        const bytes = await processFile(src, "filters", JSON.parse(settings));
        if (stale) return;
        const data = await read(bytes);
        if (stale) {
          data.doc.destroy();
          return;
        }
        D({ doc: data.doc, result: remap(page, data.pages[0], "filters", []) });
        U("");
      } catch (e) {
        if (!stale) U(e instanceof Error ? e.message : "Filter preview failed");
      }
    }, 550);
    return () => {
      clearTimeout(timer);
      stale = true;
    };
  }, [page, file, settings]);
  useEffect(
    () => () => {
      draft?.doc.destroy();
    },
    [draft?.doc],
  );
  return (
    <>
      <p role="status">
        {status ||
          "First selected page · Use Preview changes to review and apply the full range."}
      </p>
      {draft ? <Compare {...{ page, file, sheet, ...draft }} /> : null}
    </>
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
