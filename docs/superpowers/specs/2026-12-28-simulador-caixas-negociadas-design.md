# Simulador de preço: caixas negociadas e a conversão entre caixa e unidade

**Data:** 28/12/2026. **Pedido de:** Gabriel. **Tamanho:** mudança média, só no front. **Branch:**
`feat/calculadora-preco-rtc`. **Situação:** aprovada pelo Gabriel em 28/12/2026 e implementada no mesmo dia.

> **Mudou em 30/12/2026:** o Gabriel pediu a Qt unid. cx **fixa**. Saíram a C3, a C4, a C5, a C15, a C18 e, na C14 e na C16, a parte
> da Qt unid. cx. A C6 vale para o pré-pedido reaberto. O aviso da C12 passou a ser "A caixa tem 24: use 24 ou 48."

## Para quê

A compra é negociada em caixa fechada. Com caixa de 24, a quantidade é 24 ou 48, nunca 25. Hoje a grade mostra a caixa
(Qt unid. cx), mas aceita qualquer quantidade, e o comprador faz a conta de cabeça. E às vezes o vendedor informa que a
caixa mudou antes de o cadastro ser atualizado.

## O que existe hoje

- **A 9815 trabalha em unidades.** O `INSERT` do pré-pedido grava a `QTPEDIDA`, e o item não guarda caixa. A caixa só
  aparece na consulta da impressão, calculada com a `QTUNITCX` do cadastro (`qt_sug_cx`), que arredonda para cima a
  quantidade que não fecha.
- **Nos tracers da 9815 não há** troca da caixa pela tela nem trava de quantidade quebrada. As duas regras são novas.
- **A caixa é do produto, não da filial.** Nos 533 produtos dos fornecedores 234 e 1 (homologação, 28/12/2026), ela é a
  mesma em todas as filiais, sempre inteira e maior que zero. Em 18 deles é 1: caixas e unidades são o mesmo número.
- **A grade e o quadro do produto (F2) gravam no mesmo campo.** A regra tem de valer nos dois.

## Como fica

| Qt unid. cx | Cx por palete, Lastro, Altura | **Caixas negociadas** | Qtd. negociada | Situação |
|---|---|---|---|---|
| 24 | como hoje | 2 | 48 | fecha |
| 24 | | | 25, em vermelho | não grava: "24 ou 48" |
| **12** (cadastro: 24) | | 4 | 48 | a caixa mudou, as unidades ficaram |
| **36** (cadastro: 24) | | 1,33, em âmbar | 48, em âmbar | não fecha: "36 ou 72" |

### Decisões do Gabriel

| # | Decisão |
|---|---|
| C1 | Coluna nova **"Caixas negociadas"**, à esquerda da Qtd. negociada. Digitar um lado preenche o outro |
| C2 | A Qtd. negociada só aceita **múltiplo da caixa** |
| C3 | A **Qt unid. cx é editável, só na tela**: nada vai ao banco nem ao navegador |
| C4 | Trocada a caixa, **as unidades ficam** e as caixas são recalculadas, como a 9815 faria |

### Propostas do Claude, já mostradas ao Gabriel

| # | Decisão | Por quê |
|---|---|---|
| C5 | A caixa trocada vale para **todas as filiais** do produto | É do produto, como na `PCPRODUT` |
| C6 | Trocada a caixa, se a quantidade não fecha, a linha fica em **aviso e não entra no carrinho**. Nada é arredondado sozinho | Arredondar aumentaria a compra sem o comprador pedir |
| C7 | A **Qtd. bonificada continua livre**, em unidades | Pode vir da divisão da bonificação total e sair quebrada |
| C8 | O **quadro do produto (F2)** segue a mesma regra | Grava no mesmo campo: sem isso, o 25 entraria por lá |
| C9 | A linha **Total** mostra também as caixas | A caixa é a mesma nas filiais, então a soma faz sentido |
| C10 | **Pré-pedido reaberto:** a quantidade gravada é mantida, só com o aviso | A caixa trocada não foi guardada, e a compra já foi feita assim |
| C11 | O **papel não muda**: o "Cx" continua o do cadastro | A troca é só da tela |

### Detalhes novos, para conferir na aprovação

