import { plural } from "../lib/util";
import { useEffect, useRef, useState } from "react";
import { Download, Upload, History, Cloud, CloudOff, Link2, Smartphone, RefreshCw, Tags, X, Plus, HardDrive } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useSync, syncNow, setToken, disconnect, shareLink } from "../store/sync";
import { useCloud } from "../cloud/cloud";
import { CloudStatus } from "./Turma";
import { PageHeader } from "../ui/parts";
import { SectionTitle, ConfirmButton } from "../ui/ui";
import { exportBackup, readBackup, prepareRestore } from "../lib/backup";
import { loadBackup, storageEstimate } from "../lib/db";
import { emptyState } from "../lib/migrate";
import type { State } from "../lib/types";
import { appVersion, checkForUpdate, hardUpdate } from "../lib/pwa";
import { ArrowDownToLine } from "lucide-react";

export function SettingsScreen() {
  const s = useStore((x) => x.s);
  const { replace, showToast } = useStore.getState();
  const fileRef = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<{ savedAt: string; state: State } | null>(null);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<State | null>(null);
  const persisted = useStore((x) => x.persisted);
  const cloudOn = useCloud((x) => x.phase === "on");
  const inGroup = useCloud((x) => x.phase === "on" && !x.personal);
  const ghOn = useSync((x) => x.on);
  const syncOn = ghOn || cloudOn;
  useEffect(() => { loadBackup().then(setBackup); storageEstimate().then(setUsage); }, [s.matches.length, s.games.length]);

  return (
    <div>
      <PageHeader back={() => history.back()} eyebrow="Seu aparelho" title="Configurações" />
      <Install />
      <SectionTitle>Sua conta</SectionTitle>
      {cloudOn ? <CloudStatus /> : <AccountPrompt />}
      {ghOn && !cloudOn && <SyncCard />}

      <SectionTitle>Backup</SectionTitle>
      <div className="card divide-y divide-line">
        <Row icon={<Download size={20} />} title="Exportar tudo" text="Um arquivo com partidas, jogos, jogadores e fotos. Guarde no Drive ou mande para você mesmo.">
          <button className="btn btn-primary" disabled={busy} onClick={async () => { setBusy(true); try { await exportBackup(s); } finally { setBusy(false); } }}>{busy ? "Gerando…" : "Exportar"}</button>
        </Row>
        <Row icon={<Upload size={20} />} title="Restaurar de um arquivo" text="Aceita backups deste app e do app antigo. O estado atual é guardado antes.">
          <button className="btn btn-outline" onClick={() => fileRef.current?.click()}>Escolher arquivo</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            try { setPending(await readBackup(f, s)); } catch (err) { showToast((err as Error).message, "warn"); }
          }} />
        </Row>
        {pending && (
          <div className="px-4 py-4 bg-gold/8 anim-pop">
            <div className="font-semibold">Trocar pelos dados do arquivo?</div>
            <div className="text-sm text-muted mt-0.5">O arquivo tem {plural(pending.matches.length, "partida", "partidas")}, {plural(pending.games.length, "jogo", "jogos")} e {plural(pending.players.length - 1, "jogador", "jogadores")}. Hoje você tem {plural(s.matches.length, "partida", "partidas")}. O estado atual fica guardado em "Voltar no tempo".</div>
            <div className="flex gap-2 mt-3">
              <button className="btn btn-stamp" onClick={() => { replace(pending, "Passaporte restaurado"); setPending(null); }}>Trocar</button>
              <button className="btn btn-ghost" onClick={() => setPending(null)}>Cancelar</button>
            </div>
          </div>
        )}
        <Row icon={<History size={20} />} title="Voltar no tempo" text={backup ? `Cópia automática de ${new Date(backup.savedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} (${backup.state.matches.length} partidas). O app guarda uma cópia por hora.` : "Ainda não há cópia automática."}>
          {backup && <ConfirmButton label="Restaurar cópia" confirmLabel="Trocar pelos dados da cópia" onConfirm={() => replace(prepareRestore(backup.state, s), "Cópia restaurada")} className="btn-outline !text-ink" />}
        </Row>
      </div>

      <Categories />

      <SectionTitle>Aparelho</SectionTitle>
      <div className="card divide-y divide-line">
        <UpdateRow />
        <Row icon={<HardDrive size={20} />} title="Espaço usado" text={usage ? `${(usage.used / 1048576).toFixed(1)} MB de ${(usage.quota / 1073741824).toFixed(1)} GB disponíveis. As fotos ficam reduzidas para ocupar pouco.${persisted === false && !syncOn ? " Atenção: o navegador pode apagar dados de sites pouco usados. Instale o app, ligue a sincronização ou exporte backups." : ""}` : "—"} />
        <Row icon={<RefreshCw size={20} />} title="Começar do zero" text={inGroup ? "Apaga tudo deste aparelho, da sua conta e as suas partidas na turma, para todos. Exporte um backup antes." : cloudOn ? "Apaga tudo deste aparelho e da sua conta na nuvem. Exporte um backup antes." : syncOn ? "Apaga tudo deste aparelho E dos outros aparelhos sincronizados. Exporte um backup antes." : "Apaga tudo deste aparelho. Exporte um backup antes."}>
          <ConfirmButton label="Apagar tudo" confirmLabel="Sim, apagar tudo" onConfirm={() => {
            const t = Date.now(); const del: Record<string, number> = { ...s.del };
            (["games", "players", "matches", "wishlist"] as const).forEach((k) => (s[k] as { id: string }[]).forEach((x) => { if (x.id !== "me") del[`${k}:${x.id}`] = t; }));
            replace({ ...emptyState(), del }, "Passaporte zerado");
          }} />
        </Row>
      </div>
      <p className="text-xs text-muted text-center mt-8">Passaporte de Jogos</p>
    </div>
  );
}

