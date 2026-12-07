# Impressão da grade do simulador — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para o acompanhamento.

**Objetivo:** imprimir (ou salvar em PDF) a grade do Simulador de Preço. Sem nada marcado, sai a página da tela; com linhas marcadas (de qualquer página), saem só elas.

**Arquitetura:**
- **A seleção da grade vira uma só para os dois usos.** Cada linha marcada guarda tudo o que a linha precisa para se desenhar de novo (`LinhaMarcada`). O carrinho lê o `pedido` dela; a folha lê o resto.
- **Imprimir as marcadas** troca, por um instante, as linhas da MESMA `TabelaSimulador` pelas marcadas (`flushSync`), chama `window.print()` e volta. Por ser a mesma instância, a folha sai com as colunas escondidas e os grupos encolhidos da tela.
- **A folha e a fonte** vêm do `useEscalaDeImpressao` da DRE. As regras `@media print` da `.tabela-rolagem`, que já existem, valem para a grade.

**Tecnologia:** Next 16, React 19 (`flushSync` de `react-dom`) e Tailwind 4. Nenhuma biblioteca nova.

**Spec:** `docs/superpowers/specs/2026-12-07-simulador-impressao-da-grade-design.md`

## Restrições globais

- Nada no navegador: a seleção vive no estado React da página (regra do Dev). Nada de `localStorage`.
- Todo efeito visual existe nos dois temas. O papel sai sempre no tema claro: o `TemaProvider` já força isso no `beforeprint`.
- Nunca commitar (regra do Gabriel). Os passos de "commit" deste plano viram: **rodar a suíte e registrar no `CALCULADORA_RTC.md`**.
- Nenhuma biblioteca nova. O PDF é o `window.print()`, como na DRE.
- **Arquivos CRLF:** editar com Edit/Write. Não rodar Prettier.
- **Checagem do front:** em `client-new-kpi`, rodar `npx tsc --noEmit -p .` e `npx eslint <arquivos>`.
- **Testes:** na raiz do repositório, `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/spNN_*.mjs`.
- **Textos fixados pela spec:**
  - menu: "Imprime as N linhas marcadas", "Imprime a linha marcada" e "Imprime esta página (N linhas)";
  - rodapé: "N linhas marcadas", "Desmarcar" e "Imprimir marcadas".

## Foco da revisão

1. **Linha marcada noutra página:** sai com os números da última vez que foi vista. A Reforma não pode sair "—" porque as alíquotas daquela página já não estão carregadas (o contexto vai junto na `LinhaMarcada`; teste no sp41).
2. **Modo Compra:** o carrinho tem de continuar igual. Com o `pedido` nulo, a linha sai da seleção sozinha, e a soma do rodapé usa só os `pedido` (o sp39 continua verde, e o sp41 cobre `pedidosDaSelecao`).
3. **Ctrl+P sem o botão:** sai a página da tela, nunca uma tabela vazia. A troca pelas marcadas só acontece pelo botão (conferido no navegador, Tarefa 4).
4. **Ordem das marcadas na folha:** produtos novos primeiro, depois a ordem da consulta, página a página (teste no sp41).
5. **Depois de imprimir:** a grade volta para a página da tela, e a seleção continua marcada (conferido no navegador, Tarefa 4).

---

### Tarefa 1: a linha marcada e a regra do que imprimir (lógica pura)

**Arquivos:**
- Criar: `client-new-kpi/lib/linhaMarcada.ts`
- Modificar: `client-new-kpi/lib/selecaoDoCarrinho.ts` (tipos genéricos, sem mudar o comportamento)
- Modificar: `client-new-kpi/lib/edicaoDaCompra.ts`, que recebe o `TravasDaCompra`; o `TabelaSimulador.tsx` o reexporta para os imports de hoje
- Teste: `docs/rotinas/simulador-preco/validacao/sp41_impressao_da_grade.mjs`

