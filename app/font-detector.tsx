import { useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Sheet } from "./engine";
import { Copy, X } from "lucide-react";

// Sample the strongest contrast against the most common background near the click.
function ink(canvas: HTMLCanvasElement, x: number, y: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const pixels = ctx.getImageData(Math.round(x)-10, Math.round(y)-10, 21, 21).data;
  const counts = new Map<number,number>();
  for (let i=0; i<pixels.length; i+=4) {
    if (!pixels[i+3]) continue;
    const rgb = pixels[i]*65536 + pixels[i+1]*256 + pixels[i+2];
    counts.set(rgb,(counts.get(rgb) || 0)+1);
  }
  const colors = [...counts.keys()];
  if (colors.length < 2) return;
  const bg = colors.reduce((a,b) => counts.get(a)! > counts.get(b)! ? a : b);
  const distance = (n:number) => [0,8,16].reduce((sum,s) =>
    sum + (((n>>s)&255)-((bg>>s)&255))**2,0);
  return "#" + colors.reduce((a,b) => distance(a)>distance(b)?a:b).toString(16).padStart(6,"0");
}

export function FontDetector({doc, sheet, done}: {
  doc: PDFDocumentProxy; sheet: Sheet; done: () => void;
}) {
  const [info,setInfo] = useState("Click text to identify its font");
  const [color,setColor] = useState<string>();
  const [copied,setCopied] = useState(false);
  const seq = useRef(0);
  async function inspect(e: React.MouseEvent<HTMLDivElement>) {
    const id = ++seq.current;
    setCopied(false);
    setColor(undefined);
    const paper = e.currentTarget.parentElement!;
    const canvas = paper.querySelector("canvas")!;
    const rect = canvas.getBoundingClientRect();
    const dx = e.clientX-rect.left-rect.width/2, dy = e.clientY-rect.top-rect.height/2;
    const rad = (sheet.rotation+sheet.angle)*Math.PI/180;
    const scale = sheet.width/canvas.offsetWidth;
    const x = sheet.width/2 + scale*(dx*Math.cos(rad)+dy*Math.sin(rad));
    const y = sheet.height/2 + scale*(dy*Math.cos(rad)-dx*Math.sin(rad));
    const image = document.elementsFromPoint(e.clientX,e.clientY)
      .find(el => paper.contains(el) && el.matches("img[data-id]"));
    const mark = sheet.marks.find(m => m.id===image?.getAttribute("data-id"));
    if (mark && ["Text","Comment"].includes(mark.kind)) {
      const name = (mark.font || "Arial").replace(/ Variable$/,"");
      const size = 22*mark.h/(32*mark.value.split("\n").length+20);
      setInfo([name,mark.bold && "Bold",mark.italic && "Italic","· "+size.toFixed(1)+" pt"].filter(Boolean).join(" "));
      setColor(mark.color);
      return;
    }
    try {
      const page = await doc.getPage(sheet.index);
      const viewport = page.getViewport({scale:1,rotation:0});
      const content = await page.getTextContent();
      if (id!==seq.current) return;
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const [a,b,c,d,tx,ty] = item.transform;
        const [ox,oy] = viewport.convertToViewportPoint(tx,ty);
        const angle = Math.atan2(b,a);
        const along = (x-ox)*Math.cos(angle)-(y-oy)*Math.sin(angle);
        const above = -(x-ox)*Math.sin(angle)-(y-oy)*Math.cos(angle);
        const size = Math.hypot(c,d)*page.userUnit;
        const style = content.styles[item.fontName];
        if (along < -2 || along > item.width*page.userUnit+2 ||
            above < (style.descent || -.25)*size-2 || above > (style.ascent || .9)*size+2) continue;
        const font = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) : null;
        const name = font?.name?.replace(/^[A-Z]{6}\+/,"") || style.fontFamily+" (fallback)";
        setInfo(name+" · "+size.toFixed(1)+" pt");
        setColor(ink(canvas,x*canvas.width/sheet.width,y*canvas.height/sheet.height));
        return;
      }
      setInfo("No PDF text here. Scanned images have no embedded font.");
    } catch { setInfo("Could not inspect this text. Try another line."); }
  }
  return <>
    <div className="absolute inset-0 z-10 cursor-crosshair" onClick={inspect} />
    <div role="status" className="fixed bottom-14 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 shadow-lg">
      {info}
      {color && <button title="Copy color (PDF colors are sampled estimates)" onClick={async()=>{
        try { await navigator.clipboard.writeText(color); setCopied(true); }
        catch { setCopied(false); }
      }}><i style={{background:color,width:16,height:16,borderRadius:4}} />{copied?"Copied":"Sample "+color}<Copy size={14}/></button>}
      <button aria-label="Close font detector" onClick={done}><X size={16}/></button>
    </div>
  </>;
}
