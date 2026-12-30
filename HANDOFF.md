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

## Turma: várias pessoas (23/12/2026) — SUBSTITUÍDO por "Jogar com amigos" (25/12)
A turma é para grupos pequenos (cerca de 10 pessoas). Cada pessoa tem a própria conta (e-mail e senha) e pode usá-la no celular e no computador.
- **Infra:** Firebase (Auth com e-mail/senha + Firestore). O código fica em `src/cloud/`: `cloud.ts` é leve, e `engine.ts` é carregado só quando a turma é usada (chunk separado de ~190 KB gz). As regras estão em `firestore.rules`.
- **Dados:** `usuarios/{uid}` (+ `privado/estado` com coleção, desejos, categorias e quem a pessoa escondeu) e `grupos/{gid}` com `pessoas`, `partidas` e `fotos`. A partida guarda o jogo pelo NOME, porque cada pessoa tem a própria coleção; jogo desconhecido vira "joguei" (id `g_<slug>`).
- **Pessoas:** cada pessoa da turma tem um `pid`. A da própria conta vira `"me"` no aparelho. Quem não tem o app é uma pessoa sem `uid`. Ao entrar pelo convite (`#/entrar/<gid>`), a pessoa pode assumir o próprio nome, se já foi marcada antes.
- **Duplicada:** se alguém da turma já registrou o mesmo jogo, no mesmo dia e com as mesmas pessoas, o assistente avisa e oferece "Ver a partida".
- **Exclusão:** feita com `apagado: true` (+ `u`), que vale para todos. Com a turma ligada, a sync do GitHub fica desligada.
- **Ativar:** colar o `firebaseConfig` em `src/cloud/config.ts` (`FIREBASE_CONFIG`) e publicar as regras de `firestore.rules`.
- **Testar local:** subir o emulador (`firebase emulators:start --only auth,firestore --project demo-passaporte`, que pede Java 21) e abrir com `?emu=1`.
- **Testado no emulador (Playwright):**
  - O Igor cria a turma e marca Luísa e Pedro sem app. O Igor no PC vê tudo.
  - A Luísa entra pelo convite, assume o nome e recebe a partida; ao tentar registrar a mesma, recebe o aviso.
  - A partida que a Luísa registra aparece para o Igor, e a exclusão do Igor some para a Luísa.
  - O Pedro entra depois e recebe as partidas dele.
  - Quem é de fora da turma recebe 403 em tudo, e um membro não lê o espaço privado do outro.
  - Carga: 10 contas, 15 pessoas e 300 partidas abrem em 0,4 s.

## Cor de cada pessoa (25/12/2026)
- Em Perfil → lápis → "Escolha a sua cor": 10 cores de peças de tabuleiro (`src/lib/theme.ts`). Fica em `Player.color` (só "me" escolhe) e vai para a turma no campo `cor` da pessoa. Sem cor, vale o azul original.
- `applyTheme` troca as variáveis CSS (`--color-navy*`, `--color-accent`, `--color-on`, `--color-tint`, `--color-bar`, `--color-mark`). Texto sobre a cor usa sempre `text-on` ou `text-tint` (escuros no amarelo e no laranja), nunca `text-white`/`text-peach`. Link ou ícone no papel usa `text-accent`.
- Resultado de partida não muda com o tema: a derrota usa `--color-loss`.

## 24 jogos novos no catálogo (25/12/2026)
- Critério: mais vendidos de 5 lojas brasileiras (Amazon Brasil, Caixinha Boardgames, Grow, PaperGames, Estrela), boa nota na Ludopedia, sem jogos infantis. O "É Top!?" entrou a pedido do Igor. Da Estrela não entrou nenhum: eram infantis ou já estavam no app.
- Jogadores e duração vêm da Ludopedia. Capas em `public/capas`, 640x640: 18 são artes quadradas mandadas pelo Igor (25/12); não voltar para caixa com fundo desfocado.
- Para incluir outro: `src/lib/presets.ts` (GAME_CATALOG), `src/lib/covers.ts` (nome e apelidos) e a capa.

