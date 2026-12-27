import type { ReactNode } from "react";
import { Search, ChevronLeft, Trophy, Handshake, User, Images } from "lucide-react";
import { useStore } from "../store/store";
import { useDerived } from "../store/derived";
import type { Match, Game } from "../lib/types";
import { isWinFor, isLossFor, ME, winners } from "../lib/stats";
import { fmtDate, relativeDay } from "../lib/dates";
import { cls } from "../lib/util";
import { Avatar, AvatarStack, GameCover } from "./ui";

/** Cabeçalho de todas as telas. No computador a seta de voltar não empurra o título
    (a barra lateral já leva às seções); em telas de detalhe ela vira "Voltar" acima. */
export function PageHeader({ eyebrow, title, actions, back, detail }: { eyebrow?: ReactNode; title: ReactNode; actions?: ReactNode; back?: () => void; detail?: boolean }) {
  const open = useStore((s) => s.open);
  return (
    <header className="pt-[max(1.25rem,env(safe-area-inset-top))] md:pt-8 pb-4 flex items-end gap-3">
      {back && <button onClick={back} className="btn btn-ghost !px-2 -ml-2 self-center md:hidden" aria-label="Voltar"><ChevronLeft size={26} /></button>}
      <div className="flex-1 min-w-0">
        {back && detail && <button onClick={back} className="hidden md:inline-flex items-center gap-1 -ml-1 mb-0.5 -mt-2 py-2.5 pr-3 text-sm font-semibold text-muted hover:text-ink"><ChevronLeft size={16} /> Voltar</button>}
        {/* linha do rótulo sempre presente: o título fica na mesma altura em todas as telas */}
        <div className="eyebrow mb-1 min-h-[1lh]" aria-hidden={!eyebrow || undefined}>{eyebrow || "\u00a0"}</div>
        <h1 className="display text-[40px] md:text-5xl text-navy-ink min-w-0 break-words">{title}</h1>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {actions}
        <button onClick={() => open({ kind: "search" })} className="btn btn-ghost !px-2.5 md:hidden" aria-label="Buscar"><Search size={22} /></button>
      </div>
    </header>
  );
}

export function resultOf(m: Match): { label: string; tone: "win" | "loss" | "coop" | "neutral" } {
  const mePlays = m.participants.some((p) => p.playerId === ME);
  if (!mePlays) return { label: "Partida", tone: "neutral" };
  if (isWinFor(m)) return { label: m.type === "cooperativo" ? "Vitória do grupo" : "Vitória", tone: m.type === "cooperativo" ? "coop" : "win" };
  if (isLossFor(m)) return { label: m.type === "cooperativo" ? "Derrota do grupo" : "Derrota", tone: "loss" };
  return { label: "Partida", tone: "neutral" };
}

export function ResultBadge({ m }: { m: Match }) {
  const r = resultOf(m);
  const c = { win: "bg-stamp/10 text-stamp", loss: "bg-loss/10 text-loss", coop: "bg-leaf/12 text-leaf", neutral: "bg-paper-2 text-muted" }[r.tone];
  return <span className={cls("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide", c)}>{r.label}</span>;
}

/** Linha de partida usada no Início, Diário, jogo e jogador. */
export function MatchRow({ m, showGame = true }: { m: Match; showGame?: boolean }) {
  const open = useStore((s) => s.open);
  const { gameById, playerById } = useDerived();
  const g = gameById.get(m.gameId);
  const ws = winners(m).map((id) => playerById.get(id)).filter(Boolean);
  const people = m.participants.map((p) => playerById.get(p.playerId));
  return (
    <button onClick={() => open({ kind: "match", id: m.id })} className="w-full text-left flex items-center gap-3 py-3 px-4 hover:bg-paper-2/60 active:bg-paper-2 transition-colors">
      {showGame && g && <GameCover game={g} size="xs" className="w-12 h-12 rounded-xl shrink-0" />}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold truncate">{showGame ? g?.name ?? "Jogo removido" : fmtDate(m.date)}</span>
          {m.photos.length > 0 && <Images size={14} className="text-muted shrink-0" />}
        </div>
        <div className="text-[13px] text-muted truncate flex items-center gap-1.5">
          {m.type === "competitivo" && ws.length > 0 && <><Trophy size={13} className="shrink-0" /> {ws.map((p) => p!.name).join(", ")}</>}
          {m.type === "cooperativo" && <><Handshake size={13} className="shrink-0" /> {m.outcome === "vitoria" ? "Venceram juntos" : "Perderam juntos"}</>}
          {m.type === "solo" && <><User size={13} className="shrink-0" /> Solo · {m.outcome === "vitoria" ? "vitória" : "derrota"}</>}
          <span className="text-faint">·</span> {showGame ? relativeDay(m.date) : `${m.participants.length} jogadores`}
        </div>
      </div>
      <div className="flex flex-col items-end gap-1.5 shrink-0">
        <ResultBadge m={m} />
        <AvatarStack players={people} size={22} max={3} />
      </div>
    </button>
  );
}

/** Cartão do jogo na coleção: capa + nome + carimbos. */
export function GameCard({ game, count, wins, dim }: { game: Game; count: number; wins: number; dim?: boolean }) {
  return (
    <a href={`#/jogo/${encodeURIComponent(game.id)}`} className="group block">
      <div className={cls("relative aspect-square rounded-xl overflow-hidden transition-[transform,filter,opacity] duration-200 group-active:scale-[0.97]", dim ? "border-2 border-dashed border-line [filter:grayscale(0.65)] opacity-70 group-hover:[filter:grayscale(0.2)] group-hover:opacity-95" : "pixel-box")}>
        <GameCover game={game} label={false} className="absolute inset-0 w-full h-full" />
        {count > 0 && (
          <span className="absolute top-2 right-2 rounded-full bg-paper/95 text-navy-ink text-xs font-bold px-2 py-0.5 num shadow">{count}×</span>
        )}
      </div>
      <div className="mt-2 px-0.5">
        <div className="font-semibold text-[15px] leading-tight truncate">{game.name}</div>
        <div className="text-xs text-muted num">{count ? `${wins} vitória${wins === 1 ? "" : "s"} · ${count} partida${count === 1 ? "" : "s"}` : "Ainda não jogado"}</div>
      </div>
    </a>
  );
}

export function StatTile({ label, value, sub, onClick }: { label: string; value: ReactNode; sub?: ReactNode; onClick?: () => void }) {
  const C = onClick ? "button" : "div";
  return (
    <C onClick={onClick} className={cls("card p-3 sm:p-4 text-left min-w-0 [container-type:inline-size]", onClick && "active:scale-[0.98] transition-transform")}>
      {/* tamanho pelo espaço da caixinha: em 3 colunas no celular estreito o número e o rótulo não estouram;
          números curtos ("1", "12") podem ficar maiores que os longos ("100%") */}
      <div className="display text-navy-ink num" style={{ fontSize: `min(38px, ${typeof value === "string" || typeof value === "number" ? (String(value).length <= 2 ? 55 : String(value).length === 3 ? 42 : 34) : 34}cqw)` }}>{value}</div>
      <div className="eyebrow mt-0.5 [overflow-wrap:anywhere]" style={{ fontSize: "min(9px, 11cqw)" }}>{label}</div>
      {sub && <div className="text-xs text-muted mt-1">{sub}</div>}
    </C>
  );
}

export function PlayerChip({ id, size = 22 }: { id: string; size?: number }) {
  const { playerById } = useDerived();
  const p = playerById.get(id);
  return <span className="inline-flex items-center gap-1.5"><Avatar player={p} size={size} /> {p?.name ?? "?"}</span>;
}