| # | Decisão | Por quê |
|---|---|---|
| C12 | Quantidade que não fecha: borda vermelha e, embaixo do campo, **"24 ou 48"**. A dica completa: "A caixa tem 24: use 24 ou 48, ou troque a Qt unid. cx." Abaixo de uma caixa, só "24" | A saída aparece sem precisar passar o mouse |
| C13 | Ao sair do campo com um valor recusado, **volta o valor que estava lá quando ele entrou** | Ao digitar 245, o 24 passa pela regra no meio do caminho. Sem isso, ficariam 24 unidades que ninguém pediu |
| C14 | As caixas aceitam só número **inteiro**; a Qt unid. cx, inteiro **de 1 para cima**. Fora disso, vermelho e não grava | Meia caixa não existe |
| C15 | Caixa trocada: borda azul, como os outros campos editados, e a dica "Cadastro: 24". **Apagar o campo volta ao cadastro**; Esc também | O mesmo jeito dos outros campos da grade |
| C16 | No Tab: Caixas negociadas, Qtd. negociada e o resto como hoje. A **Qt unid. cx fica fora do Tab**: edita-se com o mouse | Trocar a caixa é raro, e o Tab não deve parar nela em toda linha |
| C17 | O quadro (F2) mostra as caixas embaixo da Qtd. negociada ("2 cx de 24"), mas **não edita a caixa** | O quadro é sem rolagem, e a caixa se troca na grade |
| C18 | A caixa trocada **conta como edição**: entra no aviso ao sair, no "Descartar edições" e no "Desfazer". Voltar **uma linha** ao SQL não mexe nela | Ela é do produto, não daquela filial |
| C19 | Quem **já está no carrinho** não muda. Para adicionar de novo pela grade ou pelo quadro, a quantidade tem de fechar | O item do carrinho é uma cópia do momento em que entrou |

## A conta

- **Unidades = caixas × caixa. Caixas = unidades ÷ caixa.** A quantidade guardada é sempre a de unidades, no campo que já
  existe. As caixas são calculadas para mostrar, com até 2 casas quando não fecham.
- **Fecha** quando o resto da divisão é zero. Caixa vazia ou menor que 1 no cadastro conta como 1: aceita
  qualquer quantidade inteira.
- **Os dois valores sugeridos** são o múltiplo de baixo e o de cima. Se o de baixo for zero, só o de cima.
- **Total:** unidades somadas ÷ caixa do produto.
- As contas usam `lib/decimalExato.ts`, como as outras da Compra.

Preço, verba, totais da negociação e carrinho continuam usando as unidades. Nenhuma conta deles muda.

## Abordagens

| | Como | A favor | Contra |
|---|---|---|---|
| **A (recomendada)** | Guardar só as unidades, como hoje. A caixa trocada fica numa lista por produto, na memória da tela | Um valor só para cada coisa: as filiais não têm como divergir. É a `QTUNITCX` da `PCPRODUT`, só que da tela | Mais um estado na página para limpar junto com os outros |
| B | Copiar a caixa trocada em cada linha do produto | Usa a estrutura das edições que já existe | O mesmo dado repetido em até seis filiais, como uma coluna da `PCPRODUT` copiada na `PCPRODFILIAL`. Uma troca contaria como seis edições |
| C | Guardar as caixas e calcular as unidades | A quantidade sempre fecharia | Contraria a C4 e a 9815, e mexeria em carrinho, termo e pré-pedido |

**A API não confere a caixa.** Ela continua exigindo quantidade inteira e maior que zero. A caixa trocada vem da própria
tela, e o servidor não teria com o que comparar. É uma regra de compra, não de permissão.

## O que muda no código

- **Regra nova, pura e testada**, em `lib/caixasNegociadas.ts`: converter, dizer se fecha e sugerir os dois valores.
- **Grade:** a coluna nova na posição 28. A Compra vai para 15 colunas (20 a 34), e tudo depois da coluna anda uma posição:
  Entrada 35–40, Custo 41–43, Saída 44–49, Preço 50–53, Reforma 54–62. São 62 células por linha.
- **Carrinho:** a trava entra na regra única que decide se a linha pode entrar (`motivoParaNaoEntrar`), usada pela grade,
  pelo quadro e pela montagem do pré-pedido reaberto. Só a grade e o quadro informam a caixa: sem ela, a regra não confere
  se fecha. É assim que a quantidade gravada volta inteira ao carrinho da alteração (C10).
- **API, banco e SQL:** nada.
- **Biblioteca nova:** nenhuma.

## Fora do escopo

- Gravar a caixa trocada no banco ou corrigir o cadastro.
- Mostrar caixas no carrinho, no termo, no pré-pedido e no papel.
- Fechar palete, ou sugerir quantidade pelo giro.

## Validação

- **Teste novo, `sp105`,** escrito antes do código: conversão nos dois sentidos; 25, 245 e 10 com caixa de 24; caixa 1;
  caixa trocada para 12 e para 36; todas as filiais; Total; produto novo; carrinho recusando a linha que não fecha;
  pré-pedido reaberto mantendo a quantidade.
- **Testes de posição** acompanham a coluna nova: `sp31`, `sp32`, `sp64`, `sp82`, `sp97`, `sp99`, `sp104`. O `sp97` também
  deixa de dizer que a Qt unid. cx é só leitura.
- **Na tela:** os dois temas, as duas leituras, Tab e setas, e o quadro sem rolagem.
- **Documentos:** `CALCULADORA_RTC.md` (seção nova e a da Qt unid. cx, que hoje diz que a quantidade não é conferida) e
  `DIVERGENCIAS.md`, item 25, com as duas regras que a 9815 não tem.
