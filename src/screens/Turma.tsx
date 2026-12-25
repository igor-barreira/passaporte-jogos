import { useState } from "react";
import { Check, ChevronRight, Link2, LogOut, Pencil, Plus, Share2, UserPlus, UsersRound, X, Ban } from "lucide-react";
import { useCloud, social, inviteLink, shareLink, type FeedItem, type Marcacao, type Turma } from "../cloud/cloud";
import { useStore } from "../store/store";
import { PageHeader } from "../ui/parts";
import { Avatar, SectionTitle, ConfirmButton, EmptyState, GameCover } from "../ui/ui";
import { AccountGate, UsuarioCard, useAction } from "./Conta";
import { relativeDay } from "../lib/dates";
import { cls, plural } from "../lib/util";
import type { Perfil } from "../cloud/cloud";

/** Jogar com amigos: autorizar partidas, adicionar pelo @ e turmas (opcionais). */
export function AmigosScreen({ standalone }: { standalone?: boolean }) {
  const c = useCloud();
  return (
    <div className={cls(standalone && "max-w-lg mx-auto px-4 pb-10")}>
      <PageHeader detail={standalone} back={standalone ? () => { location.hash = "#/"; } : () => history.back()} eyebrow="Marcar e ser marcado" title="Jogar com amigos" />
      <AccountGate>
        {!c.perfil ? <div className="grid grid-cols-1 gap-3"><HowItWorks /><UsuarioCard /></div> : (
          <>
            {c.pendentes.length > 0 && <Pending list={c.pendentes} />}
            <AddFriend />
            <SectionTitle>Minhas turmas</SectionTitle>
            <Groups list={c.turmas} />
            <div className="mt-6"><HowItWorks /></div>
          </>
        )}
      </AccountGate>
    </div>
  );
}

function HowItWorks() {
  return (
    <div className="card p-4 text-sm">
      <div className="font-semibold text-base mb-2">Como funciona</div>
      <ol className="grid gap-2 text-muted">
        <li><b className="text-ink">1. Cada um tem um @usuário.</b> É por ele que você marca alguém.</li>
        <li><b className="text-ink">2. Só uma pessoa registra.</b> A partida aparece no passaporte de todos os marcados.</li>
        <li><b className="text-ink">3. Turma é opcional.</b> Serve para um grupo fixo ver junto as partidas dele.</li>
      </ol>
    </div>
  );
}

