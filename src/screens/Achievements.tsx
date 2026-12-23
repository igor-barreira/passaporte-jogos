import { useDerived } from "../store/derived";
import { PageHeader } from "../ui/parts";
import { Stamp, Bar, SectionTitle } from "../ui/ui";
import { AchIconView } from "../ui/icons";
import { fmtDate } from "../lib/dates";
import { cls } from "../lib/util";

export function AchievementsScreen() {
  const { achievements } = useDerived();
  const done = achievements.filter((a) => a.unlocked).sort((a, b) => ((b.unlockedOn ?? "") > (a.unlockedOn ?? "") ? 1 : -1));
  const todo = achievements.filter((a) => !a.unlocked).sort((a, b) => b.progress / b.target - a.progress / a.target);
  return (
    <div>
      <PageHeader back={() => history.back()} eyebrow={`${done.length} de ${achievements.length} carimbos`} title="Conquistas" />
      <div className="card p-4"><Bar value={done.length} max={achievements.length} tone="gold" /></div>

      {done.length > 0 && <SectionTitle>Conquistadas</SectionTitle>}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {done.map((a) => (
          <div key={a.id} className="card p-4 flex flex-col items-center text-center">
            <Stamp size={92} tone="gold" seed={a.id} top={a.name.toUpperCase()} bottom={a.unlockedOn ? fmtDate(a.unlockedOn).toUpperCase() : undefined} center={<AchIconView name={a.icon} size={30} />} />
            <div className="font-semibold mt-2">{a.name}</div>
            <div className="text-xs text-muted mt-0.5">{a.description}</div>
          </div>
        ))}
      </div>

      {todo.length > 0 && <SectionTitle>Faltando</SectionTitle>}
      <div className="card divide-y divide-line">
        {todo.map((a) => (
          <div key={a.id} className="flex items-center gap-4 px-4 py-3">
            <span className={cls("w-11 h-11 rounded-full border-2 border-dashed border-line flex items-center justify-center text-faint shrink-0")}><AchIconView name={a.icon} size={20} /></span>
            <div className="flex-1 min-w-0">
              <div className="font-semibold">{a.name}</div>
              <div className="text-sm text-muted">{a.description}</div>
              {a.target > 1 && <div className="flex items-center gap-2 mt-1.5"><div className="flex-1 max-w-56"><Bar value={a.progress} max={a.target} /></div><span className="text-xs text-muted num">{a.id === "maratonista" ? `${Math.floor(a.progress / 60)}/${a.target / 60} h` : `${a.progress}/${a.target}`}</span></div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
