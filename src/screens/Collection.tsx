import { useState } from "react";
import { Plus, Search, Star, Trash2, Gift, Pencil } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useDerived } from "../store/derived";
import { PageHeader, GameCard } from "../ui/parts";
import { EmptyState, Segmented, Field, Sheet } from "../ui/ui";
import { isWinFor, ME } from "../lib/stats";
import { normalize, cls, uid, plural } from "../lib/util";
import { todayISO } from "../lib/dates";
import { go } from "../store/router";
import type { Priority, WishItem } from "../lib/types";
import { useCatalogMissing, CatalogCard, CatalogSheet } from "../ui/catalog";
import type { Preset } from "../lib/presets";

type Sort = "jogados" | "recentes" | "az" | "novos";

export function CollectionScreen({ tab }: { tab: "jogos" | "quero" }) {
  const open = useStore((x) => x.open);
  const s = useStore((x) => x.s);
  return (
    <div>
      <PageHeader eyebrow={`${plural(s.games.length, "jogo", "jogos")} · ${s.wishlist.length} na lista`} title="Coleção"
        actions={<button className="btn btn-stamp !px-3" onClick={() => (tab === "jogos" ? open({ kind: "gameForm" }) : document.getElementById("wish-add")?.click())}><Plus size={18} /><span className="hidden sm:inline">{tab === "jogos" ? "Jogo" : "Adicionar"}</span></button>} />
      <div className="mb-4 max-w-sm">
        <Segmented value={tab} options={[["jogos", "Meus jogos"], ["quero", "Quero jogar"]]} onChange={(v) => go({ name: "colecao", tab: v }, true)} />
      </div>
      {tab === "jogos" ? <Games /> : <Wishlist />}
    </div>
  );
}

function Games() {
  const s = useStore((x) => x.s);
  const open = useStore((x) => x.open);
  const d = useDerived();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("jogados");
  const [filter, setFilter] = useState<string>("todos");
  const [pick, setPick] = useState<Preset | null>(null);
  const missing = useCatalogMissing();

  const usedCats = [...new Set([...s.games, ...missing].flatMap((g) => g.categories))].sort();
  // jogos do catálogo que a pessoa não tem: aparecem apagados depois dos dela
  const others = missing.filter((p) => (!q || normalize(p.name).includes(normalize(q))) && (filter === "todos" || p.categories.includes(filter)));
  const rows = s.games.map((g) => {
    const list = d.byGame.get(g.id) ?? [];
    const mine = list.filter((m) => m.participants.some((p) => p.playerId === ME));
    return { g, count: list.length, wins: mine.filter((m) => isWinFor(m)).length, last: list.at(-1)?.date ?? "" };
  }).filter(({ g, count }) => {
    if (q && !normalize(g.name).includes(normalize(q))) return false;
    if (filter === "favoritos") return !!g.favorite;
    if (filter === "nunca") return count === 0;
    if (filter === "emprestado" || filter === "vendido") return g.status === filter;
    if (filter !== "todos") return g.categories.includes(filter);
    return g.status !== "vendido";
  }).sort((a, b) =>
    sort === "az" ? a.g.name.localeCompare(b.g.name, "pt-BR")
      : sort === "recentes" ? (b.last > a.last ? 1 : b.last < a.last ? -1 : 0)
        : sort === "novos" ? (b.g.createdAt > a.g.createdAt ? 1 : -1)
          : b.count - a.count || a.g.name.localeCompare(b.g.name, "pt-BR"));

  const filters: [string, string][] = [["todos", "Todos"], ["favoritos", "Favoritos"], ["nunca", "Nunca jogados"], ...usedCats.map((c): [string, string] => [c, c]), ["emprestado", "Emprestados"], ["vendido", "Vendidos"]];

  return (
    <>
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1 min-w-0">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input className="input !pl-10" placeholder="Buscar na coleção" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input !w-auto max-w-[42%] shrink-0" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordenar">
          <option value="jogados">Mais jogados</option><option value="recentes">Recentes</option><option value="az">A–Z</option><option value="novos">Novos</option>
        </select>
      </div>
      <div className="scroll-x -mx-4 px-4 flex gap-2 mb-5">
        {filters.map(([k, l]) => (
          <button key={k} className="chip shrink-0" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {k === "favoritos" && <Star size={14} />}{l}
          </button>
        ))}
      </div>
      {rows.length ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-5">
          {rows.map((r) => <GameCard key={r.g.id} game={r.g} count={r.count} wins={r.wins} dim={r.g.status === "joguei" && r.count === 0} />)}
        </div>
      ) : !others.length ? <p className="text-muted text-center py-10">Nada encontrado com esse filtro.</p>
        : !s.games.length && !q ? <p className="text-muted text-sm mb-1">Toque num jogo que você tem para colorir ele, ou use o botão de adicionar.</p> : null}
      {others.length > 0 && (
        <>
          <div className="flex items-end justify-between gap-3 mt-8 mb-3">
            <div className="eyebrow">Outros jogos · ainda não tenho</div>
            <button className="text-sm text-muted underline shrink-0 py-2.5 -my-2.5" onClick={() => open({ kind: "gameForm" })}>Não achou? Cadastrar</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-5">
            {others.map((p) => <CatalogCard key={p.name} preset={p} onClick={() => setPick(p)} />)}
          </div>
        </>
      )}
      {pick && <CatalogSheet preset={pick} onClose={() => setPick(null)} />}
    </>
  );
}

