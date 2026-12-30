import { useMemo, useRef, useState } from "react";
import { Copy, Check, Nfc, Play, Search, Smartphone, X } from "lucide-react";
import { useStore } from "../store/store";
import { PageHeader } from "../ui/parts";
import { GameCover, SectionTitle } from "../ui/ui";
import { nfcLink, canWriteNfc, writeNfc } from "../lib/nfc";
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
            <p className="font-semibold text-ink flex items-center gap-1.5"><Smartphone size={16} /> No iPhone, com o app NFC Tool (Tag Reader & Writer):</p>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Aqui, toque em <b className="text-ink">Copiar</b> no jogo.</li>
              <li>No app: <b className="text-ink">Write NFC</b> → <b className="text-ink">Add New</b> → <b className="text-ink">Web Link</b>, cole o link e salve.</li>
              <li>Toque para gravar e encoste a parte de cima do iPhone na tag.</li>
            </ol>
            <p>No iPhone o link abre no Safari, não no ícone da tela de início. Entre na sua conta no Safari uma vez para os jogos aparecerem lá também.</p>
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
