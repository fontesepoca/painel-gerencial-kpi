# Relatório Pré-Compra — o que cada campo do papel quer dizer

O relatório sai em **Exportar ▸ Imprimir** no Simulador de Preço. Ele leva todos os produtos da consulta,
de todas as páginas: até 3 produtos por folha A4 deitada (2 quando o produto tem 6 filiais ou mais).
Cada produto traz o seu título, o **seu cabeçalho das colunas** (repetido em todo produto, para ninguém
se perder), uma **linha dupla por filial** e uma linha de **TOTAL**. Os números saem em 8pt. A sobra de
altura de cada folha (Gabriel, 17/12/2026, rascunho com 3 retângulos) vai primeiro para um vão
pequeno e igual acima de cada produto (até 3mm), e o resto para as linhas das filiais (até 15mm por
filial; era 2,5): cada produto ocupa o seu pedaço da folha. Uma folga de 6mm fica sempre embaixo,
para nada encostar na margem. Spec: [2026-12-15-simulador-relatorio-pre-compra-design.md](../../superpowers/specs/2026-12-15-simulador-relatorio-pre-compra-design.md).

**De onde vem cada número.** O que a grade do simulador já mostra sai no papel com o **mesmo valor da
tela** (regra do Gabriel, 15/12/2026). O que a grade não tem vem do SQL da 9815 (tracer de 15/12/2026).
Nas tabelas abaixo, **"da grade"** e **"da 9815"** dizem qual é qual.

**Linha dupla.** Cada coluna da linha da filial tem dois campos: o de cima (linha 1) e o de baixo
(linha 2). Na tabela das colunas, cada um tem a sua linha, com o nome que sai no papel.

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
| **Fil** | Filial | Código da filial. **#2, #3…** ao lado marca a repetição da mesma tributação na mesma filial, como na grade. |
| **ICMS** (linha 1) | Situação do ICMS | A chave natural do produto na filial (`PCPRODFILIAL.CHAVENATURAL`), por exemplo ST. Da 9815. |
| **%CKT** (linha 2) | Percentual CKT | `PCPRODFILIAL.PERC_CKT`, o mesmo percentual que a 9815 mostra. Da 9815. |
| **Cla** (grupo "Últ. compra") | Classe do produto | A classe do produto na filial; se a filial não tiver, a classe geral do produto (`NVL(PCPRODFILIAL.CLASSE, PCPRODUT.CLASSE)`). Da 9815. |
| **Ult.Pr** | Último preço de compra | O último preço de compra da filial (`PCEST.VLULTPCOMPRA`). Da grade. |
| **Valor** (linha 1) | Valor da última entrada | Preço unitário da última nota de entrada (`PCEST.VALORULTENT`). Da 9815. |
| **Data** (linha 2) | Data da última entrada | Data da última nota de entrada (`PCEST.DTULTENT`). Da 9815. |
| **Qde** (linha 1) | Quantidade da última entrada | Quantas unidades entraram na última nota (`PCEST.QTULTENT`). Da 9815. |
| **C.Méd.F** (linha 2) | Custo médio financeiro | O custo financeiro do estoque (`PCEST.CUSTOFIN`). É a base da margem (MC). Da 9815. |
| **Atual** (linha 1) | Quantidade vendida no mês atual | Vendido no mês corrente, até hoje (`PCEST.QTVENDMES`). Da grade. |
| **P.Pend** (linha 2) | Pedido pendente | Quantidade já pedida ao fornecedor e ainda não entregue (`PCEST.QTPEDIDA`). Da 9815. |
| **(mês −1)** (linha 1) | Quantidade vendida no mês anterior | Sai com o nome do mês, por exemplo "Nov" (`PCEST.QTVENDMES1`). Da grade. |
| **Tr:** (linha 2) | Em trânsito | Quantidade em trânsito (`PCEST.QTTRANSITO`). Da 9815. |
| **(mês −2)** (linha 1) | Quantidade vendida dois meses atrás | Por exemplo "Out" (`PCEST.QTVENDMES2`). Da grade. |
| **GMês** (linha 2) | Giro do mês | Média vendida por mês nos três meses anteriores: (mês −1 + mês −2 + mês −3) ÷ 3. Da grade. A 9815 tira essa conta de outra tabela; a diferença está no [DIVERGENCIAS.md nº 16](DIVERGENCIAS.md#16-a-venda-do-mês-vem-do-pcest--15122026). |
| **(mês −3)** | Quantidade vendida três meses atrás | Por exemplo "Set" (`PCEST.QTVENDMES3`). Da grade. |
| **Res** (linha 1) | Estoque reservado | Quantidade reservada (`PCEST.QTRESERV`). Da grade. |
| **Furo** (linha 2) | Furo de estoque | Sempre 0: na 9815 a conta do furo também dá sempre zero (ver o comentário no SQL). |
| **Disp** (linha 1) | Estoque disponível | Estoque gerencial − reservado − bloqueado (`PCEST`). Pode ser negativo. Da grade. |
| **Avar** (linha 2) | Avaria | Quantidade avariada / indenizada (`PCEST.QTINDENIZ`). Da 9815. |
| **Cob.** (linha 1) | Cobertura de estoque | Quantos meses o disponível dura no giro: Disp ÷ GMês, em meses ("1,8 m"). "s/giro" = tem estoque e não vendeu nada nos três meses. Conta do simulador (nova, não existe na 9815). |
| **Venc** (linha 2) | Estoque vencido | Unidades com validade vencida nos endereços do WMS (`PCESTENDERECO`, validade dos últimos 10 anos). Da 9815. |
| **PV** (linha 1) | Preço de venda | Preço de venda 1 da tabela de preço da região da filial (`PCTABPR.PVENDA1`). Da 9815. |
| **MC** (linha 2) | Margem de contribuição | (1 − C.Méd.F ÷ PV) × 100. Sai 100,00 quando o custo é zero. Da 9815. |
| **Fut** (linha 1) | Preço futuro simulado | O preço de venda que o simulador calcula: custo calculado ÷ índice, com as edições da tela. Da grade. |
| **Fin** (linha 2) | Preço final simulado | O preço futuro mais o ST. Da grade. |
| **%IPI** (linha 1) | Percentual do IPI | Alíquota do IPI na entrada. Da grade. |
| **%ST** (linha 2) | Percentual da substituição tributária | Percentual do ST na entrada. Da grade. |
| **%IVA** | Percentual do IVA (margem de valor agregado) | O IVA do ST da última entrada (`PCEST`). Da grade. |
| **Qde** (linha 1, Compra) | Quantidade negociada | A quantidade que o comprador digitou na tela. Em branco quando não há, para escrever à mão. |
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
| Vendas (Atual e os três meses), P.Pend, Tr:, GMês | Soma das filiais | Cada filial entra **uma vez**, mesmo quando aparece em duas linhas (#2). |
| Res, Disp, Furo, Avar, Venc | Soma das filiais | Idem: uma vez por filial. |
| Cob. | Cobertura de estoque do produto | Disp total ÷ GMês total. |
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
| Cob. | vermelho | menos de 1 mês de estoque (risco de faltar) |
| Cob. | âmbar | mais de 3 meses, ou "s/giro" (estoque parado) |
| Fut e Fin | verde / vermelho | abaixo / acima do PV de hoje |
| Dif % e Dif R$ | verde / vermelho | a reforma barateia / encarece |
| Compra e Verba | azul | o que o comprador digitou |

**Linhas.** Fio fino entre as colunas. Fio mais grosso entre uma etapa e outra. Fio preto em cima de cada
produto. Nenhum fio entre as duas linhas da mesma filial.
