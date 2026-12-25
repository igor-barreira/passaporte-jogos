import { useEffect, useState } from "react";
import { CloudCheck, CloudUpload, Link2, LogOut, UserPlus, Users, Share2, Check, KeyRound, Mail } from "lucide-react";
import { useCloud, cloud, inviteLink, pendingInvite, prepareLogin, startCloud, type FeedItem } from "../cloud/cloud";
import { useStore } from "../store/store";
import { PageHeader } from "../ui/parts";
import { Avatar, SectionTitle, ConfirmButton, Field, GameCover } from "../ui/ui";
import { relativeDay } from "../lib/dates";
import { cls, plural } from "../lib/util";

/** Turma: contas, convite e as partidas de todo mundo. */
export function TurmaScreen({ standalone }: { standalone?: boolean }) {
  const c = useCloud();
  const account = c.phase === "signedOut" || c.phase === "noGroup" || (c.phase === "on" && c.personal);
  const title = account ? "Minha conta" : c.phase === "on" ? c.groupName || "Turma" : "Turma";
  return (
    <div className={cls(standalone && "max-w-lg mx-auto px-4 pb-10")}>
      <PageHeader detail={standalone} back={standalone ? () => { location.hash = "#/"; } : () => history.back()} eyebrow={account ? "Salvo na nuvem" : "Jogar junto"} title={title} />
      {!c.configured ? <NotConfigured />
        : c.phase === "loading" ? <p className="text-muted py-10 text-center">Conectando…</p>
        : c.phase === "error" ? <ErrorCard />
        : c.phase === "signedOut" ? <AuthCard />
        : c.phase === "noGroup" ? <NoGroup />
        : c.phase === "claim" ? <Claim />
        : c.personal ? <PersonalHome />
        : <GroupHome />}
      {c.err && c.phase !== "signedOut" && <p className="text-sm text-stamp mt-4 text-center">{c.err}</p>}
    </div>
  );
}

