/* Modelo de dados v2. Cada item guarda `u` (horário da última mudança) para a
   sincronização entre aparelhos decidir qual versão vale. */

import type { ColorId } from "./theme";

export type ID = string;

export type GameStatus = "tenho" | "emprestado" | "vendido" | "joguei";
export type ResultType = "competitivo" | "cooperativo" | "solo";

export interface Named { id: ID; name: string }

export interface Game {
  id: ID;
  name: string;
  publisher?: string;
  year?: number | null;
  minPlayers: number;
  maxPlayers: number;
  /** Duração média em minutos (usada para o tempo jogado). */
  duration: number;
  categories: string[];
  ownerId?: ID | null;
  /** id da foto da capa (IndexedDB) */
  cover?: ID | null;
  favorite?: boolean;
  status: GameStatus;
  expansions: Named[];
  modes: Named[];
  notes?: string;
  createdAt: string; // AAAA-MM-DD
  u: number;
}

export interface Player {
  id: ID; // "me" = você
  name: string;
  photo?: ID | null;
  /** cor do perfil (lib/theme.ts); vazio = azul original */
  color?: ColorId | null;
  archived?: boolean;
  /** conta do app ligada a esta pessoa (uid) e o @ dela: marcar envia a partida para o passaporte dela */
  conta?: string | null;
  usuario?: string | null;
  createdAt: string;
  u: number;
}

export interface Participant {
  playerId: ID;
  /** 1 = vencedor. Em "um vencedor" os demais ficam em 2 (empatados). */
  position?: number | null;
  score?: number | null;
  mvp?: boolean;
}

export interface Match {
  id: ID;
  gameId: ID;
  modeId?: ID | null;
  date: string; // AAAA-MM-DD
  time?: string;
  location?: string;
  type: ResultType;
  /** cooperativo e solo */
  outcome?: "vitoria" | "derrota";
  participants: Participant[];
  expansionIds: ID[];
  notes?: string;
  tags: string[];
  photos: ID[];
  batchId?: ID;
  /** minutos reais, se informados (senão vale a duração média do jogo) */
  duration?: number | null;
  createdAt: string; // ISO
  /** turma: quem registrou (uid da conta) e o nome dela */
  by?: string;
  byName?: string;
  /** partida recebida de outra pessoa: versão dela que já foi trazida */
  origemU?: number;
  u: number;
}

export type Priority = "alta" | "media" | "baixa";
export interface WishItem { id: ID; name: string; priority: Priority; notes?: string; createdAt: string; u: number }

export interface Profile { name: string; photo?: ID | null; u: number }

export interface State {
  schema: 2;
  profile: Profile;
  games: Game[];
  players: Player[];
  matches: Match[];
  wishlist: WishItem[];
  categories: string[];
  /** quando cada categoria foi criada (a exclusão fica em del["cat:nome"]) */
  catU?: Record<string, number>;
  onboardingDone: boolean;
  /** turma: pessoas que esta conta escondeu da própria lista (id -> horário) */
  hidden?: Record<string, number>;
  /** exclusões para a sincronização: "colecao:id" -> horário */
  del: Record<string, number>;
}

export const LISTS = ["games", "players", "matches", "wishlist"] as const;
export type ListKey = (typeof LISTS)[number];
