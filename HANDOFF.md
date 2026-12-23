# Passaporte de Jogos (edição 2)

O app foi refeito do zero em 23/12/2026. Ele substitui o app antigo, que era um JSX único com Babel no navegador e ficava no Netlify (pasta `..\App`).

## Stack
Vite 8 + React 19 + TypeScript + Tailwind 4 + vite-plugin-pwa, com zustand para o estado. Os dados ficam no IndexedDB via idb-keyval, e as fotos são guardadas como Blob, não como dataURL. Os ícones são lucide, e as fontes são Bebas Neue (títulos) e Figtree (texto).

## Rodar
- `npm run dev`: desenvolvimento.
- `npm run build` e depois `npm run preview`: abre em http://localhost:4173/passaporte-jogos/.
- A base padrão é `/passaporte-jogos/` (GitHub Pages). Para servir na raiz, use `BASE=/ npm run build`.

## Hospedagem e sincronização
O app vai para o GitHub Pages, no mesmo esquema do App de Receitas.
- A sincronização entre aparelhos usa a API de Contents do GitHub, no branch `dados`: o estado fica em `dados/estado.json` e as fotos em `dados/fotos/<id>`.
- O merge é feito item a item, pelo timestamp `u`. Itens apagados viram tombstones em `del`.
- O token entra pelo link `#k=...` ou é colado em Configurações. Ele fica só no aparelho (localStorage `pj-sync-k`) e **nunca vai para o repositório**.
- Os dados ficam num repositório **privado e separado** do site (padrão `igor-barreira/passaporte-jogos-dados`, em `src/store/sync.ts`), e o token fine-grained enxerga só esse repositório. Assim, quem pegar o link de acesso não consegue alterar o código do site.
- O link de acesso leva `#k=<token>&r=<repo>`. Se o ramo `dados` não existir, ele é criado na primeira sincronização (o repositório precisa ter pelo menos 1 commit, como um README).

## Mapa
- `src/lib`: tipos (schema 2), datas, estatísticas, conquistas e níveis, diário, banco (IDB), migração v1→v2, backup e cartão de compartilhamento.
- `src/store`: store com Desfazer (snapshot antes/depois), sync, `derived` (cálculos memorizados) e router por hash.
- `src/screens`: Início, Coleção (Meus jogos / Quero jogar), Jogo (página do passaporte com 16 carimbos e marcos 8/16/24/32), Diário, Perfil, Jogadores (com confronto direto), Estatísticas, Conquistas e Configurações.
- `src/sheets`: assistente de partida (uma ou várias, Jogar de novo, carimbo animado no fim), detalhe e edição de partida, formulários de jogo e de jogador, e busca.

## Migrar do app antigo
No app antigo, use **Exportar**. No novo, use **Já tenho um backup** (na tela de boas-vindas) ou **Configurações → Importar**. O formato v1 é convertido sozinho.

## Testado (23/12/2026, Playwright + Chrome)
- Fluxos sem nenhum erro de console: onboarding, partida única e em lote, Desfazer (o toast aparece depois de fechar o carimbo), importação do backup v1, exportação v2 e abertura offline com o service worker.
- Larguras 360, 390, 430 e 1280 sem estouro horizontal.

## Ficou de fora de propósito
Curtidas, comentários e visibilidade (o "social" simulado do app antigo), os emojis na interface e o modo "registro rápido" separado. O assistente já ficou curto: jogo → quem jogou → vencedor → Registrar.

## Revisão sênior (23/12/2026): o que foi corrigido
**Código**
- Toda entrada (backup, outro aparelho, dados antigos) passa por `lib/normalize.ts`. Um arquivo ruim não trava mais o app, e existe um ErrorBoundary com "Salvar meus dados" e "Voltar para a cópia automática".
- O app grava na hora ao ir para segundo plano ou fechar (antes esperava 250 ms). O estado é gravado antes da cópia automática.
- Com duas abas abertas, uma junta o que a outra gravou (BroadcastChannel), em vez de sobrescrever.
- Sync:
  - Cria o ramo `dados`, e uma foto só é marcada como enviada se existir mesmo no GitHub.
  - Envia o estado primeiro e as fotos depois, com falha isolada por foto e parando no limite 403/429.
  - O relógio nunca anda para trás (`lib/clock.ts`), o merge preserva campos novos, e categorias excluídas não voltam mais (`catU` + `del["cat:…"]`).
- O Desfazer sobrevive à sincronização (`revert` desfaz só a ação, sobre o estado atual) e fecha as janelas sem deixar histórico fantasma.
- As fotos carregam sob demanda (antes todas carregavam na abertura), e as órfãs são apagadas (GC na abertura, poupando as da cópia automática).
- Estatísticas:
  - Partida sem posição não conta mais como derrota, nem como "vitória contra" nas conquistas.
  - A data do Colecionador ficou certa.
  - O "melhor jogo" é calculado numa passada só, e o Início e os Jogadores ficaram memorizados.
- Janelas: só a de cima responde ao Esc, o foco fica preso dentro e volta ao fechar, e o título fica no aria-labelledby.
- Configurações: confirmação antes de restaurar um arquivo, aviso quando o navegador pode apagar os dados, aviso de que "Apagar tudo" com sync apaga em todos os aparelhos, e fila de fotos.

**UX/UI**
- Assistente:
  - Os selecionados ficam em destaque (antes pareciam desativados).
  - No rodapé, Registrar ocupa o espaço principal e Voltar virou só ícone.
  - A classificação completa já vem preenchida.
  - Jogo novo não inventa mais a faixa "2–4" (0 = não informado).
- Carimbo: o novo nível e as conquistas são comemorados, há "Desfazer registro" ali mesmo, e o texto diz "4ª partida de Catan".
- Toast embaixo, acima da barra (vai para o topo quando há janela aberta).
- Contraste AA: muted #5a5e68, texto dourado #9a600c, pêssego a 85% no azul, navegação inativa a 75%. Chips com 40 px e Fechar com 44 px.
- Início: partidas repetidas no mesmo dia viram uma linha (×3, com placar), 2 colunas no PC e horas em número.
- Capas: "visto" com monograma, em 11 tons.
- Página do jogo: marcos em texto ("Próximo marco: 8"), e "recorde" só aparece se houver pontos.
- Heatmap com os meses e a legenda em linha própria.
- Página do jogador com rótulo claro, ações da partida com texto, boas-vindas com "Passaporte de jogos" em destaque, largura máxima no PC e textos da sync sem jargão.

**Ficou para depois:** compactar os tombstones antigos de `del` e migração por versão de schema (hoje o `normalizeState` cobre).
