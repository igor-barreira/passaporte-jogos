import { Component, type ReactNode } from "react";
import { loadState, loadBackup, saveState } from "./lib/db";

/* Se alguma tela quebrar, o app não fica em branco: mostra o que fazer
   e deixa salvar os dados crus antes de qualquer outra coisa. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }

  private async exportRaw() {
    const st = await loadState().catch(() => null);
    const blob = new Blob([JSON.stringify({ app: "passaporte-jogos", version: 2, exportedAt: new Date().toISOString(), state: st, photos: {} })], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `passaporte-dados-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  }
  private async restoreBackup() {
    const b = await loadBackup().catch(() => null);
    if (!b) { alert("Não há cópia automática neste aparelho."); return; }
    if (!confirm(`Voltar para a cópia de ${new Date(b.savedAt).toLocaleString("pt-BR")}? O que foi feito depois dela se perde neste aparelho.`)) return;
    await saveState(b.state, null);
    location.reload();
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center text-center px-6 gap-4 bg-paper">
        <h1 className="display text-4xl text-navy-ink">Algo deu errado</h1>
        <p className="text-muted max-w-sm">Seus dados continuam guardados no aparelho. Tente abrir de novo; se não resolver, salve os dados e volte para a cópia automática.</p>
        <div className="flex flex-col gap-2 w-full max-w-xs">
          <button className="btn btn-primary" onClick={() => location.reload()}>Abrir de novo</button>
          <button className="btn btn-outline" onClick={() => this.exportRaw()}>Salvar meus dados (arquivo)</button>
          <button className="btn btn-ghost" onClick={() => this.restoreBackup()}>Voltar para a cópia automática</button>
        </div>
        <code className="text-xs text-faint max-w-sm break-words">{String(this.state.error.message).slice(0, 200)}</code>
      </div>
    );
  }
}
