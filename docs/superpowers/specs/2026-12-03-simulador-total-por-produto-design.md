# Simulador de preço: linha "Total" do produto nas várias filiais

**Data:** 03/12/2026. **Pedido de:** Gabriel ("adicionar uma linha Total [d]os produtos das filiais
filtradas": F7 estoque 100 + F27 estoque 150 → total 250). **Tamanho:** mudança pequena (só tela;
nenhuma conta do preço muda, nenhuma consulta nova). **Branch:** `feat/calculadora-preco-rtc`.
**Situação:** aprovada em 03/12/2026 com a Qtd. negociada também somando ("Somar a negociada"); implementada no mesmo dia.

## O porquê
Com várias filiais, o mesmo produto aparece numa linha por filial. Para decidir a compra, o
comprador soma de cabeça o estoque e as vendas das filiais. A linha de total faz a soma.

## Como fica
```
65118  CD COLGATE…  F7    100  …  456 300 900 48   4,1552  [ 100 ] [ 10 ]  …
65118  CD COLGATE…  F27   150  …  120  80 210 12   4,2001  [  50 ] [  5 ]  …
       Total · 2 filiais  250  …  576 380 1.110 60             150     15            ← linha mais fina
```
- **Só com o produto em duas filiais ou mais**, logo depois da última filial dele (acima da
  divisória forte que já separa um produto do outro). Com uma filial, nada muda.
- **Soma (Gabriel):** o **Estoque** (gerencial, reservado, bloqueado e disponível), as **Vendas**
  (os quatro meses), a **Qtd. negociada** e a **Qtd. bonificada**.
- **Tudo o mais fica VAZIO** — sem "—" (Gabriel: "deixe apenas vazio campos que não terão
  alteração"): Curva ABC, comissão, classe, CST, NCM, custo, verba, Entrada, Custo,
  Saída, Preço e Reforma. Custos e preços são de cada filial: somar ou tirar média enganaria.
- **Mais fina que as outras linhas** (Gabriel): fonte de apoio (a menor da tela), margem vertical
  mínima, números em negrito. Na coluna fixa do produto, "Total · 2 filiais".
- **Só leitura:** não tem campo, não abre o quadro do produto, não entra no Tab nem no Enter de
  custo em custo.
- **Nulo:** filial sem linha na PCEST (estoque/vendas em branco) conta como zero na soma; se todas
  as filiais estiverem em branco naquela coluna, o total fica em branco.
- **Qtd. negociada e bonificada:** somam o valor que está NA TELA de cada filial — o digitado ou, quando os totais
  da negociação travam a célula, o valor travado. Filial sem nada digitado não soma.
- A paginação conta produtos (desde 01/12/2026): as filiais de um produto ficam sempre na mesma
  página, e o total é sempre completo.
- Funciona com colunas escondidas e grupos encolhidos (a linha tem as mesmas 42 células, e o CSS
  das colunas vale para ela), nos dois temas e nas duas leituras.

## Abordagens
- **Linha extra por produto, na própria tabela (proposta).** As colunas batem por construção.
- Uma coluna "Total" ao lado de cada número: dobraria a largura de uma grade que já não cabe.
- Agrupar as filiais numa linha só (com a de cada filial abrindo embaixo): muda a edição, que é por
  filial. Fora do pedido.

## Como se faz
- `lib/totalDoProduto.ts` (novo, testado): dado as linhas de um produto e as Qtd. negociada e bonificada que valem
  em cada uma, devolve as somas (nulo quando todas são nulas).
- `TabelaSimulador.tsx`: depois da última filial de um produto com 2+ filiais, uma `LinhaDeTotal`
  com as 42 células (vazias, menos as somas); a marca de fim de produto passa para ela.
- `globals.css`: a linha fina (`linha-de-total`), nos dois temas.
- Teste novo **sp33**: somas, nulos, produto de uma filial sem total, a negociada e a bonificada travadas.

## Validação
- sp33 e sp28–sp32 passando; tsc e eslint limpos.
- Gabriel, na tela: produto em F7 e F27 contra a consulta dele na PCEST; uma bonificada digitada.

**Cor (03/12/2026, Gabriel: "diferencie na cor da fonte a soma do total das filiais"):** as somas e
o "Total · N filiais" em azul (`--primary`, nos dois temas); negativo continua vermelho.

**Linha entre produtos (03/12/2026):** os mesmos 2px, mais escura — `--text-muted` no lugar do
`--border-strong` (Gabriel escolheu "2px mais escura" em vez de engrossar).
