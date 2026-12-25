import { useCloud } from "../cloud/cloud";
import { useState } from "react";
import { MapPin, Clock, Calendar, Share2, RotateCcw, Pencil, Trash2, Layers, Star, X } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useDerived } from "../store/derived";
import { Sheet, Avatar, GameCover, ConfirmButton, usePhoto } from "../ui/ui";
import { ResultBadge, MatchRow } from "../ui/parts";
import { fmtDateLong, fmtMinutes } from "../lib/dates";
import { shareMatchCard } from "../lib/shareCard";
import { winners, ME, byDateAsc } from "../lib/stats";
import type { Participant } from "../lib/types";

/** Medalha pela posição gravada; empate fora do 1º lugar fica sem medalha. */
export function medal(p: Participant, all: Participant[]) {
  const pos = Number(p.position);
  if (!pos) return "";
  if (pos > 1 && all.filter((x) => Number(x.position) === pos).length > 1) return "";
  return pos <= 3 ? `${pos}º` : `${pos}º`;
}

export function MatchDetail({ id }: { id: string }) {
  const s = useStore((x) => x.s);
  const { open, close, showToast } = useStore.getState();
  const d = useDerived();
  const m = s.matches.find((x) => x.id === id);
  const [zoom, setZoom] = useState<string | null>(null);
  if (!m) return <Sheet title="Partida"><p className="text-muted">Essa partida não existe mais.</p></Sheet>;
  const g = d.gameById.get(m.gameId);
  const mode = g?.modes.find((x) => x.id === m.modeId);
  const exps = g?.expansions.filter((e) => m.expansionIds.includes(e.id)) ?? [];
  const n = (d.byGame.get(m.gameId) ?? []).findIndex((x) => x.id === m.id) + 1;
  const parts = m.participants.slice().sort((a, b) => (Number(a.position) || 99) - (Number(b.position) || 99));
  const ws = new Set(winners(m));
  const myUid = useCloud.getState().uid;
  const received = !!m.by && !!m.origemU && m.by !== myUid;
  const shared = !received && !!myUid && m.participants.some((p) => d.playerById.get(p.playerId)?.conta);
  const batch = m.batchId ? s.matches.filter((x) => x.batchId === m.batchId) : [];

  return (
    <Sheet title={g?.name ?? "Partida"} footer={
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <button className="btn btn-primary flex-1" onClick={() => { close(); setTimeout(() => open({ kind: "wizard", replay: m.id }), 50); }}><RotateCcw size={18} /> Jogar de novo</button>
          <button className="btn btn-outline" onClick={() => open({ kind: "matchEdit", id: m.id })}><Pencil size={17} /> Editar</button>
        </div>
        <div className="flex items-center">
          <button className="btn btn-ghost !px-2" onClick={() => shareMatchCard([m], s).catch(() => showToast("Não deu para gerar a imagem", "warn"))}><Share2 size={18} /> Compartilhar</button>
          <div className="flex-1" />
          <ConfirmButton icon={<Trash2 size={17} />} label={received ? "Tirar" : "Excluir"} confirmLabel={received ? "Tirar do meu passaporte" : shared ? "Excluir para todos" : "Excluir partida"} onConfirm={() => { close(); actions.deleteMatches([m.id]); }} />
        </div>
      </div>
    }>
      <div className="flex items-center gap-4">
        {g && <a href={`#/jogo/${g.id}`} onClick={() => close()}><GameCover game={g} size="sm" className="w-20 h-20 rounded-2xl" /></a>}
        <div className="flex-1 min-w-0">
          <ResultBadge m={m} />
          <div className="text-sm text-muted mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            <span className="flex items-center gap-1"><Calendar size={14} /> {fmtDateLong(m.date)}</span>
            {m.location && <span className="flex items-center gap-1"><MapPin size={14} /> {m.location}</span>}
            <span className="flex items-center gap-1"><Clock size={14} /> {fmtMinutes(m.duration || g?.duration)}{!m.duration && " (média)"}</span>
            {mode && <span className="flex items-center gap-1"><Layers size={14} /> {mode.name}</span>}
          </div>
          {n > 0 && <div className="text-xs text-muted mt-1 num">Carimbo nº {n} de {g?.name}{m.byName && m.by !== useCloud.getState().uid ? ` · registrada por ${m.byName}` : ""}</div>}
        </div>
      </div>

      <div className="card divide-y divide-line mt-5">
        {parts.map((p) => {
          const pl = d.playerById.get(p.playerId);
          return (
            <a key={p.playerId} href={p.playerId === ME ? "#/perfil" : `#/jogador/${p.playerId}`} onClick={() => close()} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-7 text-sm font-bold text-muted num">{m.type === "competitivo" ? medal(p, m.participants) : ""}</span>
              <Avatar player={pl} size={36} />
              <span className="flex-1 font-medium truncate">{p.playerId === ME ? "Você" : pl?.name ?? "?"}{p.mvp && <Star size={14} className="inline ml-1 text-gold-ink" fill="currentColor" />}</span>
              {typeof p.score === "number" && <span className="font-semibold num">{p.score} pts</span>}
              {ws.has(p.playerId) && m.type === "competitivo" && <span className="text-xs font-bold uppercase text-stamp">venceu</span>}
            </a>
          );
        })}
      </div>

      {exps.length > 0 && <p className="text-sm mt-3"><span className="text-muted">Expansões:</span> {exps.map((e) => e.name).join(", ")}</p>}
      {m.notes && <p className="mt-4 text-[15px] leading-relaxed whitespace-pre-wrap">{m.notes}</p>}
      {m.photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2 mt-4">{m.photos.map((ph) => <PhotoTile key={ph} id={ph} onClick={() => setZoom(ph)} />)}</div>
      )}
      {batch.length > 1 && (
        <button className="btn btn-soft w-full mt-4" onClick={() => open({ kind: "batch", ids: batch.map((x) => x.id) })}>Faz parte de um lote de {batch.length} partidas</button>
      )}
      {zoom && <Lightbox id={zoom} onClose={() => setZoom(null)} />}
    </Sheet>
  );
}