const PRIO: Record<Priority, { label: string; cls: string }> = {
  alta: { label: "Muita vontade", cls: "bg-stamp/10 text-stamp" },
  media: { label: "Vontade", cls: "bg-gold/12 text-gold-ink" },
  baixa: { label: "Talvez", cls: "bg-paper-2 text-muted" },
};

function Wishlist() {
  const s = useStore((x) => x.s);
  const [editing, setEditing] = useState<WishItem | null>(null);
  const list = s.wishlist.slice().sort((a, b) => ["alta", "media", "baixa"].indexOf(a.priority) - ["alta", "media", "baixa"].indexOf(b.priority));
  const blank = (): WishItem => ({ id: uid("wish"), name: "", priority: "media", notes: "", createdAt: todayISO(), u: 0 });
  return (
    <>
      <button id="wish-add" className="btn btn-outline w-full justify-start mb-4" onClick={() => setEditing(blank())}><Plus size={18} /> Adicionar jogo que quero jogar</button>
      {!list.length ? <EmptyState title="Lista vazia" text="Guarde aqui os jogos que você quer comprar ou experimentar." /> : (
        <div className="card divide-y divide-line">
          {list.map((w) => (
            <div key={w.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{w.name}</div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className={cls("rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide", PRIO[w.priority].cls)}>{PRIO[w.priority].label}</span>
                  {w.notes && <span className="text-xs text-muted truncate">{w.notes}</span>}
                </div>
              </div>
              <button className="btn btn-ghost !px-2.5 text-leaf" title="Ganhei / comprei" aria-label="Ganhei ou comprei" onClick={() => actions.wishToCollection(w, actions.newGame({ name: w.name, notes: w.notes }))}><Gift size={19} /></button>
              <button className="btn btn-ghost !px-2.5" aria-label="Editar" onClick={() => setEditing(w)}><Pencil size={18} /></button>
              <button className="btn btn-ghost !px-2.5 text-muted" aria-label="Remover" onClick={() => actions.deleteWish(w.id)}><Trash2 size={18} /></button>
            </div>
          ))}
        </div>
      )}
      {editing && <WishForm item={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function WishForm({ item, onClose }: { item: WishItem; onClose: () => void }) {
  const [w, setW] = useState(item);
  const save = () => { if (!w.name.trim()) return; actions.saveWish({ ...w, name: w.name.trim() }); onClose(); };
  return (
    <Sheet title={item.name ? "Editar" : "Quero jogar"} onClose={onClose} footer={<button className="btn btn-stamp w-full" disabled={!w.name.trim()} onClick={save}>Salvar</button>}>
      <Field label="Nome do jogo"><input autoFocus className="input" value={w.name} onChange={(e) => setW({ ...w, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && save()} /></Field>
      <Field label="Vontade"><Segmented value={w.priority} options={[["alta", "Muita"], ["media", "Média"], ["baixa", "Talvez"]]} onChange={(v) => setW({ ...w, priority: v })} /></Field>
      <Field label="Observação"><textarea className="input" rows={2} value={w.notes} onChange={(e) => setW({ ...w, notes: e.target.value })} placeholder="Onde vi, quem indicou, preço…" /></Field>
    </Sheet>
  );
}
