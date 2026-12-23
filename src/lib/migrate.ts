/* Converte dados do app anterior (v1, um JSON no localStorage com fotos em base64)
   e arquivos de backup (v1 ou v2) para o modelo atual. Nada é descartado sem motivo:
   curtidas/comentários/visibilidade eram simulação local e ficam de fora. */
import type { State, Game, Player, Match, WishItem, GameStatus } from "./types";
import { CATEGORY_OPTIONS } from "./presets";
import { todayISO } from "./dates";
import { dataUrlToBlob, putPhoto } from "./db";
import { uid } from "./util";
import { normalizeState } from "./normalize";

export function emptyState(): State {
  return {
    schema: 2, profile: { name: "", u: 0 }, games: [], players: [{ id: "me", name: "Eu", createdAt: todayISO(), u: 0 }],
    matches: [], wishlist: [], categories: [...CATEGORY_OPTIONS], onboardingDone: false, del: {},
  };
}

const num = (v: unknown) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));

async function photoFrom(v: unknown): Promise<string | null> {
  if (typeof v !== "string" || !v.startsWith("data:image")) return null;
  try { return await putPhoto(await dataUrlToBlob(v)); } catch { return null; }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export function looksLikePassport(d: Any) {
  return !!d && typeof d === "object" && Array.isArray(d.games) && Array.isArray(d.matches) && Array.isArray(d.players);
}

/** Backup v2 exportado por este app (estado + fotos em base64). */
export async function importV2(file: Any): Promise<State> {
  if (!file.state || typeof file.state !== "object") throw new Error("Arquivo de backup incompleto.");
  for (const [id, data] of Object.entries<string>(file.photos || {})) {
    try { await putPhoto(await dataUrlToBlob(data), id); } catch { /* foto inválida */ }
  }
  return normalizeState(file.state);
}

export async function migrateV1(d: Any): Promise<State> {
  const now = Date.now();
  const modesByGame = new Map<string, { id: string; name: string }[]>();
  (d.modes || []).forEach((m: Any) => {
    const l = modesByGame.get(m.gameId) || [];
    l.push({ id: m.id, name: m.name || "Modo" });
    modesByGame.set(m.gameId, l);
  });

  const wishlist: WishItem[] = (d.wishlist || []).map((w: Any) => ({
    id: w.id || uid("wish"), name: w.name || "Jogo", priority: ["alta", "media", "baixa"].includes(w.priority) ? w.priority : "media",
    notes: w.notes || "", createdAt: todayISO(), u: now,
  }));

  const games: Game[] = [];
  for (const g of d.games || []) {
    if (g.status === "quero") { wishlist.push({ id: uid("wish"), name: g.name, priority: "media", notes: g.description || "", createdAt: g.createdAt || todayISO(), u: now }); continue; }
    games.push({
      id: g.id, name: g.name || "Jogo", publisher: g.publisher || "", year: num(g.year),
      minPlayers: num(g.minPlayers) ?? 2, maxPlayers: num(g.maxPlayers) ?? 4, duration: num(g.estimatedDuration) ?? 60,
      categories: Array.isArray(g.categories) ? g.categories : [], ownerId: g.ownerId || null,
      cover: await photoFrom(g.coverUrl), favorite: !!g.favorite,
      status: (["tenho", "emprestado", "vendido", "joguei"].includes(g.status) ? g.status : "tenho") as GameStatus,
      expansions: (g.expansions || []).map((e: Any) => ({ id: e.id || uid("exp"), name: e.name || "Expansão" })),
      modes: modesByGame.get(g.id) || [], notes: g.description || "",
      createdAt: (g.createdAt || todayISO()).slice(0, 10), u: now,
    });
  }

  const players: Player[] = [];
  for (const p of d.players || []) {
    players.push({ id: p.id, name: p.id === "me" ? d.profileName || p.name || "Eu" : p.name || "Jogador", photo: await photoFrom(p.photoUrl), archived: !!p.archived, createdAt: (p.createdAt || todayISO()).slice(0, 10), u: now });
  }
  if (!players.some((p) => p.id === "me")) players.unshift({ id: "me", name: d.profileName || "Eu", createdAt: todayISO(), u: now });

  const matches: Match[] = [];
  for (const m of d.matches || []) {
    const type = (["competitivo", "cooperativo", "solo"].includes(m.resultType) ? m.resultType : "competitivo") as Match["type"];
    const photos: string[] = [];
    for (const ph of m.photos || []) { const id = await photoFrom(ph); if (id) photos.push(id); }
    matches.push({
      id: m.id, gameId: m.gameId, modeId: m.modeId || null, date: m.date || todayISO(), time: m.time || "", location: m.location || "",
      type, outcome: type === "cooperativo" ? m.coopResult : type === "solo" ? m.soloResult : undefined,
      participants: (m.participants || []).map((p: Any) => ({ playerId: p.playerId, position: num(p.position), score: num(p.score), mvp: !!p.isMvp })),
      expansionIds: m.expansionIds || [], notes: m.notes || "", tags: (m.tags || []).filter((t: string) => t !== "lote"), photos,
      batchId: m.batchId, duration: num(m.duration) || null, createdAt: m.createdAt || new Date().toISOString(), u: now,
    });
  }

  const me = players.find((p) => p.id === "me")!;
  return {
    schema: 2, profile: { name: me.name, photo: me.photo, u: now }, games, players, matches, wishlist,
    categories: Array.isArray(d.categories) && d.categories.length ? d.categories : [...CATEGORY_OPTIONS],
    onboardingDone: true, del: {},
  };
}

/** Lê o app antigo do localStorage (mesmo endereço) uma única vez. */
export async function migrateFromLocalStorage(): Promise<State | null> {
  try {
    const raw = localStorage.getItem("passport-data");
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!looksLikePassport(d) || (!d.games.length && !d.matches.length)) return null;
    const st = await migrateV1(d);
    localStorage.setItem("passport-data-migrated", raw);
    localStorage.removeItem("passport-data");
    return st;
  } catch { return null; }
}
