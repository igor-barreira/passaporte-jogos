/* Configuração do Firebase (a "turma"). Estes valores não são segredo: o que
   protege os dados são as regras em firestore.rules e o login de cada pessoa.
   Preencher com o que o console do Firebase mostra em "Configuração do app da Web". */
export const FIREBASE_CONFIG: Record<string, string> | null = null;

/** Testes locais: ?emu=1 na URL usa o simulador do Firebase (localhost). */
export const USE_EMULATOR = typeof location !== "undefined" && (new URLSearchParams(location.search).has("emu") || localStorage.getItem("pj-emu") === "1");

export const cloudConfig = () =>
  USE_EMULATOR ? { apiKey: "demo-key", authDomain: "localhost", projectId: "demo-passaporte", appId: "demo" } : FIREBASE_CONFIG;
