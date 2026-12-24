import { normalize } from "./util";

/* Capas que já vêm com o app (public/capas), achadas pelo nome do jogo.
   A capa que a pessoa sobe no jogo sempre tem prioridade. */
const COVERS: Record<string, string[]> = {
  "ticket-to-ride-europa": ["ticket to ride europa", "ticket to ride europe", "ticket to ride"],
  sequence: ["sequence", "sequência", "sequencia"],
  "quiplash-3": ["quiplash 3", "quiplash"],
  "lego-party": ["lego party", "lego party!"],
  catan: ["catan", "colonos de catan", "catan console edition"],
  "drawful-2": ["drawful 2", "drawful"],
  "rebel-princess": ["rebel princess"],
  zombicide: ["zombicide", "zombicide 2a edição", "zombicide 2ª edição"],
  munchkin: ["munchkin"],
  "boggle-party": ["boggle party", "boggle"],
  "fibbage-4": ["fibbage 4", "fibbage"],
  impostores: ["impostores", "jackbox impostores", "os penetras", "penetras"],
  uno: ["uno"],
  azul: ["azul"],
  dixit: ["dixit"],
  "flip-7": ["flip 7", "flip seven"],
  "banco-imobiliario": ["banco imobiliário", "banco imobiliario", "monopoly"],
  perfil: ["perfil", "perfil 6", "perfil 7"],
  detetive: ["detetive", "clue", "cluedo"],
  war: ["war"],
  "imagem-e-acao": ["imagem & ação", "imagem e ação", "imagem e acao", "imagem & acao", "imagem & ação 2", "imagem e ação 2"],
  baralho: ["jogos de baralho", "jogo de baralho", "baralho", "truco", "buraco", "cacheta", "pife", "pif paf", "rouba monte", "burro", "copas", "21", "blackjack", "poker", "tranca", "canastra"],
};
const INDEX = new Map<string, string>();
for (const [file, names] of Object.entries(COVERS)) for (const n of names) INDEX.set(normalize(n), file);

export function builtinCover(name: string): string | null {
  const f = INDEX.get(normalize(name));
  return f ? `${import.meta.env.BASE_URL}capas/${f}.webp` : null;
}
