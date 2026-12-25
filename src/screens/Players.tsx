import { plural } from "../lib/util";
import { useMemo, useState } from "react";
import { Plus, Pencil, ChevronRight, RotateCcw, Handshake } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useDerived } from "../store/derived";
import { PageHeader, MatchRow, StatTile } from "../ui/parts";
import { Avatar, EmptyState, SectionTitle, Bar, GameCover } from "../ui/ui";
import { headToHead, playerRecord, opponentCounts, ME, isWinFor } from "../lib/stats";
import { relativeDay } from "../lib/dates";
import { LinkConta } from "./Conta";

export function PlayersScreen() {
  const s = useStore((x) => x.s);
  const open = useStore((x) => x.open);
  const d = useDerived();
  const [showArchived, setShowArchived] = useState(false);
  const counts = opponentCounts(s.matches);
  const list = d.others.slice().sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0) || a.name.localeCompare(b.name, "pt-BR"));
  const archived = s.players.filter((p) => p.archived);
  const h2hs = useMemo(() => new Map(d.others.map((p) => [p.id, headToHead(p.id, s.matches, d.gameById)])), [s, d]);
  return (
    <div>
      <PageHeader back={() => history.back()} eyebrow={`${list.length} pessoas`} title="Jogadores"
        actions={<button className="btn btn-stamp !px-3" onClick={() => open({ kind: "playerForm" })}><Plus size={18} /><span className="hidden sm:inline">Jogador</span></button>} />
      {!list.length ? <EmptyState title="Ninguém por aqui" text="Cadastre as pessoas com quem você joga para ver rivalidades e quem ganha mais." action={<button className="btn btn-primary" onClick={() => open({ kind: "playerForm" })}><Plus size={18} /> Adicionar jogador</button>} /> : (
        <div className="card divide-y divide-line">
          {list.map((p) => {
            const h = h2hs.get(p.id)!;
            return (
              <a key={p.id} href={`#/jogador/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-paper-2/50">
                <Avatar player={p} size={44} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{p.name}{p.usuario && <span className="text-sm font-normal text-muted"> @{p.usuario}</span>}</div>
                  <div className="text-sm text-muted num">{h.total ? `${h.total} partida${h.total > 1 ? "s" : ""} juntos · você ${h.mine} × ${h.theirs}` : "Ainda não jogaram juntos"}</div>
                </div>
                <ChevronRight size={20} className="text-faint" />
              </a>
            );
          })}
        </div>
      )}
      {archived.length > 0 && (
        <div className="mt-6">
          <button className="text-sm text-muted underline" onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Esconder" : "Ver"} jogadores removidos ({archived.length})</button>
          {showArchived && (
            <div className="card divide-y divide-line mt-3">
              {archived.map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Avatar player={p} size={34} /><span className="flex-1 text-muted">{p.name}</span>
                  <button className="btn btn-ghost text-accent" onClick={() => actions.restorePlayer(p.id)}><RotateCcw size={16} /> Restaurar</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PlayerScreen({ id }: { id: string }) {
  const s = useStore((x) => x.s);
  const open = useStore((x) => x.open);
  const d = useDerived();
  const p = d.playerById.get(id);
  if (!p) return <><PageHeader title="Jogador" back={() => history.back()} /><EmptyState title="Jogador não encontrado" /></>;
  if (id === ME) { location.hash = "#/perfil"; return null; }
  const h = headToHead(id, s.matches, d.gameById);
  const rec = playerRecord(id, s.matches);
  const comp = h.mine + h.theirs + h.ties;
  // jogo favorito da pessoa (onde ela mais vence)
  const theirBest = h.games.filter((g) => g.total >= 2).sort((a, b) => b.them / b.total - a.them / a.total)[0];
  return (
    <div>
      <PageHeader detail back={() => history.back()} eyebrow={p.archived ? "Removido da lista" : p.usuario ? `@${p.usuario}` : "Jogador"} title={p.name}
        actions={<button className="btn btn-ghost !px-2.5" onClick={() => open({ kind: "playerForm", id })} aria-label="Editar"><Pencil size={20} /></button>} />

      <LinkConta p={p} />

      {/* placar do confronto */}
      <div className="card p-5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
          <div className="flex flex-col items-center gap-2"><Avatar player={d.me} size={64} /><span className="font-semibold truncate max-w-full">Você</span></div>
          <div className="display text-6xl text-navy-ink num leading-none">{h.mine}<span className="text-faint mx-2">×</span>{h.theirs}</div>
          <div className="flex flex-col items-center gap-2"><Avatar player={p} size={64} /><span className="font-semibold truncate max-w-full">{p.name.split(" ")[0]}</span></div>
        </div>
        {comp > 0 && (
          <div className="flex h-2.5 rounded-full overflow-hidden mt-5 bg-paper-2">
            <div className="bg-stamp" style={{ width: `${(h.mine / comp) * 100}%` }} />
            <div className="bg-line" style={{ width: `${(h.ties / comp) * 100}%` }} />
            <div className="bg-loss" style={{ width: `${(h.theirs / comp) * 100}%` }} />
          </div>
        )}
        <p className="text-sm text-muted text-center mt-3">{h.total ? `${plural(h.total, "partida", "partidas")} juntos${h.coop.length ? ` · ${h.coop.length} em equipe (${h.coop.filter((m) => isWinFor(m)).length} vitórias)` : ""}` : "Vocês ainda não jogaram juntos."}</p>
      </div>

      <div className="eyebrow mt-6 mb-2">{p.name.split(" ")[0]} em todas as partidas</div>
      <div className="grid grid-cols-3 gap-3">
        <StatTile label="partidas" value={rec.total} />
        <StatTile label="vitórias" value={rec.wins} />
        <StatTile label="de vitórias" value={rec.total ? `${rec.winRate}%` : "—"} sub={rec.last ? `jogou ${relativeDay(rec.last)}` : undefined} />
      </div>

      {theirBest && theirBest.them > 0 && (
        <div className="card p-4 mt-3 flex items-center gap-3">
          <GameCover game={theirBest.game!} size="xs" className="w-12 h-12 rounded-xl" />
          <p className="text-sm">O jogo de <b>{p.name.split(" ")[0]}</b> contra você é <b>{theirBest.game!.name}</b>: {theirBest.them} vitória{theirBest.them > 1 ? "s" : ""} em {theirBest.total}.</p>
        </div>
      )}

      {h.games.length > 0 && (
        <>
          <SectionTitle>Por jogo</SectionTitle>
          <div className="card divide-y divide-line">
            {h.games.map((g) => (
              <a key={g.game!.id} href={`#/jogo/${g.game!.id}`} className="flex items-center gap-3 px-4 py-3">
                <GameCover game={g.game!} size="xs" className="w-10 h-10 rounded-lg shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{g.game!.name}</div>
                  <div className="mt-1 max-w-56"><Bar value={g.you} max={g.you + g.them || 1} tone="stamp" /></div>
                </div>
                <div className="text-right text-sm num"><b>{g.you} × {g.them}</b><div className="text-xs text-muted">{plural(g.total, "partida", "partidas")}</div></div>
              </a>
            ))}
          </div>
        </>
      )}

      {h.matches.length > 0 && (
        <>
          <SectionTitle>Partidas juntos</SectionTitle>
          <div className="card overflow-hidden divide-y divide-line">{h.matches.slice(0, 30).map((m) => <MatchRow key={m.id} m={m} />)}</div>
        </>
      )}
      {!h.total && <p className="text-sm text-muted mt-6 flex items-center gap-2"><Handshake size={16} /> Registre uma partida com {p.name.split(" ")[0]} para começar o placar.</p>}
    </div>
  );
}
