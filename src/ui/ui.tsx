import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { builtinCover } from "../lib/covers";
import { Cropper } from "./Cropper";
import { X, Camera, Plus, Minus, ImagePlus, Loader2 } from "lucide-react";
import { onPhotosChange, photosVersion, photoUrl, compressImage, putPhoto } from "../lib/db";
import { toneFor, initials, cls, seedHash } from "../lib/util";
import { useStore } from "../store/store";
import { THEMES } from "../lib/theme";
import type { Game, Player } from "../lib/types";

/* ------------------------------ fotos ------------------------------ */

export function usePhoto(id?: string | null) {
  useSyncExternalStore(onPhotosChange, photosVersion);
  return photoUrl(id);
}

/** Foto da pessoa, com borda fina na cor que ela escolheu. halo = contorno claro por fora, para a borda
 *  aparecer quando o fundo é da mesma cor (cartão do Início). */
export function Avatar({ player, size = 36, ring, halo }: { player?: Pick<Player, "name" | "photo" | "color"> | null; size?: number; ring?: boolean; halo?: boolean }) {
  const url = usePhoto(player?.photo);
  const t = toneFor(player?.name || "?");
  const theme = player?.color ? THEMES[player.color] : null;
  const style = {
    width: size, height: size, fontSize: size * 0.38,
    ...(theme && { border: `${size >= 60 ? 3 : size >= 30 ? 2 : 1.5}px solid ${theme.mark ?? theme.fill}` }),
    ...(theme && halo && { boxShadow: "0 0 0 2px var(--color-card)" }),
  };
  return url ? (
    <img src={url} alt="" className={cls("rounded-full object-cover shrink-0", ring && "ring-2 ring-card")} style={style} />
  ) : (
    <span className={cls("rounded-full inline-flex items-center justify-center shrink-0 font-semibold", ring && "ring-2 ring-card")} style={{ ...style, background: t.bg, color: t.fg }}>
      {initials(player?.name || "?")}
    </span>
  );
}

export function AvatarStack({ players, size = 26, max = 4 }: { players: (Player | undefined)[]; size?: number; max?: number }) {
  const list = players.filter(Boolean) as Player[];
  return (
    <span className="inline-flex items-center">
      {list.slice(0, max).map((p, i) => <span key={p.id} style={{ marginLeft: i ? -size * 0.3 : 0 }}><Avatar player={p} size={size} ring /></span>)}
      {list.length > max && <span className="ml-1 text-xs text-muted num">+{list.length - max}</span>}
    </span>
  );
}

/** Capa do jogo: foto, ou um bloco na cor do brasão com o nome em letras grandes. */
/** Capa do jogo: foto, ou um "visto" com o monograma no tom do jogo. */
export function GameCover({ game, className = "", size = "md", label = true }: { game: Pick<Game, "name" | "cover">; className?: string; size?: "xs" | "sm" | "md" | "lg"; label?: boolean }) {
  const own = usePhoto(game.cover);
  const url = own || builtinCover(game.name);
  const t = toneFor(game.name);
  if (url) {
    const img = <img src={url} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover" />;
    if (!label || size === "xs") return <div className={cls("relative overflow-hidden bg-paper-2", className)}>{img}</div>;
    const fs = size === "sm" ? "text-[15px]" : size === "lg" ? "text-4xl" : "text-2xl";
    return (
      <div className={cls("relative overflow-hidden bg-paper-2 flex items-end p-2.5", className)}>
        {img}
        <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        <span className={cls("display relative text-white break-words hyphens-auto", fs)} lang="pt-BR">{game.name}</span>
      </div>
    );
  }
  if (size === "xs") return (
    <div className={cls("relative overflow-hidden flex items-center justify-center", className)} style={{ background: t.bg, color: t.fg }}>
      <span className="display text-xl leading-none">{initials(game.name)}</span>
    </div>
  );
  const fs = size === "sm" ? "text-[15px]" : size === "lg" ? "text-4xl" : "text-2xl";
  const ring = size === "lg" ? 132 : size === "md" ? 96 : 76;
  return (
    <div className={cls("relative overflow-hidden flex items-end p-2.5", className)} style={{ background: t.bg, color: t.fg }}>
      {/* visto: anel tracejado com o monograma, como um carimbo de entrada */}
      <span className={cls("absolute rounded-full flex items-center justify-center", label ? "-right-3 -top-3 opacity-25" : "left-1/2 top-1/2 -ml-[var(--h)] -mt-[var(--h)] opacity-70")} style={{ width: ring, height: ring, ["--h" as string]: `${ring / 2}px`, border: "2px dashed currentColor", transform: `rotate(${(seedHash(game.name) % 30) - 15}deg)` }}>
        <span className="rounded-full flex items-center justify-center" style={{ width: ring - 16, height: ring - 16, border: "1.5px solid currentColor" }}>
          <span className="display leading-none" style={{ fontSize: ring * 0.36 }}>{initials(game.name)}</span>
        </span>
      </span>
      {label && <span className={cls("display relative break-words hyphens-auto", fs)} lang="pt-BR">{game.name}</span>}
    </div>
  );
}

