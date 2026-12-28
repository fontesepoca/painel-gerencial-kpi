# Simulador de preço: o próximo vencimento na grade

**Data:** 28/12/2026. **Pedido de:** Gabriel. **Tamanho:** mudança pequena. **Branch:**
`feat/calculadora-preco-rtc`. **Situação:** aprovada pelo Gabriel em 28/12/2026 e implementada no mesmo dia.

## Para quê

O comprador vê, ao lado do estoque, a data em que vence o lote mais próximo. Hoje a tela não mostra validade
nenhuma. A 9815 tem essa data na consulta dela, com o nome "Prox Vencimento".

## O que o banco mostrou (sp101, 28/12/2026, fornecedor 234)

- A view é a `VW_DTVALIDADE_HARPIA`. O usuário da sessão a lê pelo nome, e a consulta levou 0,4 s.
- Tem data para 87% dos produtos com estoque da F7 e 77% da F24. Na F27, nenhum. F12, F25 e F34 não foram testadas.
- O `CODPROD` dela é texto; no Winthor é número.
- As datas não batem com as da `PCESTENDERECO`, de onde sai o "Venc" do papel.

## Como fica

| # | Decisão | Por quê |
|---|---|---|
| V1 | Coluna **"Próx. venc."**, no grupo Estoque, logo depois do Estoque disp. Só leitura | É informação do estoque. Encolhido, o grupo continua só no Estoque disp. |
| V2 | A conta da 9815: a **menor** data da view com `QTEST > 0`, por filial e produto | O mesmo número da rotina |
| V3 | Formato `06/06/27`. Sem data na view, "—" | Vazio não quer dizer "não vence": a dica da coluna explica |
| V4 | **Vermelho** se já venceu, **âmbar** se vence em até 90 dias. As cores são as da Cobe | O prazo de 90 dias é chamada do Claude, aprovada junto com a proposta |
| V5 | Linha TOTAL e produto novo: vazio | Data não se soma; produto novo não tem estoque |
| V6 | O papel **não muda** | Já está cheio, e a data ficaria ao lado de um Venc que pode dizer o contrário |
| V7 | O "Venc" do papel continua como está | É igual à 9815. A diferença entre as duas fontes se confere no depósito |

## Abordagens

**Mudou depois da aprovação, em 28/12/2026: ficou a B.** A aprovada foi a A, com a condição de conferir o acesso à view em
cada base. A conferência da homologação só tinha lido o dicionário. Com a API reiniciada, a view deu ORA-02019 (ela lê outro
banco, por um database link que a homologação não tem) e a grade inteira parou. Na produção, uma queda desse link faria o
mesmo. O que o comprador vê não mudou, a não ser a palavra "indisponível" no título quando a busca falha.

| | Como | A favor | Contra |
|---|---|---|---|
| A (aprovada, trocada pela B) | A view entra na consulta da página, **lida uma vez**, já agrupada, e ligada por filial e produto | Uma ida ao banco. Segue o que a grade já faz | Sem acesso à view, a grade inteira não abre: o acesso se confere antes, em cada base |
| **B (em uso)** | Uma consulta à parte, só com os produtos da página. Se falhar, a coluna sai "—", com "indisponível" no título | A grade abre mesmo sem a view | Mais uma ida ao banco por página, e mais código para manter |
| C | Buscar a data linha por linha, como o Preço oferta (`OUTER APPLY`) | É o jeito das últimas colunas | A view pode ser lida inteira a cada linha: até 600 leituras por página |

O código do produto, texto na view, é convertido em número, como a 9815 faz sem dizer. Mudou na implementação: a proposta
dizia comparar como texto, mas um zero à esquerda deixaria o produto sem data. A conversão usa `DEFAULT NULL ON CONVERSION
ERROR`: um código não numérico vira nulo e não derruba a grade.

## Antes de começar

- **Homologação: a view existe, mas não funciona** (ORA-02019, 28/12/2026). A coluna sai "indisponível" lá.
- **Produção: conferido** em 28/12/2026 (sp103, o mesmo SQL da API): 153 linhas com data, nenhuma repetida, e o 25281 da F7
  com 06/06/2027.
- **Minas Rural:** falta o mesmo, antes de ligar o simulador naquela base.

## Validação

- Teste novo com a regra, a posição, as cores e o "—"; os testes de posição das colunas acompanham o deslocamento de 1.
- A sp5 continua IDENTICO: a consulta de referência não muda.
- Com a API reiniciada, na homologação: **conferido em 28/12/2026**. A grade abre, a coluna diz "indisponível" nos dois temas,
  e a página continua em cerca de 1 s (antes 0,91 a 1,18 s; depois 0,97 a 1,39 s, a quente). O relatório abre igual.
- Na produção: a sp103, feita em 28/12/2026. Depois de subir, a data da tela igual à da view.

## Fora do escopo

- Imprimir a data no Relatório Pré-Compra.
- Avisar que o estoque não acaba antes de vencer: a view diz a data do primeiro lote, não a do estoque inteiro.
