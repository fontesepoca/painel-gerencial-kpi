# Simulador de preço: alterar o pré-pedido com o que o comprador escolheu, e o termo gravado

**Situação:** aprovada pelo Gabriel em 29/12/2026 ("Aprovada, siga"). Etapa A implementada em 29/12/2026 e etapa B
em 30/12/2026. A tabela foi criada na homologação em 30/12/2026 (sp112).

**Gravação testada pelo Gabriel na homologação, 30/12/2026:** 44270 → 44271 → 44272 (65118 F7; 72, 7.200 e 3.600 unidades). Os três
termos foram gravados, e dos 55 campos de cada um só a quantidade muda; as condições voltaram na alteração, e o termo impresso saiu
com a quantidade certa.

**Com a negociação preenchida, na mesma homologação, 30/12/2026 (feito na tela pelo Claude, a pedido do Gabriel):** 44272 → 44273 com
NET 6,50, 72 bonificadas, verba 5% GROSS + R$ 0,05, cenário 2027, representante e frete; os 55 campos enviados voltaram iguais do banco.
44273 → 44274 mudando só a quantidade (3.600 → 1.440): tudo voltou na alteração, e no termo mudaram a quantidade e os três valores por
unidade média que dependem dela (as mesmas 72 bonificadas em menos unidades); por unidade paga, custo e crédito são iguais.

## 1. Por quê

Ao alterar um pré-pedido, só a quantidade, o plano de pagamento e as observações voltam. O resto do que o comprador
negociou abre no padrão, sem aviso. Visto na tela em 29/12/2026, na homologação:

| Produto 55044, filial 7 | NET | Total do pré-pedido |
|---|---|---|
| 44268 (gravado) | 20,000000 | 18.909,98 |
| 44269 (ao que tudo indica, a alteração do 44268) | 19,182043 (o preço de hoje) | 18.644,96 |

Era a regra aprovada em 09/12/2026 (D7 da spec de alterar e cancelar), porque nada disso era gravado. Em 29/12/2026 o
Gabriel mudou a regra: **"volte ao que o usuario escolheu"**.

O mesmo dado que falta para isso é o que falta para imprimir o **termo de negociação** pela consulta de pré-pedidos,
que o Gabriel pediu em 17/12/2026. Por isso as duas coisas ficam na mesma spec.

**O sucesso:**
- quem altera só a quantidade grava o pré-pedido novo com o mesmo preço, verba, bonificação e cenário do antigo;
- o termo de um pré-pedido gravado pode ser impresso de novo, igual ao que foi negociado, sem o carrinho.

## 2. Escopo

São duas etapas, e cada uma funciona sem a outra:

| Etapa | O que entrega | Precisa do DBA? |
|---|---|---|
| **A. O preço** | o NET negociado volta, e a tela avisa quando ele difere do de hoje | não |
| **B. O resto e o termo** | verba, bonificação, cenário, percentuais, região e condições voltam; o termo é impresso pela consulta | sim: uma tabela nova |

**Não entra:**
- mudar o que vai para o WinThor: a exportação continua a mesma;
- mandar a bonificação ou a verba para as colunas da `TAB_PRE_PEDIDO_ITEM` (a D4 da gravação continua);
- editar um termo já gravado: para mudar, altera-se o pré-pedido;
- criar o termo de pré-pedidos antigos ou da 9815.

**O que não pode acontecer:**
- o preço negociado mudar sem a tela dizer;
- o termo impresso não bater com os itens do pré-pedido;
- o pré-pedido ficar gravado sem o termo, ou o termo sem o pré-pedido;
- a alteração mexer nos Parâmetros que o comprador tem salvos.

## 3. Decisões