/** Quem ainda não entrou: o passaporte só existe neste aparelho. */
export function AccountPrompt() {
  const phase = useCloud((x) => x.phase);
  const ghOn = useSync((x) => x.on);
  if (ghOn || phase === "off" || phase === "loading" || phase === "on") return null;
  return (
    <a href="#/turma" className="card p-4 flex items-center gap-3">
      <span className="w-10 h-10 rounded-xl bg-paper-2 text-accent flex items-center justify-center shrink-0"><CloudOff size={20} /></span>
      <span className="flex-1 min-w-0">
        <span className="block font-semibold">Salve seu passaporte na nuvem</span>
        <span className="block text-sm text-muted">Hoje ele só existe neste aparelho: se apagar o app, perde tudo. Entre com o Google para não perder.</span>
      </span>
      <span className="btn btn-stamp shrink-0">Entrar</span>
    </a>
  );
}

function UpdateRow() {
  const [st, setSt] = useState<"" | "procurando" | "atual" | "atualizando" | "offline">("");
  const text = st === "procurando" ? "Procurando versão nova…" : st === "atual" ? "Você já está na versão mais nova." : st === "atualizando" ? "Versão nova encontrada, abrindo…" : st === "offline" ? "Sem internet agora. Tente de novo depois." : `O app se atualiza sozinho. Se as capas ou telas estiverem diferentes do computador, toque aqui. Versão ${appVersion()}.`;
  return (
    <Row icon={<ArrowDownToLine size={20} />} title="Atualizar o app" text={text}>
      <button className="btn btn-outline" disabled={st === "procurando" || st === "atualizando"} onClick={async () => {
        setSt("procurando");
        const r = await checkForUpdate(true);
        setSt(r);
        if (r === "atual") setTimeout(() => setSt(""), 4000);
      }}>Atualizar agora</button>
      {st === "atual" && <button className="btn btn-ghost text-sm" onClick={() => void hardUpdate()}>Recarregar do zero</button>}
    </Row>
  );
}

function Row({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-4">
      <div className="flex gap-3 flex-1 min-w-0">
        <span className="w-10 h-10 rounded-xl bg-paper-2 text-accent flex items-center justify-center shrink-0">{icon}</span>
        <div className="min-w-0"><div className="font-semibold">{title}</div><div className="text-sm text-muted">{text}</div></div>
      </div>
      {children && <div className="flex gap-2 sm:shrink-0 pl-13 sm:pl-0">{children}</div>}
    </div>
  );
}

