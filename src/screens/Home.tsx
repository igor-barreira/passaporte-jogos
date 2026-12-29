import { useMemo } from "react";
import { plural } from "../lib/util";
import { RotateCcw, Swords, Hourglass, ChevronRight, Plus } from "lucide-react";
import { useStore } from "../store/store";
import { useDerived } from "../store/derived";
import { ContaAviso } from "./Conta";
import { useCloud } from "../cloud/cloud";
import { PageHeader, MatchRow } from "../ui/parts";
import { Avatar, AvatarStack, GameCover, SectionTitle, EmptyState } from "../ui/ui";
import type { Match } from "../lib/types";
import { byDateDesc, opponentCounts, headToHead, winners, ME } from "../lib/stats";
import { relativeDay, daysBetween, todayISO, WEEKDAYS_SHORT, MONTHS } from "../lib/dates";

export function HomeScreen() {
  const s = useStore((x) => x.s);
  const open = useStore((x) => x.open);
  const d = useDerived();
  const usuario = useCloud((c) => (c.phase === "on" ? c.perfil?.usuario : undefined));
  const now = new Date();
  const greeting = now.getHours() < 12 ? "Bom dia" : now.getHours() < 18 ? "Boa tarde" : "Boa noite";
  // contas pesadas só refazem quando os dados mudam
  const { recent, replay, lastOf, opp, rival, h2h, forgotten, groups } = useMemo(() => {
    const recent = s.matches.slice().sort(byDateDesc);

    // jogos recentes para "jogar de novo" (um por jogo)
    const replay: string[] = [];
    for (const m of recent) { if (!replay.includes(m.gameId) && d.gameById.has(m.gameId)) replay.push(m.gameId); if (replay.length === 4) break; }
    const lastOf = (gid: string) => recent.find((m) => m.gameId === gid)!;

    const opp = [...opponentCounts(s.matches).entries()].sort((a, b) => b[1] - a[1])[0];
    const rival = opp && d.playerById.get(opp[0]);
    const h2h = rival ? headToHead(rival.id, s.matches, d.gameById) : null;

    const forgotten = s.games
      .filter((g) => g.status !== "vendido")
      .map((g) => ({ g, last: d.byGame.get(g.id)?.at(-1)?.date ?? null }))
      .filter((x) => !x.last || daysBetween(x.last, todayISO()) > 45)
      .sort((a, b) => (a.last ?? "") < (b.last ?? "") ? -1 : 1)
      .slice(0, 6);
    // mesma partida repetida no mesmo dia vira um grupo
    const groups: Match[][] = [];
    for (const m of recent) {
      const last = groups[groups.length - 1];
      if (last && last[0].gameId === m.gameId && last[0].date === m.date) last.push(m); else groups.push([m]);
      if (groups.length > 6) break;
    }
    return { recent, replay, lastOf, opp, rival, h2h, forgotten, groups };
  }, [s, d]);

  return (
    <div>
      <PageHeader eyebrow={`${WEEKDAYS_SHORT[now.getDay()]}, ${now.getDate()} de ${MONTHS[now.getMonth()]}`} title={`${greeting}, ${d.me.name.split(" ")[0]}`} />

      <div className="mb-4 empty:hidden"><ContaAviso /></div>
      <div className="lg:grid lg:grid-cols-2 lg:gap-8 lg:items-start">
      <div>
      {/* página de identificação do passaporte */}
      <a href="#/perfil" className="block relative overflow-hidden rounded-2xl bg-navy text-tint p-5 md:p-6 pixel-box">
        <img src={`${import.meta.env.BASE_URL}crest.webp`} alt="" className="absolute -right-6 -bottom-8 w-44 h-44 object-contain opacity-[0.12]" />
        <div className="relative flex items-center gap-4">
          <Avatar player={d.me} size={64} halo />
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-[0.18em] text-tint/85">Titular · nível {d.level.index}</div>
            <div className="flex items-baseline gap-2 min-w-0">
              <div className="display text-[34px] leading-none truncate">{d.me.name}</div>
              {usuario && <span className="text-sm font-light opacity-55 truncate min-w-0">@{usuario}</span>}
            </div>
            <div className="text-sm text-tint/80 mt-0.5">{d.level.name}</div>
          </div>
        </div>
        <div className="relative grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-tint/20">
          {[["partidas", d.overall.total], ["vitórias", d.overall.wins], ["jogadas", Math.round(d.overall.minutes / 60)]].map(([l, v]) => (
            <div key={l as string}><div className="display text-[30px] leading-none num">{v}</div><div className="text-[11px] uppercase tracking-[0.14em] text-tint/85 mt-1">{l === "jogadas" ? "horas" : l}</div></div>
          ))}
        </div>
        <div className="relative mt-4">
          <div className="h-1.5 rounded-full bg-on/10 overflow-hidden"><div className="h-full rounded-full bg-bar" style={{ width: `${d.overall.total ? d.level.pct : 0}%` }} /></div>
          {!d.overall.total ? <div className="text-xs text-tint/85 mt-1.5">Cada partida registrada sobe você de nível</div> : d.level.next && <div className="text-xs text-tint/85 mt-1.5">Falta{d.level.toNext === 1 ? "" : "m"} {d.level.toNext} ponto{d.level.toNext === 1 ? "" : "s"} para {d.level.next.name}</div>}
        </div>
      </a>

      {!recent.length && <EmptyState title="Seu passaporte está em branco" text="Registre a primeira partida e ganhe o primeiro carimbo." action={<button className="btn btn-stamp" onClick={() => open({ kind: "wizard" })}><Plus size={18} /> Registrar partida</button>} art={false} />}
      {recent.length > 0 && <>
          <SectionTitle>Jogar de novo</SectionTitle>
          <div className="scroll-x -mx-4 px-4 lg:mx-0 lg:px-0 flex gap-3 snap-x">
            {replay.map((gid) => {
              const g = d.gameById.get(gid)!; const m = lastOf(gid);
              return (
                <button key={gid} onClick={() => open({ kind: "wizard", replay: m.id })} className="snap-start shrink-0 w-[150px] lg:w-[calc(50%-6px)] text-left group" aria-label={`Jogar ${g.name} de novo`}>
                  <div className="relative aspect-[4/3] rounded-2xl overflow-hidden">
                    <GameCover game={g} size="sm" label={false} className="absolute inset-0 w-full h-full" />
                    <span className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-paper text-navy-ink flex items-center justify-center shadow group-active:scale-90 transition-transform"><RotateCcw size={17} /></span>
                  </div>
                  <div className="text-sm font-semibold mt-1.5 truncate">{g.name}</div>
                  <div className="text-xs text-muted">{relativeDay(m.date)} · mesma turma</div>
                </button>
              );
            })}
          </div>
      </>}
      </div>

      {recent.length > 0 && (
        <div>
          <SectionTitle action={<a href="#/diario" className="text-sm font-semibold text-accent flex items-center min-h-11 px-1">Diário <ChevronRight size={16} /></a>}>Últimas partidas</SectionTitle>
          <div className="card overflow-hidden divide-y divide-line">
            {groups.slice(0, 5).map((g) => g.length === 1 ? <MatchRow key={g[0].id} m={g[0]} /> : <GroupRow key={g[0].id} ms={g} />)}
          </div>
        </div>
      )}
      </div>

      {recent.length > 0 && (
        <>
          <div className="grid md:grid-cols-2 gap-3 mt-7">
            {rival && h2h && (
              <a href={`#/jogador/${rival.id}`} className="card p-4 flex items-center gap-4">
                <div className="w-11 h-11 rounded-full bg-stamp/10 text-stamp flex items-center justify-center shrink-0"><Swords size={22} strokeWidth={1.7} /></div>
                <div className="flex-1 min-w-0">
                  <div className="eyebrow">Maior rival</div>
                  <div className="font-semibold truncate">{rival.name} · {plural(opp![1], "partida", "partidas")}</div>
                  <div className="text-sm text-muted num">Você {h2h.mine} × {h2h.theirs} {rival.name.split(" ")[0]}</div>
                </div>
                <Avatar player={rival} size={44} />
              </a>
            )}
            {forgotten.length > 0 && (
              <div className="card p-4">
                <div className="flex items-center gap-2 eyebrow"><Hourglass size={14} /> Pegando poeira</div>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {forgotten.map(({ g, last }) => (
                    <a key={g.id} href={`#/jogo/${g.id}`} className="chip"><span className="font-semibold">{g.name}</span><span className="text-muted text-xs">{last ? relativeDay(last) : "nunca"}</span></a>
                  ))}
                </div>
              </div>
            )}
          </div>
          {d.others.length === 0 && !recent.some((m) => m.participants.some((p) => p.playerId !== ME)) && (
            <p className="text-sm text-muted mt-6 text-center">Dica: cadastre seus amigos em Perfil → Jogadores para ver rivalidades.</p>
          )}
        </>
      )}
    </div>
  );
}

