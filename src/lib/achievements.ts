import type { Game, Match, ID } from "./types";
import { isWinFor, ME, byDateAsc } from "./stats";
import { isWeekend, weekendKey, todayISO } from "./dates";

/* Conquistas. Tudo é calculado numa passada só pelas partidas em ordem de data,
   o que também dá a data em que cada conquista foi desbloqueada (para o Diário). */

export type AchIcon =
  | "trophy" | "dice" | "library" | "hourglass" | "swords" | "skull" | "crown" | "compass" | "medal"
  | "frown" | "handshake" | "calendar" | "flame" | "stamp" | "book" | "moon" | "users" | "camera" | "user" | "star";

export interface AchDef {
  id: string; icon: AchIcon; name: string; description: string; target: number;
  /** progresso atual, a partir do acumulado */
  value: (r: Running) => number;
  tier?: "bronze" | "prata" | "ouro";
}

export interface Running {
  total: number; wins: number; minutes: number; firstPlaces: number; coopWins: number; soloWins: number;
  gameCount: number; distinctGames: number; maxSameGame: number; maxWithPlayer: number; maxWinsVsPlayer: number;
  closeLoss: number; dominated: number; maxWeekend: number; maxDaysInMonth: number; maxSameDay: number;
  distinctPeople: number; withPhotos: number; bigTable: number;
}

const r0 = (): Running => ({
  total: 0, wins: 0, minutes: 0, firstPlaces: 0, coopWins: 0, soloWins: 0, gameCount: 0, distinctGames: 0, maxSameGame: 0,
  maxWithPlayer: 0, maxWinsVsPlayer: 0, closeLoss: 0, dominated: 0, maxWeekend: 0, maxDaysInMonth: 0, maxSameDay: 0,
  distinctPeople: 0, withPhotos: 0, bigTable: 0,
});

export const ACHIEVEMENTS: AchDef[] = [
  { id: "primeira-vitoria", icon: "trophy", name: "Primeira vitória", description: "Vença sua primeira partida.", target: 1, value: (r) => r.wins, tier: "bronze" },
  { id: "veterano", icon: "dice", name: "Veterano", description: "Jogue 10 partidas.", target: 10, value: (r) => r.total, tier: "bronze" },
  { id: "centenario", icon: "stamp", name: "Cem carimbos", description: "Registre 100 partidas.", target: 100, value: (r) => r.total, tier: "ouro" },
  { id: "colecionador", icon: "library", name: "Colecionador", description: "Tenha 10 jogos na coleção.", target: 10, value: (r) => r.gameCount, tier: "prata" },
  { id: "generalista", icon: "compass", name: "Explorador", description: "Jogue 10 jogos diferentes.", target: 10, value: (r) => r.distinctGames, tier: "prata" },
  { id: "fiel", icon: "book", name: "Página cheia", description: "Complete uma página do passaporte: 16 partidas do mesmo jogo.", target: 16, value: (r) => r.maxSameGame, tier: "prata" },
  { id: "maratonista", icon: "hourglass", name: "Maratonista", description: "Some 10 horas de jogo.", target: 600, value: (r) => r.minutes, tier: "prata" },
  { id: "no-topo", icon: "medal", name: "No topo", description: "Fique em 1º lugar 10 vezes.", target: 10, value: (r) => r.firstPlaces, tier: "prata" },
  { id: "rival", icon: "swords", name: "Arqui-inimigo", description: "Jogue 10 partidas com a mesma pessoa.", target: 10, value: (r) => r.maxWithPlayer, tier: "bronze" },
  { id: "carrasco", icon: "skull", name: "Carrasco", description: "Vença a mesma pessoa 5 vezes.", target: 5, value: (r) => r.maxWinsVsPlayer, tier: "prata" },
  { id: "dominador", icon: "crown", name: "Dominador", description: "Mais de 75% de vitórias num jogo (mín. 4 partidas).", target: 1, value: (r) => r.dominated, tier: "ouro" },
  { id: "quase-la", icon: "frown", name: "Por um ponto", description: "Perca uma partida por apenas 1 ponto.", target: 1, value: (r) => r.closeLoss, tier: "bronze" },
  { id: "time-campeao", icon: "handshake", name: "Time campeão", description: "Vença 10 partidas cooperativas.", target: 10, value: (r) => r.coopWins, tier: "prata" },
  { id: "solitario", icon: "user", name: "Lobo solitário", description: "Vença uma partida solo.", target: 1, value: (r) => r.soloWins, tier: "bronze" },
  { id: "fim-de-semana", icon: "calendar", name: "Fim de semana", description: "Jogue 5 partidas no mesmo fim de semana.", target: 5, value: (r) => r.maxWeekend, tier: "bronze" },
  { id: "noite-longa", icon: "moon", name: "Noite longa", description: "Jogue 4 partidas no mesmo dia.", target: 4, value: (r) => r.maxSameDay, tier: "bronze" },
  { id: "viciado", icon: "flame", name: "Viciado", description: "Jogue em 7 dias diferentes no mesmo mês.", target: 7, value: (r) => r.maxDaysInMonth, tier: "ouro" },
  { id: "anfitriao", icon: "users", name: "Anfitrião", description: "Jogue com 8 pessoas diferentes.", target: 8, value: (r) => r.distinctPeople, tier: "prata" },
  { id: "mesa-cheia", icon: "users", name: "Mesa cheia", description: "Jogue uma partida com 6 ou mais pessoas.", target: 1, value: (r) => r.bigTable, tier: "bronze" },
  { id: "fotografo", icon: "camera", name: "Álbum de viagem", description: "Guarde fotos em 5 partidas.", target: 5, value: (r) => r.withPhotos, tier: "bronze" },
];

