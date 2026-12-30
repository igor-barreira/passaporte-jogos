import { useEffect, useState } from "react";
import { useStore } from "../store/store";
import { useHash } from "../store/router";
import { create } from "zustand";
import { useCloud, social } from "../cloud/cloud";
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

/* iPhone: a tag abre no Safari, nunca no app da tela de início. Então o Safari passa o jogo
   para o app pela conta (social.nfcEnviar) e mostra "abra o Passaporte"; o app instalado
   escuta (nfcOuvir) e abre o registro. */
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const AQUI = "pj-nfc-aqui";
const handoffMode = () => isIOS() && !isStandalone() && !sessionStorage.getItem(AQUI);

export type HandoffSt = "enviando" | "pronto" | "conta" | "erro";
export const useHandoff = create<{ k: string | null; st: HandoffSt; n: number }>(() => ({ k: null, st: "enviando", n: 0 }));
/** Registrar no próprio Safari (botão da tela de passagem). */
export function registrarAqui(k: string) {
  sessionStorage.setItem(AQUI, "1");
  localStorage.setItem(LS, JSON.stringify({ k, t: Date.now() }));
  useHandoff.setState((s) => ({ k: null, n: s.n + 1 }));
  void social((e) => e.nfcLimpar()).catch(() => {});
}
export function fecharPassagem() { localStorage.removeItem(LS); useHandoff.setState({ k: null }); }

/** Abre o registro de partida quando o app foi aberto por uma tag. */
export function useNfcLink() {
  const hash = useHash();
  const ready = useStore((s) => s.ready);
  const done = useStore((s) => s.s.onboardingDone || s.s.games.length > 0 || s.s.matches.length > 0);
  const games = useStore((s) => s.s.games);
  const phase = useCloud((c) => c.phase);
  const savedAt = useCloud((c) => c.savedAt);
  const soc = useCloud((c) => c.social);
  const [tick, setTick] = useState(0);
  const again = useHandoff((h) => h.n);

  useEffect(() => { takeFromHash(); }, [hash]);

  // app instalado: pega o jogo que o Safari deixou na conta
  useEffect(() => {
    if (!isStandalone() || soc !== "on") return;
    let un: (() => void) | undefined, alive = true;
    void social((e) => e.nfcOuvir((k) => { localStorage.setItem(LS, JSON.stringify({ k, t: Date.now() })); setTick((n) => n + 1); }))
      .then((u) => { if (alive) un = u; else u(); }).catch(() => {});
    return () => { alive = false; un?.(); };
  }, [soc]);

  useEffect(() => {
    const p = pending();
    if (!p) return;
    if (handoffMode()) {
      if (phase === "signedOut" || phase === "off" || phase === "error") { useHandoff.setState({ k: p.k, st: "conta" }); return; }
      useHandoff.setState({ k: p.k, st: "enviando" });
      if (phase !== "on" || soc === "off" || soc === "loading") return; // espera a conta ligar
      localStorage.removeItem(LS);
      social((e) => e.nfcEnviar(p.k)).then(() => useHandoff.setState({ k: p.k, st: "pronto" }), () => useHandoff.setState({ k: p.k, st: "erro" }));
      return;
    }
    if (!ready || !done) return;
    sessionStorage.removeItem(AQUI);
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
  }, [hash, ready, done, games, phase, savedAt, soc, tick, again]);
}

/** Nome para mostrar a partir do código da tag. */
export function nomeDaTag(k: string) {
  return useStore.getState().s.games.find((g) => gameSlug(g.name) === k)?.name ?? GAME_CATALOG.find((p) => gameSlug(p.name) === k)?.name ?? k.replace(/-/g, " ");
}

/** Gravar direto pelo navegador: só o Chrome do Android tem (o iPhone usa um app de NFC). */
export const canWriteNfc = () => typeof window !== "undefined" && "NDEFReader" in window;
export async function writeNfc(url: string, signal?: AbortSignal) {
  const W = (window as unknown as { NDEFReader: new () => { write: (m: unknown, o?: unknown) => Promise<void> } }).NDEFReader;
  await new W().write({ records: [{ recordType: "url", data: url }] }, { signal });
}
