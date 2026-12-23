import { create } from "zustand";
import type { State } from "../lib/types";
import { useStore } from "./store";
import { getPhotoBlob, putPhoto, hasPhotoStored, blobToDataUrl } from "../lib/db";
import { mergeStates } from "../lib/merge";
import { normalizeState, maxU } from "../lib/normalize";
import { observe } from "../lib/clock";
import { cloudActive } from "../cloud/cloud";

/* Sincronização entre aparelhos pelo GitHub (mesmo esquema do App de Receitas).
   O estado vai para o ramo `dados` do repositório de dados, em dados/estado.json, e as
   fotos em dados/fotos/<id>. O código de acesso (token) entra pelo link #k=... uma vez
   por aparelho e fica só no aparelho. A junção é item a item, e vale a mudança mais recente.
   Recomendado: repositório de dados PRIVADO e separado do site, com token que só enxerga ele. */

const LS_K = "pj-sync-k", LS_REPO = "pj-sync-repo", LS_LAST = "pj-sync-last", LS_UP = "pj-sync-up";
export const DEFAULT_REPO = "igor-barreira/passaporte-jogos-dados";
const BRANCH = "dados";
const API = "https://api.github.com";

interface SyncState { on: boolean; busy: boolean; last: number; err: string; repo: string; photosPending: number }
export const useSync = create<SyncState>(() => ({
  on: false, busy: false, last: Number(localStorage.getItem(LS_LAST) || 0), err: "", repo: localStorage.getItem(LS_REPO) || DEFAULT_REPO, photosPending: 0,
}));

let token = "";
let sha: string | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let photosBusy = false;