function SyncCard() {
  const sync = useSync();
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const when = sync.last ? new Date(sync.last).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";
  return (
    <>
      <SectionTitle>Sincronizar com outro aparelho</SectionTitle>
      <div className="card p-4">
        {sync.on ? (
          <>
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-leaf/12 text-leaf flex items-center justify-center shrink-0">{sync.err ? <CloudOff size={20} /> : <Cloud size={20} />}</span>
              <div className="flex-1 min-w-0">
                <div className="font-semibold">{sync.err ? sync.err : sync.busy ? "Sincronizando…" : "Sincronizado"}</div>
                <div className="text-sm text-muted">{when ? `Última vez: ${when}` : "Aguardando a primeira sincronização"}{sync.photosPending > 0 ? ` · ${plural(sync.photosPending, "foto", "fotos")} na fila` : ""}</div>
              </div>
              <button className="btn btn-ghost !px-2.5" onClick={() => syncNow()} aria-label="Sincronizar agora"><RefreshCw size={19} className={sync.busy ? "animate-spin" : ""} /></button>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <button className="btn btn-outline" onClick={async () => { await navigator.clipboard.writeText(shareLink()); setCopied(true); setTimeout(() => setCopied(false), 2000); }}><Link2 size={17} /> {copied ? "Link copiado" : "Copiar link para outro aparelho"}</button>
              <ConfirmButton label="Desligar neste aparelho" confirmLabel="Desligar" onConfirm={disconnect} />
            </div>
            <p className="text-xs text-muted mt-3">O link leva o código de acesso: mande só para os seus aparelhos.</p>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">Com a sincronização ligada, o celular e o computador mostram o mesmo passaporte, e tudo fica guardado também na nuvem. Abra o link de acesso neste aparelho ou cole o código abaixo.</p>
            <details className="text-sm text-muted mt-2"><summary className="cursor-pointer text-accent font-semibold min-h-11 flex items-center">Como funciona</summary><p className="mt-1">Os dados ficam num repositório privado do seu GitHub (ramo "dados"). O código de acesso fica só neste aparelho e só abre esse repositório. Sem internet o app continua funcionando e sincroniza quando a conexão volta.</p></details>
            <div className="flex gap-2 mt-3">
              <input className="input" placeholder="Link ou código de acesso" value={code} onChange={(e) => setCode(e.target.value)} />
              <button className="btn btn-stamp shrink-0" disabled={!code.trim()} onClick={() => { setToken(code); setCode(""); }}>Ligar</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: BIPEvent | null = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as BIPEvent; });

function Install() {
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
  const [can, setCan] = useState(!!deferred);
  useEffect(() => { const f = () => setCan(true); addEventListener("beforeinstallprompt", f); return () => removeEventListener("beforeinstallprompt", f); }, []);
  if (standalone) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <div className="card p-4 flex items-center gap-3 bg-navy !border-navy text-tint">
      <Smartphone size={26} className="shrink-0" />
      <div className="flex-1 text-sm">
        <div className="font-semibold text-white">Instalar como app</div>
        {ios ? "No Safari: Compartilhar → Adicionar à Tela de Início." : can ? "Abre em tela cheia e funciona sem internet." : "Use o menu do navegador → Instalar app / Adicionar à tela inicial."}
      </div>
      {can && !ios && <button className="btn bg-peach text-navy-ink shrink-0" onClick={async () => { await deferred?.prompt(); deferred = null; setCan(false); }}>Instalar</button>}
    </div>
  );
}

function Categories() {
  const cats = useStore((x) => x.s.categories);
  const [n, setN] = useState("");
  const add = () => { const v = n.trim(); if (v && !cats.includes(v)) actions.setCategories([...cats, v]); setN(""); };
  return (
    <>
      <SectionTitle>Categorias</SectionTitle>
      <div className="card p-4">
        <div className="flex items-center gap-2 eyebrow mb-3"><Tags size={14} /> Usadas para filtrar a coleção</div>
        <div className="flex flex-wrap gap-2 mb-3">
          {cats.map((c) => (
            <span key={c} className="chip !pr-1">{c}
              <button className="w-7 h-7 rounded-full flex items-center justify-center text-muted hover:bg-paper-2" aria-label={`Remover ${c}`} onClick={() => actions.setCategories(cats.filter((x) => x !== c), { from: c, to: null })}><X size={14} /></button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input className="input" placeholder="Nova categoria" value={n} onChange={(e) => setN(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
          <button className="btn btn-outline shrink-0" onClick={add} aria-label="Adicionar"><Plus size={18} /></button>
        </div>
      </div>
    </>
  );
}
