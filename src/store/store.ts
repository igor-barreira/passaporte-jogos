import { create } from "zustand";
import type { State, Game, Player, Match, WishItem, ID, ListKey } from "../lib/types";
import { loadState, saveState, indexPhotos, gcPhotos, referencedPhotos, requestPersist } from "../lib/db";
import { emptyState, migrateFromLocalStorage } from "../lib/migrate";
import { normalizeState, maxU } from "../lib/normalize";
import { mergeStates } from "../lib/merge";
import { tick, observe } from "../lib/clock";
import { todayISO } from "../lib/dates";

/* Estado global. Toda mudança passa por `commit`, que marca o horário (u) de cada
   item alterado e registra exclusões em `del` — é o que a sincronização usa. */

export type Overlay =
  | { kind: "wizard"; gameId?: ID; replay?: ID }
  | { kind: "match"; id: ID }
  | { kind: "matchEdit"; id: ID }
  | { kind: "batch"; ids: ID[] }
  | { kind: "gameForm"; id?: ID; name?: string }
  | { kind: "playerForm"; id?: ID }
  | { kind: "search" }
  | { kind: "menu" };

export interface Toast { id: number; msg: string; tone?: "ok" | "warn"; undo?: boolean }

interface Undo { before: State; after: State }

interface Store {
  ready: boolean;
  s: State;
  overlays: Overlay[];
  toast: Toast | null;
  undo: Undo | null;
  saveError: string | null;
  /** navegador garantiu que não apaga os dados sozinho */
  persisted: boolean | null;
  init: () => Promise<void>;
  commit: (fn: (s: State) => State, opts?: { toast?: string; undo?: boolean }) => void;
  replace: (s: State, toast?: string, fromSync?: boolean) => void;
  /** Mostra o "Desfazer" da última ação que foi feita em silêncio (ex.: tela de carimbo). */
  flashUndo: (msg: string) => void;
  doUndo: () => void;
  showToast: (msg: string, tone?: Toast["tone"]) => void;
  open: (o: Overlay) => void;
  close: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let lastSaved: State | null = null;

export const useStore = create<Store>((set, get) => ({
  ready: false,
  s: emptyState(),
  overlays: [],
  toast: null,
  undo: null,
  saveError: null,
  persisted: null,

  init: async () => {
    const raw = await loadState().catch(() => null);
    let st = raw ? normalizeState(raw) : null;
    if (!st) {
      st = await migrateFromLocalStorage();
      if (st) await saveState(st, null);
    }
    await indexPhotos().catch(() => {});
    lastSaved = st;
    const s = st ?? emptyState();
    observe(maxU(s));
    set({ s, ready: true });
    // limpeza de fotos órfãs (ex.: escolhidas numa partida que não foi registrada)
    setTimeout(() => gcPhotos(referencedPhotos(get().s)).catch(() => {}), 4000);
    requestPersist().then((persisted) => set({ persisted }));
  },

  commit: (fn, opts) => {
    const before = get().s;
    const next = fn(before);
    if (next === before) return;
    set({ s: next, undo: opts?.undo ? { before, after: next } : null });
    if (opts?.toast) {
      clearTimeout(toastTimer);
      set({ toast: { id: Date.now(), msg: opts.toast, undo: !!opts.undo } });
      toastTimer = setTimeout(() => set({ toast: null, undo: null }), opts.undo ? 6000 : 2400);
    }
  },

  replace: (s, toast, fromSync) => {
    observe(maxU(s));
    // Chegou mudança de outro aparelho: o "Desfazer" continua valendo para a ação local.
    if (fromSync) set({ s }); else set({ s, undo: null });
    if (toast) get().showToast(toast);
  },

  doUndo: () => {
    const u = get().undo;
    const restored = u ? revert(get().s, u.before, u.after, tick()) : null;
    if (!restored) { get().showToast("Não dá mais para desfazer", "warn"); return; }
    const depth = history.state?.overlay ?? 0;
    set({ s: restored, undo: null, overlays: [] });
    if (depth) history.go(-depth);
    get().showToast("Desfeito");
  },

  flashUndo: (msg) => {
    const u = get().undo;
    if (!u || !revert(get().s, u.before, u.after, 0)) return;
    clearTimeout(toastTimer);
    set({ toast: { id: Date.now(), msg, undo: true } });
    toastTimer = setTimeout(() => set({ toast: null, undo: null }), 6000);
  },

  showToast: (msg, tone = "ok") => {
    clearTimeout(toastTimer);
    set({ toast: { id: Date.now(), msg, tone }, undo: null });
    toastTimer = setTimeout(() => set({ toast: null }), 2600);
  },

  open: (o) => {
    // abrir o registro de outra partida encerra o "Desfazer" anterior
    if (o.kind === "wizard" && get().toast) { clearTimeout(toastTimer); set({ toast: null }); }
    history.pushState({ overlay: get().overlays.length + 1 }, "");
    set({ overlays: [...get().overlays, o] });
  },
  close: () => {
    if (!get().overlays.length) return;
    if (history.state?.overlay) history.back();
    else set({ overlays: get().overlays.slice(0, -1) });
  },
}));

// Botão "voltar" do Android/navegador fecha a janela aberta por cima.
addEventListener("popstate", () => {
  const { overlays } = useStore.getState();
  const depth = history.state?.overlay ?? 0;
  if (overlays.length > depth) useStore.setState({ overlays: overlays.slice(0, depth) });
});

// Gravação no aparelho (agrupada) sempre que o estado muda.
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("passaporte-jogos") : null;
let pendingSave = false;
async function flushSave() {
  clearTimeout(saveTimer);
  if (!pendingSave) return;
  pendingSave = false;
  const next = useStore.getState().s;
  try {
    await saveState(next, lastSaved);
    lastSaved = next;
    channel?.postMessage("saved");
    if (useStore.getState().saveError) useStore.setState({ saveError: null });
  } catch {
    useStore.setState({ saveError: "Não foi possível salvar no aparelho. Exporte um backup em Configurações." });
  }
}
useStore.subscribe((st, prev) => {
  if (!st.ready || st.s === prev.s) return;
  pendingSave = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 250);
});
// Celular fechando o app ou trocando de aba: grava na hora, sem esperar.
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushSave(); });
addEventListener("pagehide", () => { flushSave(); });

