import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ZoomIn, ZoomOut, Check } from "lucide-react";
import { Sheet } from "./ui";

/** Recorte quadrado (ou redondo) da foto antes de salvar: arrastar para centralizar, pinça/roda/barra para o zoom. */
export function Cropper({ file, shape, out = 800, onCancel, onDone }: {
  file: Blob; shape: "circle" | "square"; out?: number; onCancel: () => void; onDone: (b: Blob) => void;
}) {
  const [url] = useState(() => URL.createObjectURL(file));
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState(300);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // deslocamento do centro, em px da caixa
  const [busy, setBusy] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);

  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  useEffect(() => {
    const fit = () => setBox(Math.max(220, Math.min(340, innerWidth - 56, innerHeight - 330)));
    fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit);
  }, []);

  // escala base: a foto cobre a caixa inteira
  const base = nat ? box / Math.min(nat.w, nat.h) : 1;
  const dw = nat ? nat.w * base * zoom : box, dh = nat ? nat.h * base * zoom : box;
  const clamp = (p: { x: number; y: number }, z = zoom) => {
    if (!nat) return p;
    const w = nat.w * base * z, h = nat.h * base * z;
    const mx = (w - box) / 2, my = (h - box) / 2;
    return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
  };
  const setZ = (z: number) => { const nz = Math.max(1, Math.min(4, z)); setZoom(nz); setPos((p) => clamp(p, nz)); };

  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
    }
  };
  const move = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      setZ(pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d));
    } else if (pointers.current.size === 1) {
      setPos((p) => clamp({ x: p.x + cur.x - prev.x, y: p.y + cur.y - prev.y }));
    }
  };
  const up = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); if (pointers.current.size < 2) pinch.current = null; };

  const save = async () => {
    if (!nat || !imgRef.current) return;
    setBusy(true);
    const k = 1 / (base * zoom); // px da caixa -> px da foto original
    const sw = box * k;
    const sx = nat.w / 2 - (box / 2 + pos.x) * k;
    const sy = nat.h / 2 - (box / 2 + pos.y) * k;
    const size = Math.min(out, Math.round(sw));
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(imgRef.current, sx, sy, sw, sw, 0, 0, size, size);
    c.toBlob((b) => { setBusy(false); if (b) onDone(b); }, "image/jpeg", 0.86);
  };

  return createPortal(
    <Sheet title="Ajustar foto" onClose={onCancel} footer={
      <div className="flex gap-2">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancelar</button>
        <div className="flex-1" />
        <button type="button" className="btn btn-stamp px-6" disabled={!nat || busy} onClick={save}><Check size={18} /> Usar foto</button>
      </div>
    }>
      <p className="text-sm text-muted mb-3">Arraste para centralizar e use o zoom para enquadrar.</p>
      <div
        className="relative mx-auto overflow-hidden rounded-xl bg-navy-ink touch-none select-none cursor-grab active:cursor-grabbing"
        style={{ width: box, height: box }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={(e) => setZ(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
      >
        <img
          ref={imgRef} src={url} alt="" draggable={false}
          onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          className="absolute max-w-none pointer-events-none"
          style={{ width: dw, height: dh, left: (box - dw) / 2 + pos.x, top: (box - dh) / 2 + pos.y, opacity: nat ? 1 : 0 }}
        />
        {/* máscara: escurece o que fica de fora */}
        <div className={shape === "circle" ? "absolute inset-0 rounded-full pointer-events-none" : "absolute inset-2 rounded-lg pointer-events-none"}
          style={{ boxShadow: "0 0 0 999px rgb(31 38 51 / 0.55)", outline: "2px solid rgb(255 255 255 / 0.85)", outlineOffset: -1 }} />
      </div>
      <div className="flex items-center gap-3 mt-4 mx-auto" style={{ maxWidth: box }}>
        <button type="button" className="btn btn-ghost !min-h-10 !px-2" aria-label="Diminuir zoom" onClick={() => setZ(zoom - 0.25)}><ZoomOut size={18} /></button>
        <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZ(+e.target.value)} className="flex-1 accent-[var(--color-stamp)]" aria-label="Zoom" />
        <button type="button" className="btn btn-ghost !min-h-10 !px-2" aria-label="Aumentar zoom" onClick={() => setZ(zoom + 0.25)}><ZoomIn size={18} /></button>
      </div>
    </Sheet>,
    document.body,
  );
}
