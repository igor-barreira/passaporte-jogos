import { useState } from "react";
import { X, Plus } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useDerived } from "../store/derived";
import { Sheet, Field, Segmented, Avatar, PhotoPicker } from "../ui/ui";
import { todayISO } from "../lib/dates";
import { ME } from "../lib/stats";
import type { Match, ResultType } from "../lib/types";

export function MatchEdit({ id }: { id: string }) {
  const s = useStore((x) => x.s);
  const close = useStore((x) => x.close);
  const d = useDerived();
  const orig = s.matches.find((m) => m.id === id);
  const [m, setM] = useState<Match | undefined>(orig && structuredClone(orig));
  if (!m || !orig) return <Sheet title="Editar"><p className="text-muted">Essa partida não existe mais.</p></Sheet>;
  const g = d.gameById.get(m.gameId);
  const set = (patch: Partial<Match>) => setM({ ...m, ...patch });
  const setP = (pid: string, patch: Record<string, unknown>) => set({ participants: m.participants.map((p) => (p.playerId === pid ? { ...p, ...patch } : p)) });
  const avail = d.activePlayers.filter((p) => !m.participants.some((x) => x.playerId === p.id));
  const type: ResultType = m.participants.length === 1 ? "solo" : m.type === "solo" ? "competitivo" : m.type;
  const valid = m.participants.length > 0 && (type === "competitivo" ? m.participants.some((p) => Number(p.position) === 1) : !!m.outcome);

  return (
    <Sheet full title="Editar partida" footer={
      <div className="flex gap-2 items-center">
        {!valid && <span className="text-sm text-stamp flex-1">{type === "competitivo" ? "Marque quem ficou em 1º" : "Escolha o resultado"}</span>}
        <div className="flex-1" />
        <button className="btn btn-ghost" onClick={close}>Cancelar</button>
        <button className="btn btn-primary px-6" disabled={!valid} onClick={() => { actions.updateMatch({ ...m, type, outcome: type === "competitivo" ? undefined : m.outcome }); close(); }}>Salvar</button>
      </div>
    }>
      <Field label="Jogo">
        <select className="input" value={m.gameId} onChange={(e) => set({ gameId: e.target.value, modeId: null, expansionIds: [] })}>
          {s.games.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </Field>
      {g && g.modes.length > 0 && (
        <Field label="Modo">
          <select className="input" value={m.modeId ?? ""} onChange={(e) => set({ modeId: e.target.value || null })}>
            <option value="">Padrão</option>{g.modes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data"><input type="date" className="input" value={m.date} max={todayISO()} onChange={(e) => e.target.value && set({ date: e.target.value })} /></Field>
        <Field label="Duração (min)"><input className="input" inputMode="numeric" value={m.duration ?? ""} placeholder={String(g?.duration ?? "")} onChange={(e) => set({ duration: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null })} /></Field>
      </div>
      <Field label="Onde"><input className="input" value={m.location ?? ""} onChange={(e) => set({ location: e.target.value })} /></Field>

      {m.participants.length > 1 && <Field label="Tipo"><Segmented value={type === "solo" ? "competitivo" : type} options={[["competitivo", "Competitivo"], ["cooperativo", "Cooperativo"]]} onChange={(v) => set({ type: v })} /></Field>}

      <div className="text-[13px] font-semibold mb-1.5">Jogadores {type === "competitivo" && <span className="font-normal text-muted">· posição e pontos</span>}</div>
      <div className="flex flex-col gap-2 mb-3">
        {m.participants.map((p) => {
          const pl = d.playerById.get(p.playerId);
          return (
            <div key={p.playerId} className="card flex items-center gap-2 px-3 py-2">
              <Avatar player={pl} size={30} />
              <span className="flex-1 font-medium truncate">{p.playerId === ME ? "Você" : pl?.name}</span>
              {type === "competitivo" && <input className="input !w-14 text-center" inputMode="numeric" placeholder="º" value={p.position ?? ""} onChange={(e) => setP(p.playerId, { position: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null })} aria-label="Posição" />}
              <input className="input !w-20 text-center" inputMode="decimal" placeholder="pts" value={p.score ?? ""} onChange={(e) => { const v = e.target.value.replace(",", "."); setP(p.playerId, { score: v === "" || isNaN(Number(v)) ? null : Number(v) }); }} aria-label="Pontos" />
              <button className="btn btn-ghost !px-2" onClick={() => set({ participants: m.participants.filter((x) => x.playerId !== p.playerId) })} aria-label="Tirar da partida"><X size={16} /></button>
            </div>
          );
        })}
      </div>
      {avail.length > 0 && <div className="flex flex-wrap gap-2 mb-4">{avail.map((p) => <button key={p.id} className="chip" onClick={() => set({ participants: [...m.participants, { playerId: p.id, position: 2 }] })}><Plus size={14} /> {p.id === ME ? "Você" : p.name}</button>)}</div>}

      {type !== "competitivo" && (
        <Field label="Resultado"><Segmented value={m.outcome ?? ("" as "vitoria")} options={[["vitoria", "Vitória"], ["derrota", "Derrota"]]} onChange={(v) => set({ outcome: v })} /></Field>
      )}
      {g && g.expansions.length > 0 && (
        <Field label="Expansões">
          <div className="flex flex-wrap gap-2">{g.expansions.map((e) => <button key={e.id} type="button" className="chip" aria-pressed={m.expansionIds.includes(e.id)} onClick={() => set({ expansionIds: m.expansionIds.includes(e.id) ? m.expansionIds.filter((x) => x !== e.id) : [...m.expansionIds, e.id] })}>{e.name}</button>)}</div>
        </Field>
      )}
      <Field label="Anotações"><textarea className="input" rows={3} value={m.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} /></Field>
      <Field label="Fotos"><PhotoPicker photos={m.photos} onChange={(photos) => set({ photos })} /></Field>
    </Sheet>
  );
}
