import { useEffect, useState } from "react";
import { AtSign, Bell, Check, ChevronRight, CloudCheck, CloudOff, CloudUpload, KeyRound, LogOut, Mail, Share2, UserRoundCheck, Ban } from "lucide-react";
import { useCloud, cloud, social, shareLink, friendLink, pendingInvite, pendingFriend, prepareLogin, startCloud, type Marcar } from "../cloud/cloud";
import { useStore } from "../store/store";
import { useSync } from "../store/sync";
import { PageHeader } from "../ui/parts";
import { ConfirmButton, Field } from "../ui/ui";
import { cls, normalize, plural } from "../lib/util";
import type { Player } from "../lib/types";

/** Minha conta: salvamento na nuvem, @usuário e quem pode me marcar. */
export function ContaScreen({ standalone }: { standalone?: boolean }) {
  const c = useCloud();
  return (
    <div className={cls(standalone && "max-w-lg mx-auto px-4 pb-10")}>
      <PageHeader detail={standalone} back={standalone ? () => { location.hash = "#/"; } : () => history.back()} eyebrow="Seu passaporte" title="Minha conta" />
      <AccountGate>
        <div className="grid grid-cols-1 gap-3">
          <CloudStatus />
          <UsuarioCard />
          {c.perfil && <MarcarCard />}
          <AccountRow />
        </div>
      </AccountGate>
    </div>
  );
}

/** Mostra o conteúdo só para quem entrou; antes disso, o login. */
export function AccountGate({ children }: { children: React.ReactNode }) {
  const phase = useCloud((c) => c.phase);
  if (phase === "on") return <>{children}</>;
  if (phase === "loading") return <p className="text-muted py-10 text-center">Conectando…</p>;
  if (phase === "error") return <ErrorCard />;
  if (phase === "off") return <p className="text-muted py-10 text-center">As contas não estão ativas neste app.</p>;
  return <AuthCard />;
}

/** Faz a ação e mostra o erro (ou o ok) num aviso. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(true);
    try { await fn(); if (okMsg) useStore.getState().showToast(okMsg); return true; }
    catch (e) { useStore.getState().showToast((e as Error).message, "warn"); return false; }
    finally { setBusy(false); }
  };
  return { busy, run };
}

const suggest = (name: string) => normalize(name).replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "").slice(0, 20);

/** O @ da pessoa: é por ele que os amigos a marcam. */
export function UsuarioCard({ startEdit, onDone }: { startEdit?: boolean; onDone?: () => void } = {}) {
  const perfil = useCloud((c) => c.perfil);
  const status = useCloud((c) => c.social);
  const [edit, setEdit] = useState(!!startEdit);
  const [name, setName] = useState(() => (startEdit && useCloud.getState().perfil?.usuario) || suggest(useStore.getState().s.profile.name || ""));
  const [copied, setCopied] = useState(false);
  const { busy, run } = useAction();
  const avail = useAvail(perfil && !edit ? "" : name);
  if (status === "indisponivel") return <p className="card p-4 text-sm text-muted">O @usuário e as marcações ainda estão sendo ativados. Seu passaporte já está salvo normalmente.</p>;
  if (status !== "on") return null;
  if (perfil && !edit) return (
    <div className="card p-4">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-xl bg-paper-2 text-accent flex items-center justify-center shrink-0"><AtSign size={20} /></span>
        <div className="flex-1 min-w-0"><div className="font-semibold truncate">@{perfil.usuario}</div><div className="text-sm text-muted">Passe para os amigos te marcarem nas partidas.</div></div>
        <button className="btn btn-ghost !px-2.5 text-accent" onClick={() => { setName(perfil.usuario); setEdit(true); }}>Trocar</button>
      </div>
      <button className="btn btn-outline w-full mt-3" onClick={async () => { if (await shareLink("Me adiciona no Passaporte de Jogos:", friendLink(perfil.usuario))) { setCopied(true); setTimeout(() => setCopied(false), 2000); } }}>
        {copied ? <><Check size={17} /> Link copiado</> : <><Share2 size={17} /> Enviar meu link</>}
      </button>
    </div>
  );
  return (
    <form className="card p-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => social((x) => x.setUsuario(name)), "Pronto, esse @ é seu")) { setEdit(false); onDone?.(); } }}>
      <div className="font-semibold">{perfil ? "Trocar o @usuário" : "Escolha seu @usuário"}</div>
      <p className="text-sm text-muted mt-0.5">É único e é por ele que os amigos te marcam. Quem tiver o seu @ vê seu nome e sua foto.</p>
      <div className="flex gap-2 mt-3">
        <div className="relative flex-1 min-w-0">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">@</span>
          <input className="input !pl-8" aria-label="Seu usuário" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} value={name} onChange={(e) => setName(normalize(e.target.value).replace(/[^a-z0-9_.]/g, ""))} />
        </div>
        <button className="btn btn-stamp shrink-0" disabled={busy || name.length < 3 || avail === "ocupado"}>{busy ? "Vendo…" : "Salvar"}</button>
      </div>
      <p className={cls("text-sm mt-2 min-h-5", avail === "ocupado" ? "text-stamp" : avail === "livre" || avail === "seu" ? "text-leaf" : "text-muted")} aria-live="polite">
        {name.length < 3 ? "De 3 a 20 letras, números, ponto ou _." : avail === "ocupado" ? `@${name} já é de outra pessoa. Tente outro.` : avail === "livre" ? `@${name} está livre.` : avail === "seu" ? "Esse já é o seu." : avail === "invalido" ? "Comece com letra ou número; use só letras, números, ponto ou _." : "Conferindo…"}
      </p>
      {perfil && <button type="button" className="btn btn-ghost mt-1 text-muted" onClick={() => (onDone ? onDone() : setEdit(false))}>Cancelar</button>}
      {perfil && <p className="text-xs text-muted mt-1">Você pode trocar o @ quando quiser, mas não dá para ficar sem.</p>}
    </form>
  );
}