function Pending({ list }: { list: Marcacao[] }) {
  const { busy, run } = useAction();
  const reply = (ids: string[], ok: boolean) => run(() => social((e) => e.answer(ids, ok)), ok ? "No seu passaporte" : "Recusada");
  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-2">
        <h2 className="flex-1 font-semibold">{plural(list.length, "partida para autorizar", "partidas para autorizar")}</h2>
        {list.length > 1 && <button className="btn btn-ghost text-accent" disabled={busy} onClick={() => reply(list.map((m) => m.id), true)}>Aceitar todas</button>}
      </div>
      <div className="card divide-y divide-line">
        {list.slice(0, 30).map((m) => (
          <div key={m.id} className="p-4">
            <div className="flex items-start gap-3">
              <GameCover game={{ name: m.jogo, cover: null }} size="xs" className="w-11 h-11 rounded-xl shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold truncate">{m.jogo} <span className="text-muted font-normal text-sm">· {relativeDay(m.date)}</span></div>
                <div className="text-sm text-muted">{m.pessoas.join(", ")}</div>
                <div className="text-xs text-muted mt-0.5">{m.resultado ? `${m.resultado} · ` : ""}marcada por @{m.autorUsuario}</div>
              </div>
            </div>
            <div className="flex gap-2 mt-3">
              <button className="btn btn-primary flex-1" disabled={busy} onClick={() => reply([m.id], true)}><Check size={17} /> Aceitar</button>
              <button className="btn btn-outline" disabled={busy} onClick={() => reply([m.id], false)}><X size={17} /> Recusar</button>
              <ConfirmButton icon={<Ban size={16} />} label="" confirmLabel="Bloquear" className="!px-2.5" onConfirm={() => run(() => social((e) => e.block(m.autor, m.autorUsuario)), `@${m.autorUsuario} bloqueado`)} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AddFriend() {
  const [name, setName] = useState("");
  const { busy, run } = useAction();
  return (
    <form className="card p-4" onSubmit={async (e) => { e.preventDefault(); if (await run(async () => { const f = await social((x) => x.addFriend(name)); useStore.getState().showToast(`${f.nome} entrou nos seus jogadores`); })) setName(""); }}>
      <div className="font-semibold flex items-center gap-2"><UserPlus size={18} /> Adicionar pelo @usuário</div>
      <p className="text-sm text-muted mt-0.5">A pessoa entra na sua lista de <a href="#/jogadores" className="text-accent font-semibold">jogadores</a> e já pode ser marcada.</p>
      <div className="flex gap-2 mt-3">
        <input className="input" placeholder="@usuário" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-stamp shrink-0" disabled={busy || name.trim().length < 3}>{busy ? "Buscando…" : "Adicionar"}</button>
      </div>
    </form>
  );
}

function Faces({ list, size = 30 }: { list: Perfil[]; size?: number }) {
  return <span className="flex -space-x-2">{list.slice(0, 6).map((p) => <Face key={p.uid} p={p} size={size} />)}</span>;
}
function Face({ p, size }: { p: Perfil; size: number }) {
  if (p.foto) return <img src={p.foto} alt="" className="rounded-full object-cover shrink-0 ring-2 ring-card" style={{ width: size, height: size }} />;
  return <Avatar player={{ name: p.nome, photo: null, color: p.cor }} size={size} ring />;
}

function Groups({ list }: { list: Turma[] }) {
  const [mode, setMode] = useState<"" | "criar" | "convite">("");
  const [text, setText] = useState("");
  const { busy, run } = useAction();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => { const id = await social((x) => (mode === "criar" ? x.createTurma(text) : x.joinTurma(text))); setText(""); setMode(""); location.hash = `#/turma/${id}`; });
  };
  return (
    <div className="grid grid-cols-1 gap-3">
      {list.length > 0 && (
        <div className="card divide-y divide-line">
          {list.map((t) => (
            <a key={t.id} href={`#/turma/${t.id}`} className="flex items-center gap-3 px-4 py-3.5">
              <span className="w-10 h-10 rounded-xl bg-paper-2 text-accent flex items-center justify-center shrink-0"><UsersRound size={20} /></span>
              <span className="flex-1 min-w-0"><span className="block font-semibold truncate">{t.nome}</span><span className="block text-sm text-muted">{plural(t.total, "pessoa", "pessoas")}</span></span>
              <Faces list={t.membros.slice(0, 3)} /><ChevronRight size={20} className="text-faint" />
            </a>
          ))}
        </div>
      )}
      {!list.length && !mode && <p className="text-sm text-muted">Você ainda não está em nenhuma. Não precisa de turma para marcar amigos.</p>}
      {mode ? (
        <form className="card p-4" onSubmit={submit}>
          <div className="font-semibold">{mode === "criar" ? "Nome da turma" : "Link do convite"}</div>
          <div className="flex gap-2 mt-3">
            <input autoFocus className="input" placeholder={mode === "criar" ? "Jogatina de sexta" : "Cole o link"} value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn btn-stamp shrink-0" disabled={busy || !text.trim()}>{mode === "criar" ? "Criar" : "Entrar"}</button>
          </div>
          <button type="button" className="btn btn-ghost mt-1 text-muted" onClick={() => setMode("")}>Cancelar</button>
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-outline" onClick={() => { setText(""); setMode("criar"); }}><Plus size={17} /> Criar turma</button>
          <button className="btn btn-outline" onClick={() => { setText(""); setMode("convite"); }}><Link2 size={17} /> Tenho convite</button>
        </div>
      )}
    </div>
  );
}

/** Página de uma turma: quem faz parte, convite e as partidas do grupo. */
export function TurmaScreen({ id }: { id: string }) {
  const c = useCloud();
  const t = c.turmas.find((x) => x.id === id);
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const { busy, run } = useAction();
  const back = () => { location.hash = "#/turma"; };
  if (!t) return <><PageHeader back={back} title="Turma" />{c.phase === "loading" || c.social === "loading" ? <p className="text-muted py-10 text-center">Conectando…</p> : <EmptyState title="Turma não encontrada" text="Você pode ter saído dela." />}</>;
  return (
    <div>
      <PageHeader detail back={back} eyebrow={plural(t.total, "pessoa", "pessoas")} title={t.nome} actions={<button className="btn btn-ghost !px-2.5" aria-label="Trocar o nome" onClick={() => setName(name === null ? t.nome : null)}><Pencil size={20} /></button>} />
      {name !== null && (
        <form className="flex gap-2 mb-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => social((x) => x.renameTurma(id, name)))) setName(null); }}>
          <input autoFocus className="input" aria-label="Nome da turma" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn btn-stamp shrink-0" disabled={busy || !name.trim()}>Salvar</button>
        </form>
      )}
      <div className="card p-4">
        <div className="flex flex-wrap gap-x-4 gap-y-3">
          {t.membros.map((p) => (
            <span key={p.uid} className="flex items-center gap-2 min-w-0"><Face p={p} size={36} /><span className="min-w-0"><span className="block text-sm font-semibold truncate">{p.uid === c.uid ? "Você" : p.nome}</span><span className="block text-xs text-muted truncate">@{p.usuario}</span></span></span>
          ))}
        </div>
        <button className="btn btn-stamp w-full mt-4" onClick={async () => { if (await shareLink(`Entra na turma ${t.nome} no Passaporte de Jogos:`, inviteLink(id))) { setCopied(true); setTimeout(() => setCopied(false), 2000); } }}>
          {copied ? <><Check size={17} /> Link copiado</> : <><Share2 size={17} /> Convidar pessoas</>}
        </button>
      </div>
      <SectionTitle>Partidas da turma</SectionTitle>
      {!t.feed.length ? <p className="text-sm text-muted">Quando 2 ou mais pessoas da turma jogarem juntas, a partida aparece aqui para todos. Anotações e fotos não aparecem.</p> : (
        <div className="card overflow-hidden divide-y divide-line">{t.feed.map((f) => <FeedRow key={`${f.by}_${f.id}`} f={f} myUid={c.uid} />)}</div>
      )}
      <div className="flex justify-center mt-8"><ConfirmButton icon={<LogOut size={16} />} label="Sair da turma" confirmLabel="Sair mesmo" onConfirm={async () => { if (await run(() => social((e) => e.leaveTurma(id)), "Você saiu da turma")) back(); }} /></div>
    </div>
  );
}

function FeedRow({ f, myUid }: { f: FeedItem; myUid: string | null }) {
  const open = useStore((s) => s.open);
  const inMine = useStore((s) => s.s.matches.some((m) => m.id === f.id));
  const label = (p: FeedItem["people"][number]) => (p.uid && p.uid === myUid ? "você" : p.name);
  const winners = f.type === "competitivo" ? f.people.filter((p) => Number(p.position) === 1).map((p) => (label(p) === "você" ? "Você" : p.name)) : [];
  const res = f.type === "competitivo" ? (winners.length ? `${winners.join(", ")} venceu` : "") : f.outcome === "vitoria" ? "Venceram juntos" : "Perderam juntos";
  return (
    <button disabled={!inMine} onClick={() => open({ kind: "match", id: f.id })} className="w-full text-left px-4 py-3 flex items-start gap-3 disabled:cursor-default">
      <GameCover game={{ name: f.game, cover: null }} size="xs" className="w-11 h-11 rounded-xl shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="font-semibold truncate">{f.game} <span className="text-muted font-normal text-sm">· {relativeDay(f.date)}</span></div>
        <div className="text-sm text-muted truncate">{f.people.map(label).join(", ")}</div>
        <div className="text-xs text-muted mt-0.5">{res}{res ? " · " : ""}registrada por {f.by === myUid ? "você" : f.byName || "alguém"}</div>
      </div>
    </button>
  );
}
