import { create } from "zustand";
import { cloudConfig } from "./config";
import type { ColorId } from "../lib/theme";

/* Estado leve da conta e da "turma" (grupo de até ~30 pessoas). O Firebase só é
   carregado (import dinâmico) quando a pessoa entra na conta. Toda conta salva o
   passaporte na nuvem: quem não tem turma usa um grupo pessoal, só dela. */

export type CloudPhase = "off" | "loading" | "signedOut" | "noGroup" | "claim" | "on" | "error";

export interface CloudPerson { pid: string; name: string; photo?: string | null; color?: ColorId | null; uid?: string | null }
export interface FeedItem {
  id: string; game: string; date: string; type: string; outcome?: string; by?: string; byName?: string; createdAt: string;
  people: { pid: string; name: string; position?: number | null; score?: number | null }[];
}

interface CloudState {
  configured: boolean;
  phase: CloudPhase;
  uid: string | null;
  email: string | null;
  groupId: string | null;
  groupName: string;
  myPid: string | null;
  /** grupo pessoal: conta salva na nuvem, mas ainda sem turma */
  personal: boolean;
  /** última vez em que tudo deste aparelho estava confirmado na nuvem (0 = ainda não) */
  savedAt: number;
  people: CloudPerson[];
  feed: FeedItem[];
  /** pessoas sem conta que a nova conta pode "assumir" */
  claimable: CloudPerson[];
  err: string;
  busy: boolean;
}

export const useCloud = create<CloudState>(() => ({
  configured: !!cloudConfig(), phase: cloudConfig() ? "loading" : "off", uid: null, email: null, groupId: null, groupName: "",
  myPid: null, personal: false, savedAt: 0, people: [], feed: [], claimable: [], err: "", busy: false,
}));

const LS_ACTIVE = "pj-cloud", LS_INVITE = "pj-invite";
export const cloudActive = () => useCloud.getState().phase === "on";

type Engine = typeof import("./engine");
let engine: Promise<Engine> | null = null;
const eng = () => (engine ??= import("./engine"));

/** Liga o motor se a pessoa já usou a turma neste aparelho, ou se chegou por convite. */
export function cloudBoot() {
  if (!cloudConfig()) return;
  const m = location.hash.match(/^#\/entrar\/([\w-]+)/);
  if (m) { localStorage.setItem(LS_INVITE, m[1]); history.replaceState(null, "", location.pathname + location.search + "#/turma"); }
  if (localStorage.getItem(LS_ACTIVE) || localStorage.getItem(LS_INVITE)) startCloud();
  else useCloud.setState({ phase: "signedOut" });
}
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
  createGroup: (name: string) => run((e) => e.createGroup(name)),
  joinGroup: (gidOrLink: string) => run((e) => e.joinGroup(gidOrLink)),
  claim: (pid: string | null) => run((e) => e.claim(pid)),
  renameGroup: (name: string) => run((e) => e.renameGroup(name)),
  flush: () => run((e) => e.flushNow()),
};

export const inviteLink = () => {
  const g = useCloud.getState().groupId;
  return g ? `${location.origin}${location.pathname}#/entrar/${g}` : "";
};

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
    "permission-denied": "Sem permissão (o convite pode estar errado).",
    "not-found": "Turma não encontrada. Confira o link do convite.",
  };
  return map[code] || (e as Error)?.message || "Algo deu errado.";
}
