/* Configuração do Firebase (a "turma"). Estes valores não são segredo: o que
   protege os dados são as regras em firestore.rules e o login de cada pessoa.
   Preencher com o que o console do Firebase mostra em "Configuração do app da Web". */
export const FIREBASE_CONFIG: Record<string, string> | null = {
  apiKey: "AIzaSyBPF28Kkq1Of236_tQOUm1fNTDMR1BOgO8",
  authDomain: "passaporte-jogos.firebaseapp.com",
  projectId: "passaporte-jogos",
  storageBucket: "passaporte-jogos.firebasestorage.app",
  messagingSenderId: "524433610665",
  appId: "1:524433610665:web:023352a3a9484dcee456b8",
};

/** Quem vê a página de administração (#/admin) com todos os perfis. Tem que ser o mesmo
   e-mail que está em firestore.rules (isAdmin), senão a página abre mas o servidor recusa. */
export const ADMIN_EMAILS: string[] = ["__ADMIN_EMAIL__"];

/** Testes locais: ?emu=1 na URL usa o simulador do Firebase (localhost). */
export const USE_EMULATOR = typeof location !== "undefined" && (new URLSearchParams(location.search).has("emu") || localStorage.getItem("pj-emu") === "1");

export const cloudConfig = () =>
  USE_EMULATOR ? { apiKey: "demo-key", authDomain: "localhost", projectId: "demo-passaporte", appId: "demo" } : FIREBASE_CONFIG;
