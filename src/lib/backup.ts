import type { State } from "./types";
import { getPhotoBlob, blobToDataUrl, forceBackup } from "./db";
import { importV2, migrateV1, looksLikePassport } from "./migrate";
import { todayISO } from "./dates";

function photoIds(s: State) {
  const ids = new Set<string>();
  s.games.forEach((g) => g.cover && ids.add(g.cover));
  s.players.forEach((p) => p.photo && ids.add(p.photo));
  if (s.profile.photo) ids.add(s.profile.photo);
  s.matches.forEach((m) => m.photos.forEach((p) => ids.add(p)));
  return [...ids];
}

/** Arquivo único com tudo (inclusive fotos) para guardar ou levar para outro aparelho. */
export async function exportBackup(s: State, withPhotos = true) {
  const photos: Record<string, string> = {};
  if (withPhotos) for (const id of photoIds(s)) { const b = await getPhotoBlob(id); if (b) photos[id] = await blobToDataUrl(b); }
  const blob = new Blob([JSON.stringify({ app: "passaporte-jogos", version: 2, exportedAt: new Date().toISOString(), state: s, photos })], { type: "application/json" });
  const name = `passaporte-${todayISO()}.json`;
  const file = new File([blob], name, { type: "application/json" });
  // No celular, abre o "compartilhar" (salvar no Drive, WhatsApp…); no PC, baixa.
  if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ files: [file], title: "Backup do Passaporte" }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Lê um backup (deste app ou do app antigo). Lança erro se o arquivo não servir. */
export async function readBackup(file: File, current: State): Promise<State> {
  let d: unknown;
  try { d = JSON.parse(await file.text()); } catch { throw new Error("Esse arquivo não é um backup do Passaporte."); }
  const o = d as Record<string, unknown>;
  let st: State;
  if (o?.app === "passaporte-jogos" && o.state) st = await importV2(o);
  else if (looksLikePassport(o)) st = await migrateV1(o);
  else throw new Error("Esse arquivo não é um backup do Passaporte.");
  await forceBackup(current); // o estado atual fica guardado antes da troca
  return prepareRestore(st, current);
}

/** Tudo o que foi restaurado ganha horário novo (na sincronização, ele vale) e o que
 *  existia só no estado atual vira exclusão. */
export function prepareRestore(st: State, current: State): State {
  const t = Date.now();
  const del: Record<string, number> = {};
  (["games", "players", "matches", "wishlist"] as const).forEach((k) => {
    const keep = new Set((st[k] as { id: string }[]).map((x) => x.id));
    (current[k] as { id: string }[]).forEach((x) => { if (!keep.has(x.id)) del[`${k}:${x.id}`] = t; });
  });
  return {
    ...st, del: { ...st.del, ...del }, onboardingDone: true, profile: { ...st.profile, u: t },
    games: st.games.map((x) => ({ ...x, u: t })), players: st.players.map((x) => ({ ...x, u: t })),
    matches: st.matches.map((x) => ({ ...x, u: t })), wishlist: st.wishlist.map((x) => ({ ...x, u: t })),
  };
}
