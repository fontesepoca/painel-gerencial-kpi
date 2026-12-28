# 9815 — Rentabilidade · Roteiro de cenários (Fase 0)

O que vamos rodar na rotina Delphi (aba **2-Vendas › 2.3-Rentabilidade**) para documentar as
regras **antes** de escrever código. Cada cenário isola **uma** variável contra o cenário-base, e
existe para confirmar ou derrubar uma regra lida no fonte — a coluna "Prova" aponta qual, em
[LEVANTAMENTO_FONTE.md](LEVANTAMENTO_FONTE.md).

> **Estado:** roteiro proposto em 16/12/2026. Nenhum cenário rodado.

---

## 1. Protocolo de cada cenário

Vale o que o DRE aprendeu do jeito caro (`docs/rotinas/9815-dre-gerencial/HOMOLOGACAO.md`):

1. **Feche e reabra a 9815.** A grade não se limpa entre apurações e sobra linha da anterior.
2. Monte o cenário a partir do **cenário-base** (§2), mudando só o que a linha pede.
3. **Ligue o monitor antes de clicar em Apurar** e pare logo depois: o log tem de trazer o SQL
   inteiro, inclusive os `UNION ALL` por filial e o bloco de devolução.
4. Apure. **Print** com os filtros e os agrupamentos visíveis, e outro do resultado **com o
   rodapé** — os totais de %LB e %MKP são recalculados lá e podem diferir das linhas (§10.7 do
   levantamento).
5. **Exporte** para Excel.
6. Anote **data e hora** da apuração: a base é produção viva.
7. Salve tudo em `referencia-oficial/<código>/` com o código do cenário no nome:
   `R07_print_filtros.png`, `R07_print_resultado.png`, `R07_export.xlsx`, `R07_monitor.txt`.

Se a rotina der erro, **o erro é o resultado**: print da mensagem e o log do monitor. Vários
cenários abaixo existem justamente porque o fonte sugere que eles quebram.

---

## 2. Cenário-base

Escolhido para ser reproduzível (mês fechado) e pequeno (uma filial, uma dimensão).

| Opção | Valor |
|---|---|
| Filial | **7 — EPC-MAT** |
| 1 - Tipo análise | **FATURAMENTO** |
| 2 - Situação da venda | `< TODOS >` (desabilitado no Faturamento) |
| 3 - Tipo pesquisa | **LINEAR** |
| 5 - Período | **01/11/2026 a 30/11/2026** |
| 6 - Mostra cli. esp. | **NÃO** · FCont desmarcado |
| 7 - Deduzir devolução | **SIM** · CKT desmarcado |
| 8 - Tipo cliente | `< TODOS >` |
| 9 - Mostra curva ABC | **NÃO** |
| 33 - Tipo de venda | **1,3,5,6,8** (o padrão) |
| Tempo Real | **LIGADO** |
| Agrupar por | **17 - RCA** |
| Filtros de agrupamento | todos vazios |

---

## 3. Fase 0 — reconhecimento (sem apurar)

Não temos o `.dfm`: os textos dos combos e os valores padrão **não estão no fonte**. Antes do
primeiro cenário, preciso de prints:

| Código | O que capturar |
|---|---|
| **R00a** | Cada combo **aberto**: Tipo análise (inclusive o item 3, que o fonte não nomeia), Situação da venda, Tipo pesquisa, Comparativa e o segundo combo da comparativa, Mostra cli. esp., Deduzir devolução, Tipo cliente, Mostra curva ABC |
| **R00b** | Curva ABC = SIM: o combo do campo e os **cinco percentuais de corte** (A a E) como vêm por padrão |
| **R00c** | A lista completa do **Tipo de venda** (33), com os códigos |
| **R00d** | A janela do **Col Calculada**, sem criar nada |
| **R00e** | A tela com Tempo Real **DESLIGADO** — o fonte esconde CFOP, %ICMS, Tributação e NUMCAR |
| **R00f** | Os **acessos** do seu usuário nesta rotina — a consulta está abaixo. Vários cenários dependem deles (CMV/LB só com 15, %LB−%DE com 17, estoque com 20) |

