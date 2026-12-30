/* Jogar com amigos: @usuário, marcação em partidas e turmas.

   Cada passaporte é só da própria conta (engine.ts). Marcar alguém é ENVIAR uma cópia da partida:
     nomes/{usuario}                     { uid }  garante que o @ é único
     perfis/{uid}                        cartão público: @, nome, cor, foto pequena e quem pode marcar
     caixa/{uid}/marcacoes/{autor_mid}   partidas em que outros marcaram a pessoa
     turmas/{tid}                        { nome, membros[] } (a pessoa pode estar em várias)
     turmas/{tid}/partidas/{autor_mid}   partidas com 2 ou mais membros (sem anotações nem fotos)
     usuarios/{uid}/privado/envios       o que já foi enviado, para não reenviar
     usuarios/{uid}/bloqueados/{uid}     quem não pode mais marcar */

import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, arrayUnion, arrayRemove, collection, query, where, orderBy, limit,
  onSnapshot, runTransaction, type Firestore, type Unsubscribe,
} from "firebase/firestore";
import { useCloud, pendingInvite, clearInvite, pendingFriend, clearFriend, type Perfil, type Marcar, type Marcacao, type Turma, type FeedItem } from "./cloud";
import { useStore } from "../store/store";
import type { State, Match, Player, Game } from "../lib/types";
import { cleanMatch } from "../lib/normalize";
import { normalize, uid as newId } from "../lib/util";
import { todayISO } from "../lib/dates";
import { colorId } from "../lib/theme";
import { tick, observe } from "../lib/clock";
import { getPhotoBlob, putPhoto, blobToDataUrl, dataUrlToBlob, compressImage } from "../lib/db";

const ME = "me";
const set = useCloud.setState;
const code = (e: unknown) => (e as { code?: string })?.code ?? "";
const denied = (e: unknown) => code(e) === "permission-denied";

interface Dados {
  jogo: string; modo: string | null; expansoes: string[]; date: string; time: string; location: string; type: Match["type"]; outcome: Match["outcome"] | null;
  participantes: { nome: string; conta: string | null; usuario: string | null; position: number | null; score: number | null; mvp: boolean }[];
  notes: string; batchId: string | null; duration: number | null; createdAt: string;
}
interface Mark { autor: string; autorNome: string; autorUsuario: string; partida: string; u: number; apagado?: boolean; dados: Dados; resposta?: "aceita" | "recusada" }
/** u = versão enviada, p = pessoas, t = turmas, x = quem recusou receber esta versão */
interface Envio { u: number; p: string[]; t: string[]; x: string[] }

let db: Firestore, my = "", passportFresh: () => boolean = () => false;
let on = false, subs: Unsubscribe[] = [], feedSubs = new Map<string, Unsubscribe>();
let perfil: Perfil | null = null;
let marks = new Map<string, Mark>(), marksFresh = false;
let envios: Record<string, Envio> = {}, enviosFresh = false;
let turmas = new Map<string, { nome: string; membros: string[]; criadoPor: string }>(), turmasFresh = false;
let feeds = new Map<string, FeedItem[]>();
const perfis = new Map<string, Perfil>();
let timer: ReturnType<typeof setTimeout> | undefined, sendTimer: ReturnType<typeof setTimeout> | undefined;

/* ------------------------------ liga e desliga ------------------------------ */

