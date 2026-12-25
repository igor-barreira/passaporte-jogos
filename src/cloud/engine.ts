/* Motor da conta e da turma (Firebase). Carregado só quando a pessoa entra na conta.

   Toda conta tem um grupo. Quem não está numa turma ganha um grupo PESSOAL (`pessoal: true`,
   só ela dentro), criado no primeiro login: é assim que o passaporte fica salvo na nuvem.

   Firestore:
     usuarios/{uid}                 { grupo, pessoa, nome, email }
     usuarios/{uid}/privado/estado  coleção, lista de desejos, categorias, quem a pessoa escondeu
     grupos/{gid}                   { nome, membros[uid], criadoPor, pessoal? }
     grupos/{gid}/pessoas/{pid}     todas as pessoas da turma, com conta (uid) ou só nome
     grupos/{gid}/partidas/{mid}    partidas da turma (o jogo vai pelo NOME, cada um tem a sua coleção)
     grupos/{gid}/fotos/{id}        fotos reduzidas (base64)

   O app continua guardando tudo no aparelho (IndexedDB). Este motor traduz:
   pessoa da própria conta <-> "me", nome do jogo <-> jogo da coleção de cada um. */

import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, sendPasswordResetEmail, updateProfile, GoogleAuthProvider, signInWithPopup, type Auth, type User,
} from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, connectFirestoreEmulator,
  doc, getDoc, setDoc, updateDoc, arrayUnion, collection, onSnapshot, writeBatch, runTransaction, type Firestore, type Unsubscribe,
} from "firebase/firestore";
import { cloudConfig, USE_EMULATOR } from "./config";
import { useCloud, markActive, pendingInvite, clearInvite, type CloudPerson, type FeedItem } from "./cloud";
import { useStore } from "../store/store";
import type { State, Match, Game, Player, WishItem, Participant } from "../lib/types";
import { mergeStates } from "../lib/merge";
import { normalize, uid as newId } from "../lib/util";
import { todayISO } from "../lib/dates";
import { colorId } from "../lib/theme";
import { tick, observe } from "../lib/clock";
import { emptyState } from "../lib/migrate";
import { normalizeState } from "../lib/normalize";
import { getPhotoBlob, putPhoto, blobToDataUrl, dataUrlToBlob, compressImage, setRemotePhotoLoader, referencedPhotos, stashState, readStash, dropStash } from "../lib/db";

/* ------------------------------ tipos remotos ------------------------------ */

interface RPerson { nome: string; foto?: string | null; cor?: string | null; uid?: string | null; u: number; apagado?: boolean; criadoPor?: string }
interface RPart { pessoa: string; position?: number | null; score?: number | null; mvp?: boolean }
interface RMatch {
  jogo: string; modo?: string | null; expansoes?: string[]; date: string; time?: string; location?: string;
  type: Match["type"]; outcome?: Match["outcome"] | null; participantes: RPart[]; pessoas: string[];
  notes?: string; tags?: string[]; fotos?: string[]; batchId?: string | null; duration?: number | null;
  createdAt: string; by?: string; byName?: string; u: number; apagado?: boolean;
}
interface RPriv {
  games: Game[]; wishlist: WishItem[]; categories: string[]; catU: Record<string, number>;
  hidden: Record<string, number>; del: Record<string, number>; onboardingDone: boolean; u: number;
}

/* ------------------------------ estado do motor ------------------------------ */

let app: FirebaseApp, auth: Auth, db: Firestore;
let me: User | null = null;
let gid: string | null = null, myPid: string | null = null;
const people = new Map<string, RPerson>();
const matches = new Map<string, RMatch>();
let priv: RPriv | null = null;
let privJson = "";
let subs: Unsubscribe[] = [];
const NOT_READY = { group: false, people: false, matches: false, priv: false };
let ready = { ...NOT_READY };
/** O que está na memória foi confirmado pelo servidor (e não só pelo cache do aparelho)?
 *  Só se envia nessa condição: enviar por cima de um cache velho ou vazio apagaria dados da conta. */
