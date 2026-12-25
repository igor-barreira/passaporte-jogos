import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowLeft, Check, Plus, X, Upload, Search, UsersRound } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useCloud } from "../cloud/cloud";
import { GAME_CATALOG, GAME_PRESETS } from "../lib/presets";
import { readBackup } from "../lib/backup";
import { normalize, uid, cls } from "../lib/util";
import { todayISO } from "../lib/dates";
import { SinglePhoto, GameCover, Avatar } from "../ui/ui";
import type { Game, Player } from "../lib/types";

/* Primeiro acesso: capa do passaporte → seu nome → seus jogos → seus amigos. */
export function Onboarding() {
  // conta nova que acabou de entrar: pula a capa e já traz o nome
  const [step, setStep] = useState(() => (useCloud.getState().phase === "on" ? 1 : 0));
  const [name, setName] = useState(() => (useCloud.getState().phase === "on" ? useStore.getState().s.players.find((p) => p.id === "me")?.name ?? "" : ""));
  const [photo, setPhoto] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [friends, setFriends] = useState<{ id: string; name: string; photo: string | null }[]>([]);
  const [friend, setFriend] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const { replace, showToast, s } = useStore.getState();

  const all = [...GAME_PRESETS.map((p) => p.name), ...custom];
  const visible = all.filter((n) => normalize(n).includes(normalize(q)));
  const toggle = (n: string) => setSelected((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));
  const addCustom = () => {
    const n = q.trim(); if (!n) return;
    const existing = all.find((x) => normalize(x) === normalize(n));
    if (!existing) setCustom((c) => [...c, n]);
    setSelected((cur) => [...new Set([...cur, existing ?? n])]);
    setQ("");
  };
  const addFriend = () => {
    const n = friend.trim(); if (!n) return;
    if (!friends.some((f) => normalize(f.name) === normalize(n)) && normalize(n) !== normalize(name)) setFriends((f) => [...f, { id: uid("player"), name: n, photo: null }]);
    setFriend("");
  };
  const finish = () => {
    const pending = friend.trim() && !friends.some((f) => normalize(f.name) === normalize(friend)) ? [{ id: uid("player"), name: friend.trim(), photo: null }] : [];
    const games: Game[] = selected.map((n) => {
      const p = GAME_CATALOG.find((x) => normalize(x.name) === normalize(n));
      return actions.newGame({ name: n, ...(p ? { minPlayers: p.minPlayers, maxPlayers: p.maxPlayers, duration: p.duration, categories: p.categories } : {}) });
    });
    const players: Player[] = [...friends, ...pending].map((f) => ({ id: f.id, name: f.name, photo: f.photo, createdAt: todayISO(), u: 0 }));
    actions.finishOnboarding(name, photo, games, players);
  };

  // capa: a tela fica travada (sem rolagem e sem faixa clara embaixo no iPhone)
  useEffect(() => {
    if (step !== 0) return;
    const html = document.documentElement;
    html.classList.add("lock-cover");
    return () => html.classList.remove("lock-cover");
  }, [step]);

  if (step === 0) {
    return (
      <div className="fixed inset-0 overflow-hidden bg-navy text-peach flex flex-col items-center justify-center px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center">
        <div className="text-[12px] sm:text-[13px] tracking-[0.2em] uppercase text-peach/85">Registro de jogos e partidas</div>
        <h1 className="display leading-[0.9] mt-1.5 uppercase whitespace-nowrap text-[clamp(52px,min(19vw,15dvh),96px)]"><span id="t1" className="block text-[0.745em]">Passaporte</span><span id="t2" className="block tracking-[0.04em]">de jogos</span></h1>
        <div className="flex-[0_1_340px] min-h-[110px] mt-4 flex justify-center"><img src={`${import.meta.env.BASE_URL}crest.webp`} alt="" className="h-full w-auto max-w-[340px] object-contain anim-pop" /></div>
        <p className="text-[15px] sm:text-base text-peach/90 mt-3 leading-snug">Cada partida vira um carimbo.<br />Veja quem manda em cada jogo.</p>
        <div className="w-full max-w-sm flex flex-col gap-2 mt-7">
          <button className="btn w-full bg-peach text-navy-ink min-h-13 text-base" onClick={() => setStep(1)}>Abrir meu passaporte <ArrowRight size={18} /></button>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn !px-2 whitespace-nowrap text-peach/90 border border-peach/30 text-sm" onClick={() => fileRef.current?.click()}><Upload size={16} /> Tenho backup</button>
            <a href="#/conta" className="btn !px-2 whitespace-nowrap text-peach/90 border border-peach/30 text-sm"><UsersRound size={16} /> Já tenho conta</a>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            try { replace(await readBackup(f, s), "Passaporte restaurado"); } catch (err) { showToast((err as Error).message, "warn"); }
          }} />
        </div>
      </div>
    );
  }

  const titles = ["", "Como você quer ser chamado?", "Quais jogos você tem?", "Com quem você joga?"];
  return (
    <div className="min-h-dvh flex flex-col max-w-xl mx-auto px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-2 mb-5">
        {[1, 2, 3].map((i) => <span key={i} className={cls("h-1.5 flex-1 rounded-full transition-colors", i <= step ? "bg-navy" : "bg-line")} />)}
      </div>
      <div className="eyebrow">Etapa {step} de 3</div>
      <h1 className="display text-[40px] text-navy-ink mt-1 mb-5">{titles[step]}</h1>

      <div className="flex-1">
        {step === 1 && (
          <div className="flex flex-col items-center gap-6 pt-4">
            <SinglePhoto id={photo} onChange={setPhoto} size={120} label="Sua foto" />
            <input autoFocus className="input text-lg text-center" placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && setStep(2)} />
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="relative mb-3">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <input className="input !pl-10" placeholder="Buscar ou adicionar jogo" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCustom()} />
            </div>
            {q.trim() && !all.some((x) => normalize(x) === normalize(q)) && (
              <button className="btn btn-outline w-full mb-3 justify-start" onClick={addCustom}><Plus size={18} /> Adicionar “{q.trim()}”</button>
            )}
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {visible.map((n) => {
                const on = selected.includes(n);
                return (
                  <button key={n} type="button" onClick={() => toggle(n)} aria-pressed={on}
                    className={cls("relative aspect-square rounded-xl overflow-hidden pixel-box transition-transform active:scale-95", on ? "ring-[3px] ring-stamp ring-offset-2 ring-offset-paper" : "")}>
                    <GameCover game={{ name: n }} size="sm" className="absolute inset-0 w-full h-full text-left" />
                    {on && <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-stamp text-white flex items-center justify-center anim-pop"><Check size={15} strokeWidth={3} /></span>}
                  </button>
                );
              })}
            </div>
            <p className="text-sm text-muted mt-4 text-center">{selected.length ? `${selected.length} selecionado${selected.length > 1 ? "s" : ""}` : "Dá para adicionar mais depois, na Coleção."}</p>
          </div>
        )}

        {step === 3 && (
          <div>
            <div className="flex gap-2 mb-4">
              <input className="input" placeholder="Nome do amigo" value={friend} onChange={(e) => setFriend(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addFriend()} />
              <button className="btn btn-primary shrink-0" onClick={addFriend} aria-label="Adicionar"><Plus size={20} /></button>
            </div>
            <div className="flex flex-col gap-2">
              {friends.map((f) => (
                <div key={f.id} className="card flex items-center gap-3 px-3 py-2 anim-pop">
                  <Avatar player={f} size={36} /><span className="flex-1 font-medium">{f.name}</span>
                  <button className="btn btn-ghost !px-2" onClick={() => setFriends((x) => x.filter((y) => y.id !== f.id))} aria-label="Remover"><X size={18} /></button>
                </div>
              ))}
            </div>
            {!friends.length && <p className="text-sm text-muted text-center mt-6">Opcional. Você também pode cadastrar na hora de registrar uma partida.</p>}
          </div>
        )}
      </div>

      <div className="z-10 flex items-center gap-3 pt-5 sticky bottom-0 bg-paper pb-1">
        <button className="btn btn-ghost" onClick={() => setStep(step - 1)}><ArrowLeft size={18} /> Voltar</button>
        <div className="flex-1" />
        {step < 3 ? (
          <button className="btn btn-stamp px-6" onClick={() => setStep(step + 1)}>Continuar <ArrowRight size={18} /></button>
        ) : (
          <button className="btn btn-stamp px-6" onClick={finish}>Carimbar passaporte <Check size={18} /></button>
        )}
      </div>
    </div>
  );
}
