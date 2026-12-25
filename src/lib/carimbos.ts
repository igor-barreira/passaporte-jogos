/* CARIMBOS: moldura (nível) + desenho (conquista) + cor (tema). O nome e a data são escritos pelo app.
   Nova conquista = uma linha em FAMILIAS (o `id` é o nome do arquivo do desenho).
   As artes entram com `npm run carimbos` (scripts/carimbos.py), que lê os ids daqui: manter `id: "..."` e `tema: "..."` na mesma linha. */
import { ARTE } from "./carimbosArte";

export type TemaId = "jornada" | "gloria" | "mesa" | "colecao" | "ritmo" | "estilos" | "facanhas";
export interface Tema { id: TemaId; nome: string; frase: string; cor: string }
export const TEMAS: Tema[] = [
  { id: "jornada", nome: "Jornada", frase: "O quanto você já jogou", cor: "#3C5A7F" },
  { id: "gloria", nome: "Glória", frase: "Vitórias e domínio", cor: "#B03F28" },
  { id: "mesa", nome: "Mesa", frase: "Com quem você joga", cor: "#56732F" },
  { id: "colecao", nome: "Coleção", frase: "Seus jogos e memórias", cor: "#7A4022" },
  { id: "ritmo", nome: "Ritmo", frase: "Com que frequência você joga", cor: "#6B4E7A" },
  { id: "estilos", nome: "Estilos", frase: "O tipo de jogador que você é", cor: "#1F6B6A" },
  { id: "facanhas", nome: "Façanhas", frase: "Momentos raros, nível único", cor: "#33353B" },
];
export const temaDe = (id: TemaId) => TEMAS.find((t) => t.id === id)!;

export const RARIDADES = [
  { nome: "Comum", cor: "#6B6F79" }, { nome: "Incomum", cor: "#4B7A2B" }, { nome: "Raro", cor: "#2F5F9E" }, { nome: "Épico", cor: "#7B3FA0" }, { nome: "Lendário", cor: "#9A600C" },
] as const;

/** Acumulado das partidas (calculado em achievements.ts). */
export interface Running {
  total: number; hours: number; distinctGames: number; maxSameGame: number;
  wins: number; winStreak: number; gamesWon: number; maxWinsSameGame: number; maxWinsVsPlayer: number;
  distinctPeople: number; maxWithPlayer: number; coopWins: number; bigTables: number;
  owned: number; ownedPlayed: number; withPhotos: number; withNotes: number;
  weekStreak: number; maxSameDay: number; maxWeekend: number; maxDaysInMonth: number;
  styles: Record<string, number>;
  closeLoss: number; soloWins: number; debutWin: number; hatTrick: number; rematch: number; lastPlaces: number; newYear: number; worldTour: number;
}

export type AchIcon =
  | "trophy" | "dice" | "library" | "hourglass" | "swords" | "skull" | "crown" | "compass" | "medal" | "frown" | "handshake" | "calendar" | "flame" | "stamp"
  | "book" | "moon" | "users" | "camera" | "user" | "star" | "pen" | "search" | "cards" | "party" | "home" | "chess" | "globe" | "rotate" | "sparkles" | "shelf" | "sun";

export interface Familia {
  id: string; tema: TemaId; nome: string; icon: AchIcon;
  /** 1 fácil · 2 média · 3 difícil (com o nível, define a raridade) */
  dif: 1 | 2 | 3;
  /** meta de cada nível: 3 metas = níveis I, II e III; 1 meta = carimbo único */
  metas: number[];
  texto: (n: number) => string;
  valor: (r: Running) => number;
}
const estilo = (cat: string) => (r: Running) => r.styles[cat] ?? 0;

