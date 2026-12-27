import { useEffect, useRef, useState } from "react";
import { ColorPicker } from "./color-picker";
import {
  BoxSelect,
  Scissors,
  PenTool,
  CopyPlus,
  Trash2,
  RotateCw,
  ArrowUp,
  ArrowDown,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Settings2,
  Copy,
  Clipboard,
  Pencil,
  Shapes,
  MousePointer2,
} from "lucide-react";
import {
  artwork,
  Mark,
  dims,
  uid,
  turn,
  bounds,
  signed,
  editable,
} from "./art";
import type { Sheet } from "./engine";
import { get, set, del } from "idb-keyval";
import { range } from "./pipeline";
import { Composer } from "./composer";
type Args = {
  pages: Sheet[];
  index: number;
  tool: string;
  T: (v: string) => void;
  asset: string;
  change: (l: Sheet[], i?: number) => void;
  show: () => void;
  error: (s: string) => void;
};
type Point = { x: number; y: number };
type Box = Point & { w: number; h: number; a: number };
type Drag = {
  start: Point;
  base: Mark[];
  ids: string[];
  op: string;
  box: Box;
  pointer: number;
};
const extra = [
  "Initials",
  "Underline",
  "Strikeout",
  "Freehand",
  "Rectangle",
  "Ellipse",
  "Line",
  "Arrow",
  "Stamp",
  "QR code",
  "Watermark",
  "Date",
  "Time",
  "Comment",
  "Form field",
];
export function useObjects({
  pages,
  index,
  tool,
  T,
  asset,
  change,
  show,
  error,
}: Args) {
  const [ids, select] = useState<string[]>([]),
    [draft, setDraft] = useState<Mark[]>(),
    [snap, grid] = useState(false),
    [multi, Multi] = useState(false),
    [modal, compose] = useState<{ kind: string; m?: Mark; p: Point }>(),
    [guides, G] = useState<number[]>([]),
    [clip, C] = useState<Mark[]>([]);
  const drag = useRef<Drag | null>(null),
    tap = useRef<{
      id: number;
      x: number;
      y: number;
      point: Point;
      tool: string;
    } | null>(null),
    live = useRef<Mark[] | undefined>(undefined),
    root = useRef<HTMLDivElement>(null);
  const s = pages[index],
    base = s?.marks || [],
    marks = draft || base,
    [w, h] = s ? dims(s) : [1, 1];
  const selected = marks.filter((m) => ids.includes(m.id) && !m.hidden),
    first = selected[0],
    locked = selected.some((m) => m.locked);
  const box =
    selected.length === 1 ? first : selected.length ? bounds(selected) : null;
  const pick = (m: Mark, list = base) =>
    list
      .filter((v) => v.id === m.id || (m.group && m.group === v.group))
      .map((v) => v.id);
  function preview(list?: Mark[]) {
    setDraft(list);
    live.current = list;
  }
  function cancel() {
    drag.current = null;
    tap.current = null;
    preview();
    G([]);
  }
  function reset() {
    cancel();
    select([]);
    compose(undefined);
    T("Select");
  }
  useEffect(() => {
    reset();
  }, [index]);
  useEffect(() => {
    cancel();
    select((old) => old.filter((id) => base.some((m) => m.id === id)));
  }, [s]);
  function commit(list: Mark[]) {
    cancel();
    change(pages.map((v, i) => (i === index ? { ...v, marks: list } : v)));
  }
  function update(p: Partial<Mark>, temp = false) {
    const list = base.map((m) => (ids.includes(m.id) ? { ...m, ...p } : m));
    if (temp) preview(list);
    else commit(list);
  }
  function remove() {
    if (!locked) {
      commit(base.filter((m) => !ids.includes(m.id)));
      select([]);
    }
  }
  function paste(list = clip) {
    if (!list.length) return;
    const groups = new Map<string, string>(),
      b = bounds(list);
    const dx = b.x + b.w / 2 + 14 > w ? w / 2 - b.x : 14,
      dy = b.y + b.h / 2 + 14 > h ? h / 2 - b.y : 14;
    const copies = list.map((m) => {
      if (m.group && !groups.has(m.group)) groups.set(m.group, uid());
      return {
        ...m,
        id: uid(),
        group: m.group ? groups.get(m.group) : undefined,
        x: m.x + dx,
        y: m.y + dy,
        locked: false,
      };
    });
    commit([...base, ...copies]);
    select(copies.map((m) => m.id));
    T("Select");
  }
  function reorder(dir: number) {
    const list = base.slice();
    for (let j = 0; j < list.length; j++) {
      const i = dir > 0 ? list.length - j - 1 : j;
      if (
        ids.includes(list[i].id) &&
        list[i + dir] &&
        !ids.includes(list[i + dir].id)
      )
        [list[i], list[i + dir]] = [list[i + dir], list[i]];
    }
    commit(list);
  }
  function movePage(i: number) {
    const [dw, dh] = dims(pages[i]),
      b = bounds(selected),
      ratio = Math.min(1, dw / b.w, dh / b.h);
    const moved = selected.map((m) => ({
      ...m,
      id: uid(),
      x: (b.x / w) * dw + (m.x - b.x) * ratio,
      y: (b.y / h) * dh + (m.y - b.y) * ratio,
      w: m.w * ratio,
      h: m.h * ratio,
    }));
    change(
      pages.map((p, j) =>
        j === index
          ? { ...p, marks: base.filter((m) => !ids.includes(m.id)) }
          : i === j
            ? { ...p, marks: [...p.marks, ...moved] }
            : p,
      ),
      i,
    );
  }
  function transform(list: Mark[], targets: string[], b: Box, n: Box) {
    return list.map((m) => {
      if (!targets.includes(m.id)) return m;
      const u = turn(m.x - b.x, m.y - b.y, -b.a),
        v = turn((u.x * n.w) / b.w, (u.y * n.h) / b.h, n.a);
      return {
        ...m,
        x: n.x + v.x,
        y: n.y + v.y,
        w: (m.w * n.w) / b.w,
        h: (m.h * n.h) / b.h,
        a: m.a + n.a - b.a,
      };
    });
  }
  function adjust(p: Partial<Box>) {
    if (!box || locked) return;
    commit(transform(base, ids, box, { ...box, ...p }));
  }
  function arrange(axis: "x" | "y", mode: number) {
    const size = axis === "x" ? "w" : "h";
    const list = selected
      .map((m) => ({ ...bounds([m]), id: m.id }))
      .sort((a, b) => a[axis] - b[axis]);
    const b = bounds(selected);
    let start = b[axis] - b[size] / 2;
    const gap =
      (b[size] - list.reduce((sum, m) => sum + m[size], 0)) / (list.length - 1);
    const pos = list.map((m) => {
      const v =
        mode === 2
          ? start + m[size] / 2
          : b[axis] + (mode * (b[size] - m[size])) / 2;
      start += gap + m[size];
      return v;
    });
    commit(
      base.map((m) => {
        const i = list.findIndex((v) => v.id === m.id);
        return i < 0 ? m : { ...m, [axis]: pos[i] };
      }),
    );
  }
  async function insert(kind: string, p: Point, value = "", old?: Mark) {
    const color =
      old?.color ||
      (kind === "Highlight"
        ? "#ffce00"
        : kind === "Stamp" || kind === "Strikeout"
          ? "#cc3344"
          : kind === "Image"
            ? "#000000"
            : "#152f58");
    const art = await artwork(kind, value, color, old);
    if (old) {
      commit(
        base.map((m) =>
          m.id === old.id
            ? { ...m, value, src: art.src, w: (m.h * art.w) / art.h }
            : m,
        ),
      );
      return;
    }
    const ratio = Math.min(1, (w * 0.8) / art.w, (h * 0.8) / art.h),
      mw = art.w * ratio,
      mh = art.h * ratio;
    const m: Mark = {
      id: uid(),
      kind,
      value,
      color,
      src: art.src,
      w: mw,
      h: mh,
      x: Math.max(mw / 2, Math.min(w - mw / 2, p.x)),
      y: Math.max(mh / 2, Math.min(h - mh / 2, p.y)),
      a: kind === "Watermark" ? -30 : 0,
      opacity: kind === "Highlight" ? 0.42 : kind === "Watermark" ? 0.24 : 1,
    };
    commit([...base, m]);
    select([m.id]);
    T("Select");
  }
  function create(kind: string, p: Point) {
    if (
      [
        "Freehand",
        "Signature",
        "Initials",
        "Text",
        "QR code",
        "Stamp",
        "Watermark",
        "Comment",
      ].includes(kind)
    )
      compose({ kind, p });
    else
      insert(
        kind,
        p,
        kind === "Image"
          ? asset
          : kind === "Date"
            ? new Date().toLocaleDateString()
            : kind === "Time"
              ? new Date().toLocaleTimeString()
              : "",
      ).catch(() => error("Unable to insert object"));
  }
  function edit(m: Mark) {
    if (!m.locked && (editable(m) || signed(m.kind)))
      compose({ kind: m.kind, p: m, m });
  }
  function point(e: React.PointerEvent) {
    const r = root.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * w) / r.width,
      y: ((e.clientY - r.top) * h) / r.height,
    };
  }
  function start(e: React.PointerEvent, op: string, m?: Mark) {
    if (tool === "Hand" || e.button !== 0 || drag.current) return;
    const p = point(e);
    if (tool !== "Select") {
      // A first touch can become a pan or a pinch. Only a tap places a mark.
      if (e.pointerType === "touch") {
        tap.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          point: p,
          tool,
        };
      } else create(tool, p);
      return;
    }
    if (!m && !op) {
      select([]);
      return;
    }
    let targets = ids;
    if (m) {
      const group = pick(m);
      if (e.shiftKey || e.ctrlKey || e.metaKey || multi) {
        select(
          ids.includes(m.id)
            ? ids.filter((id) => !group.includes(id))
            : [...ids, ...group],
        );
        return;
      }
      if (!ids.includes(m.id)) {
        targets = group;
        select(group);
      }
    }
    const ms = base.filter((m) => targets.includes(m.id));
    if (!ms.length || ms.some((m) => m.locked)) return;
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      start: p,
      box: ms.length === 1 ? ms[0] : bounds(ms),
      base,
      ids: targets,
      op,
      pointer: e.pointerId,
    };
  }
  function move(e: React.PointerEvent) {
    const t = tap.current;
    if (
      t?.id === e.pointerId &&
      Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8
    )
      tap.current = null;
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const p = point(e),
      b = d.box,
      n = { ...b },
      dx = p.x - d.start.x,
      dy = p.y - d.start.y;
    if (d.op === "move") {
      const round = (v: number) => (snap ? Math.round(v / 10) * 10 : v);
      n.x = Math.min(w, Math.max(0, round(b.x + dx)));
      n.y = Math.min(h, Math.max(0, round(b.y + dy)));
      const other = base.filter((m) => !d.ids.includes(m.id) && !m.hidden);
      const gx = [w / 2, ...other.map((m) => m.x)].find(
        (v) => Math.abs(n.x - v) < 3,
      );
      const gy = [h / 2, ...other.map((m) => m.y)].find(
        (v) => Math.abs(n.y - v) < 3,
      );
      if (gx !== undefined) n.x = gx;
      if (gy !== undefined) n.y = gy;
      G([gx ?? -1, gy ?? -1]);
    } else if (d.op === "rotate") {
      const angle = (v: Point) =>
        (Math.atan2(v.y - b.y, v.x - b.x) * 180) / Math.PI;
      n.a = b.a + angle(p) - angle(d.start);
      if (e.shiftKey) n.a = Math.round(n.a / 15) * 15;
    } else {
      const v = turn(dx, dy, -b.a),
        i = d.op.includes("l") ? -1 : 1,
        j = d.op.includes("t") ? -1 : 1;
      n.w = Math.max(6, b.w + i * v.x);
      n.h = Math.max(6, b.h + j * v.y);
      if (
        e.shiftKey ||
        d.ids.length > 1 ||
        signed(first.kind) ||
        first.kind === "QR code"
      ) {
        const k = Math.max(
          6 / Math.min(b.w, b.h),
          (n.w * b.w + n.h * b.h) / (b.w * b.w + b.h * b.h),
        );
        n.w = b.w * k;
        n.h = b.h * k;
      }
      const offset = turn((i * (n.w - b.w)) / 2, (j * (n.h - b.h)) / 2, b.a);
      n.x += offset.x;
      n.y += offset.y;
    }
    preview(transform(d.base, d.ids, b, n));
  }
  function end(e: React.PointerEvent) {
    const t = tap.current;
    if (t?.id === e.pointerId) {
      tap.current = null;
      if (t.tool === tool && Math.hypot(e.clientX - t.x, e.clientY - t.y) <= 8)
        create(tool, t.point);
    }
    if (drag.current?.pointer === e.pointerId) {
      if (live.current) commit(live.current);
      else cancel();
    }
  }
  function key(e: KeyboardEvent) {
    if (modal || !s || e.target instanceof HTMLTextAreaElement) return true;
    const cmd = e.ctrlKey || e.metaKey,
      k = e.key.toLowerCase();
    if (k === "escape") {
      if (drag.current) cancel();
      else reset();
      return true;
    }
    if (e.target instanceof HTMLSelectElement && k.startsWith("arrow"))
      return true;
    if (cmd && k === "v" && clip.length) paste();
    else if (cmd && k === "a")
      select(base.filter((m) => !m.hidden).map((m) => m.id));
    else if (!box) return false;
    else if (cmd && k === "c") C(selected);
    else if (cmd && k === "d") paste(selected);
    else if (cmd && k === "x" && !locked) {
      C(selected);
      remove();
    } else if (k === "delete" || k === "backspace") remove();
    else if (k.startsWith("arrow")) {
      const d = e.shiftKey ? 10 : 1;
      adjust({
        x: box.x + (k === "arrowright" ? d : k === "arrowleft" ? -d : 0),
        y: box.y + (k === "arrowdown" ? d : k === "arrowup" ? -d : 0),
      });
    } else return false;
    e.preventDefault();
    return true;
  }
  function layer(p: Sheet, thumb: boolean, width: number) {
    const [pw, ph] = dims(p);
    const style = (m: Box) => ({
      position: "absolute" as const,
      left: (m.x / pw) * 100 + "%",
      top: (m.y / ph) * 100 + "%",
      width: (m.w / pw) * 100 + "%",
      height: (m.h / ph) * 100 + "%",
      transform: "translate(-50%,-50%) rotate(" + m.a + "deg)",
    });
    return (
      <div
        className="overlay"
        ref={thumb ? undefined : root}
        style={{
          pointerEvents: thumb || tool === "Hand" ? "none" : "auto",
          backgroundSize: (width / pw) * 10 + "px " + (width / pw) * 10 + "px",
        }}
        data-grid={!thumb && snap}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) start(e, "");
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={cancel}
      >
        {(thumb ? p.marks : marks)
          .filter((m) => !m.hidden)
          .map((m) => (
            <img
              key={m.id}
              draggable={false}
              alt={m.kind}
              data-id={m.id}
              style={{
                ...style(m),
                opacity: m.opacity,
                cursor: m.locked ? "default" : "move",
                outline:
                  !thumb && ids.includes(m.id) ? "1px solid #2872ef" : "",
              }}
              src={m.src}
              onPointerDown={(e) => start(e, "move", m)}
              onContextMenu={(e) => {
                if (!thumb) {
                  e.preventDefault();
                  select(pick(m));
                  T("Select");
                  show();
                }
              }}
              onDoubleClick={() => edit(m)}
            />
          ))}
        {!thumb && box && tool === "Select" && (
          <div className="frame" style={style(box)}>
            {!locked &&
              ["tl", "tr", "bl", "br", "rotate"].map((op) => (
                <button
                  key={op}
                  title={op === "rotate" ? "Rotate object" : "Resize " + op}
                  className={"handle " + op}
                  onPointerDown={(e) => start(e, op)}
                >
                  {op === "rotate" && <RotateCw />}
                </button>
              ))}
          </div>
        )}
        {!thumb && guides[0] >= 0 && (
          <div
            className="guide"
            style={{
              left: (guides[0] / pw) * 100 + "%",
              height: "100%",
              width: 1,
            }}
          />
        )}
        {!thumb && guides[1] >= 0 && (
          <div
            className="guide"
            style={{
              top: (guides[1] / ph) * 100 + "%",
              width: "100%",
              height: 1,
            }}
          />
        )}
      </div>
    );
  }
  function action(
    label: string,
    Icon: typeof Copy,
    fn: () => void,
    disabled = false,
  ) {
    return (
      <button title={label} aria-label={label} disabled={disabled} onClick={fn}>
        <Icon />
      </button>
    );
  }
  const controls = (
    <>
      <label className="insert">
        <Shapes />
        <span>Insert</span>
        <select
          aria-label="Insert object"
          value=""
          onChange={(e) => create(e.target.value, { x: w / 2, y: h * 0.4 })}
        >
          <option value="" disabled>
            Insert object
          </option>
          {extra.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <button
        title="Multi-select"
        aria-pressed={multi}
        className={multi ? "active" : ""}
        onClick={() => Multi(!multi)}
      >
        <BoxSelect /> Multi
      </button>
      {action("Paste", Clipboard, () => paste(), !clip.length)}
    </>
  );
  const opacitySlider = (label: string) => (
    <input
      aria-label={label}
      type="range"
      min="0"
      max="100"
      disabled={locked}
      value={Math.round(first.opacity * 100)}
      onChange={(e) => update({ opacity: +e.target.value / 100 }, true)}
      onPointerUp={() => {
        if (live.current) commit(live.current);
      }}
      onKeyUp={() => {
        if (live.current) commit(live.current);
      }}
      onBlur={() => {
        if (live.current) commit(live.current);
      }}
    />
  );
  const floating = box && tool === "Select" && (
    <div className="floating">
      {selected.length === 1 &&
        (editable(first) || signed(first.kind)) &&
        action("Edit object", Pencil, () => edit(first), locked)}
      {action(
        "Cut",
        Scissors,
        () => {
          C(selected);
          remove();
        },
        locked,
      )}
      {action("Copy", Copy, () => C(selected))}
      {action("Duplicate object", CopyPlus, () => paste(selected))}
      {action("Rotate 90°", RotateCw, () => adjust({ a: box.a + 90 }), locked)}
      {action("Bring forward", ArrowUp, () => reorder(1), locked)}
      {action("Send backward", ArrowDown, () => reorder(-1), locked)}
      {action(locked ? "Unlock" : "Lock", locked ? Unlock : Lock, () =>
        update({ locked: !locked }),
      )}
      {action("Object properties", Settings2, show)}
      {action("Delete object", Trash2, remove, locked)}
      {opacitySlider("Opacity")}
      <span>
        {Math.round(box.w)} × {Math.round(box.h)} · {Math.round(box.a) % 360}°
      </span>
    </div>
  );
  function numberInput(label: string, field: keyof Box) {
    if (!box) return null;
    const value = Math.round(box[field] * 10) / 10;
    return (
      <label>
        {label}
        <input
          type="number"
          key={field + value}
          defaultValue={value}
          disabled={locked}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.currentTarget.value = String(value);
              e.currentTarget.blur();
            }
          }}
          onBlur={(e) => {
            const v = e.currentTarget.valueAsNumber;
            if (
              !Number.isFinite(v) ||
              v === value ||
              Math.abs(v) > 50000 ||
              (["w", "h"].includes(field) && v < 1)
            ) {
              e.currentTarget.value = String(value);
              return;
            }
            const delta: Partial<Box> = { [field]: v };
            if (
              selected.length > 1 ||
              signed(first.kind) ||
              first.kind === "QR code"
            ) {
              if (field === "w") delta.h = (v * box.h) / box.w;
              if (field === "h") delta.w = (v * box.w) / box.h;
            }
            adjust(delta);
          }}
        />
      </label>
    );
  }
  async function typography(delta: Partial<Mark>) {
    const art = await artwork(first.kind, first.value, first.color, {
      ...first,
      ...delta,
    });
    update({ ...delta, src: art.src, w: (first.h * art.w) / art.h });
  }
  const [stored, Store] = useState<Mark>();
  useEffect(() => {
    get<Mark>("folio-signature")
      .then(Store)
      .catch(() => {});
  }, []);
  function repeatMark(m: Mark) {
    const spec = prompt(
      "Copy to pages, for example 1, 3-5. Leave empty for all other pages.",
      "",
    );
    if (spec === null) return;
    try {
      const target = range(spec, pages.length).filter((i) => i !== index);
      if (!target.length) throw Error("Choose at least one other page.");
      change(
        pages.map((page, i) => {
          if (!target.includes(i)) return page;
          const [pw, ph] = dims(page),
            k = Math.min(pw / w, ph / h);
          return {
            ...page,
            marks: [
              ...page.marks,
              {
                ...m,
                id: uid(),
                group: undefined,
                x: (m.x / w) * pw,
                y: (m.y / h) * ph,
                w: m.w * k,
                h: m.h * k,
              },
            ],
          };
        }),
      );
    } catch (e) {
      error(e instanceof Error ? e.message : "Check the page range.");
    }
  }
  const panel = (
    <div className="properties">
      {stored && (
        <div className="flex">
          <button
            onClick={() => paste([{ ...stored, x: w / 2 - 14, y: h / 2 - 14 }])}
          >
            Use saved signature
          </button>
          <button
            title="Forget saved signature"
            onClick={() =>
              del("folio-signature")
                .then(() => Store(undefined))
                .catch(() => error("Could not delete signature"))
            }
          >
            <Trash2 />
          </button>
        </div>
      )}
      {box && (
        <>
          <h2>
            {selected.length === 1 ? first.kind : selected.length + " objects"}
          </h2>
          {selected.length === 1 &&
            ["Signature", "Initials"].includes(first.kind) && (
              <button
                onClick={() => {
                  if (
                    confirm(
                      "Store this signature unencrypted in this browser for reuse? Anyone using this browser profile can access it. This replaces any previous saved signature.",
                    )
                  )
                    set("folio-signature", first)
                      .then(() => Store(first))
                      .catch(() => error("Unable to store signature"));
                }}
              >
                Save signature on device
              </button>
            )}
          {selected.length === 1 && pages.length > 1 && (
            <button disabled={locked} onClick={() => repeatMark(first)}>
              Copy to other pages
            </button>
          )}
          <div className="numbers">
            {numberInput("X", "x")}
            {numberInput("Y", "y")}
            {numberInput("W", "w")}
            {numberInput("H", "h")}
            {numberInput("°", "a")}
          </div>

          <p>
            Opacity {opacitySlider("Adjust object opacity")}{" "}
            <b>{Math.round(first.opacity * 100)}%</b>
          </p>
          {selected.length === 1 && first.kind === "Text" && (
            <fieldset disabled={locked}>
              <label>
                Font
                <select
                  aria-label="Font"
                  value={first.font || "Arial"}
                  style={{ fontFamily: first.font || "Arial" }}
                  onChange={(e) => typography({ font: e.target.value })}
                >
                  {[
                    "Arial",
                    "Georgia",
                    "Times New Roman",
                    "Courier New",
                    "Verdana",
                    "Inter Variable",
                    "Roboto Variable",
                    "Montserrat Variable",
                    "Open Sans Variable",
                    "Nunito Variable",
                    "Raleway Variable",
                    "Lora Variable",
                    "Merriweather Variable",
                    "Playfair Display Variable",
                    "JetBrains Mono Variable",
                    "Caveat Variable",
                  ].map((f) => (
                    <option key={f} value={f} style={{ fontFamily: f }}>
                      {f.replace(/ Variable$/, "")}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Alignment
                <select
                  aria-label="Text alignment"
                  value={first.align || "left"}
                  onChange={(e) =>
                    typography({ align: e.target.value as Mark["align"] })
                  }
                >
                  {["left", "center", "right"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <div className="flex mb-2">
                <button
                  className={first.bold ? "active" : ""}
                  onClick={() => typography({ bold: !first.bold })}
                >
                  Bold
                </button>
                <button
                  className={first.italic ? "active" : ""}
                  onClick={() => typography({ italic: !first.italic })}
                >
                  Italic
                </button>
              </div>
            </fieldset>
          )}
          {selected.length === 1 && first.kind !== "Image" && (
            <ColorPicker value={first.color} disabled={locked} apply={async color => {
              const art = await artwork(first.kind, first.value, color, first);
              update({ color, src: art.src });
            }} />
          )}
          {pages.length > 1 && (
            <label>
              Move to page
              <select
                disabled={locked}
                value={index}
                onChange={(e) => movePage(+e.target.value)}
              >
                {pages.map((_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected.length > 1 && (
            <fieldset disabled={locked}>
              <div className="flex flex-wrap">
                <button onClick={() => update({ group: uid() })}>Group</button>
                <button onClick={() => update({ group: undefined })}>
                  Ungroup
                </button>
              </div>
              <div className="grid grid-cols-3">
                {["Left", "Center", "Right", "Top", "Middle", "Bottom"].map(
                  (k, i) => (
                    <button
                      key={k}
                      onClick={() => arrange(i < 3 ? "x" : "y", (i % 3) - 1)}
                    >
                      {k}
                    </button>
                  ),
                )}
              </div>
              {selected.length > 2 && (
                <div className="flex">
                  <button onClick={() => arrange("x", 2)}>Space X</button>
                  <button onClick={() => arrange("y", 2)}>Space Y</button>
                </div>
              )}
            </fieldset>
          )}
          <hr />
        </>
      )}
      <label>
        Snap to grid
        <input
          type="checkbox"
          checked={snap}
          onChange={(e) => grid(e.target.checked)}
        />
      </label>
      {marks.length > 0 && (
        <>
          <h2>Layers</h2>
          {marks
            .slice()
            .reverse()
            .map((m) => (
              <div className="flex items-center" key={m.id}>
                <button
                  className={"grow " + (ids.includes(m.id) ? "active" : "")}
                  disabled={m.hidden}
                  onClick={() => {
                    T("Select");
                    select(pick(m));
                  }}
                >
                  {m.kind}
                </button>
                {action(
                  m.locked ? "Unlock layer" : "Lock layer",
                  m.locked ? Unlock : Lock,
                  () =>
                    commit(
                      base.map((v) =>
                        pick(m).includes(v.id)
                          ? { ...v, locked: !m.locked }
                          : v,
                      ),
                    ),
                )}
                {action(
                  m.hidden ? "Show layer" : "Hide layer",
                  m.hidden ? EyeOff : Eye,
                  () => {
                    select([]);
                    commit(
                      base.map((v) =>
                        pick(m).includes(v.id)
                          ? { ...v, hidden: !m.hidden }
                          : v,
                      ),
                    );
                  },
                )}
              </div>
            ))}
        </>
      )}
      <hr />
    </div>
  );
  const dialog = modal && (
    <Composer
      kind={modal.kind}
      value={modal.m?.value || ""}
      close={() => compose(undefined)}
      submit={(value) => insert(modal.kind, modal.p, value, modal.m)}
    />
  );
  return {
    heading: selected.length
      ? selected.length === 1
        ? first.kind + " properties"
        : "Selection"
      : "Page properties",
    panel,
    dialog,
    controls,
    sign: () => create("Signature", { x: w / 2, y: h * 0.4 }),
    layer,
    floating,
    key,
    reset,
    cancel,
    clear: () => {
      reset();
      C([]);
    },
  };
}