function PhotoTile({ id, onClick }: { id: string; onClick: () => void }) {
  const url = usePhoto(id);
  return <button onClick={onClick} className="aspect-square rounded-xl overflow-hidden bg-paper-2">{url && <img src={url} alt="" className="w-full h-full object-cover" />}</button>;
}
function Lightbox({ id, onClose }: { id: string; onClose: () => void }) {
  const url = usePhoto(id);
  return (
    <div className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center anim-fade" onClick={onClose}>
      {url && <img src={url} alt="" className="max-w-full max-h-full object-contain" />}
      <button className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 btn text-white" aria-label="Fechar"><X size={26} /></button>
    </div>
  );
}

export function BatchDetail({ ids }: { ids: string[] }) {
  const s = useStore((x) => x.s);
  const { close } = useStore.getState();
  const d = useDerived();
  const list = s.matches.filter((m) => ids.includes(m.id)).sort(byDateAsc);
  if (!list.length) return <Sheet title="Lote"><p className="text-muted">Essas partidas não existem mais.</p></Sheet>;
  const g = d.gameById.get(list[0].gameId);
  const wins = new Map<string, number>();
  list.forEach((m) => winners(m).forEach((w) => wins.set(w, (wins.get(w) || 0) + 1)));
  return (
    <Sheet title={`${g?.name ?? "Jogo"} · ${list.length} partidas`} footer={
      <div className="flex justify-end"><ConfirmButton icon={<Trash2 size={18} />} label="Excluir o lote" confirmLabel={`Excluir ${list.length} partidas`} onConfirm={() => { close(); actions.deleteMatches(list.map((m) => m.id)); }} /></div>
    }>
      <div className="flex flex-wrap gap-2 mb-4">
        {[...wins.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => (
          <span key={id} className="chip"><Avatar player={d.playerById.get(id)} size={22} /> {d.playerById.get(id)?.name} <b className="num">{n}</b></span>
        ))}
      </div>
      <div className="card overflow-hidden divide-y divide-line">{list.map((m) => <MatchRow key={m.id} m={m} showGame={false} />)}</div>
    </Sheet>
  );
}
