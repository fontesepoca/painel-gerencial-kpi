# Simulador de preço: alterar e cancelar o pré-pedido (etapa 4 da pré-compra)

**Situação:** aprovada pelo Gabriel em 14/12/2026; implementada em 14/12/2026; conferida na tela
e em homologação em 14/12/2026 (sp63 confere). Nada em aberto: o F5 no Chrome conferido em 15/12, depois da correção (só recarregava: returnValue vazio). (Aviso de sair pela grade e faixa no tema claro conferidos na tela
em 14/12, no 44262, sem gravar. Blocos 3 e 4 da sp60 rodados em 14/12: 69 de 15.877 Liberados
impedidos; o SQL dos impedimentos confere.)
**Etapa 4 de 5** (1. custo NET e ST de entrada · 2. gravar · 3. lista e exportar · **4. alterar e
cancelar** · 5. imprimir, quando chegar o tracer da impressão). As etapas anteriores:
[gravar](2026-12-11-simulador-gravar-pre-pedido-design.md) e
[lista e exportar](2026-12-11-simulador-exportar-pre-pedido-design.md). As medições e decisões de
08 e 09/12 estão em [SCHEMA_BANCO.md › Pré-compra, dúvida 8](../../rotinas/simulador-preco/SCHEMA_BANCO.md).

## 1. Por quê

A web já grava, lista e exporta o pré-pedido, mas para **corrigir** ou **desistir** de um o
comprador ainda volta à 9815. Esta etapa traz as duas ações para a página de pré-pedidos, com as
regras da 9815, e com isso a 9815 deixa de ser necessária para a pré-compra (falta só imprimir).

**O sucesso:**
- um pré-pedido cancelado pela web fica igual, no `TAB_PRE_PEDIDO_CAB`, ao que a 9815 deixaria;
- um pré-pedido alterado pela web vira `D`, e o novo nasce como qualquer pré-pedido gravado pela
  web (etapa 2), na mesma transação;
- ninguém perde uma alteração sem ser avisado, e desistir nunca mexe no pré-pedido antigo.

## 2. Escopo

**Entra:**
- **Cancelar**, na página `/simulador-preco/pre-pedidos`: botão, quadro com o motivo, gravação e
  o aviso da 9815.
- **Alterar**: botão na mesma página, que abre o simulador no "modo alteração" com um carrinho só
  da alteração; a gravação do novo pré-pedido que substitui o antigo; desistir; o aviso ao sair.
- Um endpoint que devolve um pré-pedido (cabeçalho e itens) pelo número, para o simulador montar
  a alteração.

**Não entra:**
- imprimir (etapa 5, com o tracer da impressão; Gabriel, 14/12);
- alterar pré-pedido **exportado**: depois de integrado, só a 220 edita (Gabriel, 14/12);
- cancelar a sugestão ou o pedido no WinThor: o comprador cancela na **275** (Gabriel, 14/12);
- liberar pré-pedido em análise (`'A'`), que exige o controle 30;
- qualquer escrita em `PC*`.

**Anti-objetivos (falhar mesmo funcionando):**
- o pré-pedido antigo virar `D` sem que o novo tenha sido gravado (ou o contrário: o novo gravado e
  o antigo ainda `L` — dois pré-pedidos valendo para a mesma compra);
- alterar ou cancelar um pré-pedido que mudou de posição enquanto a tela estava aberta (exportado
  ou cancelado por outra pessoa, na web ou na 9815);
- a alteração mexer no carrinho normal do comprador;
- um item do pré-pedido sumir calado na alteração;
- guardar dado novo no navegador.

## 3. Pré-requisitos (antes do código)

1. **Bases.** Cancelar e alterar gravam: rodam só em homologação (decisão de 08/12). Antes do
   código da gravação, o Gabriel confirma que a API local aponta para a homologação.
2. **AGENTS.md.** A exceção da etapa 2 (`TAB_PRE_PEDIDO_*`) ganha os dois `UPDATE` novos (seção 7),
   na própria `feat/calculadora-preco-rtc`, como as das etapas 2 e 3 (decisão de 11/12).
3. **sp60 (leitura, já rodada em 14/12):** `MOTIVOPOS` é `VARCHAR2(200)`; dos 219 cancelados da
   9815, 209 têm motivo, o maior com 81 caracteres.

## 4. Decisões

