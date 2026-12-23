import type { Game, Match, Player, ID } from "./types";
import { isWeekend, weekendKey, todayISO, addDays } from "./dates";

/** Amostra mínima para destaques do tipo "melhor" (percentuais sempre aparecem com a base). */
export const MIN_SAMPLE = 3;
export const ME = "me";

/* ------------------------------ resultado ------------------------------ */

export function isWinFor(m: Match, pid: ID = ME) {
  const p = m.participants.find((x) => x.playerId === pid);
  if (!p) return false;
  if (m.type === "competitivo") return Number(p.position) === 1;
  return m.outcome === "vitoria";
}
export function isLossFor(m: Match, pid: ID = ME) {
  const p = m.participants.find((x) => x.playerId === pid);
  if (!p) return false;
  // sem posição anotada não conta como derrota
  if (m.type === "competitivo") return p.position != null && Number(p.position) > 1;
  return m.outcome === "derrota";
}
export const winners = (m: Match) =>
  m.type === "competitivo" ? m.participants.filter((p) => Number(p.position) === 1).map((p) => p.playerId)
    : m.outcome === "vitoria" ? m.participants.map((p) => p.playerId) : [];

export const byDateAsc = (a: Match, b: Match) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : 1);
export const byDateDesc = (a: Match, b: Match) => -byDateAsc(a, b);

export function matchMinutes(m: Match, gameById: Map<ID, Game>) {
  return m.duration || gameById.get(m.gameId)?.duration || 0;
}

/* ------------------------------ por jogo ------------------------------ */

export interface GameStats {
  total: number; wins: number; losses: number; winRate: number;
  avgScore: number | null; bestScore: number | null; lastPlayed: string | null; firstPlayed: string | null;
  minutes: number; matches: Match[];
}

export function gameStats(game: Game, matches: Match[], pid: ID = ME): GameStats {
  const list = matches.filter((m) => m.gameId === game.id && m.participants.some((p) => p.playerId === pid)).sort(byDateAsc);
  const wins = list.filter((m) => isWinFor(m, pid)).length;
  const losses = list.filter((m) => isLossFor(m, pid)).length;
  const scores = list.map((m) => m.participants.find((p) => p.playerId === pid)?.score).filter((s): s is number => typeof s === "number" && !isNaN(s));
  return {
    total: list.length, wins, losses, winRate: list.length ? Math.round((wins / list.length) * 100) : 0,
    avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    bestScore: scores.length ? Math.max(...scores) : null,
    firstPlayed: list[0]?.date ?? null, lastPlayed: list.at(-1)?.date ?? null,
    minutes: list.reduce((s, m) => s + (m.duration || game.duration || 0), 0),
    matches: list,
  };
}

/** Todas as partidas de cada jogo (de qualquer jogador) — base da página do passaporte. */
export function matchesByGame(matches: Match[]) {
  const map = new Map<ID, Match[]>();
  for (const m of matches) {
    const l = map.get(m.gameId);
    if (l) l.push(m); else map.set(m.gameId, [m]);
  }
  for (const l of map.values()) l.sort(byDateAsc);
  return map;
}

/* ------------------------------ geral ------------------------------ */

export function overallStats(games: Game[], matches: Match[], pid: ID = ME) {
  const gameById = new Map(games.map((g) => [g.id, g]));
  const mine = matches.filter((m) => m.participants.some((p) => p.playerId === pid));
  const wins = mine.filter((m) => isWinFor(m, pid)).length;
  const minutes = mine.reduce((s, m) => s + matchMinutes(m, gameById), 0);
  const count = new Map<ID, number>();
  mine.forEach((m) => count.set(m.gameId, (count.get(m.gameId) || 0) + 1));
  let mostPlayed: { game: Game; count: number } | null = null;
  for (const [id, c] of count) { const g = gameById.get(id); if (g && (!mostPlayed || c > mostPlayed.count)) mostPlayed = { game: g, count: c }; }

  let bestRate: { game: Game; rate: number; total: number } | null = null;
  // uma passada só (antes era um filtro de todas as partidas para cada jogo)
  const winsBy = new Map<ID, number>();
  mine.forEach((m) => { if (isWinFor(m, pid)) winsBy.set(m.gameId, (winsBy.get(m.gameId) || 0) + 1); });
  for (const [id, total] of count) {
    const g = gameById.get(id); if (!g || total < MIN_SAMPLE) continue;
    const rate = Math.round(((winsBy.get(id) || 0) / total) * 100);
    if (!bestRate || rate > bestRate.rate) bestRate = { game: g, rate, total };
  }
  const opponents = new Set<ID>();
  mine.forEach((m) => m.participants.forEach((p) => p.playerId !== pid && opponents.add(p.playerId)));
  return {
    total: mine.length, wins, losses: mine.filter((m) => isLossFor(m, pid)).length,
    winRate: mine.length ? Math.round((wins / mine.length) * 100) : 0,
    minutes, distinctGames: count.size, opponents: opponents.size, mostPlayed, bestRate,
    playDays: new Set(mine.map((m) => m.date)).size,
  };
}

