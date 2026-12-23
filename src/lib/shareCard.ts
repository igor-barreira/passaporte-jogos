import type { Match, State } from "./types";
import { fmtDateLong } from "./dates";
import { winners, ME } from "./stats";
import { photoUrlAsync } from "./db";

/* Gera uma imagem 1080×1350 da partida (para WhatsApp/Instagram) no próprio aparelho. */

const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

export async function renderMatchCard(matches: Match[], s: State): Promise<Blob> {
  await document.fonts.ready;
  const m = matches[0];
  const game = s.games.find((g) => g.id === m.gameId);
  const name = (id: string) => (id === ME ? s.profile.name || "Eu" : s.players.find((p) => p.id === id)?.name ?? "?");
  const W = 1080, H = 1350;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  // fundo azul do passaporte
  x.fillStyle = "#3C5A7F"; x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(249,218,192,.35)"; x.lineWidth = 3; x.strokeRect(40, 40, W - 80, H - 80);
  x.fillStyle = "#F9DAC0"; x.textAlign = "center";
  x.font = "500 34px 'Figtree Variable', sans-serif";
  x.fillText("PASSAPORTE DE JOGOS", W / 2, 120);

  // capa ou brasão
  const cover = await photoUrlAsync(game?.cover);
  try {
    const img = await loadImg(cover ?? `${import.meta.env.BASE_URL}crest.webp`);
    const size = cover ? 380 : 340, y0 = 170;
    if (cover) {
      x.save(); roundRect(x, W / 2 - size / 2, y0, size, size, 36); x.clip();
      const sc = Math.max(size / img.width, size / img.height);
      x.drawImage(img, W / 2 - (img.width * sc) / 2, y0 + size / 2 - (img.height * sc) / 2, img.width * sc, img.height * sc);
      x.restore();
    } else x.drawImage(img, W / 2 - size / 2, y0, size, size * (img.height / img.width));
  } catch { /* sem imagem */ }

  // nome do jogo
  x.fillStyle = "#F9DAC0";
  let fs = 150; x.font = `${fs}px 'Bebas Neue'`;
  const title = (game?.name ?? "Partida").toUpperCase();
  while (x.measureText(title).width > W - 160 && fs > 70) { fs -= 6; x.font = `${fs}px 'Bebas Neue'`; }
  x.fillText(title, W / 2, 720);
  x.font = "500 38px 'Figtree Variable', sans-serif"; x.fillStyle = "rgba(249,218,192,.8)";
  x.fillText(fmtDateLong(m.date) + (m.location ? ` · ${m.location}` : ""), W / 2, 785);

  // resultado
  let line1 = "", line2 = "";
  if (matches.length > 1) {
    const wins = new Map<string, number>();
    matches.forEach((mm) => winners(mm).forEach((w) => wins.set(w, (wins.get(w) || 0) + 1)));
    line1 = `${matches.length} PARTIDAS`;
    line2 = [...wins.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${name(id)} ${n}`).join("  ·  ");
  } else if (m.type === "competitivo") {
    const ws = winners(m).map(name);
    line1 = ws.length ? `${ws.join(" E ")} VENCEU`.toUpperCase() : "PARTIDA";
    const sorted = m.participants.slice().sort((a, b) => (Number(a.position) || 99) - (Number(b.position) || 99));
    line2 = sorted.filter((p) => Number(p.position) !== 1).map((p) => name(p.playerId) + (typeof p.score === "number" ? ` ${p.score}` : "")).join("  ·  ");
    const w = sorted[0]; if (typeof w?.score === "number") line1 += ` · ${w.score} PTS`;
  } else {
    line1 = m.outcome === "vitoria" ? (m.type === "solo" ? "VITÓRIA SOLO" : "VITÓRIA DO GRUPO") : m.type === "solo" ? "DERROTA SOLO" : "DERROTA DO GRUPO";
    line2 = m.participants.map((p) => name(p.playerId)).join("  ·  ");
  }
  // selo vermelho
  x.save(); x.translate(W / 2, 960); x.rotate(-0.06);
  x.strokeStyle = "#F2C48D"; x.lineWidth = 6; roundRect(x, -440, -80, 880, 160, 24); x.stroke();
  x.fillStyle = "#F2C48D"; fs = 84; x.font = `${fs}px 'Bebas Neue'`;
  while (x.measureText(line1).width > 820 && fs > 40) { fs -= 4; x.font = `${fs}px 'Bebas Neue'`; }
  x.fillText(line1, 0, 28); x.restore();
  x.fillStyle = "#F9DAC0"; x.font = "500 40px 'Figtree Variable', sans-serif";
  wrap(x, line2, W / 2, 1130, W - 200, 52);

  x.font = "600 28px 'Figtree Variable', sans-serif"; x.fillStyle = "rgba(249,218,192,.6)";
  const n = s.matches.filter((mm) => mm.gameId === m.gameId).length;
  x.fillText(`CARIMBO Nº ${n} DESTE JOGO`, W / 2, H - 90);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("falha"))), "image/png"));
}

export async function shareMatchCard(matches: Match[], s: State) {
  const blob = await renderMatchCard(matches, s);
  const file = new File([blob], "partida.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "partida.png"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function roundRect(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, r: number) {
  x.beginPath(); x.roundRect(X, Y, w, h, r);
}
function wrap(x: CanvasRenderingContext2D, text: string, cx: number, y: number, max: number, lh: number) {
  const words = text.split(" "); let line = ""; let yy = y;
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (x.measureText(t).width > max && line) { x.fillText(line, cx, yy); line = w; yy += lh; } else line = t;
  }
  if (line) x.fillText(line, cx, yy);
}
