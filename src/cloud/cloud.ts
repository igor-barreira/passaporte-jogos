import { create } from "zustand";
import { useEffect, useState } from "react";
import { cloudConfig, ADMIN_HASHES, USE_EMULATOR } from "./config";
import type { ColorId } from "../lib/theme";

/* Estado leve da conta e dos amigos (@usuário, marcações, turmas). O Firebase só é
   carregado (import dinâmico) quando a pessoa entra na conta. Toda conta salva o
   passaporte na nuvem (engine.ts); jogar com amigos fica em social.ts. */

export type CloudPhase = "off" | "loading" | "signedOut" | "on" | "error";

export type Marcar = "todos" | "aprovar" | "ninguem";
/** Cartão público de uma conta. */
export interface Perfil { uid: string; usuario: string; nome: string; cor: ColorId | null; foto: string | null; fotoId: string | null; marcar: Marcar }
/** Partida em que me marcaram e que espera a minha autorização. */
export interface Marcacao { id: string; autor: string; autorNome: string; autorUsuario: string; jogo: string; date: string; pessoas: string[]; resultado: string }
export interface Turma { id: string; nome: string; criadoPor: string; membros: Perfil[]; total: number; feed: FeedItem[] }
export interface FeedItem {
  id: string; game: string; date: string; type: string; outcome?: string; by?: string; byName?: string; createdAt: string;
  people: { uid: string | null; name: string; position?: number | null; score?: number | null }[];
}

interface CloudState {
  configured: boolean;
  phase: CloudPhase;
  uid: string | null;
  email: string | null;
  /** última vez em que tudo deste aparelho estava confirmado na nuvem (0 = ainda não) */
  savedAt: number;
  /** amigos: "indisponivel" = o servidor ainda não aceita esta parte */
  social: "off" | "loading" | "on" | "indisponivel";
  perfil: Perfil | null;
  pendentes: Marcacao[];
  turmas: Turma[];
  bloqueados: { uid: string; usuario: string }[];
  err: string;
  busy: boolean;
}

export const useCloud = create<CloudState>(() => ({
  configured: !!cloudConfig(), phase: cloudConfig() ? "loading" : "off", uid: null, email: null,
  savedAt: 0, social: "off", perfil: null, pendentes: [], turmas: [], bloqueados: [], err: "", busy: false,
}));

const LS_ACTIVE = "pj-cloud", LS_INVITE = "pj-invite", LS_FRIEND = "pj-amigo";
export const cloudActive = () => useCloud.getState().phase === "on";
/** Conta de administração (vê todos os perfis). No simulador, admin@teste.com. */
const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const adminSeen = new Map<string, boolean>();
export function useIsAdmin() {
  const email = useCloud((c) => (c.phase === "on" ? c.email : null));
  // null = ainda conferindo (a página Contas espera em vez de piscar "não é admin")
  const [ok, setOk] = useState<boolean | null>(() => (email ? adminSeen.get(email) ?? null : false));
  useEffect(() => {
    if (!email) { setOk(false); return; }
    if (adminSeen.has(email)) { setOk(adminSeen.get(email)!); return; }
    if (USE_EMULATOR && email === "admin@teste.com") { setOk(true); return; }
    let on = true;
    sha256(email.toLowerCase()).then((h) => { const v = ADMIN_HASHES.includes(h); adminSeen.set(email, v); if (on) setOk(v); }).catch(() => {});
    return () => { on = false; };
  }, [email]);
  return ok;
}

type Engine = typeof import("./engine");
let engine: Promise<Engine> | null = null;
const eng = () => (engine ??= import("./engine"));

