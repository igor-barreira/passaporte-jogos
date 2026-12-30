import { useEffect } from "react";
import { UsersRound, Home, Library, NotebookPen, CircleUser, Plus, Users, BarChart3, Award, Bookmark, Settings, Search, Undo2, CloudOff, Cloud, ShieldCheck } from "lucide-react";
import { useStore } from "./store/store";
import { useRoute, href, type Route } from "./store/router";
import { useDerived } from "./store/derived";
import { useSync } from "./store/sync";
import { cls } from "./lib/util";
import { Onboarding } from "./screens/Onboarding";
import { HomeScreen } from "./screens/Home";
import { CollectionScreen } from "./screens/Collection";
import { GameScreen } from "./screens/Game";
import { DiaryScreen } from "./screens/Diary";
import { ProfileScreen } from "./screens/Profile";
import { PlayersScreen, PlayerScreen } from "./screens/Players";
import { StatsScreen } from "./screens/Stats";
import { AchievementsScreen } from "./screens/Achievements";
import { AtelieScreen } from "./screens/Atelie";
import { SettingsScreen } from "./screens/Settings";
import { AmigosScreen, TurmaScreen } from "./screens/Turma";
import { ContaScreen, UsuarioGate } from "./screens/Conta";
import { AdminScreen } from "./screens/Admin";
import { NfcScreen, NfcHandoff } from "./screens/Nfc";
import { useNfcLink } from "./lib/nfc";
import { useIsAdmin } from "./cloud/cloud";
import { MatchWizard } from "./sheets/MatchWizard";
import { MatchDetail, BatchDetail } from "./sheets/MatchDetail";
import { MatchEdit } from "./sheets/MatchEdit";
import { GameForm } from "./sheets/GameForm";
import { PlayerForm } from "./sheets/PlayerForm";
import { SearchSheet } from "./sheets/Search";

const PRIMARY: { r: Route; label: string; icon: typeof Home }[] = [
  { r: { name: "inicio" }, label: "Início", icon: Home },
  { r: { name: "colecao" }, label: "Coleção", icon: Library },
  { r: { name: "diario" }, label: "Diário", icon: NotebookPen },
  { r: { name: "perfil" }, label: "Perfil", icon: CircleUser },
];
const SECONDARY: { r: Route; label: string; icon: typeof Home }[] = [
  { r: { name: "turma" }, label: "Jogar com amigos", icon: UsersRound },
  { r: { name: "conta" }, label: "Minha conta", icon: Cloud },
  { r: { name: "jogadores" }, label: "Jogadores", icon: Users },
  { r: { name: "estatisticas" }, label: "Estatísticas", icon: BarChart3 },
  { r: { name: "conquistas" }, label: "Conquistas", icon: Award },
  { r: { name: "colecao", tab: "quero" }, label: "Quero jogar", icon: Bookmark },
  { r: { name: "config" }, label: "Configurações", icon: Settings },
];

/** Qual item do menu fica aceso em cada tela. */
function section(r: Route): string {
  if (r.name === "jogo" || r.name === "colecao") return r.name === "colecao" && r.tab === "quero" ? "quero" : "colecao";
  if (r.name === "jogador") return "jogadores";
  if (r.name === "nfc") return "config";
  return r.name;
}
const keyOf = (r: Route) => (r.name === "colecao" && r.tab === "quero" ? "quero" : r.name);

