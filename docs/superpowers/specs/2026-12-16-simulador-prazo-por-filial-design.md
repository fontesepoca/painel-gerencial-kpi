# Simulador de preço: prazo de pagamento por filial no pré-pedido

**Situação:** desenho aprovado pelo Gabriel em 16/12/2026 (tabela nova com aval do gestor; menor
filial no cabeçalho). **Implementada em 17/12/2026** (plano `2026-12-16-simulador-prazo-por-filial`):
conferida pelos guardas (sp54, sp58, sp62, sp70), pela sp51, pelo `tsc` e pelo `dotnet build`. Falta o
teste de gravação na homologação, com a sp69 bloco 3.
Depende da tabela nova criada pelo DBA ([sp69](../../rotinas/simulador-preco/validacao/sp69_prazo_por_filial.sql)).

## 1. Por quê

Uma compra pode juntar mais de uma filial no mesmo pré-pedido, e cada filial pode ter negociado um
prazo de pagamento diferente com o fornecedor. Hoje o pré-pedido guarda **um único plano**
(`TAB_PRE_PEDIDO_CAB.CODPLPAG`), então o prazo de uma das filiais se perde.

**O sucesso:** o comprador escolhe um plano para cada filial ao gravar, e a consulta, a alteração,
o termo emitido pela consulta e a impressão mostram o plano de cada filial.

## 2. Escopo

**Entra:**
- a tabela nova `TAB_PRE_PEDIDO_PRAZO`, criada pelo DBA;
- um seletor de plano por filial no quadro "Gravar pré-pedido";
- a gravação das linhas de prazo na mesma transação do cabeçalho e dos itens;
- a leitura dos prazos na lista de pré-pedidos e na alteração.

**Não entra:**
- levar o prazo ao WinThor: a `PCSUGESTAOCOMPRAC` não tem coluna de plano, e a 220 define o prazo
  do pedido. A exportação não muda;
- mudar o `PCFORNEC.CODPARCELA`, que continua sem escrita (D8 de 09/12);
- uma rotina para corrigir o prazo de pré-pedido já gravado: para mudar, usa-se a alteração.

**Anti-objetivos:**
- pré-pedido gravado com filial sem plano, ou com plano de filial que não está nos itens;
- linhas de prazo gravadas sem o cabeçalho, ou o cabeçalho sem as linhas;
- pré-pedido antigo (sem linhas na tabela nova) aparecer sem prazo na consulta.

## 3. Decisões

| # | Decisão | Quem, quando |
|---|---|---|
| P1 | O pré-pedido continua **um por fornecedor, juntando as filiais** | Gabriel, 08/12 (mantido em 16/12) |
| P2 | O prazo por filial fica numa **tabela nova**, `TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL, CODPLPAG)` | Gabriel, 16/12, com aval do gestor |
| P3 | O `CODPLPAG` do cabeçalho recebe o plano da **menor filial** (ordem numérica, `TO_NUMBER(CODFILIAL)`). Ele existe para manter compatíveis a 9815 e o job `ATUALIZA_VENC_PED_COMPRA`; o plano de verdade, por filial, está na tabela nova | Gabriel, 16/12 |
| P4 | **Sempre** uma linha por filial, inclusive no pré-pedido de uma filial só. Assim, quem lê não precisa de dois caminhos para os pré-pedidos novos | proposta minha |
| P5 | Pré-pedido **sem linhas** na tabela nova (os da 9815 e os da web anteriores a esta etapa) usa o plano do cabeçalho em todas as filiais | proposta minha |
| P6 | Com uma filial, o quadro não muda na tela; com duas ou mais, aparece um seletor por filial | proposta minha, 16/12 |
| P7 | Cada seletor começa no plano do cadastro do fornecedor, como hoje. Na alteração, começa no plano gravado daquela filial | proposta minha (segue a D5 da gravação) |
| P8 | O aviso de prazo diferente (D5: avisa, não bloqueia) passa a comparar **cada filial** com o prazo escrito no termo dela | proposta minha |
| P9 | A tabela nova só recebe `INSERT`. Cancelar e alterar não mexem nas linhas: o pré-pedido antigo (`C` ou `D`) fica com os prazos que tinha | proposta minha |

## 4. Abordagens consideradas

| Abordagem | Como | Por que sim / por que não |
|---|---|---|
| **A. Tabela nova de prazo por filial** (escolhida) | uma linha por pré-pedido + filial | não mexe nas tabelas que a 9815 usa e guarda o dado no lugar certo. Custo: uma tabela nova e o DBA |
| B. Coluna de plano no item (`TAB_PRE_PEDIDO_ITEM`) | repete o plano em cada item | é DDL em tabela que a 9815 grava (`DELETE` + `INSERT` por célula): o risco é a 9815 quebrar ou apagar o dado |
| C. Um pré-pedido por filial | um número por filial | contraria P1: o WinThor já separa na exportação, e o comprador quer o pré-pedido junto |

## 5. Banco

### 5.1 A tabela (o DBA cria)