**Interfaces:**
- **Produz,** em `lib/linhaMarcada.ts`:
  ```ts
  export type ParaQue = "carrinho" | "impressao";
  export interface LinhaMarcada {
    chave: string;
    ordem: number;            // ver ordemDaLinha
    novo: boolean;
    produto: ProdutoSimulado;
    ajuste: AjusteDaLinha | undefined;
    campos: CamposDaReforma | undefined;
    contexto: ContextoReforma;
    travas: TravasDaCompra | undefined;
    pedido: PedidoDaLinha | null; // só no carrinho; na impressão, sempre null
  }
  export function ordemDaLinha(pagina: number, indice: number, novo: boolean): number;
  export function linhaMarcada(e: Omit<LinhaMarcada, "pedido">, paraQue: ParaQue): LinhaMarcada | null;
  export function linhasParaImprimir(sel: ReadonlyMap<string, LinhaMarcada>): { novos: LinhaMarcada[]; consulta: LinhaMarcada[] };
  export function pedidosDaSelecao(sel: ReadonlyMap<string, LinhaMarcada>): PedidoDaLinha[];
  export function textoDoQueImprime(marcadas: number, linhasNaPagina: number): string;
  ```
- **Produz,** em `lib/selecaoDoCarrinho.ts`:
  - `Selecao<V extends { chave: string }> = ReadonlyMap<string, V>`;
  - `marcarLinha`, `atualizarLinha` e `marcarPagina` passam a ser genéricas em `V`;
  - `SelecaoDoCarrinho` continua como alias de `Selecao<PedidoDaLinha>`.

- [ ] **Passo 1: escrever o sp41, que tem de falhar**

  Use o mesmo `ok()` do sp39. Os objetos de produto, ajuste e contexto são de mentira, só com o que cada função lê. Para `linhaMarcada(…, "carrinho")`, reaproveite um produto calculável dos testes que já existem (o sp34 tem um).
  ```js
  // ordem: novos antes, e a consulta pela página e pelo índice
  ok(ordemDaLinha(1, 0, true) < ordemDaLinha(1, 0, false), "produto novo vem antes da consulta");
  ok(ordemDaLinha(1, 99, false) < ordemDaLinha(2, 0, false), "página 1 antes da 2");
  ok(ordemDaLinha(3, 5, false) < ordemDaLinha(3, 6, false), "na mesma página, pela linha");
  // impressão: toda linha entra, sem pedido
  const imp = linhaMarcada({ ...semPedido }, "impressao");
  ok(imp !== null && imp.pedido === null, "na impressão, linha sem qtd. negociada também entra");
  ok(linhaMarcada({ ...semPedido }, "carrinho") === null, "no carrinho, linha sem pedido não entra");
  const car = linhaMarcada({ ...comPedido }, "carrinho");
  ok(car !== null && car.pedido !== null && car.pedido.chave === comPedido.chave, "no carrinho, leva o pedido");
  ok(car.contexto === comPedido.contexto, "guarda o contexto da Reforma (alíquotas da página onde foi vista)");
  // ordem e separação na folha
  const sel = new Map([[x3.chave, x3], [n1.chave, n1], [x1.chave, x1]]); // x3: pág 2; x1: pág 1; n1: novo
  const f = linhasParaImprimir(sel);
  ok(f.novos.map(l => l.chave).join() === "n1", "novos à parte");
  ok(f.consulta.map(l => l.chave).join() === "x1,x3", "consulta na ordem da grade, não na da marcação");
  // o carrinho lê só os pedidos
  ok(pedidosDaSelecao(new Map([[imp.chave, imp], [car.chave, car]])).length === 1, "pedidos: só os não nulos");
  // o texto do menu
  ok(textoDoQueImprime(0, 50) === "Imprime esta página (50 linhas)", "sem marcadas: a página");
  ok(textoDoQueImprime(0, 1) === "Imprime esta página (1 linha)", "página de uma linha");
  ok(textoDoQueImprime(1, 50) === "Imprime a linha marcada", "uma marcada");
  ok(textoDoQueImprime(12, 50) === "Imprime as 12 linhas marcadas", "várias marcadas");
  ```

- [ ] **Passo 2: rodar o sp41**

  Esperado: falha, com `Cannot find module …/lib/linhaMarcada.ts`.

