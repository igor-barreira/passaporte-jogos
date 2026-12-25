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
  /* Mais vendidos e bem avaliados das lojas brasileiras (pesquisa de 25/12/2026, ver HANDOFF) */
  { name: "Exploding Kittens", minPlayers: 2, maxPlayers: 5, duration: 20, categories: ["Cartas", "Party game"] },
  { name: "É Top!?", minPlayers: 2, maxPlayers: 10, duration: 20, categories: ["Party game", "Cartas"] },
  { name: "Coup", minPlayers: 2, maxPlayers: 10, duration: 15, categories: ["Cartas", "Dedução"] },
  { name: "Código Secreto", minPlayers: 2, maxPlayers: 8, duration: 15, categories: ["Party game", "Dedução"] },
  { name: "Taco Gato Cabra Queijo Pizza", minPlayers: 2, maxPlayers: 8, duration: 10, categories: ["Party game", "Cartas"] },
  { name: "Não Pode", minPlayers: 4, maxPlayers: 8, duration: 30, categories: ["Party game", "Social"] },
  { name: "Ito", minPlayers: 2, maxPlayers: 8, duration: 10, categories: ["Party game", "Cooperativo"] },
  { name: "Hitster", minPlayers: 2, maxPlayers: 10, duration: 30, categories: ["Party game", "Cartas"] },
  { name: "Dobble", minPlayers: 2, maxPlayers: 8, duration: 10, categories: ["Party game", "Família"] },
  { name: "The Mind", minPlayers: 2, maxPlayers: 4, duration: 15, categories: ["Cooperativo", "Cartas"] },
  { name: "Trio", minPlayers: 2, maxPlayers: 6, duration: 15, categories: ["Cartas", "Família"] },
  { name: "Saboteur", minPlayers: 3, maxPlayers: 10, duration: 30, categories: ["Cartas", "Dedução"] },
  { name: "Bandido", minPlayers: 1, maxPlayers: 4, duration: 15, categories: ["Cooperativo", "Cartas"] },
  { name: "Rummikub", minPlayers: 2, maxPlayers: 4, duration: 60, categories: ["Estratégia", "Família"] },
  { name: "Nem a Pato!", minPlayers: 2, maxPlayers: 10, duration: 20, categories: ["Party game", "Cartas"] },
  { name: "The Resistance", minPlayers: 5, maxPlayers: 10, duration: 30, categories: ["Dedução", "Social"] },
  { name: "Sushi Go!", minPlayers: 2, maxPlayers: 5, duration: 15, categories: ["Cartas", "Família"] },
  { name: "Pandemic", minPlayers: 2, maxPlayers: 4, duration: 60, categories: ["Cooperativo", "Estratégia"] },
  { name: "FDP: Foi de Propósito", minPlayers: 4, maxPlayers: 12, duration: 60, categories: ["Party game", "Cartas"] },
  { name: "Scotland Yard", minPlayers: 2, maxPlayers: 6, duration: 90, categories: ["Dedução"] },
  { name: "Kingdomino", minPlayers: 2, maxPlayers: 4, duration: 15, categories: ["Estratégia", "Família"] },
  { name: "Spyfall", minPlayers: 3, maxPlayers: 8, duration: 15, categories: ["Party game", "Dedução"] },
  { name: "Terraforming Mars", minPlayers: 1, maxPlayers: 5, duration: 120, categories: ["Estratégia"] },
  { name: "Pega em 6!", minPlayers: 2, maxPlayers: 10, duration: 45, categories: ["Cartas"] },
  { name: "Jogos de baralho", minPlayers: 2, maxPlayers: 8, duration: 20, categories: ["Cartas"] },
];