export interface AchState extends AchDef { progress: number; unlocked: boolean; unlockedOn: string | null }

/** Calcula progresso e data de desbloqueio de cada conquista. */
export function computeAchievements(games: Game[], matches: Match[]): AchState[] {
  const gameById = new Map(games.map((g) => [g.id, g]));
  const r = r0();
  r.gameCount = 0; // a coleção entra no fim, com a data certa
  const unlockedOn = new Map<string, string>();
  const perGame = new Map<ID, { total: number; wins: number }>();
  const withPlayer = new Map<ID, number>(), winsVs = new Map<ID, number>();
  const weekend = new Map<string, number>(), monthDays = new Map<string, Set<string>>(), sameDay = new Map<string, number>();
  const people = new Set<ID>();

  // Conquistas que não dependem de partidas (ex.: coleção) contam desde já.
  const check = (date: string) => {
    for (const a of ACHIEVEMENTS) if (!unlockedOn.has(a.id) && a.value(r) >= a.target) unlockedOn.set(a.id, date);
  };

  const mine = matches.filter((m) => m.participants.some((p) => p.playerId === ME)).sort(byDateAsc);
  for (const m of mine) {
    const win = isWinFor(m, ME);
    r.total++; if (win) r.wins++;
    r.minutes += m.duration || gameById.get(m.gameId)?.duration || 0;
    const me = m.participants.find((p) => p.playerId === ME);
    if (m.type === "competitivo" && Number(me?.position) === 1) r.firstPlaces++;
    if (m.type === "cooperativo" && m.outcome === "vitoria") r.coopWins++;
    if (m.type === "solo" && m.outcome === "vitoria") r.soloWins++;
    const pg = perGame.get(m.gameId) || { total: 0, wins: 0 };
    pg.total++; if (win) pg.wins++; perGame.set(m.gameId, pg);
    r.distinctGames = perGame.size;
    r.maxSameGame = Math.max(r.maxSameGame, pg.total);
    if (pg.total >= 4 && pg.wins / pg.total > 0.75) r.dominated = 1;
    for (const p of m.participants) {
      if (p.playerId === ME) continue;
      people.add(p.playerId);
      withPlayer.set(p.playerId, (withPlayer.get(p.playerId) || 0) + 1);
      r.maxWithPlayer = Math.max(r.maxWithPlayer, withPlayer.get(p.playerId)!);
      if (m.type === "competitivo" && me?.position != null && Number(me.position) < (Number(p.position) || 99)) {
        winsVs.set(p.playerId, (winsVs.get(p.playerId) || 0) + 1);
        r.maxWinsVsPlayer = Math.max(r.maxWinsVsPlayer, winsVs.get(p.playerId)!);
      }
    }
    r.distinctPeople = people.size;
    if (m.participants.length >= 6) r.bigTable = 1;
    if (m.photos.length) r.withPhotos++;
    if (m.type === "competitivo" && me && Number(me.position) !== 1 && typeof me.score === "number") {
      const w = m.participants.find((p) => Number(p.position) === 1);
      if (typeof w?.score === "number" && w.score - me.score === 1) r.closeLoss = 1;
    }
    if (isWeekend(m.date)) { const k = weekendKey(m.date); weekend.set(k, (weekend.get(k) || 0) + 1); r.maxWeekend = Math.max(r.maxWeekend, weekend.get(k)!); }
    const ym = m.date.slice(0, 7); const s = monthDays.get(ym) || new Set(); s.add(m.date); monthDays.set(ym, s); r.maxDaysInMonth = Math.max(r.maxDaysInMonth, s.size);
    sameDay.set(m.date, (sameDay.get(m.date) || 0) + 1); r.maxSameDay = Math.max(r.maxSameDay, sameDay.get(m.date)!);
    check(m.date);
  }
  // coleção: data em que o 10º jogo entrou
  const sortedGames = games.slice().sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  if (sortedGames.length >= 10 && !unlockedOn.has("colecionador")) unlockedOn.set("colecionador", sortedGames[9].createdAt);
  r.gameCount = games.length;
  check(todayISO());

  return ACHIEVEMENTS.map((a) => {
    const progress = Math.min(a.value(r), a.target);
    return { ...a, progress, unlocked: progress >= a.target, unlockedOn: unlockedOn.get(a.id) ?? null };
  });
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