let fresh = { people: false, matches: false, priv: false };
const isFresh = () => fresh.people && fresh.matches && fresh.priv;
let personal = false;
let signUpName = "";
/** Primeira vez desta conta neste aparelho: o que já está na conta tem preferência. */
let newDevice = false;
const LS_OWNER = "pj-dono";
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let applyTimer: ReturnType<typeof setTimeout> | undefined;
let started = false;

const set = useCloud.setState;
const ME = "me";

export function start() {
  if (started) return;
  started = true;
  const cfg = cloudConfig()!;
  app = initializeApp(cfg);
  auth = getAuth(app);
  db = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: USE_EMULATOR ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (USE_EMULATOR) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  setRemotePhotoLoader(loadRemotePhoto);
  onAuthStateChanged(auth, (u) => { onUser(u).catch(fail); });
  useStore.subscribe((st, prev) => { if (st.ready && st.s !== prev.s && gid && myPid) schedulePush(); });
  addEventListener("pagehide", () => { if (gid) pushNow(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && gid) pushNow(); });
  // entrou sem internet: tenta de novo quando ela voltar
  addEventListener("online", () => { if (me && useCloud.getState().phase === "error") onUser(me).catch(fail); });
}

const fail = (e: unknown) => set({ phase: "error", err: navigator.onLine ? (e as Error).message : "Sem internet agora. Seus dados estão no aparelho e vão para a nuvem quando a conexão voltar." });

async function onUser(u: User | null) {
  stopListeners();
  me = u;
  gid = myPid = null;
  if (!u) { set({ phase: "signedOut", uid: null, email: null, groupId: null, myPid: null, personal: false, savedAt: 0, people: [], feed: [] }); return; }
  markActive(true);
  set({ uid: u.uid, email: u.email, phase: "loading", err: "", savedAt: 0 });
  await claimDevice(u.uid);
  const snap = await getDoc(doc(db, "usuarios", u.uid));
  const info = snap.data() as { grupo?: string; pessoa?: string } | undefined;
  if (info?.grupo && info.pessoa) { await enterGroup(info.grupo, info.pessoa); return; }
  const inv = pendingInvite();
  if (inv) {
    try { await joinGroup(inv); return; }
    catch (e) { if ((e as { code?: string }).code !== "not-found") throw e; useStore.getState().showToast("Convite não encontrado", "warn"); }
  }
  await openPersonal(u);
}

/** O passaporte do aparelho é desta conta? Se era de outra, guarda o dela à parte antes. */
async function claimDevice(id: string) {
  const owner = localStorage.getItem(LS_OWNER);
  if (owner && owner !== id) {
    await stashState(owner, useStore.getState().s);
    useStore.getState().replace(emptyState());
  }
  newDevice = owner !== id;
  localStorage.setItem(LS_OWNER, id);
  const old = await readStash(id);
  if (old) {
    useStore.getState().replace(mergeStates(useStore.getState().s, normalizeState(old)), undefined, true);
    await dropStash(id);
  }
}

/** Conta sem turma: cria o grupo pessoal, uma vez só (mesmo com dois aparelhos entrando juntos). */
async function openPersonal(u: User) {
  const userRef = doc(db, "usuarios", u.uid);
  const fresh = newId("turma").replace(/_/g, "-") + Math.random().toString(36).slice(2, 12);
  const pid = `pessoa_${u.uid}`;
  const cur = await runTransaction(db, async (t) => {
    const d = (await t.get(userRef)).data() as { grupo?: string; pessoa?: string } | undefined;
    if (d?.grupo && d.pessoa) return { g: d.grupo, p: d.pessoa, novo: false };
    t.set(doc(db, "grupos", fresh), { nome: "Meu passaporte", pessoal: true, membros: [u.uid], criadoPor: u.uid, criadoEm: new Date().toISOString() });
    t.set(userRef, { grupo: fresh, pessoa: pid, email: u.email ?? "" }, { merge: true });
    return { g: fresh, p: pid, novo: true };
  });
  if (cur.novo) await becomePerson(cur.g, null); else await enterGroup(cur.g, cur.p);
}

