import type { Game, Match, ID } from "./types";
import { isWinFor, isLossFor, ME, byDateAsc } from "./stats";
import { isWeekend, weekendKey, todayISO, addDays } from "./dates";
import { FAMILIAS, ESTILOS, ROMANO, raridadeDe, type AchIcon, type Familia, type Running, type TemaId } from "./carimbos";

/* Conquistas (a lista fica em carimbos.ts). Tudo é calculado numa passada só pelas partidas em
   ordem de data, o que também dá a data em que cada nível foi carimbado (para o Diário). */

const r0 = (): Running => ({
  total: 0, hours: 0, distinctGames: 0, maxSameGame: 0, wins: 0, winStreak: 0, gamesWon: 0, maxWinsSameGame: 0, maxWinsVsPlayer: 0,
  distinctPeople: 0, maxWithPlayer: 0, coopWins: 0, bigTables: 0, owned: 0, ownedPlayed: 0, withPhotos: 0, withNotes: 0,
  weekStreak: 0, maxSameDay: 0, maxWeekend: 0, maxDaysInMonth: 0, styles: {},
  closeLoss: 0, soloWins: 0, debutWin: 0, hatTrick: 0, rematch: 0, lastPlaces: 0, newYear: 0, worldTour: 0,
});

/** Um nível de uma conquista: é o carimbo que a pessoa ganha. */
export interface AchState {
  id: string; fam: Familia; tema: TemaId; nivel: number; unico: boolean; raridade: number;
  icon: AchIcon; name: string; description: string; target: number; progress: number; unlocked: boolean; unlockedOn: string | null;
}

const bump = <K,>(m: Map<K, number>, k: K) => { const n = (m.get(k) ?? 0) + 1; m.set(k, n); return n; };