/** Confere se o @ está livre enquanto a pessoa digita. */
function useAvail(name: string) {
  const [st, setSt] = useState<"" | "livre" | "seu" | "ocupado" | "invalido">("");
  useEffect(() => {
    setSt("");
    if (name.length < 3) return;
    let on = true;
    const t = setTimeout(() => { social((e) => e.usuarioLivre(name)).then((r) => on && setSt(r)).catch(() => {}); }, 350);
    return () => { on = false; clearTimeout(t); };
  }, [name]);
  return st;
}

/** Conta sem @ não segue: a tela fica por cima de tudo até a pessoa escolher um (ou sair). */
export function UsuarioGate() {
  const need = useCloud((c) => c.phase === "on" && c.social === "on" && !c.perfil);
  if (!need) return null;
  return (
    <div className="fixed inset-0 z-[70] bg-paper overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="gate-title">
      <div className="max-w-md mx-auto px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-10">
        <img src={`${import.meta.env.BASE_URL}crest.webp`} alt="" className="w-20 h-20 object-contain mx-auto" />
        <div className="eyebrow text-center mt-4">Último passo da sua conta</div>
        <h1 id="gate-title" className="display text-[40px] text-navy-ink text-center mt-1">Crie seu @</h1>
        <p className="text-muted text-center mt-2 mb-5">Ele é único, só seu. É por ele que os amigos te acham e te marcam nas partidas. Seu nome pode ser diferente do @.</p>
        <UsuarioCard />
        <div className="text-center mt-6"><ConfirmButton icon={<LogOut size={16} />} label="Sair da conta" confirmLabel="Sair sem criar o @" onConfirm={() => cloud.signOut()} /></div>
      </div>
    </div>
  );
}

const MARCAR: [Marcar, string, string][] = [
  ["todos", "Quem tiver meu @", "A partida entra direto no meu passaporte."],
  ["aprovar", "Perguntar antes", "Eu autorizo cada partida antes de entrar."],
  ["ninguem", "Ninguém", "Não recebo partidas de outras pessoas."],
];
function MarcarCard() {
  const marcar = useCloud((c) => c.perfil?.marcar);
  const blocked = useCloud((c) => c.bloqueados);
  const { busy, run } = useAction();
  return (
    <div className="card p-4">
      <div className="font-semibold" id="marcar-label">Quem pode me marcar em partidas</div>
      <div role="radiogroup" aria-labelledby="marcar-label" className="grid gap-2 mt-3">
        {MARCAR.map(([v, label, text]) => (
          <button key={v} role="radio" aria-checked={marcar === v} disabled={busy} onClick={() => run(() => social((e) => e.setMarcar(v)))}
            className={cls("flex items-center gap-3 rounded-xl border-2 p-3 text-left", marcar === v ? "border-accent bg-paper-2/60" : "border-line")}>
            <span className={cls("w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0", marcar === v ? "border-accent bg-accent text-white" : "border-line")}>{marcar === v && <Check size={12} strokeWidth={3.5} />}</span>
            <span className="min-w-0"><span className="block font-semibold text-[15px]">{label}</span><span className="block text-sm text-muted">{text}</span></span>
          </button>
        ))}
      </div>
      {blocked.length > 0 && (
        <div className="mt-4">
          <div className="text-sm font-semibold mb-1">Bloqueados</div>
          {blocked.map((b) => <div key={b.uid} className="flex items-center gap-2 text-sm"><span className="flex-1 truncate">@{b.usuario}</span><button className="btn btn-ghost text-accent" onClick={() => run(() => social((e) => e.unblock(b.uid)), "Desbloqueado")}>Desbloquear</button></div>)}
        </div>
      )}
    </div>
  );
}

