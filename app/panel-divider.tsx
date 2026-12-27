import { useRef, useState, useEffect } from "react";
import "./panel-divider.css";

export function PanelDivider({ side }: { side: "left" | "right" }) {
  const left = side === "left";
  const min = left ? 166 : 246;
  const max = left ? 420 : 520;
  const initial = left ? 202 : 274;
  const key = "folio.panel." + side;
  const handle = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [width, setWidth] = useState(initial);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(key));
      if (saved >= min && saved <= max) setWidth(saved);
    } catch {}
  }, [key, min, max]);

  useEffect(() => {
    const section = handle.current?.parentElement;
    section?.style.setProperty("--panel-" + side, width + "px");
  }, [width, side]);

  function resize(size: number) {
    const next = Math.round(Math.max(min, Math.min(max, size)));
    setWidth(next);
    try { localStorage.setItem(key, String(next)); } catch {}
  }

  return <div ref={handle} className={"panelDivider " + side}
    role="separator" aria-orientation="vertical" tabIndex={0}
    aria-label={left ? "Resize pages" : "Resize properties"}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={width}
    title="Drag to resize · Double-click to reset"
    onPointerDown={e => {
      if (e.button !== 0 || !e.isPrimary) return;
      const node = e.currentTarget;
      const panel = left ? node.previousElementSibling : node.nextElementSibling;
      if (!panel) return;
      drag.current = { x: e.clientX, width: panel.getBoundingClientRect().width };
      node.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e => {
      const start = drag.current;
      if (start && e.currentTarget.hasPointerCapture(e.pointerId))
        resize(start.width + (e.clientX - start.x) * (left ? 1 : -1));
    }}
    onLostPointerCapture={() => { drag.current = null; }}
    onDoubleClick={() => resize(initial)}
    onKeyDown={e => {
      if (e.key === "Enter") resize(initial);
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight")
        resize(width + ((e.key === "ArrowRight") === left ? 12 : -12));
      else return;
      e.preventDefault();
      e.stopPropagation();
    }}
  />;
}
