# Simulador de preço: o comprador escolhe a região

**Data:** 30/11/2026. **Pedido de:** Gabriel. **Tamanho:** mudança pequena. **Branch:**
`feat/calculadora-preco-rtc`. **Revê:** a spec 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador,
que deixava "o comprador escolher outra região" fora do escopo.

## O que o Gabriel pediu (30/11/2026)

- O comprador simula **uma região por vez**.
- A tela abre na **região padrão de hoje**: a do vínculo do comprador com a filial, na
  `TAB_REG_PR_FILIAL`, buscada como na rotina em operação.
- Depois ele pode **trocar para outra região ativa vinculada ao cadastro dele**.

## O que o banco mostrou (Gabriel, 30/11/2026)

- `PCREGIAO` tem `NUMREGIAO`, `REGIAO` (nome), `UF`, `CODFILIAL` e `STATUS` (`A` ativa, `I`
  inativa), entre outras.
- O `CODFILIAL` da `PCREGIAO` **não** é a filial em que o comprador usa a região: a região 1 é da
  filial 7, e a matrícula 5476 a usa nas filiais 7, 12, 24, 25, 27 e 34. Por isso a lista **não**
  filtra por `PCREGIAO.CODFILIAL`.
- Cerca de 100 regiões têm preço na `PCTABPR`.

## Como fica

**Quais regiões aparecem:** as do cadastro do comprador — todas as `NUMREGIAO` distintas da
`TAB_REG_PR_FILIAL` da matrícula, **em qualquer filial**, com `PCREGIAO.STATUS = 'A'`. Ordem:
número da região. Cada opção: "1 — MINAS GERAIS".

**A padrão:** a do vínculo na filial escolhida, como hoje, marcada "(seu vínculo)". Ela aparece
mesmo se estiver inativa, para a tela nunca abrir numa região que não está na lista.

**API**
- A consulta `VinculosDeRegiao` passa a trazer também o nome e a situação, com
  `LEFT JOIN PCREGIAO R ON R.NUMREGIAO = V.NUMREGIAO` (o EDI já lê a `PCREGIAO`, que está no SQL
  v3). Continua com um bind só, `:matricula`.
- `GET /api/simulador-preco/vinculos` continua com **uma linha por vínculo** (filial + região) e
  ganha, em cada linha, `nomeRegiao` e `ativa` (`PCREGIAO.STATUS = 'A'`). Não há lista de regiões
  à parte: a tela tira dela as regiões que o comprador pode escolher (`regioesDoComprador`, em
  `lib/filtroSimulador.ts`) — as distintas e ativas, mais a do vínculo da filial.
- O pedido da consulta ganha `numRegiao` **opcional**. Nulo = a do vínculo, como hoje.
- **Validação no servidor**, sempre — a tela não é confiável:
  - sem vínculo na filial: recusa, como hoje ("Você não tem região vinculada na filial X…");
  - mais de uma região na mesma filial: recusa, como hoje;
  - `numRegiao` informado: tem de estar entre as regiões do cadastro da matrícula **e** ativa, ou
    ser a do vínculo da filial. Senão: "A região N não está ativa no seu cadastro."
- A resposta continua devolvendo `numRegiao`, a região usada.

**Tela**
- **Um seletor "Região"** no cartão de filtros, ao lado da filial. Ele vem com a do vínculo da
  filial e muda junto quando a filial muda — a escolha **não é lembrada** (volta ao vínculo ao
  abrir a tela ou trocar de filial).
- A troca de região vale no próximo **Consultar**, como a filial e os fornecedores.
- A linha de informações diz "Região 3 — RIO DE JANEIRO (vínculo)" ou "Região 33 — BAHIA
  (escolhida)".
- **As simulações já são guardadas por filial e região** (`filial|região`): cada região tem as
  suas edições, e trocar de região não mistura nem apaga nada.
- Comprador com uma região só: o seletor aparece com uma opção, desabilitado.

## Validação

- **sp17/sp18:** a chave `filial|região` com a região escolhida.
- **Serviço (padrão do pr2/sp22, sem banco):** região do cadastro e ativa → usa; fora do cadastro
  → recusa; inativa → recusa, exceto a do vínculo; nula → a do vínculo; sem vínculo na filial →
  recusa como hoje.
- **No banco, pelo Gabriel:** a sp6 com uma região escolhida diferente da do vínculo.

## Fora do escopo

- Simular mais de uma região ao mesmo tempo.
- Regiões fora do cadastro do comprador.
- Lembrar a última região escolhida.
