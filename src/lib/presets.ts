export const CATEGORY_OPTIONS = [
  "Estratégia", "Party game", "Cooperativo", "Cartas", "Família", "Dedução", "RPG", "Aventura",
  "Infantil", "Abstrato", "Social", "Deck building", "Rolagem de dados", "Leilão",
];

export interface Preset { name: string; minPlayers: number; maxPlayers: number; duration: number; categories: string[] }

/** Jogos sugeridos no primeiro acesso (mesmos 15 do app anterior). */
export const GAME_PRESETS: Preset[] = [
  { name: "Catan", minPlayers: 3, maxPlayers: 4, duration: 90, categories: ["Estratégia", "Família"] },
  { name: "Rebel Princess", minPlayers: 3, maxPlayers: 8, duration: 30, categories: ["Party game", "Cartas"] },
  { name: "Uno", minPlayers: 2, maxPlayers: 10, duration: 20, categories: ["Cartas", "Família"] },
  { name: "Ticket to Ride", minPlayers: 2, maxPlayers: 5, duration: 60, categories: ["Estratégia", "Família"] },
  { name: "Zombicide", minPlayers: 1, maxPlayers: 6, duration: 90, categories: ["Cooperativo", "Aventura"] },
  { name: "Munchkin", minPlayers: 3, maxPlayers: 6, duration: 60, categories: ["Cartas", "Party game"] },
  { name: "Sequência", minPlayers: 2, maxPlayers: 12, duration: 30, categories: ["Estratégia", "Família"] },
  { name: "Azul", minPlayers: 2, maxPlayers: 4, duration: 45, categories: ["Estratégia", "Abstrato"] },
  { name: "Dixit", minPlayers: 3, maxPlayers: 6, duration: 30, categories: ["Party game", "Social"] },
  { name: "Flip 7", minPlayers: 3, maxPlayers: 18, duration: 20, categories: ["Cartas"] },
  { name: "Banco Imobiliário", minPlayers: 2, maxPlayers: 6, duration: 90, categories: ["Família", "Estratégia"] },
  { name: "Perfil", minPlayers: 4, maxPlayers: 16, duration: 60, categories: ["Party game", "Dedução"] },
  { name: "Detetive", minPlayers: 3, maxPlayers: 6, duration: 45, categories: ["Dedução"] },
  { name: "War", minPlayers: 2, maxPlayers: 6, duration: 60, categories: ["Estratégia"] },
  { name: "Imagem & Ação", minPlayers: 4, maxPlayers: 20, duration: 30, categories: ["Party game", "Social"] },
];

/** Todos os jogos que já vêm no app. Os que a pessoa não tem aparecem apagados na coleção. */
export const GAME_CATALOG: Preset[] = [
  ...GAME_PRESETS,
  { name: "Quiplash 3", minPlayers: 3, maxPlayers: 8, duration: 20, categories: ["Party game", "Social"] },
  { name: "Drawful 2", minPlayers: 3, maxPlayers: 8, duration: 20, categories: ["Party game", "Social"] },
  { name: "Fibbage 4", minPlayers: 2, maxPlayers: 8, duration: 20, categories: ["Party game", "Social"] },
  { name: "Impostores", minPlayers: 3, maxPlayers: 8, duration: 20, categories: ["Party game", "Dedução"] },
  { name: "Boggle Party", minPlayers: 1, maxPlayers: 8, duration: 15, categories: ["Party game"] },
  { name: "LEGO Party", minPlayers: 1, maxPlayers: 4, duration: 30, categories: ["Party game", "Família"] },
  { name: "Jogos de baralho", minPlayers: 2, maxPlayers: 8, duration: 20, categories: ["Cartas"] },
];
