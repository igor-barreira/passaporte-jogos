export const uid = (p = "id") => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function seedHash(str: string) {
  let h = 0;
  for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 100000;
  return h;
}

/** Cores dos "blocos de capa" quando o jogo não tem foto. Tons do brasão. */
export const COVER_TONES = [
  { bg: "#3C5A7F", fg: "#F9DAC0" }, // azul do passaporte
  { bg: "#7A4022", fg: "#F9DAC0" }, // couro
  { bg: "#56732F", fg: "#F4F1E4" }, // folha
  { bg: "#AA7843", fg: "#FFF6EC" }, // caramelo
  { bg: "#26405F", fg: "#F2C48D" }, // marinho
  { bg: "#9C3B2A", fg: "#FBE6D2" }, // carimbo
  { bg: "#3F2911", fg: "#F2C48D" }, // café
  { bg: "#2F6B6A", fg: "#E9F3EE" }, // petróleo
  { bg: "#6B4E7A", fg: "#F3E9F6" }, // ameixa
  { bg: "#B5832A", fg: "#2A1E0C" }, // ouro
  { bg: "#4E5A66", fg: "#EEF1F4" }, // grafite
];
export const toneFor = (name: string) => COVER_TONES[seedHash(name) % COVER_TONES.length];

export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

export const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

export function vibrate(ms: number | number[] = 12) {
  try { navigator.vibrate?.(ms); } catch { /* sem vibração */ }
}
