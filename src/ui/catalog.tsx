import { useStore, actions } from "../store/store";
import { GAME_CATALOG, type Preset } from "../lib/presets";
import { normalize } from "../lib/util";
import type { Game, GameStatus } from "../lib/types";
import { go } from "../store/router";
import { Sheet } from "./ui";
import { GameCover } from "./ui";
import { Check, Plus, Bookmark } from "lucide-react";
import { uid } from "../lib/util";
import { todayISO } from "../lib/dates";

/** Jogos do catálogo que ainda não estão na coleção da pessoa. */
export function useCatalogMissing(): Preset[] {
  const games = useStore((x) => x.s.games);
  const have = new Set(games.map((g) => normalize(g.name)));
  return GAME_CATALOG.filter((p) => !have.has(normalize(p.name))).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export function addFromCatalog(p: Preset, status: GameStatus, toast = false): Game {
  const g = actions.newGame({ name: p.name, minPlayers: p.minPlayers, maxPlayers: p.maxPlayers, duration: p.duration, categories: [...p.categories], status });
  if (toast) useStore.getState().commit((s) => ({ ...s, games: [...s.games, g] }), { toast: `${p.name} na coleção`, undo: true });
  else actions.addGames([g]);
  return g;
}

/** Cartão apagado (sem saturação) de um jogo que a pessoa ainda não tem. */
export function CatalogCard({ preset, onClick }: { preset: Preset; onClick: () => void }) {
  return (
    <div className="group relative">
      <button type="button" onClick={onClick} className="block text-left w-full">
        <div className="relative aspect-square rounded-xl overflow-hidden border-2 border-dashed border-line transition-[filter,opacity,transform] duration-200 [filter:grayscale(0.65)] opacity-70 group-hover:[filter:grayscale(0.2)] group-hover:opacity-95 group-active:scale-[0.97]">
          <GameCover game={{ name: preset.name }} label={false} className="absolute inset-0 w-full h-full" />
        </div>
        <div className="mt-2 px-0.5 opacity-75">
          <div className="font-semibold text-[15px] leading-tight truncate">{preset.name}</div>
          <div className="text-xs text-muted">Não tenho</div>
        </div>
      </button>
      {/* "+" adiciona direto na coleção, com Desfazer embaixo */}
      <button type="button" onClick={() => addFromCatalog(preset, "tenho", true)} aria-label={`Adicionar ${preset.name} à coleção`} title="Adicionar à coleção"
        className="absolute top-1.5 right-1.5 w-9 h-9 rounded-full bg-paper text-navy-ink flex items-center justify-center shadow-md border border-line hover:bg-stamp hover:text-white hover:border-stamp active:scale-90 transition-[transform,background-color,color]">
        <Plus size={18} />
      </button>
    </div>
  );
}

/** Janela ao tocar num jogo apagado: marcar que tem, registrar partida ou pôr na lista. */
export function CatalogSheet({ preset, onClose }: { preset: Preset; onClose: () => void }) {
  const open = useStore((x) => x.open);
  const wishlist = useStore((x) => x.s.wishlist);
  const onList = wishlist.some((w) => normalize(w.name) === normalize(preset.name));
  return (
    <Sheet title={preset.name} onClose={onClose}>
      <div className="flex gap-4 items-center mb-5">
        <GameCover game={{ name: preset.name }} label={false} className="w-24 h-24 rounded-xl pixel-box shrink-0" />
        <p className="text-sm text-muted">Esse jogo ainda não está na sua coleção. Ele fica colorido quando você marca que tem ou registra uma partida.</p>
      </div>
      <div className="grid gap-2">
        <button className="btn btn-stamp w-full" onClick={() => { const g = addFromCatalog(preset, "tenho"); onClose(); go({ name: "jogo", id: g.id }); }}><Check size={18} /> Tenho esse jogo</button>
        <button className="btn btn-primary w-full" onClick={() => { const g = addFromCatalog(preset, "joguei"); onClose(); setTimeout(() => open({ kind: "wizard", gameId: g.id }), 50); }}><Plus size={18} /> Registrar partida</button>
        <button className="btn btn-outline w-full" disabled={onList} onClick={() => { actions.saveWish({ id: uid("wish"), name: preset.name, priority: "media", notes: "", createdAt: todayISO(), u: 0 }); onClose(); }}>
          <Bookmark size={18} /> {onList ? "Já está em Quero jogar" : "Quero jogar"}
        </button>
      </div>
    </Sheet>
  );
}