export function startSocial(database: Firestore, uid: string, fresh: () => boolean) {
  if (on && my === uid) return;
  stopSocial();
  db = database; my = uid; passportFresh = fresh; on = true;
  set({ social: "loading" });
  const meta = { includeMetadataChanges: true };
  const err = (e: Error) => { if (denied(e)) set({ social: "indisponivel" }); else set({ err: e.message }); };
  subs.push(onSnapshot(doc(db, "perfis", uid), meta, (d) => {
    if (!d.exists() && d.metadata.fromCache) return;
    perfil = d.exists() ? toPerfil(uid, d.data()) : null;
    if (perfil) perfis.set(uid, perfil);
    set({ perfil, social: "on" });
    schedule();
  }, err));
  subs.push(onSnapshot(collection(db, "caixa", uid, "marcacoes"), meta, (q) => {
    q.docChanges().forEach((c) => { if (c.type === "removed") marks.delete(c.doc.id); else { const m = c.doc.data() as Mark; marks.set(c.doc.id, m); observe(Math.min(m.u, Date.now() + 60_000)); } });
    marksFresh = !q.metadata.fromCache; schedule();
  }, err));
  subs.push(onSnapshot(doc(db, "usuarios", uid, "privado", "envios"), meta, (d) => {
    envios = { ...((d.data()?.m as Record<string, Envio>) ?? {}) };
    enviosFresh = !d.metadata.fromCache; schedule();
  }, err));
  subs.push(onSnapshot(query(collection(db, "turmas"), where("membros", "array-contains", uid)), meta, (q) => {
    turmas = new Map(q.docs.map((d) => [d.id, d.data() as { nome: string; membros: string[]; criadoPor: string }]));
    turmasFresh = !q.metadata.fromCache;
    for (const [id, un] of feedSubs) if (!turmas.has(id)) { un(); feedSubs.delete(id); feeds.delete(id); }
    for (const id of turmas.keys()) if (!feedSubs.has(id)) listenFeed(id);
    void loadMembers();
    publish(); schedule();
  }, err));
  subs.push(onSnapshot(collection(db, "usuarios", uid, "bloqueados"), (q) => set({ bloqueados: q.docs.map((d) => ({ uid: d.id, usuario: String(d.data().usuario ?? "") })) }), () => {}));
  void refreshFriends();
}

export function stopSocial() {
  on = false; my = "";
  subs.forEach((u) => u()); subs = [];
  feedSubs.forEach((u) => u()); feedSubs = new Map();
  clearTimeout(timer); clearTimeout(sendTimer);
  perfil = null; marks = new Map(); envios = {}; turmas = new Map(); feeds = new Map(); perfis.clear(); tried = new Set();
  marksFresh = enviosFresh = turmasFresh = false;
  set({ social: "off", perfil: null, pendentes: [], turmas: [], bloqueados: [] });
}

function listenFeed(id: string) {
  feedSubs.set(id, onSnapshot(query(collection(db, "turmas", id, "partidas"), orderBy("date", "desc"), limit(60)), (q) => {
    feeds.set(id, q.docs.map((d) => ({ id: d.id, r: d.data() })).filter(({ r }) => !r.apagado).map(({ id: fid, r }): FeedItem => ({
      id: String(r.partida ?? fid), game: String(r.jogo ?? "Jogo"), date: String(r.date ?? ""), type: String(r.type ?? "competitivo"), outcome: r.outcome ?? undefined, by: r.autor, byName: r.autorNome, createdAt: String(r.createdAt ?? ""),
      people: ((r.participantes ?? []) as Dados["participantes"]).map((p) => ({ uid: p.conta, name: p.nome, position: p.position, score: p.score })),
    })));
    publish();
  }, () => {}));
}

/** Mudou algo no passaporte, na caixa ou nas turmas: recebe e depois envia. */
export function schedule() {
  if (!on) return;
  clearTimeout(timer);
  timer = setTimeout(() => { receive(); void tryPending(); clearTimeout(sendTimer); sendTimer = setTimeout(send, 900); }, 80);
}

/* ------------------------------ perfis ------------------------------ */

function toPerfil(uid: string, d: Record<string, unknown>): Perfil {
  return {
    uid, usuario: String(d.usuario ?? ""), nome: String(d.nome ?? "").slice(0, 60), cor: colorId(d.cor),
    foto: typeof d.foto === "string" && d.foto.startsWith("data:image/") ? d.foto : null, fotoId: typeof d.fotoId === "string" ? d.fotoId : null,
    marcar: (["todos", "aprovar", "ninguem"].includes(d.marcar as string) ? d.marcar : "aprovar") as Marcar,
  };
}
async function getPerfil(uid: string, again = false): Promise<Perfil | null> {
  if (!again && perfis.has(uid)) return perfis.get(uid)!;
  const d = await getDoc(doc(db, "perfis", uid));
  if (!d.exists()) return null;
  const p = toPerfil(uid, d.data()); perfis.set(uid, p); return p;
}

