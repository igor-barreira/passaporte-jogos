import { registerSW } from "virtual:pwa-register";

/* Atualização do app.
   1) O service worker procura versão nova ao abrir, ao voltar para o app e a cada 30 min
      (autoUpdate recarrega sozinho quando acha).
   2) Reforço para celular (app instalado às vezes fica preso na versão velha): compara o
      arquivo principal do site no ar com o que está rodando; se mudou e o service worker
      não trocou em alguns segundos, limpa o cache e recarrega. Assim capas e telas novas
      chegam no celular igual chegam no computador. */

const BASE = import.meta.env.BASE_URL;
let reg: ServiceWorkerRegistration | undefined;

/** Nome do arquivo principal que está rodando agora (ex.: C2HOwl-f). */
export function appVersion(): string {
  const src = [...document.querySelectorAll<HTMLScriptElement>("script[type=module][src]")].map((s) => s.src).find((s) => /assets\/index-[^/]+\.js/.test(s)) ?? "";
  return src.match(/index-([^/.]+)\.js/)?.[1] ?? "dev";
}

async function liveVersion(): Promise<string | null> {
  try {
    const r = await fetch(`${BASE}index.html?v=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return null;
    return (await r.text()).match(/assets\/index-([^/."]+)\.js/)?.[1] ?? null;
  } catch { return null; }
}

/** Joga fora o cache do app e abre a versão do site no ar. Os dados (partidas, fotos) não são tocados. */
export async function hardUpdate() {
  try {
    const regs = await navigator.serviceWorker?.getRegistrations();
    await Promise.all((regs ?? []).map((r) => r.unregister()));
    const keys = await caches?.keys();
    await Promise.all((keys ?? []).map((k) => caches.delete(k)));
  } catch { /* segue para o reload */ }
  location.reload();
}

let checking = false;
export async function checkForUpdate(force = false): Promise<"atual" | "atualizando" | "offline"> {
  if (!navigator.onLine) return "offline";
  if (checking) return "atualizando";
  const cur = appVersion();
  if (cur === "dev") return "atual";
  checking = true;
  try {
    const live = await liveVersion();
    if (!live) return "offline";
    if (live === cur) { sessionStorage.removeItem("pj-upd"); return "atual"; }
    // já recarreguei para essa versão nesta sessão e não pegou (site ainda publicando): não entra em laço
    if (!force && sessionStorage.getItem("pj-upd") === live) return "atual";
    sessionStorage.setItem("pj-upd", live);
    await reg?.update().catch(() => {});
    // o autoUpdate recarrega sozinho; se em 5 s não aconteceu, força
    setTimeout(() => { void hardUpdate(); }, 5000);
    return "atualizando";
  } finally { checking = false; }
}

export function initPwa() {
  if (!("serviceWorker" in navigator)) return;
  registerSW({
    immediate: true,
    onRegisteredSW(_url, r) {
      reg = r;
      const check = () => { if (navigator.onLine) { r?.update().catch(() => {}); void checkForUpdate(); } };
      setTimeout(check, 3000);
      setInterval(check, 30 * 60 * 1000);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    },
  });
}
