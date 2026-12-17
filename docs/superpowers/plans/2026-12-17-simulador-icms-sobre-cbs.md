# ICMS sobre a CBS (flag da lei) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a flag "ICMS sobre a CBS (lei MG)" nos filtros, ligada por padrão. Com ela valendo, o
preço novo da Reforma sai pelo modo 2 do memorial. Desligada, sai idêntico ao de hoje.

**Architecture:** a conta continua em `lib/precoReforma.ts`. A saída ganha Φ (CBS efetiva quando
a flag vale; senão 0), e com Φ = 0 a conta nova é algebricamente a de hoje. A flag mora na loja do
`useCenariosReforma`, só em memória. Ela entra no `ContextoReforma`, e o `reformaDaLinha` decide se
ela vale no cenário. Quadro, cascata, carrinho, termo e relatório leem os campos novos do
`ResultadoReforma`, sem refazer conta.

**Tech Stack:** Next.js 16 / React 19 / TypeScript strict. Testes em `.mjs` com node
`--experimental-strip-types`. Só front: nenhuma mudança na API nem no banco.

**Spec:** `docs/superpowers/specs/2026-12-17-simulador-icms-sobre-cbs-design.md`

## Global Constraints

- **Testes:** `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/<arquivo>`.
- **Arquivo novo de testes:** `docs/rotinas/simulador-preco/validacao/sp71_icms_sobre_cbs.mjs`.
  - Usa o estilo do sp21: `eq(obtido, esperado, descricao)`, contadores, e sai com código 1 se houver falha.
  - O sp70 fica reservado ao plano do prazo por filial.
- **Rótulo da caixinha:** `ICMS sobre a CBS (lei MG)`.
- **Dica, com a flag valendo:** `Lei MG a partir de 2027: a CBS entra na base do ICMS e do ST. Desmarque para calcular sem o ICMS sobre a CBS (como se o PLP 16/2025 fosse aprovado).`
- **Dica, com a caixinha desabilitada:** `Não vale neste cenário: a lei MG começa em 2027, e sem ICMS no cenário não há ICMS sobre a CBS.`
- **Textos no papel:** `Com ICMS sobre a CBS (lei MG)` e `Sem ICMS sobre a CBS`.
- **Casas:** CBS e IBS em 4 (`CASAS_CBS_IBS`), preço novo em 6 (`CASAS_DO_CALCULO`). A conta do
  meio fica em `Fracao` exata, sem arredondar.
- **Flag_IBS = 0:** Φ é só a CBS efetiva, em fração (10,4% → 0,104).
- **Onde a flag vale:** `cenario !== "2026" && parametros.fatorIcmsSt > 0`.
- **Telas:** nos dois temas, e o quadro do produto sem rolagem.
- **Commits:** o Gabriel commita. Em cada ponto de commit, o executor para e avisa.

## Review Focus

- **2033 com o fator ICMS/ST editado para > 0:** a flag passa a valer. A caixinha habilita sozinha,
  porque segue `icmsSobreCbsVale`.
- **CST que não tributa a saída (400, 410…):** não há CBS na nota, então não há CBS para entrar na
  base do ICMS. Por isso Φ = 0, e o preço fica igual ao da flag desligada. O teste "CST 410 com a
  flag" pina isso. É decisão do plano, a confirmar com o Gabriel. Se estiver errada, o ICMS e o ST
  desses produtos saem menores do que a lei pede.
- **Item antigo no carrinho, sem `icmsSobreCbs`:** é lido como `false`. A chave do termo continua
  a mesma, e as condições do termo não se perdem.
- **Itens com e sem a flag do mesmo fornecedor/filial/região/cenário:** caem em termos separados.
- **Verba que passa do custo** (piso de R$ 0,01) **com a flag:** a conta segue pelo modo 2 a partir
  do piso, sem erro.

---

### Task 1: A conta (modo 2 com Φ)

**Files:**
- Modify: `client-new-kpi/lib/precoReforma.ts`
- Modify: `client-new-kpi/lib/cenariosReforma.ts`
- Test: `docs/rotinas/simulador-preco/validacao/sp71_icms_sobre_cbs.mjs` (novo)