export const cleanUsuario = (s: string) => normalize(s).replace(/^@/, "").replace(/[^a-z0-9_.]/g, "").slice(0, 20);
export const validUsuario = (s: string) => /^[a-z0-9][a-z0-9_.]{2,19}$/.test(s);

const oops = (msg: string) => Object.assign(new Error(msg), { code: "app" });

export async function findUser(raw: string): Promise<Perfil> {
  const name = cleanUsuario(raw);
  if (!validUsuario(name)) throw oops("Nome de usuário inválido.");
  const n = await getDoc(doc(db, "nomes", name));
  const p = n.exists() ? await getPerfil(String(n.data().uid), true) : null;
  if (!p) throw oops(`Não encontrei @${name}. Confira se está escrito igual.`);
  return p;
}

const meLocal = () => useStore.getState().s.players.find((p) => p.id === ME);
async function card() {
  const p = meLocal();
  const b = p?.photo ? await getPhotoBlob(p.photo) : null;
  const foto = b ? await compressImage(b, 160, 0.7).then(blobToDataUrl).catch(() => null) : null;
  return { nome: (p?.name || "Jogador").slice(0, 60), cor: p?.color ?? null, foto: foto && foto.length < 60_000 ? foto : null, fotoId: b ? p!.photo! : null };
}

/** Escolhe ou troca o @. A troca é atômica: dois pedidos ao mesmo tempo nunca ficam com o mesmo nome. */
export async function setUsuario(raw: string) {
  const name = cleanUsuario(raw);
  if (!validUsuario(name)) throw oops("Use de 3 a 20 letras, números, ponto ou _.");
  const c = await card();
  const save = () => runTransaction(db, async (t) => {
    const nRef = doc(db, "nomes", name), pRef = doc(db, "perfis", my);
    const n = await t.get(nRef), p = await t.get(pRef);
    if (n.exists() && n.data().uid !== my) throw oops(`@${name} já está em uso. Tente outro.`);
    const old = p.data()?.usuario as string | undefined;
    if (!n.exists()) t.set(nRef, { uid: my });
    t.set(pRef, { usuario: name, marcar: p.data()?.marcar ?? "todos", ...c });
    if (old && old !== name) t.delete(doc(db, "nomes", old));
  });
  // falha passageira do servidor: tenta mais uma vez (repetir não faz mal)
  await save().catch((e) => { if (code(e) === "app") throw e; return new Promise((r) => setTimeout(r, 700)).then(save); });
}
export const setMarcar = (marcar: Marcar) => updateDoc(doc(db, "perfis", my), { marcar });

/** O @ está livre? "seu" = já é desta conta. */
export async function usuarioLivre(raw: string): Promise<"livre" | "seu" | "ocupado" | "invalido"> {
  const name = cleanUsuario(raw);
  if (!validUsuario(name)) return "invalido";
  const n = await getDoc(doc(db, "nomes", name));
  return !n.exists() ? "livre" : n.data().uid === my ? "seu" : "ocupado";
}

/** Administração: todas as contas, com ou sem @ (as regras só deixam o admin listar). */
export interface ContaAdmin { uid: string; usuario: string | null; nome: string; email: string; cor: string | null; foto: string | null; marcar: string | null }
export async function adminContas(): Promise<ContaAdmin[]> {
  const [ps, us] = await Promise.all([getDocs(collection(db, "perfis")), getDocs(collection(db, "usuarios"))]);
  const map = new Map<string, ContaAdmin>();
  us.docs.forEach((d) => { const r = d.data(); map.set(d.id, { uid: d.id, usuario: null, nome: String(r.nome ?? ""), email: String(r.email ?? ""), cor: null, foto: null, marcar: null }); });
  ps.docs.forEach((d) => {
    const p = toPerfil(d.id, d.data()); const cur = map.get(d.id);
    map.set(d.id, { uid: d.id, usuario: p.usuario || null, nome: p.nome || cur?.nome || "", email: cur?.email ?? "", cor: p.cor, foto: p.foto, marcar: p.marcar });
  });
  return [...map.values()].sort((x, y) => (x.usuario ?? "~").localeCompare(y.usuario ?? "~"));
}

