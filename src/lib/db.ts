import { createStore, get, set, del, keys } from "idb-keyval";
import type { State } from "./types";
import { uid } from "./util";

/* Tudo fica no IndexedDB do aparelho (sem o limite de ~5 MB do localStorage).
   Fotos são guardadas como arquivos (Blob) separados do estado. */

const store = createStore("passaporte-jogos", "kv");
const K_STATE = "state", K_BACKUP = "backup";
/** O backup local é uma "foto" do passaporte de no mínimo 1 hora atrás
 *  (antes ele era trocado a cada mudança e virava cópia do estado atual). */
const BACKUP_EVERY_MS = 60 * 60 * 1000;

export async function loadState(): Promise<State | null> {
  return (await get<State>(K_STATE, store)) ?? null;
}

export async function saveState(next: State, prev: State | null) {
  // O estado vai primeiro: se o app fechar no meio, o que se perde é só a cópia de segurança.
  await set(K_STATE, next, store);
  if (prev && prev !== next) {
    const b = await get<{ savedAt: string }>(K_BACKUP, store);
    if (!b || Date.now() - new Date(b.savedAt).getTime() > BACKUP_EVERY_MS) {
      await set(K_BACKUP, { savedAt: new Date().toISOString(), state: prev }, store);
    }
  }
}
export async function forceBackup(st: State) {
  await set(K_BACKUP, { savedAt: new Date().toISOString(), state: st }, store);
}
export async function loadBackup(): Promise<{ savedAt: string; state: State } | null> {
  return (await get(K_BACKUP, store)) ?? null;
}

/** Outra conta entrou neste aparelho: o passaporte da conta anterior fica guardado à parte
 *  (com as fotos) e volta quando ela entrar de novo. Nunca se mistura com o da conta nova. */
const stashKey = (owner: string) => "conta:" + owner;
export const stashState = (owner: string, st: State) => set(stashKey(owner), st, store);
export const readStash = async (owner: string) => (await get<State>(stashKey(owner), store)) ?? null;
export const dropStash = (owner: string) => del(stashKey(owner), store);

/* ------------------------------ fotos ------------------------------ */

const urls = new Map<string, string>();
const listeners = new Set<() => void>();
export const onPhotosChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
let version = 0;
export const photosVersion = () => version;
const emit = () => { version++; listeners.forEach((f) => f()); };

const stored = new Set<string>(); // ids de fotos que existem no aparelho
const loading = new Set<string>();

/** URL da foto. Carrega sob demanda: na primeira chamada devolve undefined e avisa quando estiver pronta. */
export const photoUrl = (id?: string | null) => {
  if (!id) return undefined;
  const u = urls.get(id);
  if (!u && !loading.has(id) && !missing.has(id)) {
    loading.add(id);
    (async () => {
      let b = stored.has(id) || !indexed ? await get<Blob>("ph:" + id, store).catch(() => undefined) : undefined;
      if (!b && remoteLoader) b = (await remoteLoader(id).catch(() => null)) ?? undefined; // foto de outro aparelho/pessoa
      if (b && !urls.has(id)) { urls.set(id, URL.createObjectURL(b)); stored.add(id); emit(); }
      else if (!b) missing.add(id);
    })().finally(() => loading.delete(id));
  }
  return u;
};
const missing = new Set<string>();
let remoteLoader: ((id: string) => Promise<Blob | null>) | null = null;
/** A turma registra aqui como buscar fotos que não estão no aparelho. */
export function setRemotePhotoLoader(fn: (id: string) => Promise<Blob | null>) { remoteLoader = fn; missing.clear(); emit(); }
/** Igual a photoUrl, mas espera a foto carregar (para desenhar no canvas). */
export async function photoUrlAsync(id?: string | null) {
  if (!id) return undefined;
  if (urls.has(id)) return urls.get(id);
  const b = await get<Blob>("ph:" + id, store).catch(() => undefined);
  if (!b) return undefined;
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(b));
  return urls.get(id);
}
export const hasPhotoStored = async (id: string) => stored.has(id) || !!(await get<Blob>("ph:" + id, store).catch(() => undefined));

export async function putPhoto(blob: Blob, id = uid("ph")) {
  await set("ph:" + id, blob, store);
  stored.add(id);
  const old = urls.get(id);
  if (old) URL.revokeObjectURL(old);
  urls.set(id, URL.createObjectURL(blob));
  emit();
  return id;
}
export async function getPhotoBlob(id: string) {
  return (await get<Blob>("ph:" + id, store)) ?? null;
}
export async function deletePhoto(id: string) {
  await del("ph:" + id, store);
  stored.delete(id);
  const u = urls.get(id);
  if (u) URL.revokeObjectURL(u);
  urls.delete(id);
  emit();
}
let indexed = false;
/** Lê só a lista de fotos guardadas (rápido); as imagens carregam quando aparecem na tela. */
export async function indexPhotos() {
  (await keys(store)).map(String).filter((k) => k.startsWith("ph:")).forEach((k) => stored.add(k.slice(3)));
  indexed = true;
  emit();
}
/** Apaga do aparelho fotos que nenhum dado (nem a cópia automática) usa mais. */
export async function gcPhotos(keep: Set<string>) {
  const b = await loadBackup().catch(() => null);
  if (b?.state) referencedPhotos(b.state).forEach((id) => keep.add(id));
  for (const k of (await keys(store)).map(String).filter((x) => x.startsWith("conta:"))) {
    const st = await get<State>(k, store);
    if (st) referencedPhotos(st).forEach((id) => keep.add(id));
  }
  for (const id of [...stored]) if (!keep.has(id)) await deletePhoto(id).catch(() => {});
}
export function referencedPhotos(s: State) {
  const ids = new Set<string>();
  s.games?.forEach((g) => g.cover && ids.add(g.cover));
  s.players?.forEach((p) => p.photo && ids.add(p.photo));
  if (s.profile?.photo) ids.add(s.profile.photo);
  s.matches?.forEach((m) => m.photos?.forEach((p) => ids.add(p)));
  return ids;
}

/* ------------------------------ imagens ------------------------------ */

/** Reduz a foto no aparelho antes de guardar. */
export async function compressImage(file: Blob, maxDim = 1280, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("Não deu para abrir essa imagem.");
  const s = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Falha ao converter a imagem."))), "image/jpeg", quality));
}

export async function dataUrlToBlob(dataUrl: string) {
  return (await fetch(dataUrl)).blob();
}
export function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b); });
}

export async function storageEstimate() {
  try { const e = await navigator.storage?.estimate?.(); return e ? { used: e.usage ?? 0, quota: e.quota ?? 0 } : null; } catch { return null; }
}
export async function requestPersist() {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