```sql
-- R00f: acessos da matrícula 4893 na rotina 9815 — a mesma tabela e as mesmas colunas
-- que o Lib.TemAcesso lê (LIB.pas:1958-1972)
SELECT codcontrole, NVL(acesso, 'N') AS acesso
  FROM pccontroi
 WHERE codrotina = 9815
   AND codusuario = 4893
 ORDER BY codcontrole;
```

Os que importam para esta aba: **10** (todos os fornecedores), **15** (CMV, LB, %LB, MKP e FCont),
**17** (%Despesas e %LB−%DE), **20** (estoque), **21** (todos os compradores), **22** (todos os
RCAs) e **48** (CKT).

### Resultado da fase 0 — coletado em 17/12/2026 ✅

Prints em [`referencia-oficial/R00/`](referencia-oficial/R00/).

| Item | O que a tela mostrou |
|---|---|
| 1 - Tipo análise | 0 **FATURAMENTO** · 1 **VENDA** · 2 **SÓ DEVOLUÇÃO** · 3 **RESULTADO**. O item 2, que o fonte não nomeia, é "Só devolução" — bate com o que o código faz |
| 2 - Situação da venda | Lista de marcar: **FATURADO**, **NÃO FATURADO**. Padrão: os dois marcados (`FAT;NAO FAT`) = sem filtro. Cinza fora do tipo VENDA |
| 3 - Tipo pesquisa | **LINEAR** · **COMPARATIVA** |
| 4 - Comparativa | **MES** · **BIMESTRE** · **TRIMESTRE** · **SEMESTRE** · **ANO** — bate com `:4234`. O segundo combo (`cbFormaCompara`) só aparece em COMPARATIVA: capturar no R51 |
| 6 - Mostra cli. esp. | **SIM** (0) · **NÃO** (1) · **APENAS** (2). Padrão NÃO. O efeito de cada um muda com o Tipo análise e com o Tempo Real (levantamento §1 e §10.8) |
| 8 - Tipo cliente | Lista de marcar: **FÍSICO**, **JURÍDICO**. Padrão: os dois (`CPF,CNPJ`) = sem filtro |
| 9 - Curva ABC | Ao ligar, aparece o quadro ABC: campo padrão **RECEITA LÍQUIDA**; cortes padrão **A = 30, B = 80, C = 100, D = 100, E = 100**. Com C = 100, as classes D, E e X **nunca aparecem** no padrão: a curva é A/B/C na prática |
| 33 - Tipo de venda | **TV 1 a TV 15**, só o código, sem descrição. Padrão 1, 3, 5, 6, 8 |
| Col Calculada | Janela "AVANÇADO - Colunas Calculadas": **Operação** (padrão *Contar*), **Campo** (padrão *Cliente*), caixa da fórmula, Adicionar, grade Fórmula · Nome Campo · Ativo, Confirmar. Usuário 4893 não tem nenhuma fórmula gravada |
| Tempo Real desligado | Some a **terceira coluna inteira** (35 - CFOP, 36 - %ICMS, 37 - Tributação), como no fonte (`:10023-10028`). O resto da tela não muda |
| Período OFF | **02/01/2025 a 16/12/2026** — a fato off está carregada até o dia anterior |
| Acessos (4893) | **1–3, 5–34, 46–54, 61 = S**. Tem todos os que esta aba lê: 10, 15, 17, 20, 21, 22 e 48. Não tem o 4, que o fonte carrega mas não usa (`:26234`, uso comentado em `:26366`) |

**Achados da fase 0**

- **Agrupamento "25" repetido:** a tela numera **25 - DIA SEMANA** e **25 - CLASSE**. É rótulo; a ordem
  das colunas no resultado é a do código (§4 do levantamento), não a numeração da tela. Na web,
  numerar de novo.
