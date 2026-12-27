import { useState } from "react";
import { Plus, X } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useDerived } from "../store/derived";
import { Sheet, Field, SinglePhoto, Stepper } from "../ui/ui";
import { uid, normalize } from "../lib/util";
import type { Game, GameStatus, Named } from "../lib/types";

export function GameForm({ id, initialName }: { id?: string; initialName?: string }) {
  const s = useStore((x) => x.s);
  const close = useStore((x) => x.close);
  const showToast = useStore((x) => x.showToast);
  const d = useDerived();
  const existing = id ? d.gameById.get(id) : undefined;
  const [g, setG] = useState<Game>(existing ? structuredClone(existing) : actions.newGame({ name: initialName ?? "" }));
  const [newCat, setNewCat] = useState("");
  const set = (p: Partial<Game>) => setG({ ...g, ...p });
  const dup = !existing && s.games.some((x) => normalize(x.name) === normalize(g.name));

  const save = () => {
    if (!g.name.trim()) return;
    if (dup) { showToast("Esse jogo já está na coleção", "warn"); return; }
    const cats = g.categories.filter((c) => !s.categories.includes(c));
    if (cats.length) actions.setCategories([...s.categories, ...cats]);
    actions.saveGame({ ...g, name: g.name.trim(), maxPlayers: Math.max(g.minPlayers, g.maxPlayers) }, !existing);
    close();
  };

  return (
    <Sheet full title={existing ? "Editar jogo" : "Novo jogo"} footer={
      <div className="flex gap-2"><div className="flex-1" /><button className="btn btn-ghost" onClick={close}>Cancelar</button><button className="btn btn-stamp px-6" disabled={!g.name.trim()} onClick={save}>Salvar</button></div>
    }>
      <div className="flex gap-4 items-start mb-4">
        <SinglePhoto id={g.cover} onChange={(cover) => set({ cover })} shape="square" label="Capa" size={104} />
        <div className="flex-1">
          <Field label="Nome"><input autoFocus={!existing} className="input" value={g.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          {dup && <p className="text-sm text-stamp -mt-3 mb-3">Já existe um jogo com esse nome.</p>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mín. de jogadores"><Stepper value={g.minPlayers} min={1} max={30} onChange={(minPlayers) => set({ minPlayers, maxPlayers: Math.max(minPlayers, g.maxPlayers) })} /></Field>
        <Field label="Máx. de jogadores"><Stepper value={g.maxPlayers} min={1} max={30} onChange={(maxPlayers) => set({ maxPlayers, minPlayers: Math.min(maxPlayers, g.minPlayers) })} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Duração média (min)" hint="Usada para somar o tempo jogado"><input className="input" inputMode="numeric" value={g.duration || ""} onChange={(e) => set({ duration: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
        <Field label="Situação">
          <select className="input" value={g.status} onChange={(e) => set({ status: e.target.value as GameStatus })}>
            <option value="tenho">Na estante</option><option value="emprestado">Emprestado</option><option value="joguei">Joguei (não tenho)</option><option value="vendido">Vendido / doado</option>
          </select>
        </Field>
      </div>
      <Field label="Categorias">
        <div className="flex flex-wrap gap-2">
          {[...new Set([...s.categories, ...g.categories])].map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={g.categories.includes(c)} onClick={() => set({ categories: g.categories.includes(c) ? g.categories.filter((x) => x !== c) : [...g.categories, c] })}>{c}</button>
          ))}
          <span className="inline-flex gap-1">
            <input className="input !py-1.5 !w-36" placeholder="Nova…" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && newCat.trim()) { set({ categories: [...g.categories, newCat.trim()] }); setNewCat(""); } }} />
          </span>
        </div>
      </Field>
      <Field label="De quem é o jogo">
        <select className="input" value={g.ownerId ?? ""} onChange={(e) => set({ ownerId: e.target.value || null })}>
          <option value="">Meu / não importa</option>
          {d.others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <NamedList label="Modos de jogo" hint="Ex.: Base, Times, Variante rápida" items={g.modes} onChange={(modes) => set({ modes })} prefix="mode" />
      <NamedList label="Expansões" items={g.expansions} onChange={(expansions) => set({ expansions })} prefix="exp" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Editora"><input className="input" value={g.publisher ?? ""} onChange={(e) => set({ publisher: e.target.value })} /></Field>
        <Field label="Ano"><input className="input" inputMode="numeric" value={g.year ?? ""} onChange={(e) => set({ year: e.target.value ? Number(e.target.value.replace(/\D/g, "").slice(0, 4)) : null })} /></Field>
      </div>
      <Field label="Anotações"><textarea className="input" rows={2} value={g.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} placeholder="Regras da casa, onde está guardado…" /></Field>
    </Sheet>
  );
}

function NamedList({ label, hint, items, onChange, prefix }: { label: string; hint?: string; items: Named[]; onChange: (x: Named[]) => void; prefix: string }) {
  const [v, setV] = useState("");
  const add = () => { const n = v.trim(); if (!n) return; onChange([...items, { id: uid(prefix), name: n }]); setV(""); };
  return (
    <Field label={label} hint={hint}>
      <div className="flex flex-wrap gap-2 mb-2">
        {items.map((x) => (
          <span key={x.id} className="chip !pr-1">{x.name}<button type="button" className="w-9 h-9 -my-1 rounded-full flex items-center justify-center text-muted" onClick={() => onChange(items.filter((y) => y.id !== x.id))} aria-label={`Remover ${x.name}`}><X size={14} /></button></span>
        ))}
      </div>
      <div className="flex gap-2">
        <input className="input" placeholder="Adicionar…" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <button type="button" className="btn btn-outline shrink-0" onClick={add} aria-label="Adicionar"><Plus size={18} /></button>
      </div>
    </Field>
  );
}