| # | Decisão | Quem, quando |
|---|---|---|
| D1 | Alterar e cancelar **replicam a 9815** | Gabriel, 09/12 |
| D2 | **Cancelar** grava `CODFUNCCANCELA`, `DTCANCELA = SYSDATE`, `POSICAO = 'C'` e `MOTIVOPOS`. Mexe **só no pré-pedido** | tracer de 08/12 (44600) |
| D3 | Cancela **Liberado e Exportado** ("exportado ou não"); Cancelado, `D` e os outros não | Gabriel, 09/12; a lista de posições é proposta minha, 14/12 |
| D4 | Depois de cancelar, o aviso da 9815: "Pré pedido N cancelado com sucesso. LEMBRE-SE DE CANCELAR NO WINTHOR" [OK] | Gabriel, 09/12 |
| D5 | **Motivo**: texto livre, **obrigatório**, até 200 caracteres (o tamanho da coluna) | Gabriel (texto livre), 14/12; obrigatório: proposta minha, 14/12, pela sp60 |
| D6 | **Alterar só o Liberado.** Exportado é editado na 220 | Gabriel, 14/12 |
| D7 | Alterar **reconsulta, como a 9815**: simulador filtrado pelo fornecedor e pelas filiais do pré-pedido, preços de **hoje**, quantidades gravadas no carrinho. Cenário, verba, bonificada, região e NET digitado voltam no padrão (não são gravados). **Substituída em 29/12/2026** pela spec `2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado-design.md`: volta o que o comprador escolheu | Gabriel, 09/12; 29/12 |
| D8 | Produto do pré-pedido que não volta na consulta: **aviso com a lista**, nunca descartado calado | Gabriel, 09/12 |
| D9 | O antigo só vira `D` **quando o novo é gravado**, na mesma transação; desistir não mexe no antigo. Diverge da 9815 | Gabriel, 09/12 |
| D10 | **Modo alteração com carrinho próprio** (abordagem A): `/simulador-preco?alterar=N`, carrinho só em memória, refeito do banco pela URL; o carrinho normal não é tocado | Gabriel, 14/12 |
| D11 | **Desistir** em vermelho, com confirmação | Gabriel, 14/12 |
| D12 | **Aviso ao sair** com alteração não gravada: "Continuar editando" (azul) e "Sair mesmo assim" (vermelho). Fechar a aba, F5 ou outro endereço mostram o aviso do próprio navegador (limite do navegador) | Gabriel, 14/12; o limite, explicado a ele em 14/12 |
| D13 | **Quem pode:** como a lista — pré-pedido com ao menos um item numa filial do usuário (JWT); cancelar atinge o pré-pedido inteiro | Gabriel, 09/12 |
| D14 | Cancelar e alterar ligam com a chave **`GravaPrePedido`** da base (a mesma da gravação), sem chave nova — **revogada em 14/12/2026** (Gabriel): sem chave, gravar, exportar, alterar e cancelar estão sempre ligados; o banco é o da string de conexão do ambiente | proposta minha, 14/12 |
| D15 | **A grade inteira entra no modo alteração**, não só o carrinho: as quantidades do pré-pedido entram na grade como qtd. negociada; as edições da grade (qtd., NET e custo digitados, verba, bonificada) ficam **só em memória**; a simulação salva daquela filial **não é carregada** (traria verba e NET digitado, contra D7); **"Salvar simulação" fica desligado** ("Na alteração, nada é salvo no navegador: grave a alteração ou desista") | proposta minha, 14/12 (revisão) |
| D17 | **Não altera** pré-pedido com item em filial que o usuário não alcança (fora do JWT, ou sem região vinculada no simulador): o novo nasceria sem esses itens. Botão desligado: "Tem itens na filial 27, que você não acessa. Quem acessa todas as filiais pode alterar; ou cancele e grave de novo." Cancelar continua (D13) | proposta minha aceita pelo Gabriel, 14/12 (revisão) |
| D18 | **Não altera** pré-pedido com dado que a web não grava — algum item com `BNFDIN`, `BNFMERC`, `VLFRETE`, `VLSEGURO`, `VLDESPFIN`, `VLOUTRASDESP` (e os `_NF`), `VLST_FORANF` ou `VLPAUTA` diferente de zero, ou `TIPOCALCST` diferente de `'N'` — nem com produto repetido na mesma filial. Botão desligado com o motivo ("Tem bonificação, frete ou despesas gravados pela 9815"; "Tem o produto 66633 repetido na filial 7"); o comprador cancela e grava de novo | proposta minha aceita pelo Gabriel, 14/12 (revisão) |
| D16 | **A consulta da alteração** traz os produtos do pré-pedido pela busca por lista de códigos que o simulador já tem, com fornecedor e filiais do pré-pedido, **fora de linha incluído e classes zeradas**, numa página só. "Não voltou" (D8) = a API não devolveu produto + filial com esses filtros — nunca por estar em outra página ou escondido por filtro | proposta minha, 14/12 (revisão) |

