import { useState } from "react";
import { Star, Pencil, Users, Clock, Plus, Trash2, Crown, Package, Layers } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useDerived } from "../store/derived";
import { PageHeader, MatchRow, StatTile, resultOf } from "../ui/parts";
import { GameCover, Stamp, SectionTitle, Avatar, ConfirmButton, EmptyState, Bar } from "../ui/ui";
import { gameStats, gameLeaderboard, byDateDesc } from "../lib/stats";
import { MILESTONES } from "../lib/achievements";
import { fmtDate, fmtDayMonth, fmtMinutes } from "../lib/dates";
import { cls } from "../lib/util";
import type { Match } from "../lib/types";

const STATUS: Record<string, string> = { tenho: "Na estante", emprestado: "Emprestado", vendido: "Vendido", joguei: "Já joguei (não tenho)" };
const PER_PAGE = 16;

export function GameScreen({ id }: { id: string }) {
  const open = useStore((x) => x.open);
  const s = useStore((x) => x.s);
  const d = useDerived();
  const game = d.gameById.get(id);
  const all = d.byGame.get(id) ?? [];
  const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
  const [page, setPage] = useState(pages - 1);

  if (!game) return <><PageHeader title="Jogo" back={() => history.back()} /><EmptyState title="Jogo não encontrado" text="Ele pode ter sido excluído." /></>;
  const gs = gameStats(game, s.matches);
  const board = gameLeaderboard(all, s.players);
  const owner = game.ownerId ? d.playerById.get(game.ownerId) : null;
  const cur = Math.min(page, pages - 1);
  const slots = all.slice(cur * PER_PAGE, cur * PER_PAGE + PER_PAGE);

  return (
    <div>
      <PageHeader detail back={() => (history.length > 1 ? history.back() : (location.hash = "#/colecao"))} eyebrow="Passaporte" title={game.name}
        actions={<>
          <button className={cls("btn btn-ghost !px-2.5", game.favorite && "text-gold-ink")} onClick={() => actions.toggleFavorite(game.id)} aria-label="Favorito"><Star size={22} fill={game.favorite ? "currentColor" : "none"} /></button>
          <button className="btn btn-ghost !px-2.5" onClick={() => open({ kind: "gameForm", id: game.id })} aria-label="Editar"><Pencil size={20} /></button>
        </>} />

      <div className="grid lg:grid-cols-[260px_1fr] gap-5">
        <div>
          <GameCover game={game} size="lg" label={false} className="w-full aspect-[16/9] lg:aspect-square rounded-2xl pixel-box" />
          <div className="flex flex-wrap gap-2 mt-3">
            {game.minPlayers > 0 && <span className="chip"><Users size={15} /> {game.minPlayers === game.maxPlayers ? game.minPlayers : `${game.minPlayers}–${game.maxPlayers}`}</span>}
            <span className="chip"><Clock size={15} /> ~{fmtMinutes(game.duration)}</span>
            <span className="chip">{STATUS[game.status]}</span>
            {game.categories.map((c) => <span key={c} className="chip text-muted">{c}</span>)}
          </div>
          {(game.publisher || game.year || owner) && (
            <p className="text-sm text-muted mt-3">{[game.publisher, game.year].filter(Boolean).join(" · ")}{owner && <> {game.publisher || game.year ? "·" : ""} Dono: <b className="text-ink">{owner.name}</b></>}</p>
          )}
          {game.notes && <p className="text-sm mt-2">{game.notes}</p>}
          <button className="btn btn-stamp w-full mt-4" onClick={() => open({ kind: "wizard", gameId: game.id })}><Plus size={18} /> Registrar partida</button>
        </div>

        {/* a página com os carimbos, como no passaporte impresso */}
        <div className="card p-4 md:p-5 relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <div className="eyebrow">Carimbos</div>
              <div className="display text-3xl text-navy-ink num whitespace-nowrap">{all.length} {all.length === 1 ? "partida" : "partidas"}</div>
            </div>
            {(() => {
              const next = MILESTONES.find((n) => n > all.length);
              const got = MILESTONES.filter((n) => n <= all.length).length;
              return (
                <div className="text-right text-sm">
                  <div className="flex justify-end gap-1 mb-1" aria-hidden="true">{MILESTONES.map((n) => <span key={n} className={cls("w-2 h-2 rounded-full", all.length >= n ? "bg-gold" : "bg-line")} />)}</div>
                  <div className="text-muted">{next ? <>Próximo marco: <b className="text-ink num">{next}</b> <span className="num">(faltam {next - all.length})</span></> : `Todos os ${got} marcos`}</div>
                </div>
              );
            })()}
          </div>
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {Array.from({ length: PER_PAGE }, (_, i) => {
              const m = slots[i];
              const n = cur * PER_PAGE + i + 1;
              return (
                <div key={i} className={cls("aspect-square rounded-xl flex items-center justify-center", m ? "" : "bg-paper-2/70 border border-dashed border-line")}>
                  {m ? <SlotStamp m={m} n={n} /> : <span className="text-faint text-xs num">{n}</span>}
                </div>
              );
            })}
          </div>
          {pages > 1 && (
            <div className="flex justify-center gap-1.5 mt-4">
              {Array.from({ length: pages }, (_, i) => (
                <button key={i} onClick={() => setPage(i)} className={cls("min-w-9 h-9 rounded-full text-sm font-semibold num", i === cur ? "bg-navy text-on" : "bg-paper-2 text-muted")}>{i + 1}</button>
              ))}
            </div>
          )}
          <div className="perforation mt-5" />
          <div className={cls("grid gap-2 mt-4 text-center", gs.bestScore != null ? "grid-cols-3" : "grid-cols-2")}>
            <div><div className="display text-3xl num">{gs.wins}</div><div className="eyebrow">suas vitórias</div></div>
            <div><div className="display text-3xl num">{gs.total ? `${gs.winRate}%` : "—"}</div><div className="eyebrow">de vitórias</div></div>
            {gs.bestScore != null && <div><div className="display text-3xl num">{gs.bestScore}</div><div className="eyebrow">sua maior pontuação</div></div>}
          </div>
        </div>
      </div>

      {board.length > 0 && (
        <>
          <SectionTitle>Quem manda neste jogo</SectionTitle>
          <div className="card divide-y divide-line">
            {board.map((r, i) => (
              <a key={r.player!.id} href={`#/jogador/${r.player!.id}`} className="flex items-center gap-3 px-4 py-3">
                <span className="w-6 text-center display text-xl text-muted num">{i + 1}</span>
                <Avatar player={r.player} size={34} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate flex items-center gap-1.5">{r.player!.name}{i === 0 && r.wins > 0 && <Crown size={15} className="text-gold-ink" />}</div>
                  <div className="mt-1 max-w-48"><Bar value={r.rate} tone={i === 0 ? "gold" : "navy"} /></div>
                </div>
                <div className="text-right num"><div className="font-bold">{r.wins}</div><div className="text-xs text-muted">de {r.total}</div></div>
              </a>
            ))}
          </div>
        </>
      )}

      {(game.modes.length > 0 || game.expansions.length > 0) && (
        <div className="grid sm:grid-cols-2 gap-3 mt-7">
          {game.modes.length > 0 && <ListCard icon={<Layers size={16} />} title="Modos" items={game.modes.map((m) => ({ id: m.id, name: m.name, n: all.filter((x) => x.modeId === m.id).length }))} />}
          {game.expansions.length > 0 && <ListCard icon={<Package size={16} />} title="Expansões" items={game.expansions.map((e) => ({ id: e.id, name: e.name, n: all.filter((x) => x.expansionIds.includes(e.id)).length }))} />}
        </div>
      )}

      <SectionTitle>Histórico</SectionTitle>
      {all.length ? (
        <div className="card overflow-hidden divide-y divide-line">{all.slice().sort(byDateDesc).map((m) => <MatchRow key={m.id} m={m} showGame={false} />)}</div>
      ) : <p className="text-muted">Nenhuma partida ainda. O primeiro carimbo está esperando.</p>}

      {gs.total > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-7">
          <StatTile label="Primeira vez" value={<span className="text-[0.66em] font-display tracking-[0.02em]">{fmtDate(gs.firstPlayed)}</span>} />
          <StatTile label="Última vez" value={<span className="text-[0.66em] font-display tracking-[0.02em]">{fmtDate(gs.lastPlayed)}</span>} />
          <StatTile label="Tempo jogado" value={<span className="text-[0.66em] font-display tracking-[0.02em]">{fmtMinutes(gs.minutes)}</span>} />
          <StatTile label="Média de pontos" value={gs.avgScore ?? "—"} />
        </div>
      )}

      <div className="flex justify-center mt-10">
        <ConfirmButton icon={<Trash2 size={17} />} label="Excluir jogo" confirmLabel={all.length ? `Excluir jogo e ${all.length} partida${all.length > 1 ? "s" : ""}` : "Confirmar exclusão"}
          onConfirm={() => { actions.deleteGame(game.id); location.hash = "#/colecao"; }} />
      </div>
    </div>
  );
}