function NotConfigured() {
  return (
    <div className="card p-5">
      <div className="font-semibold">A turma ainda não foi ativada neste app</div>
      <p className="text-sm text-muted mt-1">Quando estiver ativa, cada pessoa terá a própria conta, as partidas aparecem no celular de todo mundo que jogou, e dá para marcar quem não tem o app.</p>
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
  const [mode, setMode] = useState<"entrar" | "criar">(pendingInvite() ? "criar" : "entrar");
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
      {pendingInvite() && (
        <div className="rounded-2xl bg-navy text-tint p-4 mb-4">
          <div className="display text-2xl">Você foi convidado</div>
          <p className="text-sm text-tint/90 mt-0.5">Crie sua conta (ou entre) para fazer parte da turma. As partidas em que você jogou aparecem no seu passaporte.</p>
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
        {mode === "criar" && <Field label="Seu nome (como a turma te conhece)"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></Field>}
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

function PersonalHome() {
  return <div className="grid grid-cols-1 gap-3"><CloudStatus /><NoGroup /></div>;
}

function NoGroup() {
  const busy = useCloud((c) => c.busy);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  return (
    <div className="grid grid-cols-1 gap-3 min-w-0">
      <div className="card p-5">
        <div className="font-semibold flex items-center gap-2"><Users size={18} /> Criar uma turma</div>
        <p className="text-sm text-muted mt-1">Você cria e manda o convite para quem joga com você.</p>
        <div className="flex gap-2 mt-3">
          <input className="input" placeholder="Nome da turma (ex.: Jogatina de sexta)" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn btn-stamp shrink-0" disabled={busy || !name.trim()} onClick={() => cloud.createGroup(name)}>Criar</button>
        </div>
      </div>
      <div className="card p-5">
        <div className="font-semibold flex items-center gap-2"><Link2 size={18} /> Tenho um convite</div>
        <div className="flex gap-2 mt-3">
          <input className="input" placeholder="Cole o link do convite" value={link} onChange={(e) => setLink(e.target.value)} />
          <button className="btn btn-outline shrink-0" disabled={busy || !link.trim()} onClick={() => cloud.joinGroup(link)}>Entrar</button>
        </div>
      </div>
      <AccountRow />
    </div>
  );
}

function Claim() {
  const { claimable, busy } = useCloud();
  return (
    <div className="card p-5">
      <div className="display text-3xl text-navy-ink">Você já aparece em partidas?</div>
      <p className="text-sm text-muted mt-1">Alguém da turma pode ter te marcado antes de você ter o app. Se for você, toque no seu nome e essas partidas entram no seu passaporte.</p>
      <div className="grid grid-cols-2 gap-2 mt-4">
        {claimable.map((p) => (
          <button key={p.pid} disabled={busy} onClick={() => cloud.claim(p.pid)} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3 text-left hover:border-accent">
            <Avatar player={{ name: p.name, photo: p.photo ?? null, color: p.color }} size={40} />
            <span className="font-semibold truncate">{p.name}</span>
          </button>
        ))}
      </div>
      <button className="btn btn-outline w-full mt-4" disabled={busy} onClick={() => cloud.claim(null)}><UserPlus size={18} /> Não, sou novo na turma</button>
    </div>
  );
}

function GroupHome() {
  const { people, feed, uid } = useCloud();
  const [copied, setCopied] = useState(false);
  const withApp = people.filter((p) => p.uid);
  const guests = people.filter((p) => !p.uid);
  const share = async () => {
    const url = inviteLink();
    if (navigator.share) { try { await navigator.share({ title: "Passaporte de Jogos", text: "Entra na nossa turma no Passaporte de Jogos:", url }); return; } catch { /* cancelado */ } }
    await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  return (
    <>
      <div className="rounded-3xl bg-navy text-tint p-5 relative overflow-hidden">
        <img src={`${import.meta.env.BASE_URL}crest.webp`} alt="" className="absolute -right-6 -bottom-8 w-40 h-40 object-contain opacity-[0.12]" />
        <div className="relative">
          <div className="text-[11px] uppercase tracking-[0.16em] text-tint/85">{plural(withApp.length, "pessoa", "pessoas")} com o app · {plural(guests.length, "marcada", "marcadas")} sem o app</div>
          <div className="flex -space-x-2 mt-3">
            {withApp.slice(0, 10).map((p) => <span key={p.pid} className="ring-2 ring-navy rounded-full"><Avatar player={{ name: p.name, photo: p.photo ?? null, color: p.color }} size={38} /></span>)}
          </div>
          <button className="btn bg-peach text-navy-ink mt-4" onClick={share}>{copied ? <><Check size={17} /> Link copiado</> : <><Share2 size={17} /> Convidar pessoas</>}</button>
          <p className="text-xs text-tint/85 mt-2">Quem abrir o link cria a conta e entra na turma. Quem já foi marcado numa partida escolhe o próprio nome.</p>
        </div>
      </div>

      <div className="mt-4"><CloudStatus /></div>

      <SectionTitle>Partidas da turma</SectionTitle>
      {!feed.length ? <p className="text-sm text-muted">Nenhuma partida ainda. Registre uma marcando alguém da turma: ela aparece no celular de todo mundo que jogou.</p> : (
        <div className="card overflow-hidden divide-y divide-line">
          {feed.slice(0, 40).map((f) => <FeedRow key={f.id} f={f} myUid={uid} />)}
        </div>
      )}

      {guests.length > 0 && (
        <>
          <SectionTitle>Marcadas sem o app</SectionTitle>
          <div className="flex flex-wrap gap-2">{guests.map((p) => <span key={p.pid} className="chip">{p.name}</span>)}</div>
          <p className="text-xs text-muted mt-2">Se uma delas criar conta pelo convite, escolhe o próprio nome e recebe as partidas.</p>
        </>
      )}
      <div className="mt-8"><AccountRow /></div>
    </>
  );
}

function FeedRow({ f, myUid }: { f: FeedItem; myUid: string | null }) {
  const open = useStore((s) => s.open);
  const inMine = useStore((s) => s.s.matches.some((m) => m.id === f.id));
  const myPid = useCloud((c) => c.myPid);
  const winners = f.type === "competitivo" ? f.people.filter((p) => Number(p.position) === 1).map((p) => (p.pid === myPid ? "Você" : p.name)) : [];
  const res = f.type === "competitivo" ? (winners.length ? `${winners.join(", ")} venceu` : "") : f.outcome === "vitoria" ? "Venceram juntos" : "Perderam juntos";
  return (
    <button disabled={!inMine} onClick={() => open({ kind: "match", id: f.id })} className="w-full text-left px-4 py-3 flex items-start gap-3 disabled:cursor-default">
      <GameCover game={{ name: f.game, cover: null }} size="xs" className="w-11 h-11 rounded-xl shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="font-semibold truncate">{f.game} <span className="text-muted font-normal text-sm">· {relativeDay(f.date)}</span></div>
        <div className="text-sm text-muted truncate">{[...f.people].sort((a, b) => (a.pid === myPid ? -1 : b.pid === myPid ? 1 : 0)).map((p) => (p.pid === myPid ? "você" : p.name)).join(", ")}</div>
        <div className="text-xs text-muted mt-0.5">{res}{res ? " · " : ""}registrada por {f.by === myUid ? "você" : f.byName || "alguém"}</div>
      </div>
    </button>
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
