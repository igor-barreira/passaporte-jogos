import type { Game, Match, Player, ID } from "./types";
import { byDateAsc, isWinFor, isLossFor, ME, winners } from "./stats";
import type { AchState } from "./achievements";
import { MILESTONES } from "./achievements";

export type DiaryType = "vitoria" | "derrota" | "partida" | "lote" | "primeira" | "jogo" | "jogador" | "conquista" | "marco" | "sequencia";

export interface DiaryEvent {
  id: string; date: string; type: DiaryType; title: string; subtitle?: string;
  matchId?: ID; matchIds?: ID[]; gameId?: ID; photos?: ID[]; order: number;
}

/** Linha do tempo derivada dos dados. Lotes ("várias partidas") viram um card só. */
export function buildDiary(games: Game[], matches: Match[], players: Player[], achievements: AchState[]): DiaryEvent[] {
  const ev: DiaryEvent[] = [];
  const gameById = new Map(games.map((g) => [g.id, g]));
  const playerById = new Map(players.map((p) => [p.id, p]));
  const name = (id: ID) => playerById.get(id)?.name ?? "?";
  let order = 0;

  games.forEach((g) => ev.push({ id: `g-${g.id}`, date: g.createdAt, type: "jogo", title: `${g.name} entrou na coleção`, gameId: g.id, order: order++ }));

  const sorted = matches.slice().sort(byDateAsc);
  const seenGame = new Map<ID, number>(), seenPlayer = new Set<ID>([ME]);
  const batches = new Map<ID, Match[]>();
  let streak = 0;

  for (const m of sorted) {
    const g = gameById.get(m.gameId);
    const gname = g?.name ?? "Jogo removido";
    const n = (seenGame.get(m.gameId) || 0) + 1;
    seenGame.set(m.gameId, n);
    if (n === 1) ev.push({ id: `first-${m.gameId}`, date: m.date, type: "primeira", title: `Primeira partida de ${gname}`, gameId: m.gameId, order: order++ });
    if (MILESTONES.includes(n)) ev.push({ id: `mk-${m.gameId}-${n}`, date: m.date, type: "marco", title: `${gname}: ${n} carimbos`, subtitle: n === 16 ? "Página completa" : "Marco do passaporte", gameId: m.gameId, order: order++ });
    m.participants.forEach((p) => {
      if (!seenPlayer.has(p.playerId)) { seenPlayer.add(p.playerId); ev.push({ id: `np-${p.playerId}`, date: m.date, type: "jogador", title: `Primeira partida com ${name(p.playerId)}`, order: order++ }); }
    });

    if (m.batchId) {
      const l = batches.get(m.batchId);
      if (l) l.push(m); else batches.set(m.batchId, [m]);
    } else {
      const mePlays = m.participants.some((p) => p.playerId === ME);
      const win = mePlays && isWinFor(m, ME), loss = mePlays && isLossFor(m, ME);
      const others = m.participants.filter((p) => p.playerId !== ME).map((p) => name(p.playerId));
      let subtitle = others.length ? `com ${others.join(", ")}` : "";
      if (m.type === "cooperativo") subtitle = `${m.outcome === "vitoria" ? "Vitória do grupo" : "Derrota do grupo"}${others.length ? ` · com ${others.join(", ")}` : ""}`;
      if (m.type === "solo") subtitle = "Partida solo";
      if (!mePlays) { const w = winners(m); subtitle = w.length ? `${w.map(name).join(", ")} venceu` : subtitle; }
      ev.push({
        id: `m-${m.id}`, date: m.date, type: win ? "vitoria" : loss ? "derrota" : "partida",
        title: win ? `Vitória em ${gname}` : loss ? `Derrota em ${gname}` : `Partida de ${gname}`,
        subtitle, matchId: m.id, gameId: m.gameId, photos: m.photos, order: order++,
      });
    }
    if (m.participants.some((p) => p.playerId === ME)) {
      if (isWinFor(m, ME)) {
        streak++;
        if (streak >= 3 && streak % 3 === 0) ev.push({ id: `st-${m.id}`, date: m.date, type: "sequencia", title: `${streak} vitórias seguidas`, order: order++ });
      } else if (isLossFor(m, ME)) streak = 0;
    }
  }

  for (const [batchId, list] of batches) {
    const g = gameById.get(list[0].gameId);
    const wins = new Map<ID, number>();
    list.forEach((m) => winners(m).forEach((w) => wins.set(w, (wins.get(w) || 0) + 1)));
    const breakdown = [...wins.entries()].sort((a, b) => b[1] - a[1]).map(([id, w]) => `${name(id)} ${w}`).join(" · ");
    ev.push({
      id: `b-${batchId}`, date: list[0].date, type: "lote", title: `${g?.name ?? "Jogo"} — ${list.length} partidas`,
      subtitle: breakdown ? `Vitórias: ${breakdown}` : "", matchIds: list.map((m) => m.id), gameId: list[0].gameId, order: order++,
    });
  }

  achievements.filter((a) => a.unlocked && a.unlockedOn).forEach((a) =>
    ev.push({ id: `a-${a.id}`, date: a.unlockedOn!, type: "conquista", title: `Conquista: ${a.name}`, subtitle: a.description, order: order++ }));

  return ev.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.order - a.order));
}