| # | Decisão | Quem, quando |
|---|---|---|
| T1 | Ao alterar, volta o que o comprador escolheu. **Substitui a D7** da spec de 14/12 em NET digitado, verba, bonificada, cenário e região | Gabriel, 29/12 |
| T2 | **Escolha é o que foi digitado.** O preço que o comprador não digitou veio do sistema, e continua vindo o de hoje, como na 9815. Se ele mudou desde a gravação, a tela avisa | proposta minha, aprovada com a spec em 29/12 |
| T3 | O NET digitado volta mesmo quando difere do de hoje, e a tela mostra os dois. Para usar o de hoje, apaga-se o campo, como em qualquer linha | proposta minha |
| T4 | Pré-pedido sem registro da etapa B (da 9815, ou da web antes dela): a tela **deduz** se o NET foi digitado (seção 5.1). Na dúvida, volta o gravado | proposta minha |
| T5 | Uma tabela nova do EPCTI, criada pelo DBA, só com `INSERT` | Gabriel, 17/12 |
| T6 | Uma linha por termo, com os dados num JSON (seção 4) | proposta minha |
| T7 | O número do termo gravado é pré-pedido + filial: `44272-F7`. Um segundo termo na mesma filial (outro cenário ou região) leva `-2` | proposta minha |
| T8 | Razão social, CNPJ, IE e endereço das partes são gravados com o termo. Se o cadastro mudar depois, o termo continua como foi assinado | proposta minha |
| T9 | Verba total e bonificação total da negociação voltam **já divididas** por produto, e não como total | proposta minha |
| T10 | Os parâmetros do cenário (alíquotas, crédito do Simples, ICMS sobre a CBS) voltam como estavam, **só dentro da alteração**. Os Parâmetros salvos do comprador não mudam | proposta minha |
| T11 | A região volta quando o pré-pedido tem uma filial. Com duas ou mais, a consulta só aceita a do vínculo: usa-se ela, com aviso se a gravada era outra | proposta minha |
| T12 | A margem e os percentuais digitados voltam na alteração, mas **não** saem na rota de impressão: o papel não os mostra | proposta minha |
| T13 | O termo só imprime se os itens dele ainda forem os do pré-pedido | proposta minha |
| T14 | Pré-pedido cancelado ou em digitação imprime o termo com uma faixa dizendo isso, como a folha do pré-pedido já faz com o cancelado | proposta minha |

## 4. Abordagens consideradas (etapa B)

| Abordagem | Como | Por que sim / por que não |
|---|---|---|
| **A. Uma tabela, uma linha por termo, JSON** (recomendada) | chave em colunas, o resto num `CLOB` com `IS JSON` | uma tabela e um `INSERT`. Um campo novo no termo não pede DBA. É o modelo da `TAB_WEB_PREFERENCIA_TELA`, que já funciona. Para relatório, `JSON_TABLE` lê os campos como colunas |
| B. Duas tabelas com uma coluna por campo | cabeçalho do termo e itens, mais de 40 colunas no item | consulta direta em SQL. Mas são mais de 40 binds em ordem, onde trocar dois de lugar grava errado sem dar erro, e cada campo novo exige `ALTER TABLE` |
| C. Colunas novas na `TAB_PRE_PEDIDO_ITEM` | verba, bonificada e cenário no item | DDL em tabela que a 9815 grava e apaga: descartada em 16/12 pelo mesmo motivo |

## 5. Etapa A: o preço

### 5.1 Como saber se o NET foi digitado

O item gravado tem o NET, o ST de entrada e os percentuais do ST, mas não diz se o NET foi digitado. Dá para deduzir,
porque as duas contas são diferentes (a de `lib/stEntrada.ts`):

- **preço do sistema:** o ST é calculado sobre o **custo** (NET + ST);
- **NET digitado:** o ST é calculado sobre o **NET**.

Exemplo, 65120 F25, com 27,68% de ST: o mesmo NET de 3,197064 grava ST 1,223655 (custo 4,420719) se veio do sistema, e
0,884947 (custo 4,082011) se foi digitado.

A regra, para cada item, na ordem:

| # | Situação | O que volta |
|---|---|---|
| 1 | O NET gravado é igual ao de hoje | nada a fazer: a linha abre sem edição |
| 2 | O ST gravado só bate com a conta do sistema | o preço de hoje, com o aviso de que mudou (T2) |
| 3 | O ST gravado bate com a conta do digitado, ou com as duas (produto sem ST) | o NET gravado, como digitado, com o aviso (T3, T4) |

A tolerância é de 0,0002, porque o ST e o IPI são gravados com 4 casas. O caso 3 cobre o 44268 na filial 7, que não tem
ST. Sem ST o custo é igual ao NET nas duas contas, então voltar como digitado não muda o custo.

**Limite conhecido:** sem ST, um preço do sistema que mudou desde a gravação também volta como digitado. É o lado
seguro: o preço gravado não muda calado, e o aviso mostra o de hoje. Na etapa B isso acaba, porque o registro diz se foi
digitado.

### 5.2 Na tela

Um aviso amarelo embaixo da faixa "Alterando o pré-pedido", no mesmo desenho do "não voltaram":

