import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  FilePlus2,
  ScanLine,
  Files,
  FolderOpen,
  ShieldCheck,
  Star,
  Search,
  X,
  ArrowRight,
  Command,
  Keyboard,
  Camera,
  Moon,
  ScanText,
  Combine,
  Scissors,
  LayoutGrid,
  Crop,
  Repeat2,
  Minimize2,
  SlidersHorizontal,
  Shield,
  FileDown,
  Pencil,
  Copy,
  Plus,
  Download,
  PenTool,
  Type,
  ImagePlus,
  Highlighter,
  Layers,
  Maximize,
  Undo2,
  Redo2,
  type LucideIcon,
} from "lucide-react";
export function Brand() {
  return (
    <strong>
      <img className="brand" src="/folio.svg" width="35" height="35" alt="" />
      Folio
    </strong>
  );
}
function Illustration() {
  return (
    <svg viewBox="0 0 300 158" className="heroArt" aria-hidden="true">
      <defs>
        <linearGradient id="back" x2="0.2" y2="1">
          <stop stopColor="#bba9ff" />
          <stop offset="1" stopColor="#7551ed" />
        </linearGradient>
        <linearGradient id="front" x2="0" y2="1">
          <stop stopColor="#997afa" />
          <stop offset="1" stopColor="#6742e8" />
        </linearGradient>
        <filter id="lift" x="-60%" y="-50%" width="220%" height="240%">
          <feDropShadow
            dx="0"
            dy="6"
            stdDeviation="5"
            floodColor="#4933aa"
            floodOpacity=".18"
          />
        </filter>
      </defs>
      <ellipse cx="150" cy="141" rx="78" ry="7" fill="#7659cc" opacity=".09" />
      <g
        fill="none"
        stroke="#aa97f7"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray="4 5"
      >
        <path d="M8 98 C39 130 83 68 50 71S49 124 99 102" />
        <path d="M206 75 Q263 83 268 39" />
      </g>
      <g fill="#9674f8">
        <path d="M64 28q1 10 10 10-9 1-10 11-1-10-11-11 10 0 11-10M238 88q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9" />
        <circle cx="89" cy="17" r="2.4" />
        <circle cx="247" cy="55" r="3" />
      </g>
      <path d="M254 22l29-7-13 25-4-11-12-7z" fill="#baaaff" />
      <path d="M266 29l17-14-19 11-1 9z" fill="#7953eb" />
      <g filter="url(#lift)">
        <path
          d="M83 124 73 58Q72 48 82 47l38-3q6 0 12 7l5 5 65-5q10 0 11 10l6 61z"
          fill="url(#back)"
        />
        <g transform="rotate(12 159 70)">
          <rect
            x="125"
            y="16"
            width="80"
            height="104"
            rx="8"
            fill="#e7e2ff"
            stroke="#b9a7ff"
          />
        </g>
        <g transform="rotate(-8 145 68)">
          <path
            d="M103 112V20q0-9 9-9h53l25 25v76z"
            fill="white"
            stroke="#c5b6fb"
            strokeWidth="1.5"
          />
          <path d="M165 11v18q0 7 7 7h18" fill="#dbd2ff" />
          <path
            stroke="#cfc8ed"
            strokeWidth="4"
            strokeLinecap="round"
            d="M119 34h27m-27 11h52m-52 11h46m-46 11h53"
          />
          <rect x="90" y="41" width="49" height="26" rx="6" fill="#fa596a" />
          <text
            x="114"
            y="59"
            fill="white"
            fontFamily="Arial"
            fontWeight="bold"
            fontSize="15"
            textAnchor="middle"
          >
            PDF
          </text>
        </g>
        <path
          d="M79 90Q77 80 88 80h47q5 0 10-5l7-6q4-3 10-3h54q10 0 8 11l-10 52q-2 9-11 9H96q-10 0-11-10Z"
          fill="url(#front)"
          stroke="#7956ec"
          strokeWidth="1.2"
        />
        <path
          d="M81 85q2-4 8-4h46q5 0 11-5l7-6q4-3 10-3h52q5 0 7 3"
          fill="none"
          stroke="#c2afff"
          strokeWidth="2"
        />
        <path
          d="M151 119V92m-10 10 10-10 10 10"
          fill="none"
          stroke="#fff"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
export function Home({
  open,
  blank,
  camera,
  combine,
  children,
}: {
  open: () => void;
  blank: () => void;
  camera: () => void;
  combine: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="home">
      <div className="welcome">
        <div
          className="dropbox"
          onClick={(e) => {
            if (!(e.target as HTMLElement).closest("button")) open();
          }}
        >
          <Illustration />
          <h1>
            <span className="desktopPrompt">Drop a PDF here</span>
            <span className="phonePrompt">Open a document</span>
          </h1>
          <div className="subline">
            Open a document to edit, sign, or organize pages.
          </div>
          <button
            title="Open PDF"
            aria-label="Open PDF"
            className="primary browse"
            onClick={open}
          >
            <FolderOpen />
            Open PDF<kbd>Ctrl O</kbd>
          </button>
          <div className="types">
            Supports PDF, images, Word, Excel, and PowerPoint
          </div>
        </div>
        <div className="quick">
          {[
            [FilePlus2, "New blank PDF", "Start from scratch", blank],
            [ScanLine, "Scan document", "Camera or photos", camera],
            [Files, "Merge PDFs", "Combine files", combine],
          ].map(([Icon, label, info, fn], i) => {
            const Glyph = Icon as typeof Files;
            return (
              <button
                key={i}
                aria-label={String(label)}
                className={"q" + i}
                title={i === 1 ? "Camera" : String(label)}
                onClick={fn as () => void}
              >
                <span className="glyph">
                  <Glyph />
                </span>
                <span>
                  <b>{String(label)}</b>
                  <em>{String(info)}</em>
                </span>
                <ArrowUpRight />
              </button>
            );
          })}
        </div>
        {children}
        <div className="privacy">
          <ShieldCheck />
          Your files stay on this device when running Folio locally.
        </div>
      </div>
    </div>
  );
}
const commandIcons: Record<string, LucideIcon> = {
  "Open PDF": FolderOpen,
  "New blank PDF": FilePlus2,
  Camera,
  "Toggle theme": Moon,
  Search,
  OCR: ScanText,
  Merge: Combine,
  Split: Scissors,
  Organize: LayoutGrid,
  Crop,
  Convert: Repeat2,
  Compress: Minimize2,
  Scan: ScanLine,
  Filters: SlidersHorizontal,
  Protect: Shield,
  Export: FileDown,
  "Rename document": Pencil,
  "Duplicate document": Copy,
  "New document tab": Plus,
  "Download PDF": Download,
  Sign: PenTool,
  Text: Type,
  Image: ImagePlus,
  Highlight: Highlighter,
  "Properties and layers": Layers,
  Fullscreen: Maximize,
  Undo: Undo2,
  Redo: Redo2,
  "Merge PDFs": Files,
};
export type Action = { name: string; run: () => void; hint?: string };
export function Commands({
  actions,
  close,
  recent,
}: {
  actions: Action[];
  close: () => void;
  recent: string[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [term, Q] = useState(""),
    [stars, Starred] = useState<string[]>([]);
  useEffect(() => {
    const dialog = ref.current!;
    if (matchMedia("(pointer:coarse)").matches)
      dialog.querySelector(".mobileToolTitle")?.setAttribute("autofocus", "");
    dialog.showModal();
    if (!matchMedia("(pointer:coarse)").matches)
      dialog.querySelector("input")?.focus();
    try {
      Starred(JSON.parse(localStorage.getItem("folio-stars") || "[]"));
    } catch {}
  }, []);
  function toggle(v: string) {
    const next = stars.includes(v)
      ? stars.filter((a) => a !== v)
      : [...stars, v];
    Starred(next);
    try {
      localStorage.setItem("folio-stars", JSON.stringify(next));
    } catch {}
  }
  const rows = actions.filter((a) =>
    (a.name + " " + (a.hint || ""))
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  const rank = (name: string) =>
    stars.includes(name) ? 0 : recent.includes(name) ? 1 : 2;
  rows.sort((a, b) => rank(a.name) - rank(b.name));
  function choose(a: Action) {
    ref.current?.close();
    close();
    a.run();
  }
  return (
    <dialog
      className="bench palette"
      aria-label="Find a tool"
      ref={ref}
      onCancel={close}
    >
      <div className="mobileToolTitle" tabIndex={-1}>
        Tools
      </div>
      <div className="finder">
        <Search />
        <input
          placeholder="Find a tool or action"
          aria-label="Find a tool or action"
          value={term}
          onChange={(e) => Q(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && rows[0]) {
              e.preventDefault();
              e.stopPropagation();
              choose(rows[0]);
            }
            if (e.key === "ArrowDown")
              ref.current
                ?.querySelector<HTMLButtonElement>(".command button")
                ?.focus();
          }}
        />
        <button aria-label="Close tools" onClick={close}>
          <X />
        </button>
      </div>
      <div
        className="results"
        onKeyDown={(e) => {
          if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
          e.preventDefault();
          const els = Array.from(
            e.currentTarget.querySelectorAll<HTMLButtonElement>(
              ".command button:first-child",
            ),
          );
          els[
            (els.indexOf(e.target as HTMLButtonElement) +
              (e.key === "ArrowDown" ? 1 : -1) +
              els.length) %
              els.length
          ]?.focus();
        }}
      >
        {!rows.length && <p>No matching tools. Try a shorter name.</p>}
        {rows.map((a, i) => {
          const Icon = commandIcons[a.name] || Command;
          return (
            <div className="commandRow" key={a.name}>
              {(!i || rank(rows[i - 1].name) !== rank(a.name)) && (
                <h3>
                  {
                    ["Favorites", "Recently used", "Tools & actions"][
                      rank(a.name)
                    ]
                  }
                </h3>
              )}
              <div className="command">
                <button onClick={() => choose(a)}>
                  <Icon className="commandIcon" />
                  {a.name}
                  <span
                    className={
                      a.hint?.startsWith("Ctrl ") ? "keyHint" : undefined
                    }
                  >
                    {a.hint}
                  </span>
                </button>
                <button
                  title={"Favorite " + a.name}
                  aria-pressed={stars.includes(a.name)}
                  onClick={() => toggle(a.name)}
                >
                  <Star
                    fill={stars.includes(a.name) ? "currentColor" : "none"}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="keyhelp">
        <Keyboard />↑ ↓ Navigate · Enter to select · Esc to close
      </div>
    </dialog>
  );
}