/** Na página de um jogador: ligar ao @ dele ou bloquear as marcações dele. */
export function LinkConta({ p }: { p: Player }) {
  const on = useCloud((c) => c.phase === "on" && !!c.perfil);
  const blocked = useCloud((c) => c.bloqueados.some((b) => b.uid === p.conta));
  const twin = useStore((x) => (p.conta ? undefined : x.s.players.find((o) => o.id !== p.id && o.conta && o.usuario && normalize(o.name) === normalize(p.name))));
  const n = useStore((x) => x.s.matches.filter((m) => !m.origemU && m.participants.some((q) => q.playerId === p.id)).length);
  const [name, setName] = useState("");
  const { busy, run } = useAction();
  if (!on || p.archived) return null;
  if (p.conta) return (
    <div className="flex items-center gap-2 mb-3 text-sm text-muted">
      <UserRoundCheck size={16} className="text-leaf shrink-0" /><span className="flex-1">{blocked ? "Bloqueado: não pode mais te marcar." : "Recebe no próprio passaporte as partidas em que você marcar."}</span>
      {!blocked && <ConfirmButton icon={<Ban size={15} />} label="Bloquear" confirmLabel="Bloquear marcações" onConfirm={() => run(() => social((e) => e.block(p.conta!, p.usuario ?? "")), "Bloqueado")} />}
    </div>
  );
  const link = (u: string) => run(() => social((e) => e.linkPlayer(p.id, u)), `${p.name} agora recebe as partidas`);
  return (
    <form className="card p-4 mb-3" onSubmit={(e) => { e.preventDefault(); void link(name); }}>
      <div className="font-semibold">{p.name.split(" ")[0]} usa o app?</div>
      <p className="text-sm text-muted mt-0.5">Informe o @ e as partidas que você registrar com essa pessoa vão também para o passaporte dela{n ? `, inclusive ${n === 1 ? "a que já existe" : `as ${n} que já existem`}` : ""}.</p>
      {twin && <button type="button" className="btn btn-primary w-full mt-3" disabled={busy} onClick={() => link(twin.usuario!)}>É a mesma pessoa que @{twin.usuario}</button>}
      <div className="flex gap-2 mt-3">
        <input className="input" placeholder="@usuário" autoCapitalize="none" autoCorrect="off" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-outline shrink-0" disabled={busy || name.trim().length < 3}>{busy ? "Vendo…" : "Ligar"}</button>
      </div>
    </form>
  );
}

/** No Início, só quando há algo a fazer: entrar, escolher o @ ou autorizar partidas. */
export function ContaAviso() {
  const c = useCloud();
  if (c.phase !== "on") return <AccountPrompt />;
  if (c.social !== "on") return null;
  const [href, Icon, title, text] = !c.perfil
    ? ["#/conta", AtSign, "Escolha seu @usuário", "Com ele, os amigos te marcam e a partida aparece no seu passaporte."] as const
    : c.pendentes.length ? ["#/turma", Bell, plural(c.pendentes.length, "partida para autorizar", "partidas para autorizar"), `${c.pendentes[0].autorNome} marcou você em ${c.pendentes[0].jogo}.`] as const
    : [null, null, "", ""] as const;
  if (!href) return null;
  return (
    <a href={href} className="card p-4 flex items-center gap-3">
      <span className="w-10 h-10 rounded-xl bg-paper-2 text-accent flex items-center justify-center shrink-0"><Icon size={20} /></span>
      <span className="flex-1 min-w-0"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{text}</span></span>
      <ChevronRight size={20} className="text-faint" />
    </a>
  );
}

/** Quem ainda não entrou: o passaporte só existe neste aparelho. */
export function AccountPrompt() {
  const phase = useCloud((x) => x.phase);
  const ghOn = useSync((x) => x.on);
  if (ghOn || phase === "off" || phase === "loading" || phase === "on") return null;
  return (
    <a href="#/conta" className="card p-4 flex items-center gap-3">
      <span className="w-10 h-10 rounded-xl bg-paper-2 text-accent flex items-center justify-center shrink-0"><CloudOff size={20} /></span>
      <span className="flex-1 min-w-0">
        <span className="block font-semibold">Salve seu passaporte na nuvem</span>
        <span className="block text-sm text-muted">Hoje ele só existe neste aparelho: se apagar o app, perde tudo. Entre com o Google para não perder.</span>
      </span>
      <span className="btn btn-stamp shrink-0">Entrar</span>
    </a>
  );
}