/* ------------------------------ carimbo ------------------------------ */

export type StampTone = "win" | "loss" | "coop" | "neutral" | "gold";
const STAMP_INK: Record<StampTone, string> = { win: "#B03F28", loss: "#3C5A7F", coop: "#56732F", neutral: "#7A4022", gold: "#C98318" };

/** Carimbo redondo com texto em volta (como num passaporte). */
export function Stamp({ top, bottom, center, tone = "win", size = 84, seed = "", animate, faded, fluid }: {
  top: string; bottom?: string; center: ReactNode; tone?: StampTone; size?: number; seed?: string; animate?: boolean; faded?: boolean; fluid?: boolean;
}) {
  const ink = STAMP_INK[tone];
  const rot = (seedHash(seed || top) % 15) - 7;
  const id = `arc-${seedHash(seed + top + bottom)}-${size}`;
  const dim = fluid ? "100%" : size;
  return (
    <span className={cls("relative inline-block shrink-0", animate && "anim-slam")} style={{ width: dim, height: dim, ["--r" as string]: `${rot}deg`, transform: `rotate(${rot}deg)`, opacity: faded ? 0.28 : 0.92, containerType: "size" }}>
      {animate && <span className="absolute inset-0 rounded-full anim-ink" style={{ border: `3px solid ${ink}` }} />}
      <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ color: ink, display: "block" }}>
        <defs>
          <path id={`${id}-t`} d="M 16 50 A 34 34 0 0 1 84 50" />
          <path id={`${id}-b`} d="M 13 50 A 37 37 0 0 0 87 50" />
          <filter id={`${id}-f`}><feTurbulence baseFrequency="0.8" numOctaves="2" seed={seedHash(seed) % 50} /><feDisplacementMap in="SourceGraphic" scale="2.2" /></filter>
        </defs>
        <g filter={`url(#${id}-f)`}>
          <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="50" cy="50" r="31" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <text fontSize="10.5" fontFamily="Bebas Neue" letterSpacing="1.2" fill="currentColor"><textPath href={`#${id}-t`} startOffset="50%" textAnchor="middle">{top}</textPath></text>
          {bottom && <text fontSize="9" fontFamily="Figtree Variable" fontWeight="700" letterSpacing="1" fill="currentColor"><textPath href={`#${id}-b`} startOffset="50%" textAnchor="middle">{bottom}</textPath></text>}
        </g>
      </svg>
      <span className="absolute inset-0 flex items-center justify-center" style={{ color: ink }}>{center}</span>
    </span>
  );
}

/* ------------------------------ janelas ------------------------------ */

const sheetStack: symbol[] = [];

