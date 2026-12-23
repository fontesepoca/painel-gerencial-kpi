# Relatório Pré-Compra — o que cada campo do papel quer dizer

O relatório sai em **Exportar ▸ Imprimir** no Simulador de Preço. Ao abrir o quadro, o simulador já gera o
relatório e mostra "contando as folhas…" por alguns segundos; depois, o número exato de folhas, o mesmo do
diálogo de impressão (Gabriel, 21/12/2026; antes o quadro mostrava uma estimativa, que errava com várias
filiais). Imprimir usa essas folhas, sem pedir de novo. Ele leva todos os produtos da consulta,
de todas as páginas: até 3 produtos por folha A4 deitada. Cada produto traz o seu título, a **faixa dos
grupos** (Últ. compra, Estoque, Compra, Reforma…), **4 linhas por filial** e uma linha de **TOTAL**.
As 4 linhas da filial (Gabriel, 21/12/2026) são: os **rótulos da linha 1** (preto, 6pt, em negrito),
os **números da linha 1**, os **rótulos da linha 2** e os **números da linha 2** — o olho lê o nome da
coluna logo acima do número. O TOTAL vem sem rótulos, logo abaixo da última filial. Os números saem
em 8pt.

**De onde vêm os dados, e por quanto tempo ficam** (Gabriel, 23/12/2026). O relatório só é buscado no clique em
Imprimir: ele leva custo, margem, faturamento e contatos do fornecedor, e só quem vai imprimir recebe. A API lê todos os
produtos da consulta numa vez só, até 1.000 (antes eram páginas de 100, uma depois da outra); a grade continua de 100 em
100. Ao cancelar ou depois de imprimir, a resposta sai da memória do navegador na hora, e nada é gravado nele. Spec, com as
medições e a referência de como era: [2026-12-23-simulador-relatorio-mais-rapido-design.md](../../superpowers/specs/2026-12-23-simulador-relatorio-mais-rapido-design.md).
Por que a tela continua contando as folhas ao abrir o quadro: [POR_QUE_A_IMPRESSAO_NAO_MUDOU.md](POR_QUE_A_IMPRESSAO_NAO_MUDOU.md).

**Quantos produtos por folha.** Medido em 21/12/2026: um produto leva 21mm mais 12,1mm por filial, e a
folha tem 180mm para os produtos. Quando o próximo produto quase cabe, a folha leva um **aperto**: a
entrelinha encolhe de 1,15 até 1,0, de 5 em 5%, só o necessário para ele entrar (Gabriel, 21/12/2026:
"reduzir aos poucos, sem alterar a visualização"). A letra, as cores e as larguras não mudam. Com isso:

| Filiais do produto | Produtos por folha |
|---|---|
| 1 a 3 | 3 |
| 4 a 6 | 2 (com 6, aperto de 35%) |
| 7 ou mais | 1 |

Os 21mm incluem o TOTAL com os títulos de cada soma (Gabriel, 21/12/2026), que tem a altura de uma
filial. Antes dos títulos eram 16mm, e cabiam 3 produtos de 4 filiais e 2 de 7.

Com produtos de filiais diferentes na mesma folha, a conta é a soma das alturas. Até 18/12/2026 a conta
não tinha os rótulos em cada filial: com 6 filiais ela punha 3 produtos por folha e o terceiro saía
sozinho na página seguinte (2, 1, 2, 1…). A sobra de
altura de cada folha (Gabriel, 17/12/2026, rascunho com 3 retângulos) vai primeiro para um vão
pequeno e igual acima de cada produto (até 3mm), e o resto para as linhas das filiais (até 15mm por
filial; era 2,5): cada produto ocupa o seu pedaço da folha. Uma folga de 6mm fica sempre embaixo,
para nada encostar na margem. Spec: [2026-12-15-simulador-relatorio-pre-compra-design.md](../../superpowers/specs/2026-12-15-simulador-relatorio-pre-compra-design.md).

**De onde vem cada número.** O que a grade do simulador já mostra sai no papel com o **mesmo valor da
tela** (regra do Gabriel, 15/12/2026). O que a grade não tem vem do SQL da 9815 (tracer de 15/12/2026).
Nas tabelas abaixo, **"da grade"** e **"da 9815"** dizem qual é qual.