**Interfaces:**
- Produces, em `cenariosReforma.ts`:
  - `icmsSobreCbsVale(cenario: IdCenario, p: ParametrosDoCenario): boolean`.
- Produces, em `precoReforma.ts`:
  - `EntradaReforma.icmsSobreCbs: boolean`: a flag JÁ resolvida, ou seja, já diz se vale no cenário.
  - `TEXTO_ICMS_SOBRE_CBS: { com: string; sem: string }`, com os textos do papel.
  - `ResultadoReforma` ganha estes campos:
    - `icmsSobreCbs: boolean`;
    - `denominador: number`, o D, com 10 casas;
    - `margemBase: number | null`;
    - `ajusteMg: number | null`;
    - `baseIcms: number | null`;
    - `icmsSaida: number | null`;
    - `pisCofinsSaida: number | null`;
    - `stAjustado: number | null`.
  - Com preço, `precoBase` passa a ser o **vProd** e `baseSaida` o **AK**. Com Φ = 0, os dois são
    iguais aos de hoje.

- [ ] **Step 1: Escrever os testes que falham, no sp71, seção 1**
  - **`icmsSobreCbsVale`:**
    - `("2026", C2027)` → `false`;
    - `("2027", C2027)` → `true`;
    - `("2033", {…, fatorIcmsSt: 0})` → `false`;
    - `("2033", {…, fatorIcmsSt: 0.5})` → `true`;
    - `("personalizado", padrão)` → `true`.
  - **Caso 64595 do memorial:** monte uma entrada com o custo líquido de 13,548751. Use preço
    13,548751, sem crédito de ICMS, PIS ou COFINS, CBS de entrada zero (alíquota com
    `reducao: 100` só na entrada não existe, então use `simplesNacional: "S"` com
    `creditoSimples: 0`), sem verba, margem 21,5, ICMS de saída 12, ST 4,895854, cenário
    `{ cbs: 10.4, ibsUf: 0.05, ibsMun: 0.05, pisCofinsAtivo: false, fatorIcmsSt: 1 }`, alíquota
    com redução 0 e `icmsSobreCbs: true`. Confira, arredondando a 4 casas:
    - `custoLiquido` → 13,5488;
    - `baseSaida` → 18,0018;
    - `cbs` → 1,8722;
    - `ibs` → 0,0180;
    - `baseIcms` → 22,5841;
    - `icmsSaida` → 2,7101;
    - `precoBase` (vProd) → 20,7119;
    - `stAjustado` → 5,4050;
    - `precoNovo` → 28,0071.
    - A margem sobre o vProd, `(baseSaida − custoLiquido) ÷ precoBase`, a 4 casas → 0,2150.
  - **A mesma entrada com `icmsSobreCbs: false`:**
    - `baseSaida` → 17,9292;
    - `precoBase` → 20,3741;
    - `stAjustado` → 4,8959;
    - `ajusteMg` → 0.
  - **D ≤ 0 só com a flag:** margem 87,9 e ICMS 12.
    - Flag `false`: tem preço (`semPrecoPor === null`).
    - Flag `true`: `precoNovo === null` e `semPrecoPor === "indice"`.
  - **CST 410 com a flag:** `cbs` 0, e `precoNovo` igual ao da mesma entrada com a flag `false`
    (Φ = 0, conforme o Review Focus).
  - **Verba que passa do custo, com a flag:** `verbaPassaDoCusto === true` e `precoNovo !== null`.

- [ ] **Step 2: Rodar e ver falhar**
  - Run: `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp71_icms_sobre_cbs.mjs`
  - Expected: falha de import (`icmsSobreCbsVale` não existe).