export function Sheet({ title, children, footer, onClose, full, wide }: {
  title?: ReactNode; children: ReactNode; footer?: ReactNode; onClose?: () => void; full?: boolean; wide?: boolean;
}) {
  const close = useStore((s) => s.close);
  const doClose = onClose ?? close;
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(doClose); closeRef.current = doClose;
  useEffect(() => {
    const me = Symbol(); sheetStack.push(me);
    const prev = document.activeElement as HTMLElement | null;
    // foco entra na janela (sem abrir o teclado do celular)
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => {
      if (sheetStack[sheetStack.length - 1] !== me) return; // só a janela de cima responde
      if (e.key === "Escape") { e.preventDefault(); closeRef.current(); return; }
      if (e.key === "Tab" && panel.current) {
        const f = [...panel.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    addEventListener("keydown", k);
    return () => { removeEventListener("keydown", k); sheetStack.splice(sheetStack.indexOf(me), 1); prev?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined}>
      <div className="absolute inset-0 bg-navy-ink/50 backdrop-blur-[2px] anim-fade" onClick={doClose} aria-hidden="true" />
      <div ref={panel} tabIndex={-1} className={cls("outline-none", 
        "relative w-full bg-paper flex flex-col anim-sheet md:anim-pop md:rounded-3xl rounded-t-3xl shadow-2xl",
        "after:content-[''] after:absolute after:top-full after:inset-x-0 after:h-40 after:bg-paper md:after:hidden", // mesma faixa do iPhone (ver a barra de baixo no App)
        wide ? "md:max-w-2xl" : "md:max-w-lg",
        full ? "h-[100dvh] md:h-auto md:max-h-[88dvh] rounded-t-none md:rounded-3xl" : "max-h-[92dvh] md:max-h-[88dvh]",
      )}>
        <div className={cls("flex items-center gap-3 px-5 pb-3 shrink-0", full ? "pt-[max(1rem,env(safe-area-inset-top))]" : "pt-4")}>
          {!full && <span className="absolute left-1/2 top-2 -translate-x-1/2 h-1 w-10 rounded-full bg-line md:hidden" />}
          <h2 id={titleId} className="flex-1 min-w-0 display text-[26px] text-navy-ink truncate pt-1">{title}</h2>
          <button onClick={doClose} className="btn btn-ghost !min-h-11 !min-w-11 !px-2.5 -mr-2" aria-label="Fechar"><X size={22} /></button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && <div className="shrink-0 border-t border-line bg-paper px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:rounded-b-3xl">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cls("block mb-4", className)}>
      <span className="block text-[13px] font-semibold text-ink mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted mt-1">{hint}</span>}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="grid rounded-xl bg-paper-2 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map(([v, l]) => (
        <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
          className={cls("rounded-lg min-h-10 px-2 text-sm font-semibold transition-colors", value === v ? "bg-card text-ink shadow-sm" : "text-muted")}>{l}</button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max = 999 }: { value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-white">
      <button type="button" className="btn btn-ghost !min-h-10 !px-3" onClick={() => onChange(Math.max(min, value - 1))} aria-label="Menos"><Minus size={16} /></button>
      <span className={cls("w-9 text-center font-semibold num", value === 0 && min > 0 && "text-faint")} title={value === 0 && min > 0 ? "Não informado" : undefined}>{value === 0 && min > 0 ? "?" : value}</span>
      <button type="button" className="btn btn-ghost !min-h-10 !px-3" onClick={() => onChange(Math.min(max, value + 1))} aria-label="Mais"><Plus size={16} /></button>
    </div>
  );
}

/** Botão de exclusão em dois toques (sem confirm() do navegador). */
export function ConfirmButton({ label, confirmLabel = "Confirmar", onConfirm, className, icon }: { label: string; confirmLabel?: string; onConfirm: () => void; className?: string; icon?: ReactNode }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3500); return () => clearTimeout(t); }, [armed]);
  return (
    <button type="button" onClick={() => (armed ? onConfirm() : setArmed(true))}
      className={cls("btn", armed ? "bg-stamp text-white" : "btn-ghost text-stamp", className)}>
      {icon}{armed ? confirmLabel : label}
    </button>
  );
}