**Linha dupla.** Cada coluna da linha da filial tem dois campos: o de cima (linha 1) e o de baixo
(linha 2). Na tabela das colunas, cada um tem a sua linha, com o nome que sai no papel.

**Para o comprador (17/12/2026).** Este documento é a versão técnica. A mesma explicação, sem nome de
tabela, está no simulador: **⋯ ▸ Tabela gabarito**, com busca por campo. O texto mora em
`client-new-kpi/lib/gabaritoDoRelatorio.ts`, e a sp78 garante que toda coluna que o papel imprime tem a
sua linha lá. Coluna nova no papel: explicar aqui e no gabarito. O **Imprimir** do painel abre o gabarito
inteiro em `/simulador-preco/gabarito`: folhas A4 em pé, preto no branco, com a amostra de cada cor do
papel (os tons são os do `globals.css`, e a sp78 confere).

---

## 1. O cabeçalho da folha

| Nome da coluna | Significado sem abreviação | Explicação |
|---|---|---|
| Contato | Contato do fornecedor | O representante do fornecedor (`PCFORNEC.REPRES`). |
| (telefones) | Telefone do representante e telefone do fabricante | `PCFORNEC.TELREP` e `PCFORNEC.TELFAB`, lado a lado. |
| Emissão | Data e hora da emissão | Quando o relatório foi gerado. |
| Página X de Y | Número da folha e total de folhas | Conta as folhas do relatório inteiro. Cada fornecedor começa numa folha nova. |
| Forn | Fornecedor | Código e nome do fornecedor dos produtos da folha. |
| Pz Pgto | Prazo de pagamento | A descrição do plano de pagamento padrão do fornecedor (`PCFORNEC.CODPARCELA` → `PCPARCELASC.DESCRICAO`). |
| Frete ☐ CIF ☐ FOB | Tipo de frete: custo, seguro e frete (CIF) ou livre a bordo (FOB) | Duas caixas em branco, para marcar à mão na negociação. |
| Cenário da reforma | Cenário da Reforma Tributária | O cenário escolhido no simulador (por exemplo, 2026 Oficial RFB). Vale para toda a faixa Reforma da folha. |
| Região | Região de preço | A região de preço da consulta. Uma só quando todas as filiais usam a mesma; senão, por filial ("F7: 1 · F27: 83"). |

## 2. O título de cada produto

| Nome da coluna | Significado sem abreviação | Explicação |
|---|---|---|
| (código e descrição) | Código e descrição do produto | Em destaque, no começo do bloco do produto. |
| PesoBr | Peso bruto | Peso bruto da unidade, em quilos (`PCPRODUT.PESOBRUTO`). Da 9815. |
| Repos | Tempo de reposição | Dias que o fornecedor leva para repor (`PCPRODUT.TEMREPOS`). Da 9815. |
| Cx | Unidades por caixa | Quantas unidades vêm na caixa de compra (`PCPRODUT.QTUNITCX`). Da 9815. |
| Palet | Caixas por palete | Total de caixas num palete (`PCPRODFILIAL.QTTOTPAL`). Da 9815. |
| Alt | Altura do palete | Quantas camadas o palete tem (`PCPRODFILIAL.ALTURAPAL`). Da 9815. |
| Las | Lastro do palete | Quantas caixas cabem numa camada (`PCPRODFILIAL.LASTROPAL`). Da 9815. |
| Pick | Capacidade do picking | Quanto cabe no endereço de separação. Filial com WMS: a soma das capacidades em `PCPRODUTPICKING`; sem WMS: `PCPRODUT.CAPACIDADEPICKING`. Da 9815. |
| Pis/Cof | Situação do PIS e da COFINS na entrada | RET = retido; D/C = débito e crédito; ND = não definido na tributação de entrada (`PCTABTRIBENT.PISCOFINSRETIDO`). Da 9815. |

Os campos do título saem logo depois do nome, na mesma linha, e vêm da primeira filial do produto que
tiver esses dados.

## 3. As colunas de cada filial

As colunas estão na ordem do papel, da esquerda para a direita. O fundo de cada coluna diz a etapa da
leitura (ver a seção 5).

