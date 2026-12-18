# Simulador — coluna "Custo médio" com flag de origem

Aprovada pelo Gabriel em 18/12/2026, na conversa. É só acréscimo: nada do que existe muda.

## Intenção

O comprador quer ver o custo médio na grade, ao lado do custo de compra. Há duas leituras úteis:

- **Winthor (9815):** o `PCEST.CUSTOFIN`. É o custo médio ponderado que o Winthor mantém a cada
  entrada, o mesmo número do C.Méd.F do papel e da margem (MC) da 9815. Responde "quanto custa o
  estoque que temos hoje".
- **Média das 3 últimas entradas:** uma conta nova. Responde "para onde o custo de compra está indo",
  sem o peso do estoque antigo.

Uma flag escolhe qual das duas a coluna mostra.

## O que entra

1. **Coluna "Custo médio"** na grade, logo à direita de "Custo de compra (com ST)", no grupo Compra.
   Só leitura. O título diz a origem ("Custo Fin" ou "C. médio 3 ent."; o nome "Custo Fin" é do Gabriel, 18/12/2026), e o hover explica a conta.
2. **Flag no formulário da consulta**, ao lado de "ICMS sobre a CBS (lei MG)": um seletor
   **"Custo médio: Custo Fin | Média das 3 últimas entradas"**. Vale ao clicar em **Consultar**,
   como o cenário da Reforma.
3. **Padrão por base no `appsettings.json`** (`Bases.<base>.Regras.CustoMedioPadrao`), valor
   `Winthor` nas duas bases. A tela abre sempre no padrão da base: nada fica no navegador.

## As contas

- **Winthor:** `NVL(PCEST.CUSTOFIN, 0)` da filial da linha. A consulta já lê o `PCEST`: é mais um campo.
- **3 entradas:** média **ponderada pela quantidade** das 3 últimas notas de entrada de **compra**
  (`PCMOV.CODOPER = 'E'`, não cancelada) do produto **na filial da linha**:
  `Σ (qt × custo da entrada) ÷ Σ qt`. Devolução de cliente (`ED`), transferência (`ET`) e as demais
  operações não entram. O "custo da entrada" é o `PCMOV.CUSTOULTENTFIN` (sp81, 18/12/2026): o custo
  financeiro da própria nota, na mesma base do `CUSTOFIN`. O `PCMOV.CUSTOFIN` NÃO serve: é o custo médio
  do estoque depois da entrada, e a média dele seria média de médias.
  Sem nenhuma entrada de compra: célula vazia ("—"). Com 1 ou 2 entradas: a média delas, e o hover diz
  quantas foram.
- A busca no `PCMOV` só roda quando a flag pede as 3 entradas, e só para as linhas da página (como o
  giro). Medido na sp81: 0,24 s por página, com o índice `IDX_PCMOV_99`.

## O que NÃO muda (anti-objetivos)

- Custo de compra, NET, ST entrada e o que se digita neles.
- Preço futuro, margem (MC), Reforma, totais: nenhuma conta passa a usar o custo médio.
- O Relatório Pré-Compra: o C.Méd.F continua sendo o `CUSTOFIN`, com ou sem flag.
- Sem mexer na flag, a consulta e a grade saem como hoje, mais a coluna nova.

## Documentação

- `RELATORIO_PRE_COMPRA.md` não muda (o papel não muda); a grade ganha a coluna no documento da grade
  que couber, e a Tabela gabarito explica as duas origens (o gabarito é do papel, mas o comprador lê o
  mesmo termo: uma linha em "As contas").
- `DIVERGENCIAS.md`: a média das 3 entradas é conta do simulador, sem par na 9815. Entra como nova
  entrada. A opção Winthor não diverge.

## Abordagens consideradas

- **Flag com padrão (escolhida):** uma coluna, sem custo quando no padrão; o título diz a origem.
- **Duas colunas sempre:** mais simples e sem ambiguidade, mas alarga a grade e paga o `PCMOV` em toda
  consulta.
- **Trocar o C.Méd.F do papel pela flag:** recusada, quebraria a igualdade com a 9815.

## Deixado ao implementador

- Como a API devolve o padrão da base para a tela antes da primeira consulta.
- O nome dos campos no DTO e na query.