let cardBusy = false;
async function syncCard() {
  const p = meLocal();
  if (!perfil || !p || cardBusy || (perfil.nome === p.name.slice(0, 60) && perfil.cor === (p.color ?? null) && perfil.fotoId === (p.photo ?? null))) return;
  if (p.photo && !(await getPhotoBlob(p.photo))) return; // foto ainda chegando a este aparelho
  cardBusy = true;
  try { await updateDoc(doc(db, "perfis", my), await card()); } catch { /* tenta na próxima mudança */ } finally { cardBusy = false; }
}

/* ------------------------------ amigos no passaporte ------------------------------ */

const contaId = (uid: string) => `conta_${uid}`;
const byConta = (s: State, uid: string) => s.players.find((p) => p.conta === uid);
const apply = (s: State) => { if (s !== useStore.getState().s) useStore.getState().replace(s, undefined, true); };

async function photoOf(p: Perfil): Promise<string | null> {
  if (!p.foto) return null;
  const id = `pf_${p.uid}_${(p.fotoId ?? "x").slice(-24)}`;
  if (!(await getPhotoBlob(id))) await putPhoto(await dataUrlToBlob(p.foto), id);
  return id;
}

/** Junta a pessoa `from` em `into`: as partidas passam para uma só. */
function mergePeople(s: State, from: string, into: string): State {
  if (from === into) return s;
  const t = tick();
  return {
    ...s, players: s.players.filter((p) => p.id !== from), del: { ...s.del, [`players:${from}`]: t },
    matches: s.matches.map((m) => {
      if (!m.participants.some((p) => p.playerId === from)) return m;
      const both = m.participants.some((p) => p.playerId === into);
      return { ...m, u: tick(), participants: both ? m.participants.filter((p) => p.playerId !== from) : m.participants.map((p) => (p.playerId === from ? { ...p, playerId: into } : p)) };
    }),
  };
}

function withFriend(s: State, p: { uid: string; usuario?: string | null; nome: string; cor?: string | null }, photo?: string | null): State {
  const cur = byConta(s, p.uid);
  if (!cur) return { ...s, players: [...s.players, { id: contaId(p.uid), name: p.nome || p.usuario || "Jogador", photo: photo ?? null, color: colorId(p.cor), conta: p.uid, usuario: p.usuario ?? null, createdAt: todayISO(), u: tick() }] };
  const next: Player = { ...cur, usuario: p.usuario ?? cur.usuario ?? null };
  if (photo !== undefined) { // veio do perfil: atualiza cor e foto, sem trocar uma foto escolhida por mim
    next.color = colorId(p.cor);
    if (!cur.photo || cur.photo.startsWith("pf_")) next.photo = photo;
  }
  if (next.usuario === (cur.usuario ?? null) && (next.color ?? null) === (cur.color ?? null) && (next.photo ?? null) === (cur.photo ?? null)) return s;
  return { ...s, players: s.players.map((x) => (x.id === cur.id ? { ...next, u: tick() } : x)) };
}

/** Coloca a pessoa na lista de jogadores (ou reaproveita quem já está) e devolve o id dela. */
export async function addFriend(raw: string): Promise<{ id: string; nome: string }> {
  const p = await findUser(raw);
  if (p.uid === my) throw oops("Esse é o seu próprio usuário.");
  const photo = await photoOf(p);
  let s = withFriend(useStore.getState().s, p, photo);
  const pl = byConta(s, p.uid)!;
  if (pl.archived) s = { ...s, players: s.players.map((x) => (x.id === pl.id ? { ...x, archived: false, u: tick() } : x)) };
  apply(s);
  return { id: pl.id, nome: pl.name };
}

/** Liga alguém que já está na lista só pelo nome ao @ dele: as partidas antigas vão para o passaporte da pessoa. */
export async function linkPlayer(id: string, raw: string) {
  const p = await findUser(raw);
  if (p.uid === my) throw oops("Esse é o seu próprio usuário.");
  const photo = await photoOf(p);
  let s = useStore.getState().s;
  const other = byConta(s, p.uid);
  if (other && other.id !== id) s = mergePeople(s, other.id, id);
  s = { ...s, players: s.players.map((x) => (x.id === id ? { ...x, conta: p.uid, usuario: p.usuario, photo: x.photo ?? photo, color: x.color ?? p.cor, u: tick() } : x)) };
  apply(s);
}

