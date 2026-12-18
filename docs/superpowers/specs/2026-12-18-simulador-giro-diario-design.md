# Simulador de preço — giro médio diário (G. dia)

**Data:** 18/12/2026 · **Pedido e aprovação:** Gabriel, 18/12/2026 ("Aprovado, siga").

## O pedido

Incluir o giro médio diário de cada produto nas informações da grade, como uma coluna nova.

## A conta: a mesma da 9815

A 9815 já calcula o `GiroDia` (`QTGIRODIA`) no SQL do Relatório Pré-Compra, mas não o imprime (tracer de
15/12/2026, `referencia/tracer-9815-impressao-2026-12-15.txt`):

```
G. dia = ROUND( (venda líquida do mês atual + dos 3 meses fechados) ÷ dias úteis da filial, 2 )
dias úteis = COUNT(*) da PCDIASUTEIS com NVL(DIAVENDAS, DIAFINANCEIRO) = 'S',
             do 1º dia de 3 meses atrás até HOJE, inclusive (em 15/12, filial 7: 74)
sem nenhum dia útil no período: 0
```

- O numerador são as 4 vendas que a grade já mostra (`QTVENDMES` + `QTVENDMES1..3`, data mart, líquidas).
  O mês atual vai até ontem (o data mart carrega de noite), e o denominador conta até hoje, como a 9815.
  No meio do dia, o G. dia sai um pouco menor. Fica assim, pela regra dos mesmos números.
- **Os dias úteis são os da filial da linha.** No tracer, a 9815 consulta só a filial 7, e o relatório foi
  rodado para a filial 7. Com uma filial, o número é igual ao da 9815.

## Onde

- **Grade:** a coluna **"G. dia"** no grupo Vendas, logo depois do G. Mês. Duas casas decimais. O hover mostra a
  conta da linha ("5.780 vendidos em 74 dias úteis = 78,11 por dia"). O produto novo fica em branco.
- **Linha TOTAL do produto:** a soma dos G. dia das filiais, cada filial uma vez.
- **Papel:** não muda (a folha já usa os 285 mm). A Tabela gabarito ganha a conta em "As contas".
- As colunas depois do G. Mês andam 1 posição (grupos, faixas de cor, painel de colunas).

## API

- No `OUTER APPLY` de dias úteis que já existe, mais um `COUNT`: `DIASUTEISGIRO`, do 1º dia de 3 meses
  atrás até hoje. O período da busca abre para os 4 meses; as duas contagens do mês atual não mudam.
  Nenhum bind novo, nenhuma tabela nova.
- O DTO da linha ganha `DiasUteisGiro`. A conta é feita na tela, como o G. Mês e as coberturas.

## O que NÃO muda

- G. Mês, Cobe 3 m fechados, Cobe ritmo, preço, margem, Reforma e o papel.

## Abordagens consideradas

- **A conta da 9815 (escolhida):** os mesmos números da rotina antiga.
- **G. Mês ÷ dias úteis de um mês:** mais simples, mas não é o número da 9815 e ignora o mês atual.
- **Dias corridos:** sem a PCDIASUTEIS, mas um fim de semana derrubaria o número.