/** H-index de jogos: o maior N tal que N jogos foram jogados N vezes ou mais. */
export function hIndex(matches: Match[]) {
  const counts = [...matchesByGame(matches).values()].map((l) => l.length).sort((a, b) => b - a);
  let h = 0;
  while (h < counts.length && counts[h] >= h + 1) h++;
  return h;
}

/** Sequência de semanas seguidas com pelo menos uma partida (atual e recorde). */
export function weekStreaks(matches: Match[]) {
  if (!matches.length) return { current: 0, best: 0 };
  const weekStart = (iso: string) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() - d.getDay()); return todayISO(d); };
  const weeks = [...new Set(matches.map((m) => weekStart(m.date)))].sort();
  let best = 1, run = 1;
  for (let i = 1; i < weeks.length; i++) {
    run = addDays(weeks[i - 1], 7) === weeks[i] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  const thisWeek = weekStart(todayISO());
  const last = weeks.at(-1)!;
  const current = last === thisWeek || addDays(last, 7) === thisWeek ? run : 0;
  return { current, best };
}

export function winRateByPlayerCount(matches: Match[], pid: ID = ME) {
  const map = new Map<number, { total: number; wins: number }>();
  matches.filter((m) => m.type === "competitivo" && m.participants.some((p) => p.playerId === pid)).forEach((m) => {
    const n = m.participants.length;
    const r = map.get(n) || { total: 0, wins: 0 };
    r.total++; if (isWinFor(m, pid)) r.wins++;
    map.set(n, r);
  });
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([n, r]) => ({ players: n, ...r, rate: Math.round((r.wins / r.total) * 100) }));
}

/* ------------------------------ jogadores ------------------------------ */

export function opponentCounts(matches: Match[]) {
  const c = new Map<ID, number>();
  matches.forEach((m) => { if (!m.participants.some((p) => p.playerId === ME)) return; m.participants.forEach((p) => p.playerId !== ME && c.set(p.playerId, (c.get(p.playerId) || 0) + 1)); });
  return c;
}

export function headToHead(otherId: ID, matches: Match[], gameById: Map<ID, Game>) {
  const together = matches.filter((m) => m.participants.some((p) => p.playerId === otherId) && m.participants.some((p) => p.playerId === ME)).sort(byDateDesc);
  let mine = 0, theirs = 0, ties = 0;
  const perGame = new Map<ID, { you: number; them: number; total: number }>();
  for (const m of together) {
    const r = perGame.get(m.gameId) || { you: 0, them: 0, total: 0 };
    r.total++;
    if (m.type === "competitivo") {
      const a = Number(m.participants.find((p) => p.playerId === ME)?.position) || 99;
      const b = Number(m.participants.find((p) => p.playerId === otherId)?.position) || 99;
      if (a < b) { mine++; r.you++; } else if (b < a) { theirs++; r.them++; } else ties++;
    }
    perGame.set(m.gameId, r);
  }
  const games = [...perGame.entries()].map(([id, r]) => ({ game: gameById.get(id), ...r })).filter((x) => x.game).sort((a, b) => b.total - a.total);
  return { total: together.length, mine, theirs, ties, games, matches: together, coop: together.filter((m) => m.type === "cooperativo") };
}

/** Desempenho de qualquer jogador (para a página do jogador). */
export function playerRecord(pid: ID, matches: Match[]) {
  const list = matches.filter((m) => m.participants.some((p) => p.playerId === pid));
  const wins = list.filter((m) => isWinFor(m, pid)).length;
  return { total: list.length, wins, winRate: list.length ? Math.round((wins / list.length) * 100) : 0, last: list.sort(byDateDesc)[0]?.date ?? null };
}

/** Ranking de vitórias por jogador num jogo. */
export function gameLeaderboard(gameMatches: Match[], players: Player[]) {
  const map = new Map<ID, { wins: number; total: number }>();
  gameMatches.forEach((m) => m.participants.forEach((p) => {
    const r = map.get(p.playerId) || { wins: 0, total: 0 };
    r.total++; if (isWinFor(m, p.playerId)) r.wins++;
    map.set(p.playerId, r);
  }));
  const byId = new Map(players.map((p) => [p.id, p]));
  return [...map.entries()].map(([id, r]) => ({ player: byId.get(id), ...r, rate: Math.round((r.wins / r.total) * 100) }))
    .filter((x) => x.player).sort((a, b) => b.wins - a.wins || b.rate - a.rate);
}

/* ------------------------------ helpers de calendário ------------------------------ */

export function countByDate(matches: Match[]) {
  const map = new Map<string, number>();
  matches.forEach((m) => map.set(m.date, (map.get(m.date) || 0) + 1));
  return map;
}

export { isWeekend, weekendKey };
