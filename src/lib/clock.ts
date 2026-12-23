/* Relógio das mudanças: nunca anda para trás, mesmo se o relógio do aparelho
   estiver atrasado em relação a outro aparelho já visto na sincronização. */
let last = 0;
export function tick() {
  last = Math.max(Date.now(), last + 1);
  return last;
}
export function observe(u: number) {
  if (u > last) last = u;
}
