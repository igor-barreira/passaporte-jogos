import { useState } from "react";
import { Trophy, X as XIcon, Dices, Layers, Sparkles, Library, UserPlus, Award, Stamp as StampIcon, Flame } from "lucide-react";
import { useStore } from "../store/store";
import { useDerived } from "../store/derived";
import { PageHeader } from "../ui/parts";
import { EmptyState, usePhoto } from "../ui/ui";
import type { DiaryType, DiaryEvent } from "../lib/diary";
import { MONTHS, fmtDayMonth } from "../lib/dates";
import { cls } from "../lib/util";

const ICON: Record<DiaryType, { icon: typeof Trophy; cls: string }> = {
  vitoria: { icon: Trophy, cls: "bg-stamp text-white" },
  derrota: { icon: XIcon, cls: "bg-loss text-white" },
  partida: { icon: Dices, cls: "bg-leather text-white" },
  lote: { icon: Layers, cls: "bg-rust text-white" },
  primeira: { icon: Sparkles, cls: "bg-peach text-rust" },
  jogo: { icon: Library, cls: "bg-paper-2 text-accent" },
  jogador: { icon: UserPlus, cls: "bg-paper-2 text-accent" },
  conquista: { icon: Award, cls: "bg-gold text-white" },
  marco: { icon: StampIcon, cls: "bg-gold text-white" },
  sequencia: { icon: Flame, cls: "bg-stamp/15 text-stamp" },
};

const FILTERS: [string, string, DiaryType[] | null][] = [
  ["tudo", "Tudo", null],
  ["partidas", "Partidas", ["vitoria", "derrota", "partida", "lote"]],
  ["vitorias", "Vitórias", ["vitoria"]],
  ["derrotas", "Derrotas", ["derrota"]],
  ["marcos", "Marcos e conquistas", ["conquista", "marco", "sequencia", "primeira"]],
  ["colecao", "Coleção e amigos", ["jogo", "jogador"]],
];

export function DiaryScreen() {
  const d = useDerived();
  const s = useStore((x) => x.s);
  const open = useStore((x) => x.open);
  const [f, setF] = useState("tudo");
  const [game, setGame] = useState("");
  const types = FILTERS.find((x) => x[0] === f)![2];
  const events = d.diary.filter((e) => (!types || types.includes(e.type)) && (!game || e.gameId === game));

  const groups: { key: string; label: string; items: DiaryEvent[] }[] = [];
  for (const e of events) {
    const key = e.date.slice(0, 7);
    let g = groups.at(-1);
    if (!g || g.key !== key) { const [y, m] = key.split("-").map(Number); g = { key, label: `${MONTHS[m - 1]} ${y}`, items: [] }; groups.push(g); }
    g.items.push(e);
  }

  const click = (e: DiaryEvent) => {
    if (e.matchId) open({ kind: "match", id: e.matchId });
    else if (e.matchIds) open({ kind: "batch", ids: e.matchIds });
    else if (e.gameId) location.hash = `#/jogo/${e.gameId}`;
    else if (e.type === "conquista") location.hash = "#/conquistas";
  };

  return (
    <div>
      <PageHeader eyebrow="Linha do tempo" title="Diário de viagem" />
      <div className="scroll-x -mx-4 px-4 flex gap-2 mb-3">
        {FILTERS.map(([k, l]) => <button key={k} className="chip shrink-0" aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>)}
      </div>
      {s.games.length > 1 && (
        <select className="input !w-auto mb-4" value={game} onChange={(e) => setGame(e.target.value)} aria-label="Filtrar por jogo">
          <option value="">Todos os jogos</option>
          {s.games.slice().sort((a, b) => a.name.localeCompare(b.name, "pt-BR")).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      )}
      {!events.length ? <EmptyState title="Nenhuma história aqui" text="Os dados ainda estão esperando para serem lançados." /> : groups.map((g) => (
        <section key={g.key} className="mb-6">
          <h2 className="display text-2xl text-navy-ink capitalize mb-2 sticky top-0 bg-paper/95 backdrop-blur py-2 z-10">{g.label}</h2>
          <ol className="relative border-l-2 border-line ml-4">
            {g.items.map((e) => {
              const I = ICON[e.type];
              const clickable = !!(e.matchId || e.matchIds || e.gameId || e.type === "conquista");
              return (
                <li key={e.id} className="relative pl-7 pb-4">
                  <span className={cls("absolute -left-[17px] top-1 w-8 h-8 rounded-full flex items-center justify-center ring-4 ring-paper", I.cls)}><I.icon size={15} strokeWidth={2} /></span>
                  <button disabled={!clickable} onClick={() => click(e)} className={cls("w-full text-left rounded-2xl p-3 -m-1", clickable && "hover:bg-paper-2/60 active:bg-paper-2")}>
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold flex-1">{e.title}</span>
                      <span className="text-xs text-muted num shrink-0">{fmtDayMonth(e.date)}</span>
                    </div>
                    {e.subtitle && <div className="text-sm text-muted mt-0.5">{e.subtitle}</div>}
                    {!!e.photos?.length && <div className="flex gap-1.5 mt-2">{e.photos.slice(0, 4).map((p) => <Thumb key={p} id={p} />)}</div>}
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

function Thumb({ id }: { id: string }) {
  const url = usePhoto(id);
  return url ? <img src={url} alt="" className="w-16 h-16 rounded-xl object-cover" /> : <span className="w-16 h-16 rounded-xl bg-paper-2" />;
}
