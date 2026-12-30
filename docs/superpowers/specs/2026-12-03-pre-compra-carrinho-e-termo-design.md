# Pré-compra: carrinho e Termo de Negociação (PDF) no simulador de preço

**Data:** 03/12/2026. **Pedido de:** Gabriel ("o simulador passará de apenas um simulador para um
emissor Pré compra"). **Tamanho:** projeto (front, uma consulta nova na API, documento impresso).
**Branch:** `feat/calculadora-preco-rtc` (ou uma nova, a critério do Gabriel). **Situação:** implementada em 03/12/2026 (sem commit; conferência na tela pendente).
**Modelo do documento:** `TERMO DE NEGOCIAÇÃO COMERCIAL E ACORDO DE FORNECIMENTO Nº.docx` (enviado
pelo Gabriel em 03/12/2026; cópia do texto na seção 7 desta spec).

## 1. O porquê
Hoje o simulador serve para o comprador calcular custo e preço. A negociação fechada com o fornecedor
fica fora do sistema. A pré-compra transforma o que foi simulado num **compromisso escrito**: o
comprador junta os produtos negociados num carrinho e emite um **Termo de Negociação** por fornecedor
e filial, com quantidades, bonificações, verbas e — o principal — as alíquotas e classificações
fiscais que a NF-e do fornecedor tem de respeitar para o custo líquido valer.

## 2. Objetivos, não objetivos, antiobjetivos
**Objetivos**
- Adicionar produtos simulados a um carrinho, escolhendo as filiais, a partir do quadro do produto.
- Ver no cabeçalho do resultado quantos itens há no carrinho e o total.
- No carrinho, completar as condições de cada termo e emitir os termos em PDF (impressão do navegador).

**Não objetivos (por enquanto)**
- Guardar o carrinho no banco, numerar o termo com sequência oficial, gerar pedido no Winthor.
- Assinatura digital, envio por e-mail, histórico de termos emitidos.
- Item do carrinho que acompanha a simulação (decidido: **congelado**).

**Antiobjetivos** (seria fracasso mesmo funcionando)
- Termo com número diferente do que a tela mostrou quando o item entrou no carrinho.
- Carrinho de um comprador aparecendo para outro, ou de uma base na outra.
- Termo que mistura fornecedores ou filiais.

## 3. Restrições
- **Carrinho no Local Storage** (Gabriel, 03/12/2026: "por enquanto… posteriormente no banco"). É
  exceção consciente à regra de não guardar dados no navegador; vale o padrão de
  `hooks/useSimulacaoGuardada.ts`: chave por **base e matrícula**, leitura sem efeito
  (`useSyncExternalStore`), falha do Local Storage cai na memória sem quebrar a tela.
- **Nenhuma biblioteca nova.** PDF pela impressão do navegador (abordagem A, seção 4).
- **Nada é gravado no banco.** A única mudança na API é uma consulta de leitura (seção 6.4), cujo SQL
  o Gabriel valida antes, como nas outras consultas do simulador.
- Toda tela leva `<ControlesDeExibicao />`; todo efeito visual nos dois temas e nas duas leituras.
- A web produz os mesmos números da simulação: o termo **não recalcula** nada — usa o que foi
  congelado no item.

## 4. Abordagens
**Para o PDF** (Gabriel escolheu A):
- **A. Página de impressão do navegador → "Salvar como PDF" (escolhida).** O termo é HTML no layout
  do modelo; cada termo começa em página nova. Sem dependência nova; o projeto já imprime o DRE.
  Custo: um clique a mais na janela de impressão; vários termos saem num PDF só.
- B. Biblioteca de PDF no front (pdfmake/jsPDF): arquivo direto, um por termo; biblioteca nova e
  layout por coordenada, difícil de manter.
- C. PDF na API (.NET): robusto para quando o carrinho for ao banco; exige mandar o carrinho à API e
  biblioteca nova (QuestPDF tem licença paga acima de US$ 1 mi de faturamento).

**Para onde começa a adição** (Gabriel): o pedido original era um duplo clique no produto com um
quadro de confirmação. O clique simples já abre o quadro do produto, e no duplo clique o navegador
dispara o simples antes. Decisão: o botão **"Adicionar ao carrinho" fica dentro do quadro do
produto**, azul, em destaque — o quadro já mostra a tributação simulada.

**Para o item** (Gabriel): **congelado** no momento da adição. Para mudar, o comprador volta à
simulação, edita e adiciona de novo; o item novo substitui o antigo.

**Para os termos** (Gabriel): **um termo para cada fornecedor e filial**.

**Para as partes** (Gabriel): razão social, CNPJ, IE e endereço **vêm do banco** (consulta nova).

## 5. Como fica
### 5.1 No quadro do produto
```
┌ Quadro do produto 65118 · CD COLGATE 180GR ────────────────────────────┐
│ … simulação (simplificada / auditoria), como hoje …                     │
│                                                                         │
│ Adicionar ao carrinho nas filiais:  ☑ F7 (1.000 un)   ☐ F12 (sem qtd.)  │
│                                                                         │
│                     [ Continuar simulando ]  [ 🛒 Adicionar ao carrinho ]│
└─────────────────────────────────────────────────────────────────────────┘
```
> **Mudou em 03/12/2026, depois de implementado (Gabriel):** a filial se escolhe **na grade**. O
> quadro é de uma linha e o botão adiciona só a filial dela; não há checkboxes de filial. A filial
> aparece num selo amarelo (`--warning`) ao lado do título do quadro, e o motivo de não poder entrar
> fica escrito no rodapé. Os itens abaixo sobre marcar várias filiais e linhas irmãs não valem mais.

- Lista as **filiais da consulta em que o produto está** (as linhas dele na página: a página conta
  produtos, então as filiais de um produto estão todas nela). Cada uma com a sua qtd. negociada.
- **Pelo menos uma filial marcada é obrigatória**; sem nenhuma, o botão fica desabilitado com a dica.
- Uma filial só pode entrar com **qtd. negociada > 0** e **com preço novo calculado**
  (`precoNovo !== null`: cobre a verba % sem base e também a combinação sem alíquota da calculadora,
  em que `semPrecoPor` fica nulo mas o quadro fiscal viria vazio). Filial que não pode: checkbox
  desabilitado com o motivo. *(Decisão de construção, revisão de 03/12/2026.)*
- O quadro é de UMA linha (uma filial). Ele passa a receber também as **linhas irmãs** do produto na
  página (as outras filiais) e os ajustes delas. **A filial aberta entra com o que está no quadro**
  ("Adicionar" confirma as edições, como o Confirmar); **as outras entram com o que já está
  confirmado na grade** — a qtd. ao lado de cada checkbox mostra isso. *(Decisão de construção.)*
- Fecha o quadro e mostra um aviso curto ("2 itens adicionados ao carrinho").
- "Continuar simulando" fecha o quadro **sem adicionar** e sem desfazer o que já foi confirmado.
- Item já no carrinho (mesmo produto, filial e região): é **substituído**, e o aviso diz isso.
- Produto novo simulado (sem código do Winthor): não entra no carrinho nesta versão.

### 5.2 No cabeçalho do resultado (cartão 2), ao lado de Salvar
`[🛒 Ver carrinho]  5 itens · Total: R$ 25.366,95` — com carrinho vazio, "Carrinho vazio".
- **Total = Σ (qtd. negociada × custo de compra)** dos itens (Gabriel: "custo de compra — cabe revisão").
- Conta **itens** (produto × filial). *(Decisão a confirmar na revisão — ver 9.)*

### 5.3 O carrinho
Abre em **tela cheia** (como a Tela cheia do resultado), porque cresce sem limite e não cabe num
quadro sem rolagem; a rolagem fica dentro dele.
```
Carrinho · 5 itens · Total R$ 25.366,95                     [Esvaziar] [Emitir pedido]
┌ COLGATE (815) · Filial 7 – Região 1 · Reforma 2026 · 3 itens · R$ 25.366,95  [Remover termo]
│ Representante [______]  Prazo [______]  Frete/entrega [______]  Validade [03/12 a 31/12]
│ Cód. │ Descrição │ Qtd. │ Bonif. │ Custo │ Verba │ Base │ Total bruto │ [×]
│ …
└
┌ P&G (902) · Filial 7 – Região 1 · …
```
- Agrupado por **termo** (fornecedor + filial + região + cenário — ver 6.2).
- Por termo, o comprador preenche as **condições**: representante do fornecedor, prazo de pagamento,
  tipo de frete e entrega, validade (padrão: hoje até o último dia do mês). Ficam guardadas no
  carrinho junto com os itens.
- Remover um item (×) ou o termo inteiro; "Esvaziar" com confirmação.
- **"Emitir pedido"** abre a impressão com todos os termos; não esvazia o carrinho.
- Faltando condição obrigatória (nenhuma é obrigatória nesta versão: o que faltar sai em branco
  `[ ]` no termo, como no modelo) — *a confirmar na revisão*.

### 5.4 O termo (PDF)
Uma página de impressão com um termo por grupo, cada um começando em página nova, fiel ao modelo
(seção 7). O número é **provisório** até o carrinho ir ao banco: `AAAAMMDD-HHMM-F<filial>-<codFornec>`.

## 6. Como se faz
### 6.1 O item congelado (`lib/carrinho.ts`, novo, testado)
Na adição, a tela copia da linha **o que o termo precisa**, já calculado:
- Identidade: `codProd`, `descricao`, `codFilial`, `numRegiao` e o nome da região
  (`VinculoDeRegiao.nomeRegiao`), `codFornec`,
  `fornecedor`, `simplesNacional` (regime do fornecedor), cenário (id e rótulo), data/hora da adição.
- Compra: `qtdComprada`, `qtdBonificada`, `bonifGeraCredito`, custo de compra **efetivo** (digitado ou
  `VLULTPCOMPRA`), `percFreteFobEnt`, `verbaPct`, `baseVerba`, `verbaFixa`, verba resultante (R$/un).
- Fiscal: `ncm`, `cst`, `cClassTrib`, situação RFB/regra da reforma, `percIpi` e `vlIpi`,
  `percIcmsEnt`, `percBaseRedEnt`, `vlSt` (R$/un), `perPisEnt`, `perCofinsEnt`, CBS e IBS efetivas,
  custo NET (R$/un), créditos por unidade (ICMS, PIS/COFINS, CBS, IBS).
- Os valores vêm das mesmas funções que a grade e o quadro usam (`precoReforma`, `calcular`): nenhuma
  conta nova. A chave do item é **a chave da linha na tela** (filial, região e `chaveDaLinha`, que
  inclui a `ocorrencia`): a mesma filial pode ter duas linhas do mesmo produto com tributações
  diferentes, e uma não pode substituir a outra. *(Decisão de construção.)*

### 6.2 O agrupamento em termos
Grupo = **fornecedor (`codFornec`) + filial + região + cenário**. O cenário entra na chave porque o
cabeçalho do termo diz um cenário só; se o comprador trocar de cenário e adicionar, sai outro termo.
O fornecedor é o do produto (`codFornec`), não a família (`codFornecPrinc`): o termo é com quem fatura.

### 6.3 Os totais do termo (cláusula 5), todos de itens congelados
**Duas quantidades.** O que vem da NF-e (custo, ST, IPI) é por unidade **comprada**. O que vem da
Reforma (custo NET, verba, créditos) é por unidade **média** — o `precoReforma` rateia o preço pela
comprada + bonificada (`precoMedio = preço × comprada ÷ (comprada + bonificada)`). Por isso:
| Indicador | Conta |
|---|---|
| Total bruto do item | qtd. comprada × custo de compra |
| Valor total bruto | Σ total bruto |
| Total de ST estimada | Σ qtd. comprada × ST (R$/un) |
| Total geral da NF-e | bruto + ST + Σ qtd. comprada × IPI (R$/un) |
| Bonificação | Σ qtd. bonificada / Σ qtd. bonificada × custo de compra |
| Verbas | Σ (comprada + bonificada) × verba resultante (R$/un) |
| Créditos fiscais previstos | Σ (comprada + bonificada) × (crédito ICMS + PIS/COFINS + CBS + IBS por unidade) |
Conferência com o modelo: 1.000 × 7,2205 = 7.220,50; verba 2% NET sobre 5,1211 × 1.000 = 102,42 (sem
bonificação as duas quantidades coincidem). Com bonificação, multiplicar o valor médio só pela
comprada contaria a menos. *(Decisão de construção, revisão de 03/12/2026: é a mesma conta do
`precoReforma`, não regra nova.)*

### 6.4 A consulta das partes (API, nova, só leitura)
`GET /api/simulador-preco/partes?filiais=7,12&fornecedores=815,902` → para cada filial, razão social,
CNPJ, IE, endereço, cidade e UF (PCFILIAL); para cada fornecedor, razão social, CNPJ, IE, endereço,
cidade e UF (PCFORNEC). Dapper, binds posicionais, no módulo do simulador. **O SQL vai ao Gabriel para
validar antes** (colunas exatas da PCFILIAL e da PCFORNEC a confirmar). Chamada na hora de emitir.
- O comprador (nome) vem da sessão. CPFs e testemunhas: em branco, para a assinatura.
- Local e foro: a cidade/UF da filial compradora.
- Regime do fornecedor: `simplesNacional` da linha ("S" → Simples Nacional; senão Regime Regular).

### 6.5 Peças
- `lib/carrinho.ts`: congelar, chave, substituir, agrupar em termos, totais, número provisório.
- `hooks/useCarrinho.ts`: a loja no Local Storage (padrão `useSimulacaoGuardada`).
- `QuadroSimulacao.tsx`: a faixa de filiais e os dois botões.
- `BarraDeAcoes.tsx`: "Ver carrinho" com o resumo.
- `components/simulador-preco/Carrinho.tsx` (tela cheia) e `TermoDeNegociacao.tsx` (impressão).
- API: query, entidade, repositório, endpoint (skill `new-query`).
- Testes: **sp34** (congelar, substituir, agrupar, totais, número) e **sp35** (montagem do termo a
  partir de itens e partes).

### 6.6 Ordem
1. Carrinho (itens, cabeçalho, tela do carrinho) — usável sem o termo.
2. Consulta das partes (SQL validado pelo Gabriel).
3. Termo impresso.

### 6.7 ST e ICMS no termo: como na NF-e de hoje
Gabriel, 03/12/2026 ("por enquanto como na NF-e de hoje"): o termo mostra a ST (R$/un, `vlSt`) e o
ICMS de entrada (`percIcmsEnt`) **crus**, sem o fator do cenário — é o que vem na nota do fornecedor.
A "ST estimada" e o "Total geral da NF-e" usam esses valores. O fator do cenário continua valendo
só no preço novo, como hoje. O item congela os dois (cru e o do cenário não precisa).

## 7. O modelo do termo (resumo do docx)
Cabeçalho: nº, data de emissão, filial/região, cenário tributário, validade. **1. Qualificação** do
comprador e do fornecedor (razão social, CNPJ, IE, endereço, regime do fornecedor, representante).
**2. Objeto** (texto fixo). **3. Itens**: cód., descrição, qtd. comprada, qtd. bonif., bonif. gera
crédito?, custo unit. bruto, frete FOB %, verba (% / R$; com os dois digitados,
"5,00% + R$ 0,0500", Gabriel, 30/12/2026), base verba, total bruto; linha TOTAL. **4.
Detalhamento fiscal**: cód., NCM, CST/cClassTrib, regra reforma, IPI %, ICMS ent. %, red. base ICMS %,
ST R$/un, PIS/COFINS %, CBS efetiva %, IBS est. + mun. %, custo líq. NET R$/un; dois parágrafos fixos.
**5. Resumo financeiro** (tabela 6.3, prazo de pagamento, frete e entrega). **6. Conformidade fiscal**
(texto fixo). **7. Foro** e assinaturas (comprador, fornecedor, duas testemunhas).

## 8. Validação
- sp28–sp35 passando; tsc e eslint limpos.
- Gabriel, na tela: adicionar um produto em F7 e F12; trocar a qtd. e adicionar de novo (substitui);
  dois fornecedores → dois termos; emitir e conferir o PDF contra o modelo e contra o quadro.

## 9. Decisões de construção (a conferir pelo Gabriel na leitura)
- O contador do cabeçalho conta **itens** (produto × filial), não produtos distintos.
- Nenhuma condição do termo é obrigatória para emitir: o que faltar sai em branco `[ ]`, como no modelo.
- As marcadas *(Decisão de construção)* nas seções 5 e 6.
