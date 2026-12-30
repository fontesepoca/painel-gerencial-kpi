# Relatório Pré-Compra — o que cada campo do papel quer dizer

O relatório sai em **Exportar ▸ Imprimir** no Simulador de Preço. Ao abrir o quadro, o simulador já gera o
relatório e mostra "contando as folhas…" por alguns segundos; depois, o número exato de folhas, o mesmo do
diálogo de impressão (Gabriel, 21/12/2026; antes o quadro mostrava uma estimativa, que errava com várias
filiais). Imprimir usa essas folhas, sem pedir de novo. Ele leva todos os produtos da consulta,
de todas as páginas: até 2 produtos por folha A4 deitada (Gabriel, 23/12/2026; eram 3).

**O desenho de cada produto** (Gabriel, 30/12/2026: "mais fluida, letras menores e padronizadas", mesclando o papel da 9815 com
o nosso). À esquerda fica o **painel do produto**: código, nome, os oito dados da 9815 e espaço em branco. À direita, as
colunas: no topo, só os **grupos** (Estoque, Compra, Verba…); em cada filial, **o nome em cima do seu valor**, em quatro linhas
(nomes, valores, nomes, valores); o **TOTAL**, do mesmo jeito; e, embaixo, as **Anotações**, com linhas para escrever à mão. A
letra é uma só, Arial: 7pt nos valores, 5,8pt nos nomes e 6,5pt nos grupos. Até 30/12/2026 eram 9pt, sem o painel e sem o NET.
Spec:
[2026-12-30-simulador-impressao-da-grade-mais-fluida-design.md](../../superpowers/specs/2026-12-30-simulador-impressao-da-grade-mais-fluida-design.md).

**O nome em cima de cada valor** (Gabriel, 30/12/2026: "Pode alterar para a versão com titulos - valores - titulos - valores").
No mesmo dia o papel chegou a ter os títulos uma vez, no topo de cada produto. Os dois nomes, a largura e o grupo de cada
coluna moram numa lista só (`COLUNAS_DO_PAPEL`, em `relatorio/formatoDoPapel.ts`), e o que vai escrito em cada célula, em
`relatorio/celulasDoPapel.ts`. Mudar o nome de lugar mexe no desenho (`BlocoDoProduto.tsx`) e nas alturas.

**Nenhum número sai cortado** (23/12/2026). O texto que não cabe na coluna diminui só o bastante para caber, até 55% da
letra. Na prática, são os valores de quatro dígitos com 4 casas e os totais de sete dígitos. O ICMS comprido
("TRIB-E18%/S18%") também diminui, para 5,5pt. Os nomes não diminuem: a coluna cabe o seu.

**De onde vêm os dados, e por quanto tempo ficam** (Gabriel, 23/12/2026). O relatório só é buscado no clique em
Imprimir: ele leva custo, margem, faturamento e contatos do fornecedor, e só quem vai imprimir recebe. A API lê todos os
produtos da consulta numa vez só, até 1.000 (antes eram páginas de 100, uma depois da outra); a grade continua de 100 em
100. Ao cancelar ou depois de imprimir, a resposta sai da memória do navegador na hora, e nada é gravado nele. Spec, com as
medições e a referência de como era: [2026-12-23-simulador-relatorio-mais-rapido-design.md](../../superpowers/specs/2026-12-23-simulador-relatorio-mais-rapido-design.md).
Por que a tela continua contando as folhas ao abrir o quadro: [POR_QUE_A_IMPRESSAO_NAO_MUDOU.md](POR_QUE_A_IMPRESSAO_NAO_MUDOU.md).

**Quantos produtos por folha.** No máximo 2 (Gabriel, 23/12/2026). Medido em 30/12/2026, a 7pt: a folha tem 179,5mm para os
produtos. Cada um leva 14,6mm (os grupos, o TOTAL e os fios) mais a altura das filiais e, no mínimo, 7mm de anotações.

| Filiais de cada produto | Produtos por folha | Altura de cada filial | Anotações de cada produto |
|---|---|---|---|
| 1 a 5 | 2 | 12,4mm | 12mm ou mais |
| 6 | 2 | 10,3mm | 12mm |
| 7 | 2 | 9,4mm | 8mm |
| 8 ou mais | 1 | até 12,4mm | metade do que sobra |