- [ ] **Passo 3: implementar o `lib/linhaMarcada.ts` e os genéricos**

  - **`ordemDaLinha`:** novo → `indice`; consulta → `1_000_000 + pagina * 100_000 + indice`. A página conta produtos, então pode ter mais de 100 linhas.
  - **`linhaMarcada`:**
    - no carrinho, um novo nunca entra (`null`);
    - no carrinho, `pedido = pedidoDaLinha({ chave, produto, ajuste, campos, contexto })`, e o pedido nulo devolve `null`;
    - na impressão, `pedido: null`.
  - **`linhasParaImprimir`:** separa por `novo` e ordena por `ordem`.
  - **Mover o `TravasDaCompra`** para `lib/edicaoDaCompra.ts`, e reexportar pelo `TabelaSimulador.tsx`.

- [ ] **Passo 4: rodar o sp41 e o sp39**

  Esperado: os dois verdes. O sp39 não muda.

- [ ] **Passo 5: rodar o `tsc` e a suíte inteira**

  A suíte: sp8, 12, 13, 15, 17, 18, 21, 23, 24, 25, 28–35 e 38–41. Esperado: tudo verde, e o `tsc` sem erro.

---

### Tarefa 2: a seleção da grade em Linha<LinhaMarcada>, nos dois modos

**Arquivos:**
- Modificar: `client-new-kpi/components/simulador-preco/TabelaSimulador.tsx`:
  - o `SelecaoNaGrade`;
  - o `MarcarTodos`;
  - a `Linha` (o checkbox e o `pedido` → `marcada`);
  - os props novos.
- Modificar: `client-new-kpi/app/simulador-preco/page.tsx`:
  - o estado `selecao`;
  - o `selecaoNaGrade` nos dois modos;
  - os itens do carrinho saem de `pedidosDaSelecao`.

**Interfaces:**
- **Consome:** tudo o que a Tarefa 1 produz.
- **Produz:**
  - `SelecaoNaGrade`:
    ```ts
    {
      paraQue: ParaQue;
      marcadas: ReadonlySet<string>;
      onSelecionar(chave, v: LinhaMarcada | null);
      onAtualizar(chave, v: LinhaMarcada | null);
      onMarcarPagina(vs: LinhaMarcada[], marcar: boolean);
    }
    ```
  - Props novos da `TabelaSimulador`:
    - `pagina: number`, para a `ordem`;
    - `reformaPorChave?: Readonly<Record<string, ContextoReforma>>`, que vence o `reformaPorFilial` (é o que a Tarefa 4 usa).

- [ ] **Passo 1: a `Linha` monta a `LinhaMarcada`**

  - O `useMemo` do `pedido` vira `marcada = linhaMarcada({...}, selecao.paraQue)`, com:
    - `ordem = ordemDaLinha(pagina, i, novo)`;
    - o contexto da linha;
    - as travas da linha.
  - O checkbox aparece quando `onSelecionar && marcada !== null`. Os produtos novos recebem o checkbox também, porque no modo Simulação toda linha pode ser marcada.
  - O efeito de atualizar passa a `marcada`.
  - **O `memo` da linha:** passe `pagina` e o índice como props numéricos, nunca objetos novos a cada render.

- [ ] **Passo 2: os textos por modo**

  | Onde | Carrinho | Impressão |
  |---|---|---|
  | Título da coluna | "Adicionar / ao carrinho" (de hoje) | "Marcar para / imprimir" |
  | Dica do "marcar todos" | a de hoje | "Clique aqui para marcar todos para imprimir" / "Clique aqui para desmarcar todos" |
  | Dica do checkbox da linha | a de hoje | "Marcar para imprimir (Exportar ▸ Imprimir, ou Imprimir marcadas no rodapé)" |
  | `aria-label` da linha | o de hoje | `Marcar o produto ${codProd} para imprimir` |

  O `MarcarTodos` monta as `LinhaMarcada` da página com a mesma `linhaMarcada`. Na impressão, ele inclui os produtos novos.

- [ ] **Passo 3: a página**

  - `selecao: Selecao<LinhaMarcada>`.
  - O `selecaoNaGrade` existe nos dois modos:
    - em Compra, com `paraQue: "carrinho"` e só com o `carrinhoPronto`, como hoje;
    - em Simulação, com `paraQue: "impressao"`.
  - `itensDaSelecao` lê `pedidosDaSelecao(selecao)`.
  - O `trocarModo` já zera a seleção, e isso não muda.
  - Passar `pagina={pagina}` à tabela.