- **Carregamento (`ckRentCarreg`) não aparece na tela**, nem com Tempo Real ligado, embora o fonte o
  torne visível (`:10023`) e o agrupe por `NUMCAR` (`:15611-15616`). Provavelmente está escondido
  atrás de outro componente ou fora da área visível no `.dfm`. **Pergunta para você:** existe
  alguma forma de marcá-lo na tela? Se não existir, o agrupamento fica fora da web.
- **Como você tem todos os acessos**, os cenários de restrição (sem 10, 21 ou 22; supervisor do
  PCLIB 7) **não podem ser medidos com o seu usuário**. Ficam lidos do fonte e registrados como tal;
  a validação deles, se for preciso, é com um usuário sem esses acessos.

---

## 4. Matriz de cenários

Legenda: ⬜ não rodado · ✅ coletado · ❌ a rotina deu erro (o que também é resultado)

### Eixo A — De onde vem o número (Tipo análise e Situação)

| Código | Muda em relação ao base | Prova |
|---|---|---|
| ✅ **R01** | nada — **é o cenário-base** ([medição](MEDICOES.md#r01--cenário-base)) | fórmulas da §3: RB, desconto, devolução, RL, CMV, LB, %LB, MKP, prazo, bonificação |
| ✅ **R02** | Tipo análise = **VENDA**, Situação = TODOS ([medição](MEDICOES.md#r02--tipo-análise--venda)) | §2 ramo de venda: `PCPEDC/PCPEDI`, filtro `POSICAO <> 'C'`, data do pedido |
| ✅ **R03** | VENDAS, Situação = só **faturado** | `NUMNOTA IS NOT NULL`. Confirmado, também na devolução (onde não corta nada); RL 9.860,87 abaixo do R02 — [medição](MEDICOES.md#r03--venda-só-faturada) |
| ✅ **R04** | VENDAS, Situação = só **não faturado** | `NUMNOTA IS NULL` + `POSICAO <> 'F'`. Confirmado; a devolução **zera** (`NFE.numnota IS NULL`). R03 + R04 = R02 RCA a RCA — [medição](MEDICOES.md#r04--venda-só-não-faturada) |
| ✅ **R05** | Tipo análise = **SÓ DEVOLUÇÃO** | o fonte não chama venda nem faturamento: só devolução e estoque. Confirmado: só o bloco de devolução; 241 RCAs com a devolução do R01 ao centavo — [medição](MEDICOES.md#r05--só-devolução) |
| ✅ **R06** | Tipo análise = **RESULTADO**, filiais **7 e 12** | a filial passa a ser a do RCA (`RCA.CODFILIAL`); comparar com R01 nas mesmas filiais. Confirmado, e o filtro da filial da nota **some**: a venda bate com o R19b, a filial 7 ganha R$ 77,43 de devolução do RCA 35, lançada na nota 95673 da filial 27 — [medição](MEDICOES.md#r06--resultado-filiais-7-e-12) |

### Eixo B — Devolução, FCont e CKT

| Código | Muda | Prova |
|---|---|---|
| ✅ **R07** | Deduzir devolução = **NÃO** ([medição](MEDICOES.md#r07--deduzir-devolução--não)) | some o bloco de devolução; RL e LB sem o efeito dela |
| ✅ **R08** | **FCont** marcado | custo contábil (`custocont`); sem filtro de seção/CFOP/cliente especial; **suspeita: devolução zerada** (§10.4). Confirmado: devolução 0,00, sem filtro de tipo de venda, RB 44,9 mi — [medição](MEDICOES.md#r08--fcont-marcado) |
| ✅ **R09** | **CKT** marcado | o fonte diz que **não muda nada** (§10.12) — confirmar com números iguais a R01. Confirmado: exportação idêntica ao R01 — [medição](MEDICOES.md#r09--ckt-marcado) |

### Eixo C — Cliente

| Código | Muda | Prova |
|---|---|---|
| ✅ **R10** | Mostra cli. esp. = **SIM** (opção 0; a opção 1, NÃO, já é o R01) | regra do `cliente_especial` em Tempo Real: o fonte diz que a opção 0 não filtra nada — o R01 menos o R10 é o que o NÃO esconde. Medido: só a venda perde o filtro; resultado idêntico ao R01 (o filtro não exclui nada em nov/filial 7) — [medição](MEDICOES.md#r10--mostra-cli-esp--sim) |
| ✅ **R11** | Mostra cli. esp. = **APENAS** (opção 2) | idem; a devolução **ignora** o combo (§10.8). Confirmado: venda vazia (cliente especial só com tipo 10) e devolução de todos os outros — igual ao R05 — [medição](MEDICOES.md#r11--mostra-cli-esp--apenas) |
| ✅ **R12** | Tipo cliente = só **F** | `TIPOFJ = 'F'`. Medido: RB 847.989,28; o %Desp não filtra o tipo — [medição](MEDICOES.md#r12--tipo-cliente--só-físico) |
| ✅ **R13** | Tipo cliente = só **J** | `TIPOFJ = 'J'` — R12 + R13 deve somar R01. Medido: soma bate em 274 RCAs; o 5227 tem R$ 598,42 de venda a cliente sem tipo F/J — [medição](MEDICOES.md#r13--tipo-cliente--só-jurídico) |

### Eixo D — Tipo de venda

| Código | Muda | Prova |
|---|---|---|
| ✅ **R14** | Tipo de venda = só **1** | sem bonificação (5, 6) e sem 8. Medido: RB −107.359,82 todo em desconto (bonificação); RL +10.002,17 e LB +54.695,11; devolução em valor igual — [medição](MEDICOES.md#r14--tipo-de-venda--só-1) |
| ✅ **R15** | Tipo de venda = só **5,6** | bonificação: VLR e QDE BONIFICAÇÃO, e o efeito no CMV. Medido: R14 + R15 = R01 ao centavo; RB 107.359,82 toda em desconto, RL −10.002,17, LB −54.695,11; Bonificação 100.317,08 a `pbonific` — [medição](MEDICOES.md#r15--tipo-de-venda--só-5-e-6-bonificação) |
| ✅ **R16** | Tipo de venda = **todos** | o que fica fora do padrão 1,3,5,6,8. Medido: só o RCA 35 DIRETORIA muda, +6.069.488,55 de RB com desconto negativo — a mesma venda que o FCont trazia no R08 — [medição](MEDICOES.md#r16--tipo-de-venda--todos-1-a-15) |

### Eixo E — Tempo Real × Período OFF

| Código | Muda | Prova |
|---|---|---|
| ❌ **R17** | Tempo Real **DESLIGADO**, período dentro do "Período OFF" | lê `tab_ger_fato_*`; **o fonte sugere erro** de coluna inexistente (§10.1). Se apurar, comparar com R01 — **deu o erro previsto** ([medição](MEDICOES.md#r17--tempo-real-desligado)) |
| ✅ **R18** | Período **01/12/2026 a hoje** (mês corrente), Tempo Real ligado | mês aberto; é o padrão de uso. Medido em 21/12 10:45: RB 27.449.942,57, RL 22.689.296,81, %Desp 41,871 — [medição](MEDICOES.md#r18--mês-corrente-01122026-a-21122026) |

### Eixo F — Uma dimensão por vez (os seus cenários 1 a 5 e 12)

Todos sobre o cenário-base, trocando **só** o agrupamento.

| Código | Agrupar por | Prova / uso |
|---|---|---|
| ✅ **R19** | **1 - Filial**, com **todas as filiais** (marcadas antes na janela **Filiais**: 7, 12 e 27) ([medição](MEDICOES.md#r19--agrupar-por-filial-parcial)). O caso de **dblinks diferentes** existe (filiais 22, 13, 16–18 e 1), mas fica fora da web, como na DRE (levantamento §9) | `UNION ALL` por filial quando há mais de um dblink; o `IN` cheio |
| ✅ **R20** | **6 - Cliente principal** | total igual ao R01 ao centavo ([medição](MEDICOES.md#r20--agrupar-por-cliente-principal)). O join interno com o cliente principal (§10.9) existe em **todo** agrupamento, então a igualdade não o descarta: só mostra que agrupar por principal não perde nada além do que o R01 já perdia. **A consulta direta deu 0 notas sem principal: na Época o join não perde nada** |
| ✅ **R21** | **7 - Cliente** + 7.1 CNPJ + 7.2 Categoria | total igual ao R01; as cinco colunas entram no GROUP BY ([medição](MEDICOES.md#r21--agrupar-por-cliente-cnpj-e-categoria)) |
| ✅ **R22** | **18 - Produto** | Pr. unitário e Pr. caixa, quantidade, **peso**; rótulos possivelmente trocados (§10.13) — [medição](MEDICOES.md#r22--agrupar-por-produto) |
| ✅ **R23** | **19 - Departamento** | estoque aparece se você tem o acesso 20 — [medição](MEDICOES.md#r23--agrupar-por-departamento) |
| ✅ **R24** | **20 - Seção** | seção 1601 com CMV zero — [medição](MEDICOES.md#r24--agrupar-por-seção) |
| ✅ **R25** | **21 - Categoria** + **22 - Sub-categoria** | totais batem; sub-categoria vazia porque a Época não a cadastra no produto (§10.28) — [medição](MEDICOES.md#r25--agrupar-por-categoria-e-sub-categoria) |
| ✅ **R26** | **4 - Fornec. princ.** | [medição](MEDICOES.md#r26--agrupar-por-fornecedor-principal) |
| ➖ **R27** | **4 - Fornec. princ.** com o botão **Exclusivo** | **não testável na Época**: `tab_ger_fornec_exclusivo` está vazia (0 linhas); o botão não preenche nada e o resultado é igual ao R26 — [medição](MEDICOES.md#r27--fornecedor-principal-com-o-botão-exclusivo) |
| ✅ **R28** | **5 - Fornecedor** | [medição](MEDICOES.md#r28--agrupar-por-fornecedor) |
| ✅ **R29** | **3 - Comprador** | `nvl(PF.CODCOMPRADOR, FORN.codcomprador)`; sem o acesso 21 só aparece você — [medição](MEDICOES.md#r29--agrupar-por-comprador) |
| ✅ **R30** | **9 - UF** | uma linha só (MG), sem estoque — [medição](MEDICOES.md#r30--agrupar-por-uf) |
| ✅ **R31** | **11 - Região** | 5 regiões, sem estoque; a região vem do item (`MV.numregiao`) — [medição](MEDICOES.md#r31--agrupar-por-região) |
| ✅ **R32** | **10 - Praça** | 800 praças, sem estoque — [medição](MEDICOES.md#r32--agrupar-por-praça) |
| ✅ **R33** | **12 - Rota** | 107 rotas, sem estoque — [medição](MEDICOES.md#r33--agrupar-por-rota) |
| ✅ **R34** | **13 - Cidade** + **14 - Bairro** | 6.055 linhas; bairro sem normalização (§10.29) — [medição](MEDICOES.md#r34--agrupar-por-cidade-e-bairro) |
| ✅ **R35** | **15 - GG** + **16 - GA** | restrição de supervisor (PCLIB 7); 8 GG, 24 GA, acesso total — [medição](MEDICOES.md#r35--agrupar-por-gerente-geral-e-gerente-de-área) |
| ✅ **R36** | **24 - Data** e depois **25 - Dia semana** (duas apurações) | dia da semana depende do NLS do Oracle; 23 datas e 6 dias, a soma por dia da semana bate — [medição](MEDICOES.md#r36--agrupar-por-data-e-por-dia-da-semana) |
| ✅ **R37** | **27 - Número pedido** e **28 - Número de NF** (duas apurações, uma semana basta) | granularidade máxima; base para o detalhamento. 5.153 pedidos = 5.153 notas de venda; devolução sem pedido cai no pedido 0 — [medição](MEDICOES.md#r37--agrupar-por-número-de-pedido-e-por-número-de-nf) |
| ✅ **R38** | **34 - Motivo** | só a devolução tem motivo — as linhas de venda devem vir sem motivo. Confirmado: 1 linha de venda sem motivo + 27 motivos que somam a devolução do mês — [medição](MEDICOES.md#r38--agrupar-por-motivo) |
| ✅ **R39** | **30 - Cobrança**, **32 - Plano**, **31 - Origem**, **33 - Tipo de venda** (uma apuração cada) | origem decodificada R/T/F/B/W. Devolução sem pedido (R$ 84.081,21) cai em chave vazia / NAO IDENTIFICADO nas quatro — [medição](MEDICOES.md#r39--agrupar-por-cobrança-plano-origem-e-tipo-de-venda) |
| ✅ **R40** | **35 - CFOP**, **36 - %ICMS**, **37 - Tributação** (Tempo Real) | só existem no Tempo Real. CFOP e %ICMS vêm do item (`PCMOV`); a tributação vem do cadastro **atual** (`PCPRODFILIAL.CHAVENATURAL`) — [medição](MEDICOES.md#r40--agrupar-por-cfop-icms-e-tributação) |

### Eixo G — Combinações e ordem

| Código | Muda | Prova |
|---|---|---|
| ✅ **R41** | Filial + RCA, **marcando RCA primeiro** | a ordem das colunas é fixa no código, não a do clique. Confirmado: `CODFILIAL, CODRCA, RCA`; 275 RCAs idênticos ao R01 — [medição](MEDICOES.md#r41--filial-e-rca-marcando-o-rca-primeiro) |
| ✅ **R42** | Departamento + Seção + Produto | três níveis; total igual a R01. Cada produto uma vez só; bate com R22, R23 e R24 linha a linha, estoque incluído — [medição](MEDICOES.md#r42--departamento-seção-e-produto) |
| ✅ **R43** | **VENDAS** + **35 - CFOP** (Tempo Real) | **suspeita de erro**: a venda não projeta CFOP (§10.17). **Confirmado: ORA-01789**, nenhum resultado — [medição](MEDICOES.md#r43--venda-agrupada-por-cfop) |

### Eixo H — Filtros sem agrupar

| Código | Muda | Prova |
|---|---|---|
| ✅ **R44** | Agrupar por Produto, **filtro de RCA** preenchido com um RCA | o filtro vale mesmo sem o agrupamento marcado. Confirmado na venda e na devolução, **mas não no estoque**, que vem inteiro — [medição](MEDICOES.md#r44--produto-com-filtro-de-rca) |
| ✅ **R45** | Agrupar por RCA, **filtro de fornecedor** com um fornecedor | idem. Confirmado: `PROD.codfornec IN (197)` na venda e na devolução; a soma dos 199 RCAs é a linha do 197 no R28 — [medição](MEDICOES.md#r45--rca-com-filtro-de-fornecedor) |
| ✅ **R46** | Agrupar por RCA, **filtro de produto** com 2 ou 3 produtos | lista separada por vírgula. Confirmado: `PROD.codprod IN (44621,4929,55044)`; a soma bate com o R22 — [medição](MEDICOES.md#r46--rca-com-filtro-de-três-produtos) |

### Eixo I — Curva ABC (o seu cenário 6)

Agrupar por **18 - Produto**, Mostra curva ABC = **SIM**, cortes **como vierem** (R00b).

| Código | Campo da curva | Prova |
|---|---|---|
| ✅ **R47** | **LUCRO BRUTO** | a curva usa LB **sem** tirar o ST líquido (§10.6) — confirmado; A 87 · B 927 · C 3.331 · X 1.163; X inclui 491 produtos de lucro positivo — [medição](MEDICOES.md#r47--curva-abc-pelo-lucro-bruto-agrupado-por-produto) |
| ✅ **R48** | **RECEITA BRUTA** | curva = coluna Receita Bruta; grade passa a ordenar pela RB; A 79 · B 895 · C 4.534, sem X — [medição](MEDICOES.md#r48--curva-abc-pela-receita-bruta-agrupado-por-produto) |
| ✅ **R49** | **CMV DEVOLUÇÃO** | curva = coluna CMV Dev.; grade ordena por ela; A 25 · B 229 · C 5.254 (3.876 sem devolução em C) — [medição](MEDICOES.md#r49--curva-abc-pelo-cmv-devolução-agrupado-por-produto) |
| ✅ **R50** | **QDE BONIFICAÇÃO** | curva = coluna QDE BNF; B 4 · C 5.504, **nenhum A**: o 1º produto sozinho tem 71% — [medição](MEDICOES.md#r50--curva-abc-pela-qde-bonificação-agrupado-por-produto) |

### Eixo J — Comparativa (o seu cenário 9)

Tipo pesquisa = **COMPARATIVA**, agrupar por RCA. Na janela de métricas, **marque todas** e
mande print dela.

| Código | Muda | Prova |
|---|---|---|
| ✅ **R51** | Comparativa = **MÊS**, outubro × novembro/2026, períodos separados | uma banda por mês, sem %AH; novembro = R01; **LB sem ST** e **% Part sobre os dois meses** — [medição](MEDICOES.md#r51--comparativa-por-mês-outubro-e-novembro2026-agrupado-por-rca) |
| ✅ **R52** | igual a R51 com o segundo combo em **intervalo contínuo** | `Per1Ini..Per2Fim` confirmado (`DATA >= 01/10 AND <= 30/11`); resultado idêntico ao R51 — [medição](MEDICOES.md#r52--comparativa-por-mês-outubro-a-novembro2026-intervalo-contínuo) |
| ✅ **R53** | Comparativa = **TRIMESTRE**, 3º × 4º/2026 | uma banda por trimestre; o 4º vai até **31/12** (traz o dezembro parcial) — [medição](MEDICOES.md#r53--comparativa-por-trimestre-3º-e-42026) |
| ✅ **R54** | Comparativa = **ANO**, 2025 × 2026 | **confirmado:** o 2º período é `01/12/2026 a 31/12/2026` — a banda "2026" é só dezembro; na web, o ano inteiro (DIVERGENCIAS nº 6) — [medição](MEDICOES.md#r54--comparativa-por-ano-2025-e-2026) |

### Eixo K — Despesa, colunas calculadas e impressão (os seus cenários 11 e 13)

| Código | Muda | Prova |
|---|---|---|
| ✅ **R55** | Base com a coluna **%LB−%DE** visível (acesso 17), por RCA e depois por Produto | **confirmado:** %LB − 33,516 com RL > 0, senão 0, em 5.508 de 5.508 produtos; por RCA já coberto pelo R01 — [medição](MEDICOES.md#r55--coluna-lbde-agrupado-por-produto) |
| ✅ **R56** | **Col Calculada**: criar uma coluna de contagem de clientes distintos (positivação) | **confirmado:** COUNT conta também quem só devolveu; `Rec.Liq. − CMV Liq.` = Lucro Bruto; as colunas saem como "NOVOCAMPO"; a exclusão pela tela não grava — limpa por DELETE — [medição](MEDICOES.md#r56--col-calculada-contagem-de-clientes-e-rl--cmv-líq) |
| ✅ **R57** | **Imprimir** no cenário-base | **confirmado:** escolha RELATÓRIO ou GRÁFICO; o relatório é a grade da tela (5 páginas, 275 RCAs, rodapé igual ao R01), sem nova consulta — [medição](MEDICOES.md#r57--imprimir-no-cenário-base) |

### Eixo L — Escala e base

| Código | Muda | Prova |
|---|---|---|
| ✅ **R58** | **Todas as filiais**, **01/09 a 30/11/2026**, agrupar por **Produto** | **6 min 15 s** (consulta 5 min 8 s), 7.289 produtos, 8 filiais; a filial 1 dá ORA-02019 pelo dblink (R58a) — [medição](MEDICOES.md#r58--oito-filiais-setembro-a-novembro2026-por-produto) |
| ✅ **R59** | Cenário-base na base **Minas Rural**, com uma filial de lá | rodado na filial 10 (11 s), com exportação (19 RCAs, fórmulas conferidas) e **sem monitor**; as regras por base (1401, depto 14, sem o fornecedor 3478) ficam documentadas pelo fonte, não medidas. A web bate com esta exportação (23/12/2026) — [medição](MEDICOES.md#r59--cenário-base-no-minas-rural-sem-monitor) |
| ✅ **R60** | Minas Rural, faturamento **sem FCont**, 15 filiais, 1-Filial + 19-Departamento + 20-Seção, novembro/2026 | a seção 1401 sai do faturamento e o departamento 14 sai do estoque. Confirmado, e a web bate — [medição](MEDICOES.md#r60-r61-e-r62--estoque-e-seção-1401-no-minas-rural-sem-monitor) |
| ✅ **R61** | O R60 com **FCont** marcado | com FCont a seção 1401 volta ao faturamento, com o custo contábil (não zera), e o departamento 14 volta ao estoque. Confirmado, e a web bate — [medição](MEDICOES.md#r60-r61-e-r62--estoque-e-seção-1401-no-minas-rural-sem-monitor) |
| ✅ **R62** | O R60 com Tipo análise = **VENDA** (faturado e não faturado) | o CMV zerado da seção 1401 no ramo de venda. Confirmado, e a web bate; saiu com o CFOP do FCont preenchido — [medição](MEDICOES.md#r60-r61-e-r62--estoque-e-seção-1401-no-minas-rural-sem-monitor) |
| ✅ **R63** | Época, o R01 com quatro **colunas calculadas criadas na web**: Clientes, Mix, Receita Líq. ÷ Peso Br. e Receita Líq. ÷ Clientes | se a 9815 lê o que a web grava. Confirmado: apura as três primeiras com os mesmos números e ignora a "só na web" |

---

## 5. Os seus exemplos, cenário a cenário

| Seu exemplo | Onde está no roteiro | Observação do fonte |
|---|---|---|
| 1. Rentabilidade por RCA | R01 | o cenário-base |
| 2. Cliente e cliente principal | R20, R21 | o join do cliente principal pode perder linhas |
| 3. Produto, departamento, seção, categoria | R22–R25, R42 | peso e preço unitário só por produto fazem sentido |
| 4. Fornecedor e comprador | R26–R29 | o "Exclusivo" vem de uma tabela da Época |
| 5. Região, UF, praça, rota | R30–R33 | |
| 6. Curva ABC | R47–R50 | **cinco cortes configuráveis** (A–E), mais X, e não só A/B/C |
| 7. Análise de desconto | R01 + R22 + R20 | a 9815 tem %desconto por linha; o **ranking contra a média** é recurso novo da web |
| 8. Devolução por motivo | R38 | o `UDevolucaoPorMotivo.pas` **não é chamado desta aba**, só do DRE. Aqui, motivo é um agrupamento |
| 9. Comparativo de períodos | R51–R54 | **não existe %AH nesta aba.** Na web será recurso novo, e vai para o `DIVERGENCIAS.md` como pedido |
| 10. Meta × realizado | **fora desta aba** | `UMetaRCA`/`UGeraMetaRCA` são da aba **2.4-META GA**. Proponho uma rotina separada depois |
| 11. Resultado após despesa | R55 | `PercLbMenosDesp` não existe no fonte; o equivalente é a coluna **%LB−%DE** |
| 12. Preço médio e mix | R22 | o mix é a coluna **% Part.** sobre a receita líquida |
| 13. Relatório executivo | R57 | o impresso é o ponto de partida; o resumo para a diretoria é recurso novo |

---

## 6. Por onde começar

A ordem que rende mais por cenário:

1. **R00a–R00f**: sem eles faltam rótulos e acessos para ler o resto.
2. **R01, R07, R02**: fecham as fórmulas e as três fontes de dados.
3. **R17**: decide se a base OFF entra no escopo.
4. **R19–R22**: as dimensões mais usadas.
5. O resto em qualquer ordem.

Por cenário eu devolvo: o SQL do monitor confrontado com o fonte, as fórmulas conferidas contra a
exportação por script (meio centavo de tolerância), e a regra registrada no levantamento,
confirmada ou corrigida.
