# Simulador — Tabela gabarito do Relatório Pré-Compra

**Data:** 17/12/2026 · **Situação:** aguarda aprovação do Gabriel
**Tamanho:** mudança pequena/média. Só front: um painel, um arquivo de texto e um teste. Nada na API nem no banco.

## Por quê

O comprador recebe o Relatório Pré-Compra com dezenas de siglas (GMês, Cob., Cob.R, P.Pend, Tr:, NET dep.…) e
contas novas (giro e cobertura, 17/12/2026). Hoje a explicação só existe no `RELATORIO_PRE_COMPRA.md`, escrito
para o time de TI. O Gabriel quer que o comprador tire a dúvida sozinho, dentro do simulador.

## O que o comprador vê

- No menu **⋯** da grade, um item novo **"Tabela gabarito"**, acima do "Descartar edições", com a linha de
  apoio "O que é cada campo do Relatório Pré-Compra e como se calcula". Fica habilitado sempre, com ou sem
  consulta na tela.
- O item abre um **painel lateral** na metade direita, igual ao do carrinho: véu sobre a grade, fecha no
  clique fora, no **Esc** e no botão **"Voltar à simulação"**; em tela estreita (< 768px) ocupa a largura
  toda; a rolagem fica dentro do painel.
- No topo do painel: o título, o `<ControlesDeExibicao />` e uma **busca** ("Buscar campo…") que filtra as
  linhas pelo nome do campo ou pelo significado, sem diferenciar acento nem maiúscula.
- Quatro **abas**, na ordem em que o papel é lido:

| Aba | Conteúdo | Vem da seção do `.md` |
|---|---|---|
| Cabeçalho e produto | Os campos do cabeçalho da folha e do título de cada produto | 1 e 2 |
| Colunas | As colunas de cada filial, na ordem do papel, e a linha TOTAL | 3 e 4 |
| As contas | GMês, Cob., Ritmo, Cob.R e TOTAL, com o exemplo do 65118/7 (11.355 ÷ 1.752 = 6,5 meses; 11.355 ÷ 2.667 = 4,3 meses) e o porquê de cada conta | 6 |
| As cores | O fundo de cada etapa e a cor do número (vermelho, âmbar, verde, azul) | 5 |

- Nas abas de campos, a tabela tem três colunas: **Campo** (a sigla como sai no papel, com "linha 1" ou
  "linha 2" quando a coluna tem duas), **O que é** (o nome sem abreviação) e **Como se lê / se calcula**.
- Busca sem resultado: "Nenhum campo com 'xyz'. Tente a sigla como sai no papel, por exemplo Cob."

## As regras

- **Linguagem de comprador.** Nenhum nome de tabela ou coluna do banco (`PCEST…`), nenhum "Da 9815" / "Da
  grade", nenhum link para divergência. "Quantas unidades entraram na última nota", não
  `PCEST.QTULTENT`.
- **Um arquivo só do gabarito** (decisão do Gabriel, 17/12/2026): `client-new-kpi/lib/gabaritoDoRelatorio.ts`,
  com uma lista por aba. O `RELATORIO_PRE_COMPRA.md` continua sendo a documentação técnica; os dois
  convivem.
- **Teste-guarda (sp78):** toda coluna que o papel imprime (os rótulos do cabeçalho em `BlocoDoProduto.tsx`)
  tem a sua linha no gabarito, e nenhuma linha do gabarito cita campo que o papel não tem mais (o Furo, por
  exemplo). Coluna nova no papel sem explicação no gabarito quebra a suíte.
- **O mesmo texto da grade:** onde a grade tem o mesmo campo com hover (GMês, Cob., Cob. ritmo, os meses),
  o gabarito diz a mesma coisa. Minha decisão: o texto de cada conta nasce em `coberturaDoEstoque.ts` /
  `colunasDaGrade.ts` e o gabarito o reusa quando existe, para não divergir.
- **Dois temas**, sem efeito visual que só exista em um (PADROES_DE_TELA.md).
- **Nada guardado no navegador:** cada vez que abre, começa na aba "Colunas" e com a busca vazia.

## Fora do escopo

- Explicar as colunas da grade que não saem no papel (elas já têm hover).
- Imprimir ou exportar o gabarito.
- Mostrar o gabarito dentro do quadro de impressão. (Nota: um link "O que é cada campo?" no quadro do
  Relatório Pré-Compra seria barato; fica para depois, se o Gabriel quiser.)

## Abordagens consideradas

| Abordagem | Troca | Escolha |
|---|---|---|
| **Arquivo só do gabarito**, em linguagem de comprador, com teste-guarda | Dois textos sobre o mesmo campo (o `.md` técnico e o gabarito), mas o teste impede que uma coluna fique sem explicação | **Escolhida pelo Gabriel** |
| Ler o `.md` direto na tela | Um texto só, mas o comprador leria nomes de tabela; e mostrar markdown pede biblioteca nova ou leitor feito à mão | descartada |
| Texto escrito direto no componente (JSX) | Mais rápido, mas sem lista para o teste conferir | descartada |

## Decisões minhas (para conferir)

- G1: as quatro abas e a ordem delas; abre em "Colunas".
- G2: o item fica no ⋯ acima do "Descartar edições", e habilitado mesmo sem consulta.
- G3: a busca filtra por campo e por significado, sem acento.
- G4: o exemplo das contas é o 65118/7 medido em produção (sp75 bloco 3).
- G5: o teste-guarda lê os rótulos do cabeçalho do papel.
