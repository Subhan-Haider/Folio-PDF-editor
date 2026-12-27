import { useId, useState } from "react";
import { Pipette, Copy } from "lucide-react";
import "./color-picker.css";

type Dropper = new () => { open(): Promise<{ sRGBHex: string }> };
const valid = /^#[0-9a-f]{6}$/i;

export function ColorPicker({ value, disabled, apply }: {
  value?: string;
  disabled?: boolean;
  apply?: (hex: string) => Promise<void>;
}) {
  const id = useId();
  const [hex, setHex] = useState(value || "#255fe8");
  const [recent, setRecent] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [supported, setSupported] = useState(false);

  function prepare() {
    setSupported("EyeDropper" in window);
    setMessage("");
    try {
      const colors = (sessionStorage.getItem("folio.colors") || "").split(",").filter(c => valid.test(c));
      setRecent(colors);
      setHex(value || colors[0] || hex);
    } catch { setHex(value || hex); }
  }
  async function choose(color: string) {
    setHex(color);
    if (!valid.test(color)) return;
    const next = [color.toLowerCase(), ...recent.filter(c => c !== color.toLowerCase())].slice(0, 6);
    setRecent(next);
    try { sessionStorage.setItem("folio.colors", next.join(",")); } catch {}
    setMessage("");
    if (!apply) return;
    setBusy(true);
    try { await apply(color); }
    catch { setMessage("Could not apply this color."); }
    finally { setBusy(false); }
  }
  async function sample() {
    const panel = document.getElementById(id);
    panel?.hidePopover();
    try {
      const EyeDropper = (window as Window & { EyeDropper?: Dropper }).EyeDropper;
      if (!EyeDropper) return;
      const result = await new EyeDropper().open();
      await choose(result.sRGBHex);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setMessage("Sampling unavailable. Choose a color below.");
    } finally {
      if (panel?.isConnected) panel.showPopover();
    }
  }
  return <>
    <button type="button" className="outlineBtn" title="Pick or sample color" aria-label="Pick or sample color"
      popoverTarget={id} disabled={disabled} onClick={prepare}>
      <Pipette size={17} />
      <i style={{ background: value || hex, width: 16, height: 16, borderRadius: 5, border: "1px solid #8886" }} />
    </button>
    <div id={id} popover="auto" className="folioColors" onKeyDown={e => e.stopPropagation()}>
      <strong>Color</strong>
      <div className="colorRow">
        <input type="color" aria-label="Object color" disabled={busy} value={valid.test(hex) ? hex : "#000000"}
          onChange={e => void choose(e.target.value)} />
        <input aria-label="Hex color" value={hex} maxLength={7} disabled={busy}
          onChange={e => void choose(e.target.value)} />
        <button type="button" title="Copy hex code" aria-label="Copy hex code" disabled={!valid.test(hex)}
          onClick={async () => {
            try { await navigator.clipboard.writeText(hex); setMessage("Copied " + hex); }
            catch { setMessage("Select the hex code to copy it."); }
          }}><Copy size={16} /></button>
      </div>
      {supported ? <button type="button" className="outlineBtn" disabled={busy} onClick={sample}>
        <Pipette size={16} /> Sample from screen
      </button> : <small>Screen sampling requires a compatible desktop browser.</small>}
      {!!recent.length && <><small>Recent colors</small><div className="colorRow">
        {recent.map(c => <button type="button" key={c} title={c} aria-label={"Use " + c}
          disabled={busy} style={{ background: c }} onClick={() => void choose(c)} />)}
      </div></>}
      {!apply && <small>Copy a color or reuse it on an editable PDF object. Form entries keep their original styling.</small>}
      {message && <small role="status">{message}</small>}
    </div>
  </>;
}
