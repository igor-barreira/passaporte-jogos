import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { useStore, actions } from "../store/store";
import { useDerived } from "../store/derived";
import { Sheet, Field, SinglePhoto, ConfirmButton } from "../ui/ui";
import { cls, uid, normalize } from "../lib/util";
import { todayISO } from "../lib/dates";
import { COLOR_IDS, THEMES } from "../lib/theme";
import type { Player } from "../lib/types";

export function PlayerForm({ id }: { id?: string }) {
  const close = useStore((x) => x.close);
  const showToast = useStore((x) => x.showToast);
  const d = useDerived();
  const existing = id ? d.playerById.get(id) : undefined;
  const [p, setP] = useState<Player>(existing ? { ...existing } : { id: uid("player"), name: "", photo: null, createdAt: todayISO(), u: 0 });
  const isMe = p.id === "me";
  const save = () => {
    const name = p.name.trim(); if (!name) return;
    if (d.activePlayers.some((x) => x.id !== p.id && normalize(x.name) === normalize(name))) { showToast("Já existe alguém com esse nome", "warn"); return; }
    actions.savePlayer({ ...p, name }, !existing);
    close();
  };
  return (
    <Sheet title={isMe ? "Seu perfil" : existing ? "Editar jogador" : "Novo jogador"} footer={
      <div className="flex gap-2 items-center">
        {existing && !isMe && <ConfirmButton icon={<Trash2 size={17} />} label="Remover" confirmLabel="Remover da lista" onConfirm={() => { close(); actions.archivePlayer(p.id); }} />}
        <div className="flex-1" />
        <button className="btn btn-stamp px-6" disabled={!p.name.trim()} onClick={save}>Salvar</button>
      </div>
    }>
      <div className="flex flex-col items-center gap-5 pt-2">
        <SinglePhoto id={p.photo} onChange={(photo) => setP({ ...p, photo })} size={112} />
        <Field label="Nome" className="w-full"><input autoFocus={!existing} className="input text-center text-lg" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && save()} /></Field>
        {isMe && (
          <div className="w-full">
            <div id="cor-label" className="text-sm font-semibold mb-2">Escolha a sua cor</div>
            <div role="group" aria-labelledby="cor-label" className="grid grid-cols-[repeat(5,2.75rem)] justify-between gap-y-3">
              {COLOR_IDS.map((c) => {
                const on = p.color === c, t = THEMES[c];
                return (
                  <button key={c} type="button" aria-label={t.label} title={t.label} aria-pressed={on} onClick={() => setP({ ...p, color: on ? null : c })}
                    className={cls("aspect-square rounded-lg border-2 border-ink/90 flex items-center justify-center transition-transform active:scale-90", on && "ring-2 ring-ink ring-offset-2 ring-offset-paper")}
                    style={{ background: t.fill, color: t.light ? "#2a1a04" : "#fff" }}>
                    {on && <Check size={20} strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted mt-2.5">{p.color ? `${THEMES[p.color].label}. Toque de novo na cor para voltar ao azul original.` : "Ela vira a cor do seu passaporte no app."}</p>
          </div>
        )}
      </div>
      {existing && !isMe && <p className="text-xs text-muted text-center">Remover tira a pessoa das listas, mas as partidas dela continuam no histórico.</p>}
    </Sheet>
  );
}
