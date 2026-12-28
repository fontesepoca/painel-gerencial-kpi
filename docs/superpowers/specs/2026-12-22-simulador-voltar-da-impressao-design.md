# Simulador — voltar das telas de impressão

**Data:** 22/12/2026 · **Pedido:** Gabriel, 22/12/2026 · **Situação:** opção escolhida pelo Gabriel ("Botão que volta"), implementada e conferida.

## O problema

O termo, o pré-pedido e a tabela gabarito abrem numa aba nova, sem botão de voltar. O comprador tende a clicar no X da
janela e fecha tudo: o carrinho fica salvo, mas a consulta e os filtros se perdem. As abas também têm todas o mesmo
título, "Época Analytics".

## Caminhos avaliados

| Caminho | Resultado |
|---|---|
| **Botão que fecha a aba da impressão** | **Escolhido.** Volta para a tela de origem como ela estava, sem mexer nas folhas |
| Imprimir sem abrir aba, como o Relatório Pré-Compra | Fica para depois, se duas abas ainda confundirem: as três folhas teriam de ser conferidas de novo no papel |
| Fechar a aba sozinha depois de imprimir | Descartado: o navegador não diferencia "imprimiu" de "cancelou" |

## Como fica

```
[← Voltar ao carrinho]  Termos de negociação  1 termo, um por folha.            [Tema] [Leitura] [Imprimir / salvar PDF]
                        A tela de onde você veio continua aberta na outra aba.
```

| Tela | Botão | Se não houver outra aba, vai para | Título da aba e nome do PDF |
|---|---|---|---|
| Termo | Voltar ao carrinho | `/simulador-preco` | "Termo de negociação - fornecedor - Filial 7", ou "Termos de negociação - 3 termos" |
| Pré-pedido | Voltar aos pré-pedidos | `/simulador-preco/pre-pedidos` | "Pré-pedido 44264" |
| Tabela gabarito | Voltar à simulação | `/simulador-preco` | "Tabela gabarito" |

- **O clique** fecha a aba, e o navegador mostra a de origem.
- **Se o simulador não estiver aberto em outra aba,** ou o navegador não deixar fechar, a própria aba vai para a tela de
  origem. Sem isso, quem já tivesse fechado a simulação fecharia o navegador inteiro ao "voltar". Quem responde é o
  simulador e a lista de pré-pedidos, por um `BroadcastChannel`, como na troca de base. Só vai o aviso, nenhum dado.
- **A frase da outra aba** só aparece quando ela de fato respondeu.
- O botão não sai no papel. A barra das três telas passa a ser um componente só.

Nada muda nas folhas, nas margens, na impressão automática, na API ou no banco. Nada novo é guardado no navegador.

## Conferência

- Fechar a aba aberta com `noopener` e voltar à de origem: testado no Chrome e no Edge antes de escrever o código.
- `sp96_voltar_da_impressao.mjs`: a pergunta entre abas, com e sem resposta, e as ligações nas telas.
- No Chrome e no Edge, com o `abaDeOrigem.ts` numa página de teste, e no app, no navegador embutido: com o simulador
  aberto a aba fecha e ele volta para a frente; sem ele, a aba vai para a tela de origem.
- Achado na tela: o título ficava "Época Analytics", porque o Next escreve o dele depois. Passou a ser reaplicado.