```
⚠ 2 preços do pré-pedido são diferentes dos de hoje (Custo NET, sem ST):
  55044 AMAC DOWNY 1,5LT (filial 7): ficou o do pré-pedido, 20,0000 (hoje é 19,182043).
  65120 … (filial 25): o preço do sistema mudou de 3,197064 para 3,2500. Ficou o de hoje.
  Para usar o de hoje, apague o Custo NET da linha e adicione de novo ao carrinho.
```

Com mais de 5 preços, os outros ficam atrás de "Ver todos". "Recolher" deixa só o título, que não some: numa janela baixa, o
aviso aberto toma o lugar das linhas da grade. O texto diz "o do pré-pedido", e não "o negociado", porque na
dúvida (T4) ele pode não ter sido digitado. A última linha pede para adicionar de novo porque o item do carrinho é
congelado.

O NET que voltou aparece digitado na célula "Custo NET (sem ST)", e a linha conta como simulada. Nada disso é "alteração
não gravada": quem abre e desiste sem mexer não recebe a pergunta.

### 5.3 O que não muda

A API não muda na etapa A. A gravação já aceita o NET digitado, refaz a conta e confere (D12).

## 6. Etapa B: a tabela

```sql
-- O DBA cria. Dono EPCTI, como a TAB_PRE_PEDIDO_CAB. A API só usa SELECT e INSERT.
CREATE TABLE TAB_PRE_PEDIDO_TERMO (
  CODPREPEDIDO  NUMBER(12)   NOT NULL,
  NROTERMO      NUMBER(4)    NOT NULL,   -- 1, 2, 3… na ordem das filiais
  CODFILIAL     VARCHAR2(3)  NOT NULL,   -- o mesmo texto do item
  DADOS         CLOB         NOT NULL,
  CONSTRAINT PK_TAB_PRE_PEDIDO_TERMO PRIMARY KEY (CODPREPEDIDO, NROTERMO),
  CONSTRAINT CK_TAB_PRE_PEDIDO_TERMO_JSON CHECK (DADOS IS JSON)
);
```

Sem FK, como as outras tabelas do pré-pedido. Precisa existir na homologação antes do teste de gravação, e na produção
antes de a tela ir para lá, junto com a `TAB_PRE_PEDIDO_PRAZO`.

O que vai no JSON de cada termo:

| Parte | Campos |
|---|---|
| `versao` | 1 |
| `cenario` | id, rótulo, ICMS sobre a CBS, os parâmetros usados e o % de crédito do Simples |
| `regiao` | número e nome |
| `condicoes` | representante, prazo, frete/entrega, validade de e até |
| `partes` | comprador (filial) e fornecedor: razão social, CNPJ, IE, endereço; o nome de quem gravou |
| `itens` | o item do carrinho, como o termo de hoje o usa, mais `escolhas` |
| `itens[].escolhas` | só o que o comprador digitou: se o NET é digitado, os percentuais trocados e o ST de saída trocado |

Para consultar, por exemplo, a verba por fornecedor:

```sql
SELECT T.CODPREPEDIDO, T.CODFILIAL, J.CODPROD, J.QTDBONIF, J.VERBAUNIT
  FROM TAB_PRE_PEDIDO_TERMO T,
       JSON_TABLE(T.DADOS, '$.itens[*]' COLUMNS (
         CODPROD   NUMBER PATH '$.codProd',
         QTDBONIF  NUMBER PATH '$.qtdBonificada',
         VERBAUNIT NUMBER PATH '$.verbaUnit')) J
```

## 7. Etapa B: a gravação

- **O carrinho** passa a guardar `escolhas` em cada item. O carrinho normal já fica no navegador, então isso acrescenta
  lá os percentuais que o comprador trocou. Os valores que valem (preço, margem, verba) já estavam. Item de antes não
  tem o campo e é gravado sem ele.
- **O pedido de gravação** ganha `termos`. A API recebe **campos com tipo**, confere e monta ela mesma o JSON; o texto
  que vem da tela nunca vai cru para o banco.
- **A API confere, e recusa sem gravar nada, se:**
  - algum item do pré-pedido estiver sem termo, em dois termos, ou houver item de termo fora do pré-pedido;
  - quantidade, custo, NET, ST de entrada ou IPI do termo diferirem dos do item, que ela já refaz com o banco;
  - um texto passar do limite (representante e frete 100 caracteres, prazo 60), ou um número estiver fora da faixa.