/* ------------------------------ conta ------------------------------ */

export async function signUp(name: string, email: string, pass: string) {
  signUpName = name.trim();
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
  await updateProfile(cred.user, { displayName: name.trim() });
  await setDoc(doc(db, "usuarios", cred.user.uid), { nome: name.trim(), email: email.trim() }, { merge: true });
}
export async function signIn(email: string, pass: string) { await signInWithEmailAndPassword(auth, email.trim(), pass); }
/** Deixa o login pronto antes do toque (no iPhone inclui a janela do Google). */
export const authReady = () => auth.authStateReady();
/** iPhone: a janela só abre se for chamada DENTRO do toque. Nada de `await` antes do signInWithPopup.
 *  Sem plano B por redirecionamento: no Safari ele volta sem entrar e sem dar erro. */
export async function signInGoogle() {
  const prov = new GoogleAuthProvider();
  prov.setCustomParameters({ prompt: "select_account" });
  const { user: u } = await signInWithPopup(auth, prov);
  await setDoc(doc(db, "usuarios", u.uid), { nome: u.displayName ?? "", email: u.email ?? "" }, { merge: true });
}
export async function resetPassword(email: string) { await sendPasswordResetEmail(auth, email.trim()); }
export async function signOutAll() { await pushNow(); markActive(false); await signOut(auth); }

/* ------------------------------ turma ------------------------------ */

export async function createGroup(name: string) {
  if (!me) throw new Error("Entre na sua conta primeiro.");
  // o grupo pessoal vira a turma: tudo que já está nele continua no lugar
  if (gid && personal) { await updateDoc(doc(db, "grupos", gid), { nome: name.trim() || "Turma", pessoal: false }); return; }
  const g = newId("turma").replace(/_/g, "-");
  await setDoc(doc(db, "grupos", g), { nome: name.trim() || "Turma", membros: [me.uid], criadoPor: me.uid, criadoEm: new Date().toISOString() });
  await becomePerson(g, null);
}

export async function joinGroup(gidOrLink: string) {
  if (!me) throw new Error("Entre na sua conta primeiro.");
  const g = (gidOrLink.match(/entrar\/([\w-]+)/)?.[1] ?? gidOrLink).trim();
  const ref = doc(db, "grupos", g);
  const snap = await getDoc(ref);
  if (!snap.exists()) { clearInvite(); throw Object.assign(new Error("Turma não encontrada."), { code: "not-found" }); }
  const data = snap.data() as { membros: string[] };
  // saindo do grupo pessoal: traz as fotos para o aparelho, para irem junto para a turma
  if (gid && gid !== g) {
    for (const id of referencedPhotos(useStore.getState().s)) if (!(await getPhotoBlob(id))) await loadRemotePhoto(id).catch(() => null);
  }
  stopListeners();
  if (!data.membros.includes(me.uid)) await updateDoc(ref, { membros: arrayUnion(me.uid) });
  clearInvite();
  // pessoas da turma sem conta: a nova conta pode ser uma delas (ex.: "Luísa" já marcada em partidas)
  gid = g;
  const all = await new Promise<CloudPerson[]>((res) => {
    const un = onSnapshot(collection(db, "grupos", g, "pessoas"), (qs) => {
      un(); res(qs.docs.map((d) => ({ pid: d.id, ...(d.data() as RPerson) })).filter((p) => !p.apagado).map((p) => ({ pid: p.pid, name: p.nome, photo: p.foto ?? null, uid: p.uid ?? null })));
    }, () => res([]));
  });
  const mine = all.find((p) => p.uid === me!.uid);
  if (mine) { await linkUser(g, mine.pid); await enterGroup(g, mine.pid); return; }
  const free = all.filter((p) => !p.uid);
  if (free.length) { set({ phase: "claim", claimable: free, groupId: g }); return; }
  await becomePerson(g, null);
}