- [ ] **Step 3: Implementar `icmsSobreCbsVale` e a saída nova em `calcularReforma`**
  - A ordem segue a spec, seção "A conta".
  - Φ = `aliqCbs` quando `e.icmsSobreCbs && cst.tributaSaida`; senão 0.
  - Tudo em `Fracao`:
    - I = 1 − M ÷ (1 − T);
    - D = 1 − (M ÷ (1 − T)) × (1 + T × Φ);
    - AK = AD ÷ D;
    - margemBase = AD ÷ I − AD;
    - ajusteMg = AD ÷ D − AD ÷ I;
    - baseIcms = AK × (1 + Φ) ÷ (1 − T);
    - icmsSaida = baseIcms × ICMS% × fator;
    - pisCofinsSaida = baseIcms × (PIS + COFINS)% × ativo;
    - vProd = AK + icmsSaida + pisCofinsSaida;
    - stAjustado = ST × fator × (1 + Φ);
    - preço = vProd + CBS + IBS + stAjustado.
  - **Sem preço:** quando `indice ≤ 0`, `D ≤ 0` ou custo líquido ≤ 0, com os motivos de hoje.
  - **Os passos novos** são exibidos com `exibir()`. Sem preço, os campos novos vêm nulos. O
    `denominador` existe sempre que há alíquota.

- [ ] **Step 4: Rodar o sp71 e o sp21**
  - Run: o sp71, e depois o mesmo comando com `sp21_preco_reforma.mjs`.
  - Expected: sp71 com 0 falhas. O sp21 com o mesmo total de antes e 0 falhas. É o D6: o
    `entrada()` do sp21 não passa `icmsSobreCbs`, então o valor é `undefined`, que conta como
    desligado.

- [ ] **Step 5: Ponto de commit** (o Gabriel commita)

### Task 2: A flag na loja, no contexto e nos filtros

**Files:**
- Modify: `client-new-kpi/hooks/useCenariosReforma.ts`
- Modify: `client-new-kpi/lib/reformaDaLinha.ts`
- Modify: `client-new-kpi/app/simulador-preco/page.tsx` (os três `ContextoReforma`: `reformaPorFilial`, `contextoReforma`, o do relatório)
- Modify: `client-new-kpi/hooks/useAlteracaoDoPrePedido.ts` (o `ContextoReforma` da linha 123)
- Modify: `client-new-kpi/components/simulador-preco/FiltrosSimulador.tsx`
- Test: `sp71`, seção 2

**Interfaces:**
- Consumes: `icmsSobreCbsVale` e `EntradaReforma.icmsSobreCbs` (Task 1).
- Produces:
  - `ContextoReforma.icmsSobreCbs: boolean`: a escolha do comprador, ainda não resolvida.
  - `CenariosReforma.icmsSobreCbs: boolean` e `CenariosReforma.escolherIcmsSobreCbs: (v: boolean) => void`.
  - `Estado.icmsSobreCbs`: começa em `true` e **não** entra em `gravar()`.
  - `FiltrosSimulador` recebe as props `icmsSobreCbs: boolean`, `icmsSobreCbsVale: boolean` e
    `onIcmsSobreCbs: (v: boolean) => void`.

- [ ] **Step 1: Testes que falham (sp71, seção 2), pelo `reformaDaLinha`**
  - Use um produto com NCM/CST/classe, uma alíquota CALCULADO e a entrada do caso 64595 em forma
    de linha.
  - `ctx.icmsSobreCbs: true` com cenário "2027" → o `resultado.icmsSobreCbs === true`, e o
    `precoNovo` é maior que o do mesmo ctx com `false`.
  - Cenário "2026", com `true` ou `false` → `precoNovo` igual e `resultado.icmsSobreCbs === false`.
  - Cenário "2033" (fator 0) → igual com `true` e com `false`.
- [ ] **Step 2: Rodar e ver falhar.** Expected: `resultado.icmsSobreCbs` vem `undefined`.
- [ ] **Step 3: Implementar**
  - **`reformaDaLinha`:** passa `icmsSobreCbs: ctx.icmsSobreCbs && icmsSobreCbsVale(ctx.cenario, parametros)`.
  - **Loja:** campo e setter novos. A flag fica fora de `mudar()` e de `gravar()`.
  - **Contextos:** os quatro passam `cenarios.icmsSobreCbs` e entram nas dependências dos `useMemo`.
  - **Filtros:** a caixinha vai logo abaixo do seletor do cenário, na mesma coluna. Use o padrão
    de checkbox que os filtros já usam, se houver (o `FiltroForaDeLinha`), com os textos e as
    dicas das Global Constraints. Quando `icmsSobreCbsVale` é `false`, ela fica `disabled`, e a
    marca continua como está.
