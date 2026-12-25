"""Leva as artes de ..\\Carimbos para o app: `npm run carimbos`.
Confere nome e tamanho, transforma preto em tinta (ou mantém a cor em arquivos "-cor"), gera
public/carimbos/*.webp (nome com hash: o celular nunca fica com a arte velha) e src/lib/carimbosArte.ts,
e atualiza LISTA.txt com o que falta."""
import hashlib, io, re, sys, unicodedata
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

APP = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else APP.parent / "Carimbos"
OUT = APP / "public" / "carimbos"
TS = (APP / "src/lib/carimbos.ts").read_text(encoding="utf-8")
FAMS = re.findall(r'\{ id: "([\w-]+)", tema: "(\w+)", nome: "([^"]+)".*?metas: \[([\d, ]+)\], texto: \(n?\) => (.+?), valor', TS)
TEMAS = re.findall(r'\{ id: "(\w+)", nome: "([^"]+)", frase: "([^"]+)", cor: "(#\w+)"', TS)
assert len(FAMS) > 20 and len(TEMAS) == 7, "carimbos.ts mudou de formato"

def modelo(p: Path, kind: str):
    s = 2048; im = Image.new("RGBA", (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = s / 2
    def circ(r, **k): d.ellipse([c - r * s / 100, c - r * s / 100, c + r * s / 100, c + r * s / 100], **k)
    if kind == "moldura":
        circ(50, fill=(60, 90, 127, 70)); circ(42, fill=(200, 60, 40, 80)); circ(31, fill=(0, 0, 0, 0))
        for r in (50, 42, 31): circ(r, outline=(40, 40, 40, 255), width=4)
    else:
        circ(50, fill=(86, 115, 47, 70), outline=(40, 40, 40, 255), width=4)
    d.rectangle([2, 2, s - 3, s - 3], outline=(40, 40, 40, 255), width=4); d.line([c, 0, c, s], fill=(40, 40, 40, 90), width=2); d.line([0, c, s, c], fill=(40, 40, 40, 90), width=2)
    im.resize((1024, 1024), Image.LANCZOS).save(p)

def main():
    mol, des, con = SRC / "1 Molduras", SRC / "2 Desenhos", SRC / "3 Concepts"
    mol.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
    for _, nome, _, _ in TEMAS: (des / nome).mkdir(parents=True, exist_ok=True)
    mod = SRC / "Modelos"; mod.mkdir(exist_ok=True)
    for k in ("moldura", "desenho"):
        if not (mod / f"modelo-{k}.png").exists(): modelo(mod / f"modelo-{k}.png", k)

    ns = ("1", "2", "3", "unica")
    ok = {f"moldura-{n}" for n in ns} | {f"moldura-{t[0]}-{n}" for t in TEMAS for n in ns}
    for i, _, _, m in [(f[0], f[1], f[2], f[3]) for f in FAMS]: ok |= {i} | {f"{i}-{n + 1}" for n in range(len(m.split(",")))}
    art, warn = {}, []
    # a arte final vem primeiro; o concept só entra onde ela ainda falta
    files = [(p, d == con) for d in (mol, des, con) for p in sorted(d.rglob("*")) if p.suffix.lower() in (".png", ".webp") and not p.name.startswith("_")]
    for f, concept in files:
        key = unicodedata.normalize("NFD", f.stem.strip().lower()).encode("ascii", "ignore").decode().replace(" ", "-").replace("_", "-")
        cor = key.endswith("-cor"); key = key[:-4] if cor else key
        if key not in ok: warn.append(f"{f.name}: nome desconhecido, confira na LISTA.txt"); continue
        if key in art and concept: continue
        if key in art: warn.append(f"{f.name}: arte repetida, ficou a primeira"); continue
        im = Image.open(f).convert("RGBA")
        if im.width != im.height: warn.append(f"{f.name}: {im.width}x{im.height} não é quadrada, centralizei")
        if max(im.size) < 512: warn.append(f"{f.name}: pequena ({im.width}px), use 1024x1024")
        s = max(im.size); sq = Image.new("RGBA", (s, s), (0, 0, 0, 0)); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
        if not cor:
            a = ImageChops.multiply(sq.getchannel("A"), ImageChops.invert(sq.convert("RGB").convert("L")))
            sq = Image.new("RGBA", sq.size, (0, 0, 0, 0)); sq.putalpha(a)
        elif sq.getchannel("A").getextrema()[0] == 255: warn.append(f"{f.name}: colorida sem fundo transparente")
        if not sq.getchannel("A").getbbox(): warn.append(f"{f.name}: ficou vazia (desenhe em preto, ou use -cor)"); continue
        sq.thumbnail((640, 640), Image.LANCZOS)
        b = io.BytesIO(); sq.save(b, "WEBP", quality=88, method=6); data = b.getvalue()
        name = f"{key}.{hashlib.md5(data).hexdigest()[:8]}.webp"; (OUT / name).write_bytes(data)
        art[key] = (f"carimbos/{name}", cor, concept)
    keep = {Path(v[0]).name for v in art.values()}
    for p in OUT.glob("*.webp"):  # só o que este script gerou
        if p.name not in keep and re.search(r"\.[0-9a-f]{8}\.webp$", p.name): p.unlink()
    lines = "".join(f'  "{k}": {{ src: "{s}", cor: {str(c).lower()}{", concept: true" if t else ""} }},\n' for k, (s, c, t) in sorted(art.items()))
    (APP / "src/lib/carimbosArte.ts").write_text(f'/* Gerado por scripts/carimbos.py (npm run carimbos). Não editar à mão. */\nexport const ARTE: Record<string, {{ src: string; cor: boolean; concept?: boolean }}> = {{\n{lines}}};\n', encoding="utf-8", newline="\n")

    base = [f"moldura-{n}" for n in ns] + [f[0] for f in FAMS]; feito = lambda k: k in art and not art[k][2]; got = sum(map(feito, base))
    mark = lambda k: "[x]" if feito(k) else "[ ]"
    L = [f"CARIMBOS: {got} de {len(base)} artes prontas (este arquivo se atualiza sozinho)", "",
         "COMO DESENHAR", "- PNG 1024 x 1024. Desenhe em PRETO com fundo transparente ou branco: o app pinta na cor do tema.",
         "- Quer colorido? Termine o nome com -cor (ex.: aventureiro-cor.png).",
         "- Desenho: só a figura, dentro do círculo, sem texto. Traço grosso: no celular ele aparece com 1,5 cm.",
         "- Moldura: deixe vazios o centro e a faixa vermelha do modelo (ali o app escreve o nome e a data).",
         "- Esboço de cada um em \"3 Concepts\" (SVG abre no Illustrator). O app usa o concept até a sua arte chegar.",
         "- Nível III com figura diferente? Salve aventureiro-3.png. Moldura só de um tema? moldura-gloria-3.png. (opcional)", "",
         "1 MOLDURAS"] + [f"  {mark(f'moldura-{n}')} moldura-{n}.png   {t}" for n, t in zip(ns, ("nível I, simples", "nível II, trabalhada", "nível III, a mais rica", "carimbos únicos (Façanhas)"))]
    for tid, nome, frase, cor in TEMAS:
        L += ["", f"2 DESENHOS / {nome.upper()}  (cor {cor}) {frase}"]
        for i, t, n, m, tx in FAMS:
            if t == tid:
                txt = re.findall(r'[`"]([^`"]{12,})[`"]', tx); d = (txt[-1] if txt else "").replace("${n}", " / ".join(x.strip() for x in m.split(",")))
                L.append(f"  {mark(i)} {i + '.png':<24}{n}: {d}")
    (SRC / "LISTA.txt").write_text("\n".join(L) + "\n", encoding="utf-8-sig")
    print(f"{len(art)} artes no app ({sum(v[2] for v in art.values())} concepts); {got} de {len(base)} principais prontas"); [print("AVISO", w) for w in warn]

main()