/** Depois de entrar: assumir uma pessoa já marcada (pid) ou criar uma nova (null). */
export async function claim(pid: string | null) {
  const g = useCloud.getState().groupId;
  if (!g) return;
  await becomePerson(g, pid);
}

async function becomePerson(g: string, pid: string | null) {
  const local = useStore.getState().s;
  const name = signUpName || me!.displayName || local.profile.name || "Eu";
  const t = tick();
  let p = pid;
  const cor = local.players.find((x) => x.id === ME)?.color ?? undefined;
  if (p) await setDoc(doc(db, "grupos", g, "pessoas", p), { uid: me!.uid, cor, u: t }, { merge: true });
  else {
    p = `pessoa_${me!.uid}`;
    const meLocal = local.players.find((x) => x.id === ME);
    await setDoc(doc(db, "grupos", g, "pessoas", p), { nome: local.onboardingDone ? meLocal?.name || name : name, foto: meLocal?.photo ?? null, cor, uid: me!.uid, u: t, criadoPor: me!.uid });
  }
  await linkUser(g, p);
  set({ claimable: [] });
  await enterGroup(g, p);
}

async function linkUser(g: string, p: string) {
  await setDoc(doc(db, "usuarios", me!.uid), { grupo: g, pessoa: p, nome: signUpName || me!.displayName || "", email: me!.email ?? "" }, { merge: true });
}

export async function renameGroup(name: string) {
  if (gid) await updateDoc(doc(db, "grupos", gid), { nome: name.trim() });
}

async function enterGroup(g: string, p: string) {
  stopListeners();
  gid = g; myPid = p;
  ready = { ...NOT_READY }; fresh = { people: false, matches: false, priv: false }; personal = false;
  people.clear(); matches.clear(); priv = null; privJson = "";
  set({ groupId: g, myPid: p, phase: "loading", savedAt: 0 });
  subs.push(onSnapshot(doc(db, "grupos", g), (d) => {
    const x = d.data() as { nome?: string; pessoal?: boolean; membros?: string[] } | undefined;
    if (!x) return;
    personal = !!x.pessoal && (x.membros?.length ?? 1) <= 1;
    set({ groupName: x.pessoal && !personal ? "Turma" : x.nome ?? "Turma", personal });
    if (!ready.group) { ready.group = true; scheduleApply(); }
  }, onListenError));
  // Vazio vindo do cache não quer dizer "não há nada na conta": espera o servidor responder.
  const meta = { includeMetadataChanges: true };
  subs.push(onSnapshot(collection(db, "grupos", g, "pessoas"), meta, (qs) => {
    qs.docChanges().forEach((c) => { if (c.type === "removed") people.delete(c.doc.id); else people.set(c.doc.id, c.doc.data() as RPerson); });
    fresh.people = !qs.metadata.fromCache;
    if (fresh.people || !qs.empty) ready.people = true;
    onRemote();
  }, onListenError));
  subs.push(onSnapshot(collection(db, "grupos", g, "partidas"), meta, (qs) => {
    qs.docChanges().forEach((c) => { if (c.type === "removed") matches.delete(c.doc.id); else matches.set(c.doc.id, c.doc.data() as RMatch); });
    fresh.matches = !qs.metadata.fromCache;
    if (fresh.matches || !qs.empty) ready.matches = true;
    onRemote();
  }, onListenError));
  subs.push(onSnapshot(doc(db, "usuarios", me!.uid, "privado", "estado"), meta, (d) => {
    priv = (d.data() as RPriv) ?? null; privJson = priv ? privKey(priv) : "";
    fresh.priv = !d.metadata.fromCache;
    if (fresh.priv || d.exists()) ready.priv = true;
    onRemote();
  }, onListenError));
}

let wasFresh = false;
/** Chegou algo do servidor. Quando a conexão volta, envia o que ficou esperando no aparelho. */
function onRemote() {
  scheduleApply();
  const now = isFresh();
  if (now && !wasFresh) schedulePush(600);
  wasFresh = now;
}

function onListenError(e: Error) { set({ err: e.message }); }
function stopListeners() { subs.forEach((u) => u()); subs = []; clearTimeout(applyTimer); clearTimeout(pushTimer); wasFresh = false; }