// Duas abas abertas: cada uma junta o que a outra gravou, em vez de sobrescrever.
channel?.addEventListener("message", async () => {
  if (!useStore.getState().ready) return;
  const raw = await loadState().catch(() => null);
  if (!raw) return;
  const cur = useStore.getState().s;
  const merged = mergeStates(cur, normalizeState(raw));
  if (JSON.stringify(merged) !== JSON.stringify(cur) && useStore.getState().s === cur) useStore.getState().replace(merged, undefined, true);
});

/** Desfaz a ação (before → after) sobre o estado atual, preservando o que mudou depois por
 *  sincronização. Devolve null se algum item da ação já foi mexido de novo. */
function revert(cur: State, before: State, after: State, now: number): State | null {
  const out: State = { ...cur, del: { ...cur.del } };
  for (const k of ["games", "players", "matches", "wishlist"] as ListKey[]) {
    const bm = new Map((before[k] as { id: ID; u: number }[]).map((x) => [x.id, x]));
    const am = new Map((after[k] as { id: ID; u: number }[]).map((x) => [x.id, x]));
    const cm = new Map((cur[k] as { id: ID; u: number }[]).map((x) => [x.id, x]));
    const touched = new Set<ID>();
    for (const [id, x] of am) if (bm.get(id) !== x) touched.add(id);
    for (const id of bm.keys()) if (!am.has(id)) touched.add(id);
    if (!touched.size) continue;
    for (const id of touched) if (cm.get(id) !== am.get(id)) return null; // mexido depois
    let list = (cur[k] as { id: ID; u: number }[]).filter((x) => !touched.has(x.id) || bm.has(x.id));
    list = list.map((x) => (touched.has(x.id) ? { ...bm.get(x.id)!, u: now } : x));
    for (const id of touched) {
      if (bm.has(id) && !cm.has(id)) {
        // volta para a posição original
        const orig = (before[k] as { id: ID }[]).findIndex((x) => x.id === id);
        list.splice(Math.min(orig, list.length), 0, { ...bm.get(id)!, u: now });
      }
      if (bm.has(id)) delete out.del[`${k}:${id}`]; else out.del[`${k}:${id}`] = now;
    }
    (out as unknown as Record<string, unknown>)[k] = list;
  }
  if (before.profile !== after.profile) {
    if (cur.profile !== after.profile) return null;
    out.profile = { ...before.profile, u: now };
  }
  return out;
}

/* ------------------------------ ações ------------------------------ */

const now = tick;
const up = <T extends { id: ID }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
const tomb = (s: State, k: ListKey, ids: ID[]) => {
  const d = { ...s.del }; ids.forEach((id) => (d[`${k}:${id}`] = now())); return d;
};

