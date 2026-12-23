# Relatório Pré-Compra: cor por filial, 2 produtos por folha e letra de 9 pt

**Data:** 23/12/2026 · **Pedido:** Gabriel · **Situação:** aprovado em 23/12/2026, com os dois desenhos na conversa.

## O pedido

- "CORES - Não mais por etapas / Por filial. Uma cor por filial, e variando as cores da paleta por produto."
- "trazer 2 ITENS POR PÁGINA na impressão da GRID e - AUMENTAR FONTE"

Vale só para o papel (**Exportar ▸ Imprimir** no Simulador). A grade na tela, a impressão do pré-pedido, os números e o
banco não mudam.

## Decisões

| # | Decisão | O que substitui |
|---|---|---|
| C1 | **A cor é da filial, padrão**: a mesma em qualquer consulta, "independente da ordem". São 8 cores, e a da filial é o resto do código por 8. A filial "#2" usa a cor da filial | A cor por etapa, de 15/12/2026, e a primeira versão deste dia, em que a cor seguia a ordem das filiais consultadas |
| C2 | **O tom alterna por produto na folha:** o primeiro claro, o segundo forte | — |
| C3 | A linha 1 continua mais escura (18/12/2026), agora sobre o tom da filial | — |
| C4 | Os títulos dos grupos ficam todos no mesmo cinza. O fio mais grosso entre as etapas continua | O tom de cada etapa no título |
| C5 | TOTAL, TOTAL FORNECEDOR e Anotações ficam sem cor de filial | — |
| C6 | Vermelho, verde, âmbar e azul dos números escurecem, para passar de 5 de contraste no fundo mais forte, e **nenhum fundo tem a cor de um número** | Os tons de 15/12/2026 |
| C7 | **Até 2 produtos por folha** | 3 (16/12/2026) |
| C8 | **Letra de 9 pt** nos números; o resto do produto cresce na mesma proporção | 8 pt (16/12/2026) |
| C9 | **23 colunas em vez de 26, sem tirar informação:** Cla desce para baixo do Ult.Pr, Verba R$ para baixo da Verba % e GROSS dep. para baixo do NET dep. | As três em colunas próprias, com a linha 2 vazia |
| C10 | No TOTAL e no TOTAL FORNECEDOR, o título de cada soma leva **"T."** na frente (T.Disp, T.G.Mês). Cobe e Cobe.R não: são divisão, não soma | Os mesmos títulos das filiais |
| C11 | **ST ult ent** na linha 2 da %IVA, que estava vazia: o valor da ST entrada da grade. O %ST passa a ser o % dessa mesma conta. A coluna vai de 10,4 para 11,9 mm; o 1,5 sai de PV (0,7), CBS e IBS (0,4 cada) | %ST do cadastro (`PERCST`), sem o valor |
| C12 | **P.Revista e P.Oferta** numa coluna nova (24ª), ao lado de PV e MC, a 9 pt. A largura vem da folga e do Ult.Pr, do Fut, do Preço e da Verba R$, cujos valores raros diminuem. "Últ. compra" e "Última entrada" viram um título só | Usar as duas células vazias, longe do PV (embaixo do mês e do Preço negociado); baixar a letra |

O resumo do fornecedor, no fim, continua em 7 pt: são até 25 colunas, e ele já ocupa a largura toda.

## O que a medição mudou (23/12/2026, fornecedor 234, 6 filiais, 147 produtos)

| # | Achado | O que ficou |
|---|---|---|
| M1 | Com o aperto de antes (entrelinha até 1,0), 2 produtos de 6 filiais passavam da folha por 0,85 mm. Seis filiais é a empresa inteira, o caso mais comum | O aperto máximo vai até 0,95: 2 por folha até 6 filiais |
| M2 | A 8 pt, cerca de 700 células já saíam cortadas (Dif % sem o "%", ICMS "TRIB-E", cobertura sem o "m") | As larguras seguem os textos reais, e o que não couber diminui, até 5 pt, em vez de sair cortado |
| M3 | As folhas de produto do 234 vão de 67 para 74 (as duas contas sobre os mesmos 147 produtos) | — |
| M4 | **Já existia:** no resumo do fornecedor (7 pt), os totais acima de 1 milhão perdiam o último dígito ("1.494.30" em vez de 1.494.306), no Faturamento e no Impostos, e o ICMS comprido saía cortado. As 24 colunas tinham todas a mesma largura | Corrigido a pedido do Gabriel (23/12/2026): cada coluna com a largura do seu número, e o que não couber diminui. No 234, nada cortado e nada diminuído |

## Por que as colunas mudaram

Pôr 2 produtos por folha libera altura, mas quem segura a letra é a **largura**: a 8 pt, as 26 colunas já somavam 284,6 dos
285 mm. As três células de baixo estavam vazias. Usá-las libera a largura que leva a letra a 9 pt.

**Alternativa recusada:** 10,5 pt sem a faixa da Reforma. Continua em aberto com o Marciley se a faixa sai do papel.

## A paleta

| Resto por 8 | Filial | Cor | Claro | Forte |
|---|---|---|---|---|
| 0 | 24 | lilás | `#f6f0ff` | `#eadeff` |
| 1 | 25 | verde-limão | `#ecfad5` | `#d7f0a6` |
| 2 | 34 | turquesa | `#dafcf9` | `#b2f3ee` |
| 3 | 27 | rosa | `#feeff4` | `#ffd9e6` |
| 4 | 12 | amarelo | `#fff3d0` | `#fce396` |
| 5 | — | cinza | `#f2f3f7` | `#e2e5ea` |
| 6 | — | areia | `#f8f2eb` | `#ede3d6` |
| 7 | 7 | azul-céu | `#e7f6fe` | `#c5ebff` |

Todos os fundos fortes têm a mesma claridade, então nenhuma filial atrapalha mais a leitura do que outra. O pior contraste,
entre os 16 fundos com a linha 1 por cima, passa de 5 nos quatro números: vermelho `#a01208`, verde `#0f5f3c`, âmbar
`#7a4504` e azul `#1a44c0`. A primeira paleta (azul, verde e laranja entre as cores) tinha o pior em 4,5 e punha número
verde em fundo verde, âmbar em laranja e azul em azul.

## O que se perde

- **Mais folhas** quando o produto tem 1 a 3 filiais: eram 3 produtos por folha, agora 2.
- **5 e 6 filiais ficam mais juntas:** para 2 produtos de 6 filiais caberem, a entrelinha chega a 0,96 (era 1,10 a 8 pt).
- **Impressora em preto e branco:** as cores viram cinzas parecidos. O número da filial em destaque e o fio entre as
  filiais continuam separando.

## Testes

- **sp67:** folhas (2 por folha), larguras a 9 pt, colunas, cores por filial, contraste e fio entre etapas.
- **sp78:** a aba "As cores" do gabarito e as colunas NET dep. e GROSS dep.
- **sp89:** o resumo do fornecedor continua cabendo nas folhas.
- Na tela, com as folhas de verdade: nenhum número cortado e nenhuma folha acima da altura.
