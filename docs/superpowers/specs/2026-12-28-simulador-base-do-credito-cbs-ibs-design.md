# Simulador de preço: o crédito de CBS e IBS igual ao da nota do fornecedor

**Data:** 28/12/2026. **Pedido de:** Gabriel. **Tamanho:** mudança média, só no front. **Branch:**
`feat/calculadora-preco-rtc`. **Situação:** aprovada pelo Gabriel e implementada em 28/12/2026.

## Para quê

O crédito de CBS e IBS da compra está maior do que o real. Crédito a mais deixa o custo e o preço de venda menores do que
deveriam ser.

**Pergunta do Gabriel (28/12/2026):** "O crédito de CBS/IBS da compra deve ser calculado sem o ICMS-ST e sem o IPI?"
**Resposta de Ian Barbosa:** "isso"; "o credito é o mesmo valor destacado na nota do fornecedor".

A LC 214/2025 diz o mesmo: o crédito é o destacado na nota (art. 47), e a base não leva o IPI nem, até 2032, o ICMS, o PIS e a
COFINS (art. 12, § 2º).

## O que existe hoje

O crédito é calculado sobre o Totalizador da Entrada (V): custo com o ST + IPI + frete − os créditos de ICMS, PIS e COFINS. São
três diferenças para a nota do fornecedor:

1. **O ST de entrada** está dentro.
2. **O IPI** está dentro.
3. **O ICMS do próprio fornecedor, nos produtos com ST, também está dentro.** A conta só tira o ICMS de que nós temos crédito, e em
   produto com ST esse crédito é zero. Mas o fornecedor destaca o ICMS dele na nota, e a CBS dele não incide sobre esse valor. A
   alíquota já vem na consulta: é a externa da última entrada (`PERCALIQEXT`), a mesma que calcula o ST. Nas linhas medidas da
   Colgate, ela é de 12% na maioria da F25, como o ICMS de entrada da maioria dos produtos na F7.

Tirar só o ST e o IPI não chegaria ao "mesmo valor destacado na nota". Esta spec tira os três.

O termo de negociação tem **outra cópia** dessa base, em `impostosDoTermo` (`lib/carrinho.ts`), com o mesmo problema.

## Como fica

```
NET da nota        = custo de compra − ST de entrada
ICMS da nota       = NET × ICMS de entrada; sem crédito de ICMS, NET × alíquota externa do ST
Base do crédito    = (NET − ICMS da nota − PIS e COFINS da nota + frete FOB) × comprada ÷ (comprada + bonificada)
Crédito de CBS/IBS = Base do crédito × alíquota já reduzida
```

O **custo não muda de composição**: ST e IPI continuam nele, porque são pagos. O Totalizador da Entrada fica igual. Só o crédito que
sai dele diminui.

65118 F25, sem bonificação, produto com redução de 60% (medido em homologação):

| | 2026 hoje | 2026 depois | 2027 hoje | 2027 depois |
|---|---|---|---|---|
| Totalizador da Entrada | 6,1999 | 6,1999 | 6,1999 | 6,1999 |
| Base do crédito | 6,1999 | **3,9457** | 6,1999 | **3,9457** |
| Crédito de CBS + IBS | 0,0248 | **0,0158** | 0,2802 | **0,1783** |
| GROSS depois reforma | 9,0672 | **9,0781** | 9,0521 | **9,1804** |

**Efeito nos preços**, em 429 linhas da Colgate e da Reckitt nas filiais 7 e 25 (410 com preço e alíquota):

| Linhas | 2026 | 2027 | 2033 |
|---|---|---|---|
| 216 com ST de entrada | média +0,17%, máx. +0,42% | média +2,05%, máx. +5,25% | média +4,62%, máx. +12,80% |
| 6 só com IPI | +0,06% | +0,64% | +1,72% |
| 188 sem ST e sem IPI | não mudam | não mudam | não mudam |

## Regras

- **B1. Uma conta só.** A base sai do `calcularReforma`, num campo próprio (`baseCredito`). A grade, o quadro, o carrinho e o termo
  leem dele. A cópia do `impostosDoTermo` sai, e fica só para o item que já estava no carrinho (B7).