export function computeAchievements(games: Game[], matches: Match[]): AchState[] {
  const gameById = new Map(games.map((g) => [g.id, g]));
  const r = r0();
  const on = new Map<string, string>(); // "familia-nível" -> data
  const check = (date: string) => {
    for (const f of FAMILIAS) { const v = f.valor(r); f.metas.forEach((t, i) => { const k = `${f.id}-${i + 1}`; if (v >= t && !on.has(k)) on.set(k, date); }); }
  };

  const perGame = new Map<ID, number>(), winsPerGame = new Map<ID, number>(), withPlayer = new Map<ID, number>(), winsVs = new Map<ID, number>();
  const weekend = new Map<string, number>(), sameDay = new Map<string, number>(), monthDays = new Map<string, Set<string>>();
  const wonToday = new Map<string, Set<ID>>(), lostToday = new Set<string>(), ownedPlayed = new Set<ID>();
  const owned = games.filter((g) => g.status === "tenho" || g.status === "emprestado");
  const ownedIds = new Set(owned.map((g) => g.id));
  let minutes = 0, streak = 0, week = "", weeks = 0;

  for (const m of matches.filter((x) => x.participants.some((p) => p.playerId === ME)).sort(byDateAsc)) {
    const g = gameById.get(m.gameId), me = m.participants.find((p) => p.playerId === ME)!;
    const win = isWinFor(m), loss = isLossFor(m), day = `${m.date}|${m.gameId}`;
    r.total++; minutes += m.duration || g?.duration || 0; r.hours = Math.floor(minutes / 60);
    const n = bump(perGame, m.gameId);
    r.distinctGames = perGame.size; r.maxSameGame = Math.max(r.maxSameGame, n);
    if (win) {
      r.wins++; streak++; r.winStreak = Math.max(r.winStreak, streak);
      r.maxWinsSameGame = Math.max(r.maxWinsSameGame, bump(winsPerGame, m.gameId)); r.gamesWon = winsPerGame.size;
      if (m.type === "cooperativo") r.coopWins++;
      if (m.type === "solo") r.soloWins++;
      if (n === 1 && m.participants.length > 1) r.debutWin = 1;
      if (lostToday.has(day)) r.rematch = 1;
      const w = wonToday.get(m.date) ?? new Set(); w.add(m.gameId); wonToday.set(m.date, w); r.hatTrick = Math.max(r.hatTrick, w.size);
    } else if (loss) { streak = 0; lostToday.add(day); }

    for (const p of m.participants) {
      if (p.playerId === ME) continue;
      r.maxWithPlayer = Math.max(r.maxWithPlayer, bump(withPlayer, p.playerId));
      if (m.type === "competitivo" && me.position != null && Number(me.position) < (Number(p.position) || 99)) r.maxWinsVsPlayer = Math.max(r.maxWinsVsPlayer, bump(winsVs, p.playerId));
    }
    r.distinctPeople = withPlayer.size;
    if (m.participants.length >= 6) r.bigTables++;
    if (m.type === "competitivo") {
      const w = m.participants.find((p) => Number(p.position) === 1);
      if (!win && typeof me.score === "number" && typeof w?.score === "number" && w.score - me.score === 1) r.closeLoss = 1;
      // último sozinho: em "um vencedor" os outros empatam em 2º, e isso não conta
      const pos = Number(me.position);
      if (m.participants.length >= 3 && pos > 1 && m.participants.every((p) => p.playerId === ME || (Number(p.position) > 0 && Number(p.position) < pos))) r.lastPlaces++;
    }

    if (ownedIds.has(m.gameId)) { ownedPlayed.add(m.gameId); r.ownedPlayed = ownedPlayed.size; }
    if (m.photos.length) r.withPhotos++;
    if (m.notes?.trim()) r.withNotes++;
    for (const c of g?.categories ?? []) r.styles[c] = (r.styles[c] ?? 0) + 1;
    r.worldTour = ESTILOS.filter((c) => r.styles[c]).length;

    r.maxSameDay = Math.max(r.maxSameDay, bump(sameDay, m.date));
    if (isWeekend(m.date)) r.maxWeekend = Math.max(r.maxWeekend, bump(weekend, weekendKey(m.date)));
    const ym = m.date.slice(0, 7), days = monthDays.get(ym) ?? new Set(); days.add(m.date); monthDays.set(ym, days); r.maxDaysInMonth = Math.max(r.maxDaysInMonth, days.size);
    const ws = addDays(m.date, -new Date(`${m.date}T00:00:00`).getDay());
    if (ws !== week) { weeks = week && addDays(week, 7) === ws ? weeks + 1 : 1; week = ws; r.weekStreak = Math.max(r.weekStreak, weeks); }
    if (m.date.endsWith("-12-31") || m.date.endsWith("-01-01")) r.newYear = 1;
    check(m.date);
  }

  // coleção não depende de partidas: a data é a de entrada do jogo que completou a meta
  const dates = owned.map((g) => g.createdAt).sort();
  FAMILIAS.find((f) => f.id === "colecionador")!.metas.forEach((t, i) => { if (dates.length >= t) on.set(`colecionador-${i + 1}`, dates[t - 1]); });
  r.owned = owned.length;
  check(todayISO());

  return FAMILIAS.flatMap((f) => f.metas.map((target, i): AchState => {
    const nivel = i + 1, unico = f.metas.length === 1, id = `${f.id}-${nivel}`, progress = Math.min(f.valor(r), target);
    return { id, fam: f, tema: f.tema, nivel, unico, raridade: raridadeDe(f, nivel), icon: f.icon, name: unico ? f.nome : `${f.nome} ${ROMANO[nivel]}`, description: f.texto(target), target, progress, unlocked: progress >= target, unlockedOn: on.get(id) ?? null };
  }));
}

/* ------------------------------ nível ------------------------------ */
export const LEVELS = [
  { min: 0, name: "Turista" },
  { min: 10, name: "Viajante" },
  { min: 30, name: "Explorador" },
  { min: 60, name: "Desbravador" },
  { min: 100, name: "Embaixador" },
  { min: 160, name: "Lenda" },
  { min: 260, name: "Cidadão do Mundo" },
];

export function computeLevel(total: number, wins: number, gameCount: number, minutes: number) {
  const score = total + wins * 2 + gameCount * 2 + Math.floor(minutes / 60) * 0.5;
  let i = 0;
  LEVELS.forEach((l, idx) => { if (score >= l.min) i = idx; });
  const cur = LEVELS[i], next = LEVELS[i + 1];
  const pct = next ? Math.round(((score - cur.min) / (next.min - cur.min)) * 100) : 100;
  return { ...cur, index: i + 1, score, next, pct, toNext: next ? Math.ceil(next.min - score) : 0 };
}

/** Marcos de cada página do passaporte (como no passaporte impresso). */
export const MILESTONES = [8, 16, 24, 32];