A altura da filial é a mesma nos dois produtos da folha, de 9,4 a 12,4mm. A filial com "#2" conta duas vezes. O que sobra vira anotações, dividido por igual;
um produto sozinho fica com metade da sobra. Quando o resumo do fornecedor entra na folha, ele ocupa parte das anotações, mas
cada produto fica com pelo menos 7mm. Com produtos de filiais diferentes, a conta é a soma das alturas (`montarFolhas`, em
`lib/relatorioPreCompra.ts`). O aperto da entrelinha, o respiro e o vão, que existiam até 30/12/2026, não existem mais. A
primeira spec do relatório: [2026-12-15-simulador-relatorio-pre-compra-design.md](../../superpowers/specs/2026-12-15-simulador-relatorio-pre-compra-design.md).

**De onde vem cada número.** O que a grade do simulador já mostra sai no papel com o **mesmo valor da
tela** (regra do Gabriel, 15/12/2026). O que a grade não tem vem do SQL da 9815 (tracer de 15/12/2026).
Nas tabelas abaixo, **"da grade"** e **"da 9815"** dizem qual é qual.

**Dois valores por coluna.** Cada coluna da filial tem dois campos: o de cima (linha 1) e o de baixo (linha 2), cada um com o
seu nome em cima. Na tabela das colunas, cada um tem a sua linha, com o nome que sai no papel.

**Para o comprador (17/12/2026).** Este documento é a versão técnica. A mesma explicação, sem nome de
tabela, está no simulador: **⋯ ▸ Tabela gabarito**, com busca por campo. O texto mora em
`client-new-kpi/lib/gabaritoDoRelatorio.ts`, e a sp78 garante que toda coluna que o papel imprime tem a
sua linha lá. Coluna nova no papel: explicar aqui e no gabarito. Desde 29/12/2026 ela confere também os nomes que a
grade usa e refaz os exemplos do Fut e do GROSS dep. com as contas do simulador. O **Imprimir** do painel abre o gabarito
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
| Com / Sem ICMS sobre a CBS | Qual conta da Reforma foi usada | No fim da linha do cenário (`TEXTO_ICMS_SOBRE_CBS`). "Com ICMS sobre a CBS (lei MG)": a CBS entra na base do ICMS e do ST. "Sem": não entra. Cada cenário tem a sua marca no quadro Parâmetros; no de 2026 sai sempre "Sem", porque a lei começa em 2027. |
| Região | Região de preço | A região de preço da consulta. Uma só quando todas as filiais usam a mesma; senão, por filial ("F7: 1 · F27: 83"). |

## 2. O painel do produto

| Nome da coluna | Significado sem abreviação | Explicação |
|---|---|---|
| (código e descrição) | Código e descrição do produto | Em destaque, no alto do painel. |
| PesoBr | Peso bruto | Peso bruto da unidade, em quilos (`PCPRODUT.PESOBRUTO`). Da 9815. |
| Repos | Tempo de reposição | Dias que o fornecedor leva para repor (`PCPRODUT.TEMREPOS`). Da 9815. |
| Cx | Unidades por caixa | Quantas unidades vêm na caixa de compra (`PCPRODUT.QTUNITCX`). É a do cadastro, a mesma Qt unid. cx da grade. Da 9815. |
| Palet | Caixas por palete | Normalmente, o total de caixas num palete (`PCPRODFILIAL.QTTOTPAL`). **Em revisão** (28/12/2026): em alguns produtos não é igual a lastro × altura. Da 9815. |
| Alt | Altura do palete | Quantas camadas o palete tem (`PCPRODFILIAL.ALTURAPAL`). Da 9815. |
| Las | Lastro do palete | Quantas caixas cabem numa camada (`PCPRODFILIAL.LASTROPAL`). Da 9815. |
| Pick | Capacidade do picking | Quanto cabe no endereço de separação. Filial com WMS: a soma das capacidades em `PCPRODUTPICKING`; sem WMS: `PCPRODUT.CAPACIDADEPICKING`. Da 9815. |
| Pis/Cof | Situação do PIS e da COFINS na entrada | RET = retido; D/C = débito e crédito; ND = não definido na tributação de entrada (`PCTABTRIBENT.PISCOFINSRETIDO`). Da 9815. |

