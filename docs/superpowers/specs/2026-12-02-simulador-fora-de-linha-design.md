# Simulador de preço: filtro e coluna "Fora de linha"

**Data:** 02/12/2026. **Pedido de:** Gabriel. **Tamanho:** mudança pequena (mexe no SQL da
rotina, com adaptação registrada). **Branch:** `feat/calculadora-preco-rtc`.
**Situação:** implementada em 02/12/2026, sem commit; falta a sp6 com banco e o print.
**Revisto no mesmo dia (Gabriel):** o filtro se chama **"Incl. fora linha"** e **a coluna saiu da
grade**. A API continua devolvendo `ForaDeLinha` e `MotivoForaDeLinha`; as faixas de cor não andaram. **Base:** specs
2026-11-24-simulador-paginacao-no-backend e 2026-12-01-simulador-varias-filiais.

## O pedido

- Um filtro **"Fora de linha"** no cabeçalho, ao lado do **Giro**, com **Não** como padrão.
  - **Não:** só os produtos em linha.
  - **Sim:** os em linha e os fora de linha.
- Uma coluna **"Fora linha"** na grade principal, com **S** ou **N**, logo depois da Filial.
- **"O comprador PRECISA saber se o produto está fora de linha, mesmo que precisemos mexer no
  SQL"** (Gabriel, 02/12/2026).

## O que é "fora de linha" — dois campos

| Campo | Vale para | Fora de linha quando | Hoje no SQL da rotina |
|---|---|---|---|
| `PCPRODUT.OBS2` | o produto, em todas as filiais | `TRIM(OBS2) = 'FL'` (em linha: dois espaços) | não é filtrado: aparece |
| `PCPRODFILIAL.FORALINHA` | o produto **na filial** | `NVL(FORALINHA,'XX') <> 'N'` | `AND NVL(PF.FORALINHA,'XX') = 'N'`: some sempre |

**Fora de linha = qualquer um dos dois.** O critério do `PCPRODFILIAL` é exatamente o inverso
do filtro da rotina: o que a rotina esconde (inclusive o nulo, pelo `'XX'`) é o que conta como
fora de linha *(chamada do Claude: mantém o significado que a rotina já dá ao campo)*.

## Abordagens

| | Como | A favor | Contra |
|---|---|---|---|
| **A (escolhida, Gabriel 02/12/2026: "opção 1", um lugar só)** | A REGRA num lugar só: a linha do `FORALINHA` na `Consulta` passa a olhar os dois campos, com um bind. A coluna S/N só MOSTRA, lida na `ConsultaPaginada` por `LEFT JOIN` pela chave. | Uma linha mudada no SQL da rotina (A12 na sp5); o Oracle descarta os fora de linha no começo, como hoje (tempo igual). | Um `LEFT JOIN PCPRODFILIAL` a mais na paginada, só para a coluna. |
| A2 | Tirar a linha da `Consulta` e filtrar só na paginada, pela coluna. | Regra junto da coluna. | Com "Não", o Oracle calcularia os fora de linha da filial antes de descartá-los: mais lento, a medir. |
| B | Expor `PF.FORALINHA` e `P.OBS2` nos SELECTs da `Consulta`. | Sem join a mais. | Mexe nos três níveis de SELECT do SQL da rotina; a sp5 vira uma lista grande de diferenças. |

## Como fica

### SQL
- **`Consulta` (adaptação A12 na sp5) — a ÚNICA regra de quem aparece:**
  `AND NVL(PF.FORALINHA,'XX') = 'N'` vira
  `AND (:incluirForaDeLinha = 'S' OR (NVL(PF.FORALINHA,'XX') = 'N' AND NVL(TRIM(P.OBS2),'-') <> 'FL'))`.
  Com "Não": em linha nos dois campos. Com "Sim": todos. O `P` (PCPRODUT) já está no SQL. O bind
  fica entre `:pares` e `:fornecedoresNulo` (a ordem do texto).