export function readTokenFromUrl() {
  const m = location.hash.match(/[#&]k=([^&]+)/);
  if (m) {
    token = decodeURIComponent(m[1]);
    localStorage.setItem(LS_K, token);
    const rm = location.hash.match(/[#&]r=([^&]+)/);
    if (rm) { const repo = decodeURIComponent(rm[1]); localStorage.setItem(LS_REPO, repo); useSync.setState({ repo }); }
    history.replaceState(null, "", location.pathname + location.search);
  } else token = localStorage.getItem(LS_K) || "";
  useSync.setState({ on: !!token && location.protocol.startsWith("http") });
}

export function setToken(t: string, repo?: string) {
  const m = t.match(/k=([^&\s]+)/);
  token = m ? decodeURIComponent(m[1]) : t.trim();
  const rm = t.match(/r=([^&\s]+)/);
  const r = repo || (rm ? decodeURIComponent(rm[1]) : "");
  localStorage.setItem(LS_K, token);
  if (r) { localStorage.setItem(LS_REPO, r); useSync.setState({ repo: r }); }
  useSync.setState({ on: !!token, err: "" });
  sha = null;
  syncNow();
}
export function disconnect() {
  token = ""; localStorage.removeItem(LS_K); useSync.setState({ on: false, err: "" });
}
/** Link para ligar outro aparelho. ATENÇÃO: contém o código de acesso. */
export const shareLink = () => `${location.origin}${location.pathname}#k=${encodeURIComponent(token)}&r=${encodeURIComponent(useSync.getState().repo)}`;

export { mergeStates };

/* ------------------------------ GitHub ------------------------------ */

const b64e = (s: string) => { const by = new TextEncoder().encode(s); let o = ""; for (let i = 0; i < by.length; i += 0x8000) o += String.fromCharCode(...by.subarray(i, i + 0x8000)); return btoa(o); };
const b64d = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

const headers = (raw?: boolean, body?: boolean): HeadersInit => ({
  Authorization: `Bearer ${token}`, Accept: raw ? "application/vnd.github.raw" : "application/vnd.github+json", ...(body ? { "Content-Type": "application/json" } : {}),
});
const repoUrl = () => `${API}/repos/${useSync.getState().repo}`;

function gh(path: string, opt: RequestInit & { raw?: boolean } = {}) {
  const url = `${repoUrl()}/contents/${path}${opt.method ? "" : `?ref=${BRANCH}`}`;
  return fetch(url, { cache: "no-store", ...opt, headers: headers(opt.raw, !!opt.body) });
}
const put = (path: string, b64: string, s: string | null, msg: string) =>
  gh(path, { method: "PUT", body: JSON.stringify({ message: msg, content: b64, branch: BRANCH, ...(s ? { sha: s } : {}) }) });

class SyncError extends Error {}

/** Cria o ramo `dados` a partir do ramo principal, se ainda não existir. */
async function ensureBranch() {
  const b = await fetch(`${repoUrl()}/branches/${BRANCH}`, { cache: "no-store", headers: headers() });
  if (b.ok) return;
  if (b.status === 401 || b.status === 403) throw new SyncError("Código de acesso recusado");
  if (b.status !== 404) throw new Error(`HTTP ${b.status}`);
  const repo = await fetch(repoUrl(), { cache: "no-store", headers: headers() });
  if (repo.status === 404) throw new SyncError("Repositório não encontrado");
  if (!repo.ok) throw new Error(`HTTP ${repo.status}`);
  const def = (await repo.json()).default_branch as string;
  const ref = await fetch(`${repoUrl()}/git/ref/heads/${def}`, { cache: "no-store", headers: headers() });
  if (!ref.ok) throw new SyncError("O repositório está vazio: crie um README nele primeiro");
  const r = await fetch(`${repoUrl()}/git/refs`, { method: "POST", headers: headers(false, true), body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: (await ref.json()).object.sha }) });
  if (!r.ok && r.status !== 422) throw new Error(`HTTP ${r.status}`);
}

function photoIds(s: State) {
  const ids = new Set<string>();
  s.games.forEach((g) => g.cover && ids.add(g.cover));
  s.players.forEach((p) => p.photo && ids.add(p.photo));
  if (s.profile.photo) ids.add(s.profile.photo);
  s.matches.forEach((m) => m.photos.forEach((p) => ids.add(p)));
  return ids;
}
export { photoIds };
const getUp = () => { try { return new Set<string>(JSON.parse(localStorage.getItem(LS_UP) || "[]")); } catch { return new Set<string>(); } };

/** Fotos vão depois do estado, uma falha não impede o resto e o limite do GitHub é respeitado. */
async function syncPhotos(s: State) {
  if (photosBusy) return;
  photosBusy = true;
  const up = getUp();
  const todo: { id: string; local: boolean }[] = [];
  for (const id of photoIds(s)) {
    const local = await hasPhotoStored(id);
    if (!local || !up.has(id)) todo.push({ id, local });
  }
  useSync.setState({ photosPending: todo.length });
  try {
    for (const { id, local } of todo) {
      try {
        if (!local) {
          const r = await gh(`dados/fotos/${id}`, { raw: true });
          if (r.ok) { await putPhoto(await r.blob(), id); up.add(id); }
          else if (r.status === 403 || r.status === 429) break; // limite: continua na próxima volta
        } else {
          const b = await getPhotoBlob(id); if (!b) continue;
          const r = await put(`dados/fotos/${id}`, (await blobToDataUrl(b)).split(",")[1], null, "foto");
          if (r.ok) up.add(id);
          else if (r.status === 422) { if ((await gh(`dados/fotos/${id}`)).ok) up.add(id); } // só conta se existir mesmo
          else if (r.status === 403 || r.status === 429) break;
        }
      } catch { /* rede caiu nesta foto; tenta na próxima volta */ }
      useSync.setState((x) => ({ photosPending: Math.max(0, x.photosPending - 1) }));
    }
  } finally {
    localStorage.setItem(LS_UP, JSON.stringify([...up]));
    photosBusy = false;
  }
}

export async function syncNow() {
  const st = useSync.getState();
  if (!st.on || !useStore.getState().ready || cloudActive()) return; // com a turma ligada, quem sincroniza é ela
  if (st.busy) { again = true; return; }
  useSync.setState({ busy: true }); again = false;
  let done = false;
  let merged: State | null = null;
  try {
    for (let tries = 0; tries < 3 && !done; tries++) {
      const r = await gh("dados/estado.json");
      let remote: State | null = null;
      if (r.ok) {
        const j = await r.json(); sha = j.sha;
        const txt = j.content ? b64d(j.content) : await (await gh("dados/estado.json", { raw: true })).text();
        remote = normalizeState(JSON.parse(txt));
        observe(maxU(remote));
      } else if (r.status === 404) { sha = null; await ensureBranch(); }
      else if (r.status === 401 || r.status === 403) throw new SyncError("Código de acesso recusado");
      else throw new Error(`HTTP ${r.status}`);

      const mine = useStore.getState().s;
      merged = remote ? mergeStates(mine, remote) : mine;
      const mergedJson = JSON.stringify(merged);
      if (mergedJson !== JSON.stringify(mine)) {
        // Só troca se ninguém mexeu no meio tempo; senão tenta de novo na próxima volta.
        if (useStore.getState().s === mine) useStore.getState().replace(merged, undefined, true);
        else { again = true; done = true; break; }
      }
      if (!remote || JSON.stringify(remote) !== mergedJson) {
        const p = await put("dados/estado.json", b64e(mergedJson), sha, "passaporte");
        if (p.status === 409 || p.status === 422) { sha = null; continue; } // outro aparelho gravou junto
        if (p.status === 401 || p.status === 403) throw new SyncError("Código de acesso recusado");
        if (!p.ok) throw new Error(`HTTP ${p.status}`);
        sha = (await p.json()).content.sha;
      }
      const last = Date.now(); localStorage.setItem(LS_LAST, String(last));
      useSync.setState({ err: "", last });
      done = true;
    }
    if (!done) { useSync.setState({ err: "Conflito ao gravar; tentando de novo" }); again = true; }
  } catch (e) {
    useSync.setState({ err: e instanceof SyncError ? e.message : navigator.onLine ? "Falha ao sincronizar" : "Sem internet agora" });
  } finally {
    useSync.setState({ busy: false });
    if (again) syncSoon(1500);
  }
  if (done && merged) syncPhotos(useStore.getState().s).catch(() => {});
}

export function syncSoon(ms = 2500) {
  if (!useSync.getState().on) return;
  clearTimeout(timer);
  timer = setTimeout(syncNow, ms);
}

export function initSync() {
  readTokenFromUrl();
  useStore.subscribe((st, prev) => { if (st.ready && st.s !== prev.s) syncSoon(); });
  setInterval(() => document.visibilityState === "visible" && syncNow(), 60000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && syncNow());
  addEventListener("online", () => syncNow());
}