export default function App() {
  const ready = useStore((s) => s.ready);
  const onboardingDone = useStore((s) => s.s.onboardingDone || s.s.games.length > 0 || s.s.matches.length > 0);
  const route = useRoute();
  useNfcLink();
  useEffect(() => { document.querySelector("main")?.scrollTo?.(0, 0); window.scrollTo(0, 0); }, [route.name, (route as { id?: string }).id]);

  if (!ready) return <Splash />;
  if (!onboardingDone) return <>{route.name === "turma" ? <AmigosScreen standalone /> : route.name === "conta" ? <ContaScreen standalone /> : <Onboarding />}<UsuarioGate /><NfcHandoff /><ToastHost /></>;
  return (
    <div className="min-h-dvh md:flex">
      <Sidebar route={route} />
      <main className="flex-1 min-w-0 pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-10">
        <div className="mx-auto w-full max-w-5xl px-4 md:px-8">
          <Screen route={route} />
        </div>
      </main>
      <BottomNav route={route} />
      <Overlays />
      <UsuarioGate />
      <NfcHandoff />
      <ToastHost />
    </div>
  );
}

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case "inicio": return <HomeScreen />;
    case "colecao": return <CollectionScreen tab={route.tab ?? "jogos"} />;
    case "jogo": return <GameScreen id={route.id} />;
    case "diario": return <DiaryScreen />;
    case "perfil": return <ProfileScreen />;
    case "jogadores": return <PlayersScreen />;
    case "jogador": return <PlayerScreen id={route.id} />;
    case "estatisticas": return <StatsScreen />;
    case "conquistas": return <AchievementsScreen />;
    case "config": return <SettingsScreen />;
    case "turma": return route.id ? <TurmaScreen id={route.id} /> : <AmigosScreen />;
    case "conta": return <ContaScreen />;
    case "atelie": return <AtelieScreen />;
    case "admin": return <AdminScreen />;
    case "nfc": return <NfcScreen />;
  }
}

function Splash() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center bg-navy text-tint">
      <img src={`${import.meta.env.BASE_URL}crest.webp`} alt="" className="w-28 h-28 object-contain anim-pop" />
      <div className="display text-3xl mt-4 tracking-wider">Passaporte</div>
    </div>
  );
}

function Sidebar({ route }: { route: Route }) {
  const open = useStore((s) => s.open);
  const { level, overall } = useDerived();
  const cur = section(route);
  const admin = useIsAdmin();
  const item = (x: (typeof PRIMARY)[number]) => {
    const active = cur === keyOf(x.r);
    return (
      <a key={keyOf(x.r)} href={href(x.r)} className={cls("flex items-center gap-3 rounded-xl px-3 min-h-10 text-[15px] transition-colors", active ? "bg-on/12 text-on font-semibold" : "text-on/70 hover:text-on hover:bg-on/6")}>
        <x.icon size={18} strokeWidth={1.8} /> {x.label}
      </a>
    );
  };
  return (
    <aside className="side-scroll hidden md:flex w-64 shrink-0 sticky top-0 h-dvh overflow-y-auto overscroll-contain flex-col bg-navy-deep text-on p-4">
      <a href="#/" className="flex items-center gap-3 px-2 py-2">
        <img src={`${import.meta.env.BASE_URL}crest.webp`} alt="" className="w-11 h-11 object-contain" />
        <div><div className="display text-[26px] text-tint leading-none">Passaporte</div><div className="text-[11px] uppercase tracking-[0.18em] text-on/75">de jogos</div></div>
      </a>
      <button onClick={() => open({ kind: "wizard" })} className="btn btn-stamp mt-5 mb-4 w-full"><Plus size={18} /> Registrar partida</button>
      <button onClick={() => open({ kind: "search" })} className="flex items-center gap-3 rounded-xl px-3 min-h-10 text-on/70 hover:text-on hover:bg-on/6 mb-2"><Search size={18} strokeWidth={1.8} /> Buscar</button>
      <nav className="flex flex-col gap-0.5">{PRIMARY.map(item)}</nav>
      <div className="pixel text-[9px] uppercase tracking-[0.08em] text-on/70 mt-6 mb-2 px-3">Mais</div>
      <nav className="flex flex-col gap-0.5">{SECONDARY.map(item)}{admin && item({ r: { name: "admin" }, label: "Contas (admin)", icon: ShieldCheck })}</nav>
      <div className="mt-auto pt-4"><div className="rounded-2xl bg-on/6 p-3">
        <div className="pixel text-[9px] uppercase tracking-[0.06em] text-on/75 mb-1">Nível {level.index}</div>
        <div className="display text-xl text-tint">{level.name}</div>
        <div className="h-1.5 rounded-full bg-on/10 mt-2 overflow-hidden"><div className="h-full bg-bar rounded-full" style={{ width: `${level.pct}%` }} /></div>
        <div className="text-xs text-on/75 mt-1.5 num">{overall.total} partidas registradas</div>
      </div></div>
    </aside>
  );
}