export const FAMILIAS: Familia[] = [
  { id: "aventureiro", tema: "jornada", nome: "Aventureiro", icon: "dice", dif: 1, metas: [10, 50, 200], texto: (n) => `Jogue ${n} partidas.`, valor: (r) => r.total },
  { id: "maratonista", tema: "jornada", nome: "Maratonista", icon: "hourglass", dif: 1, metas: [10, 50, 200], texto: (n) => `Some ${n} horas de jogo.`, valor: (r) => r.hours },
  { id: "explorador", tema: "jornada", nome: "Explorador", icon: "compass", dif: 2, metas: [5, 15, 40], texto: (n) => `Jogue ${n} jogos diferentes.`, valor: (r) => r.distinctGames },
  { id: "fiel", tema: "jornada", nome: "Página cheia", icon: "book", dif: 2, metas: [8, 16, 32], texto: (n) => `Jogue ${n} vezes o mesmo jogo.`, valor: (r) => r.maxSameGame },

  { id: "campeao", tema: "gloria", nome: "Campeão", icon: "trophy", dif: 1, metas: [1, 25, 100], texto: (n) => (n === 1 ? "Vença sua primeira partida." : `Vença ${n} partidas.`), valor: (r) => r.wins },
  { id: "invicto", tema: "gloria", nome: "Invicto", icon: "flame", dif: 3, metas: [3, 5, 10], texto: (n) => `Vença ${n} partidas seguidas.`, valor: (r) => r.winStreak },
  { id: "conquistador", tema: "gloria", nome: "Conquistador", icon: "medal", dif: 2, metas: [3, 10, 25], texto: (n) => `Vença em ${n} jogos diferentes.`, valor: (r) => r.gamesWon },
  { id: "dominador", tema: "gloria", nome: "Dominador", icon: "crown", dif: 2, metas: [4, 10, 25], texto: (n) => `Vença ${n} vezes o mesmo jogo.`, valor: (r) => r.maxWinsSameGame },
  { id: "carrasco", tema: "gloria", nome: "Carrasco", icon: "skull", dif: 2, metas: [5, 15, 40], texto: (n) => `Vença a mesma pessoa ${n} vezes.`, valor: (r) => r.maxWinsVsPlayer },

  { id: "anfitriao", tema: "mesa", nome: "Anfitrião", icon: "users", dif: 1, metas: [5, 12, 30], texto: (n) => `Jogue com ${n} pessoas diferentes.`, valor: (r) => r.distinctPeople },
  { id: "arqui-inimigo", tema: "mesa", nome: "Arqui-inimigo", icon: "swords", dif: 1, metas: [10, 30, 100], texto: (n) => `Jogue ${n} partidas com a mesma pessoa.`, valor: (r) => r.maxWithPlayer },
  { id: "time-campeao", tema: "mesa", nome: "Time campeão", icon: "handshake", dif: 2, metas: [3, 10, 30], texto: (n) => `Vença ${n} partidas em equipe.`, valor: (r) => r.coopWins },
  { id: "mesa-cheia", tema: "mesa", nome: "Mesa cheia", icon: "party", dif: 2, metas: [1, 5, 20], texto: (n) => (n === 1 ? "Jogue uma partida com 6 ou mais pessoas." : `Jogue ${n} partidas com 6 ou mais pessoas.`), valor: (r) => r.bigTables },

  { id: "colecionador", tema: "colecao", nome: "Colecionador", icon: "library", dif: 2, metas: [5, 15, 40], texto: (n) => `Tenha ${n} jogos na coleção.`, valor: (r) => r.owned },
  { id: "estante-viva", tema: "colecao", nome: "Estante viva", icon: "shelf", dif: 2, metas: [5, 12, 30], texto: (n) => `Jogue ${n} dos jogos que você tem.`, valor: (r) => r.ownedPlayed },
  { id: "fotografo", tema: "colecao", nome: "Fotógrafo", icon: "camera", dif: 1, metas: [3, 15, 50], texto: (n) => `Guarde fotos de ${n} partidas.`, valor: (r) => r.withPhotos },
  { id: "cronista", tema: "colecao", nome: "Cronista", icon: "pen", dif: 1, metas: [3, 15, 50], texto: (n) => `Escreva o que aconteceu em ${n} partidas.`, valor: (r) => r.withNotes },

  { id: "ritual", tema: "ritmo", nome: "Ritual", icon: "calendar", dif: 3, metas: [3, 8, 26], texto: (n) => `Jogue ${n} semanas seguidas.`, valor: (r) => r.weekStreak },
  { id: "noite-longa", tema: "ritmo", nome: "Noite longa", icon: "moon", dif: 1, metas: [3, 6, 10], texto: (n) => `Jogue ${n} partidas no mesmo dia.`, valor: (r) => r.maxSameDay },
  { id: "fim-de-semana", tema: "ritmo", nome: "Fim de semana", icon: "sun", dif: 1, metas: [5, 10, 15], texto: (n) => `Jogue ${n} partidas no mesmo fim de semana.`, valor: (r) => r.maxWeekend },
  { id: "viciado", tema: "ritmo", nome: "Viciado", icon: "stamp", dif: 2, metas: [4, 8, 15], texto: (n) => `Jogue em ${n} dias do mesmo mês.`, valor: (r) => r.maxDaysInMonth },

  { id: "estrategista", tema: "estilos", nome: "Estrategista", icon: "chess", dif: 1, metas: [5, 20, 60], texto: (n) => `Jogue ${n} partidas de estratégia.`, valor: estilo("Estratégia") },
  { id: "festeiro", tema: "estilos", nome: "Festeiro", icon: "sparkles", dif: 1, metas: [5, 20, 60], texto: (n) => `Jogue ${n} partidas de party game.`, valor: estilo("Party game") },
  { id: "detetive", tema: "estilos", nome: "Detetive", icon: "search", dif: 1, metas: [5, 20, 60], texto: (n) => `Jogue ${n} partidas de dedução.`, valor: estilo("Dedução") },
  { id: "carteador", tema: "estilos", nome: "Carteador", icon: "cards", dif: 1, metas: [5, 20, 60], texto: (n) => `Jogue ${n} partidas de cartas.`, valor: estilo("Cartas") },
  { id: "parceiro", tema: "estilos", nome: "Parceiro", icon: "handshake", dif: 1, metas: [5, 20, 60], texto: (n) => `Jogue ${n} partidas de jogos cooperativos.`, valor: estilo("Cooperativo") },
  { id: "da-casa", tema: "estilos", nome: "Da casa", icon: "home", dif: 1, metas: [5, 20, 60], texto: (n) => `Jogue ${n} partidas de jogos de família.`, valor: estilo("Família") },

  { id: "por-um-ponto", tema: "facanhas", nome: "Por um ponto", icon: "frown", dif: 2, metas: [1], texto: () => "Perca uma partida por apenas 1 ponto.", valor: (r) => r.closeLoss },
  { id: "lobo-solitario", tema: "facanhas", nome: "Lobo solitário", icon: "user", dif: 1, metas: [1], texto: () => "Vença uma partida solo.", valor: (r) => r.soloWins },
  { id: "estreia-perfeita", tema: "facanhas", nome: "Estreia perfeita", icon: "star", dif: 1, metas: [1], texto: () => "Vença na primeira vez que jogar um jogo.", valor: (r) => r.debutWin },
  { id: "trinca", tema: "facanhas", nome: "Trinca", icon: "trophy", dif: 3, metas: [3], texto: () => "Vença 3 jogos diferentes no mesmo dia.", valor: (r) => r.hatTrick },
  { id: "revanche", tema: "facanhas", nome: "Revanche", icon: "rotate", dif: 1, metas: [1], texto: () => "Perca e, no mesmo dia, vença o mesmo jogo.", valor: (r) => r.rematch },
  { id: "lanterna", tema: "facanhas", nome: "Lanterna", icon: "frown", dif: 1, metas: [5], texto: () => "Fique em último lugar 5 vezes (com 3 ou mais pessoas).", valor: (r) => r.lastPlaces },
  { id: "virada-do-ano", tema: "facanhas", nome: "Virada do ano", icon: "sparkles", dif: 2, metas: [1], texto: () => "Jogue no dia 31 de dezembro ou 1º de janeiro.", valor: (r) => r.newYear },
  { id: "volta-ao-mundo", tema: "facanhas", nome: "Volta ao mundo", icon: "globe", dif: 3, metas: [6], texto: () => "Jogue pelo menos uma partida de cada um dos 6 estilos.", valor: (r) => r.worldTour },
];
export const ESTILOS = ["Estratégia", "Party game", "Dedução", "Cartas", "Cooperativo", "Família"];

export const ROMANO = ["", "I", "II", "III"];
/** 0 comum … 4 lendário: dificuldade + nível. Carimbo único já começa raro. */
export const raridadeDe = (f: Familia, nivel: number) => Math.min(4, f.metas.length === 1 ? f.dif + 1 : f.dif + nivel - 2);

export interface Arte { src: string; cor: boolean; /** esboço provisório, ainda não é a arte final */ concept?: boolean }
/** Mais específico primeiro: arte só daquele tema ou nível, depois a geral. Sem arte = provisório do app. */
export const arteMoldura = (tema: TemaId, nivel: number, unico: boolean): Arte | undefined => {
  const n = unico ? "unica" : String(nivel);
  return ARTE[`moldura-${tema}-${n}`] ?? ARTE[`moldura-${n}`];
};
export const arteDesenho = (id: string, nivel: number): Arte | undefined => ARTE[`${id}-${nivel}`] ?? ARTE[id];