/** Várias partidas do mesmo jogo no mesmo dia viram uma linha só. */
function GroupRow({ ms }: { ms: Match[] }) {
  const open = useStore((s) => s.open);
  const { gameById, playerById } = useDerived();
  const g = gameById.get(ms[0].gameId);
  const wins = new Map<string, number>();
  ms.forEach((m) => winners(m).forEach((id) => wins.set(id, (wins.get(id) || 0) + 1)));
  const summary = [...wins.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${playerById.get(id)?.name ?? "?"} ${n}`).join(" · ");
  return (
    <button onClick={() => open({ kind: "batch", ids: ms.map((m) => m.id) })} className="w-full text-left flex items-center gap-3 py-3 px-4 hover:bg-paper-2/60 active:bg-paper-2 transition-colors">
      {g && <GameCover game={g} size="xs" className="w-12 h-12 rounded-xl shrink-0" />}
      <div className="flex-1 min-w-0">
        <div className="font-semibold truncate">{g?.name ?? "Jogo removido"} <span className="text-muted font-medium">×{ms.length}</span></div>
        <div className="text-[13px] text-muted truncate">{summary ? `Vitórias: ${summary}` : "Partidas"} · {relativeDay(ms[0].date)}</div>
      </div>
      <AvatarStack players={[...new Set(ms.flatMap((m) => m.participants.map((p) => p.playerId)))].map((id) => playerById.get(id))} size={22} max={3} />
    </button>
  );
}