/** Situação do salvamento na nuvem. */
export function CloudStatus() {
  const { savedAt, err } = useCloud();
  const ok = savedAt > 0;
  const Icon = ok ? CloudCheck : CloudUpload;
  return (
    <div className="card p-4 flex items-center gap-3">
      <span className={cls("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", ok ? "bg-leaf/12 text-leaf" : "bg-paper-2 text-accent")}><Icon size={20} /></span>
      <div className="min-w-0">
        <div className="font-semibold">{ok ? "Tudo salvo na nuvem" : "Falta enviar para a nuvem"}</div>
        <div className="text-sm text-muted">{ok ? `Conferido às ${new Date(savedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}. Em outro aparelho, é só entrar com a mesma conta.` : err || "Está guardado no aparelho e sobe assim que houver conexão. Não apague o app agora."}</div>
      </div>
    </div>
  );
}

function ErrorCard() {
  const err = useCloud((c) => c.err);
  return (
    <div className="card p-5 text-center">
      <div className="font-semibold">Não deu para conectar</div>
      <p className="text-sm text-muted mt-1">{err || "Tente de novo em instantes."}</p>
      <button className="btn btn-primary mt-4" onClick={() => startCloud()}>Tentar de novo</button>
    </div>
  );
}

function AuthCard() {
  const { busy, err } = useCloud();
  const [mode, setMode] = useState<"entrar" | "criar">(pendingInvite() || pendingFriend() ? "criar" : "entrar");
  const [name, setName] = useState(useStore.getState().s.profile.name || "");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [sent, setSent] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { let on = true; prepareLogin().catch(() => {}).finally(() => on && setReady(true)); return () => { on = false; }; }, []);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "criar") cloud.signUp(name || "Eu", email, pass); else cloud.signIn(email, pass);
  };
  return (
    <>
      {(pendingInvite() || pendingFriend()) && (
        <div className="rounded-2xl bg-navy text-tint p-4 mb-4">
          <div className="display text-2xl">{pendingFriend() ? `@${pendingFriend()} te convidou` : "Você foi convidado"}</div>
          <p className="text-sm text-tint/90 mt-0.5">Entre com o Google ou crie sua conta. As partidas em que te marcarem aparecem no seu passaporte.</p>
        </div>
      )}
      <form className="card p-5" onSubmit={submit}>
        <button type="button" className="btn btn-outline w-full" disabled={busy || !ready} onClick={() => cloud.signInGoogle()}>
          <GoogleMark /> {ready ? "Continuar com Google" : "Preparando o Google…"}
        </button>
        <div className="flex items-center gap-3 my-4 text-xs text-muted"><span className="h-px flex-1 bg-line" />ou com e-mail<span className="h-px flex-1 bg-line" /></div>
        <div className="grid grid-cols-2 rounded-xl bg-paper-2 p-1 mb-5">
          {(["entrar", "criar"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
              className={cls("rounded-lg min-h-10 text-sm font-semibold", mode === m ? "bg-card shadow-sm text-ink" : "text-muted")}>{m === "entrar" ? "Entrar" : "Criar conta"}</button>
          ))}
        </div>
        {mode === "criar" && <Field label="Seu nome (como os amigos te conhecem)"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></Field>}
        <Field label="E-mail"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></Field>
        <Field label="Senha" hint={mode === "criar" ? "Pelo menos 6 caracteres. Use a mesma no celular e no computador." : undefined}>
          <input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={mode === "criar" ? "new-password" : "current-password"} required minLength={6} />
        </Field>
        {err && <p className="text-sm text-stamp mb-3">{err}</p>}
        <button className="btn btn-stamp w-full" disabled={busy}>{busy ? "Aguarde…" : mode === "criar" ? "Criar conta" : "Entrar"}</button>
        {mode === "entrar" && (
          <button type="button" className="btn btn-ghost w-full mt-1 text-muted" disabled={!email || busy} onClick={async () => { await cloud.resetPassword(email); setSent(true); }}>
            <KeyRound size={16} /> {sent ? "Enviamos um e-mail para trocar a senha" : "Esqueci a senha"}
          </button>
        )}
      </form>
      <p className="text-xs text-muted text-center mt-4">Com a conta, suas partidas, jogos e fotos ficam salvos na nuvem. Se trocar de celular ou apagar o app, é só entrar de novo. Sem internet, o app continua funcionando.</p>
    </>
  );
}

function AccountRow() {
  const email = useCloud((c) => c.email);
  return (
    <div className="card px-4 py-3 flex items-center gap-3">
      <Mail size={18} className="text-muted shrink-0" />
      <div className="flex-1 min-w-0 text-sm truncate">{email}</div>
      {/* sair envia antes o que falta */}
      <ConfirmButton icon={<LogOut size={16} />} label="Sair" confirmLabel="Sair da conta" onConfirm={() => cloud.signOut()} />
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.6 17.7 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.5 5.8c4.4-4 6.8-10 6.8-17.2z"/>
      <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.8-6z"/>
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z"/>
    </svg>
  );
}