- **B2. ICMS da nota:** o de entrada, quando a linha tem crédito de ICMS. Sem crédito, a alíquota externa do ST. Vale o fator
  ICMS/ST do cenário: em 2033, zero. Fornecedor do Simples: sem ICMS da nota, como hoje.
- **B3. PIS e COFINS da nota:** os percentuais de hoje, sobre o NET sem o ICMS. Zero no cenário sem PIS/COFINS.
- **B4. Bonificação:** só a parte comprada dá crédito de CBS e IBS (D16). "Bonificação gera crédito? SIM" continua mexendo só no
  ICMS e no PIS/COFINS, e deixa de mexer na base da CBS.
- **B5. Frete FOB** continua na base. Não está na nota do fornecedor, mas o frete tem documento próprio, que também destaca CBS e
  IBS. Nas 429 linhas ele é zero.
- **B6. Produto sem ST, sem IPI e sem bonificação que gera crédito:** todos os números iguais aos de hoje, até a sexta casa.
- **B7. Item que já está no carrinho** guarda os números de quando entrou. Para pegar a conta nova, adicione de novo.

## Onde aparece

- **Grade:** mudam CBS, IBS, Totalizador do Custo, Saída, NET e GROSS depois da reforma e a Dif. O Preço antes reforma não muda. A
  dica das células da CBS e do IBS mostra a base nova e de onde ela vem.
- **Quadro simplificado:** a linha "Crédito de CBS + IBS" parte da "Base da nota do fornecedor", com a conta aberta nos passos.
- **Modo auditoria:** linha nova no grupo Custo, "Base do crédito CBS/IBS".
- **Carrinho, termo e relatório:** custo NET, créditos, CBS e IBS com a base nova, sem coluna nova.
- **Produto novo:** não muda, porque não usa a conta da Reforma.

## Limites

- **PIS e COFINS pagos só na indústria** (parte da Colgate): a nota do fornecedor os destaca, mas a nossa consulta traz 0%, então
  eles continuam na base. Só pesa em 2026, porque PIS e COFINS acabam em 2027.
- **A planilha v3 e a fórmula 4.3 do memorial** ficam diferentes do simulador neste ponto, por esta decisão.

## Fora desta spec

- **2029 e 2033:** o cenário reduz e depois zera o ICMS e o ST da venda, mas o **ST de entrada continua inteiro no custo**. Em 2033
  ele não existiria mais, e o preço sai maior do que deveria. Já é assim hoje. Decisão do Gabriel, 28/12/2026: "Deixar como está".
- O ICMS que o termo mostra em produto com ST continua zero, porque ele só mostra o ICMS que dá crédito.

## Arquivos

- `lib/precoReforma.ts`, `lib/reformaDaLinha.ts` (passa o NET e a alíquota externa), `lib/impostosDaLinha.ts`,
  `lib/cascataDoPreco.ts`, `lib/carrinho.ts`, `MemoriaReforma.tsx`, `TabelaSimulador.tsx`.
- Teste novo, `sp108`, escrito antes do código. Os testes com a base antiga são atualizados só onde há ST ou IPI, com o motivo.
- `CALCULADORA_RTC.md`: a regra, e a pergunta do Em aberto marcada como respondida.
- Nada muda no banco nem na API.

## Como confiro

1. `sp108`: a tabela do 65118 F25; IPI sem ST; bonificação com SIM e com NÃO; Simples; NET digitado; os 4 cenários; e a B6.
2. O termo e o quadro com a mesma CBS por unidade comprada.
3. Na tela, quadro × grade nos mesmos casos da conferência anterior, com a F25 à frente, porque é onde há ST.

## Abordagens

- **Escolhida: base própria dentro do `calcularReforma`.** Vale para todas as telas de uma vez.
- **Tirar só o ST e o IPI:** uma conta mais curta, mas o crédito ainda ficaria 14% maior que o da nota no 65118 F25.
- **Usar o valor destacado nas notas de entrada gravadas no Winthor:** seria o valor exato, mas só existiria para compra já feita, e o
  simulador precisa da próxima.