## 5. Abordagens consideradas (D10)

| Abordagem | Como | Por que sim / por que não |
|---|---|---|
| **A. Modo alteração com carrinho próprio** (escolhida) | o simulador abre com `?alterar=N`, monta um carrinho em memória a partir do banco e grava substituindo N | não mistura com o carrinho normal, não guarda nada novo no navegador, e a troca do antigo acontece junto com o nascimento do novo. Custo: o simulador passa a ter dois "donos" de carrinho |
| B. Itens no carrinho normal, marcado "substitui N" | aproveita o carrinho que existe | mistura a alteração com o que o comprador já tinha (com dois fornecedores no carrinho, qual pré-pedido substitui N?) e guarda mais um dado no navegador, contra a pendência do Dev |
| C. Editar as quantidades na própria lista | sem simulador | contraria D7: a 9815 reconsulta com os preços de hoje |

## 6. A tela

### 6.1 Na página de pré-pedidos

```
── Itens do 44266 ─────────────────────────────────────────────────────────────────────
 ...
                  [Alterar]  [Cancelar pré-pedido]  [Exportar para o WinThor · Época Distribuição]
```

- **Alterar:** ativo só com um **Liberado** selecionado e a chave da base ligada. Desligado, o
  motivo no `title`, como o Exportar: "Exportado: edite na 220", "Só pré-pedido liberado é
  alterado; este está {posição}", "A gravação do pré-pedido está desligada nesta base." Clicar
  abre `/simulador-preco?alterar=44266`.
- **Cancelar pré-pedido** (vermelho): ativo com um **Liberado ou Exportado** selecionado e a chave
  ligada; desligado com o motivo no `title`. Abre o quadro:

  ```
  Cancelar o pré-pedido 44266 (234 RECKITT BENCKISER, 1 filial)?
  Motivo *  [______________________________________]  0/200
  (Exportado:) O pedido no WinThor não é cancelado aqui: cancele na 275.
                                            [Voltar]  [Cancelar pré-pedido]
  ```

  O botão vermelho só liga com motivo (sem contar espaços nas pontas). Depois de gravar: o aviso
  de D4 com [OK], e a lista é recarregada (a linha vira Cancelado, com quem, quando e o motivo).
- **Falhas:** 409 "O pré-pedido 44266 mudou de posição ({posição}); nada foi cancelado." e a lista
  recarrega; as outras como na exportação (banco ocupado, sem resposta).

### 6.2 No simulador, modo alteração

```
┌───────────────────────────────────────────────────────────────────────────────────────┐
│ Alterando o pré-pedido 44266 · 234 RECKITT BENCKISER · filial 7        [Desistir]     │
└───────────────────────────────────────────────────────────────────────────────────────┘
 ⚠ 1 produto do pré-pedido não voltou na consulta: 12345 PRODUTO X (filial 7), 10 un.
 grade (fornecedor 234, filial 7, modo Compra)                         [Carrinho (1)]
```

- **Ao abrir:** a página lê o pré-pedido (7.1), confere que ainda é Liberado, aplica os filtros
  (fornecedor do pré-pedido, filiais dos itens), consulta no modo **Compra** e põe no carrinho da
  alteração cada item achado na grade (produto + filial), com a quantidade gravada. O quadro de
  gravar já vem com o plano e as observações `OBS1..OBS3` do pré-pedido.
- **Fornecedor travado:** a alteração só grava o fornecedor do pré-pedido. O comprador pode mudar
  quantidades, tirar itens e pôr outros produtos **do mesmo fornecedor**.
- **Produtos que não voltaram** (D8): faixa de aviso com produto, filial e quantidade; ela fica
  até gravar ou desistir.
- **Pré-pedido que não pode ser alterado** (não é mais Liberado, não existe, ou fora das filiais
  do usuário): a página não entra no modo alteração e mostra o porquê, com o link para a lista.
