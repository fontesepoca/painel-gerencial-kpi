# Simulador de preço: várias filiais na mesma consulta

**Data:** 01/12/2026. **Pedido de:** Gabriel. **Tamanho:** projeto (API, SQL, front). **Branch:**
a própria `feat/calculadora-preco-rtc` (Gabriel, 01/12/2026: sem branch nova).
**Situação:** implementada em 01/12/2026, sem commit; falta a sp6 com várias filiais e os prints
com a Leitura ampliada. Desvios do plano registrados no fim, em "Na implementação". **Base:** specs
2026-11-24-simulador-paginacao-no-backend, 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador,
2026-11-30-simulador-escolher-regiao, 2026-12-01-simulador-totais-da-negociacao.

## O pedido

O comprador marca **várias filiais**, como no filtro de filiais do DRE, e consulta todas de uma
vez. Na grade, **cada produto aparece uma vez por filial, em linhas seguidas**:

```
Produto            Filial   …colunas de hoje…
49555 VANISH 1L    F7       (dados da filial 7)
49555 VANISH 1L    F27      (dados da filial 27)
49556 VANISH 2L    F7
49556 VANISH 2L    F27
```

- Os dados de cada filial ficam **separados**: nada é somado nem consolidado entre filiais.
- Cada linha diz a filial: uma coluna **Filial, fixa (sticky) ao lado da coluna do produto**.
- O padrão visual e o uso continuam os de hoje.

**Por quê:** o comprador negocia para mais de uma filial e quer ver o efeito em todas sem trocar o
filtro e consultar de novo.

## Decisões do Gabriel (01/12/2026)

| # | Decisão |
|---|---|
| F1 | O filtro de filiais é o do DRE: multisseleção em lista, o mesmo componente e o mesmo comportamento. |
| F2 | Uma linha por **produto × filial**, consecutivas, sem consolidar. Coluna Filial fixa ao lado do produto. |
| F3 | **Cada filial usa a região do vínculo dela** (`TAB_REG_PR_FILIAL`), e não uma região para todas. |
| F4 | **Um SQL só, com os pares filial + região** (abordagem A abaixo). |

## Abordagens consideradas

| | Como | A favor | Contra |
|---|---|---|---|
| **A (escolhida)** | A API resolve a região de cada filial e manda os pares num bind; o SQL testa o par no lugar de `TP.NUMREGIAO = :numRegiao`. Ordem e páginas no SQL. | Uma ida ao banco por página; a paginação no back-end (24/11) continua. | O SQL difere do script da rotina numa linha (a sp5 registra a diferença); o teste pelo par pode tirar o índice da `PCTABPR` → medir. |
| B | O SQL de hoje, sem mudar, uma vez por filial; a API junta, ordena e pagina em C#. | SQL idêntico ao da rotina. | Cada página traz TODOS os produtos de cada filial: desfaz na prática a paginação no back-end. Fica de reserva se a medição de A for ruim. |
| C | Uma região escolhida vale para todas as filiais. | SQL quase igual. | Recusado em F3: filial com preço de região que não é a dela. |

## Como fica

### Filtro (front)

- O `SeletorFiliais` hoje vive dentro de `components/dre-gerencial/FiltrosDre.tsx`. Sai para um
  componente compartilhado (ex.: `components/ui/SeletorFiliais.tsx`) e o DRE passa a importá-lo
  **sem mudar de comportamento**. O simulador usa o mesmo.
- A lista do simulador continua sendo as filiais em que o comprador tem vínculo (a de hoje).
- `EstadoDosFiltros.codFilial: string` vira `filiais: string[]`. O Consultar exige ao menos uma
  ("Escolha ao menos uma filial."), junto com o fornecedor obrigatório.
- **Seletor de região (escolha de 30/11):** com **uma** filial marcada, funciona como hoje. Com
  **mais de uma**, fica desligado, com a dica "Com várias filiais, cada uma usa a região do seu
  vínculo." *(chamada do Claude: a escolha de região de 30/11 é por filial, e com várias filiais
  F3 já diz qual vale.)*
- A linha que hoje mostra a região da consulta passa a listar os pares: "F7 · região 90, F27 ·
  região 12".

### API

- `SimuladorPrecoFiltroDto.CodFilial` (texto) vira `Filiais: IReadOnlyList<string>`. Validação:
  ao menos uma; só dígitos; sem repetir (ordenadas como número); teto de filiais por consulta
  *(chamada do Claude: 10 — acima, "divida a consulta")*.
