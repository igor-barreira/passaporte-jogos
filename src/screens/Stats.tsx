import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store/store";
import { useDerived } from "../store/derived";
import { PageHeader, StatTile } from "../ui/parts";
import { SectionTitle, GameCover, EmptyState, Bar } from "../ui/ui";
import { overallStats, frequentGames, weekStreaks, winRateByPlayerCount, countByDate, isWinFor, ME, MIN_SAMPLE, matchesByGame } from "../lib/stats";
import { fmtMinutes, MONTHS_SHORT, WEEKDAYS_SHORT, todayISO, fmtDate, parseISO } from "../lib/dates";
import { cls, plural } from "../lib/util";

/* Gráficos de uma série só: tom único (azul do passaporte), barras finas com ponta
   arredondada, valor escrito ao lado e detalhe ao tocar. Mapa de calor = 1 matiz claro→escuro. */

const HEAT = ["#EFE5D8", "var(--heat-1, #C9D4E2)", "var(--heat-2, #93A9C6)", "var(--heat-3, #5E7FA6)", "var(--color-mark)", "var(--color-navy-ink)"];

export function StatsScreen() {
  const s = useStore((x) => x.s);
  const d = useDerived();
  const years = [...new Set(s.matches.map((m) => m.date.slice(0, 4)))].sort().reverse();
  const [year, setYear] = useState<string>("tudo");
  const matches = useMemo(() => (year === "tudo" ? s.matches : s.matches.filter((m) => m.date.startsWith(year))), [s.matches, year]);
  const mine = matches.filter((m) => m.participants.some((p) => p.playerId === ME));
  const o = overallStats(s.games, matches);
  const streak = weekStreaks(mine);
  const byCount = winRateByPlayerCount(matches);
  const byGame = [...matchesByGame(matches).entries()].map(([id, l]) => ({ g: d.gameById.get(id), n: l.length, w: l.filter((m) => isWinFor(m)).length })).filter((x) => x.g).sort((a, b) => b.n - a.n);
  const months = Array.from({ length: 12 }, (_, i) => mine.filter((m) => Number(m.date.slice(5, 7)) === i + 1).length);
  const weekdays = Array.from({ length: 7 }, (_, i) => mine.filter((m) => parseISO(m.date).getDay() === i).length);
  const bestDay = weekdays.indexOf(Math.max(...weekdays));
  const never = s.games.filter((g) => g.status !== "vendido" && !d.byGame.get(g.id)?.length);

  if (!s.matches.length) return <><PageHeader back={() => history.back()} title="Estatísticas" /><EmptyState title="Sem números ainda" text="As estatísticas aparecem depois das primeiras partidas." /></>;

  return (
    <div>
      <PageHeader back={() => history.back()} eyebrow={year === "tudo" ? "Desde o começo" : `Ano de ${year}`} title="Estatísticas" />
      <div className="scroll-x -mx-4 px-4 flex gap-2 mb-5">
        {["tudo", ...years].map((y) => <button key={y} className="chip shrink-0" aria-pressed={year === y} onClick={() => setYear(y)}>{y === "tudo" ? "Tudo" : y}</button>)}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <StatTile label="partidas" value={o.total} sub={`${o.playDays} dia${o.playDays === 1 ? "" : "s"} de jogo`} />
        <StatTile label="vitórias" value={`${o.winRate}%`} sub={`${o.wins} de ${o.total}`} />
        <StatTile label="tempo jogado" value={<span className="text-[0.8em]">{fmtMinutes(o.minutes)}</span>} sub="pela duração média de cada jogo" />
        <StatTile label="jogos diferentes" value={o.distinctGames} sub={`com ${o.opponents} pessoa${o.opponents === 1 ? "" : "s"}`} />
        <StatTile label="jogos frequentes" value={frequentGames(matches)} sub="jogados 5 vezes ou mais" />
        <StatTile label={streak.current === 1 ? "semana seguida" : "semanas seguidas"} value={streak.current} sub={`recorde: ${plural(streak.best, "semana", "semanas")}`} />
      </div>

      {year !== "tudo" && <Heatmap year={Number(year)} counts={countByDate(mine)} />}
      {year === "tudo" && <Heatmap year={new Date().getFullYear()} counts={countByDate(s.matches.filter((m) => m.participants.some((p) => p.playerId === ME)))} />}

      <SectionTitle>Por mês</SectionTitle>
      <div className="card p-4">
        <Columns values={months} labels={MONTHS_SHORT} unit="partida" />
      </div>

      <div className="grid md:grid-cols-2 gap-3 mt-3">
        <div className="card p-4">
          <div className="eyebrow mb-3">Dia da semana</div>
          <Columns values={weekdays} labels={WEEKDAYS_SHORT} unit="partida" small />
          {Math.max(...weekdays) > 0 && <p className="text-sm text-muted mt-3">Seu dia de jogo é <b className="text-ink">{["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][bestDay]}</b>.</p>}
        </div>
        <div className="card p-4">
          <div className="eyebrow mb-3">Vitórias pelo tamanho da mesa</div>
          {byCount.length ? byCount.map((r) => (
            <div key={r.players} className="flex items-center gap-3 py-1.5">
              <span className="w-24 text-sm">{r.players} jogadores</span>
              <div className="flex-1"><Bar value={r.rate} /></div>
              <span className={cls("w-20 text-right text-sm num", r.total < MIN_SAMPLE && "text-muted")}>{r.total < MIN_SAMPLE ? "poucos dados" : `${r.rate}%`}</span>
            </div>
          )) : <p className="text-sm text-muted">Só partidas competitivas entram aqui.</p>}
        </div>
      </div>

      <SectionTitle>Mais jogados</SectionTitle>
      <div className="card divide-y divide-line">
        {byGame.slice(0, 10).map(({ g, n, w }) => (
          <a key={g!.id} href={`#/jogo/${g!.id}`} className="flex items-center gap-3 px-4 py-2.5">
            <GameCover game={g!} size="xs" className="w-10 h-10 rounded-lg shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between gap-2 text-sm"><span className="font-semibold truncate">{g!.name}</span><span className="num text-muted shrink-0">{n}× · {w} vit.</span></div>
              <div className="mt-1.5"><Bar value={n} max={byGame[0].n} /></div>
            </div>
          </a>
        ))}
      </div>

      {o.bestRate && (
        <div className="card p-4 mt-3">
          <div className="eyebrow">Seu melhor jogo</div>
          <p className="mt-1"><b>{o.bestRate.game.name}</b>: {o.bestRate.rate}% de vitórias em {plural(o.bestRate.total, "partida", "partidas")} <span className="text-muted text-sm">(mínimo de {MIN_SAMPLE})</span>.</p>
        </div>
      )}

      {never.length > 0 && (
        <>
          <SectionTitle>Na estante, nunca jogados</SectionTitle>
          <div className="flex flex-wrap gap-2">{never.map((g) => <a key={g.id} href={`#/jogo/${g.id}`} className="chip">{g.name}</a>)}</div>
        </>
      )}
    </div>
  );
}

function Columns({ values, labels, unit, small }: { values: number[]; labels: string[]; unit: string; small?: boolean }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...values);
  const h = small ? 90 : 130;
  return (
    <div>
      <div className="flex items-end gap-[2px]" style={{ height: h }}>
        {values.map((v, i) => (
          <button key={i} onClick={() => setSel(sel === i ? null : i)} onMouseEnter={() => setSel(i)} onMouseLeave={() => setSel(null)}
            className="flex-1 h-full flex flex-col justify-end items-center group" aria-label={`${labels[i]}: ${v} ${unit}${v === 1 ? "" : "s"}`}>
            <span className={cls("text-[11px] num mb-1 transition-opacity", sel === i || (v === max && v > 0) ? "opacity-100 text-ink font-semibold" : "opacity-0")}>{v}</span>
            <span className={cls("w-full max-w-7 rounded-t-[4px] transition-colors", sel === i ? "bg-navy-ink" : "bg-mark")} style={{ height: v ? `${(v / max) * (h - 22)}px` : 2, opacity: v ? 1 : 0.25 }} />
          </button>
        ))}
      </div>
      <div className="flex gap-[2px] mt-1.5">{labels.map((l, i) => <span key={i} className={cls("flex-1 text-center text-[11px] capitalize", sel === i ? "text-ink font-semibold" : "text-muted")}>{l}</span>)}</div>
    </div>
  );
}

/** Mapa de calor do ano (uma coluna por semana). */
function Heatmap({ year, counts }: { year: number; counts: Map<string, number> }) {
  const [sel, setSel] = useState<{ date: string; n: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = box.current; if (el) el.scrollLeft = el.scrollWidth; }, [year]);
  const start = new Date(year, 0, 1); start.setDate(start.getDate() - start.getDay());
  const end = new Date(year, 11, 31);
  const weeks: { date: string; n: number; inYear: boolean }[][] = [];
  const cur = new Date(start);
  const today = todayISO();
  while (cur <= end) {
    const w = [];
    for (let i = 0; i < 7; i++) {
      const iso = todayISO(cur);
      w.push({ date: iso, n: counts.get(iso) || 0, inYear: cur.getFullYear() === year && iso <= today });
      cur.setDate(cur.getDate() + 1);
    }
    weeks.push(w);
  }
  const level = (n: number) => (n === 0 ? 0 : n === 1 ? 2 : n === 2 ? 3 : n <= 4 ? 4 : 5);
  const total = [...counts.entries()].filter(([k]) => k.startsWith(String(year))).reduce((a, [, n]) => a + n, 0);
  return (
    <>
      <SectionTitle>Calendário de {year}</SectionTitle>
      <div className="card p-4">
        <div className="scroll-x" ref={box}>
          <div className="w-max p-[3px]">
            {/* iniciais dos meses em cima das colunas */}
            <div className="flex gap-[3px] mb-1 h-3.5" aria-hidden="true">
              {weeks.map((w, i) => {
                const first = w.find((c) => c.date.endsWith("-01") || (i === 0 && c.date.startsWith(String(year))));
                const mi = first ? Number(first.date.slice(5, 7)) - 1 : -1;
                return <span key={i} className="w-[13px] text-[10px] leading-none text-muted overflow-visible whitespace-nowrap">{mi >= 0 && first!.date.startsWith(String(year)) ? MONTHS_SHORT[mi] : ""}</span>;
              })}
            </div>
            <div className="flex gap-[3px]">
              {weeks.map((w, i) => (
                <div key={i} className="flex flex-col gap-[3px]">
                  {w.map((c) => (
                    <button key={c.date} disabled={!c.inYear} onClick={() => setSel(c)} title={`${fmtDate(c.date)}: ${c.n}`}
                      className={cls("w-[13px] h-[13px] rounded-[3px]", sel?.date === c.date && "ring-2 ring-stamp")}
                      style={{ background: c.inYear ? HEAT[level(c.n)] : "transparent" }} aria-label={`${fmtDate(c.date)}: ${c.n} partidas`} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-3 text-sm text-muted">{sel ? <><b className="text-ink">{fmtDate(sel.date)}</b>: {plural(sel.n, "partida", "partidas")}</> : <>{plural(total, "partida", "partidas")} no ano · toque num dia para ver</>}</div>
        <div className="flex items-center justify-end gap-1 mt-1.5 text-xs text-muted">menos {HEAT.slice(1).map((c) => <span key={c} className="w-[11px] h-[11px] rounded-[3px]" style={{ background: c }} />)} mais</div>
      </div>
    </>
  );
}