- [ ] **Step 4: Rodar o sp71, o sp21 e o tsc**
  - Run: o sp71; depois o sp21; depois `cd client-new-kpi && npx tsc --noEmit`.
  - Expected: 0 falhas e 0 erros.
- [ ] **Step 5: Ver na tela.** O executor não sobe a API: pede ao Gabriel para abrir o simulador e
  conferir três coisas:
  - a caixinha vem marcada;
  - no 2027, o preço novo muda ao desmarcar;
  - no 2026, a caixinha fica desabilitada.
- [ ] **Step 6: Ponto de commit** (o Gabriel commita)

### Task 3: Quadro do produto e cascata

**Files:**
- Modify: `client-new-kpi/components/simulador-preco/MemoriaReforma.tsx` (a categoria "Saída" e a linha do ST)
- Modify: `client-new-kpi/lib/cascataDoPreco.ts` (as etapas "Formação" e "Por fora")
- Test: `docs/rotinas/simulador-preco/validacao/sp29_cascata_do_preco.mjs` (casos novos)

**Interfaces:**
- Consumes: os campos novos do `ResultadoReforma` (Task 1). Nenhuma conta é refeita: os valores
  vêm do resultado.

- [ ] **Step 1: Testes que falham, no sp29**
  - **Com `resultado.icmsSobreCbs === true`**, os ids da etapa "formacao", em ordem, são
    `["margemBase", "ajusteMg", "baseSaida", "icmsSaida", "precoBase"]`. Com PIS/COFINS ativo, entra
    `"pisCofinsSaida"` antes do `"precoBase"`.
  - **Os valores das linhas**, nessa ordem, são os campos de mesmo nome do resultado. A linha
    `baseSaida` vale o `resultado.baseSaida`.
  - **CBS e IBS** têm base `resultado.baseSaida` e uma taxa só, a alíquota, sem a taxa "sem os
    tributos".
  - **A linha "st"** vale `resultado.stAjustado`.
  - **Com a flag `false`:** a cascata é idêntica à de hoje. Os casos que já existem no sp29 seguem
    passando.
- [ ] **Step 2: Rodar e ver falhar.** Run: o sp29. Expected: os casos novos falham.
- [ ] **Step 3: Implementar.**
  - **Cascata:** um ramo só para `r.icmsSobreCbs`. Os rótulos são "Margem (base)", "Ajuste SEF/MG",
    "Base líquida (AK)", "ICMS de saída" (sobre a base do ICMS com a CBS), "PIS e COFINS de saída"
    e "Valor do produto". O ST leva a taxa `× (1 + CBS)`. Os passos (`passos`) mostram as fórmulas
    da spec com os números.
  - **`MemoriaReforma`, com a flag:** a categoria "Saída" lista + Margem base, + Ajuste SEF/MG,
    = Base de saída (AK), Base do ICMS (com CBS), + ICMS saída, + PIS/COFINS saída e = Valor do
    produto. A linha do ST mostra `× fator × (1 + CBS)` e vale `stAjustado`. Sem a flag, o quadro
    fica como hoje.
- [ ] **Step 4: Rodar o sp29, o sp71 e o tsc.** Expected: 0 falhas e 0 erros.
- [ ] **Step 5: Pedir ao Gabriel para conferir o quadro**, num produto do 2027, nos dois temas.
  O quadro tem de abrir sem rolagem.
- [ ] **Step 6: Ponto de commit**

### Task 4: Carrinho, termo e relatório dizem qual conta

**Files:**
- Modify: `client-new-kpi/lib/carrinho.ts`
  - `cenario: { id; rotulo; icmsSobreCbs?: boolean }` nos dois tipos;
  - `chaveDoTermo`;
  - `itemValido`.