export function EmptyState({ title, text, action, art = true }: { title: string; text?: string; action?: ReactNode; art?: boolean }) {
  return (
    <div className="flex flex-col items-center text-center py-12 px-6">
      {art && <img src={`${import.meta.env.BASE_URL}crest.webp`} alt="" className="w-24 h-24 object-contain opacity-30 grayscale mb-4" />}
      <div className="display text-2xl text-navy-ink">{title}</div>
      {text && <p className="text-muted text-sm mt-1 max-w-xs">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ------------------------------ escolher fotos ------------------------------ */

export function PhotoPicker({ photos, onChange, max = 6 }: { photos: string[]; onChange: (ids: string[]) => void; max?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const showToast = useStore((s) => s.showToast);
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const ids = [...photos];
    for (const f of [...files].slice(0, max - photos.length)) {
      try { ids.push(await putPhoto(await compressImage(f))); } catch (e) { showToast((e as Error).message, "warn"); }
    }
    onChange(ids); setBusy(false);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {photos.map((id) => <PhotoThumb key={id} id={id} onRemove={() => onChange(photos.filter((x) => x !== id))} />)}
      {photos.length < max && (
        <button type="button" onClick={() => ref.current?.click()} className="w-20 h-20 rounded-xl border-2 border-dashed border-line text-muted flex flex-col items-center justify-center gap-1 text-xs">
          {busy ? <Loader2 className="animate-spin" size={20} /> : <ImagePlus size={20} />} Foto
        </button>
      )}
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
    </div>
  );
}
function PhotoThumb({ id, onRemove }: { id: string; onRemove: () => void }) {
  const url = usePhoto(id);
  return (
    <span className="relative w-20 h-20">
      {url ? <img src={url} alt="" className="w-20 h-20 rounded-xl object-cover" /> : <span className="block w-20 h-20 rounded-xl bg-paper-2" />}
      <button type="button" onClick={onRemove} className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-ink text-white flex items-center justify-center" aria-label="Remover foto"><X size={14} /></button>
    </span>
  );
}

/** Uma foto só (perfil, capa). */
export function SinglePhoto({ id, onChange, shape = "circle", label = "Foto", size = 96 }: { id?: string | null; onChange: (id: string | null) => void; shape?: "circle" | "square"; label?: string; size?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const url = usePhoto(id);
  const showToast = useStore((s) => s.showToast);
  const r = shape === "circle" ? "rounded-full" : "rounded-2xl";
  const [raw, setRaw] = useState<Blob | null>(null);
  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => ref.current?.click()} className={cls("overflow-hidden border-2 border-dashed border-line bg-white text-muted flex flex-col items-center justify-center shrink-0", r)} style={{ width: size, height: size }}>
        {url ? <img src={url} alt="" className="w-full h-full object-cover" /> : <><Camera size={22} /><span className="text-[11px] mt-1">{label}</span></>}
      </button>
      {id && <button type="button" className="text-sm text-muted underline" onClick={() => onChange(null)}>Remover</button>}
      <input ref={ref} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
        // reduz antes (fotos de celular são enormes) e abre o recorte
        try { setRaw(await compressImage(f, 2000, 0.9)); } catch (err) { showToast((err as Error).message, "warn"); }
      }} />
      {raw && <Cropper file={raw} shape={shape} onCancel={() => setRaw(null)} onDone={async (b) => {
        setRaw(null);
        try { onChange(await putPhoto(b)); } catch (err) { showToast((err as Error).message, "warn"); }
      }} />}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-3 mt-7">
      <h2 className="display text-[26px] text-navy-ink">{children}</h2>
      {action}
    </div>
  );
}

export function Bar({ value, max = 100, tone = "navy" }: { value: number; max?: number; tone?: "navy" | "stamp" | "gold" | "leaf" }) {
  const c = { navy: "bg-mark", stamp: "bg-stamp", gold: "bg-gold", leaf: "bg-leaf" }[tone];
  return <div className="h-2 rounded-full bg-paper-2 overflow-hidden"><div className={cls("h-full rounded-full", c)} style={{ width: `${Math.max(0, Math.min(100, (value / (max || 1)) * 100))}%`, transition: "width .5s var(--ease-out)" }} /></div>;
}
