# Simulador de preço: custo digitado NET sem ST e coluna de ST de entrada (etapa 1 da pré-compra)

**Data:** 10/12/2026. **Pedido de:** Gabriel ("NET sem ST, pois depois precisaremos incluir na parte da
simulação também a coluna ST de entrada. Atualmente só temos de saída"). **Tamanho:** mudança média
(consulta ganha 3 colunas; conta nova na tela; carrinho e termo ganham campos). **Branch:**
`feat/calculadora-preco-rtc`. **Situação:** aprovada em 10/12/2026; implementada em 10/12/2026 (falta a conferência no navegador).

É a **etapa 1 de 4** da gravação do pré-pedido (1. custo e ST de entrada · 2. gravar · 3. exportar ·
4. editar e cancelar). Vem primeiro porque os números gravados (`PRNET`, `VLST`, `PRCOMPRA`) dependem dela.

## O porquê
Na 9815 o comprador digita o preço **NET, sem ST**, e a rotina calcula o ST de entrada por cima
(confirmado por um comprador em 09/12/2026 e pela sp48: 89% dos 13.942 itens com ST). No simulador o
valor digitado substitui o custo da última compra (`VLULTPCOMPRA`), que **já tem o ST de entrada
dentro**. Sem esta etapa, o mesmo número digitado significaria coisas diferentes nas duas telas, e o
pré-pedido gravaria um `PRNET` errado.

## Objetivos
- O custo digitado passa a valer como **NET sem ST**.
- A grade, o quadro e o carrinho mostram o **ST de entrada** por unidade e o **NET**.
- **Produto não editado não muda de preço** (opção A, Gabriel, 10/12/2026).

## Fora do escopo
- Gravar, exportar, editar e cancelar (etapas 2 a 4).
- Mudar a fórmula do total da NF-e do termo (a suspeita de ST somado duas vezes está anotada à parte,
  CALCULADORA_RTC, "Em aberto").
- Ler o `VLSTULTENT` pronto (só 26% fecha com a fórmula; sp48 bloco 8b).

## Abordagens consideradas
- **A — a conta do preço parte de NET + ST de entrada (escolhida).** O digitado vira NET; o custo da
  conta é `NET + ST entrada`. Não editado: custo = `VLULTPCOMPRA`, como hoje. Nenhum preço de produto
  não editado muda, e as conferências já feitas contra a planilha continuam valendo.
- **B — a conta parte do NET.** Muda o preço de venda de todo produto com ST, inclusive os não editados,
  e o custo deixa de ter o imposto que a empresa paga na compra. Descartada.

## De onde vêm os números
**Do `PCEST` da filial, a última entrada** (gestor, 10/12/2026: "as alíquotas vêm da PCEST"; a
figura de saída da região não deve ter ST quando a compra tem). A consulta já lê o `PCEST E` — três
colunas, sem join novo:

| Coluna nova | Origem | Na 9815 vira |
|---|---|---|
| `PERCIVA` | `NVL(E.IVAULTENT,0)` | `PERCIVA` |
| `PERCALIQINT` | `NVL(E.ALIQICMS1ULTENT,0)` | `PERCALIQINT` |
| `PERCALIQEXT` | `NVL(E.ALIQICMS2ULTENT,0)` | `PERCALIQEXT` |

Medido no 65120, filial 25 (sp48, bloco 8, validado pelo gestor): IVA 58,72, 25 e 12 → ST 1,223655.
**Diverge da 9815**, que tira as alíquotas da figura de saída da região (no 66632 F7: 51,19 / 18 / 12,
enquanto o `PCEST` está zerado) — entra no `DIVERGENCIAS.md`. Usamos as alíquotas e a fórmula, e não
o `VLSTULTENT` pronto: só 26% dele fecha com a fórmula (sp48, 8b).

## A conta (a da 9815, com as alíquotas do `PCEST`)
O `VLULTPCOMPRA` **já tem o ST dentro** (gestor, 10/12/2026: "a 9815 parte do custo já com ST, por
isso ela retira").

Com `iva`, `int`, `ext` em %:

| | Custo **não digitado** (`C = VLULTPCOMPRA`) | Custo **digitado** (`N` = NET) |
|---|---|---|
| ST entrada | `C × (1 + iva) × int − C × ext` | `(N + IPI) × (1 + iva) × int − N × ext` |
| NET | `C − ST entrada` | `N` |
| Custo da conta do preço | `C` (como hoje) | `N + ST entrada` |

- IPI: o mesmo de hoje (`custo × PERIPI`). No caminho digitado, o IPI é sobre o **NET** (`N × PERIPI`),
  como a 9815. **A conferir na tela** com um produto com ST e IPI ao mesmo tempo.
- Sem ST no `PCEST` (`iva`, `int` e `ext` zero): ST entrada = 0 e NET = custo.
- Prova: 65120 F25, não digitado, `C = 4,420719` → ST 1,223655 (= o do gestor), NET 3,197064.
- **Um ponto só:** a conta fica numa única função no front (`lib/`), com teste. A etapa 2 repete a conta na API (não confia na tela) e
  um teste garante os mesmos números dos dois lados.
- Arredondamento: 6 casas, como o resto do cálculo (`CASAS_DO_CALCULO`).

## Como fica na tela
```
COMPRA
Custo de compra | NET (sem ST) | ST entrada | Qtd. negociada | ...
     4,4207     |    3,1971    |   1,2237   |     [50]       |
```
- **Grade, grupo Compra:** duas colunas novas, só leitura, depois do custo: **NET (sem ST)** e
  **ST entrada**. Entram na escolha de colunas e na impressão como as outras. Grupo encolhido: só o custo.
- **O campo digitável** (grade e quadro) passa a se chamar **"Custo NET (sem ST)"** e recebe o NET. A
  coluna "Custo de compra" mostra o custo da conta (`NET + ST entrada` quando digitado).
- **Quadro do produto:** mostra o ST de entrada só leitura. O **ST de saída continua editável**, como hoje.
- Linha simulada: digitar um NET diferente do NET calculado marca a linha como simulada.

## Simulações salvas antes da mudança
O custo digitado nelas foi pensado **com ST**. Elas ganham uma marca de versão: sem a marca, o digitado
continua valendo como custo com ST (entra pelo caminho "não digitado", com `C` = o valor salvo). Assim
nenhuma simulação antiga muda de número sozinha. (Decisão minha; corrigível.)

## Carrinho e termo
- Cada item do carrinho guarda também `custoNet`, `vlStEntrada`, `percIva`, `percAliqInt`,
  `percAliqExt` (a etapa 2 grava esses valores). Item antigo sem eles lê como zero.
- **Os dois STs ficam registrados e detalhados** (Gabriel, 10/12/2026): o carrinho e o termo mostram,
  por item e no total, o **ST de entrada** e o **ST de saída**, cada um com o seu nome. A fórmula do
  total da NF-e não muda nesta etapa.

## Testes
- A conta: 65120 F25 (não digitado) → ST 1,223655 / NET 3,197064; 35728 F7 (IVA 65 · 18 · 12 no `PCEST`) → ST 19,9125; 66632 F7 (`PCEST` zerado) → ST 0, NET = custo;
  produto sem figura → 0; digitado `N` com IPI → fórmula da tabela.
- Simulação salva sem a marca de versão: mesmos números de antes.
- Produto não editado: preço de venda igual ao de hoje (a conferência que já existe continua verde).

## O que fica para quem constrói
Nomes de funções e campos, posição exata das colunas no código, textos das dicas.
