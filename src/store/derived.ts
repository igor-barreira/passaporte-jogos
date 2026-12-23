import { useStore } from "./store";
import type { State } from "../lib/types";
import { matchesByGame, overallStats } from "../lib/stats";
import { computeAchievements, computeLevel } from "../lib/achievements";
import { buildDiary } from "../lib/diary";

/* Dados derivados, calculados uma vez por versão do estado (memo por referência). */

function compute(s: State) {
  const gameById = new Map(s.games.map((g) => [g.id, g]));
  const playerById = new Map(s.players.map((p) => [p.id, p]));
  const byGame = matchesByGame(s.matches);
  const overall = overallStats(s.games, s.matches);
  const achievements = computeAchievements(s.games, s.matches);
  const level = computeLevel(overall.total, overall.wins, s.games.length, overall.minutes);
  let diary: ReturnType<typeof buildDiary> | null = null;
  return {
    gameById, playerById, byGame, overall, achievements, level,
    activePlayers: s.players.filter((p) => !p.archived),
    others: s.players.filter((p) => !p.archived && p.id !== "me"),
    me: playerById.get("me")!,
    /** Diário só é montado quando alguém pede. */
    get diary() { return (diary ??= buildDiary(s.games, s.matches, s.players, achievements)); },
  };
}

let cacheKey: State | null = null;
let cacheVal: ReturnType<typeof compute> | null = null;

export function derive(s: State) {
  if (s !== cacheKey || !cacheVal) { cacheKey = s; cacheVal = compute(s); }
  return cacheVal;
}

export function useDerived() {
  const s = useStore((x) => x.s);
  return derive(s);
}
export type Derived = ReturnType<typeof compute>;