O painel fica à esquerda das colunas, como na 9815, com o espaço de baixo em branco para escrever. Os dados vêm da primeira
filial do produto que tiver esses dados.

## 3. As colunas de cada filial

As colunas estão na ordem do papel, da esquerda para a direita. O fundo é a cor da filial (ver a seção 5), e um
fio mais grosso separa as etapas: hoje, simulado, tributação, negociação e reforma. São 24 colunas, com dois números cada (o
de cima e o de baixo). Cla, a Verba em R$ e o GROSS dep. ficam embaixo desde 23/12/2026, quando entrou também a coluna do
P.Revista e P.Oferta. A CBS e o IBS viraram uma coluna só, a **Alíquota Efetiva**, em 29/12/2026. Em 30/12/2026 (Gabriel) entrou
o **NET**, ao lado do Ult.Pr, com o **ST ult ent** embaixo dele: antes o ST ficava embaixo do %IVA, longe do custo a que pertence.
A largura de cada coluna cabe o seu conteúdo comum em Arial 7pt.

| Nome da coluna | Significado sem abreviação | Explicação |
|---|---|---|
| **Fil** | Filial | Código da filial, em negrito e 9pt, numa célula que ocupa as duas linhas da filial (Gabriel, 18/12/2026). **#2, #3…** embaixo do número, menor, marca a mesma filial de novo com outra tributação, como na grade; o TOTAL conta a filial uma vez. |
| **ICMS** (linha 1) | Situação do ICMS | A chave natural do produto na filial (`PCPRODFILIAL.CHAVENATURAL`), por exemplo ST. Da 9815. |
| **%CKT** (linha 2) | Percentual CKT | `PCPRODFILIAL.PERC_CKT`, o mesmo percentual que a 9815 mostra. Da 9815. |
| **Ult.Pr** (linha 1) | Último preço de compra | O último preço de compra da filial (`PCEST.VLULTPCOMPRA`). Da grade. |
| **Cla** (linha 2) | Classe do produto | A classe do produto na filial; se a filial não tiver, a classe geral do produto (`NVL(PCPRODFILIAL.CLASSE, PCPRODUT.CLASSE)`). Da 9815. |
| **NET** (linha 1) | Custo de compra sem o ST | O **NET (sem ST)** da grade (Gabriel, 30/12/2026): Ult.Pr − ST ult ent, com 4 casas (`compraDaLinha(...).net`, em `lib/stEntrada.ts`). Com o NET digitado na grade, sai o digitado, que aparece também em Compra › Preço. Sem custo no cadastro, fica vazio. |
| **ST ult ent** (linha 2) | Valor da substituição tributária de entrada | O ST em R$ por unidade: a coluna **ST entrada** da grade (Gabriel, 23/12/2026). Sem edição, `VLULTPCOMPRA × %ST`; com o NET digitado, o ST desse NET. Já está dentro do custo de compra. Não é o ST de saída, que soma no Fin. Não é o `PCEST.VLSTULTENT`. |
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
| **Cobe.R** (linha 2) | Cobertura no ritmo do mês | Disp ÷ (venda até ontem ÷ dias úteis passados × dias úteis do mês), em meses ("4,3 m"). "—" = antes do 5º dia útil ou filial sem calendário; "s/vnd" = nada vendido no mês até ontem. Fica no lugar do Furo, que na 9815 dá sempre 0 ([DIVERGENCIAS.md nº 19](DIVERGENCIAS.md#19-o-furo-sai-do-papel-e-a-cobertura-no-ritmo-entra-no-lugar--17122026)). Conta do simulador, a **Meses de estoque pela venda deste mês** da grade; ver a seção 6. |
| **Disp** (linha 1) | Estoque disponível | Estoque gerencial − reservado − bloqueado (`PCEST`). Pode ser negativo. Da grade. |
| **Avar** (linha 2) | Avaria | Quantidade avariada / indenizada (`PCEST.QTINDENIZ`). Da 9815. |
| **Cobe** (linha 1) | Cobertura de estoque | Quantos meses o disponível dura no giro dos 3 meses fechados: Disp ÷ G. Mês, em meses ("6,5 m"). "s/giro" = tem estoque e não vendeu nada nos três meses. Conta do simulador (não existe na 9815), a **Meses de estoque pela média de 3 meses** da grade; ver a seção 6. A cobertura no ritmo fica na Cobe.R. |
| **Venc** (linha 2) | Estoque vencido | Unidades com validade vencida nos endereços do WMS (`PCESTENDERECO`, validade dos últimos 10 anos). Da 9815. |
| **PV** (linha 1) | Preço de venda | Preço de venda 1 da tabela de preço da região da filial (`PCTABPR.PVENDA1`). Da 9815. |
| **MC** (linha 2) | Margem de contribuição | (1 − C.Méd.F ÷ PV) × 100. Sai 100,00 quando o custo é zero. Da 9815. |
| **P.Revista** (linha 1) | Preço revista | O preço revista da tabela de preço da região da filial (`PCTABPR.PRECOREVISTA`), com 2 casas, como o PV. Sem cadastro, "-". Da grade (Gabriel, 23/12/2026). |
| **P.Oferta** (linha 2) | Preço oferta | A oferta que vale hoje para o produto na filial e na região dela (`PCPRECOPROM.PRECOFIXO`), com 2 casas. Com mais de uma, a de **maior** preço. Sem oferta nessa região, "-". Da grade. A regra está no [DIVERGENCIAS.md](DIVERGENCIAS.md), entrada 24. |
| **Fut** (linha 1) | Preço futuro simulado, sem o ST | O preço de venda antes da reforma: custo calculado ÷ índice, com o custo e os percentuais da tela (`calcular`, em `lib/simuladorPreco.ts`). A verba e a bonificação não entram. Conta da grade, que mostra só o Fin. |
| **Fin** (linha 2) | Preço final simulado, com o ST | O Fut mais o ST de saída (`PCTABPR.VLST`, ou o digitado no quadro). É o **Preço antes reforma** da grade. |
| **%IPI** (linha 1) | Percentual do IPI | Alíquota do IPI na entrada. Da grade. |
| **%ST** (linha 2) | Percentual da substituição tributária de entrada | (1 + IVA) × alíquota interna − alíquota externa, com os percentuais da última entrada (`PCEST`): o % embaixo da ST entrada da grade. Até 23/12/2026 era o `PERCST` do cadastro, como na 9815 ([DIVERGENCIAS.md](DIVERGENCIAS.md), entrada 23). |
| **%IVA** (linha 1) | Percentual do IVA (margem de valor agregado) | O IVA do ST da última entrada (`PCEST`). Da grade. |
| **Qde** (linha 1, Compra) | Quantidade negociada | A quantidade negociada, sempre em unidades, mesmo quando foi digitada em caixas, camadas ou paletes (28/12/2026). Em branco quando não há, para escrever à mão (Gabriel, 30/12/2026). |
| **Bonif** (linha 2, Compra) | Unidades bonificadas | A bonificação digitada, se houver. Na grade é a coluna **Un. bonificadas** (até 29/12/2026, Qtd. bonificada). |
| **Preço** (Compra) | Custo de compra negociado | O custo de compra digitado na grade (o NET, sem ST). |
| **%** (linha 1, Verba) | Verba total em percentual | A soma da Verba %, do Sell in % e do Sell out % digitados (`verbaTotalPct`, em `lib/verbaTotal.ts`; 30/12/2026). É só a soma: no preço, a verba entra sobre a base escolhida (NET ou GROSS), e o sell in e o sell out, sempre sobre o NET. |
| **R$** (linha 2, Verba) | Verba em reais por unidade | A verba fixa digitada, em R$ por unidade. |
| **Alíquota Efetiva** (linha 1) | CBS e IBS somados, em % | A alíquota da CBS (Contribuição sobre Bens e Serviços) mais a do IBS (Imposto sobre Bens e Serviços), já com a redução, no cenário da reforma (`aliquotaEfetiva`, em `lib/reformaDaLinha.ts`). É a **Alíquota efetiva** da grade. |
| **CBS+IBS R$** (linha 2) | CBS e IBS somados, em reais | A CBS e o IBS da venda, em reais por unidade (`valorDaCbsEDoIbs`). Não é o crédito da compra (a aba Custo da grade). |
| **NET dep.** (linha 1) | Preço líquido depois da reforma | A base de saída: custo líquido + margem, sem os impostos da venda (CBS, IBS, ICMS, PIS, COFINS e ST). É o **NET depois reforma** da grade. |
| **GROSS dep.** (linha 2) | Preço bruto depois da reforma | O preço novo, com todos os impostos da venda: NET dep. + ICMS + PIS + COFINS + CBS + IBS + ST. É o **Preço sugerido sistema** da grade (Gabriel, 29/12/2026). |
| **Dif %** (linha 1) | Diferença percentual | (GROSS dep. − Fin) ÷ Fin. Da grade. |
| **Dif R$** (linha 2) | Diferença em reais | GROSS dep. − Fin. Da grade. |
| **— (motivo)** | Por que a reforma não foi calculada | Quando a linha não tem cálculo, as colunas da Reforma dão lugar a um motivo curto: Sem tributação RTC, Calculadora indisponível, Sem resposta da calculadora, Inconsistência. |

## 4. A linha TOTAL

O nome de cada soma sai em cima dela, com "T." na frente (Gabriel, 23/12/2026): T.Disp é a soma do Disp. Cobe e Cobe.R são
divisão, e não soma, e saem sem o "T.". O **TOTAL FORNECEDOR** usa o mesmo desenho, com as colunas alinhadas às dos produtos,
só os grupos do que ele soma e sem as coberturas.

| Nome da coluna | Significado sem abreviação | Explicação |
|---|---|---|
| Vendas (Atual e os três meses), P.Pend, Tr:, G. Mês | Soma das filiais | Cada filial entra **uma vez**, mesmo quando aparece em duas linhas (#2). |
| Res, Disp, Avar, Venc | Soma das filiais | Idem: uma vez por filial. |
| Cobe e Cobe.R | As duas coberturas do produto | Cobe = Σ Disp ÷ Σ G. Mês; Cobe.R = Σ Disp ÷ Σ Ritmo, só das filiais que já têm ritmo ("—" se nenhuma tem). Cada filial uma vez. |
| Qde e Bonif (Compra) | Soma do que foi negociado | Somam **todas** as linhas, inclusive as #2. |

## 5. As cores

**Fundo: a cor da filial** (Gabriel, 23/12/2026; antes a cor era da etapa da coluna). Cada filial tem a **sua cor padrão**, a
mesma em todos os produtos e em qualquer consulta, seja qual for a ordem ou as outras filiais do relatório:

| Filial | 7 | 12 | 24 | 25 | 27 | 34 |
|---|---|---|---|---|---|---|
| Cor | azul-céu | amarelo | lilás | verde-limão | rosa | turquesa |

A cor sai só do código da filial: é o resto da divisão por 8, um `MOD(codfilial, 8)` (`corDaFilial`, em
`lib/relatorioPreCompra.ts`). Não há lista para manter: filial nova já nasce com a sua cor. O cinza e o areia são os dois
restos que as seis do simulador não usam. Duas filiais só têm a mesma cor quando os códigos diferem por um múltiplo de 8 (a
12 e a 28, por exemplo), o que não acontece entre as seis. A "#2" usa a cor da filial.

**Bem mais suave desde 30/12/2026** (Gabriel: "deixe elas bem mais suaves, bastante"). A cor cheia fica só na célula da Fil. O
resto da linha leva a mesma cor misturada com branco: 28% no primeiro produto da folha e 60% no segundo, para um não se
confundir com o outro. Compra e Verba são brancas, para escrever à mão. O TOTAL, o TOTAL FORNECEDOR, os grupos e as Anotações não têm
cor.

**O fundo não se confunde com o número.** Os números coloridos são vermelhos, verdes, âmbar e azuis, então nenhuma filial
tem o fundo de uma dessas cores: azul, verde e laranja puros saíram da paleta. A sp67 mede, lendo o CSS: contraste mínimo
de 5 e distância de cor entre cada fundo e cada número.

**Cor do número: só o que pede ação.** O resto fica preto. Os quatro tons escureceram em 23/12/2026 para se lerem
sobre a cor mais forte da paleta (contraste mínimo de 5, conferido pela sp67).

| Onde | Cor | Quando |
|---|---|---|
| Cobe e Cobe.R | vermelho | menos de 1 mês de estoque (risco de faltar) |
| Cobe e Cobe.R | âmbar | mais de 3 meses, ou "s/giro" (estoque parado). Cada uma com a sua cor. |
| Fut e Fin | verde / vermelho | abaixo / acima do PV de hoje |
| Dif % e Dif R$ | verde / vermelho | a reforma barateia / encarece |
| Compra e Verba | azul | o que o comprador digitou |

**Nome cinza, valor preto (Gabriel, 30/12/2026).** O nome sai pequeno e cinza, encostado no valor dele, que é preto nas duas
linhas. O fundo mais escuro da linha 1, de 18/12/2026, saiu.

**Números à direita.** Nomes e números ficam à direita da coluna, como na 9815, com as casas decimais uma embaixo da outra (de
21 a 30/12/2026 ficavam no meio).

**Zero sai como um traço claro (Gabriel, 21/12/2026).** Nos produtos e no TOTAL, a célula que sairia zerada ("0", "0,00",
"0,0000", "0,00%") sai com um traço, para o olho achar logo o que tem número. **Compra e Verba** sem nada digitado saem em
branco, para escrever à mão (Gabriel, 30/12/2026). As outras células vazias continuam vazias (não há o dado).

**Linhas.** Fio fino entre os grupos de colunas e entre uma filial e outra; fio mais grosso entre uma etapa e outra. Não há fio
entre as colunas do mesmo grupo. Fio preto em cima e embaixo de cada produto e embaixo dos grupos.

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

**Cobertura (Meses de estoque pela média de 3 meses na grade, Cobe no papel).** Disp ÷ G. Mês: quantos meses o estoque dura no ritmo normal dos últimos 3 meses.
11.355 ÷ 1.752 = **6,5 meses**.
É a medida estável, que não oscila com um dia bom ou ruim. Com a fonte antiga, o mesmo produto mostrava 6,7.

**Ritmo do mês.** Venda do mês até ontem ÷ dias úteis já passados × dias úteis do mês, contando os dias
úteis da `PCDIASUTEIS` (o mesmo calendário da 9815). 1.524 ÷ 12 × 21 = 2.667 por mês.
Conta dias úteis, não corridos, para o fim de semana não derrubar a projeção. Só aparece a partir do 5º
dia útil, para dois dias bons no começo do mês não dispararem a conta.

**Cobertura no ritmo (Meses de estoque pela venda deste mês na grade, Cobe.R no papel).** Disp ÷ Ritmo: quantos meses o estoque dura se o mês continuar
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
| **RESUMO IMPOSTOS** | por filial × tipo de operação × PIS/COFINS, o mês atual e os dois anteriores: Faturado, CMV, %LB, ST, %ST, PIS/COF e %P/C (os percentuais ficam em branco nos subtotais e no total). A PIS/COF do começo da linha é a tributação (D/C ou RETIDO); a de cada mês, o valor do PIS | faturamento menos devoluções |

- **O fornecedor inteiro (R1):** os quatro blocos de baixo olham todos os produtos do fornecedor nas
  filiais da consulta, não só os produtos impressos. Só a linha TOTAL FORNECEDOR segue o filtro.
- **As folhas:** o resumo começa na folha do último produto, se cabe. O Resumo Estoque e o Resumo
  Impostos podem continuar na folha seguinte, sempre entre filiais, com o cabeçalho de novo e
  "(continuação)". Os outros blocos não se partem. Cada fornecedor começa numa folha nova.
- **Nenhum número cortado (Gabriel, 23/12/2026).** No Faturamento e no Impostos cada coluna tem a
  largura do seu número (`LARGURAS_DO_FATURAMENTO_MM` e `LARGURAS_DO_IMPOSTO_MM`): até 9.999.999 no
  faturado e no CMV, e o ICMS comprido inteiro, a 7 pt. O que passa disso diminui, em vez de sair
  cortado. Antes as colunas eram todas iguais, e 1.494.306 saía "1.494.30".
- **Os meses de estoque** são novidade nossa: DIVERGENCIAS nº 21. As contas da 9815 copiadas de
  propósito (o CKT nas contas, o DPK do mês anterior): nº 22.
- **Sem dados:** o bloco mostra "Sem movimento no período".