- [ ] **Passo 4: checar**

  - Rodar o `tsc` e o `eslint` nos dois arquivos, mais a suíte. Esperado: limpo e verde.
  - Rodar o sp39 e o sp41. Esperado: verdes.

---

### Tarefa 3: o rodapé da impressão e o menu Exportar

**Arquivos:**
- Modificar: `client-new-kpi/components/dre-gerencial/MenuExportar.tsx`. O `onExcel` passa a ser opcional: **ausente (`undefined`) não mostra o item**, e `null` continua o item desabilitado. A DRE não muda.
- Modificar: `client-new-kpi/components/simulador-preco/RodapeDaSelecao.tsx`, que exporta o `RodapeDaImpressao`.
- Modificar: `client-new-kpi/components/simulador-preco/BarraDeAcoes.tsx`. O `AcoesDaSimulacao` ganha `exportar?: React.ReactNode`, posto antes do botão de tela cheia.
- Modificar: `client-new-kpi/app/simulador-preco/page.tsx`.

**Interfaces:**
- **Consome:** `textoDoQueImprime` (Tarefa 1) e a seleção (Tarefa 2).
- **Produz:**
  - `RodapeDaImpressao({ linhas: number; onDesmarcar: () => void; onImprimir: () => void })`;
  - a função `imprimir()` da página, que a Tarefa 4 completa.

- [ ] **Passo 1: o `RodapeDaImpressao`**

  - Mostra "N linhas marcadas" (ou "1 linha marcada"), [Desmarcar] e [🖨 Imprimir marcadas].
  - O visual é o mesmo do rodapé do carrinho, com as mesmas classes: borda e fundo `--primary` quando há marcadas.
  - Sem marcadas, mostra só a instrução: "Marque as linhas na coluna “Marcar para imprimir” para imprimir só elas. Sem marcar, Exportar ▸ Imprimir sai com esta página."
  - O rodapé não some (para a grade não pular), e ele mesmo é `nao-imprime`.
  - Só no modo Simulação, com consulta.

- [ ] **Passo 2: o menu Exportar na barra do resultado**

  - `<MenuExportar onImprimir={imprimir} avisoDaImpressao={textoDoQueImprime(selecao.size, linhasNaPagina)} />`, só com `temConsulta`, nos dois modos.
  - `linhasNaPagina` = `linhas.length + novos.length`.
  - `CabecalhoDoResultado`, filtros, avisos e faixa da calculadora ficam `nao-imprime`.

- [ ] **Passo 3: checar**

  Rodar o `tsc` e o `eslint`, mais a suíte. Esperado: limpo e verde.

---

### Tarefa 4: a folha — trocar pelas marcadas, cabeçalho e CSS de papel

**Arquivos:**
- Criar: `client-new-kpi/components/simulador-preco/CabecalhoDaFolha.tsx`
- Modificar: `client-new-kpi/app/simulador-preco/page.tsx`:
  - o estado `imprimindoMarcadas`;
  - o `imprimir()`;
  - `FolhaDaImpressao` e `useEscalaDeImpressao`;
  - as props trocadas da tabela.
- Modificar: `client-new-kpi/components/simulador-preco/TabelaSimulador.tsx`. Recebe as classes de papel:
  - `col-selecao` na th e na td da coluna do checkbox;
  - `nao-imprime` nos controles que não são valor (botões ⋯, redefinir, setas de grupo, `SeletorDeColunas`, `BotaoTodosOsGrupos`).
- Modificar: `client-new-kpi/app/globals.css`, que recebe um bloco `@media print` da grade no fim do arquivo.

**Interfaces:**
- **Consome:**
  - da Tarefa 1, `linhasParaImprimir`;
  - da Tarefa 2, o `reformaPorChave`;
  - da Tarefa 3, o `imprimir`;
  - da DRE: `useEscalaDeImpressao(alvo, pronto)` (hooks/useEscalaDeImpressao.ts) e `FolhaDaImpressao({ folha })` (components/dre-gerencial/impressao.tsx). A folha inicial é a segura, `"a3-deitada"`.
