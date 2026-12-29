import { useEffect, useState } from "react";
import { AtSign, Copy, RefreshCw, Search, TriangleAlert } from "lucide-react";
import { social, useIsAdmin } from "../cloud/cloud";
import type { ContaAdmin } from "../cloud/social";
import { PageHeader } from "../ui/parts";
import { AccountGate } from "./Conta";
import { useStore } from "../store/store";
import { cls, normalize, plural } from "../lib/util";

/** Administração (#/admin): todas as contas da plataforma, com o @ de cada uma. Só o admin abre. */
export function AdminScreen() {
  return (
    <div>
      <PageHeader eyebrow="Só para você" title="Contas" />
      <AccountGate><AdminList /></AccountGate>
    </div>
  );
}

const MARCAR: Record<string, string> = { todos: "Recebe marcações direto", aprovar: "Aprova antes", ninguem: "Não recebe marcações" };

function AdminList() {
  const admin = useIsAdmin();
  const [list, setList] = useState<ContaAdmin[] | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const load = () => { setErr(""); social((e) => e.adminContas()).then(setList).catch((e: Error) => setErr(e.message)); };
  useEffect(() => { if (admin) load(); }, [admin]);
  if (admin === null) return null;
  if (!admin) return <p className="text-muted py-10 text-center">Esta página é só da conta de administração.</p>;
  if (err) return (
    <div className="card p-5 text-center">
      <div className="font-semibold">Não deu para carregar as contas</div>
      <p className="text-sm text-muted mt-1">{err} Se as regras novas do Firebase ainda não foram publicadas, publique o firestore.rules e tente de novo.</p>
      <button className="btn btn-primary mt-4" onClick={load}><RefreshCw size={16} /> Tentar de novo</button>
    </div>
  );
  if (!list) return <p className="text-muted py-10 text-center">Carregando contas…</p>;
  const semArroba = list.filter((c) => !c.usuario).length;
  const shown = list.filter((c) => !q || [c.usuario, c.nome, c.email].some((x) => x && normalize(x).includes(normalize(q.replace(/^@/, "")))));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="card p-4"><div className="display text-[34px] text-navy-ink num">{list.length}</div><div className="eyebrow">{list.length === 1 ? "conta" : "contas"}</div></div>
        <div className={cls("card p-4", semArroba > 0 && "!border-stamp")}><div className={cls("display text-[34px] num", semArroba ? "text-stamp" : "text-navy-ink")}>{semArroba}</div><div className="eyebrow">sem @</div></div>
      </div>
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1 min-w-0">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input className="input !pl-10" placeholder="Buscar por @, nome ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn btn-outline !px-3 shrink-0" onClick={() => { setList(null); load(); }} aria-label="Atualizar"><RefreshCw size={18} /></button>
      </div>
      <div className="card divide-y divide-line overflow-hidden">
        {shown.map((c) => (
          <div key={c.uid}>
            <button className="w-full flex items-center gap-3 px-4 py-3 text-left" aria-expanded={open === c.uid} onClick={() => setOpen(open === c.uid ? null : c.uid)}>
              {c.foto ? <img src={c.foto} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
                : <span className="w-10 h-10 rounded-full bg-paper-2 text-muted flex items-center justify-center shrink-0 font-semibold">{(c.nome || c.email || "?")[0]?.toUpperCase()}</span>}
              <span className="flex-1 min-w-0">
                <span className="block font-semibold truncate">{c.usuario ? `@${c.usuario}` : <span className="inline-flex items-center gap-1 text-stamp"><TriangleAlert size={15} /> sem @</span>}</span>
                <span className="block text-sm text-muted truncate">{[c.nome, c.email].filter(Boolean).join(" · ") || "—"}</span>
              </span>
            </button>
            {open === c.uid && (
              <dl className="px-4 pb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-muted">@</dt><dd>{c.usuario ? `@${c.usuario}` : "Ainda não escolheu (o app pede ao entrar)"}</dd>
                <dt className="text-muted">Nome</dt><dd>{c.nome || "—"}</dd>
                <dt className="text-muted">E-mail</dt><dd className="break-all">{c.email || "—"}</dd>
                <dt className="text-muted">Marcações</dt><dd>{c.marcar ? MARCAR[c.marcar] ?? c.marcar : "—"}</dd>
                <dt className="text-muted">Código</dt>
                <dd className="flex items-center gap-2 min-w-0"><span className="truncate font-mono text-xs">{c.uid}</span>
                  <button className="btn btn-ghost !min-h-9 !px-2 shrink-0" aria-label="Copiar código" onClick={() => { void navigator.clipboard.writeText(c.uid); useStore.getState().showToast("Código copiado"); }}><Copy size={15} /></button></dd>
                {c.usuario && <><dt className="text-muted">Link</dt><dd><a className="text-accent underline inline-flex items-center gap-1" href={`#/u/${c.usuario}`}><AtSign size={14} />abrir como amigo</a></dd></>}
              </dl>
            )}
          </div>
        ))}
        {!shown.length && <p className="text-muted text-center py-8">Nenhuma conta encontrada.</p>}
      </div>
      <p className="text-xs text-muted text-center mt-4">{plural(list.length - semArroba, "conta com @", "contas com @")}. A lista vem do servidor; quem só usa o app sem entrar numa conta não aparece aqui.</p>
    </>
  );
}
