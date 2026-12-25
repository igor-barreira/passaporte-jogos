import { useMemo, useState } from "react";
import { Search, Plus, Check, Trophy, Handshake, ArrowLeft, Share2, Eye, Users, ListOrdered } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useDerived, derive } from "../store/derived";
import { useCatalogMissing, addFromCatalog } from "../ui/catalog";
import { Sheet, Avatar, GameCover, Segmented, Field, Stepper, PhotoPicker, Stamp } from "../ui/ui";
import { Carimbo, RaridadeTag } from "../ui/Carimbo";
import { normalize, uid, cls, vibrate } from "../lib/util";
import { todayISO, addDays, fmtDate } from "../lib/dates";
import { byDateDesc, ME } from "../lib/stats";
import { MILESTONES } from "../lib/achievements";
import type { Match, Participant, ResultType, Player } from "../lib/types";
import { shareMatchCard } from "../lib/shareCard";
import { useCloud, social } from "../cloud/cloud";

type Step = "jogo" | "jogadores" | "resultado" | "detalhes";

export function MatchWizard({ gameId: presetGame, replayId }: { gameId?: string; replayId?: string }) {
  const s = useStore((x) => x.s);
  const { close, open, showToast } = useStore.getState();
  const d = useDerived();
  const catalogMissing = useCatalogMissing();
  const replay = replayId ? s.matches.find((m) => m.id === replayId) : undefined;

  const lastPlayersFor = (gid: string) => {
    const m = s.matches.filter((x) => x.gameId === gid).sort(byDateDesc)[0];
    return m ? m.participants.map((p) => p.playerId).filter((id) => d.playerById.get(id) && !d.playerById.get(id)!.archived) : [ME];
  };

  const [batch, setBatch] = useState(false);
  const [gameId, setGameId] = useState(replay?.gameId ?? presetGame ?? "");
  const [modeId, setModeId] = useState<string | null>(replay?.modeId ?? null);
  const [players, setPlayers] = useState<string[]>(replay ? lastPlayersFor(replay.gameId) : presetGame ? lastPlayersFor(presetGame) : [ME]);
  const [type, setType] = useState<ResultType>(replay?.type === "cooperativo" ? "cooperativo" : "competitivo");
  const [winner, setWinner] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [rank, setRank] = useState<Record<string, { position: string; score: string; mvp?: boolean }>>({});
  const [outcome, setOutcome] = useState<"vitoria" | "derrota" | null>(null);
  const [batchWins, setBatchWins] = useState<Record<string, number>>({});
  const [coopTally, setCoopTally] = useState({ w: 0, l: 0 });
  const [date, setDate] = useState(todayISO());
  const [location, setLocation] = useState(replay?.location ?? "");
  const [duration, setDuration] = useState("");
  const [expansionIds, setExpansionIds] = useState<string[]>(replay?.expansionIds ?? []);
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [step, setStep] = useState<Step>(replay || presetGame ? (replay ? "resultado" : "jogadores") : "jogo");
  const [q, setQ] = useState("");
  const [newPlayer, setNewPlayer] = useState("");
  const [done, setDone] = useState<Match[] | null>(null);

  const game = d.gameById.get(gameId);
  const myUid = useCloud((c) => c.uid);
  const [dupeOk, setDupeOk] = useState<string | null>(null);
  // turma: alguém já registrou esta partida (mesmo jogo, mesmo dia, mesma turma)?
  const dupe = useMemo(() => {
    if (!gameId || replay) return null;
    const need = Math.min(2, players.length);
    return s.matches.filter((m) => m.gameId === gameId && m.date === date && m.by && m.by !== myUid
      && m.participants.filter((p) => players.includes(p.playerId)).length >= need).sort(byDateDesc)[0] ?? null;
  }, [s.matches, gameId, date, players, myUid, replay]);
  const solo = players.length === 1;
  const effType: ResultType = solo ? "solo" : type;
  const steps: Step[] = ["jogo", "jogadores", "resultado", "detalhes"];
  const idx = steps.indexOf(step);

  const pickGame = (gid: string) => {
    setGameId(gid);
    const g = d.gameById.get(gid);
    setModeId(g?.modes.length === 1 ? g.modes[0].id : null);
    setPlayers(lastPlayersFor(gid));
    setWinner(null); setBatchWins({});
    if (g?.categories.includes("Cooperativo")) setType("cooperativo");
    setStep("jogadores");
  };
  const quickAddGame = () => {
    const name = q.trim(); if (!name) return;
    const g = actions.newGame({ name });
    actions.addGames([g]);
    setQ(""); pickGame(g.id);
  };
  const togglePlayer = (id: string) => setPlayers((ps) => (ps.includes(id) ? ps.filter((x) => x !== id) : [...ps, id]));
  const [finding, setFinding] = useState(false);
  const addNewPlayer = async () => {
    const name = newPlayer.trim(); if (!name || finding) return;
    if (name.startsWith("@")) { // amigo com conta: busca pelo usuário
      const cl = useCloud.getState();
      if (cl.phase !== "on" || !cl.perfil) { showToast(cl.phase !== "on" ? "Entre na sua conta para marcar pelo @" : "Escolha antes o seu @usuário, em Minha conta", "warn"); return; }
      setFinding(true);
      try { const f = await social((e) => e.addFriend(name)); setPlayers((ps) => (ps.includes(f.id) ? ps : [...ps, f.id])); setNewPlayer(""); }
      catch (e) { showToast((e as Error).message, "warn"); } finally { setFinding(false); }
      return;
    }
    const existing = d.activePlayers.find((p) => normalize(p.name) === normalize(name));
    if (existing) { if (!players.includes(existing.id)) togglePlayer(existing.id); }
    else { const p: Player = { id: uid("player"), name, createdAt: todayISO(), u: 0 }; actions.addPlayers([p]); setPlayers((ps) => [...ps, p.id]); }
    setNewPlayer("");
  };

  const batchTotal = effType === "competitivo" ? Object.entries(batchWins).filter(([id]) => players.includes(id)).reduce((a, [, n]) => a + n, 0) : coopTally.w + coopTally.l;
  const canNext = step === "jogo" ? !!gameId : step === "jogadores" ? players.length > 0
    : step === "resultado" ? (batch ? batchTotal > 0 : effType === "competitivo" ? (full ? players.some((p) => Number(rank[p]?.position) === 1) : !!winner) : !!outcome) : true;

  const build = (): Match[] => {
    const cl = useCloud.getState();
    const base = { gameId, modeId, location: location.trim(), expansionIds, tags: [] as string[], createdAt: new Date().toISOString(), u: 0,
      ...(cl.phase === "on" && cl.uid ? { by: cl.uid, byName: d.me.name } : {}) };
    if (batch) {
      const batchId = uid("batch"); const out: Match[] = [];
      const mk = (participants: Participant[], extra: Partial<Match> = {}): Match => ({ ...base, id: uid("match"), date, type: effType, participants, photos: [], notes: "", batchId, duration: null, ...extra });
      if (effType === "competitivo") {
        players.forEach((w) => { for (let i = 0; i < (batchWins[w] || 0); i++) out.push(mk(players.map((p) => ({ playerId: p, position: p === w ? 1 : 2 })))); });
      } else {
        for (let i = 0; i < coopTally.w; i++) out.push(mk(players.map((p) => ({ playerId: p })), { outcome: "vitoria" }));
        for (let i = 0; i < coopTally.l; i++) out.push(mk(players.map((p) => ({ playerId: p })), { outcome: "derrota" }));
      }
      return out;
    }
    let participants: Participant[];
    if (effType === "competitivo") {
      participants = players.map((p) => full
        ? { playerId: p, position: rank[p]?.position ? Number(rank[p].position) : null, score: rank[p]?.score !== undefined && rank[p].score !== "" ? Number(rank[p].score) : null, mvp: !!rank[p]?.mvp }
        : { playerId: p, position: p === winner ? 1 : 2 });
    } else participants = players.map((p) => ({ playerId: p, score: rank[p]?.score ? Number(rank[p].score) : null }));
    return [{ ...base, id: uid("match"), date, type: effType, outcome: effType === "competitivo" ? undefined : outcome!, participants, notes: notes.trim(), photos, duration: duration ? Number(duration) : null }];
  };

  const register = () => {
    const ms = build();
    if (!ms.length) return;
    actions.registerMatches(ms, true);
    vibrate([18, 40, 30]);
    setDone(ms);
  };

  const undoMsg = done && done.length > 1 ? `${done.length} partidas registradas` : "Partida registrada";
  if (done) return <Success matches={done} onClose={() => { close(); useStore.getState().flashUndo(undoMsg); }} onView={() => { close(); useStore.getState().flashUndo(undoMsg); setTimeout(() => open({ kind: done.length > 1 ? "batch" : "match", ...(done.length > 1 ? { ids: done.map((m) => m.id) } : { id: done[0].id }) } as never), 50); }} showToast={showToast} />;

  const titles: Record<Step, string> = { jogo: "Qual jogo?", jogadores: "Quem jogou?", resultado: batch ? "Placar da noite" : "Como terminou?", detalhes: "Detalhes" };
  const recentGames = [...new Set(s.matches.slice().sort(byDateDesc).map((m) => m.gameId))].map((id) => d.gameById.get(id)).filter(Boolean).slice(0, 6);
  const others = catalogMissing.filter((p) => !q || normalize(p.name).includes(normalize(q)));
  const gameList = s.games.filter((g) => g.status !== "vendido" && (!q || normalize(g.name).includes(normalize(q)))).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return (
    <Sheet full title={replay ? "Jogar de novo" : "Registrar partida"} footer={
      <div className="flex items-center gap-2">
        {idx > 0 ? <button className="btn btn-ghost !px-3 shrink-0" onClick={() => setStep(steps[idx - 1])} aria-label="Voltar"><ArrowLeft size={20} /></button> : <div className="flex-1" />}
        {step === "resultado" && <button className="btn btn-outline whitespace-nowrap !px-4 shrink-0" disabled={!canNext} onClick={() => setStep("detalhes")}><Plus size={17} /> Detalhes</button>}
        {step === "resultado" && <button className="btn btn-stamp flex-1" disabled={!canNext} onClick={register}><Check size={18} /> Registrar</button>}
        {step === "detalhes" && <button className="btn btn-stamp flex-1" onClick={register}><Check size={18} /> Registrar</button>}
        {(step === "jogo" || step === "jogadores") && <button className={cls("btn btn-stamp px-6", idx > 0 && "flex-1")} disabled={!canNext} onClick={() => setStep(steps[idx + 1])}>Continuar</button>}
      </div>
    }>
      {step === "resultado" && !canNext && <p className="sr-only" aria-live="polite">Toque em quem venceu para registrar</p>}
      {step === "jogo" && !replay && (
        <div className="mb-4"><Segmented value={batch ? "v" : "u"} options={[["u", "Uma partida"], ["v", "Várias partidas"]]} onChange={(v) => setBatch(v === "v")} /></div>
      )}
      <div className="flex gap-1.5 mb-3">{steps.map((st, i) => <span key={st} className={cls("h-1 flex-1 rounded-full", i <= idx ? "bg-mark" : "bg-line")} />)}</div>
      <div className="flex items-center gap-3 mb-4">
        {game && step !== "jogo" && <GameCover game={game} size="xs" className="w-11 h-11 rounded-xl shrink-0" />}
        <div className="min-w-0">
          {game && step !== "jogo" && <button className="block max-w-full truncate text-left text-sm text-muted underline underline-offset-2" onClick={() => setStep("jogo")} aria-label={`Trocar o jogo (${game.name})`}>{game.name}</button>}
          <h3 className="display text-3xl text-navy-ink">{titles[step]}</h3>
        </div>
      </div>

      {dupe && dupeOk !== dupe.id && step !== "jogo" && (
        <div className="mb-4 rounded-2xl border border-gold/40 bg-gold/10 p-3.5 anim-pop" role="status">
          <div className="font-semibold text-ink">{dupe.byName || "Alguém"} já registrou esta partida</div>
          <p className="text-sm text-muted mt-0.5">{game?.name} · {fmtDate(dupe.date)} · com {dupe.participants.map((p) => (p.playerId === ME ? "você" : d.playerById.get(p.playerId)?.name ?? "?")).join(", ")}. Ela já está no seu passaporte, não precisa registrar de novo.</p>
          <div className="flex gap-2 mt-2.5">
            <button className="btn btn-primary !min-h-10" onClick={() => { close(); setTimeout(() => open({ kind: "match", id: dupe.id }), 50); }}>Ver a partida</button>
            <button className="btn btn-ghost !min-h-10" onClick={() => setDupeOk(dupe.id)}>É outra partida</button>
          </div>
        </div>
      )}
      {step === "jogo" && (
        <div>
          <div className="relative mb-3">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input className="input !pl-10" placeholder="Buscar ou cadastrar jogo" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (gameList.length === 1 ? pickGame(gameList[0].id) : quickAddGame())} />
          </div>
          {q.trim() && !s.games.some((g) => normalize(g.name) === normalize(q)) && (
            <button className="btn btn-outline w-full justify-start mb-3" onClick={quickAddGame}><Plus size={18} /> Cadastrar “{q.trim()}” e continuar</button>
          )}
          {!q && recentGames.length > 0 && (
            <>
              <div className="eyebrow mb-2">Recentes</div>
              <div className="grid grid-cols-3 gap-2.5 mb-5">
                {recentGames.map((g) => (
                  <button key={g!.id} onClick={() => pickGame(g!.id)} className={cls("relative aspect-square rounded-xl overflow-hidden pixel-box active:scale-95 transition-transform", gameId === g!.id && "ring-[3px] ring-stamp ring-offset-2 ring-offset-paper")}>
                    <GameCover game={g!} size="sm" className="absolute inset-0 w-full h-full text-left" />
                  </button>
                ))}
              </div>
              <div className="eyebrow mb-1">Todos</div>
            </>
          )}
          <div className="divide-y divide-line">
            {gameList.map((g) => (
              <button key={g.id} onClick={() => pickGame(g.id)} className="w-full flex items-center gap-3 py-2.5 text-left">
                <GameCover game={g} size="xs" className="w-10 h-10 rounded-lg shrink-0" />
                <span className="flex-1 font-medium">{g.name}</span>
                {gameId === g.id && <Check size={18} className="text-stamp" />}
              </button>
            ))}
          </div>
          {others.length > 0 && (
            <>
              <div className="eyebrow mt-5 mb-1">Outros jogos · ainda não tenho</div>
              <div className="divide-y divide-line">
                {others.map((p) => (
                  <button key={p.name} onClick={() => { const g = addFromCatalog(p, "joguei"); setQ(""); pickGame(g.id); }} className="w-full flex items-center gap-3 py-2.5 text-left">
                    <GameCover game={{ name: p.name }} size="xs" className="w-10 h-10 rounded-lg shrink-0 [filter:grayscale(0.65)] opacity-70" />
                    <span className="flex-1 font-medium text-muted">{p.name}</span>
                    <Plus size={16} className="text-faint" />
                  </button>
                ))}
              </div>
            </>
          )}
          {!s.games.length && !others.length && !q && <p className="text-muted text-sm text-center py-6">Digite o nome do jogo para cadastrar.</p>}
        </div>
      )}

      {step === "jogadores" && (
        <div>
          {game && game.modes.length > 0 && (
            <div className="mb-5">
              <div className="eyebrow mb-2">Modo</div>
              <div className="flex flex-wrap gap-2">
                <button className="chip" aria-pressed={!modeId} onClick={() => setModeId(null)}>Padrão</button>
                {game.modes.map((m) => <button key={m.id} className="chip" aria-pressed={modeId === m.id} onClick={() => setModeId(m.id)}>{m.name}</button>)}
              </div>
            </div>
          )}
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {d.activePlayers.map((p) => {
              const on = players.includes(p.id);
              return (
                <button key={p.id} onClick={() => togglePlayer(p.id)} aria-pressed={on}
                  className={cls("relative flex flex-col items-center gap-1.5 rounded-2xl border p-3 transition-colors", on ? "border-accent ring-1 ring-accent bg-peach/50" : "border-line bg-card")}>
                  <span className={cls("transition-opacity", !on && "opacity-55")}><Avatar player={p} size={48} /></span>
                  <span className="text-sm font-medium truncate max-w-full">{p.id === ME ? "Você" : p.name}</span>
                  {p.usuario && <span className="text-[11px] text-muted truncate max-w-full -mt-1">@{p.usuario}</span>}
                  {on && <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-navy text-on flex items-center justify-center anim-pop"><Check size={13} strokeWidth={3} /></span>}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2 mt-4">
            <input className="input" placeholder="Nome ou @usuário" autoCapitalize="none" autoCorrect="off" value={newPlayer} onChange={(e) => setNewPlayer(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addNewPlayer()} />
            <button className="btn btn-outline shrink-0" onClick={addNewPlayer} disabled={!newPlayer.trim() || finding}><Plus size={18} /> {finding ? "Buscando…" : "Adicionar"}</button>
          </div>
          {players.some((id) => d.playerById.get(id)?.conta) && <p className="text-sm text-muted mt-3">Quem tem @ recebe esta partida no próprio passaporte.</p>}
          <p className="text-sm text-muted mt-3 flex items-center gap-1.5"><Users size={15} /> {players.length} jogador{players.length === 1 ? "" : "es"}{game && game.minPlayers > 0 && players.length > 0 && (players.length < game.minPlayers || players.length > game.maxPlayers) ? ` · o jogo indica ${game.minPlayers}–${game.maxPlayers}` : ""}</p>
        </div>
      )}

      {step === "resultado" && (
        <div>
          {!solo && <div className="mb-5"><Segmented value={type} options={[["competitivo", "Um vencedor"], ["cooperativo", "Todos juntos"]]} onChange={setType} /></div>}

          {!batch && effType === "competitivo" && !full && (
            <>
              <div className="eyebrow mb-2">Toque em quem venceu</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {players.map((id) => {
                  const p = d.playerById.get(id); const on = winner === id;
                  return (
                    <button key={id} onClick={() => { setWinner(id); vibrate(10); }} className={cls("flex items-center gap-3 rounded-2xl border p-3 text-left transition-all", on ? "border-stamp bg-stamp/8 scale-[1.02]" : "border-line bg-card")}>
                      <Avatar player={p} size={40} />
                      <span className="flex-1 font-semibold truncate">{id === ME ? "Você" : p?.name}</span>
                      {on && <Trophy size={20} className="text-stamp anim-pop" />}
                    </button>
                  );
                })}
              </div>
              <button className="btn btn-ghost mt-3 text-accent" onClick={() => {
                const order = winner ? [winner, ...players.filter((x) => x !== winner)] : players;
                const next = { ...rank }; order.forEach((id, i) => { next[id] = { ...(next[id] ?? { score: "" }), position: next[id]?.position || String(i + 1) }; });
                setRank(next); setFull(true);
              }}><ListOrdered size={18} /> Classificação completa e pontos</button>
            </>
          )}

          {!batch && effType === "competitivo" && full && (
            <>
              <div className="eyebrow mb-2">Posição (1 = venceu) e pontos</div>
              <div className="flex flex-col gap-2">
                {players.map((id, i) => {
                  const p = d.playerById.get(id); const r = rank[id] ?? { position: "", score: "" };
                  return (
                    <div key={id} className="flex items-center gap-2 card px-3 py-2">
                      <Avatar player={p} size={32} />
                      <span className="flex-1 font-medium truncate">{id === ME ? "Você" : p?.name}</span>
                      <input className="input !w-16 text-center" inputMode="numeric" placeholder={`${i + 1}º`} value={r.position} onChange={(e) => setRank({ ...rank, [id]: { ...r, position: e.target.value.replace(/\D/g, "") } })} aria-label="Posição" />
                      <input className="input !w-20 text-center" inputMode="decimal" placeholder="pts" value={r.score} onChange={(e) => setRank({ ...rank, [id]: { ...r, score: e.target.value.replace(/[^\d.,-]/g, "").replace(",", ".") } })} aria-label="Pontos" />
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-2 mt-3">
                <button className="btn btn-outline" onClick={() => {
                  const sc = players.map((id) => ({ id, v: Number(rank[id]?.score) })).filter((x) => !isNaN(x.v) && rank[x.id]?.score !== "");
                  if (sc.length < 2) { showToast("Preencha os pontos para ordenar", "warn"); return; }
                  sc.sort((a, b) => b.v - a.v);
                  const next = { ...rank }; let pos = 0, prev: number | null = null;
                  sc.forEach((x, i) => { if (x.v !== prev) pos = i + 1; prev = x.v; next[x.id] = { ...next[x.id], position: String(pos) }; });
                  setRank(next);
                }}>Ordenar pelos pontos</button>
                <button className="btn btn-ghost" onClick={() => setFull(false)}>Só o vencedor</button>
              </div>
            </>
          )}

          {!batch && effType !== "competitivo" && (
            <div className="grid grid-cols-2 gap-3">
              {(["vitoria", "derrota"] as const).map((o) => (
                <button key={o} onClick={() => setOutcome(o)} className={cls("rounded-2xl border p-5 flex flex-col items-center gap-2 font-semibold transition-all", outcome === o ? (o === "vitoria" ? "border-leaf bg-leaf/10 text-leaf scale-[1.02]" : "border-loss bg-loss/8 text-loss scale-[1.02]") : "border-line bg-card")}>
                  {o === "vitoria" ? <Trophy size={30} strokeWidth={1.6} /> : <Handshake size={30} strokeWidth={1.6} />}
                  {effType === "solo" ? (o === "vitoria" ? "Venci" : "Perdi") : o === "vitoria" ? "Vencemos" : "Perdemos"}
                </button>
              ))}
            </div>
          )}

          {batch && effType === "competitivo" && (
            <>
              <div className="eyebrow mb-2">Vitórias de cada um</div>
              <div className="flex flex-col gap-2">
                {players.map((id) => {
                  const p = d.playerById.get(id);
                  return (
                    <div key={id} className="card flex items-center gap-3 px-3 py-2">
                      <Avatar player={p} size={36} /><span className="flex-1 font-medium truncate">{id === ME ? "Você" : p?.name}</span>
                      <Stepper value={batchWins[id] || 0} onChange={(n) => setBatchWins({ ...batchWins, [id]: n })} />
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {batch && effType !== "competitivo" && (
            <div className="flex flex-col gap-2">
              <div className="card flex items-center gap-3 px-4 py-3"><Trophy size={20} className="text-leaf" /><span className="flex-1 font-medium">Vitórias</span><Stepper value={coopTally.w} onChange={(w) => setCoopTally({ ...coopTally, w })} /></div>
              <div className="card flex items-center gap-3 px-4 py-3"><Handshake size={20} className="text-loss" /><span className="flex-1 font-medium">Derrotas</span><Stepper value={coopTally.l} onChange={(l) => setCoopTally({ ...coopTally, l })} /></div>
            </div>
          )}
          {batch && <p className="text-center mt-4 display text-2xl text-navy-ink num">{batchTotal} partida{batchTotal === 1 ? "" : "s"}</p>}
        </div>
      )}

      {step === "detalhes" && (
        <div>
          <Field label="Data">
            <div className="flex gap-2">
              <button className="chip" aria-pressed={date === todayISO()} onClick={() => setDate(todayISO())}>Hoje</button>
              <button className="chip" aria-pressed={date === addDays(todayISO(), -1)} onClick={() => setDate(addDays(todayISO(), -1))}>Ontem</button>
              <input type="date" className="input !w-auto flex-1" value={date} max={todayISO()} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Onde"><input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Casa da Ana" list="locais" /></Field>
            {!batch && <Field label="Duração (min)" hint={game ? `média: ${game.duration} min` : undefined}><input className="input" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value.replace(/\D/g, ""))} placeholder={String(game?.duration ?? "")} /></Field>}
          </div>
          <datalist id="locais">{[...new Set(s.matches.map((m) => m.location).filter(Boolean))].slice(0, 20).map((l) => <option key={l} value={l} />)}</datalist>
          {game && game.expansions.length > 0 && (
            <Field label="Expansões usadas">
              <div className="flex flex-wrap gap-2">{game.expansions.map((e) => <button key={e.id} type="button" className="chip" aria-pressed={expansionIds.includes(e.id)} onClick={() => setExpansionIds((x) => (x.includes(e.id) ? x.filter((y) => y !== e.id) : [...x, e.id]))}>{e.name}</button>)}</div>
            </Field>
          )}
          {!batch && <>
            <Field label="O que aconteceu"><textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="A jogada da noite, a virada, a briga…" /></Field>
            <Field label="Fotos"><PhotoPicker photos={photos} onChange={setPhotos} /></Field>
          </>}
        </div>
      )}
    </Sheet>
  );
}

/* ------------------------------ carimbo final ------------------------------ */

function Success({ matches, onClose, onView, showToast }: { matches: Match[]; onClose: () => void; onView: () => void; showToast: (m: string, t?: "ok" | "warn") => void }) {
  const st = useStore((x) => x.s);
  const d = derive(st);
  const m = matches[0];
  const game = d.gameById.get(m.gameId);
  const count = d.byGame.get(m.gameId)?.length ?? matches.length;
  const before = count - matches.length;
  const milestone = MILESTONES.filter((n) => n > before && n <= count).pop();
  const prev = useMemo(() => new Set(derive({ ...st, matches: st.matches.filter((x) => !matches.some((y) => y.id === x.id)) }).achievements.filter((a) => a.unlocked).map((a) => a.id)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = d.achievements.filter((a) => a.unlocked && !prev.has(a.id));
  const prevLevel = useMemo(() => derive({ ...st, matches: st.matches.filter((x) => !matches.some((y) => y.id === x.id)) }).level.index, []); // eslint-disable-line react-hooks/exhaustive-deps
  const levelUp = d.level.index > prevLevel ? d.level : null;
  const undo = () => { useStore.getState().doUndo(); };
  const mePlays = m.participants.some((p) => p.playerId === ME);
  const win = matches.length === 1 && mePlays && (m.type === "competitivo" ? Number(m.participants.find((p) => p.playerId === ME)?.position) === 1 : m.outcome === "vitoria");
  const winnerName = m.type === "competitivo" ? d.playerById.get(m.participants.find((p) => Number(p.position) === 1)?.playerId ?? "")?.name : null;
  const tone = matches.length > 1 ? "neutral" : m.type === "cooperativo" ? (m.outcome === "vitoria" ? "coop" : "loss") : win ? "win" : "loss";
  const label = matches.length > 1 ? `${matches.length} PARTIDAS` : m.type === "cooperativo" ? (m.outcome === "vitoria" ? "VITÓRIA DO GRUPO" : "DERROTA DO GRUPO") : win ? "VITÓRIA" : mePlays ? "PARTIDA" : "REGISTRADA";

  return (
    <Sheet title="" onClose={onClose}>
      <div className="flex flex-col items-center text-center pt-2 pb-2">
        <div className="relative w-56 h-56 flex items-center justify-center">
          <Stamp size={210} animate tone={tone} seed={m.id} top={label} bottom={`${(game?.name ?? "").toUpperCase()} · ${fmtDate(m.date).toUpperCase()}`}
            center={<span className="flex flex-col items-center"><span className="display text-[64px] leading-none num">{count}</span><span className="text-[11px] font-bold tracking-[0.2em]">CARIMBO</span></span>} />
        </div>
        <h3 className="display text-4xl text-navy-ink mt-3">{matches.length > 1 ? `${matches.length} partidas registradas` : win ? "Vitória carimbada!" : "Partida carimbada"}</h3>
        <p className="text-muted mt-1">{matches.length > 1 ? `Agora são ${count} partidas de ${game?.name}` : `${count}ª partida de ${game?.name}${winnerName && !win ? ` · ${winnerName} venceu` : ""}`}</p>
        {milestone && <div className="mt-4 rounded-2xl bg-gold/12 text-gold-ink font-semibold px-4 py-2 anim-pop">Marco de {milestone} partidas de {game?.name}!{milestone === 16 ? " Página completa." : ""}</div>}
        {levelUp && (
          <div className="mt-4 w-full flex items-center gap-3 rounded-2xl bg-navy text-tint px-4 py-3 text-left anim-pop" style={{ animationDelay: "0.5s" }}>
            <img src={`${import.meta.env.BASE_URL}crest.webp`} alt="" className="w-12 h-12 object-contain shrink-0" />
            <div><div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tint/85">Novo nível · {levelUp.index}</div><div className="display text-2xl">{levelUp.name}</div></div>
          </div>
        )}
        {fresh.length > 0 && (
          <div className="mt-4 w-full">
            {fresh.map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-2xl bg-card border border-line px-4 py-3 mb-2 text-left anim-pop">
                <Carimbo fam={a.fam} nivel={a.nivel} raridade={a.raridade} size={76} animate />
                <div className="min-w-0"><div className="eyebrow !text-gold-ink">Novo carimbo</div><div className="font-semibold">{a.name}</div><div className="text-sm text-muted">{a.description}</div><RaridadeTag r={a.raridade} /></div>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 w-full mt-6">
          <button className="btn btn-outline" onClick={async () => { try { await shareMatchCard(matches, st); } catch { showToast("Não deu para gerar a imagem", "warn"); } }}><Share2 size={18} /> Compartilhar</button>
          <button className="btn btn-outline" onClick={onView}><Eye size={18} /> Ver partida</button>
          <button className="btn btn-stamp col-span-2" onClick={onClose}>Concluir</button>
          <button className="btn btn-ghost col-span-2 !min-h-11 text-muted" onClick={undo}>Desfazer registro</button>
        </div>
      </div>
    </Sheet>
  );
}
