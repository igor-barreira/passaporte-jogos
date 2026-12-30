import { useSyncExternalStore } from "react";

/* Rotas por hash (#/colecao, #/jogo/<id>…): funcionam no GitHub Pages sem servidor
   e o botão voltar do celular navega entre as telas. */

export type Route =
  | { name: "inicio" } | { name: "colecao"; tab?: "jogos" | "quero" } | { name: "jogo"; id: string }
  | { name: "diario" } | { name: "perfil" } | { name: "jogadores" } | { name: "jogador"; id: string }
  | { name: "estatisticas" } | { name: "conquistas" } | { name: "config" } | { name: "turma"; id?: string } | { name: "conta" } | { name: "atelie" } | { name: "admin" } | { name: "nfc" };

export function parse(hash: string): Route {
  const [, a, b] = hash.replace(/^#/, "").split("/");
  switch (a) {
    case "colecao": return { name: "colecao", tab: b === "quero" ? "quero" : "jogos" };
    case "jogo": return b ? { name: "jogo", id: decodeURIComponent(b) } : { name: "colecao" };
    case "diario": return { name: "diario" };
    case "perfil": return { name: "perfil" };
    case "jogadores": return { name: "jogadores" };
    case "jogador": return b ? { name: "jogador", id: decodeURIComponent(b) } : { name: "jogadores" };
    case "estatisticas": return { name: "estatisticas" };
    case "conquistas": return { name: "conquistas" };
    case "config": return { name: "config" };
    case "turma": return b ? { name: "turma", id: decodeURIComponent(b) } : { name: "turma" };
    case "entrar": case "u": return { name: "turma" };
    case "conta": return { name: "conta" };
    case "atelie": return { name: "atelie" };
    case "admin": return { name: "admin" };
    case "nfc": return b ? { name: "inicio" } : { name: "nfc" }; // #/nfc/<jogo> = tag (lib/nfc)
    default: return { name: "inicio" };
  }
}

export function href(r: Route): string {
  switch (r.name) {
    case "inicio": return "#/";
    case "colecao": return r.tab === "quero" ? "#/colecao/quero" : "#/colecao";
    case "jogo": return `#/jogo/${encodeURIComponent(r.id)}`;
    case "jogador": return `#/jogador/${encodeURIComponent(r.id)}`;
    case "turma": return r.id ? `#/turma/${encodeURIComponent(r.id)}` : "#/turma";
    default: return `#/${r.name}`;
  }
}

export function go(r: Route, replace = false) {
  const h = href(r);
  if (location.hash === h) return;
  if (replace) history.replaceState(null, "", h);
  else location.hash = h;
  if (replace) dispatchEvent(new HashChangeEvent("hashchange"));
}

const subscribe = (cb: () => void) => { addEventListener("hashchange", cb); return () => removeEventListener("hashchange", cb); };
export function useHash() {
  return useSyncExternalStore(subscribe, () => location.hash);
}
export function useRoute(): Route {
  return parse(useHash());
}