- **A região de cada filial** sai como hoje, filial por filial (vínculo do comprador; com uma
  filial só, a escolhida também vale). As recusas de hoje continuam, agora nomeando a filial:
  filial sem vínculo, filial com mais de uma região. **Uma recusa recusa a consulta inteira**
  (não devolve meia grade).
- **Bind dos pares:** texto `,7:90,27:12,` (filial:região, entre vírgulas). Formato montado e
  testado numa função pura.
- **Resposta:** `ConsultaSimuladorDto.NumRegiao` (um) vira `Regioes: [{ CodFilial, NumRegiao }]`,
  na ordem das filiais. Cada linha já traz `CodFilial` (o SQL devolve `TO_CHAR(CODFILIAL)`).

### SQL (`SimuladorPrecoQueries`)

- `E.CODFILIAL IN (:codFilial)` e `TP.NUMREGIAO = :numRegiao` viram o teste do par:
  `INSTR(:pares, ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0`
  (a forma exata e a de menor custo ficam para a medição; manter binds posicionais do ODP.NET).
  Para o Oracle continuar usando os índices, a lista de filiais pode seguir também num
  `E.CODFILIAL IN (…)` por bind de lista *(a decidir pela medição)*.
- **Ordem:** a de hoje, com a filial logo depois do produto:
  `CLASSEVENDA NULLS LAST, DESCRICAO, CODPROD, TO_NUMBER(CODFILIAL), CODIGOTRIBUTACAO NULLS LAST, OCORRENCIA`.
- **Páginas por produto, não por linha:** o `OFFSET/FETCH` passa a cortar por
  `DENSE_RANK() OVER (ORDER BY CLASSEVENDA NULLS LAST, DESCRICAO, CODPROD)`. Assim as filiais de
  um produto nunca se separam entre duas páginas. Página = 100 **produtos** (até 100 × filiais
  linhas). O `totalItens` passa a contar produtos; a resposta leva também o total de linhas
  *(chamada do Claude: a tela mostra "N produtos · M linhas")*.
- A busca, as classes, a lista de códigos e o "ver só os simulados" valem como hoje, para todas
  as filiais marcadas.
- **sp5:** deixa de dar IDENTICO; passa a conferir que a ÚNICA diferença para o script da rotina
  é o trecho do par. **sp14:** medição nova com 1, 2 e 3 filiais (Gabriel roda no banco).

### Grade (front)

- **Coluna Filial** ("F7"), estreita, `sticky` logo à direita da coluna do produto, nas duas
  tabelas (a principal e a dos produtos novos). Com uma filial só, a coluna aparece do mesmo
  jeito *(chamada do Claude: a grade não muda de forma conforme o filtro)*.
- **Agrupamento visual:** o produto se repete em cada linha (como no pedido). Entre filiais do
  mesmo produto, a linha divisória é a fina de hoje; entre produtos, a divisória mais marcada, nos
  dois temas. Sem fundo alternado por grupo (as faixas verde/vermelha/azul já usam fundo).
- **As cores por coluna** (`nth-child` em `globals.css`: Entrada 12–17, Custo 18–20, Saída
  21–26) andam **+1** com a coluna nova. Conferir também os totalizadores e o cabeçalho de grupo.
- O estoque, os preços, a Reforma e tudo o mais de cada linha são os da filial da linha.

### Edições, simulações salvas e totais

- **A chave de hoje não muda:** ajustes e totais da negociação são guardados por
  `filial|região`. Cada linha lê e grava na chave da **sua** filial e região. As simulações
  salvas antes continuam valendo.
- O quadro do produto edita a linha clicada (produto + filial); o título diz a filial.
- **Totais da negociação:** por filial + região + família, como já são — nunca somam filiais.
  A faixa do quadro diz a filial ("família do fornecedor 815 na F7").
- **Salvar / Limpar simulações / "ver só os simulados":** atuam em todas as chaves das filiais
  da consulta. A lista de códigos simulados é a união delas.
- **Calculadora da Receita:** as alíquotas dependem do município da filial (IBS municipal).
  `useAliquotasRtc` passa a pedir por filial, uma vez por filial da página.
- **Produto novo (digitado):** o quadro de produto novo ganha a escolha da filial, entre as
  marcadas *(chamada do Claude)*.

### Pontos que a revisão levantou (01/12/2026)

- **A `OCORRENCIA` passa a contar por filial.** O `ROW_NUMBER() OVER (PARTITION BY C.CODPROD,
  C.CODIGOTRIBUTACAO …)` da `ConsultaPaginada` não tem a filial: com várias, a F27 viraria "#2" do
  produto da F7 e quebraria a chave da linha e as simulações salvas. A partição ganha
  `C.CODFILIAL`. Com uma filial só, a ocorrência é a mesma de hoje (as salvas continuam valendo).
