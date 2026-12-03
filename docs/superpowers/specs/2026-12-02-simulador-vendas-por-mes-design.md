# Simulador de preço: vendas dos últimos meses na grade

**Data:** 02/12/2026. **Pedido de:** Gabriel. **Tamanho:** mudança pequena (uma junção que já existe,
colunas novas na tela; nenhuma conta muda). **Branch:** `feat/calculadora-preco-rtc`. **Situação:**
aprovada em 02/12/2026 (opção A dos títulos; sem média).

## O pedido
Ao lado do Estoque, a quantidade vendida do produto **na filial da linha**, da `PCEST`:
`QTVENDMES` (mês corrente), `QTVENDMES1` (mês passado), `QTVENDMES2` e `QTVENDMES3`.

## Como fica
- **Grupo "Vendas (un.)"** logo depois do Estoque e antes da Compra, 4 colunas, fundo neutro.
- **Títulos pelo calendário (opção A):** o mês corrente e os três anteriores pela data de hoje
  ("Dez/26" com "até hoje" embaixo, "Nov/26", "Out/26", "Set/26"). Os campos da `PCEST` andam na
  virada de mês do Winthor; o Gabriel confirmou que vale o calendário.
- **Nulo em branco** (sem linha na `PCEST`), como o estoque. Produto novo: em branco.
- **O grupo encolhe** pela setinha e fica só o mês corrente (a PRIMEIRA coluna — os outros grupos
  ficam com a última, o Totalizador).
- Sem média (fora do pedido).
- **Ordem (mudou em 03/12/2026, Gabriel):** do mais antigo ao corrente — Set/26, Out/26, Nov/26,
  Dez/26 (até hoje). Encolhido, o grupo fica com a ÚLTIMA (o mês corrente), como os outros grupos.

## Como se faz
- **API:** quatro colunas a mais no `LEFT JOIN PCEST ES` da `ConsultaPaginada` (`ES.QTVENDMES AS
  QTVENDMES`…), fora do SQL v3 e fora do `ROW_NUMBER`. Sem bind novo; o sp5 não muda. Entidade, DTO
  e serviço ganham `QtVendMes`, `QtVendMes1`, `QtVendMes2`, `QtVendMes3`.
- **Grade:** as colunas da Compra em diante andam 4 posições: Vendas 11–14, Compra 15–18, Entrada
  19–24, Custo 25–27, Saída 28–33, Preço 34–35. As faixas de cor e as classes `recolhe-*` do
  `globals.css` e o `lib/gruposRecolhiveis.ts` mudam juntos.

## Validação
- sp15: as quatro colunas com aliases que o Dapper casa, fora da numeração das repetições.
- sp31: as posições novas, o grupo Vendas (fica a primeira) e os títulos dos meses (inclusive a
  virada do ano).
- Build da API, tsc e eslint limpos; sp28–sp30 continuam passando.
- Gabriel: conferir na tela um produto contra a consulta dele na `PCEST` (ex.: 65260).