- Modify: `client-new-kpi/app/simulador-preco/page.tsx`: onde o item entra no carrinho, e o
  `cenario` das folhas do relatório.
- Modify: `client-new-kpi/hooks/useAlteracaoDoPrePedido.ts`: o `cenario` da linha 145.
- Modify: `client-new-kpi/lib/termoDeNegociacao.ts` e `client-new-kpi/components/simulador-preco/TermoDeNegociacao.tsx`.
- Modify: `client-new-kpi/components/simulador-preco/relatorio/CabecalhoDoRelatorio.tsx`:
  `CenarioNoPapel.icms: string`.
- Test: `sp34_carrinho.mjs`, `sp35_termo_de_negociacao.mjs`, `sp67_relatorio_folhas.mjs` (casos novos)

**Interfaces:**
- Consumes: `TEXTO_ICMS_SOBRE_CBS` e `resultado.icmsSobreCbs` (Task 1).
- Produces:
  - **Carrinho:** o `icmsSobreCbs` do item é o `reforma.resultado.icmsSobreCbs` da linha
    congelada, ou seja, o valor resolvido.
  - **Chave do termo:** `chaveDoTermo` acrescenta `"|icms-cbs"` só quando ele é `true`.
  - **Termo:** `Termo.icmsSobreCbs: string`, com um dos dois textos.

- [ ] **Step 1: Testes que falham**
  - **sp34:**
    - um item com `icmsSobreCbs: true` e outro sem o campo, iguais no resto → `chaveDoTermo`
      diferentes;
    - o item sem o campo → mesma chave de hoje;
    - `itemValido` aceita o campo ausente, aceita boolean e recusa `"sim"`.
  - **sp35:** o termo de itens com `true` traz `icmsSobreCbs === "Com ICMS sobre a CBS (lei MG)"`.
    Itens sem o campo trazem `"Sem ICMS sobre a CBS"`.
  - **sp67:** o cabeçalho das folhas recebe o texto, se a montagem das folhas for testável.
    Senão, este caso cai, e o Step 5 cobre.
- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar**
  - **Termo:** a linha vira `Cenário Tributário: {t.cenario} · {t.icmsSobreCbs}`.
  - **Relatório:** a linha do cabeçalho vira `Cenário da reforma: <strong>{rotulo}</strong> — {selo} · {icms}`.
  - **O `icms` do relatório:** como a flag é uma escolha da tela inteira, ele usa
    `cenarios.icmsSobreCbs && icmsSobreCbsVale(cenário, parâmetros)`, com os parâmetros do cenário
    escolhido (`parametrosDoCenario` sem alíquota). No 2026, o resultado é sempre "Sem".
- [ ] **Step 4: Rodar o sp34, o sp35, o sp67, o sp71, o sp21, o sp29, o tsc e o eslint**
  - Run: cada sp; depois `cd client-new-kpi && npx tsc --noEmit && npx eslint .`.
  - Expected: 0 falhas, 0 erros e 0 avisos.
- [ ] **Step 5: Pedir ao Gabriel uma impressão do termo e do relatório**, com o 2027 marcado e
  desmarcado.
- [ ] **Step 6: Ponto de commit**

### Task 5: Documentação e fechamento

**Files:**
- Modify: `docs/rotinas/simulador-preco/CALCULADORA_RTC.md`, com uma seção "ICMS sobre a CBS (lei MG)" que traz:
  - as decisões D1 a D6 da spec;
  - a conta;
  - o caso 64595;
  - a nota do PLP 16/2025.
- Modify: a spec, para status "implementada (data)".
- Modify: a memória `prazo-por-filial-em-andamento.md` não muda. A flag ganha a sua própria
  memória só se sobrar pendência.

- [ ] **Step 1: Escrever a seção.**
- [ ] **Step 2: Rodar a suíte inteira** (`.superpowers/sdd/<plano>/suite.sh`, copiada do plano
  anterior) e mais `npx tsc --noEmit` e `npx eslint .`. Expected: tudo verde.
- [ ] **Step 3: Ponto de commit**