- **Produz:** `CabecalhoDaFolha({ linhas: string[] })`: um `<header className="so-no-papel">` com "Simulador de Preço" em negrito e uma linha por item.

- [ ] **Passo 1: o `imprimir()`**

  ```ts
  const imprimir = () => {
    if (selecao.size === 0) return window.print();
    flushSync(() => setImprimindoMarcadas(true));
    window.print();               // bloqueia até o diálogo fechar
    setImprimindoMarcadas(false);
  };
  ```

  Com `imprimindoMarcadas`, a tabela recebe:
  - `linhas` = `consulta` de `linhasParaImprimir(selecao)`;
  - `novos` = `novos` de `linhasParaImprimir(selecao)`;
  - `ajustes`, `camposReforma`, `travasDaCompra` e `reformaPorChave` montados das marcadas;
  - `carregando={false}`.

  A `key` da tabela NÃO muda. É ela que mantém as colunas escondidas e os grupos encolhidos.

- [ ] **Passo 2: o cabeçalho da folha**

  As linhas, nesta ordem:
  1. filial ou filiais (nome e código, de `regioesDaConsulta`) e região;
  2. `Cenário: ${definicaoDoCenario.rotulo}`;
  3. fornecedores (os códigos do `aplicado.fornecedores`);
  4. os filtros ligados — busca, classes, "só simulados", "com fora de linha" —, só os que estiverem ligados;
  5. o escopo: `Página ${pagina} de ${totalPaginas} da consulta` ou `${n} linhas marcadas`;
  6. `Impresso em ${data e hora} por ${usuario.nome} (${matricula})`.

  O cabeçalho fica na seção do resultado, acima da tabela, com a ref `alvo` do `useEscalaDeImpressao` nessa seção e `pronto = temConsulta`.

- [ ] **Passo 3: o CSS de papel**

  No fim do `globals.css`, um bloco comentado com o porquê de cada regra:
  - `.tabela-simulador .col-selecao { display: none !important }`;
  - os campos de edição (`input` e `select` dentro de `.tabela-simulador`) sem borda, sem fundo, sem `appearance` e com a cor do texto: sai só o valor;
  - `.tabela-rolagem .col-gross-reforma` (th e td):
    - `background: none !important`;
    - `color: #000 !important`;
    - `font-weight: 700`;
    - `box-shadow: inset 2px 0 0 #047857, inset -2px 0 0 #047857 !important` — o "texto preto em negrito e borda verde" da spec;
  - a tela de espera e o esmaecido (`aria-busy`) não vão ao papel.

- [ ] **Passo 4: checar**

  - Rodar o `tsc` e o `eslint`, mais a suíte. Esperado: limpo e verde.

- [ ] **Passo 5: conferir no navegador**

  Precisa do Gabriel logado na aba. Sem login, só a medida do CSS no `/login`, como antes. Por `javascript_tool`, com `matchMedia`/emulação de `print` (ou `window.onbeforeprint` disparado à mão), conferir:
  1. sem marcadas, a folha tem as linhas da página;
  2. com 2 marcadas de páginas diferentes, a tabela troca por elas durante a impressão e volta depois;
  3. a coluna do checkbox some;
  4. o GROSS sai preto com a borda verde;
  5. o `@page` reescrito (o `#folha-da-impressao`) tem medida em mm.

---

### Tarefa 5: documentação

**Arquivos:**
- Modificar: `docs/rotinas/simulador-preco/CALCULADORA_RTC.md`, que recebe a seção "Impressão da grade (07/12/2026)". Ela leva:
  - o que sai em cada caso;
  - a seleção única com `LinhaMarcada`;
  - o porquê do `flushSync` em vez de nova aba;
  - o Ctrl+P, que imprime a página;
  - a coluna GROSS no papel;
  - o sp41.
- Modificar: o cabeçalho do `sp39`, que ganha uma nota de que a seleção agora é genérica.

- [ ] **Passo 1: escrever a seção, e rodar a suíte uma última vez**

  Esperado: tudo verde. Depois, entregar ao Gabriel a mensagem de commit sugerida, sem commitar.
