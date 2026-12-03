# Simulador de preço: verba % e base da verba (NET/GROSS) na grade

**Data:** 03/12/2026. **Pedido de:** Gabriel ("na parte de compras, onde na grid o usuário informa o
custo, qtd negociada, bonificada e verba por unidade, os mesmos filtros para definir base da verba se
é net ou gross"). **Tamanho:** mudança pequena (só tela; a conta da verba não muda, nenhuma consulta
nova). **Branch:** `feat/calculadora-preco-rtc`. **Situação:** aprovada em 03/12/2026; implementada no mesmo dia.

## O porquê
Hoje o comprador digita na grade o custo, as quantidades e a verba em R$/un, mas a verba em % e a sua
base só existem no quadro do produto. Ele precisa abrir produto por produto para lançar uma verba
percentual. A base NET/GROSS sozinha na grade não mudaria nada: ela só multiplica a verba %
(`verba = base × verba% + verba fixa`, `lib/precoReforma.ts`). Por isso as duas vão juntas.

## Como fica
```
COMPRA
Custo de compra | Qtd. negociada | Qtd. bonificada | Verba % | Base     | Verba (R$/un)
     4,1552     |     [100]      |      [10]       |  [5]    | [NET ▾]  |     [0]
```
- **Duas colunas novas no grupo Compra**, entre a Qtd. bonificada e a Verba (R$/un): **Verba %** (campo
  numérico, como os outros da Compra) e **Base** (lista com vazio, NET e GROSS).
- **A base não tem padrão** (regra de 01/12/2026): começa vazia. Com verba % maior que zero e sem base,
  a célula da Base fica vermelha, com a dica "escolha NET ou GROSS", e a linha fica sem preço novo,
  exatamente como no quadro.
- **Grava nos mesmos campos do quadro** (`ajuste.reforma.verbaPct` e `baseVerba`), como já fazem as
  quantidades e a verba fixa: editar num aparece no outro.
- **A verba total da negociação continua só no quadro** (é da família de fornecedor, não do produto).
  Ela substitui só a verba fixa, que continua travada na grade como hoje. **A verba % e a base nunca
  travam.**
- **Grupo Compra encolhido:** continua só o custo de compra.
- **Linha "Total" do produto:** as duas colunas novas ficam vazias (percentual e base não se somam).
- **Painel de colunas:** as duas entram no grupo Compra e podem ser escondidas como as outras.
- Nos dois temas e nas duas leituras. Na leitura padrão a lista da base fica estreita (só "NET"/"GROSS").

## Abordagens
- **A. Duas colunas, Verba % e Base (escolhida pelo Gabriel).** Mantém tudo o que o quadro permite: %
  e R$/un juntos no mesmo produto.
- B. Uma coluna "Verba" com o tipo dentro (R$/un, % NET, % GROSS): mais estreita, mas não deixa ter %
  e R$/un ao mesmo tempo, o que a conta permite e soma.
- Só a base NET/GROSS na grade: não muda número nenhum sem a verba %. Descartada.

## Como se faz
- `lib/edicaoDaCompra.ts`: `CampoDaCompra` ganha `verbaPct`; a base é gravada por uma função própria
  (texto `"" | "NET" | "GROSS"`, vazio apaga). Nenhuma das duas tem trava.
- `TabelaSimulador.tsx`: os dois títulos e as duas células no grupo Compra; `LinhaDeTotal` com duas
  células vazias a mais.
- **As posições das colunas mudam** (+2 a partir da Entrada): Compra 15–20, Entrada 21–26, Custo
  27–29, Saída 30–35, Preço 36–37, Reforma 38–44 (o GROSS depois reforma passa de 40 para 42).
  Mudam junto o catálogo `lib/colunasDaGrade.ts`, `lib/gruposRecolhiveis.ts` e as regras por posição
  do `globals.css` (as faixas de cor de Entrada, Custo e Saída).
- Testes: sp30 (gravar verba % e base; vazio apaga; sem trava com verba total), sp31 e sp32 (posições
  novas, 43 colunas depois da do produto).

## Validação
- sp28–sp33 passando; tsc e eslint limpos.
- Gabriel, na tela: verba 5% sem base (vermelho, sem preço novo); escolher NET e depois GROSS e
  conferir o preço contra o quadro do produto; família com verba total (R$/un travada, % livre).