- **As partes** são lidas pela API no cadastro, na hora de gravar. A tela não as manda.
- **O `INSERT`** entra na transação de hoje, depois dos prazos e antes da STP. Se uma linha falhar, nada fica gravado.
  O JSON vai com o `ParametroClob`, que já existe.
- A alteração grava termos novos no número novo. Os do antigo ficam como estavam.

**O que a API não confere:** verba, créditos, CBS e IBS do termo vêm calculados da tela, porque a conta da Reforma mora
só lá. É como o termo de hoje já funciona.

## 8. Etapa B: a alteração

O `GET` do pré-pedido passa a trazer o que foi escolhido. Com registro:

| Volta | Onde aparece |
|---|---|
| NET digitado, pelo registro e não mais pela dedução | Custo NET da grade |
| Un. bonificadas, gera crédito, verba %, base e verba R$ | grade e quadro do produto |
| IPI, ICMS, redução, PIS, COFINS, frete FOB, margem e ST de saída trocados | quadro do produto |
| Cenário de cada item | carrinho; a tela abre no cenário do primeiro termo |
| Parâmetros do cenário (T10) | a conta da alteração |
| Região (T11) | filtro |
| Representante, prazo, frete e validade | carrinho, em cada termo |

- O que o comprador não digitou é recalculado com o cadastro de hoje (T2).
- Margem gravada abaixo da tabela, aberta por quem não tem o item 17 da rotina 201: volta como estava, e a gravação
  recusa com a mensagem de hoje.
- Sem registro, vale a etapa A para o preço, e o resto abre no padrão. A faixa diz: "Este pré-pedido não tem a
  negociação gravada: verba, bonificação e cenário abrem no padrão."

## 9. Etapa B: imprimir o termo

- O item **Imprimir ▾ › Termo de negociação** passa a abrir numa aba nova, como a folha do pré-pedido, com todos os
  termos do pré-pedido, um por página.
- É o mesmo desenho do termo de hoje. Muda só a origem: o banco, e não o carrinho. O número é o da T7, e a data de
  emissão é a do lançamento do pré-pedido.
- Fica desligado, com o motivo no `title`, quando:
  - não há registro: "Sem termo gravado: pré-pedido da 9815 ou de antes desta função.";
  - os itens não batem mais (T13): "Os itens mudaram na 9815 depois que o termo foi gravado."
- Quem vê o pré-pedido vê o termo: a conferência de filial do JWT é a mesma das outras rotas.

## 10. Documentação e regras

- `AGENTS.md`: a exceção de escrita da pré-compra ganha o `INSERT` na `TAB_PRE_PEDIDO_TERMO`, sem `UPDATE` nem
  `DELETE`. Vai na própria `feat/calculadora-preco-rtc`, como as exceções anteriores.
- `DIVERGENCIAS.md`: item novo. A 9815 reconsulta com o preço de hoje ao editar; a web devolve o que foi negociado.
- Spec de 14/12 (alterar e cancelar): nota na D7, apontando para cá.
- `SCHEMA_BANCO.md`: a tabela nova.

## 11. Testes

**Etapa A** (sem banco):
- a regra da 5.1: NET igual ao de hoje; sistema que mudou; digitado com ST; digitado sem ST (44268 F7); os números do
  65120 F25;
- a alteração do 44268 devolve 20,00 na filial 7, e a filial 34 abre sem edição;
- abrir e desistir sem mexer não pergunta nada;
- na tela: repetir o caso do 55044, nos dois temas e nas duas leituras.

**Etapa B:**
- ida e volta: gravar no JSON e ler devolve as mesmas escolhas, campo a campo;
- as recusas da API da seção 7, uma a uma;
- guarda do SQL: só `INSERT` na tabela nova, dentro da transação;
- a rota de impressão não traz margem nem percentuais digitados;
- a alteração com outros parâmetros não muda os Parâmetros salvos;
- na homologação: gravar com verba, bonificação e cenário 2027, alterar só a quantidade e comparar os dois pré-pedidos;
  imprimir o termo dos dois.

## 12. Ordem

1. O Gabriel aprova esta spec.
2. Etapa A: testes, código e conferência na tela.
3. O script da tabela (`validacao/sp112_termo_do_pre_pedido.sql`, escrito em 29/12/2026) vai para o DBA criar na
   homologação.
4. Etapa B: gravação, alteração e impressão, nessa ordem.
5. Antes da produção: `TAB_PRE_PEDIDO_PRAZO` e `TAB_PRE_PEDIDO_TERMO` criadas lá.
