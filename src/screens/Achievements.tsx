import { useState } from "react";
import { useDerived } from "../store/derived";
import { PageHeader } from "../ui/parts";
import { Bar, SectionTitle, Sheet } from "../ui/ui";
import { Carimbo, RaridadeTag } from "../ui/Carimbo";
import { FAMILIAS, ROMANO, TEMAS, type TemaId } from "../lib/carimbos";
import type { AchState } from "../lib/achievements";
import { fmtDate } from "../lib/dates";

/** Página de carimbos: por tema, com os três níveis de cada conquista lado a lado. */
export function AchievementsScreen() {
  const { achievements } = useDerived();
  const [tema, setTema] = useState<TemaId | "tudo">("tudo");
  const [sel, setSel] = useState<AchState | null>(null);
  const done = achievements.filter((a) => a.unlocked).length;
  return (
    <div>
      <PageHeader back={() => history.back()} eyebrow={`${done} de ${achievements.length} carimbos`} title="Conquistas" />
      <div className="card p-4"><Bar value={done} max={achievements.length} tone="gold" /></div>
      <div className="scroll-x -mx-4 px-4 flex gap-2 mt-4">
        <button className="chip shrink-0" aria-pressed={tema === "tudo"} onClick={() => setTema("tudo")}>Tudo</button>
        {TEMAS.map((t) => <button key={t.id} className="chip shrink-0" aria-pressed={tema === t.id} onClick={() => setTema(t.id)}><span className="w-2.5 h-2.5 rounded-full ring-1 ring-white/70" style={{ background: t.cor }} />{t.nome}</button>)}
      </div>

      {TEMAS.filter((t) => tema === "tudo" || tema === t.id).map((t) => {
        const list = achievements.filter((a) => a.tema === t.id);
        return (
          <section key={t.id}>
            <SectionTitle action={<span className="text-sm text-muted num">{list.filter((a) => a.unlocked).length} de {list.length}</span>}>{t.nome}</SectionTitle>
            <p className="text-sm text-muted -mt-2 mb-3">{t.frase}</p>
            {t.id === "facanhas" ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {list.map((a) => (
                  <button key={a.id} onClick={() => setSel(a)} className="card p-3 flex flex-col items-center text-center min-w-0 [overflow-wrap:anywhere]">
                    <Carimbo fam={a.fam} nivel={1} raridade={a.raridade} locked={!a.unlocked} date={a.unlockedOn ? fmtDate(a.unlockedOn) : undefined} size={104} />
                    <span className="font-semibold mt-2">{a.name}</span>
                    <span className="text-xs text-muted mt-0.5">{a.description}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {FAMILIAS.filter((f) => f.tema === t.id).map((f) => {
                  const lv = list.filter((a) => a.fam === f), next = lv.find((a) => !a.unlocked);
                  return (
                    <div key={f.id} className="card p-4">
                      <div className="flex items-baseline gap-2"><span className="font-semibold flex-1">{f.nome}</span><span className="text-xs text-muted">{next ? `rumo ao nível ${ROMANO[next.nivel]}` : "completo"}</span></div>
                      <div className="grid grid-cols-3 gap-2 mt-3">
                        {lv.map((a) => (
                          <button key={a.id} onClick={() => setSel(a)} className="flex flex-col items-center active:scale-95 transition-transform">
                            <Carimbo fam={f} nivel={a.nivel} raridade={a.raridade} locked={!a.unlocked} date={a.unlockedOn ? fmtDate(a.unlockedOn) : undefined} size={92} />
                            <span className="text-xs text-muted mt-1.5 num">{ROMANO[a.nivel]} · {a.target}</span>
                          </button>
                        ))}
                      </div>
                      <div className="text-sm text-muted mt-3">{(next ?? lv[lv.length - 1]).description}</div>
                      {next && <div className="flex items-center gap-2 mt-1.5"><div className="flex-1"><Bar value={next.progress} max={next.target} /></div><span className="text-xs text-muted num">{next.progress}/{next.target}</span></div>}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      {sel && <Detail a={sel} onClose={() => setSel(null)} />}
    </div>
  );
}

function Detail({ a, onClose }: { a: AchState; onClose: () => void }) {
  return (
    <Sheet title="" onClose={onClose}>
      <div className="flex flex-col items-center text-center pb-4">
        <Carimbo fam={a.fam} nivel={a.nivel} raridade={a.raridade} locked={!a.unlocked} animate={a.unlocked} date={a.unlockedOn ? fmtDate(a.unlockedOn) : undefined} size={220} />
        <h3 className="display text-4xl text-navy-ink mt-4">{a.name}</h3>
        <div className="mt-1"><RaridadeTag r={a.raridade} /></div>
        <p className="text-muted mt-3">{a.description}</p>
        {a.unlocked ? <p className="text-sm font-semibold mt-1">Carimbado em {fmtDate(a.unlockedOn!)}</p>
          : <div className="w-full max-w-64 mt-3"><Bar value={a.progress} max={a.target} /><div className="text-sm text-muted num mt-1">{a.progress} de {a.target}</div></div>}
      </div>
    </Sheet>
  );
}