/* ------------------------------ remoto -> aparelho ------------------------------ */

function scheduleApply() {
  if (!ready.group || !ready.people || !ready.matches || !ready.priv) return;
  clearTimeout(applyTimer);
  applyTimer = setTimeout(applyRemote, 60);
}

const slug = (s: string) => normalize(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "jogo";

function applyRemote() {
  if (!gid || !myPid) return;
  const st = useStore.getState();
  let local = st.s;
  const g0 = gid, p0 = myPid;

  // primeira vez nesta turma: as pessoas do aparelho com o mesmo nome viram as da turma
  local = adoptLocalPeople(local);
  if (newDevice) { local = adoptLocalGames(local); newDevice = false; }

  const remote = remoteAsLocal(local);
  const merged = mergeStates(local, remote);
  const hadPassport = st.s.onboardingDone;
  if (!merged.profile.name) merged.profile = { ...merged.profile, name: remote.profile.name };
  if (JSON.stringify(merged) !== JSON.stringify(st.s)) {
    if (useStore.getState().s === st.s) useStore.getState().replace(merged, undefined, true);
    else scheduleApply();
  }
  publish();
  if (useCloud.getState().phase !== "on") {
    set({ phase: "on" });
    schedulePush(300);
    if (personal) {
      const inv = pendingInvite();
      if (inv) { joinGroup(inv).catch((e) => { set({ err: (e as Error).message }); if (me && gid) enterGroup(g0, p0).catch(fail); }); return; }
    }
    // entrou pela capa: vai para o passaporte que voltou da nuvem (ou para a criação, se a conta é nova)
    if (!hadPassport) location.hash = "#/";
  }
}

/** Troca ids locais (de antes de entrar na turma) pelos da turma, casando pelo nome. */
function adoptLocalPeople(s: State): State {
  const byName = new Map<string, string>();
  people.forEach((p, pid) => { if (!p.apagado) byName.set(normalize(p.nome), pid); });
  const remap = new Map<string, string>();
  for (const pl of s.players) {
    if (pl.id === ME || people.has(pl.id)) continue;
    const target = byName.get(normalize(pl.name));
    if (target && target !== myPid) remap.set(pl.id, target);
  }
  if (!remap.size) return s;
  const players = s.players.filter((p) => !remap.has(p.id));
  const ms = s.matches.map((m) => m.participants.some((p) => remap.has(p.playerId))
    ? { ...m, u: tick(), participants: m.participants.map((p) => (remap.has(p.playerId) ? { ...p, playerId: remap.get(p.playerId)! } : p)) } : m);
  return { ...s, players, matches: ms };
}

/** Refez o passaporte e só depois entrou na conta: jogos de mesmo nome viram os da conta
 *  (sem duplicar) e o nome, a foto e a cor da conta não são trocados pelos recém-criados. */
function adoptLocalGames(s: State): State {
  const byName = new Map((priv?.games ?? []).map((g) => [normalize(g.name), g.id]));
  const ids = new Set((priv?.games ?? []).map((g) => g.id));
  const remap = new Map<string, string>();
  for (const g of s.games) { const t = byName.get(normalize(g.name)); if (t && !ids.has(g.id)) remap.set(g.id, t); }
  const known = !!priv && !!people.get(myPid!);
  return {
    ...s,
    profile: known ? { ...s.profile, u: 0 } : s.profile,
    players: known ? s.players.map((p) => (p.id === ME ? { ...p, u: 0 } : p)) : s.players,
    games: s.games.filter((g) => !remap.has(g.id)),
    matches: s.matches.map((m) => (remap.has(m.gameId) ? { ...m, gameId: remap.get(m.gameId)!, modeId: null, expansionIds: [], u: tick() } : m)),
  };
}

function remoteAsLocal(local: State): State {
  const del: Record<string, number> = { ...(priv?.del ?? {}) };
  const hidden = priv?.hidden ?? {};
  const mine = people.get(myPid!);
  const players: Player[] = [];
  players.push({ id: ME, name: mine?.nome || me?.displayName || local.profile.name || "Eu", photo: mine?.foto ?? null, color: colorId(mine?.cor), createdAt: todayISO(), u: mine?.u ?? 0 });
  people.forEach((p, pid) => {
    if (pid === myPid) return;
    if (p.apagado) { del[`players:${pid}`] = Math.max(del[`players:${pid}`] || 0, p.u); return; }
    const h = hidden[pid] || 0;
    players.push({ id: pid, name: p.nome, photo: p.foto ?? null, color: colorId(p.cor), archived: h > 0, createdAt: todayISO(), u: Math.max(p.u, Math.abs(h)) });
  });

  // jogos: a coleção da pessoa + os que só aparecem em partidas da turma ("já joguei")
  const games: Game[] = [...(priv?.games ?? [])];
  const known = new Map<string, Game>();
  [...local.games, ...games].forEach((g) => known.set(normalize(g.name), g));
  const gameFor = (name: string): Game => {
    const k = normalize(name);
    let g = known.get(k);
    if (!g) {
      g = { id: `g_${slug(name)}`, name, publisher: "", year: null, minPlayers: 0, maxPlayers: 0, duration: 45, categories: [], ownerId: null, cover: null, favorite: false, status: "joguei", expansions: [], modes: [], notes: "", createdAt: todayISO(), u: 1 };
      known.set(k, g); games.push(g);
    }
    return g;
  };

  const ms: Match[] = [];
  matches.forEach((r, id) => {
    if (r.apagado) { del[`matches:${id}`] = Math.max(del[`matches:${id}`] || 0, r.u); return; }
    if (!r.pessoas?.includes(myPid!) && r.by !== me?.uid) return; // partidas de que a pessoa não participou ficam só no feed
    const g = gameFor(r.jogo);
    ms.push({
      id, gameId: g.id, modeId: r.modo ? g.modes.find((x) => normalize(x.name) === normalize(r.modo!))?.id ?? null : null,
      date: r.date, time: r.time ?? "", location: r.location ?? "", type: r.type, outcome: r.outcome ?? undefined,
      participants: r.participantes.map((p): Participant => ({ playerId: p.pessoa === myPid ? ME : p.pessoa, position: p.position ?? null, score: p.score ?? null, mvp: !!p.mvp })),
      expansionIds: (r.expansoes ?? []).map((n) => g.expansions.find((x) => normalize(x.name) === normalize(n))?.id).filter((x): x is string => !!x),
      notes: r.notes ?? "", tags: r.tags ?? [], photos: r.fotos ?? [], batchId: r.batchId ?? undefined, duration: r.duration ?? null,
      createdAt: r.createdAt, by: r.by, byName: r.byName, u: r.u,
    });
  });

  const out: State = {
    schema: 2, profile: { name: mine?.nome || local.profile.name, photo: mine?.foto ?? null, u: mine?.u ?? 0 },
    games, players, matches: ms, wishlist: priv?.wishlist ?? [], categories: priv?.categories ?? local.categories,
    catU: priv?.catU ?? {}, hidden, onboardingDone: !personal || !!priv?.onboardingDone, del,
  };
  let mx = 0; people.forEach((p) => (mx = Math.max(mx, p.u))); matches.forEach((m) => (mx = Math.max(mx, m.u)));
  observe(mx);
  return out;
}

/** Lista de pessoas e feed da turma para a tela "Turma". */
function publish() {
  const ps: CloudPerson[] = [];
  people.forEach((p, pid) => { if (!p.apagado) ps.push({ pid, name: p.nome, photo: p.foto ?? null, color: colorId(p.cor), uid: p.uid ?? null }); });
  ps.sort((a, b) => (b.uid ? 1 : 0) - (a.uid ? 1 : 0) || a.name.localeCompare(b.name, "pt-BR"));
  const nameOf = (pid: string) => people.get(pid)?.nome ?? "?";
  const feed: FeedItem[] = [];
  matches.forEach((r, id) => {
    if (r.apagado) return;
    feed.push({ id, game: r.jogo, date: r.date, type: r.type, outcome: r.outcome ?? undefined, by: r.by, byName: r.byName, createdAt: r.createdAt,
      people: r.participantes.map((p) => ({ pid: p.pessoa, name: nameOf(p.pessoa), position: p.position, score: p.score })) });
  });
  feed.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1));
  set({ people: ps, feed: feed.slice(0, 120) });
}