function SlotStamp({ m, n }: { m: Match; n: number }) {
  const open = useStore((x) => x.open);
  const r = resultOf(m);
  const tone = r.tone === "win" ? "win" : r.tone === "loss" ? "loss" : r.tone === "coop" ? "coop" : "neutral";
  return (
    <button onClick={() => open({ kind: "match", id: m.id })} className="w-full h-full flex items-center justify-center active:scale-95 transition-transform" aria-label={`Partida ${n}, ${fmtDate(m.date)}, ${r.label}`}>
      <Stamp fluid top={r.tone === "win" ? "VITÓRIA" : r.tone === "loss" ? "DERROTA" : r.tone === "coop" ? "EM GRUPO" : "PARTIDA"} bottom={fmtDayMonth(m.date)} tone={tone} seed={m.id}
        center={<span className="display num" style={{ fontSize: "28cqw" }}>{n}</span>} />
    </button>
  );
}

function ListCard({ icon, title, items }: { icon: React.ReactNode; title: string; items: { id: string; name: string; n: number }[] }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 eyebrow mb-2">{icon}{title}</div>
      {items.map((x) => <div key={x.id} className="flex justify-between py-1.5 text-[15px]"><span>{x.name}</span><span className="text-muted num">{x.n}×</span></div>)}
    </div>
  );
}