let tried = new Set<string>();
async function refreshFriends() {
  const uid = my;
  for (const pl of useStore.getState().s.players.filter((p) => p.conta && !tried.has(p.conta)).slice(0, 60)) {
    tried.add(pl.conta!);
    try {
      const p = await getPerfil(pl.conta!); if (!p || my !== uid) continue;
      const photo = await photoOf(p);
      if (my === uid) apply(withFriend(useStore.getState().s, p, photo));
    } catch { /* sem internet */ }
  }
}

/* ------------------------------ receber marcações ------------------------------ */

const slug = (s: string) => normalize(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";

function importMark(s0: State, r: Mark): State {
  let s = s0;
  const d = r.dados;
  const cut = (v: unknown, n: number) => String(v ?? "").slice(0, n);
  const name = cut(d.jogo, 80) || "Jogo";
  let g = s.games.find((x) => normalize(x.name) === normalize(name));
  if (!g) {
    const ng: Game = { id: `g_${slug(name)}`, name, publisher: "", year: null, minPlayers: 0, maxPlayers: 0, duration: 45, categories: [], ownerId: null, cover: null, favorite: false, status: "joguei", expansions: [], modes: [], notes: "", createdAt: todayISO(), u: 1 };
    g = ng;
    const del = { ...s.del }; delete del[`games:${ng.id}`];
    s = { ...s, games: [...s.games.filter((x) => x.id !== ng.id), ng], del };
  }
  const participants = (Array.isArray(d.participantes) ? d.participantes.slice(0, 40) : []).map((p) => {
    let id = ME;
    if (p.conta !== my) {
      const nome = cut(p.nome, 60) || "Jogador";
      if (p.conta) { s = withFriend(s, { uid: p.conta, usuario: p.usuario ? cleanUsuario(p.usuario) : null, nome }); id = byConta(s, p.conta)!.id; }
      else {
        const cur = s.players.find((x) => x.id !== ME && !x.conta && normalize(x.name) === normalize(nome));
        id = cur?.id ?? `conv_${slug(nome)}`;
        if (!cur) s = { ...s, players: [...s.players.filter((x) => x.id !== id), { id, name: nome, photo: null, createdAt: todayISO(), u: tick() }] };
      }
    }
    return { playerId: id, position: p.position, score: p.score, mvp: p.mvp };
  });
  const old = s.matches.find((m) => m.id === r.partida);
  const m = cleanMatch({
    id: r.partida, gameId: g.id, date: d.date, time: cut(d.time, 10), location: cut(d.location, 80), type: d.type, outcome: d.outcome,
    modeId: d.modo ? g.modes.find((x) => normalize(x.name) === normalize(d.modo!))?.id ?? null : null,
    expansionIds: (d.expansoes ?? []).map((n) => g!.expansions.find((x) => normalize(x.name) === normalize(n))?.id).filter(Boolean),
    participants, notes: old?.notes || cut(d.notes, 4000), tags: old?.tags ?? [], photos: old?.photos ?? [], batchId: d.batchId, duration: d.duration, createdAt: d.createdAt,
    by: r.autor, byName: cut(r.autorNome, 60), origemU: r.u, u: tick(),
  });
  if (!m) return s0;
  return { ...s, matches: old ? s.matches.map((x) => (x.id === m.id ? m : x)) : [...s.matches, m] };
}

function receive() {
  if (!on || !perfil || !passportFresh()) return;
  let s = useStore.getState().s;
  // a mesma conta duas vezes (dois aparelhos adicionaram): junta
  const seen = new Map<string, string>();
  for (const p of s.players) { if (!p.conta) continue; const a = seen.get(p.conta); if (a) s = mergePeople(s, p.id, a); else seen.set(p.conta, p.id); }
  // quem é das minhas turmas já aparece na hora de marcar
  for (const t of turmas.values()) for (const uid of t.membros) { const p = perfis.get(uid); if (p && uid !== my && !byConta(s, uid)) s = withFriend(s, p); }

  const pend: Marcacao[] = [];
  const answers: [string, "aceita" | "recusada"][] = [];
  if (marksFresh) {
    const have = new Map(s.matches.map((m) => [m.id, m]));
    let added = 0, from = "";
    marks.forEach((r, id) => {
      const cur = have.get(r.partida);
      if (r.apagado) {
        if (cur && cur.by === r.autor) s = { ...s, matches: s.matches.filter((m) => m.id !== cur.id), del: { ...s.del, [`matches:${cur.id}`]: tick() } };
        return;
      }
      if (r.resposta === "recusada") return;
      if (cur) {
        if (cur.by !== r.autor) return;
        if (r.u > (cur.origemU ?? 0)) s = importMark(s, r);
        if (!r.resposta) answers.push([id, "aceita"]);
        return;
      }
      if ((s.del[`matches:${r.partida}`] ?? 0) >= r.u) { answers.push([id, "recusada"]); return; } // tirei do meu passaporte
      if (r.resposta === "aceita" || perfil!.marcar === "todos") {
        s = importMark(s, r);
        if (!r.resposta) { answers.push([id, "aceita"]); added++; from = r.autorNome; }
        return;
      }
      const d = r.dados;
      const mine = d.participantes?.find((p) => p.conta === my);
      pend.push({ id, autor: r.autor, autorNome: r.autorNome, autorUsuario: r.autorUsuario, jogo: d.jogo, date: d.date, pessoas: (d.participantes ?? []).map((p) => (p.conta === my ? "você" : p.nome)),
        resultado: d.type === "competitivo" ? (Number(mine?.position) === 1 ? "Você venceu" : "") : d.outcome === "vitoria" ? "Venceram juntos" : "Perderam juntos" });
    });
    if (added) useStore.getState().showToast(added === 1 ? `${from} marcou você numa partida` : `${added} partidas novas no seu passaporte`);
  }
  apply(s);
  for (const [id, resposta] of answers) { const r = marks.get(id); if (r) marks.set(id, { ...r, resposta }); updateDoc(doc(db, "caixa", my, "marcacoes", id), { resposta }).catch(() => {}); }
  pend.sort((a, b) => (a.date < b.date ? 1 : -1));
  set({ pendentes: pend });
  if (s.players.some((p) => p.conta && !tried.has(p.conta))) void refreshFriends();
  void syncCard();
}

export async function answer(ids: string[], ok: boolean) {
  await Promise.all(ids.map((id) => updateDoc(doc(db, "caixa", my, "marcacoes", id), { resposta: ok ? "aceita" : "recusada" })));
}
export async function block(uid: string, usuario: string) {
  await setDoc(doc(db, "usuarios", my, "bloqueados", uid), { usuario });
  await answer([...marks].filter(([, r]) => r.autor === uid && !r.resposta && !r.apagado).map(([id]) => id), false);
}
export const unblock = (uid: string) => deleteDoc(doc(db, "usuarios", my, "bloqueados", uid));

/* ------------------------------ enviar marcações ------------------------------ */

function toDados(s: State, m: Match, game: Game): Dados {
  const who = new Map(s.players.map((p) => [p.id, p]));
  return {
    jogo: game.name, modo: game.modes.find((x) => x.id === m.modeId)?.name ?? null,
    expansoes: game.expansions.filter((x) => m.expansionIds.includes(x.id)).map((x) => x.name),
    date: m.date, time: m.time ?? "", location: m.location ?? "", type: m.type, outcome: m.outcome ?? null, notes: m.notes ?? "", batchId: m.batchId ?? null, duration: m.duration ?? null, createdAt: m.createdAt,
    participantes: m.participants.map((p) => {
      const pl = who.get(p.playerId), me = p.playerId === ME;
      return { nome: pl?.name ?? "Jogador", conta: me ? my : pl?.conta ?? null, usuario: me ? perfil!.usuario : pl?.usuario ?? null, position: p.position ?? null, score: p.score ?? null, mvp: !!p.mvp };
    }),
  };
}

let sending = false, sendAgain = false;
async function send() {
  if (!on || !perfil || !passportFresh() || !enviosFresh || !turmasFresh) return;
  if (sending) { sendAgain = true; return; }
  sending = true; sendAgain = false;
  const uid = my, s = useStore.getState().s, games = new Map(s.games.map((g) => [g.id, g])), conta = new Map(s.players.map((p) => [p.id, p.id === ME ? my : p.conta ?? ""]));
  const base = { autor: my, autorNome: perfil.nome, autorUsuario: perfil.usuario };
  const alive = new Set<string>();
  const jobs: (() => Promise<void>)[] = [];
  let failed = false;
  /** Devolve true se foi entregue; "não aceita" (permissão) não é erro. */
  const put = async (path: string[], data: object): Promise<boolean> => {
    try { await setDoc(doc(db, path[0], ...path.slice(1)), data, { merge: true }); return true; }
    catch (e) { if (!denied(e)) failed = true; return false; }
  };
  const save = async (mid: string, e: Envio) => { envios[mid] = e; await setDoc(doc(db, "usuarios", uid, "privado", "envios"), { m: { [mid]: e } }, { merge: true }); };

  for (const m of s.matches) {
    alive.add(m.id);
    if (m.by && m.by !== my) continue; // quem registrou é quem avisa
    const game = games.get(m.gameId); if (!game) continue;
    const ids = m.participants.map((p) => conta.get(p.playerId) ?? "").filter(Boolean);
    const to = [...new Set(ids.filter((x) => x !== my))];
    const ts = [...turmas].filter(([, t]) => ids.filter((x) => t.membros.includes(x)).length >= 2).map(([id]) => id);
    const e = envios[m.id];
    const same = e?.u === m.u;
    const newP = same ? to.filter((x) => !e.p.includes(x) && !e.x.includes(x)) : to;
    const newT = same ? ts.filter((x) => !e.t.includes(x)) : ts;
    const goneP = (e?.p ?? []).filter((x) => !to.includes(x));
    if (!newP.length && !newT.length && !goneP.length) continue;
    jobs.push(async () => {
      const dados = toDados(s, m, game), key = `${my}_${m.id}`;
      const okP: string[] = [], no: string[] = [], okT: string[] = [];
      for (const x of newP) ((await put(["caixa", x, "marcacoes", key], { ...base, partida: m.id, u: m.u, apagado: false, dados })) ? okP : no).push(x);
      for (const x of goneP) await put(["caixa", x, "marcacoes", key], { ...base, partida: m.id, u: tick(), apagado: true });
      for (const x of newT) if (await put(["turmas", x, "partidas", key], { autor: my, autorNome: base.autorNome, partida: m.id, u: m.u, apagado: false, jogo: dados.jogo, date: dados.date, type: dados.type, outcome: dados.outcome, createdAt: dados.createdAt, participantes: dados.participantes })) okT.push(x);
      if (failed || my !== uid) return;
      await save(m.id, { u: m.u, p: [...new Set([...(same ? e.p : []).filter((x) => to.includes(x)), ...okP])], t: [...new Set([...(e?.t ?? []), ...okT])], x: same ? [...e.x, ...no] : no });
    });
  }
  // apaguei uma partida minha: some também de quem foi marcado
  for (const [mid, e] of Object.entries(envios)) {
    if (alive.has(mid) || !s.del[`matches:${mid}`] || !(e.p.length || e.t.length)) continue;
    jobs.push(async () => {
      const key = `${my}_${mid}`, u = tick();
      for (const x of e.p) await put(["caixa", x, "marcacoes", key], { ...base, partida: mid, u, apagado: true });
      for (const x of e.t) await put(["turmas", x, "partidas", key], { autor: my, u, apagado: true });
      if (!failed && my === uid) await save(mid, { u: 0, p: [], t: [], x: [] });
    });
  }
  try {
    for (let i = 0; i < jobs.length && my === uid && !failed; i += 8) await Promise.all(jobs.slice(i, i + 8).map((j) => j()));
  } catch { failed = true; } finally {
    sending = false;
    if (failed && on) { clearTimeout(sendTimer); sendTimer = setTimeout(send, 30_000); }
    else if (sendAgain) schedule();
  }
}

/** Antes de "Apagar tudo": o meu passaporte zera, mas as partidas continuam no dos amigos. */
export async function forgetSent() {
  const m: Record<string, Envio> = {};
  for (const id of Object.keys(envios)) m[id] = envios[id] = { u: 0, p: [], t: [], x: [] };
  if (Object.keys(m).length) await setDoc(doc(db, "usuarios", my, "privado", "envios"), { m }, { merge: true });
}

/* ------------------------------ turmas ------------------------------ */

async function loadMembers() {
  const uid = my;
  const need = [...new Set([...turmas.values()].flatMap((t) => t.membros))].filter((x) => !perfis.has(x));
  await Promise.all(need.map((x) => getPerfil(x).catch(() => null)));
  if (!need.length || my !== uid) return;
  publish(); schedule(); void refreshFriends();
}
function publish() {
  set({ turmas: [...turmas].map(([id, t]): Turma => ({ id, nome: t.nome, criadoPor: t.criadoPor, membros: t.membros.map((u) => perfis.get(u)).filter((p): p is Perfil => !!p), total: t.membros.length, feed: feeds.get(id) ?? [] })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) });
}
const needUser = () => { if (!perfil) throw oops("Escolha primeiro o seu @usuário."); };
export async function createTurma(nome: string): Promise<string> {
  needUser();
  const id = newId("turma").replace(/_/g, "-") + Math.random().toString(36).slice(2, 12);
  await setDoc(doc(db, "turmas", id), { nome: nome.trim().slice(0, 60) || "Turma", membros: [my], criadoPor: my, criadoEm: new Date().toISOString() });
  return id;
}
export async function joinTurma(raw: string): Promise<string> {
  needUser();
  const id = (raw.match(/entrar\/([\w-]+)/)?.[1] ?? raw).trim();
  if (!/^[\w-]{6,80}$/.test(id)) throw oops("Esse link de convite não é válido.");
  const ref = doc(db, "turmas", id), d = await getDoc(ref);
  if (!d.exists()) throw oops("Turma não encontrada. Peça um convite novo.");
  if (!(d.data().membros as string[]).includes(my)) await updateDoc(ref, { membros: arrayUnion(my) });
  return id;
}
export const leaveTurma = (id: string) => updateDoc(doc(db, "turmas", id), { membros: arrayRemove(my) });
export const renameTurma = (id: string, nome: string) => updateDoc(doc(db, "turmas", id), { nome: nome.trim().slice(0, 60) });

/** Links abertos antes de entrar na conta ou de escolher o @. */
let pendingBusy = false;
export async function tryPending() {
  if (!on || !perfil || pendingBusy || !passportFresh() || !useStore.getState().s.onboardingDone) return;
  const inv = pendingInvite(), friend = pendingFriend();
  if (!inv && !friend) return;
  pendingBusy = true;
  const { showToast } = useStore.getState();
  try {
    if (friend) { clearFriend(); const f = await addFriend(friend); showToast(`${f.nome} entrou nos seus jogadores`); }
    if (inv) { clearInvite(); const id = await joinTurma(inv); showToast("Você entrou na turma"); location.hash = `#/turma/${id}`; }
  } catch (e) { showToast((e as Error).message, "warn"); } finally { pendingBusy = false; }
}

/* ------------------- tag NFC: do Safari para o app da tela de início ------------------- */
/* No iPhone a tag sempre abre no Safari. O Safari (na mesma conta) deixa o jogo aqui e o app
   instalado, ao abrir, pega e abre o registro de partida. Vale por 3 minutos. */
const NFC_TTL = 3 * 60 * 1000;
const nfcRef = () => doc(db, "usuarios", my, "privado", "nfc");
export async function nfcEnviar(k: string) {
  if (!on) throw new Error("Entre na sua conta primeiro.");
  await setDoc(nfcRef(), { k, t: Date.now() });
}
export async function nfcLimpar() { if (on) await deleteDoc(nfcRef()).catch(() => {}); }
export async function nfcOuvir(cb: (k: string) => void): Promise<Unsubscribe> {
  if (!on) return () => {};
  const ref = nfcRef();
  return onSnapshot(ref, (d) => {
    const v = d.data() as { k?: string; t?: number } | undefined;
    if (!v?.k || d.metadata.hasPendingWrites) return;
    deleteDoc(ref).catch(() => {});
    if (Date.now() - (v.t ?? 0) < NFC_TTL) cb(v.k);
  }, () => {});
}
