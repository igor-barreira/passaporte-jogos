import { useId } from "react";
import { AchIconView } from "./icons";
import { RARIDADES, arteDesenho, arteMoldura, temaDe, type Arte, type Familia } from "../lib/carimbos";
import { cls, seedHash } from "../lib/util";

/* Carimbo de conquista montado em camadas (quadro de 100 x 100, igual ao modelo 1024 x 1024):
   moldura = nível · desenho = conquista (raio até 30) · nome e data = texto do app (raio 32 a 41).
   Arte em preto vira tinta na cor do tema; arte "-cor" aparece como foi desenhada. */
export function Carimbo({ fam, nivel, raridade, date, size = 92, animate, locked, moldura, desenho }: {
  fam: Familia; nivel: number; raridade: number; date?: string; size?: number; animate?: boolean; locked?: boolean;
  /** só no Ateliê: testar uma arte antes de entrar no app */
  moldura?: Arte; desenho?: Arte;
}) {
  const uid = useId().replace(/[^\w]/g, "");
  const unico = fam.metas.length === 1;
  const ink = temaDe(fam.tema).cor;
  const frameInk = raridade === 4 ? "#B07A12" : ink; // lendário: moldura dourada
  const f = moldura ?? arteMoldura(fam.tema, nivel, unico), d = desenho ?? arteDesenho(fam.id, nivel);
  const rot = (seedHash(fam.id + nivel) % 11) - 5;
  return (
    <span role="img" aria-label={`Carimbo ${fam.nome}, ${unico ? "único" : `nível ${nivel}`}, ${RARIDADES[raridade].nome}${locked ? ", ainda não conquistado" : ""}`}
      className={cls("relative inline-block shrink-0", animate && "anim-slam")}
      style={{ width: size, height: size, ["--r" as string]: `${rot}deg`, transform: `rotate(${rot}deg)`, ...(locked && { opacity: 0.26, filter: "grayscale(1)" }) }}>
      {animate && <span className="absolute inset-0 rounded-full anim-ink" style={{ border: `3px solid ${frameInk}` }} />}
      {raridade >= 3 && !locked && <span className="absolute inset-[8%] rounded-full" style={{ background: `color-mix(in oklab, ${frameInk} 13%, transparent)` }} />}
      {f ? <Layer art={f} ink={frameInk} inset="0" /> : <FramePlaceholder nivel={unico ? 0 : nivel} ink={frameInk} />}
      {d ? <Layer art={d} ink={ink} inset="20%" /> : <span className="absolute inset-0 flex items-center justify-center" style={{ color: ink }}><AchIconView name={fam.icon} size={size * 0.33} /></span>}
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" aria-hidden="true" style={{ color: frameInk }}>
        <defs><path id={`${uid}t`} d="M 16.5 50 A 33.5 33.5 0 0 1 83.5 50" /><path id={`${uid}b`} d="M 10.5 50 A 39.5 39.5 0 0 0 89.5 50" /></defs>
        <text fontSize="9.4" fontFamily="Bebas Neue" letterSpacing="0.9" fill="currentColor"><textPath href={`#${uid}t`} startOffset="50%" textAnchor="middle">{fam.nome.toUpperCase()}</textPath></text>
        {date && <text fontSize="7.4" fontFamily="Figtree Variable" fontWeight="700" letterSpacing="0.6" fill="currentColor"><textPath href={`#${uid}b`} startOffset="50%" textAnchor="middle">{date.toUpperCase()}</textPath></text>}
      </svg>
    </span>
  );
}

function Layer({ art, ink, inset }: { art: Arte; ink: string; inset: string }) {
  const url = /^(blob|data):/.test(art.src) ? art.src : `${import.meta.env.BASE_URL}${art.src}`;
  if (art.cor) return <img src={url} alt="" className="absolute object-contain" style={{ inset, width: inset === "0" ? "100%" : "60%", height: inset === "0" ? "100%" : "60%" }} />;
  const mask = `url("${url}") center / contain no-repeat`;
  return <span className="absolute" style={{ inset, backgroundColor: ink, WebkitMask: mask, mask }} />;
}

/** Molduras provisórias: I anel simples, II anel duplo com pontos, III serrilhada, única com raios. */
function FramePlaceholder({ nivel, ink }: { nivel: number; ink: string }) {
  const ring = (n: number, r1: number, r2: number, w: number) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2; return <line key={i} x1={50 + Math.cos(a) * r1} y1={50 + Math.sin(a) * r1} x2={50 + Math.cos(a) * r2} y2={50 + Math.sin(a) * r2} strokeWidth={w} />;
  });
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" fill="none" stroke={ink} aria-hidden="true">
      <circle cx="50" cy="50" r="30.5" strokeWidth="1.2" />
      <circle cx="50" cy="50" r="43" strokeWidth={nivel === 1 ? 2.4 : 1.4} />
      {nivel === 2 && <circle cx="50" cy="50" r="46.5" strokeWidth="2.2" />}
      {nivel === 3 && <><circle cx="50" cy="50" r="45.6" strokeWidth="1.4" />{ring(44, 45.6, 49.4, 2.2)}</>}
      {nivel === 0 && ring(24, 45, 49, 1.3)}
    </svg>
  );
}

export function RaridadeTag({ r }: { r: number }) {
  return <span className="inline-block rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white" style={{ background: RARIDADES[r].cor }}>{RARIDADES[r].nome}</span>;
}