- **A classe e a descrição são do produto**, não da filial: vêm da `PCPRODUT` (`P.CLASSEVENDA`,
  `P.DESCRICAO`). O `DENSE_RANK` por `CLASSEVENDA, DESCRICAO, CODPROD` não separa as filiais de um
  produto.
- **Os filtros valem por produto** *(chamada do Claude)*: classe e busca já são do produto; no
  "ver só os simulados", um produto simulado em uma filial aparece com **todas** as filiais
  marcadas (o comprador vê o efeito ao lado das outras). O filtro entra antes do `DENSE_RANK`.
- **Produto que só existe em algumas filiais** aparece só nelas: a grade mostra as linhas que o
  SQL devolve, sem linha vazia para a filial ausente *(chamada do Claude)*.
- **Salvar e Limpar atuam só nas filiais da consulta atual** *(chamada do Claude)*: as chaves de
  outras filiais, salvas antes, ficam como estão.
- **Região escolhida com várias filiais:** a API **recusa** ("Com várias filiais, cada uma usa a
  região do seu vínculo.") — a tela não manda, mas a API não confia na tela *(chamada do Claude)*.

## Validação

- **Sem banco:** função dos pares (formato, ordem, repetidas, inválidas); serviço com repositório
  falso (estilo sp23): várias filiais com regiões diferentes; uma sem vínculo recusa tudo; teto
  de filiais; resposta com os pares. Front: ajustes lidos por linha na chave da filial; totais
  não se misturam entre filiais; chave da linha + filial única.
- **Com banco (Gabriel):** sp6 com 2 filiais (linhas consecutivas por produto; página não corta
  produto; a linha de cada filial igual à da consulta de uma filial só, com a mesma região);
  sp14 com 1/2/3 filiais; sp5 com a diferença única.
- **Critério de tempo (Gabriel, 01/12/2026):** a página com **3 filiais** pode levar até **2× o
  tempo de hoje com 1 filial** (mesmo fornecedor, mesma página). Acima disso, volta-se à
  abordagem B (um SQL por filial) ou se ajusta o teste do par antes de seguir.
- **Medição (sp26, Gabriel, 01/12/2026): passou.** Blocos 1 a 3 — a página com 3 filiais ficou
  "no mesmo esquema" do tempo de hoje com 1 filial (dentro de 2×). Bloco 4 (`SO_HOJE`) = **0**
  em 12 s; bloco 5 (`SO_PARES`) = **0** em 13 s: com uma filial só, os pares devolvem
  exatamente as linhas de hoje. Segue a abordagem A com o teste do par por `INSTR`.
- **Na tela, com a Leitura ampliada:** coluna Filial fixa ao rolar para o lado; cores das faixas
  no lugar.

## Fora do escopo

- Somar, comparar ou consolidar filiais (total por produto, diferença entre filiais).
- Uma região escolhida para várias filiais (F3).
- Mudar a chave das simulações salvas.

## Na implementação (01/12/2026)

- **A coluna Filial não é uma segunda coluna fixa**: é a terceira parte da célula fixa do produto
  (código | produto | filial), como o código e o produto em 24/11. Duas colunas `sticky` lado a
  lado abrem fresta (documentado no `globals.css`). Por isso as faixas de cor **não** andaram uma
  coluna, ao contrário do que a spec previa.
- **A divisória entre produtos** é a borda de baixo da última linha de cada produto, só quando a
  página tem mais de uma filial; com uma filial, a grade fica como antes.
- **O total de produtos** é `COUNT(DISTINCT CODPROD) OVER ()` no mesmo SELECT do `DENSE_RANK`.
- **O código da filial no par** sai do vínculo ("07" pedido vira "7", como na PCEST).
- **O produto novo** ganhou `codFilial` opcional só para identificar a linha; os novos continuam
  numa lista única (estão fora da Reforma, e a conta não depende da filial).
- **Salvar e Limpar ficaram como antes** (revisão final): o Salvar grava todos os rascunhos (só existem os
  das consultas que o comprador mexeu) e o Limpar apaga o que o comprador marcar no quadro dele. A
  frase da seção "Edições" que os restringia às filiais da consulta não foi implementada: mudaria um
  comportamento aprovado em 23/11 sem ganho para quem usa. O "Voltar tudo ao SQL" é que atua só nas
  filiais da consulta.
- **A tela também aplica o teto de 10 filiais** (o "Todas" do seletor não liga um Consultar que a API
  recusaria), e uma filial com número enorme é recusada com "Escolha uma filial." em vez de erro 500.