## Ícones do app: nome com versão (25/12/2026)
- O celular guarda o ícone pelo endereço do arquivo. Ao trocar a logo, renomear os ícones em `public` (`-v2` → `-v3`) e atualizar `index.html` e `vite.config.ts`; só substituir o arquivo mantém o ícone antigo no celular.

## Conta sempre salva na nuvem (25/12/2026)
- **Por quê:** o login só salvava na nuvem quem estava numa turma. O Igor reinstalou o app e perdeu tudo.
- Toda conta tem um grupo. Sem turma, é um grupo pessoal (`grupos/{gid}` com `pessoal: true`), criado no primeiro login (`openPersonal`). Criar uma turma transforma o grupo pessoal em turma; aceitar convite leva tudo para a turma. As regras do Firestore não mudaram.
- **Nunca enviar sem o servidor confirmar** (`isFresh`): cache vazio não significa conta vazia, e enviar nessa hora apagaria a coleção da conta.
- "Tudo salvo na nuvem" (`savedAt`) só aparece depois de dados e fotos confirmados.
- Outra conta no mesmo aparelho: o passaporte da anterior fica guardado à parte (`conta:<uid>` no IndexedDB) e volta quando ela entrar.
- Refez o passaporte e depois entrou: jogos e amigos de mesmo nome se juntam; nome e foto da conta valem (`adoptLocalGames`).
- O cartão da sincronização pelo GitHub só aparece para quem já a usa.
- Testado no emulador: reinstalar, refazer, dois aparelhos, mudanças sem internet, troca de conta, turma e convite.

## Login com Google no iPhone (25/12/2026)
- O Safari só abre a janela do Google dentro do toque. `prepareLogin` carrega o motor quando a tela de login aparece, e `signInGoogle` chama o popup sem nenhum `await` antes. Não voltar a usar `signInWithRedirect`: no Safari ele falha em silêncio.

## Jogar com amigos: @usuário, marcações e turmas (25/12/2026)
- **Pedido do Igor:** @ exclusivo para marcar qualquer pessoa sem depender de turma, a pessoa escolhe se autoriza, e mais de uma turma.
- **Modelo:** cada passaporte é só da própria conta (`grupos/{gid}` pessoal, `engine.ts`). Marcar = enviar uma CÓPIA da partida (`cloud/social.ts`): `caixa/{uid}/marcacoes/{autor_partida}`. A partida recebida tem o mesmo id, `by` = autor e `origemU` = versão trazida.
- **@:** `nomes/{usuario}` garante que é único; `perfis/{uid}` é o cartão público (@, nome, cor, foto pequena, `marcar`: todos / aprovar / ninguem). O padrão é "todos" (entra direto).
- **Quem manda:** só o autor atualiza ou exclui para todos; quem recebeu pode tirar do próprio passaporte (não volta) e bloquear. "Apagar tudo" não mexe no passaporte dos amigos (`forgetSent`).
- **Player.conta/usuario** liga a pessoa da lista a uma conta. Ligar depois (página do jogador) envia também as partidas antigas.
- **Turmas:** `turmas/{tid}`, várias por pessoa. Partidas com 2+ membros aparecem na lista da turma, sem anotações nem fotos. Convite `#/entrar/<id>`; link de amigo `#/u/<usuario>`.
- **Fotos não vão** na marcação (só o texto da partida).
- `privado/envios` guarda o que já foi enviado. Contas do modelo antigo migram sozinhas (`moveToPersonal`).
- **REGRAS:** depende do `firestore.rules` novo publicado no console do Firebase (este PC não tem acesso). Sem elas, o app salva normalmente e mostra "ainda estão sendo ativados". Mudou o arquivo → pedir ao Igor para publicar.
- **Testado no emulador:** marcar, excluir/desfazer, autorizar/recusar/ninguém/bloquear, partidas antigas, disputa pelo mesmo @, duas turmas, links, migração, 17 tentativas de invasão pelas regras e o app com as regras antigas.

