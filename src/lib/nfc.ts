import { useEffect, useState } from "react";
import { useStore } from "../store/store";
import { useHash } from "../store/router";
import { useCloud } from "../cloud/cloud";
import { GAME_CATALOG } from "./presets";
import { normalize } from "./util";
import { addFromCatalog } from "../ui/catalog";

/* Tags NFC: cada caixa de jogo leva uma tag com o link #/nfc/<jogo>. Ao encostar o celular,
   o app abre o registro de partida com o jogo já escolhido. O link usa o nome do jogo (e não o
   código interno) para funcionar em qualquer aparelho e conta; renomear o jogo pede tag nova. */

/** Endereço publicado (a tag sempre aponta para o site no ar, mesmo configurando no teste local). */
export const SITE = "https://igor-barreira.github.io/passaporte-jogos/";
export const gameSlug = (name: string) => normalize(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export const nfcLink = (name: string) => `${SITE}#/nfc/${gameSlug(name)}`;

const LS = "pj-nfc";
const MAX_AGE = 10 * 60 * 1000; // o pedido vale 10 min (dá tempo de entrar na conta)

function takeFromHash() {
  const m = location.hash.match(/^#\/nfc\/([a-z0-9-]+)/);
  if (!m) return;
  localStorage.setItem(LS, JSON.stringify({ k: m[1], t: Date.now() }));
  history.replaceState(null, "", location.pathname + location.search + "#/");
  dispatchEvent(new HashChangeEvent("hashchange"));
}
function pending(): { k: string; t: number } | null {
  try {
    const p = JSON.parse(localStorage.getItem(LS) || "null");
    if (p && Date.now() - p.t < MAX_AGE) return p;
  } catch { /* vazio */ }
  localStorage.removeItem(LS);
  return null;
}

/** Abre o registro de partida quando o app foi aberto por uma tag. */
export function useNfcLink() {
  const hash = useHash();
  const ready = useStore((s) => s.ready);
  const done = useStore((s) => s.s.onboardingDone || s.s.games.length > 0 || s.s.matches.length > 0);
  const games = useStore((s) => s.s.games);
  const phase = useCloud((c) => c.phase);
  const savedAt = useCloud((c) => c.savedAt);
  const [tick, setTick] = useState(0);

  useEffect(() => { takeFromHash(); }, [hash]);
  useEffect(() => {
    const p = pending();
    if (!p || !ready || !done) return;
    const st = useStore.getState();
    const g = games.find((x) => x.id === p.k || gameSlug(x.name) === p.k);
    if (g) { localStorage.removeItem(LS); st.open({ kind: "wizard", gameId: g.id }); return; }
    // a coleção ainda pode estar chegando da nuvem: espera até 8 s antes de desistir
    const syncing = phase === "loading" || (phase === "on" && savedAt === 0);
    if (syncing && Date.now() - p.t < 8000) { const t = setTimeout(() => setTick((n) => n + 1), 700); return () => clearTimeout(t); }
    localStorage.removeItem(LS);
    const preset = GAME_CATALOG.find((x) => gameSlug(x.name) === p.k);
    if (preset) {
      const ng = addFromCatalog(preset, "tenho");
      st.open({ kind: "wizard", gameId: ng.id });
      st.showToast(`${preset.name} entrou na sua coleção`);
    } else {
      st.open({ kind: "wizard" });
      st.showToast("O jogo desta tag não está na sua coleção", "warn");
    }
  }, [hash, ready, done, games, phase, savedAt, tick]);
}

/** Gravar direto pelo navegador: só o Chrome do Android tem (o iPhone usa um app de NFC). */
export const canWriteNfc = () => typeof window !== "undefined" && "NDEFReader" in window;
export async function writeNfc(url: string, signal?: AbortSignal) {
  const W = (window as unknown as { NDEFReader: new () => { write: (m: unknown, o?: unknown) => Promise<void> } }).NDEFReader;
  await new W().write({ records: [{ recordType: "url", data: url }] }, { signal });
}
