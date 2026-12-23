export const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const WEEKDAYS_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export const pad = (n: number, l = 2) => String(n).padStart(l, "0");

export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function parseISO(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return `${pad(d)} ${MONTHS_SHORT[m - 1]} ${y}`;
}
export function fmtDateLong(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
}
export function fmtDayMonth(iso: string) {
  const [, m, d] = iso.split("-").map(Number);
  return `${pad(d)}/${pad(m)}`;
}
export function daysBetween(a: string, b: string) {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000);
}
export function relativeDay(iso?: string | null) {
  if (!iso) return "";
  const n = daysBetween(iso, todayISO());
  if (n <= 0) return "hoje";
  if (n === 1) return "ontem";
  if (n < 7) return `há ${n} dias`;
  if (n < 30) return `há ${Math.round(n / 7)} sem.`;
  if (n < 365) return `há ${Math.round(n / 30)} meses`;
  const y = Math.floor(n / 365);
  return `há ${y} ano${y > 1 ? "s" : ""}`;
}
export function fmtMinutes(min?: number | null) {
  if (min == null) return "—";
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  if (!h) return `${m} min`;
  if (!m) return `${h} h`;
  return `${h} h ${pad(m)}`;
}
export function isWeekend(iso: string) {
  const d = parseISO(iso).getDay();
  return d === 0 || d === 6;
}
/** Chave do fim de semana (sáb+dom juntos): data do sábado. */
export function weekendKey(iso: string) {
  const d = parseISO(iso);
  if (d.getDay() === 0) d.setDate(d.getDate() - 1);
  return todayISO(d);
}
export function addDays(iso: string, n: number) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return todayISO(d);
}