- **`ConsultaPaginada`:** `LEFT JOIN PCPRODFILIAL PF2 ON PF2.CODPROD = C.CODPROD AND
  PF2.CODFILIAL = C.CODFILIAL` (chave da tabela: uma linha por produto e filial, não repete) e o
  `OBS2` pelo `PCPRODUT PP` que já existe. Duas colunas, fora do `ROW_NUMBER` (a ocorrência não
  muda):
  - `FORALINHA` = `'S'` se `TRIM(PP.OBS2) = 'FL'` **ou** `NVL(PF2.FORALINHA,'XX') <> 'N'`; senão `'N'`;
  - `MOTIVOFORALINHA` = `'CADASTRO'`, `'FILIAL'` ou `'CADASTRO E FILIAL'` (nulo quando em linha),
    para a dica da coluna.
- **Nenhum filtro na paginada:** ela só calcula a coluna. A ordem dos binds na sp15 passa a 38.

### API
- `SimuladorPrecoFiltroDto` ganha `bool IncluirForaDeLinha = false` (pedido sem o campo = "Não").
- Cada linha traz `ForaDeLinha` (`"S"`/`"N"`) e `MotivoForaDeLinha` (texto ou nulo).

### Tela
- **Filtro:** select **"Fora de linha"** com **Não / Sim**, logo depois do **Giro**, no mesmo
  desenho. Como o Giro, vale na hora (volta à página 1), só depois de consultar.
- **Coluna "Fora linha":** a primeira depois da célula fixa (código | produto | filial), antes
  de "CL. giro est.". **S** em destaque de aviso (`--warning`, nos dois temas) ou **N**. A dica
  diz o motivo: "Fora de linha no cadastro do produto (OBS2 = FL)", "Fora de linha nesta filial
  (PCPRODFILIAL)" ou os dois. Produto novo: vazio.
- **Faixas de cor** andam uma coluna em `globals.css` (12–17 → 13–18, 18–20 → 19–21, 21–26 → 22–27,
  nos dois temas); o título dos grupos ganha +1.
- **Linha de informações:** "· com fora de linha" quando o filtro está em Sim.

### Simulações
As chaves não mudam. Produto fora de linha simulado com "Sim" fica guardado; com "Não", some como
qualquer produto filtrado e volta com "Sim".

## Diferença para a rotina do Winthor (registrar no CALCULADORA_RTC.md)
- **"Não" (padrão):** a rotina mostra os produtos com `OBS2 = 'FL'`; o simulador os esconde.
- **"Sim":** o simulador mostra também os fora de linha na filial, que a rotina nunca mostra.
- Nos dois casos, **os números de cada produto são os mesmos**: só muda quais produtos aparecem.

## Validação
- **sp5:** IDENTICO com a nova adaptação A12 (só a linha do `FORALINHA`).
- **sp15:** as duas colunas fora do `ROW_NUMBER`, o `LEFT JOIN PF2` pela chave, nenhum bind de
  fora de linha na paginada, e a ordem dos 38 binds igual à dos `Add`.
- **sp27:** pedido sem o campo → "não incluir" no repositório; com `true` → incluir.
- **sp6 (Gabriel, com banco):** total com "Sim" ≥ com "Não"; com "Não", nenhuma linha `S`; com
  "Sim", o motivo bate com o campo (`OBS2` / `PCPRODFILIAL`).
- **Antes (Gabriel, uma consulta):** conferir que o `PCPRODFILIAL` tem uma linha só por
  `CODPROD` + `CODFILIAL` (senão o join repetiria linha). **Conferido em 02/12/2026:** o
  `GROUP BY CODPROD, CODFILIAL HAVING COUNT(*) > 1` voltou vazio.
- **Na tela:** print com a Leitura ampliada.

## Fora do escopo
- Filtrar pelos outros valores do `OBS2`.
