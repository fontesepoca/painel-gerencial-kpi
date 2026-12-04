# Carrinho por seleção na grade — design

**Status:** decisões do Gabriel em 04/12/2026 (perguntas respondidas); implementação na mesma data.
**Rotina:** Simulador de Preço, modo Compra (`client-new-kpi/app/simulador-preco`).

## Por quê

Hoje cada produto entra no carrinho por um 🛒 na linha e uma pergunta. Com dezenas de produtos, são
dezenas de cliques e perguntas. A seleção junta tudo num gesto: marca as linhas, adiciona de uma vez.

## O que o Gabriel decidiu

- O 🛒 da linha vira um **checkbox**, na mesma coluna (depois de "Verba (R$/un)"). O **Tab ignora** o
  checkbox, como ignora o 🛒 hoje.
- **"Adicionar N selecionados"** fica na **barra de ações**, ao lado do "Ver carrinho".
- Antes de adicionar, **pergunta com a lista**: produto, filial e quantidades de cada um, e quantos
  substituem itens que já estão no carrinho. [Voltar à simulação] [Adicionar].
- Um checkbox **"marcar todos"** no título da coluna marca as linhas **desta página** que podem entrar.
- Depois de adicionar, **a seleção zera** e as linhas que entraram ficam com o **check verde**.

## Como fica

| Linha | O que aparece na coluna |
|---|---|
| Pode entrar (qtd. negociada e preço novo) | checkbox; com check verde ao lado se já está no carrinho |
| Não pode entrar e já está no carrinho | o 🛒 apagado com o check verde (como hoje) |
| Não pode entrar | nada |

- Linha marcada que deixa de poder entrar (apagou a qtd., a verba passou do custo) é **desmarcada
  sozinha**.
- A seleção vale **entre páginas** (marca na página 1, vai à 2, marca mais) e até o F5. Trocar de modo
  zera a seleção.
- O "marcar todos" fica **meio marcado** quando só parte das linhas que podem entrar está marcada.
  Clicar com tudo marcado desmarca as da página.
- O botão da barra mostra quantos estão marcados e fica desabilitado com zero.
- O quadro do produto continua com o seu "Adicionar ao carrinho", sem mudança.

## Calls minhas (Claude), para conferir

- Os números de cada linha marcada são os **da hora em que ela foi vista por último**: na página à
  vista, eles acompanham cada edição; numa página que saiu da tela, ficam os de quando ela saiu (nada
  muda nela sem voltar a ela).
- Com muitos itens, a lista da pergunta rola por dentro a partir de ~10 linhas: é a exceção ao "quadro
  sem rolagem", porque a lista não tem tamanho fixo.
- A pergunta de um item só (a do 🛒) sai; a nova serve de 1 a N.