export const actions = {
  saveGame(g: Game, isNew: boolean) {
    useStore.getState().commit((s) => ({ ...s, games: up(s.games, { ...g, u: now() }) }), { toast: isNew ? "Jogo adicionado à coleção" : "Jogo atualizado" });
  },
  addGames(gs: Game[]) {
    useStore.getState().commit((s) => ({ ...s, games: [...s.games, ...gs.map((g) => ({ ...g, u: now() }))] }));
  },
  deleteGame(id: ID) {
    useStore.getState().commit((s) => {
      const mids = s.matches.filter((m) => m.gameId === id).map((m) => m.id);
      return { ...s, games: s.games.filter((g) => g.id !== id), matches: s.matches.filter((m) => m.gameId !== id), del: { ...tomb(s, "games", [id]), ...tomb(s, "matches", mids) } };
    }, { toast: "Jogo excluído", undo: true });
  },
  toggleFavorite(id: ID) {
    useStore.getState().commit((s) => ({ ...s, games: s.games.map((g) => (g.id === id ? { ...g, favorite: !g.favorite, u: now() } : g)) }));
  },
  savePlayer(p: Player, isNew: boolean) {
    useStore.getState().commit((s) => {
      const next = { ...s, players: up(s.players, { ...p, u: now() }) };
      if (p.id === "me") next.profile = { ...s.profile, name: p.name, photo: p.photo, u: now() };
      return next;
    }, { toast: isNew ? "Jogador adicionado" : "Jogador atualizado" });
  },
  addPlayers(ps: Player[]) {
    useStore.getState().commit((s) => ({ ...s, players: [...s.players, ...ps.map((p) => ({ ...p, u: now() }))] }));
  },
  archivePlayer(id: ID) {
    useStore.getState().commit((s) => ({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, archived: true, u: now() } : p)) }), { toast: "Jogador removido", undo: true });
  },
  restorePlayer(id: ID) {
    useStore.getState().commit((s) => ({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, archived: false, u: now() } : p)) }), { toast: "Jogador de volta à lista" });
  },
  registerMatches(ms: Match[], quiet = false) {
    useStore.getState().commit((s) => ({ ...s, matches: [...s.matches, ...ms.map((m) => ({ ...m, u: now() }))] }),
      { toast: quiet ? undefined : ms.length > 1 ? `${ms.length} partidas registradas` : "Partida registrada", undo: true });
  },
  updateMatch(m: Match) {
    useStore.getState().commit((s) => ({ ...s, matches: up(s.matches, { ...m, u: now() }) }), { toast: "Partida atualizada" });
  },
  deleteMatches(ids: ID[]) {
    useStore.getState().commit((s) => ({ ...s, matches: s.matches.filter((m) => !ids.includes(m.id)), del: tomb(s, "matches", ids) }),
      { toast: ids.length > 1 ? `${ids.length} partidas excluídas` : "Partida excluída", undo: true });
  },
  saveWish(w: WishItem) {
    useStore.getState().commit((s) => ({ ...s, wishlist: up(s.wishlist, { ...w, u: now() }) }));
  },
  deleteWish(id: ID) {
    useStore.getState().commit((s) => ({ ...s, wishlist: s.wishlist.filter((w) => w.id !== id), del: tomb(s, "wishlist", [id]) }), { toast: "Removido da lista", undo: true });
  },
  /** Ganhei o jogo da lista: vira jogo da coleção. */
  wishToCollection(w: WishItem, game: Game) {
    useStore.getState().commit((s) => ({ ...s, wishlist: s.wishlist.filter((x) => x.id !== w.id), games: [...s.games, { ...game, u: now() }], del: tomb(s, "wishlist", [w.id]) }),
      { toast: `${game.name} entrou na coleção`, undo: true });
  },
  setCategories(categories: string[], renamed?: { from: string; to: string | null }) {
    useStore.getState().commit((s) => {
      const t = now();
      const catU = { ...(s.catU || {}) }, del = { ...s.del };
      categories.filter((c) => !s.categories.includes(c)).forEach((c) => { catU[c] = t; });
      s.categories.filter((c) => !categories.includes(c)).forEach((c) => { del[`cat:${c}`] = t; });
      return {
      ...s, categories: [...new Set(categories)], catU, del,
      games: renamed ? s.games.map((g) => g.categories.includes(renamed.from)
        ? { ...g, categories: renamed.to ? g.categories.map((c) => (c === renamed.from ? renamed.to! : c)) : g.categories.filter((c) => c !== renamed.from), u: t } : g) : s.games,
      };
    });
  },
  finishOnboarding(name: string, photo: ID | null, games: Game[], players: Player[]) {
    useStore.getState().commit((s) => {
      const t = now();
      const finalName = name.trim() || "Eu";
      return {
        ...s, onboardingDone: true, profile: { name: finalName, photo, u: t },
        players: [...s.players.map((p) => (p.id === "me" ? { ...p, name: finalName, photo, u: t } : p)), ...players.map((p) => ({ ...p, u: t }))],
        games: [...s.games, ...games.map((g) => ({ ...g, u: t }))],
      };
    });
  },
  newGame(partial: Partial<Game> & { name: string }): Game {
    return {
      id: `game_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, publisher: "", year: null, minPlayers: 0, maxPlayers: 0, // 0 = não informado
      duration: 45, categories: [], ownerId: null, cover: null, favorite: false, status: "tenho", expansions: [], modes: [], notes: "",
      createdAt: todayISO(), u: now(), ...partial,
    };
  },
};