function BottomNav({ route }: { route: Route }) {
  const open = useStore((s) => s.open);
  const cur = section(route);
  const [a, b, c, d] = PRIMARY;
  const tab = (x: (typeof PRIMARY)[number]) => {
    const active = cur === keyOf(x.r) || (x.r.name === "perfil" && ["jogadores", "estatisticas", "conquistas", "config", "turma", "conta"].includes(cur));
    return (
      <a key={x.label} href={href(x.r)} className={cls("flex flex-col items-center justify-center gap-1 min-h-14 text-[11px] font-semibold transition-colors", active ? "text-tint" : "text-on/75")}>
        <x.icon size={22} strokeWidth={active ? 2.1 : 1.7} />{x.label}
      </a>
    );
  };
  /* iPhone (app na tela inicial): ao abrir, o iOS calcula a tela mais curta até o primeiro toque e a barra fica
     alta, com uma faixa clara embaixo. O ::after estende o azul para baixo, então essa faixa nunca aparece. */
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-navy-deep/97 backdrop-blur border-t border-on/10 pb-[env(safe-area-inset-bottom)] after:content-[''] after:absolute after:top-full after:inset-x-0 after:h-40 after:bg-navy-deep/97">
      <div className="grid grid-cols-5 max-w-lg mx-auto">
        {tab(a)}{tab(b)}
        <div className="flex items-center justify-center">
          <button onClick={() => open({ kind: "wizard" })} aria-label="Registrar partida"
            className="w-14 h-14 -mt-6 rounded-2xl bg-peach text-navy-ink flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(0,0,0,.5)] ring-4 ring-paper active:scale-95 transition-transform">
            <Plus size={28} strokeWidth={2.4} />
          </button>
        </div>
        {tab(c)}{tab(d)}
      </div>
    </nav>
  );
}

function Overlays() {
  const overlays = useStore((s) => s.overlays);
  return (
    <>
      {overlays.map((o, i) => {
        const k = `${o.kind}-${i}`;
        switch (o.kind) {
          case "wizard": return <MatchWizard key={k} gameId={o.gameId} replayId={o.replay} />;
          case "match": return <MatchDetail key={k} id={o.id} />;
          case "matchEdit": return <MatchEdit key={k} id={o.id} />;
          case "batch": return <BatchDetail key={k} ids={o.ids} />;
          case "gameForm": return <GameForm key={k} id={o.id} initialName={o.name} />;
          case "playerForm": return <PlayerForm key={k} id={o.id} />;
          case "search": return <SearchSheet key={k} />;
          default: return null;
        }
      })}
    </>
  );
}

function ToastHost() {
  const toast = useStore((s) => s.toast);
  const doUndo = useStore((s) => s.doUndo);
  const undo = useStore((s) => s.undo);
  const saveError = useStore((s) => s.saveError);
  const syncErr = useSync((s) => s.on && s.err === "Código de acesso recusado");
  const sheetOpen = useStore((s) => s.overlays.length > 0);
  return (
    <div className={cls("fixed inset-x-0 z-[80] pointer-events-none", sheetOpen ? "top-[max(0.75rem,env(safe-area-inset-top))]" : "bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-6 md:left-64")}><div className="flex flex-col-reverse items-center gap-2 px-3 pointer-events-none" role="status" aria-live="polite">
      {toast && (
        <div key={toast.id} className={cls("pointer-events-auto anim-toast max-w-full flex items-center gap-3 rounded-2xl pl-4 pr-1.5 py-1.5 shadow-xl text-[15px] font-medium", toast.tone === "warn" ? "bg-stamp text-white" : "bg-navy-ink text-white")}>
          <span className="py-1.5">{toast.msg}</span>
          {toast.undo && undo && <button onClick={doUndo} className="btn !min-h-10 bg-peach text-navy-ink !px-3 shrink-0"><Undo2 size={16} /> Desfazer</button>}
        </div>
      )}
      {(saveError || syncErr) && (
        <div className="pointer-events-auto max-w-full flex items-center gap-2 rounded-2xl bg-stamp text-white px-4 py-2 text-sm"><CloudOff size={16} /> {saveError || "Sincronização: código de acesso recusado. Veja em Configurações."}</div>
      )}
    </div></div>
  );
}