/** Liga o motor se a pessoa já usou a turma neste aparelho, ou se chegou por convite. */
export function cloudBoot() {
  if (!cloudConfig()) return;
  takeLink();
  addEventListener("hashchange", () => { if (takeLink() && useCloud.getState().phase === "on") void social((e) => e.tryPending()); });
  if (localStorage.getItem(LS_ACTIVE) || pendingInvite() || pendingFriend()) startCloud();
  else useCloud.setState({ phase: "signedOut" });
}
/** Convite de turma (#/entrar/<id>) ou link de amigo (#/u/<usuário>): guarda até a pessoa entrar na conta. */
function takeLink() {
  const t = location.hash.match(/^#\/entrar\/([\w-]+)/), u = location.hash.match(/^#\/u\/([\w.]+)/);
  if (!t && !u) return false;
  if (t) localStorage.setItem(LS_INVITE, t[1]);
  if (u) localStorage.setItem(LS_FRIEND, u[1]);
  history.replaceState(null, "", location.pathname + location.search + "#/turma");
  dispatchEvent(new HashChangeEvent("hashchange"));
  return true;
}
export const pendingFriend = () => localStorage.getItem(LS_FRIEND);
export const clearFriend = () => localStorage.removeItem(LS_FRIEND);
export const pendingInvite = () => localStorage.getItem(LS_INVITE);
export const clearInvite = () => localStorage.removeItem(LS_INVITE);
export const markActive = (on: boolean) => (on ? localStorage.setItem(LS_ACTIVE, "1") : localStorage.removeItem(LS_ACTIVE));

export async function startCloud() {
  if (!cloudConfig()) return;
  useCloud.setState({ phase: "loading" });
  try { (await eng()).start(); } catch (e) { useCloud.setState({ phase: "error", err: (e as Error).message }); }
}

/** Motor já carregado: permite abrir a janela do Google no mesmo instante do toque. */
let loaded: Engine | null = null;
export async function prepareLogin() {
  const e = await eng().catch((x) => { engine = null; throw x; });
  e.start();
  await e.authReady();
  loaded = e;
}
async function googleNow() {
  if (!loaded) { await prepareLogin().catch(() => {}); useCloud.setState({ err: loaded ? "Toque de novo em Continuar com Google." : "Não deu para carregar o login. Confira a internet e tente de novo." }); return; }
  const p = loaded.signInGoogle(); // primeiro a janela, depois o resto
  useCloud.setState({ busy: true, err: "" });
  try { await p; } catch (e) { useCloud.setState({ err: friendly(e) }); } finally { useCloud.setState({ busy: false }); }
}

const run = async <T,>(fn: (e: Engine) => Promise<T>): Promise<T | undefined> => {
  useCloud.setState({ busy: true, err: "" });
  try { const e = await eng(); e.start(); return await fn(e); }
  catch (e) { useCloud.setState({ err: friendly(e) }); return undefined; }
  finally { useCloud.setState({ busy: false }); }
};

export const cloud = {
  signUp: (name: string, email: string, pass: string) => run((e) => e.signUp(name, email, pass)),
  signIn: (email: string, pass: string) => run((e) => e.signIn(email, pass)),
  signInGoogle: googleNow,
  resetPassword: (email: string) => run((e) => e.resetPassword(email)),
  signOut: () => run((e) => e.signOutAll()),
};

/** Ações com amigos. Erros viram mensagem pronta para mostrar (`friendly`). */
export async function social<T>(fn: (e: typeof import("./social")) => Promise<T>): Promise<T> {
  try { return await fn((await eng()).social); }
  catch (e) { throw new Error(navigator.onLine ? friendly(e) : "Sem internet agora. Tente de novo quando a conexão voltar."); }
}

const home = () => `${location.origin}${location.pathname}`;
export const inviteLink = (id: string) => `${home()}#/entrar/${id}`;
export const friendLink = (usuario: string) => `${home()}#/u/${usuario}`;
/** Compartilhar no celular; no computador, copia. Devolve true se copiou. */
export async function shareLink(text: string, url: string) {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: "Passaporte de Jogos", text, url }); } catch { /* cancelado */ } return false; }
  await navigator.clipboard.writeText(url); return true;
}

function friendly(e: unknown): string {
  const code = (e as { code?: string })?.code || "";
  const map: Record<string, string> = {
    "auth/invalid-email": "E-mail inválido.",
    "auth/missing-password": "Digite a senha.",
    "auth/weak-password": "A senha precisa de pelo menos 6 caracteres.",
    "auth/email-already-in-use": "Já existe uma conta com esse e-mail. Use Entrar.",
    "auth/invalid-credential": "E-mail ou senha errados.",
    "auth/wrong-password": "E-mail ou senha errados.",
    "auth/user-not-found": "Não há conta com esse e-mail.",
    "auth/too-many-requests": "Muitas tentativas. Espere um pouco e tente de novo.",
    "auth/network-request-failed": "Sem internet agora.",
    "auth/popup-blocked": "O navegador bloqueou a janela do Google. Toque de novo ou entre com e-mail e senha.",
    "auth/operation-not-supported-in-this-environment": "O Google não abre por aqui. Entre com e-mail e senha.",
    "auth/popup-closed-by-user": "Login com Google cancelado.",
    "auth/cancelled-popup-request": "Login com Google cancelado.",
    "auth/account-exists-with-different-credential": "Esse e-mail já tem conta com senha. Entre com e-mail e senha.",
    "auth/unauthorized-domain": "Este endereço não está liberado para login com Google.",
    "permission-denied": "O servidor não permitiu essa ação.",
    "not-found": "Turma não encontrada. Confira o link do convite.",
  };
  return map[code] || (e as Error)?.message || "Algo deu errado.";
}
