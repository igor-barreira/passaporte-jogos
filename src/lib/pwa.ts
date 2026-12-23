import { registerSW } from "virtual:pwa-register";

/* Atualização do app: o navegador só procura versão nova ao abrir a página.
   Aqui ele também procura ao voltar para a aba/app e a cada 30 min; quando
   acha, troca sozinho (autoUpdate recarrega a página na versão nova). */
export function initPwa() {
  if (!("serviceWorker" in navigator)) return;
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
      setInterval(check, 30 * 60 * 1000);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    },
  });
}
