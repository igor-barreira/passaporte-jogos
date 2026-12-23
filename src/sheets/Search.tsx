import { useState } from "react";
import { Search } from "lucide-react";
import { useStore } from "../store/store";
import { useDerived } from "../store/derived";
import { Sheet, GameCover, Avatar } from "../ui/ui";
import { normalize } from "../lib/util";
import { fmtDate } from "../lib/dates";

export function SearchSheet() {
  const s = useStore((x) => x.s);
  const { close, open } = useStore.getState();
  const d = useDerived();
  const [q, setQ] = useState("");
  const n = normalize(q);
  const games = n ? s.games.filter((g) => normalize(g.name).includes(n)) : [];
  const players = n ? d.activePlayers.filter((p) => normalize(p.name).includes(n)) : [];
  const notes = n.length > 2 ? s.matches.filter((m) => normalize(`${m.notes ?? ""} ${m.location ?? ""}`).includes(n)).slice(0, 8) : [];
  const go = (h: string) => { close(); setTimeout(() => (location.hash = h), 30); };
  return (
    <Sheet title="Buscar">
      <div className="relative mb-4">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
        <input autoFocus className="input !pl-10" placeholder="Jogos, pessoas, anotações, lugares" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {games.length > 0 && <div className="eyebrow mb-1">Jogos</div>}
      {games.map((g) => <button key={g.id} onClick={() => go(`#/jogo/${g.id}`)} className="w-full flex items-center gap-3 py-2 text-left"><GameCover game={g} size="xs" className="w-10 h-10 rounded-lg" /><span className="font-medium">{g.name}</span></button>)}
      {players.length > 0 && <div className="eyebrow mt-4 mb-1">Pessoas</div>}
      {players.map((p) => <button key={p.id} onClick={() => go(p.id === "me" ? "#/perfil" : `#/jogador/${p.id}`)} className="w-full flex items-center gap-3 py-2 text-left"><Avatar player={p} size={40} /><span className="font-medium">{p.name}</span></button>)}
      {notes.length > 0 && <div className="eyebrow mt-4 mb-1">Nas partidas</div>}
      {notes.map((m) => <button key={m.id} onClick={() => open({ kind: "match", id: m.id })} className="w-full text-left py-2"><div className="font-medium">{d.gameById.get(m.gameId)?.name} · {fmtDate(m.date)}</div><div className="text-sm text-muted truncate">{m.location ? `${m.location} · ` : ""}{m.notes}</div></button>)}
      {n && !games.length && !players.length && !notes.length && <p className="text-muted text-center py-8">Nada encontrado.</p>}
    </Sheet>
  );
}