| Coluna | Tipo | Regra |
|---|---|---|
| `CODPREPEDIDO` | `NUMBER(12)`, como no cabeçalho | obrigatória |
| `CODFILIAL` | `VARCHAR2(3)`, como no item | obrigatória; gravada com o mesmo texto do item, para a junção bater |
| `CODPLPAG` | `NUMBER(4)`, como no cabeçalho | obrigatória (no cabeçalho aceita nulo; aqui não) |

- Chave primária `PK_TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL)`: duas linhas para a mesma
  filial dão `ORA-00001`.
- Sem FK, como as outras duas tabelas do pré-pedido: a API confere.
- Dono: `EPCTI`, como `TAB_PRE_PEDIDO_CAB` e `TAB_PRE_PEDIDO_ITEM`. Acesso do usuário da API:
  `SELECT, INSERT`.
- Precisa existir na **homologação** antes dos testes de gravação, e na produção antes de a tela
  ir para lá.

A sp69 tem a consulta que confere os tipos das colunas atuais (o Gabriel roda) e o rascunho do
`CREATE TABLE` para o DBA.

### 5.2 Gravação

Na mesma transação de hoje, depois dos `INSERT` do cabeçalho e dos itens e antes da STP:

```sql
INSERT INTO TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL, CODPLPAG)
VALUES (:pNum, :pFilial, :pPlano)   -- uma vez por filial
```

A API confere que gravou o mesmo número de linhas que o número de filiais dos itens. Se não bater,
desfaz tudo, como já faz com os itens.

### 5.3 Leitura

- **Lista de pré-pedidos:** a coluna "Prazo" lê a tabela nova com junção externa e cai no
  cabeçalho quando não há linha (P5).
- **Alteração:** o endpoint que devolve o pré-pedido passa a devolver também os planos por filial.

## 6. API

- **Pedido de gravação:** troca `codPlPag` por `prazos: [{ codFilial, codPlPag }]`. O
  `CODPLPAG` do cabeçalho é calculado pela API (P3), nunca enviado pela tela.
- **Validação (400, nada gravado):**
  - falta plano para alguma filial dos itens: "Escolha o plano de pagamento da filial 27.";
  - plano para filial que não está nos itens;
  - filial repetida na lista;
  - plano que não existe na `PCPARCELASC` (a conferência de hoje, feita para cada plano).
- **Respostas da lista e da alteração:** ganham `prazos: [{ codFilial, codPlPag, descricao }]`.
  O `codPlPag` do cabeçalho continua na resposta.

## 7. A tela

### 7.1 Quadro "Gravar pré-pedido" com duas filiais

```
Gravar pré-pedido                                         Base: Época Distribuição
Fornecedor 234 · RECKITT BENCKISER — 12 itens · filiais 7 e 27

Plano de pagamento
  Filial 7    [156 - 28/35/42 (do fornecedor) ▾]   Prazo no termo: 28/35/42 dias
  Filial 27   [91 - 30 ▾]                          Prazo no termo: 30 dias
⚠ Filial 27: o prazo do termo (45 dias) é diferente do plano escolhido (91 - 30).

Observação 1 [______________________________]
...
```

- Com uma filial, a tela fica como hoje, com um seletor só.
- O botão de gravar só liga quando todas as filiais têm plano.
- O quadro continua sem barra de rolagem; se as linhas não couberem, o quadro fica mais largo e
  as filiais vão para colunas.

### 7.2 Lista de pré-pedidos

- Uma filial: como hoje (`156 · 28/35/42 dias`).
- Mais de uma: `7: 156 · 27: 91`, e a descrição de cada plano no `title`.

## 8. Pré-requisitos (antes do código)

1. ~~Bloco 1 da sp69~~ rodado em 16/12/2026: tipos aplicados ao DDL.
2. ~~O DBA cria a tabela na homologação~~ criada em 16/12/2026 na homologação e conferida pelo bloco 4 da sp69: estrutura certa, e a API conecta como EPCTI, o dono (sem GRANT).
3. **AGENTS.md:** a exceção de escrita da pré-compra ganha o `INSERT` na `TAB_PRE_PEDIDO_PRAZO`.
   É feita na própria `feat/calculadora-preco-rtc`, como as exceções das etapas 2 a 4 (decisão de
   11/12).
4. O Gabriel confirma que a API local aponta para a homologação antes dos testes de gravação.

## 9. Documentação

- `SCHEMA_BANCO.md`: a tabela nova, no quadro de escrita e no de estrutura.
- `DIVERGENCIAS.md`: não muda nenhum número, mas o comportamento muda. A 9815 guarda um plano por
  pré-pedido e, ao abrir um pré-pedido da web, mostra só o plano do cabeçalho (o da menor filial).

## 10. Testes

- Guarda da gravação: o SQL do `INSERT` usa só as colunas da seção 5.1, e o número de linhas é
  conferido.
- Serviço: as quatro validações da seção 6; P3 com as filiais `"7"` e `"27"` (a menor é 7, não
  `"27"` por ordem de texto).
- Tela (lib): o aviso por filial (P8); a leitura com fallback do cabeçalho (P5).
- Homologação: gravar um pré-pedido com duas filiais e planos diferentes e conferir as linhas com
  a sp69, bloco 3.