/* ------------------------------ aparelho -> remoto ------------------------------ */

function schedulePush(ms = 1200) {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushNow, ms);
}
export async function flushNow() { await pushNow(); }

/** JSON com chaves em ordem fixa: o Firestore devolve os campos em outra ordem. */
const stable = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const byId = <T extends { id: string }>(l: T[] = []) => [...l].sort((a, b) => (a.id < b.id ? -1 : 1));
const privKey = (p: Omit<RPriv, "u">) => stable({ g: byId(p.games), w: byId(p.wishlist), c: [...(p.categories ?? [])].sort(), cu: p.catU, h: p.hidden, d: p.del, o: p.onboardingDone });

let pushing = false, pushAgain = false;
async function pushNow() {
  clearTimeout(pushTimer);
  if (!gid || !myPid || !me || useCloud.getState().phase !== "on") return;
  if (pushing) { pushAgain = true; return; }
  if (!isFresh()) { set({ savedAt: 0 }); return; } // sem conexão confirmada: fica no aparelho e vai quando ela voltar
  pushing = true; pushAgain = false;
  try {
    const s = useStore.getState().s;
    const gameById = new Map(s.games.map((g) => [g.id, g]));
    const batch = writeBatch(db);
    let n = 0;
    const photos = referencedPhotos(s); // só sobe o que ainda não subiu
    const g = gid;

    // pessoas
    for (const p of s.players) {
      const pid = p.id === ME ? myPid : p.id;
      const r = people.get(pid);
      const changed = !r || r.apagado ? true : (p.name !== r.nome || (p.photo ?? null) !== (r.foto ?? null) || (p.color ?? null) !== colorId(r.cor));
      if (changed && p.u > (r?.u ?? -1)) {
        const data: Partial<RPerson> = { nome: p.name, foto: p.photo ?? null, cor: p.color ?? null, u: p.u, apagado: false };
        if (!r) { data.uid = p.id === ME ? me.uid : null; data.criadoPor = me.uid; }
        batch.set(doc(db, "grupos", g, "pessoas", pid), data, { merge: true }); n++;
      }
    }
    // pessoas apagadas (só quem não tem conta)
    for (const [k, t] of Object.entries(s.del)) {
      if (!k.startsWith("players:")) continue;
      const pid = k.slice(8); const r = people.get(pid);
      if (r && !r.apagado && !r.uid && t > r.u) { batch.set(doc(db, "grupos", g, "pessoas", pid), { apagado: true, u: t }, { merge: true }); n++; }
    }
    // partidas
    for (const m of s.matches) {
      const r = matches.get(m.id);
      if (r && !(m.u > r.u)) continue;
      const game = gameById.get(m.gameId);
      if (!game) continue;
      const parts: RPart[] = m.participants.map((p) => ({ pessoa: p.playerId === ME ? myPid! : p.playerId, position: p.position ?? null, score: p.score ?? null, mvp: !!p.mvp }));
      const data: RMatch = {
        jogo: game.name, modo: m.modeId ? game.modes.find((x) => x.id === m.modeId)?.name ?? null : null,
        expansoes: m.expansionIds.map((id) => game.expansions.find((x) => x.id === id)?.name).filter((x): x is string => !!x),
        date: m.date, time: m.time ?? "", location: m.location ?? "", type: m.type, outcome: m.outcome ?? null,
        participantes: parts, pessoas: parts.map((p) => p.pessoa), notes: m.notes ?? "", tags: m.tags, fotos: m.photos,
        batchId: m.batchId ?? null, duration: m.duration ?? null, createdAt: m.createdAt,
        by: m.by ?? r?.by ?? me.uid, byName: m.byName ?? r?.byName ?? (people.get(myPid)?.nome || me.displayName || ""), u: m.u, apagado: false,
      };
      batch.set(doc(db, "grupos", g, "partidas", m.id), data); n++;
    }
    for (const [k, t] of Object.entries(s.del)) {
      if (!k.startsWith("matches:")) continue;
      const id = k.slice(8); const r = matches.get(id);
      if (r && !r.apagado && t > r.u) { batch.set(doc(db, "grupos", g, "partidas", id), { apagado: true, u: t }, { merge: true }); n++; }
    }
    // espaço privado: coleção, desejos, categorias, escondidos
    const hidden: Record<string, number> = { ...(priv?.hidden ?? {}) };
    for (const p of s.players) {
      if (p.id === ME) continue;
      const h = hidden[p.id] || 0;
      if (!!p.archived !== h > 0) hidden[p.id] = p.archived ? tick() : -tick();
    }
    const privDel: Record<string, number> = {};
    Object.entries(s.del).forEach(([k, v]) => { if (k.startsWith("games:") || k.startsWith("wishlist:") || k.startsWith("cat:")) privDel[k] = v; });
    const nextPriv: Omit<RPriv, "u"> = { games: s.games.filter((x) => !(x.status === "joguei" && x.id.startsWith("g_") && x.u <= 1)), wishlist: s.wishlist, categories: s.categories, catU: s.catU ?? {}, hidden, del: privDel, onboardingDone: s.onboardingDone };
    const nextKey = privKey(nextPriv);
    if (nextKey !== privJson) {
      batch.set(doc(db, "usuarios", me.uid, "privado", "estado"), { ...nextPriv, u: tick() }); n++;
    }
    if (n) await batch.commit();
    if (gid !== g) return;
    privJson = nextKey;
    const missing = await uploadPhotos(photos);
    if (gid !== g) return;
    const same = useStore.getState().s === s;
    set(missing ? { err: "Algumas fotos ainda não foram para a nuvem. O app tenta de novo sozinho.", savedAt: 0 } : { err: "", savedAt: same ? Date.now() : 0 });
    if (missing) schedulePush(60_000);
  } catch (e) {
    set({ savedAt: 0, err: navigator.onLine ? (e as Error).message : "Sem internet: salvo no aparelho, envia quando voltar." });
    schedulePush(60_000);
  } finally {
    pushing = false;
    if (pushAgain) schedulePush(300);
  }
}