- **Gravar:** o botão do carrinho diz "Gravar alteração do 44266". Depois: "Pré-pedido 44267
  gravado; o 44266 foi substituído." com o link para a lista (já no número novo), e a página sai
  do modo alteração (a URL perde o `?alterar=`). O carrinho normal não muda.
- **Desistir** (vermelho): confirmação "Desistir da alteração do 44266? O que você mudou será
  perdido; o 44266 continua como está." [Continuar editando] (azul) [Desistir] (vermelho). Sai do
  modo alteração.
- **Sair com alteração não gravada** (D12): clicar num link interno abre o quadro "Você tem
  alterações não gravadas no pré-pedido 44266. Se sair, elas serão perdidas." [Continuar editando]
  (azul) [Sair mesmo assim] (vermelho). Fechar a aba, F5 ou outro endereço: o aviso do navegador
  (`beforeunload`). **Não gravada** = o carrinho da alteração difere do que foi carregado
  (quantidade, item a mais ou a menos) ou o quadro de gravar foi mexido. **Ou a grade** difere da
  carregada (qtd., NET, custo, verba, bonificada ou os totais da negociação): decisão do Gabriel em
  14/12/2026, depois da conferência em homologação, porque uma qtd. digitada só na grade se perdia sem
  aviso. Teste: sp61 bloco 8.
- **Os bloqueios D17 e D18** desligam o botão "Alterar" na lista, com o motivo no `title`; quem abrir
  `?alterar=N` direto pela URL cai no "não pode ser alterado", com o mesmo motivo.
- Dois temas; `<ControlesDeExibicao />`; nada novo no navegador.

## 7. A API

### 7.1 `GET /api/simulador-preco/pre-pedidos/{numero}`

O cabeçalho (fornecedor, posição, plano, `OBS1..OBS3`) e os itens (os mesmos da 7.2 da etapa 3),
**sem o filtro de período** da lista, e **`impedimentosDeAlterar`**: a lista de motivos de D6, D17 e
D18 (vazia = pode alterar). A API calcula, o front só mostra. As filiais "sem região vinculada" de
D17 vêm do mesmo vínculo que o simulador já usa. 404 se não existe ou não tem item nas filiais do usuário
(D13). Só leitura.

### 7.2 `POST /api/simulador-preco/pre-pedidos/{numero}/cancelar` — corpo `{ "motivo": "..." }`

Chave `GravaPrePedido` desligada → 403. Fora das filiais → 404. Motivo vazio ou com mais de 200
caracteres → 400. Numa transação:

```sql
SELECT posicao FROM tab_pre_pedido_cab WHERE codprepedido = :pNum FOR UPDATE;
-- não é 'L' nem 'E' → ROLLBACK e 409 com a posição
UPDATE tab_pre_pedido_cab
   SET codfunccancela = :pFunc, dtcancela = SYSDATE, posicao = 'C', motivopos = :pMotivo
 WHERE codprepedido = :pNum AND posicao IN ('L', 'E');
-- 1 linha, senão ROLLBACK → COMMIT
```

`:pFunc` é a matrícula do JWT. O motivo vai com as pontas aparadas. Tempo limite / ORA-01013 /
ORA-00060 → 409 "banco ocupado", como a exportação.

### 7.3 `POST /api/simulador-preco/pre-pedidos` com `substitui`

O corpo da gravação (etapa 2) ganha `Substitui: long?`. Nulo = a gravação de hoje, sem mudança.
Preenchido, a gravação faz tudo o que já faz (as conferências, a D12 "mudou", os `INSERT`, a STP)
e mais, **na mesma transação**:

