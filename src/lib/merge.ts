import type { State, ListKey } from "./types";
import { LISTS } from "./types";

/** Junta dois estados item a item: vale a versão com o `u` mais recente; exclusões em `del`. */
export function mergeStates(a: State, b: State): State {
  const del: Record<string, number> = { ...(b.del || {}) };
  Object.entries(a.del || {}).forEach(([k, v]) => { if (!(del[k] >= v)) del[k] = v; });
  const out: State = { ...b, ...a, del };
  LISTS.forEach((k: ListKey) => {
    const m = new Map<string, { id: string; u: number }>();
    [...((b[k] as { id: string; u: number }[]) || []), ...((a[k] as { id: string; u: number }[]) || [])].forEach((x) => {
      const p = m.get(x.id); if (!p || (x.u || 0) >= (p.u || 0)) m.set(x.id, x);
    });
    const order = [...new Set([...((a[k] as { id: string }[]) || []).map((x) => x.id), ...((b[k] as { id: string }[]) || []).map((x) => x.id)])];
    (out as unknown as Record<string, unknown>)[k] = order.map((id) => m.get(id)!).filter((x) => { const d = del[`${k}:${x.id}`]; return !(d && d >= (x.u || 0)); });
  });
  out.profile = (b.profile?.u || 0) > (a.profile?.u || 0) ? b.profile : a.profile;
  const catU: Record<string, number> = { ...(b.catU || {}) };
  Object.entries(a.catU || {}).forEach(([k, v]) => { if (!(catU[k] >= v)) catU[k] = v; });
  out.catU = catU;
  out.categories = [...new Set([...(a.categories || []), ...(b.categories || [])])].filter((c) => {
    const d = del[`cat:${c}`];
    return !(d && d >= (catU[c] || 0));
  });
  out.onboardingDone = a.onboardingDone || b.onboardingDone;
  return out;
}