/* ------------------------------ fotos ------------------------------ */

const upKey = () => `pj-cloud-fotos-${gid}`;
/** Envia as fotos que faltam e devolve quantas falharam. */
async function uploadPhotos(ids: Set<string>): Promise<number> {
  const g = gid; let failed = 0;
  const done = new Set<string>(JSON.parse(localStorage.getItem(upKey()) || "[]"));
  for (const id of ids) {
    if (done.has(id)) continue;
    const b = await getPhotoBlob(id); if (!b) continue;
    if (gid !== g) return failed; // trocou de grupo no meio
    try {
      const small = b.size > 220_000 ? await compressImage(b, 900, 0.72) : b;
      await setDoc(doc(db, "grupos", g!, "fotos", id), { data: await blobToDataUrl(small), dono: me!.uid });
      done.add(id);
      localStorage.setItem(upKey(), JSON.stringify([...done]));
    } catch { failed++; }
  }
  return failed;
}
async function loadRemotePhoto(id: string) {
  if (!gid) return null;
  const d = await getDoc(doc(db, "grupos", gid, "fotos", id)).catch(() => null);
  const data = (d?.data() as { data?: string } | undefined)?.data;
  if (!data) return null;
  const blob = await dataUrlToBlob(data);
  await putPhoto(blob, id);
  // já está na nuvem: não precisa subir de novo
  localStorage.setItem(upKey(), JSON.stringify([...new Set([...JSON.parse(localStorage.getItem(upKey()) || "[]"), id])]));
  return blob;
}

export { referencedPhotos };
