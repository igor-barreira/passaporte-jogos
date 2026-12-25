/* Cor de cada pessoa: 10 cores de peças de jogo de tabuleiro. A cor escolhida no perfil
   troca as variáveis do tema (styles.css); sem cor escolhida, vale o azul original do passaporte.
   Resultado de partida (vitória, derrota, grupo) tem cor própria e não muda com o tema. */

export const COLOR_IDS = ["vermelho", "laranja", "amarelo", "verde-claro", "verde", "azul", "roxo", "rosa", "nude", "preto"] as const;
export type ColorId = (typeof COLOR_IDS)[number];

/** fill = cartões e botões · deep = barras de navegação · ink = títulos · accent = links e ícones no papel.
 *  light = cor clara: o texto por cima dela fica escuro.
 *  mark = barras e gráficos sobre o papel, quando a própria cor sumiria nele (nude). */
interface Theme { label: string; fill: string; deep: string; ink: string; accent: string; light?: boolean; mark?: string }
export const THEMES: Record<ColorId, Theme> = {
  vermelho: { label: "Vermelho", fill: "#b8281f", deep: "#8a1b15", ink: "#4a130f", accent: "#b8281f" },
  laranja: { label: "Laranja", fill: "#f08a2c", deep: "#ee8526", ink: "#4a2205", accent: "#9c4705", light: true },
  amarelo: { label: "Amarelo", fill: "#f4c21f", deep: "#ecb814", ink: "#3d2e05", accent: "#7a5700", light: true },
  "verde-claro": { label: "Verde-claro", fill: "#92cf5e", deep: "#86c552", ink: "#25400f", accent: "#3c6a18", light: true },
  verde: { label: "Verde", fill: "#27702f", deep: "#1d5628", ink: "#14361b", accent: "#27702f" },
  azul: { label: "Azul", fill: "#1d5fb8", deep: "#154583", ink: "#10294d", accent: "#1d5fb8" },
  roxo: { label: "Roxo", fill: "#6c3fa0", deep: "#4c2a75", ink: "#2d1848", accent: "#6c3fa0" },
  rosa: { label: "Rosa", fill: "#b82c71", deep: "#93225a", ink: "#4f1232", accent: "#b02a6c" },
  nude: { label: "Nude", fill: "#efdac6", deep: "#e8cdb4", ink: "#4a3323", accent: "#85552f", light: true, mark: "#b98a63" },
  preto: { label: "Preto", fill: "#33353b", deep: "#202226", ink: "#17181b", accent: "#33353b" },
};

export const colorId = (v: unknown): ColorId | null => (COLOR_IDS.includes(v as ColorId) ? (v as ColorId) : null);

const LS = "pj-cor";
const DARK_TEXT = "#2a1a04";
const LIGHT_TEXT = "#fff3e8";
const DEFAULT_BAR = "#26405F";

export function applyTheme(id: ColorId | null | undefined) {
  const t = id ? THEMES[id] : null;
  const mark = t?.mark ?? t?.fill;
  const vars: Record<string, string | undefined> = {
    "--color-navy": t?.fill, "--color-navy-deep": t?.deep, "--color-navy-ink": t?.ink, "--color-accent": t?.accent, "--color-mark": mark,
    "--color-on": t?.light ? DARK_TEXT : undefined, "--color-tint": t ? (t.light ? DARK_TEXT : LIGHT_TEXT) : undefined, "--color-bar": t?.light ? DARK_TEXT : undefined,
  };
  // mapa de calor das estatísticas: do papel até a cor
  [25, 50, 75].forEach((p, i) => { vars[`--heat-${i + 1}`] = t ? `color-mix(in oklab, ${mark} ${p}%, #efe5d8)` : undefined; });
  const st = document.documentElement.style;
  for (const [k, v] of Object.entries(vars)) if (v) st.setProperty(k, v); else st.removeProperty(k);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t?.deep ?? DEFAULT_BAR);
  try { if (t) localStorage.setItem(LS, id!); else localStorage.removeItem(LS); } catch { /* sem armazenamento */ }
}

/** Antes de os dados carregarem: a última cor usada, para a abertura não piscar em azul. */
export function bootTheme() {
  try { applyTheme(colorId(localStorage.getItem(LS))); } catch { /* sem armazenamento */ }
}