## Carimbos: sistema de criação (25/12/2026)
- **Pedido do Igor:** ele desenha cada carimbo; o processo tem que ser otimizado (moldura 1, 2, 3 + um desenho por conquista), com temas, níveis e raridade.
- **Montagem:** moldura = nível, desenho = conquista, cor = tema, acabamento = raridade (dificuldade + nível; lendário tem moldura dourada). Nome e data são texto do app. `src/ui/Carimbo.tsx`.
- **Lista única:** `src/lib/carimbos.ts` (`TEMAS`, `FAMILIAS`). Nova conquista = uma linha; o `id` é o nome do arquivo do desenho. 35 conquistas (27 com três níveis + 8 únicas) = 89 carimbos com 39 artes.
- **Artes:** `..\Carimbos` (`1 Molduras`, `2 Desenhos\<tema>`, `Modelos`, `LISTA.txt` com o que falta). `npm run carimbos` confere, converte e gera `public/carimbos` e `src/lib/carimbosArte.ts`; depois é commit + push. Sem arte, aparece o provisório (ícone + moldura SVG).
- **Variações opcionais:** `aventureiro-3.png` (desenho só daquele nível), `moldura-gloria-3.png` (moldura só daquele tema), sufixo `-cor` (mantém as cores do arquivo).
- **Concepts:** `Carimbos\3 Concepts` tem um esboço SVG + PNG de cada arte. O app usa o concept até existir arte final em `1 Molduras`/`2 Desenhos` (marcado `concept: true` em `carimbosArte.ts`). Ideias e referências em `src/lib/carimbosConcepts.ts`.
- **Ateliê** (`#/atelie`, sem botão no app): todos os carimbos montados, o que falta e teste de um PNG nas molduras, sem publicar. Cada ficha traz o que é, como ganhar (níveis) e a ideia do concept; textos em `SIGNIFICADO`, em `carimbosConcepts.ts` (conquista nova = acrescentar lá também).
- As conquistas são calculadas das partidas, não salvas: mudar metas não exige migração. "Colecionador" não conta jogos vendidos nem só jogados.

## @ obrigatório e página Contas (28/12/2026)
- Conta sem @ cai no `UsuarioGate` (Conta.tsx): tela cheia, só sai criando o @ ou saindo da conta. O campo avisa na hora se o @ está livre (`usuarioLivre` em social.ts). Trocar pode, ficar sem não (regras já impediam apagar perfil/nome).
- Admin: `#/admin` (Admin.tsx) lista todas as contas (perfis + usuarios), inclusive as sem @, com e-mail e código. Quem é admin: `ADMIN_HASHES` em cloud/config.ts **e** `isAdmin()` em firestore.rules, os dois com o SHA-256 do e-mail em minúsculas (o e-mail não fica no repositório público). A regra exige e-mail verificado; o Google já vem verificado. Link aparece no Perfil e na barra lateral só para o admin.
- Testado no emulador (scratchpad nick.py): 24 checagens ok. Depois de mexer nas regras, publicar no console do Firebase.
- O @ aparece pequeno ao lado do nome no Início e no Perfil; trocar o @ fica no Perfil (linha "Meu @usuário" ou tocando no @), numa folha com o `UsuarioCard startEdit`.

## Tags NFC nos jogos (30/12/2026)
- Tag = link `https://igor-barreira.github.io/passaporte-jogos/#/nfc/<jogo>` (nome do jogo sem acento, com hífen: `gameSlug` em lib/nfc.ts). Abrir o link guarda o pedido por 10 min, volta para `#/` e abre o registro de partida com o jogo (espera até 8 s a coleção chegar da nuvem; se o jogo está só no catálogo, entra na coleção; se não existe, avisa).
- Página `#/nfc` (Configurações > Tags NFC dos jogos): link de cada jogo com Copiar, Testar e, no Chrome do Android, Gravar direto (Web NFC). No iPhone o Igor grava com o app NFC Tool (Write NFC > Add New > Web Link).
- Renomear o jogo muda o link: a tag antiga deixa de achar o jogo.
- iPhone: a tag sempre abre no Safari (a Apple não deixa link abrir app da tela de início nem trocar o aviso do sistema). O Safari logado grava `usuarios/{uid}/privado/nfc` {k,t} e mostra "Abra o Passaporte" (`NfcHandoff`); o app instalado (standalone) escuta esse doc, apaga e abre o registro (vale 3 min). Botão "Registrar aqui no Safari" faz no próprio Safari. Sem regra nova (usuarios/{uid}/** já é da conta).
