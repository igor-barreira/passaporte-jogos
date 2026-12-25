import { useState } from "react";
import { Check, ImageUp } from "lucide-react";
import { PageHeader } from "../ui/parts";
import { SectionTitle, Segmented, Sheet } from "../ui/ui";
import { Carimbo, RaridadeTag } from "../ui/Carimbo";
import { ARTE } from "../lib/carimbosArte";
import { FAMILIAS, ROMANO, TEMAS, raridadeDe, type Arte, type Familia } from "../lib/carimbos";
import { IDEIAS, REFS, SIGNIFICADO } from "../lib/carimbosConcepts";
import { cls } from "../lib/util";

/* Ateliê (#/atelie): para quem desenha. Mostra o que falta, o nome de cada arquivo e
   testa uma arte nos carimbos sem publicar nada (a imagem não sai do aparelho). */
export function AtelieScreen() {
  const [kind, setKind] = useState<"desenho" | "moldura">("desenho");
  const [color, setColor] = useState<"tinta" | "cor">("tinta");
  const [famId, setFam] = useState(FAMILIAS[0].id);
  const [file, setFile] = useState<File | null>(null);
  const [art, setArt] = useState<Arte | undefined>();
  const load = async (f: File | null, mode: "tinta" | "cor") => { setFile(f); if (f) setArt({ src: await prepare(f, mode === "tinta").catch(() => ""), cor: mode === "cor" }); };
  const fam = FAMILIAS.find((f) => f.id === famId)!;
  const need = [...["1", "2", "3", "unica"].map((n) => `moldura-${n}`), ...FAMILIAS.map((f) => f.id)];
  const has = (n: string) => !!ARTE[n] && !ARTE[n].concept;
  const [big, setBig] = useState<Familia | null>(null);
  const got = need.filter(has).length;
  const levels = (f: Familia) => f.metas.map((_, i) => i + 1);
  return (
    <div>
      <PageHeader back={() => history.back()} eyebrow={`${got} de ${need.length} artes prontas`} title="Ateliê" />
      <div className="card p-4">
        <div className="font-semibold">Testar uma arte</div>
        <p className="text-sm text-muted mt-0.5 mb-3">Escolha um PNG e veja como fica. Nada é publicado.</p>
        <div className="grid gap-2">
          <Segmented value={kind} options={[["desenho", "É um desenho"], ["moldura", "É uma moldura"]]} onChange={setKind} />
          <Segmented value={color} options={[["tinta", "Preto (o app pinta)"], ["cor", "Colorido"]]} onChange={(v) => { setColor(v); void load(file, v); }} />
          <select className="input" aria-label="Conquista" value={famId} onChange={(e) => setFam(e.target.value)}>
            {TEMAS.map((t) => <optgroup key={t.id} label={t.nome}>{FAMILIAS.filter((f) => f.tema === t.id).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</optgroup>)}
          </select>
          <label className="btn btn-stamp cursor-pointer"><ImageUp size={18} /> {file ? "Trocar imagem" : "Escolher PNG"}<input type="file" accept="image/png,image/webp" className="sr-only" onChange={(e) => void load(e.target.files?.[0] ?? null, color)} /></label>
        </div>
        <div className="flex justify-center gap-3 mt-5">
          {levels(fam).map((n) => <Carimbo key={n} fam={fam} nivel={n} raridade={raridadeDe(fam, n)} date="25 dez 2026" size={levels(fam).length === 1 ? 180 : 100} {...(art && { [kind]: art })} />)}
        </div>
      </div>

      <SectionTitle>Molduras</SectionTitle>
      <div className="card divide-y divide-line">{need.slice(0, 4).map((n) => <div key={n}><FileRow name={n} ok={has(n)} /><div className="px-2 pb-3"><Ficha id={n} /></div></div>)}</div>
      {TEMAS.map((t) => (
        <section key={t.id}>
          <SectionTitle><span style={{ color: t.cor }}>{t.nome}</span></SectionTitle>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {FAMILIAS.filter((f) => f.tema === t.id).map((f) => (
              <div key={f.id} className="card p-3">
                <h3 className="font-semibold text-lg leading-tight px-2 pt-1">{f.nome}</h3>
                <FileRow name={f.id} ok={has(f.id)} />
                <div className="px-2"><Ficha id={f.id} fam={f} /></div>
                <button onClick={() => setBig(f)} aria-label={`Ampliar ${f.nome}`} className="w-full flex justify-around mt-3">{levels(f).map((n) => <span key={n} className="flex flex-col items-center gap-1"><Carimbo fam={f} nivel={n} raridade={raridadeDe(f, n)} date="25 dez 2026" size={92} /><RaridadeTag r={raridadeDe(f, n)} /></span>)}</button>
              </div>
            ))}
          </div>
        </section>
      ))}
      <SectionTitle>Referências</SectionTitle>
      <div className="card divide-y divide-line">{REFS.map((r) => <a key={r.url} href={r.url} target="_blank" rel="noreferrer" className="block px-4 py-3"><span className="font-semibold underline underline-offset-2">{r.nome}</span><span className="block text-sm text-muted">{r.porque}</span></a>)}</div>
      {big && (
        <Sheet title={big.nome} onClose={() => setBig(null)}>
          <div className="flex flex-col items-center gap-5 pb-4 text-center">
            <div className="w-full text-left"><Ficha id={big.id} fam={big} /></div>
            {levels(big).map((n) => <Carimbo key={n} fam={big} nivel={n} raridade={raridadeDe(big, n)} date="25 dez 2026" size={280} />)}
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** O que a conquista premia, como ganhar cada nível e a ideia do concept. */
function Ficha({ id, fam }: { id: string; fam?: Familia }) {
  const label = "text-xs font-semibold text-muted";
  return (
    <dl className="grid gap-2.5 text-sm">
      <div><dt className={label}>{fam ? "O que é" : "Onde aparece"}</dt><dd>{SIGNIFICADO[id]}</dd></div>
      {fam && <div><dt className={label}>Como ganhar</dt>{fam.metas.map((m, i) => <dd key={m} className="flex gap-2">{fam.metas.length > 1 && <b className="w-5 shrink-0">{ROMANO[i + 1]}</b>}<span>{fam.texto(m)}</span></dd>)}</div>}
      <div><dt className={label}>Ideia do concept</dt><dd>{IDEIAS[id]}</dd></div>
    </dl>
  );
}

function FileRow({ name, ok }: { name: string; ok: boolean }) {
  return <div className="flex items-center gap-2 px-2 py-2 text-sm"><code className="flex-1 truncate">{name}.png</code><span className={cls("flex items-center gap-1", ok ? "text-leaf font-semibold" : "text-muted")}>{ok ? <><Check size={15} /> pronta</> : ARTE[name] ? "concept" : "falta"}</span></div>;
}

/** Mesma conta do scripts/carimbos.py: preto vira tinta, branco vira transparente. */
async function prepare(f: File, ink: boolean): Promise<string> {
  const bmp = await createImageBitmap(f), c = document.createElement("canvas"), k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d")!; x.drawImage(bmp, 0, 0, c.width, c.height);
  if (ink) {
    const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) { d[i + 3] = Math.round(d[i + 3] * (1 - (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255)); d[i] = d[i + 1] = d[i + 2] = 0; }
    x.putImageData(im, 0, 0);
  }
  return c.toDataURL("image/png");
}