1. antes dos `INSERT`: trava o antigo (`FOR UPDATE`); confere que é visível nas filiais do usuário
   (senão 404), que é `'L'` (senão 409 "o 44266 não está mais liberado ({posição}); nada foi
   gravado"), que `CODFORNEC` é o do corpo (senão 400) e que não tem impedimento de D17/D18
   (senão 400 com o motivo — a tela já bloqueia; a API confere de novo);
2. depois da STP: `UPDATE tab_pre_pedido_cab SET posicao = 'D' WHERE codprepedido = :pNum AND
   posicao = 'L'` — 1 linha, senão `ROLLBACK` de tudo;
3. `COMMIT`. A resposta `gravado` leva também o número substituído.

Só um pré-pedido por chamada (já é assim: um fornecedor por chamada).

### 7.4 As escritas, completas

A lista fechada da etapa 2 (`INSERT` no `TAB_PRE_PEDIDO_CAB` e no `TAB_PRE_PEDIDO_ITEM`, a STP) e a
da etapa 3 ficam como estão, e entram **só** estes dois `UPDATE` no `TAB_PRE_PEDIDO_CAB`:
- o do cancelar: `CODFUNCCANCELA`, `DTCANCELA`, `POSICAO`, `MOTIVOPOS`, com `posicao IN ('L','E')`;
- o da alteração: só `POSICAO = 'D'`, com `posicao = 'L'`.

Nenhum `DELETE`. Tudo em `PrePedidoQueries.cs`.

## 8. O front

- `lib/prePedido.ts`: `motivoSemAlterar`, `motivoSemCancelar` (como `motivoSemExportar`), o texto
  do aviso de cancelado, a validação do motivo e a mensagem de falha do cancelar.
- Uma função pura que, dados os itens do pré-pedido e as linhas da consulta, devolve os itens do
  carrinho da alteração e os que não voltaram (D8) — testável sem tela.
- Uma função pura "a alteração mudou?" (carregado × atual).
- Componentes: `CancelarPrePedido` (quadro do motivo), a faixa do modo alteração, o quadro de
  sair/desistir (um só, reaproveitado), o aviso de cancelado.
- O simulador: o modo alteração liga só com `?alterar=`; o carrinho da alteração é estado da
  página (sem `localStorage`); o carrinho normal continua no hook de hoje.
- Os textos e quadros com `<dialog>` e `showModal`, como `ConfirmarExportacao`; os dois temas.

## 9. Divergências da 9815 (entram no `DIVERGENCIAS.md`)

| # | 9815 | Web | Por quê |
|---|---|---|---|
| 12 | clicar em editar já grava `'D'` no antigo; desistir deixa o antigo `'D'` sem substituto | o antigo só vira `'D'` com o novo gravado, na mesma transação (D9) | não fica pré-pedido "em edição" para sempre |
| 13 | (a medir) se a 9815 aceita cancelar sem motivo — 10 dos 219 cancelados não têm | motivo obrigatório (D5) | cancelamento sem motivo fica sem explicação na lista |
| 14 | a edição reabre a apuração da 9815 | reconsulta no simulador, com os preços de hoje; NET digitado, verba, cenário e região voltam no padrão (D7) | o pré-pedido não grava esses dados |
| 15 | (a medir) a 9815 edita qualquer pré-pedido | a web não altera pré-pedido com item fora das filiais do usuário, com bonificação/frete/despesas ou com produto repetido (D17, D18) | o novo nasceria sem esses itens ou valores |

## 10. Testes e conferência

- **sp61** (node): `motivoSemAlterar`, `motivoSemCancelar`, a validação do motivo (vazio, só
  espaços, 200 e 201 caracteres), o texto do aviso, a montagem do carrinho da alteração (item
  achado, item que não voltou, mesmo produto em duas filiais) e "a alteração mudou?".
- **Na API** (como a sp58 faz com o serviço): os impedimentos D17 e D18 — filial fora, bonificação,
  frete, `TIPOCALCST` diferente de `'N'`, produto repetido — e o 400 da gravação com `substitui`.
- **sp62** (node, guarda, como a sp54 e a sp58): as escritas da etapa 4 são exatamente os dois
  `UPDATE` da 7.4 (colunas e `WHERE` com a posição); nenhum `DELETE`; `FOR UPDATE` antes; o
  `UPDATE 'D'` depois da STP e antes do único `COMMIT`; a chave `GravaPrePedido` `false` no
  `appsettings.json` versionado. A sp54 e a sp58 continuam passando.
- **sp63** (SQL, leitura, depois do teste em homologação): um pré-pedido cancelado pela web ao
  lado de um cancelado pela 9815 (colunas do cabeçalho); um alterado (antigo `D`, novo com os
  itens e a mesma `OBS4` da etapa 2).
- **Na tela:** cancelar um Liberado e um Exportado; alterar mudando uma quantidade; desistir; sair
  por um link com alteração não gravada; F5 no meio da alteração; os dois temas.

## 11. Fica para quem constrói

- O texto exato das mensagens, dentro do que a seção 6 diz.
- Nomes de DTOs e métodos, no molde das etapas 2 e 3.
- Como a página do simulador separa o modo alteração (hook próprio ou componente), desde que o
  carrinho normal não seja tocado.
