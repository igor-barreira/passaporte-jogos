import { useState } from "react";
import { useCloud, useIsAdmin } from "../cloud/cloud";
import { UsuarioCard } from "./Conta";
import { plural } from "../lib/util";
import { BarChart3, Award, Users, Bookmark, Settings, ChevronRight, Pencil, UsersRound, Cloud, ShieldCheck, AtSign } from "lucide-react";
import { useStore } from "../store/store";
import { useDerived } from "../store/derived";
import { PageHeader } from "../ui/parts";
import { Avatar, Bar, Sheet } from "../ui/ui";
import { Carimbo } from "../ui/Carimbo";
import { fmtMinutes } from "../lib/dates";

export function ProfileScreen() {
  const cl = useCloud();
  const admin = useIsAdmin();
  const [nick, setNick] = useState(false);
  const usuario = cl.phase === "on" ? cl.perfil?.usuario : undefined;
  const cloudSub = cl.phase !== "on" ? "Entre para salvar na nuvem" : cl.perfil ? `@${cl.perfil.usuario} · salvo na nuvem` : "Salvo na nuvem · escolha seu @usuário";
  const s = useStore((x) => x.s);
  const open = useStore((x) => x.open);
  const d = useDerived();
  const unlocked = d.achievements.filter((a) => a.unlocked);
  // na vitrine, só o maior nível de cada conquista
  const best = unlocked.filter((a) => !unlocked.some((b) => b.fam === a.fam && b.nivel > a.nivel)).sort((a, b) => ((b.unlockedOn ?? "") > (a.unlockedOn ?? "") ? 1 : -1));
  const links = [
    { href: "#/estatisticas", icon: BarChart3, label: "Estatísticas", sub: d.overall.total ? `${d.overall.winRate}% de vitórias · ${fmtMinutes(d.overall.minutes)} de jogo` : "Suas vitórias, tempo de jogo e mais" },
    { href: "#/conquistas", icon: Award, label: "Conquistas", sub: `${unlocked.length} de ${d.achievements.length}` },
    { href: "#/turma", icon: UsersRound, label: "Jogar com amigos", sub: cl.pendentes.length ? plural(cl.pendentes.length, "partida para autorizar", "partidas para autorizar") : cl.turmas.length ? plural(cl.turmas.length, "turma", "turmas") : "Marque amigos pelo @usuário" },
    { href: "#/conta", icon: Cloud, label: "Minha conta", sub: cloudSub },
    { href: "#/jogadores", icon: Users, label: "Jogadores", sub: `${d.others.length} amigo${d.others.length === 1 ? "" : "s"}` },
    { href: "#/colecao/quero", icon: Bookmark, label: "Quero jogar", sub: `${s.wishlist.length} na lista` },
    { href: "#/config", icon: Settings, label: "Configurações", sub: "Backup, categorias, instalar" },
    ...(admin ? [{ href: "#/admin", icon: ShieldCheck, label: "Contas (admin)", sub: "Todas as contas e o @ de cada uma" }] : []),
  ];
  return (
    <div>
      <PageHeader eyebrow="Titular do passaporte" title="Perfil" />
      <div className="card p-5 flex items-center gap-4">
        <button onClick={() => open({ kind: "playerForm", id: "me" })} className="relative shrink-0" aria-label="Editar perfil">
          <Avatar player={d.me} size={84} />
          <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-navy text-on flex items-center justify-center ring-4 ring-card"><Pencil size={14} /></span>
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <div className="display text-4xl text-navy-ink truncate">{d.me.name}</div>
            {usuario && <button onClick={() => setNick(true)} className="text-sm font-light text-ink/45 truncate min-w-0 hover:text-ink/70" aria-label={`Seu usuário @${usuario}. Trocar`}>@{usuario}</button>}
          </div>
          <div className="text-sm text-muted">Nível {d.level.index} · {d.level.name}</div>
          <div className="mt-2"><Bar value={d.level.pct} tone="gold" /></div>
          <div className="text-xs text-muted mt-1 num">{plural(d.overall.total, "partida", "partidas")} · {plural(d.overall.distinctGames, "jogo", "jogos")} · {fmtMinutes(d.overall.minutes)}</div>
        </div>
      </div>

      {best.length > 0 && (
        <div className="scroll-x -mx-4 px-4 flex gap-3 mt-5 pb-1">
          {best.slice(0, 8).map((a) => (
            <a key={a.id} href="#/conquistas" className="shrink-0 flex flex-col items-center w-[88px] text-center">
              <Carimbo fam={a.fam} nivel={a.nivel} raridade={a.raridade} size={84} />
              <span className="text-[11px] text-muted mt-1 leading-tight">{a.name}</span>
            </a>
          ))}
        </div>
      )}

      <div className="card divide-y divide-line mt-5">
        {usuario && (
          <button onClick={() => setNick(true)} className="w-full text-left flex items-center gap-4 px-4 py-3.5 hover:bg-paper-2/50">
            <span className="w-10 h-10 rounded-xl bg-paper-2 text-accent flex items-center justify-center shrink-0"><AtSign size={20} strokeWidth={1.8} /></span>
            <div className="flex-1 min-w-0"><div className="font-semibold">Meu @usuário</div><div className="text-sm text-muted truncate">@{usuario} · trocar</div></div>
            <ChevronRight size={20} className="text-faint" />
          </button>
        )}
        {links.map((l) => (
          <a key={l.href} href={l.href} className="flex items-center gap-4 px-4 py-3.5 hover:bg-paper-2/50">
            <span className="w-10 h-10 rounded-xl bg-paper-2 text-accent flex items-center justify-center shrink-0"><l.icon size={20} strokeWidth={1.8} /></span>
            <div className="flex-1 min-w-0"><div className="font-semibold">{l.label}</div><div className="text-sm text-muted truncate">{l.sub}</div></div>
            <ChevronRight size={20} className="text-faint" />
          </a>
        ))}
      </div>
      {nick && <Sheet title="Meu @usuário" onClose={() => setNick(false)}><UsuarioCard startEdit onDone={() => setNick(false)} /></Sheet>}
    </div>
  );
}
