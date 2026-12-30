import { useMemo, useRef, useState } from "react";
import { Copy, Check, Nfc, Play, Search, Smartphone, X } from "lucide-react";
import { useStore } from "../store/store";
import { PageHeader } from "../ui/parts";
import { GameCover, SectionTitle } from "../ui/ui";
import { nfcLink, canWriteNfc, writeNfc, useHandoff, registrarAqui, fecharPassagem, nomeDaTag } from "../lib/nfc";
import { useRoute, go } from "../store/router";
import { Loader2 } from "lucide-react";
import { normalize, cls } from "../lib/util";

/** Configurar as tags NFC (#/nfc): o link de cada jogo, para gravar numa tag colada na caixa. */
export function NfcScreen() {
  const games = useStore((x) => x.s.games);
  const [q, setQ] = useState("");
  const [copied, setCopied] = useState("");
  const [writing, setWriting] = useState("");
  const abort = useRef<AbortController | null>(null);
  const android = canWriteNfc();
  const list = useMemo(() => games.filter((g) => g.status !== "vendido").sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [games]);
  const shown = list.filter((g) => !q || normalize(g.name).includes(normalize(q)));
  const { showToast, open } = useStore.getState();

  const copy = async (id: string, url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(id); setTimeout(() => setCopied((c) => (c === id ? "" : c)), 2500); }
    catch { showToast("Não deu para copiar. Segure o link e copie.", "warn"); }
  };
  const write = async (id: string, name: string, url: string) => {
    abort.current?.abort();
    const ac = new AbortController(); abort.current = ac; setWriting(id);
    try { await writeNfc(url, ac.signal); showToast(`Tag do ${name} gravada`); }
    catch (e) { if (!ac.signal.aborted) showToast((e as Error).name === "NotAllowedError" ? "Permita o NFC para o site e tente de novo" : "Não gravou. Encoste a tag de novo.", "warn"); }
    finally { if (abort.current === ac) { abort.current = null; setWriting(""); } }
  };

  return (
    <div>
      <PageHeader back={() => history.back()} eyebrow="Configurações" title="Tags NFC" />
      <div className="card p-4 text-sm text-muted space-y-2">
        <p className="text-ink">Cole uma tag em cada caixa. Ao encostar o celular nela, o passaporte abre o registro de partida com o jogo já escolhido.</p>
        {android ? (
          <p>Neste celular dá para gravar direto daqui: toque em <b className="text-ink">Gravar</b> no jogo e encoste a tag atrás do celular.</p>
        ) : (
          <>
            <p className="font-semibold text-ink flex items-center gap-1.5"><Smartphone size={16} /> No iPhone, com o app grátis NFC Tools:</p>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Aqui, toque em <b className="text-ink">Copiar</b> no jogo.</li>
              <li>No NFC Tools: <b className="text-ink">Escrever</b> → <b className="text-ink">Adicionar um registro</b> → <b className="text-ink">URL / URI</b>, cole o link e toque em OK.</li>
              <li>Toque em <b className="text-ink">Escrever</b> e encoste a parte de cima do iPhone na tag.</li>
            </ol>
            <p>No iPhone a tag abre o Safari, que passa o jogo para o app da tela de início: é só tocar no ícone do Passaporte depois. Entre na sua conta no Safari uma vez.</p>
          </>
        )}
      </div>

      <SectionTitle>{list.length} {list.length === 1 ? "jogo" : "jogos"}</SectionTitle>
      {list.length > 6 && (
        <div className="relative mb-3">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input className="input !pl-10" placeholder="Buscar jogo" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar jogo" />
        </div>
      )}
      <div className="card divide-y divide-line">
        {shown.map((g) => {
          const url = nfcLink(g.name);
          return (
            <div key={g.id} className="flex items-center gap-3 px-3 py-3">
              <GameCover game={g} size="xs" label={false} className="w-11 h-11 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{g.name}</div>
                <div className="text-xs text-faint truncate select-all">{url.replace(/^https:\/\//, "")}</div>
              </div>
              <button className="btn btn-ghost !px-2.5 shrink-0" aria-label={`Testar ${g.name}`} title="Testar" onClick={() => open({ kind: "wizard", gameId: g.id })}><Play size={17} /></button>
              {android ? (
                writing === g.id
                  ? <button className="btn btn-outline shrink-0 animate-pulse" onClick={() => abort.current?.abort()}><X size={16} /> Encoste a tag</button>
                  : <button className="btn btn-stamp shrink-0" onClick={() => write(g.id, g.name, url)}><Nfc size={16} /> Gravar</button>
              ) : (
                <button className={cls("btn shrink-0", copied === g.id ? "btn-outline text-leaf" : "btn-stamp")} onClick={() => copy(g.id, url)}>
                  {copied === g.id ? <><Check size={16} /> Copiado</> : <><Copy size={16} /> Copiar</>}
                </button>
              )}
            </div>
          );
        })}
        {!shown.length && <p className="px-4 py-6 text-sm text-muted text-center">{list.length ? "Nenhum jogo com esse nome." : "Cadastre seus jogos na Coleção primeiro."}</p>}
      </div>
    </div>
  );
}

/** iPhone: a tag abriu no Safari. Passa o jogo para o app da tela de início e pede para abrir lá. */
export function NfcHandoff() {
  const { k, st } = useHandoff();
  const route = useRoute();
  if (!k || route.name === "conta") return null;
  const nome = nomeDaTag(k);
  const crest = `${import.meta.env.BASE_URL}crest.webp`;
  return (
    <div className="fixed inset-0 z-[80] bg-paper overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="nfc-h">
      <button className="absolute top-[max(12px,env(safe-area-inset-top))] right-3 btn btn-ghost !px-2.5" aria-label="Fechar" onClick={fecharPassagem}><X size={22} /></button>
      <div className="min-h-full flex flex-col items-center justify-center text-center px-6 py-14 max-w-sm mx-auto">
        <div className="relative mb-6">
          <GameCover game={{ name: nome, cover: useStore.getState().s.games.find((g) => g.name === nome)?.cover }} size="lg" label={false} className="w-36 h-36 rounded-2xl shadow-lg" />
          <img src={crest} alt="" className="absolute -bottom-4 -right-5 w-16 h-16 object-contain drop-shadow" />
        </div>
        <div className="eyebrow">Tag lida · {nome}</div>
        {st === "enviando" && <>
          <h1 id="nfc-h" className="display text-4xl text-navy-ink mt-1">Passando para o app…</h1>
          <Loader2 className="animate-spin text-accent mt-5" size={28} />
        </>}
        {st === "pronto" && <>
          <h1 id="nfc-h" className="display text-4xl text-navy-ink mt-1">Abra o Passaporte</h1>
          <p className="text-muted mt-2">{nome} já está esperando. Toque no ícone do <b className="text-ink">Passaporte de Jogos</b> na sua tela de início e a partida abre com o jogo escolhido.</p>
          <p className="text-xs text-faint mt-3">Vale pelos próximos 3 minutos.</p>
        </>}
        {st === "conta" && <>
          <h1 id="nfc-h" className="display text-4xl text-navy-ink mt-1">Entre na sua conta</h1>
          <p className="text-muted mt-2">Para a tag levar o jogo até o app da tela de início, entre aqui no Safari com a mesma conta. É só uma vez.</p>
          <button className="btn btn-stamp w-full mt-5" onClick={() => go({ name: "conta" })}>Entrar na conta</button>
        </>}
        {st === "erro" && <>
          <h1 id="nfc-h" className="display text-4xl text-navy-ink mt-1">Não deu para passar</h1>
          <p className="text-muted mt-2">Confira a internet e encoste o celular na tag de novo, ou registre aqui mesmo.</p>
        </>}
        <button className="btn btn-ghost mt-6 text-muted" onClick={() => registrarAqui(k)}>Registrar aqui no Safari</button>
      </div>
    </div>
  );
}
