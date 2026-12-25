/* Confere o formato de qualquer estado que vem de fora (backup, outro aparelho,
   versão antiga salva no aparelho). Item quebrado é descartado ou completado,
   para um arquivo ruim nunca travar o app. */
import type { State, Game, Player, Match, WishItem, Participant, Named } from "./types";
import { CATEGORY_OPTIONS } from "./presets";
import { todayISO } from "./dates";
import { colorId } from "./theme";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const str = (v: unknown, d = "") => (typeof v === "string" ? v : v == null ? d : String(v));
const numOr = (v: unknown, d: number) => (typeof v === "number" && isFinite(v) ? v : v != null && v !== "" && isFinite(Number(v)) ? Number(v) : d);
const numOrNull = (v: unknown) => (v == null || v === "" || !isFinite(Number(v)) ? null : Number(v));
const isoDay = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : todayISO());
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const strArr = (v: unknown) => arr<unknown>(v).filter((x): x is string => typeof x === "string");
const hasId = (x: Any) => x && typeof x === "object" && typeof x.id === "string" && x.id;
const named = (v: unknown): Named[] => arr<Any>(v).filter(hasId).map((x) => ({ id: x.id, name: str(x.name, "Sem nome") }));
const photoId = (v: unknown) => (typeof v === "string" && v && !v.startsWith("data:") ? v : null);

function game(g: Any): Game {
  return {
    id: g.id, name: str(g.name, "Jogo") || "Jogo", publisher: str(g.publisher), year: numOrNull(g.year),
    minPlayers: Math.max(0, numOr(g.minPlayers, 0)), maxPlayers: Math.max(0, numOr(g.maxPlayers, 0)), duration: Math.max(1, numOr(g.duration, 45)),
    categories: strArr(g.categories), ownerId: typeof g.ownerId === "string" ? g.ownerId : null, cover: photoId(g.cover),
    favorite: !!g.favorite, status: ["tenho", "emprestado", "vendido", "joguei"].includes(g.status) ? g.status : "tenho",
    expansions: named(g.expansions), modes: named(g.modes), notes: str(g.notes), createdAt: isoDay(g.createdAt), u: numOr(g.u, 0),
  };
}
function player(p: Any): Player {
  return { id: p.id, name: str(p.name, "Jogador") || "Jogador", photo: photoId(p.photo), color: colorId(p.color), archived: !!p.archived, ...(typeof p.conta === "string" && p.conta ? { conta: p.conta, usuario: typeof p.usuario === "string" ? p.usuario : null } : {}), createdAt: isoDay(p.createdAt), u: numOr(p.u, 0) };
}
function participant(p: Any): Participant | null {
  if (!p || typeof p.playerId !== "string") return null;
  return { playerId: p.playerId, position: numOrNull(p.position), score: numOrNull(p.score), mvp: !!p.mvp };
}
function match(m: Any): Match | null {
  if (typeof m.gameId !== "string") return null;
  const participants = arr<Any>(m.participants).map(participant).filter((x): x is Participant => !!x);
  if (!participants.length) return null;
  const type = ["competitivo", "cooperativo", "solo"].includes(m.type) ? m.type : "competitivo";
  return {
    id: m.id, gameId: m.gameId, modeId: typeof m.modeId === "string" ? m.modeId : null, date: isoDay(m.date), time: str(m.time), location: str(m.location),
    type, outcome: m.outcome === "vitoria" || m.outcome === "derrota" ? m.outcome : type === "competitivo" ? undefined : "derrota",
    participants, expansionIds: strArr(m.expansionIds), notes: str(m.notes), tags: strArr(m.tags), photos: strArr(m.photos).filter((x) => !x.startsWith("data:")),
    batchId: typeof m.batchId === "string" ? m.batchId : undefined, duration: numOrNull(m.duration), createdAt: str(m.createdAt, new Date().toISOString()), u: numOr(m.u, 0),
    ...(typeof m.by === "string" && m.by ? { by: m.by, byName: str(m.byName) } : {}), ...(numOrNull(m.origemU) ? { origemU: Number(m.origemU) } : {}),
  };
}
export const cleanMatch = (m: Any): Match | null => (hasId(m) ? match(m) : null);
function wish(w: Any): WishItem {
  return { id: w.id, name: str(w.name, "Jogo") || "Jogo", priority: ["alta", "media", "baixa"].includes(w.priority) ? w.priority : "media", notes: str(w.notes), createdAt: isoDay(w.createdAt), u: numOr(w.u, 0) };
}
const uniq = <T extends { id: string }>(l: T[]) => { const seen = new Set<string>(); return l.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true))); };

export function normalizeState(raw: Any): State {
  const s = raw && typeof raw === "object" ? raw : {};
  const players = uniq(arr<Any>(s.players).filter(hasId).map(player));
  if (!players.some((p) => p.id === "me")) players.unshift({ id: "me", name: str(s.profile?.name, "Eu") || "Eu", createdAt: todayISO(), u: 0 });
  const del: Record<string, number> = {};
  if (s.del && typeof s.del === "object") for (const [k, v] of Object.entries(s.del)) if (typeof v === "number" && isFinite(v)) del[k] = v;
  const catU: Record<string, number> = {};
  if (s.catU && typeof s.catU === "object") for (const [k, v] of Object.entries(s.catU)) if (typeof v === "number" && isFinite(v)) catU[k] = v;
  const cats = strArr(s.categories);
  return {
    ...s, // campos de versões futuras passam adiante
    schema: 2,
    profile: { name: str(s.profile?.name), photo: photoId(s.profile?.photo), u: numOr(s.profile?.u, 0) },
    games: uniq(arr<Any>(s.games).filter(hasId).map(game)),
    players,
    matches: uniq(arr<Any>(s.matches).filter(hasId).map(match).filter((x): x is Match => !!x)),
    wishlist: uniq(arr<Any>(s.wishlist).filter(hasId).map(wish)),
    categories: cats.length || Array.isArray(s.categories) ? [...new Set(cats)] : [...CATEGORY_OPTIONS],
    catU,
    onboardingDone: !!s.onboardingDone,
    del,
  };
}

/** Maior horário `u` visto no estado (para o relógio de mudanças nunca andar para trás). */
export function maxU(s: State) {
  let m = s.profile?.u || 0;
  for (const k of ["games", "players", "matches", "wishlist"] as const) for (const x of s[k]) if (x.u > m) m = x.u;
  for (const v of Object.values(s.del)) if (v > m) m = v;
  for (const v of Object.values(s.catU || {})) if (v > m) m = v;
  return m;
}
