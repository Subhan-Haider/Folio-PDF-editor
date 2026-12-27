import { useRef, useState, useEffect } from "react";
import { signed } from "./art";
import { PenLine, Type, Upload, X, Eraser } from "lucide-react";
export function Composer({
  kind,
  value,
  close,
  submit,
}: {
  kind: string;
  value: string;
  close: () => void;
  submit: (v: string) => Promise<void>;
}) {
  const sig = signed(kind),
    [mode, M] = useState(
      kind === "Freehand" || (sig && !value)
        ? "Draw"
        : value.startsWith("data:image/")
          ? "Upload"
          : "Type",
    ),
    [text, T] = useState(value.startsWith("data:image/") ? "" : value),
    [pic, P] = useState(value.startsWith("data:image/") ? value : ""),
    [error, E] = useState(""),
    pad = useRef<HTMLCanvasElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    [ink, I] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
    if (kind === "Freehand" && value) {
      const img = new Image();
      img.onload = () => {
        if (!pad.current) return;
        const k = Math.min(1, 1200 / img.width, 420 / img.height);
        pad.current
          .getContext("2d")!
          .drawImage(
            img,
            (1200 - img.width * k) / 2,
            (420 - img.height * k) / 2,
            img.width * k,
            img.height * k,
          );
        I(true);
      };
      img.src = value;
    }
  }, []);
  function draw(e: React.PointerEvent<HTMLCanvasElement>, start: boolean) {
    const c = e.currentTarget,
      r = c.getBoundingClientRect(),
      ctx = c.getContext("2d")!,
      x = ((e.clientX - r.left) * c.width) / r.width,
      y = ((e.clientY - r.top) * c.height) / r.height;
    if (start) {
      c.setPointerCapture(e.pointerId);
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else if (c.hasPointerCapture(e.pointerId)) {
      ctx.lineWidth = 6;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.lineTo(x, y);
      ctx.stroke();
      I(true);
    }
  }
  function trim() {
    const c = pad.current!,
      ctx = c.getContext("2d")!,
      data = ctx.getImageData(0, 0, c.width, c.height).data;
    let l = c.width,
      t = c.height,
      r = 0,
      b = 0;
    for (let i = 3; i < data.length; i += 4)
      if (data[i]) {
        const x = (i >> 2) % c.width,
          y = Math.floor((i >> 2) / c.width);
        l = Math.min(l, x);
        t = Math.min(t, y);
        r = Math.max(r, x);
        b = Math.max(b, y);
      }
    const crop = document.createElement("canvas");
    crop.width = r - l + 15;
    crop.height = b - t + 15;
    crop.getContext("2d")!.drawImage(c, 7 - l, 7 - t);
    return crop.toDataURL();
  }
  return (
    <dialog
      aria-label={kind}
      className="composer"
      ref={dialog}
      onCancel={close}
    >
      <h2>
        {sig && <PenLine />}
        {kind}
        <button aria-label="Close dialog" onClick={close}>
          <X />
        </button>
      </h2>
      {sig && kind !== "Freehand" && (
        <div className="modeBar">
          {["Draw", "Type", "Upload"].map((v) => (
            <button
              key={v}
              aria-pressed={mode === v}
              className={mode === v ? "active" : ""}
              onClick={() => M(v)}
            >
              {v === "Draw" ? (
                <PenLine />
              ) : v === "Type" ? (
                <Type />
              ) : (
                <Upload />
              )}
              {v}
            </button>
          ))}
        </div>
      )}
      <div
        hidden={mode !== "Draw"}
        className={sig && kind !== "Freehand" ? "signPad" : ""}
      >
        <canvas
          width={1200}
          height={420}
          ref={pad}
          onPointerDown={(e) => draw(e, true)}
          onPointerMove={(e) => draw(e, false)}
        />
        <button
          onClick={() => {
            pad.current!.getContext("2d")!.clearRect(0, 0, 1200, 420);
            I(false);
          }}
        >
          <Eraser /> Clear
        </button>
      </div>
      {mode === "Type" && (
        <textarea
          aria-label={kind}
          autoFocus
          value={text}
          onChange={(e) => T(e.target.value)}
          placeholder={
            kind === "QR code" ? "URL or text" : "Enter " + kind.toLowerCase()
          }
          style={sig ? { font: 'italic 30px "Segoe Script",cursive' } : {}}
        />
      )}
      {mode === "Upload" && (
        <>
          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                const reader = new FileReader();
                reader.onload = () => P(String(reader.result));
                reader.readAsDataURL(f);
              }
            }}
          />
          {pic && (
            <img
              className="max-h-36 bg-white"
              src={pic}
              alt="Signature preview"
            />
          )}
        </>
      )}
      {error && <p>{error}</p>}
      <div className="flex justify-end gap-2 mt-4 composerActions">
        <button onClick={close}>Cancel</button>
        <button
          className="primary"
          disabled={
            mode === "Draw" ? !ink : mode === "Upload" ? !pic : !text.trim()
          }
          onClick={async () => {
            try {
              await submit(
                mode === "Draw" ? trim() : mode === "Upload" ? pic : text,
              );
              close();
            } catch {
              E(
                "Unable to create object. Check the image or shorten the text.",
              );
            }
          }}
        >
          {value ? "Save changes" : "Insert " + kind.toLowerCase()}
        </button>
      </div>
    </dialog>
  );
}