| Nome da coluna | Significado sem abreviação | Explicação |
|---|---|---|
| **Fil** | Filial | Código da filial, em negrito e 10pt, numa célula que ocupa as 4 linhas da filial, rótulos e números (Gabriel, 18 e 21/12/2026; antes ficava só na linha 1). **#2, #3…** embaixo do número, menor, marca a mesma filial de novo com outra tributação, como na grade; o TOTAL conta a filial uma vez. |
| **ICMS** (linha 1) | Situação do ICMS | A chave natural do produto na filial (`PCPRODFILIAL.CHAVENATURAL`), por exemplo ST. Da 9815. |
| **%CKT** (linha 2) | Percentual CKT | `PCPRODFILIAL.PERC_CKT`, o mesmo percentual que a 9815 mostra. Da 9815. |
| **Cla** (grupo "Últ. compra") | Classe do produto | A classe do produto na filial; se a filial não tiver, a classe geral do produto (`NVL(PCPRODFILIAL.CLASSE, PCPRODUT.CLASSE)`). Da 9815. |
| **Ult.Pr** | Último preço de compra | O último preço de compra da filial (`PCEST.VLULTPCOMPRA`). Da grade. |
| **Valor** (linha 1) | Valor da última entrada | Preço unitário da última nota de entrada (`PCEST.VALORULTENT`). Da 9815. |
| **Data** (linha 2) | Data da última entrada | Data da última nota de entrada (`PCEST.DTULTENT`). Da 9815. |
| **Qde** (linha 1) | Quantidade da última entrada | Quantas unidades entraram na última nota (`PCEST.QTULTENT`). Da 9815. |
| **C.Méd.F** (linha 2) | Custo médio financeiro | O custo financeiro do estoque (`PCEST.CUSTOFIN`). É a base da margem (MC). Da 9815. |
| **Atual** (linha 1) | Quantidade vendida no mês atual | Venda líquida do mês corrente, até ontem (data mart da 9815, desde 17/12/2026). Da grade. |
| **P.Pend** (linha 2) | Pedido pendente | Quantidade já pedida ao fornecedor e ainda não entregue (`PCEST.QTPEDIDA`). Da 9815. |
| **(mês −1)** (linha 1) | Quantidade vendida no mês anterior | Sai com o nome do mês, por exemplo "Nov". Venda líquida (venda − devolução) pela data da nota, do data mart da 9815. Da grade. |
| **Tr:** (linha 2) | Em trânsito | Quantidade em trânsito (`PCEST.QTTRANSITO`). Da 9815. |
| **(mês −2)** (linha 1) | Quantidade vendida dois meses atrás | Por exemplo "Out". Venda líquida, do data mart. Da grade. |
| **G. Mês** (linha 2) | Giro do mês | Média vendida por mês nos três meses fechados: (mês −1 + mês −2 + mês −3) ÷ 3. Da grade. Igual à da 9815, sem o filtro de comprador ([DIVERGENCIAS.md nº 16](DIVERGENCIAS.md#16-a-venda-do-mês-vem-do-data-mart-como-na-9815--15122026-refeita-em-17122026)). |
| **(mês −3)** | Quantidade vendida três meses atrás | Por exemplo "Set". Venda líquida, do data mart. Da grade. |
| **Res** (linha 1) | Estoque reservado | Quantidade reservada (`PCEST.QTRESERV`). Da grade. |
| **Cobe.R** (linha 2) | Cobertura no ritmo do mês | Disp ÷ (venda até ontem ÷ dias úteis passados × dias úteis do mês), em meses ("4,3 m"). "—" = antes do 5º dia útil ou filial sem calendário; "s/vnd" = nada vendido no mês até ontem. Fica no lugar do Furo, que na 9815 dá sempre 0 ([DIVERGENCIAS.md nº 19](DIVERGENCIAS.md#19-o-furo-sai-do-papel-e-a-cobertura-no-ritmo-entra-no-lugar--17122026)). Conta do simulador; ver a seção 6. |
| **Disp** (linha 1) | Estoque disponível | Estoque gerencial − reservado − bloqueado (`PCEST`). Pode ser negativo. Da grade. |
| **Avar** (linha 2) | Avaria | Quantidade avariada / indenizada (`PCEST.QTINDENIZ`). Da 9815. |
| **Cobe** (linha 1) | Cobertura de estoque | Quantos meses o disponível dura no giro dos 3 meses fechados: Disp ÷ G. Mês, em meses ("6,5 m"). "s/giro" = tem estoque e não vendeu nada nos três meses. Conta do simulador (não existe na 9815); ver a seção 6. A cobertura no ritmo fica na Cobe.R. |
| **Venc** (linha 2) | Estoque vencido | Unidades com validade vencida nos endereços do WMS (`PCESTENDERECO`, validade dos últimos 10 anos). Da 9815. |
| **PV** (linha 1) | Preço de venda | Preço de venda 1 da tabela de preço da região da filial (`PCTABPR.PVENDA1`). Da 9815. |
| **MC** (linha 2) | Margem de contribuição | (1 − C.Méd.F ÷ PV) × 100. Sai 100,00 quando o custo é zero. Da 9815. |
| **Fut** (linha 1) | Preço futuro simulado | O preço de venda que o simulador calcula: custo calculado ÷ índice, com as edições da tela. Da grade. |
| **Fin** (linha 2) | Preço final simulado | O preço futuro mais o ST. Da grade. |
| **%IPI** (linha 1) | Percentual do IPI | Alíquota do IPI na entrada. Da grade. |
| **%ST** (linha 2) | Percentual da substituição tributária | Percentual do ST na entrada. Da grade. |
| **%IVA** | Percentual do IVA (margem de valor agregado) | O IVA do ST da última entrada (`PCEST`). Da grade. |
| **Qde** (linha 1, Compra) | Quantidade negociada | A quantidade que o comprador digitou na tela. Com "-" quando não há (Gabriel, 21/12/2026). |
| **Bonif** (linha 2, Compra) | Quantidade bonificada | A bonificação digitada, se houver. |
| **Preço** (Compra) | Custo de compra negociado | O custo de compra digitado na grade (o NET, sem ST). |
| **%** (Verba) | Verba em percentual | A verba % digitada. |
| **R$** (Verba) | Verba em reais por unidade | A verba fixa digitada, em R$ por unidade. |
| **CBS %** (linha 1) | Percentual da Contribuição sobre Bens e Serviços | A alíquota efetiva da CBS no cenário da reforma. Da grade (calculadora da Receita). |
| **CBS R$** (linha 2) | Valor da Contribuição sobre Bens e Serviços | A CBS em reais por unidade. Da grade. |
| **IBS %** (linha 1) | Percentual do Imposto sobre Bens e Serviços | A alíquota efetiva do IBS no cenário. Da grade. |
| **IBS R$** (linha 2) | Valor do Imposto sobre Bens e Serviços | O IBS em reais por unidade. Da grade. |
| **NET / dep.** | Preço líquido depois da reforma | A base de saída depois da reforma, sem a CBS e o IBS. Da grade. |
| **GROSS / dep.** | Preço bruto depois da reforma | O preço novo depois da reforma, com a CBS e o IBS. Da grade. |
| **Dif %** (linha 1) | Diferença percentual | (Preço depois da reforma − preço antes) ÷ preço antes. Da grade. |
| **Dif R$** (linha 2) | Diferença em reais | Preço depois da reforma − preço antes. Da grade. |
| **— (motivo)** | Por que a reforma não foi calculada | Quando a linha não tem cálculo, as colunas da Reforma dão lugar a um motivo curto: Sem tributação RTC, Calculadora indisponível, Sem resposta da calculadora, Inconsistência. |

## 4. A linha TOTAL

| Nome da coluna | Significado sem abreviação | Explicação |
|---|---|---|
| Vendas (Atual e os três meses), P.Pend, Tr:, G. Mês | Soma das filiais | Cada filial entra **uma vez**, mesmo quando aparece em duas linhas (#2). |
| Res, Disp, Avar, Venc | Soma das filiais | Idem: uma vez por filial. |
| Cobe e Cobe.R | As duas coberturas do produto | Cobe = Σ Disp ÷ Σ G. Mês; Cobe.R = Σ Disp ÷ Σ Ritmo, só das filiais que já têm ritmo ("—" se nenhuma tem). Cada filial uma vez. |
| Qde e Bonif (Compra) | Soma do que foi negociado | Somam **todas** as linhas, inclusive as #2. |

## 5. As cores

**Fundo da coluna: a etapa da leitura**, da esquerda para a direita.

| Etapa | Colunas | Fundo |
|---|---|---|
| Hoje | Fil até PV·MC | sem cor |
| Simulado | Fut / Fin | verde claro |
| Tributação | %IPI, %ST, %IVA | cinza claro |
| Negociação | Compra e Verba | azul claro |
| Reforma | CBS até Dif | lilás claro |

**Cor do número: só o que pede ação.** O resto fica preto.

| Onde | Cor | Quando |
|---|---|---|
| Cobe e Cobe.R | vermelho | menos de 1 mês de estoque (risco de faltar) |
| Cobe e Cobe.R | âmbar | mais de 3 meses, ou "s/giro" (estoque parado). Cada uma com a sua cor. |
| Fut e Fin | verde / vermelho | abaixo / acima do PV de hoje |
| Dif % e Dif R$ | verde / vermelho | a reforma barateia / encarece |
| Compra e Verba | azul | o que o comprador digitou |

**O TOTAL (Gabriel, 21/12/2026).** Como cada filial, o TOTAL tem 4 linhas: os títulos da linha 1, as
somas da linha 1, os títulos da linha 2 e as somas da linha 2. Os títulos aparecem só nas colunas que o
TOTAL soma: os meses, Res, Disp, Cobe e a Qde da Compra; P.Pend, Tr:, G. Mês, Cobe.R, Avar, Venc e a
Bonif. O rótulo "TOTAL" ocupa as 6 primeiras colunas, centralizado. O que o TOTAL não preenche vira duas
caixas de "Anotações:" para escrever à mão: de PV · MC até Tributação e do Preço da Compra até o fim da
Reforma. O TOTAL FORNECEDOR, no fim, segue o mesmo desenho.

**Tudo centralizado (Gabriel, 21/12/2026).** Nos produtos e no TOTAL, os dados ficam no meio da célula,
debaixo do título da coluna. O resumo do fornecedor, no fim, continua com os números à direita.

**Zero sai como "-" (Gabriel, 21/12/2026).** Nos produtos e no TOTAL, a célula que sairia zerada ("0",
"0,00", "0,0000", "0,00%") sai com um traço no meio da célula, para o olho achar logo o que tem número. Compra e Verba sem nada
digitado também saem com o traço. As outras células vazias continuam vazias (não há o dado), e a
cobertura, a data e os textos ficam como estão.

**Cor por linha (Gabriel, 18/12/2026; substitui as filiais alternadas em branco e cinza de 16/12).** A
linha 1 de cada coluna — no título e nos números de cada filial e do TOTAL — leva um fundo mais escuro
(cinza semitransparente, `rgb(0 0 0 / 0.07)`, que deixa a cor da etapa aparecer); a linha 2 fica sem fundo.
O olho liga o título ao número pela cor: "Cobe" (escuro) com o número da Cobe, "Venc" (claro) com o seu.

**Linhas.** Fio fino entre as colunas. Fio fino entre a linha 1 e a linha 2, no título e em cada filial.
Fio mais forte (0,3mm, cinza escuro) entre uma filial e outra. Fio mais grosso entre uma etapa e outra. Fio
preto em cima de cada produto.

## 6. Giro e cobertura: as contas e por que são as certas

Explicação pedida pelo Gabriel em 17/12/2026. Vale para a grade e para o papel a partir da implementação da
spec [2026-12-17-simulador-giro-e-cobertura-design.md](../../superpowers/specs/2026-12-17-simulador-giro-e-cobertura-design.md).
Exemplo: produto 65118 na filial 7, produção, 17/12/2026 (sp75).

**Venda do mês.** Soma o que saiu na filial no mês, pela data da nota, menos o que o cliente devolveu.
Vem do data mart da 9815 (`TAB_GER_DM_FAT_PROD`).
Está correta porque bate unidade por unidade com o `PCMOV`. O `PCEST` jogou 216 unidades de
setembro em agosto e não descontava a devolução (sp74).

**Disponível (Disp).** Estoque gerencial − reservado − bloqueado: é o que dá para vender hoje. No exemplo,
11.355.
Vem do `PCEST`, em tempo real, que é a foto certa do estoque. O reservado já tem dono e o bloqueado não
sai, então os dois ficam de fora.

**Giro do mês (G. Mês).** Média da venda líquida dos 3 últimos meses fechados: (Set 876 + Out 1.392 +
Nov 2.988) ÷ 3 = 1.752.
O mês atual fica de fora porque ainda está pela metade. Se entrasse, puxaria a média para baixo e faria o
estoque parecer durar mais.

**Cobertura (Cobe).** Disp ÷ G. Mês: quantos meses o estoque dura no ritmo normal dos últimos 3 meses.
11.355 ÷ 1.752 = **6,5 meses**.
É a medida estável, que não oscila com um dia bom ou ruim. Com a fonte antiga, o mesmo produto mostrava 6,7.

**Ritmo do mês.** Venda do mês até ontem ÷ dias úteis já passados × dias úteis do mês, contando os dias
úteis da `PCDIASUTEIS` (o mesmo calendário da 9815). 1.524 ÷ 12 × 21 = 2.667 por mês.
Conta dias úteis, não corridos, para o fim de semana não derrubar a projeção. Só aparece a partir do 5º
dia útil, para dois dias bons no começo do mês não dispararem a conta.

**Cobertura no ritmo (Cobe ritmo na grade, Cobe.R no papel).** Disp ÷ Ritmo: quantos meses o estoque dura se o mês continuar
vendendo como está. 11.355 ÷ 2.667 = **4,3 meses**.
Mostra o "agora" que a média esconde. Aqui, o produto vende acima da média, e o estoque acaba antes do que
a Cobe sugere.

**Linha TOTAL do produto.** Soma os Disp, soma os G. Mês (ou os ritmos) das filiais, e só então divide.
Não é a média das coberturas, para uma filial pequena com 30 meses não distorcer o total. Cada filial conta
uma vez, mesmo com duas tributações (#2).

**Por que, no conjunto, é o jeito certo.**
- As vendas são as mesmas da 9815 e do movimento real, conferidas em produção pela sp74.
- O estoque é o de agora.
- As duas coberturas respondem as duas perguntas do comprador: quanto o estoque dura no normal e quanto
  dura no ritmo atual.


## 7. O resumo do fornecedor

Depois do último produto de cada fornecedor, o papel traz o resumo da 9815 (spec
`2026-12-18-simulador-resumo-do-fornecedor-design.md`). Os blocos, na ordem:

| Bloco | O que mostra | De onde |
|---|---|---|
| **TOTAL FORNECEDOR:** | a soma dos produtos impressos, nas colunas da linha TOTAL | as linhas do papel |
| **RESUMO FATURAMENTO** | por filial, o mês atual e os três anteriores: RL(Fat) sem CKT, CMV, %LB, Peso, RL/Kg e %CKT | data mart da pré-compra |
| **RESUMO DE VERBAS / ESTOQUE** | verbas vencidas e a vencer, estoque a custo e a preço de venda, e os meses de estoque em R$ e em quantidade | data mart da pré-compra; o disponível e a venda em unidades, como a Cobe |
| **RESUMO ESTOQUE** | o estoque por filial × ICMS (ST ou D/C) × PIS/COFINS (D/C ou RETIDO), com o subtotal da filial e o TOTAL FORNECEDOR => | estoque e preço da região da sessão |
| **RESUMO IMPOSTOS** | por filial × tipo de operação × PIS/COFINS, o mês atual e os dois anteriores: Faturado, CMV, %LB, ST, %ST, PIS/COF e %P/C | faturamento menos devoluções |

- **O fornecedor inteiro (R1):** os quatro blocos de baixo olham todos os produtos do fornecedor nas
  filiais da consulta, não só os produtos impressos. Só a linha TOTAL FORNECEDOR segue o filtro.
- **As folhas:** o resumo começa na folha do último produto, se cabe. O Resumo Estoque e o Resumo
  Impostos podem continuar na folha seguinte, sempre entre filiais, com o cabeçalho de novo e
  "(continuação)". Os outros blocos não se partem. Cada fornecedor começa numa folha nova.
- **Os meses de estoque** são novidade nossa: DIVERGENCIAS nº 21. As contas da 9815 copiadas de
  propósito (o CKT nas contas, o DPK do mês anterior): nº 22.
- **Sem dados:** o bloco mostra "Sem movimento no período".
