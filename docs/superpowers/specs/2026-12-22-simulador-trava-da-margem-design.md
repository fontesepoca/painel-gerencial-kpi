# Simulador de preço — trava na redução da margem

**Data:** 22/12/2026 · **Pedido:** Gabriel, 22/12/2026 · **Situação:** aprovada pelo
Gabriel em 22/12/2026 e implementada. O quadro foi conferido na tela no mesmo dia (F7, produto 66633, tabela 22%):
21,9 e 10 travam, 22 e 23 passam, o ↺ devolve 22, nos dois temas e nas duas leituras. Com o front
reiniciado, o login do Gabriel trouxe `201/17` do Oracle, 10% passou, e o envio do carrinho levou `margem: 10` e
`numRegiao: 1` (interceptado na aba, nada gravado). A recusa ao gravar foi vista na API da
homologação, com o login de quem não tem o item 17: 10% e 21,9% deram 403 com "mínimo 22%"; o item sem margem
(carrinho antigo) deu 403 pedindo para adicionar de novo; a região inventada deu 400; e 22% passou pela trava. Os
pedidos foram com um custo esperado errado de propósito, que a conferência da conta barra: a lista de pré-pedidos
ficou igual (704 em 2026).

## O pedido

O comprador só pode simular, ou adicionar ao pré-pedido, uma margem **menor que a da `PCTABPR`** se tiver a
permissão de gravar com margem reduzida: **item 17 da rotina 201**. A permissão é lida do mesmo jeito que a
do DRE.

## A regra

```
PCCONTROI (201, item 17, ACESSO = 'S')  →  PODE REDUZIR A MARGEM

piso da linha = NVL(PCTABPR.MARGEM, 0) do produto, na região da linha
sem a permissão: margem digitada < piso → recusa
```

- **Igual ou acima do piso passa** para todo mundo. A comparação é exata na tela. Na API, com 6 casas, como a
  conferência da conta (D12): o navegador corta o número depois da 17ª casa.
- **Só o campo Margem é travado.** Custo, impostos e verba seguem livres, mesmo mudando o preço.
- **D1, só o item 17 (Gabriel, 22/12/2026):** ter a rotina 201 liberada na `PCCONTRO` não é exigido, ao contrário
  do DRE. O motivo dele: "não estamos substituindo a 201, apenas complementando". Dos 27 que abrem o simulador,
  15 podem reduzir e 12 ficam travados (sp93, bloco 1).
- **D2, margem zero na tabela: o piso é 0 (Gabriel, 22/12/2026).** Só a margem negativa é recusada. Das 188.330 linhas
  que a grade traz, 21.308 têm margem zero, e só 591 delas têm estoque (514 na região 2). Quando a margem for
  preenchida no WinThor, a trava passa a valer sem mudança nossa.
- **Produto novo fica fora:** não tem cadastro na `PCTABPR`, logo não tem piso, e não vai ao pré-pedido.
- **Vale nas duas bases**, cada uma com o cadastro dela, como a permissão do DRE.

## Onde a permissão é lida

No **login**, na consulta que já lê a 9815, com mais uma coluna (`EXISTS` na `PCCONTROI`).
Vai no token assinado, como as rotinas e as filiais, e na sessão que a tela lê, com o código `201/17`. Consequências, iguais às do DRE:

- mudança de permissão no WinThor vale no próximo login;
- a base trocada sem novo login leva a permissão da outra base, não a desta;
- a falta da permissão não impede entrar nem abrir o simulador.

201 e 17 são constantes ao lado de 9815 e 3 (`AutenticacaoQueries`), com o nome do item anotado: o banco não o
guarda.

## Na tela (quadro do produto, o único lugar onde a margem se altera)

Sem a permissão e com a margem abaixo do piso:

- o campo Margem fica em erro: **"Mínimo 17% (tabela de preço). Para reduzir, peça o item 17 da rotina 201."**;
- a conta não é feita, como já acontece com um percentual inválido;
- Confirmar e Adicionar ao carrinho ficam desabilitados.

Com a permissão, nada muda na tela.

## No carrinho e na gravação

Hoje a margem **não** vai ao carrinho, à API nem ao banco: o pré-pedido grava custo, NET, ST, IPI e
quantidade. Para a API conferir:

- o item do carrinho passa a guardar a margem usada;
- o `POST` do pré-pedido passa a mandar a margem e a região de cada item;
- a API lê o piso na `PCTABPR` (só leitura) e, sem a permissão no token, recusa com **403**, dizendo o produto,
  a filial, a margem do item e o piso. Nada é gravado. A região tem de ser uma das vinculadas ao comprador;
- item guardado antes desta mudança não tem a margem: sem a permissão, a API pede para adicioná-lo de novo.

**O que essa conferência pega:** carrinho guardado no navegador de quando a pessoa tinha a permissão, tabela de
preço que subiu depois, e defeito na tela.

**O que ela não pega:** quem montar a chamada à mão e mentir a margem. Como a margem não é gravada em lugar
nenhum, não há com o que comparar.

**Nenhuma coluna nova, nenhuma escrita nova.** A margem usada continua sem registro no pré-pedido.

## Conferência

- `sp93_permissao_margem_reduzida.sql` (Gabriel roda): quantos têm a permissão e como está a margem na tabela.
- `dc86` compara o SQL do login com um commit fixo: fica vermelho até o commit desta mudança, e o `COMMIT_BASE`
  dele é apontado para esse commit no seguinte, como o próprio teste manda.
- Testes antes do código: a regra (abaixo, igual, acima, vazia, zero, negativa, produto novo, com e sem
  permissão), a permissão no login e no token, e a recusa na gravação.
- Na tela, nos dois temas e nas duas leituras, com e sem a permissão.
- Gravação só em homologação, depois de o Gabriel conferir a conexão.

## Documentos a atualizar

`AUTENTICACAO.md` (a segunda permissão), `CALCULADORA_RTC.md` (o quadro) e `SCHEMA_BANCO.md` do simulador.
