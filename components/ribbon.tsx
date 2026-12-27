import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "./ribbon.css";

export function Ribbon({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState([false, false]);
  useEffect(() => {
    const row = root.current!.querySelector<HTMLElement>("[data-scroll]")!;
    const sync = () =>
      setEdges([
        row.scrollLeft > 2,
        row.scrollLeft + row.clientWidth < row.scrollWidth - 2,
      ]);
    const obs = new ResizeObserver(sync);
    obs.observe(row);
    row.addEventListener("scroll", sync);
    return () => {
      obs.disconnect();
      row.removeEventListener("scroll", sync);
    };
  }, []);
  function scroll(direction: number) {
    const row = root.current!.querySelector<HTMLElement>("[data-scroll]")!;
    row.scrollBy({
      left: direction * row.clientWidth * 0.65,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <div ref={root} className="ribbon">
      {children}
      {edges[0] && (
        <button
          className="ribbonArrow prev"
          title={"Previous " + label}
          onClick={() => scroll(-1)}
        >
          <ChevronLeft />
        </button>
      )}
      {edges[1] && (
        <button
          className="ribbonArrow next"
          title={"More " + label}
          onClick={() => scroll(1)}
        >
          <ChevronRight />
        </button>
      )}
    </div>
  );
}
