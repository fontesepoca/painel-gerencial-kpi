# Simulador de preço × calculadora da Receita (RTC)

Registro das decisões e dos testes da integração do simulador com a calculadora oficial da
Reforma Tributária. **Há código** (27/11/2026), na branch `feat/calculadora-preco-rtc`, ainda sem
commit: a spec é [2026-11-27-simulador-calculadora-rtc-design.md](../../superpowers/specs/2026-11-27-simulador-calculadora-rtc-design.md)
e o plano, [2026-11-27-simulador-calculadora-rtc.md](../../superpowers/plans/2026-11-27-simulador-calculadora-rtc.md).

- Calculadora: [calculadora-rtc-regime-regular](https://github.com/ReceitaFederal/calculadora-rtc-regime-regular)
- Instância do Dev: `http://10.122.65.45:8080/api` (Swagger em `/api/swagger-ui/index.html`,
  OpenAPI em `/api/api-docs`). Versão vista nos testes: app `1.7.2`, banco `V0073`.
- Modelo: planilha **`Simulador_Precificacao_Reforma_Tributaria_v3.xlsx`**, que é a versão
  correta (o Gabriel a enviou em 26/11/2026). A `..._CST_Bonif_Verbas.xlsx`, lida antes, era a
  versão errada e não vale mais. Análise completa em "Planilha v3 × calculadora", abaixo.

## Decisões (26/11/2026)

| # | Decisão | Quem |
|---|---|---|
| D1 | A tela mostra **os dois preços**: o **atual** (legado), que é o `PRECOFINAL` do SQL v3, e o **novo**, que segue as fórmulas da planilha com CBS/IBS da calculadora. Mostra também a diferença em R$ e em %. | Gabriel |
| D2 | A planilha é o **modelo das fórmulas**, e não fonte de dados. Os dados vêm do banco. | Gabriel |
| D3 | Bonificação e verbas seguem a planilha **por enquanto**. O cálculo das verbas será revisto depois. | Gabriel |
| D4 | **Opção A**: só a **nossa API** fala com a calculadora, uma vez por página. A tela faz a conta (base × alíquota efetiva) na hora, sem esperar a rede a cada edição. O navegador nunca acessa o servidor do Dev. | Gabriel, nos testes |
| D5 | **Um produto inválido não derruba os outros** (ver "Tratamento de erro"). | Gabriel |
| D7 | **Bonificação e verbas são digitadas na tela.** | Gabriel |
| D8 | **Substitui a D6.** 2027 já entra na primeira entrega. A partir de 2027, os parâmetros que a calculadora não tem (no mínimo as alíquotas nominais de CBS, IBS estadual e IBS municipal) são **informados por nós**, "na medida do possível". O preço de 2027 em diante é estimativa, e a tela avisa isso. O "switch 2026/2027" virou o seletor de cenários da D10. | Gabriel, 26/11/2026 |
| D9 | **Cada comprador digita na tela** os parâmetros dos cenários estimados. Proposta: guardar por usuário na tabela de preferências (banco), e nunca no navegador. Imposto Seletivo fica fora da primeira entrega. ~~Os padrões de PIS e COFINS zerados e IPI mantido aguardam confirmação.~~ **Respondido pela planilha v3**: cada cenário traz "PIS/COFINS ativo?" e "Fator ICMS/ST", e o IPI não muda. O parâmetro "IPI manter ou zerar" **sai**. | Gabriel, 26/11/2026 |
| D10 | **Seletor com os 5 cenários** da planilha v3 (2026 Oficial RFB, 2027 Ref. TCU, 2029 Transição, 2033 Pleno, Personalizado), no papel da célula D6 do painel. A grade inteira se recalcula para o cenário escolhido. **O 2026 não é editável** (as alíquotas vêm da calculadora). Os outros 4 são editáveis por comprador (D9), com os valores do painel da v3 como ponto de partida, e cada um tem alíquotas, "PIS/COFINS ativo?" e "Fator ICMS/ST". A visão lado a lado da `Comparativo_Transicao` fica para depois. Substitui o "switch 2026/2027" da D8. | Gabriel, 26/11/2026 |
| D11 | **Destino = o município da filial consultada.** O código IBGE vem do cadastro da filial (tabela e coluna a confirmar no banco). | Gabriel, 26/11/2026 |
| D12 | **Regime do fornecedor vem do Winthor**, pela coluna `PCFORNEC.SIMPLESNACIONAL` (`VARCHAR2(1)`), encontrada pelo Gabriel em 26/11/2026. Valores na base da Época: `N` = 10.086, `S` = 3.420, nulo = 4. `S` = Simples (crédito de CBS/IBS × % aproveitável, crédito de ICMS zerado), `N` = Regime Regular. **Nulo: a tela avisa na linha** ("regime do fornecedor não informado no cadastro"), porque a categoria pode crescer (Gabriel, 26/11/2026). **Nulo é calculado como Regime Regular** (decisão do Gabriel, 27/11/2026), e o aviso diz isso: "regime do fornecedor não informado no cadastro; calculado como Regime Regular". O fornecedor considerado é o do produto (`CODFORNEC` do SQL v3). | Gabriel, 26/11/2026 |
| D13 | **Base da verba NET / GROSS**: seletor no modal de edição, junto com o % e o valor fixo da verba, por produto, ~~com **NET como padrão**~~ (coluna Z da planilha v3). **Sem padrão** (Gabriel, 01/12/2026): o seletor começa vazio ("Escolha…") e obriga o comprador a escolher NET ou GROSS **quando há verba %** — sem a base, o campo mostra "escolha NET ou GROSS", o Confirmar trava e o preço novo vira "—" ("escolha NET ou GROSS para a verba"), inclusive nos ajustes guardados antes com verba % e sem base (nada de NET silencioso). Só com verba fixa (ou a parte da verba total), a base não importa e não é pedida. **Desde 30/12/2026** há também o sell in e o sell out, que são sempre sobre o NET e não pedem a base ([Sell in, Sell out e Verba total](#sell-in-sell-out-e-verba-total-30122026)). | Proposta, Gabriel entendeu a regra; sem padrão: Gabriel, 01/12/2026; sell in e sell out: Gabriel, 30/12/2026 |
| D14 | **O gestor aprovou** as tabelas "De onde vem cada dado" e "Onde cada cálculo acontece" (enviadas pelo Gabriel como planilha, abas Dados, Cálculos e Legenda). | Gestor, via Gabriel, 27/11/2026 |
| D15 | **ICMS vem do cadastro**, e não da tabela de CST ICMS da planilha: ICMS de entrada (`PCPRODFILIAL.PERCICMS_ENT`), redução de base (`PERC_BASE_RED`), ICMS de saída (`PERCICMS_SAID`) e ST (`PCTABPR.VLST`), todos já no SQL v3. O "Fator ICMS/ST" do cenário multiplica cada um. | Gabriel, 27/11/2026 |
| D16 | **"Bonificação gera crédito?"**: opção no modal de edição, por produto, com **padrão NÃO**, digitada pelo comprador. Vale **só para o crédito de ICMS e de PIS/COFINS** (colunas R da v3 e o crédito de PIS/COFINS). SIM quando a nota de bonificação do fornecedor vem com o imposto destacado: o crédito por unidade usa o preço cheio. NÃO: o crédito da compra é diluído por `qtd comprada ÷ (comprada + bonificada)`. Exemplo: 100 un a R$ 10,00 + 20 bonificadas, ICMS 12% → NÃO = R$ 1,00/un (R$ 120 no total); SIM = R$ 1,20/un (R$ 144). Padrão NÃO porque não promete crédito que talvez não exista (o preço não sai mais baixo do que deveria). **CBS e IBS não usam essa opção**: a bonificação que consta da nota não tem CBS/IBS, logo não gera crédito (a confirmar com o fiscal). O crédito de CBS/IBS da compra depende do produto (CST e classe), item em aberto. Com bonificação zero, a opção não muda nada. | Gabriel, 27/11/2026 |
| D17 | **Conformidade com a Receita.** Só o cenário **2026 Oficial RFB** é alinhado com a Receita, porque as alíquotas e reduções vêm da calculadora oficial. A tela mostra: (1) no 2026, o selo **"Oficial RFB"**; (2) nos outros 4 cenários, o aviso **"Estimativa — não usar para tributação"**, sempre visível enquanto um deles estiver selecionado (desde 22/12/2026, sempre que houver preço na tela); (3) o **estado por linha** vindo da calculadora (calculado, cálculo simulado, inconsistência de cadastro), para o comprador saber em qual preço confiar. O simulador **não emite nada nem vai para a NF-e**: a proteção contra multa e tributação errada depende do **cadastro fiscal** (NCM, CST, classe) e da **NF-e emitida pelo Winthor**. As inconsistências que a calculadora aponta (ex.: `REG-011`) servem de alerta para corrigir o cadastro. | Gabriel, 27/11/2026 |
| D18 | **O cenário 2027 leva o selo "Referência TCU — aguarda resolução do Senado"** (azul), no lugar da faixa "Estimativa". O TCU já calculou a CBS de referência de 2027 (11,3%, Acórdão 2933/2026), e a CBS cobrada em 2027 é 11,2%, o valor do cenário; falta o Senado fixá-la. Continua editável. Na tabela de parâmetros e ao lado do seletor de cenário aparece curto: "Aguardando Senado" (texto do Gabriel, 30/11/2026). Quando o Senado publicar a resolução, rever se vira "oficial". 2029, 2033 e Personalizado continuam "Estimativa". | Gabriel, 30/11/2026 |
| ~~D6~~ | ~~**Só 2026 por enquanto.**~~ Substituída pela D8. | Gabriel |

## Testes feitos pelo Gabriel no Swagger (26/11/2026)

Os Testes 0 a 5 foram feitos em `POST /calculadora/regime-geral`, e o Teste 6 em
`POST /calculadora/observabilidade/regime-geral`.

### Teste 0: o exemplo do Swagger sem alterar → 400

O próprio exemplo traz `gCompraGov.tpEnteGov = 0`, e a calculadora só aceita de 1 a 6.

**Lição:** o corpo do exemplo tem blocos que não servem para nós e devem ficar **fora** da
requisição: `gCompraGov` (venda a órgão público), `impostoSeletivo` (só a partir de 2027),
`tributacaoRegular`, `gComponentesBC` (mandamos a base pronta), `aliquotasNominais` (em 2026 a
calculadora usa as dela) e `nbs` (código de serviço).

### Teste 1: corpo mínimo → 200, em 488 ms

```json
{
  "id": "teste-1", "versao": "0.0.1", "dhFatoGerador": "2026-11-26T10:00:00-03:00",
  "municipio": 4314902, "uf": "RS", "tpDoc": 55,
  "itens": [{ "numero": 1, "ncm": "24021000", "cst": "000", "cClassTrib": "000001",
              "baseCalculo": 200, "quantidade": 1, "unidade": "UN" }]
}
```

| | Esperado (planilha) | Calculadora |
|---|---|---|
| CBS | 0,9% de 200 = 1,80 | `pCBS 0.90`, `vCBS 1.80` |
| IBS estadual | 0,1% de 200 = 0,20 | `pIBSUF 0.10`, `vIBSUF 0.20` |
| IBS municipal | zero em 2026 | `pIBSMun 0.00`, `vIBSMun 0.00` |

`calculoSimulado: false`: as alíquotas usadas estão na lei, e não são valores de exemplo.

**Lições:**
- A regra de 2026 da calculadora é igual à da planilha.
- Os valores voltam como **texto** (`"1.80"`); a nossa API converte para número.
- `itens` é uma lista: cabe uma página inteira numa só chamada.
- Cada chamada levou cerca de meio segundo, o que confirma a D4.

### Teste 2: produto real e caso com redução → 422

Município 3144805 (MG). Item 1: NCM `33051000`, CST `000`, classe `000001`. Item 2: mesmo NCM,
CST `200`, classe `200003`.

```
"NCM de código 33051000 não vinculada à Classificação Tributária de código 200003 (CBS e IBS)"
```

**Lições:**
1. **A calculadora confere se a classe tributária combina com o NCM.** A redução depende da
   classe, e cada classe vale só para uma lista de NCMs definida em lei.
2. **A tabela fixa da planilha (`Tabela_CST_Reforma`: "CST 200 = 30%") é uma simplificação.**
   O percentual de redução deve vir da **calculadora** (`gRed.pRedAliq` / `gRed.pAliqEfet`), e
   não da tabela da planilha.
3. **Um item inválido derruba a requisição inteira**: o item 1, que estava certo, também ficou
   sem resposta.
4. Isso também serve para conferir o cadastro: uma classe da `PCTRIBUTACAO` incompatível com o
   NCM do produto aparece aqui.

### Teste 3: redução válida, com produto do nosso cadastro → 200, em 138 ms

Item 1 igual ao do Teste 2. Item 2 é o produto **41057** (ABS ALWAYS BAS PRO 1X8UN), NCM
`96190000`, CST `200`, classe `200013`. No nosso cadastro ele aparece como "Aliquota reduzida a
100% Tampões higiênicos".

| | Item 1 (000 / 000001) | Item 2 (200 / 200013) |
|---|---|---|
| CBS | `pCBS 0.90`, `vCBS 1.80` | `pCBS 0.90`, `gRed.pRedAliq 100.00`, `pAliqEfet 0.00`, `vCBS 0.00` |
| IBS estadual | `pIBSUF 0.10`, `vIBSUF 0.20` | `pIBSUF 0.10`, `pRedAliq 100.00`, `pAliqEfet 0.00`, `vIBSUF 0.00` |
| IBS municipal | `0.00` | `0.00` |
| Fundamento | "Tributação integral", LC 214/2025 | "Alíquota zero", Art. 147 |

**Lições:**
1. **A calculadora concorda com o nosso cadastro**: a classe 200013 reduz 100%.
2. **Prova que a redução vem da classe, e não do CST.** Este produto e a linha "CST 200 = 30%"
   da `Tabela_CST_Reforma` têm o **mesmo CST 200**, mas reduções diferentes. A planilha daria
   CBS de 0,63%, e a lei dá **zero**. Por isso, o novo preço usa a **alíquota efetiva** que a
   calculadora devolve (`pAliqEfet`), e nunca o percentual da tabela da planilha.
3. O bloco `gRed` **só aparece quando há redução**. Sem ele, a alíquota efetiva é a cheia
   (`pCBS`, `pIBSUF`, `pIBSMun`).
4. Ler a alíquota cheia e a efetiva separadamente permite mostrar ao comprador "0,90% com redução
   de 100% = 0,00%", sem fazer conta de redução do nosso lado.
5. A `memoriaCalculo` traz o fundamento legal ("Art. 147"). Pode virar a explicação da linha na
   tela.

### Teste 4: o destino

- **4a, UF trocada sem trocar o município** (`3144805` com `SP`) → **422**: "Município de
  código 3144805 não pertence à UF de sigla SP". **A calculadora confere se o município pertence
  à UF.**
- **4b, sem município e sem UF** → **400**: "[municipio: não deve ser nulo]". **O município é
  obrigatório.** A mensagem não citou a `uf`, então ela parece opcional quando falta, mas, se
  vier, precisa ser coerente com o município.
- **4a refeito** (`3550308` / `SP`) → **200**, em 143 ms. **Resultado idêntico ao do Teste 3**
  (Nova Lima/MG): item 1 com CBS 1,80 e IBS 0,20, item 2 zerado.

**Lição:** **em 2026, o destino não muda o valor.** As alíquotas são as mesmas em todo o país
(CBS 0,9%, IBS estadual 0,1%, IBS municipal 0%). O município é exigido pela calculadora, mas
só passa a pesar quando estados e municípios tiverem alíquotas próprias.

### Teste 5: o ano

- **5a, `dhFatoGerador` em 2027-01-15** → **422**: "As alíquotas nominais (os três campos cbs,
  ibsEstadual e ibsMunicipal) devem ser informadas para operações com fato gerador a partir de
  01/01/2027".
- **5b, sem data**: ainda não feito.

**Lições:**
1. **A calculadora não tem as alíquotas de 2027 em diante.** Para essas datas, quem chama tem de
   informar `aliquotasNominais` (`cbs`, `ibsEstadual`, `ibsMunicipal`).
2. **Antes de 2027 é o contrário**: a calculadora usa as alíquotas dela e não aceita
   `aliquotasNominais`.
3. Um cenário de 2027 em diante só é possível com **alíquotas digitadas por nós** (estimativas).
   A calculadora continua fazendo a conta, as reduções por classe e a validação de NCM, mas o
   percentual cheio é suposição nossa. A tela tem de deixar isso explícito.

### Teste 6: endpoint de observabilidade → 200, em 126 ms

O endereço real é **`POST /api/calculadora/observabilidade/regime-geral`** (fica dentro de
`calculadora/`, e não na raiz como a planilha escreveu). O corpo é o mesmo do Teste 2.

| Item | `estadoItem` | Resultado |
|---|---|---|
| 1 (000 / 000001) | `CALCULADO` | CBS 1,80 e IBS 0,20, iguais aos do `/regime-geral` |
| 2 (200 / 200003, xampu) | `INCONSISTENCIA_ENTRADA` | `erros[]` com `code: "REG-011"`, `title: "NCM não vinculada"`, `pointer: "#/itens/1/ncm"` e o `detail` da Receita |

**Lições:**
1. **Ele resolve a D5 direto na calculadora**: o item inválido não derruba o válido.
2. O erro vem com **código estável** (`REG-011`) e com o **caminho do campo** (`pointer`). A tela
   pode decidir pelo código, sem depender da redação da mensagem.
3. Os **erros globais** (UF, município, data do fato gerador) continuam devolvendo **422** para o
   lote inteiro. A nossa API valida esses três campos antes de chamar.
4. Os estados possíveis, pela planilha v3: `CALCULADO`, `CALCULO_SIMULADO` e
   `INCONSISTENCIA_ENTRADA`.

## Planilha v3 × calculadora

### O que a v3 tem

| Aba | O que faz | Uso no simulador |
|---|---|---|
| `Painel_Aliquotas_e_Resumo` | **5 cenários** com CBS, IBS estadual, IBS municipal, "PIS/COFINS ativo?", "Fator ICMS/ST" e status; um "cenário ativo" (célula D6); "% crédito aproveitável do fornecedor Simples" (20%) | o seletor de cenário (D10) e os parâmetros (D9) |
| `Simulador_Precificacao` | a grade, colunas A–AU, com **um único conjunto de colunas** calculado para o cenário ativo | a tela principal |
| `Simulador_Individual` | memória de cálculo de **um** produto, passo a passo | modelo para o **modal de edição** |
| `Comparativo_Transicao` | o preço final de cada produto nos 5 cenários, um cenário por coluna | possível visão de comparação, depois |
| `Auditoria_Apuracao_CBS` | crédito projetado × crédito "extinto" pela RFB | **fora do escopo**: depende da API de apuração assistida (OAuth, DARF), e os valores são de exemplo (fatores fixos 1,0, 0,85, 0,0) |
| `Tabelas_CST_e_Dev_API` | tabela de CST IBS/CBS, de CST ICMS e o mapa de integração para o programador | referência |

Na planilha, editar o painel (trocar o cenário ativo, ou mudar os números do cenário ativo)
recalcula a grade inteira, porque as fórmulas buscam o cenário por `VLOOKUP(Painel!$D$6; …)`.

**Cenários do painel:**

| Cenário | CBS | IBS UF | IBS Mun | PIS/COFINS | Fator ICMS/ST |
|---|---|---|---|---|---|
| 2026 Oficial RFB | 0,9% | 0,05% | 0,05% | sim | 1 |
| 2027 Ref. TCU | **11,2%** | 0,05% | 0,05% | **não** | 1 |
| 2029 Transição | 11,2% | 1,4% | 0,4% | não | **0,9** |
| 2033 Pleno (est.) | 8,8% | 14% | 3,7% | não | **0** |
| Personalizado | 12,5% | 1% | 0,5% | não | 1 |

**A CBS de 2027 (conferido em 30/11/2026, pergunta do Gabriel):** o TCU já calculou a alíquota de
referência da CBS para 2027: **11,3%** (Acórdão 2933/2026, de 28/10/2026; cálculo bruto 11,3468%).
Em 2027 e 2028 a CBS é cobrada com 0,1 ponto a menos (o 0,1% vai para o IBS de teste), então a
CBS de 2027 fica em **11,2%**, o mesmo valor da planilha. **Quem fixa é o Senado, por
resolução**; o prazo citado é 15 ou 22/12/2026, e sem resolução vale o cálculo do TCU. Até
30/11/2026 não havia resolução publicada. O IBS de 2027 (0,05% UF + 0,05% Mun) já está na LC 214.
Consequência: o cenário 2027 deixa de ser palpite e passa a ser **referência oficial do TCU,
aguardando o Senado**. Os 8,8% do 2033 continuam sendo estimativa antiga. Fontes:
[Senado Notícias, 03/11/2026](https://www12.senado.leg.br/noticias/materias/2026/11/03/senado-deve-receber-calculo-da-cbs-na-proxima-terca-para-definir-aliquota),
[Contábeis](https://www.contabeis.com.br/artigos/80433/cbs-2027-tcu-propoe-aliquota-de-11-3/).

O "Fator ICMS/ST" multiplica o ICMS de entrada, o ICMS de saída e a ST, e modela a extinção
gradual do ICMS. **A v3 responde às regras fiscais que estavam em aberto:** PIS e COFINS saem a
partir de 2027, e o IPI não muda em nenhum cenário.

### Fórmulas da grade (linha 6)

Mantidas da versão anterior: bonificação (M, N), base RTC de entrada (V), custo, índice (AI),
preço base (AJ), base de saída (AK), CBS e IBS por fora (AL–AO), preço final (AR).

**Novidades da v3:**
1. **Regime do fornecedor** (H): "Regime Regular" ou Simples. No Simples, o crédito de CBS e IBS
   é multiplicado pelo "% crédito aproveitável" (20%), e o crédito de ICMS zera.
2. **Bonificação gera crédito?** (I): com "SIM", os créditos não são rateados pela quantidade
   comprada.
3. **Verba NET / GROSS** (Z): `GROSS: N·%verba + fixa` (sobre o preço médio pós-bonificação) e
   `NET: Y·%verba + fixa` (sobre o custo NET antes da verba). A verba nunca altera a base de
   crédito. O sell in e o sell out entram à parte, `+ Y·(%sell in + %sell out)`, nas duas bases
   (30/12/2026; a planilha v3 não os tem).
4. **Fator ICMS/ST** e **PIS/COFINS ativo** do cenário entram em R, V, AI, AK e AR.
5. **Status RFB** (AQ): "CALCULADO" ou "CALCULO_SIMULADO", que corresponde ao `calculoSimulado`
   da calculadora.

### Onde a v3 diverge da calculadora (os testes mandam)

| # | Planilha v3 | Calculadora (testes) | Decisão proposta |
|---|---|---|---|
| P1 | **Redução pela tabela de CST** (200 = 30%) e cClassTrib "padrão" do CST | redução pela **classe tributária real**; a 200013 reduz **100%** (Teste 3); classe e NCM são conferidos (Teste 2) | usar a **cClassTrib do cadastro** (`PCTRIBUTACAO`) e a **`pAliqEfet` da calculadora**. A tabela da planilha só serve de documentação. |
| P2 | 2026: IBS **0,05% UF + 0,05% Mun** | 2026: IBS **0,10% UF + 0,00% Mun** (Testes 1, 3 e 4) | usar a da calculadora. O **total é igual (0,1%)**, então o preço não muda; só a divisão entre estado e município. |
| P3 | 2027 em diante: alíquotas do painel | a calculadora **exige** as alíquotas nominais a partir de 2027 (Teste 5) | **compatível**: mandamos as alíquotas do cenário em `aliquotasNominais`, e a calculadora aplica a redução da classe |
| P4 | valores sem arredondamento | a calculadora arredonda cada valor a 2 casas | a diferença é de centavos; registrar na comparação |
| P5 | "Preço Atual (App)" (AS) é uma fórmula aproximada com CBS fixa de 0,009 | não se aplica | **D1 continua**: o preço atual é o `PRECOFINAL` do SQL v3 |

A base de saída da planilha (AK: preço base − ICMS − PIS/COFINS) **bate com a regra de base da
calculadora** para 2026 (`vProd − vICMS − vPIS − vCOFINS …`). Em 2027, o PIS e a COFINS saem dos
dois lados.

### O mapa de integração da v3

O item 3 (`/observabilidade/regime-geral`, cálculo em lote sem abortar no primeiro erro) foi
confirmado no **Teste 6**.

Os outros itens do mapa (sincronizar os dados abertos no banco, calculadora do Simples Nacional,
validação de XML da NF-e, apuração assistida e DARF) ficam **fora da primeira entrega**.

## De onde vem cada dado (aprovada pelo gestor em 27/11/2026, D14)

Cenário 2026 Oficial RFB como padrão. Nos cenários estimados, só mudam as alíquotas (que passam a
ser digitadas) e os fatores do cenário.

Tudo o que vem do **banco** é lido pela consulta do simulador (o SQL v3), que junta as tabelas
abaixo. A coluna "Já vem?" diz se o dado já está no SQL v3 de hoje ou se é preciso
acrescentar.

| Dado | Fonte | Tabela de origem | Já vem? |
|---|---|---|---|
| Produto, fornecedor, NCM | **Banco** | `PCPRODUT`, `PCFORNEC` | sim |
| CST IBS/CBS e classe tributária | **Banco** | `PCTRIBUTACAO` | sim |
| Preço de compra | **Banco** (ou digitado) | `PCEST.VLULTPCOMPRA`, editável na tela como hoje | sim |
| IPI, PIS e COFINS de entrada | **Banco** | `PCTABTRIBENT`, `PCEXPISCOFINSITEM`, `PCPRODUT` | sim |
| ICMS de entrada, redução de base, ICMS de saída | **Banco** | `PCPRODFILIAL` | sim |
| Frete FOB | **Banco** | `PCFORNECFILIAL`, `PCTABTRIBENT` | sim |
| ST | **Banco** | `PCTABPR.VLST` | sim |
| Margem | **Banco** (ou digitada) | como na tela atual | sim |
| **Preço atual (legado)** | **Banco** | `PRECOFINAL` (D1) | sim |
| Regime do fornecedor | **Banco** | `PCFORNEC.SIMPLESNACIONAL` (D12) | **não**: a `PCFORNEC` já está no SQL, falta trazer a coluna |
| Município e UF de destino | **Banco** | `PCFILIAL.CIDADE` + `UF` → `PCCIDADE.CODIBGE` (D11, sp20) | **não**: consulta pequena à parte, uma vez por filial, como a da região |
| Qtd comprada e qtd bonificada | **Digitado** | D7 |
| Bonificação gera crédito? | **Digitado** | D16: padrão NÃO; só ICMS e PIS/COFINS |
| Verba (%), sell in (%), sell out (%), verba fixa (R$/un), base NET/GROSS | **Digitado** | D7, D13; sell in e sell out: 30/12/2026 |
| Alíquotas dos cenários estimados | **Digitado** | por comprador (D9), com os valores da v3 como ponto de partida |
| Alíquota cheia de CBS, IBS UF e IBS Mun (2026) | **Calculadora** | `pCBS`, `pIBSUF`, `pIBSMun` |
| Redução e alíquota efetiva | **Calculadora** | `gRed.pRedAliq`, `gRed.pAliqEfet` (Teste 3) |
| Estado do item e erro de cadastro | **Calculadora** | `estadoItem`, `erros[].code` (Teste 6) |
| Fundamento legal | **Calculadora** | `memoriaCalculo` |
| Fórmulas (rateio, créditos, custo, verba, índice, preço base, base de saída, CBS/IBS por fora, preço final, diferença) | **Planilha v3** | implementadas no nosso código |
| % crédito aproveitável do Simples (20%) | **Planilha v3** | parâmetro do painel |
| Fatores dos cenários ("PIS/COFINS ativo?", "Fator ICMS/ST") | **Planilha v3** | do painel; editáveis nos cenários estimados |

## Onde cada cálculo acontece (aprovada pelo gestor em 27/11/2026, D14)

Quatro lugares: o **banco** (o SQL v3), a **calculadora** da Receita, a **nossa API** (.NET) e a
**tela** (o navegador). Pela D4, a conta do preço novo é feita na tela, para responder na hora a
cada edição.

| Cálculo | Onde | Por quê |
|---|---|---|
| Preço atual (legado): custo antes da CBS, base e valor da CBS legados, `PRECOFINAL` | **Banco** (SQL v3) | é a conta da rotina atual, que não muda (D1) |
| Alíquota cheia, redução e **alíquota efetiva** de CBS e IBS de cada combinação NCM + CST + classe | **Calculadora** | é a regra oficial (Testes 1, 3 e 6) |
| Conferir se a classe combina com o NCM | **Calculadora** | erro `REG-011` (Teste 6) |
| Juntar as combinações distintas da página, chamar a calculadora, guardar as respostas em memória | **Nossa API** | o navegador nunca fala com a calculadora (D4, D5) |
| Validar município, UF e data antes de chamar | **Nossa API** | esses erros derrubam o lote inteiro (Teste 6) |
| Converter os valores da calculadora (texto → número) e traduzir os erros | **Nossa API** | Teste 1 |
| Montar os parâmetros do cenário (2026 da calculadora; os estimados, das preferências do comprador) | **Nossa API** | D9, D10 |
| Rateio da bonificação e preço médio pós-bonificação (colunas M, N da v3) | **Tela** | muda a cada edição |
| Crédito de ICMS, PIS e COFINS de entrada e base RTC de entrada (R, V) | **Tela** | idem |
| Crédito de CBS e IBS de entrada, com regime do fornecedor (W, X) | **Tela** | base da nota do fornecedor (desde 28/12/2026, não mais a V) × alíquota efetiva que a API trouxe |
| Custo NET, verba NET/GROSS, custo líquido (Y–AD) | **Tela** | idem |
| Índice de markup, preço base, base RTC de saída (AI–AK) | **Tela** | idem |
| CBS e IBS por fora (AL–AO) | **Tela** | base de saída × alíquota efetiva, com o **mesmo arredondamento da Receita** (2 casas) |
| Preço final novo, diferença em R$ e em % (AR, AT, AU) | **Tela** | idem |
| Recalcular tudo ao trocar de cenário | **Tela** | sem nova consulta ao banco; a API só é chamada se faltarem alíquotas do cenário |

**Garantias propostas:**
1. As fórmulas da tela ficam **num único arquivo**, sem tela misturada, testado de duas formas:
   contra os valores das linhas da planilha v3 (o mesmo produto tem de dar o mesmo preço) e
   contra a calculadora (base × alíquota efetiva tem de dar o `vCBS` que ela devolve).
2. O preço novo **não é gravado** em lugar nenhum: é simulação. Nada sai da tela para a NF-e.

**Não usados da planilha** (substituídos por fonte melhor): a tabela de CST IBS/CBS (a redução vem
da calculadora), a tabela de CST ICMS (os percentuais vêm do cadastro) e o "Preço Atual (App)"
(vem do SQL v3).

## Tratamento de erro (D5)

> **Atualizado após o Teste 6:** a API usa o **`/calculadora/observabilidade/regime-geral`**.
> O item 2 abaixo (refazer combinação por combinação) **deixa de ser necessário**. Os itens 1
> (perguntar por combinação) e 4 (memória no servidor) continuam valendo, e a regra 3 passa a ser
> "decidir pelo `code` do erro, e nunca pelo texto".

Equivale ao `FORALL ... SAVE EXCEPTIONS`: os itens válidos seguem, e os inválidos ficam
anotados.

1. **Perguntar por combinação, e não por produto.** A alíquota e a redução dependem de
   **NCM + CST + classe tributária**. A API manda à calculadora só as combinações distintas da
   página, com base 100, e recebe o percentual de cada uma.
2. ~~**Se o lote for recusado** (422), a API refaz a pergunta **uma combinação por vez**, poucas
   em paralelo. As válidas voltam normalmente, e a inválida fica marcada com a mensagem da
   Receita.~~ Desnecessário após o Teste 6.
3. **Não ler o texto do erro** para descobrir o culpado, porque a redação pode mudar numa versão
   nova da calculadora. Decidir pelo `code` (por exemplo, `REG-011`).
4. **Memória no servidor.** Cada resposta, válida ou inválida, fica guardada na memória da nossa
   API por algumas horas. Nada vai para o navegador, conforme a orientação do Dev.

**O que o comprador vê:**
- **Produto válido:** preço atual, preço novo, CBS, IBS e diferença.
- **Produto inválido:** o preço atual e, no lugar do novo, um aviso como "Classe Trib. 200003 não
  vale para o NCM 33051000", com o texto da Receita.
- **Calculadora fora do ar:** a tela mostra tudo do legado e um aviso no topo, "Calculadora da
  Receita indisponível; preço novo não calculado". A consulta não trava.

## Implementação (27/11/2026)

**API**
- Rota `POST /api/simulador-preco/aliquotas-rtc`: `AliquotasRtcService` junta as combinações
  NCM + CST + classe da página, `CalculadoraRtcHttp` chama a calculadora, e a configuração
  `CalculadoraRtc` vive no `appsettings.json`.
- Coluna `SIMPLESNACIONAL` (A10) na `ConsultaPaginada` (D12).
- Consulta do município da filial: `PCFILIAL` × `PCCIDADE`, por nome + UF (D11, sp20).

**Front**
- `lib/precoReforma.ts` (as fórmulas), `lib/cenariosReforma.ts` (os 5 cenários e as preferências)
  e `lib/reformaDaLinha.ts` (a linha da grade para o cenário escolhido).
- Hooks `useCenariosReforma` e `useAliquotasRtc` (este dentro do `useSimuladorPreco.ts`).
- Componentes `SeletorDeCenario`, `QuadroDeCenarios`, `CelulasReforma` e `MemoriaReforma`.

**Testes** (em `validacao/`): sp21 (fórmulas e cenários do front), sp22 (a API, sem rede) e os
casos novos do sp8.

**Regra do IBS municipal achada na implementação:** o IBS municipal usa a redução do IBS
estadual, a menos que o `gIBSMun` traga o seu próprio `gRed`. Em 2026 o IBS municipal é 0,00 para
todo produto, por lei, então hoje isso não muda número nenhum.

**Formato do cadastro (revisão final; conferido pelo Gabriel em 27/11/2026):** antes de pedir as
alíquotas, a tela deixa só os dígitos do NCM e completa com zeros à esquerda o CST (3) e a classe
(6) quando forem só dígitos (`combinacaoRtcDoProduto`, em `lib/simuladorPreco.ts`). No banco:
`PCTRIBUTACAO.CST` e `CCLASSTRIB` são `VARCHAR2`, então os zeros à esquerda se mantêm; e **1**
produto da `PCPRODUT` tem caractere que não é dígito no `NBM`, coberto pela limpeza: o **36118**
(CR PENT SALON L SOS BOMBA MASCUL 300ML), com `NBM = 33059000AA`, que vai à calculadora como
`33059000`. Vale corrigir o cadastro.

**Decisões tomadas durante a implementação (27/11/2026)**, com o custo se estiverem erradas:
- **Arredondamento:** contas intermediárias exatas; CBS e IBS a 2 casas; preço novo e diferenças a
  3 casas. Custo: centavos contra a planilha, se ela arredondar no meio.
- **Sem quantidade digitada** (comprada e bonificada zero), o crédito de ICMS fica cheio. A
  fórmula literal da planilha o zeraria. Custo: nenhum conhecido.
- **Rateio da bonificação** = comprada ÷ (comprada + bonificada), sem o "máx(1, …)" da planilha.
  Só difere com quantidades fracionárias menores que 1. Custo: nenhum prático.
- **Bonificação sem qtd. comprada** (corrigido em 30/11/2026, achado do Gabriel: "ao adicionar
  qualquer bnf" o preço novo sumia). Com a comprada vazia, o preço médio dava preço × 0 ÷
  bonificada = 0, o custo líquido ficava ≤ 0 e a tela mostrava "impostos + margem ≥ 100%". Agora
  o rateio só acontece **com qtd. comprada maior que zero**; sem ela, o preço médio é o preço, e o
  campo "Qtd. comprada" mostra "Informe para ratear a bonificação". O "—" sem preço também passou
  a dizer o motivo certo: "impostos + margem ≥ 100% no cenário" ou "a verba passa do custo
  (custo líquido ≤ 0)".
- **Fornecedor do Simples:** o crédito de CBS/IBS usa a base de entrada da própria linha (sem o
  desconto do ICMS) × alíquota efetiva × % do Simples, como a fórmula da planilha. Custo: conferir
  com a planilha em `referencia/`.
- **Custo líquido ≤ 0** (verba maior que o custo): o preço novo vira "—", como no índice ≤ 0. A
  verba % fica limitada a 0–100.
- **Base da verba sem padrão** (Gabriel, 01/12/2026, D13): com verba % > 0 e sem NET/GROSS
  escolhida, verba, custo líquido e preço novo ficam "—" com o motivo "escolha NET ou GROSS para
  a verba". A base com verba % zero não conta como simulação e não é guardada.
- **Base sem preferências no banco (Minas Rural):** o aviso "esta base não guarda preferências"
  aparece depois da primeira edição, porque a tela não sabe antes se a base grava.
- **Falha ao buscar as alíquotas:** a tela tenta de novo uma vez (nunca num 400, que é recusa
  nossa), e uma resposta "indisponível" não fica guardada: a próxima página pergunta outra vez.
- **Recusa da nossa API** (ex.: filial sem IBGE, PCCIDADE sem grant) aparece com a mensagem dela,
  sem culpar a calculadora da Receita. Um endereço da calculadora digitado errado no
  `appsettings` só desliga o preço novo; não derruba o simulador.
- **Ficaram para depois** (acabamento): o memorial mostra só a redução do IBS estadual; o campo de
  parâmetro inválido não limpa ao voltar ao padrão; falta um teste próprio do `reformaDaLinha.ts`;
  o rótulo acessível da caixa PIS/COFINS no quadro de parâmetros.

### Totais da negociação (01/12/2026)

Spec: [2026-12-01-simulador-totais-da-negociacao](../../superpowers/specs/2026-12-01-simulador-totais-da-negociacao-design.md).
Pedido do Gabriel: além da bonificação e da verba **por produto**, a negociação pode dar uma
**"Bonificação total (un)"** e uma **"Verba total (R$)"** para todos os produtos de uma vez.

- **Quem participa:** os produtos da mesma **família de fornecedor** — `PCFORNEC.CODFORNECPRINC`,
  ou o próprio `CODFORNEC` quando não há principal —, na mesma filial e região, com **qtd.
  negociada maior que zero**. A API traz o `CODFORNECPRINC` na `ConsultaPaginada`, do mesmo
  `LEFT JOIN PCFORNEC FO` (fora do SQL v3: a sp5 continua IDENTICO).
- **Divisão pela quantidade**, em decimal exato: bonificação do produto = total × negociada ÷ Σ
  negociadas; verba fixa = total ÷ Σ negociadas (a mesma por unidade em todos). Exemplo: 100, 100
  e 50 negociadas, 30 un e R$ 500 → 12, 12 e 6 un e R$ 2,00/un. Fracionado vale (simulação); a
  parte é guardada com 10 casas e a tela mostra 3.
- **Nos dois sentidos:** total preenchido → a "Un. bonificadas" / "Verba fixa (R$/un)" de cada
  produto fica bloqueada, com a parte dele (e a dica diz que apagar o total devolve o valor
  digitado no produto); total vazio → cada produto é digitado à mão, e o campo do total mostra a
  **soma** como dica (Σ bonificadas; Σ verba fixa × negociada). Os dois totais são independentes.
- **Onde:** a faixa "Totais da negociação" no quadro de cada produto, o mesmo valor em todos os
  quadros da família. Como o resto do quadro, só vale no **Confirmar** (Cancelar descarta). Vai ao
  rascunho e ao "Salvar simulação" por filial, região e família; o "Limpar simulações" (Edições) e
  o "Voltar ao SQL" da filial e região os apagam.
- **Total órfão:** se nenhum produto da família tiver mais qtd. negociada, o total continua
  guardado (sem dividir nada) até ser apagado no quadro ou por um dos dois botões acima.
- **Conta:** `lib/totaisDaNegociacao.ts` (pura); a grade e o quadro usam a mesma função, então o
  "GROSS depois reforma" de cada linha já sai com a parte dela. Testes: sp24 (a divisão), sp13
  (rascunho, Salvar e Limpar) e o caso 15 da sp21 (parte do total = mesma bonificação digitada).
- **Atenção — ajustes salvos antes de 01/12/2026:** a família é guardada no ajuste da linha
  quando o comprador confirma o quadro. Os ajustes antigos não têm família e **ficam fora dos
  totais** até o produto ser reaberto e confirmado.

### Casas decimais e Saída em R$ (01/12/2026)

- **Uma casa a mais** (Gabriel): grade com R$ em 4 casas e % em 3 a 5; CBS/IBS da Reforma em 3;
  NET, GROSS e diferenças em 4; no quadro, o total das tabelas e o NET/GROSS em 4. Só exibição —
  as colunas do SQL continuam arredondadas em 3, então a 4ª casa delas sai 0.
- **Cálculo com 6 casas, tela com 4** (Gabriel, 01/12/2026, conferido no Winthor: ele usa 6 casas;
  o SQL de referência arredondava em 3, e a grade e o quadro davam valores diferentes na 4ª casa).
  Os 11 `ROUND(…,3)` do SQL viram `ROUND(…,6)` (sp5, adaptação A10); o recálculo da tela
  (`lib/simuladorPreco.ts`) e a Reforma (preço depois, diferenças, NET antes) usam
  `CASAS_DO_CALCULO = 6`. **Não muda:** CBS e IBS da Reforma em 2 casas (regra da Receita) e o
  índice, que já era 6. Toda a tela do simulador mostra 4 casas. Testes ajustados: sp8, sp21, sp25.
  Exemplo da sp8: preço futuro 83,767 ÷ 0,5185 = 161,556413 (antes 161,556).
  **Correção no mesmo dia:** o `ROUND` do custo antes da CBS no recálculo da tela ficou em 3 casas
  (estava escrito em duas linhas e escapou da troca); a sp8 com o JSON da sp6 (filiais 7 e 27) achou
  275 de 293 linhas diferentes do SQL na 4ª a 6ª casa. Corrigido; agora 0 de 293. Só afetava a
  linha EDITADA (a não editada mostra o SQL).
- **Saída em R$ na grade** (Gabriel): Margem, ICMS, PIS e COFINS de saída mostram o valor em cima
  e o % embaixo, como a Entrada. Valor = preço futuro (CMV, sem o ST) × alíquota ÷ 100, 6 casas
  ("por dentro"); PIS/COFINS mantêm o sinal. Não é coluna do SQL. Conta: `valoresDaSaida` em
  `lib/simuladorPreco.ts`; teste: sp25.

### Várias filiais (01/12/2026)

Spec `docs/superpowers/specs/2026-12-01-simulador-varias-filiais-design.md`; plano
`docs/superpowers/plans/2026-12-01-simulador-varias-filiais.md`.

- **Filtro:** o seletor de filiais do DRE (saiu para `components/ui/SeletorFiliais.tsx`, o DRE
  igual). Ao menos uma, no máximo 10. Com várias, o seletor de região fica desligado: **cada filial
  usa a região do seu vínculo** (F3); a API recusa a região escolhida com várias.
- **SQL (A11 da sp5):** `TP.NUMREGIAO = :numRegiao` e `E.CODFILIAL IN (:codFilial)` viram
  `INSTR(:pares, …filial:região…)` e `INSTR(:filiais, …)` (`ParesFilialRegiao`). A `OCORRENCIA`
  conta por filial (`PARTITION BY C.CODFILIAL, C.CODPROD, …`): com uma filial é a de sempre. A
  página é de **100 produtos** (`DENSE_RANK`), com todas as filiais de cada um; a resposta traz
  `Regioes` (uma por filial) e `TotalLinhas`. **Medido na sp26** (Gabriel, 01/12/2026): com uma
  filial, as mesmas linhas de antes (0 diferenças nos dois sentidos); com 3, o mesmo tempo.
- **Grade:** uma linha por produto × filial, seguidas. A **Filial** é a terceira parte da célula
  fixa do produto (código | produto | filial) — duas colunas fixas abrem fresta. Com mais de uma
  filial, a última linha de cada produto tem a divisória mais marcada.
- **Edições e totais:** a chave de guardar não mudou (`filial|região`); cada linha lê e grava na
  da SUA filial (na tela, `7|90@49555|10`). Os totais da negociação não somam filiais. As
  alíquotas da Receita são pedidas por filial (município). O produto novo escolhe a filial no quadro.
- **Testes:** sp27 (API, sem banco), sp28 (front), sp5 (A11), sp15 (página por produto), sp23
  (uma filial), sp6 com várias filiais (`7,27`, com banco).

### Fora de linha (02/12/2026)

Spec `docs/superpowers/specs/2026-12-02-simulador-fora-de-linha-design.md`. Fora de linha = no cadastro
(`PCPRODUT.OBS2 = 'FL'`; em linha são dois espaços) **ou** na filial (`NVL(PCPRODFILIAL.FORALINHA,'XX') <> 'N'`).

- **Filtro "Fora de linha"** ao lado do Giro, padrão **Não** (só em linha); **Sim** traz todos.
- **A regra é uma linha só**, no SQL da rotina (A12 da sp5, opção 1 do Gabriel):
  `AND (:incluirForaDeLinha = 'S' OR (NVL(PF.FORALINHA,'XX') = 'N' AND NVL(TRIM(P.OBS2),'-') <> 'FL'))`.
- **Sem coluna na grade** (Gabriel, 02/12/2026: "remova a coluna"; o filtro se chama "Incl. fora linha").
  A API continua devolvendo `foraDeLinha` e `motivoForaDeLinha` em cada linha (a sp6 confere), lidos na
  `ConsultaPaginada` por `LEFT JOIN PCPRODFILIAL PF2` (uma linha por produto e filial, conferido em
  02/12/2026); se a coluna voltar, é só exibir.
- **Diferença para a rotina:** com "Não", o simulador esconde os `OBS2 = 'FL'` que a rotina mostra;
  com "Sim", mostra os fora de linha na filial que a rotina nunca mostra. Os números de cada produto
  não mudam.
- **Testes:** sp5 (A12), sp15 (colunas, join, 38 binds), sp27 seção C, sp6 (com banco: Não sem S;
  Sim ≥ Não; motivo em toda linha S).

### Quadro do produto simplificado (02/12/2026)

Spec `docs/superpowers/specs/2026-12-02-simulador-quadro-simplificado-design.md` (planilha do Gabriel
"MODIFICAÇÕES E SIMPLIFICAÇÕES CALCULADORA").

- **Visão padrão:** uma cascata só — 1. Custo (custo de compra, IPI e frete, bonificação, verba,
  créditos, custo líquido real) → 2. Formação (margem, ICMS de saída, PIS/COFINS, preço base) → 3. Por
  fora (CBS + IBS, ST) → Preço de Venda com o selo do cenário. Créditos, bonificação e CBS + IBS abrem o
  detalhe, cada um sozinho (desde 03/12/2026; antes, um de cada vez). NET/GROSS ao lado.
- **"Modo auditoria":** as quatro tabelas de sempre, com os nomes novos: "Valor (R$)", "% do Preço",
  "Custo após créditos antigos (V)", "Preço de Venda (AR)" + selo.
- **Campos em três linhas:** Entrada / Custo / Saída (os mesmos de antes).
- **Nenhuma conta nova:** `lib/cascataDoPreco.ts` só reorganiza o `ResultadoReforma`; a sp29 confere
  que a cascata fecha no preço depois da reforma (bonificação, verba NET/GROSS, IPI, frete, PIS/COFINS,
  Simples, CST 400, sem preço).
- ~~**A conferir (Gabriel):** a alíquota da linha de créditos = total dos créditos ÷ preço médio.~~ Saiu em 07/12/2026: cada crédito virou uma linha com a sua base e a sua alíquota (ver "Base × taxa = valor").

### Compra editável na grade (02/12/2026)

Spec `docs/superpowers/specs/2026-12-02-simulador-compra-editavel-na-grade-design.md`. O grupo Compra da
grade ganhou **Qtd. negociada**, **Un. bonificadas** (até 29/12/2026, "Qtd. bonificada") e **Verba (R$/un)** editáveis (os mesmos campos
da Reforma do quadro, `ajuste.reforma`). A qtd. negociada grava a família do fornecedor junto; com
total da negociação, a bonificada e a verba ficam bloqueadas com a parte do produto. A verba em %, a
base NET/GROSS e o "gera crédito" ficam no quadro. As faixas de cor andaram 3 colunas (15–20,
21–23, 24–29). Conta: `lib/edicaoDaCompra.ts`; teste: sp30.

**Teclado (Gabriel, 02/12/2026):** o Tab anda só pelos campos de digitação — Custo → Qtd. negociada →
Un. bonificadas → Verba → Custo da linha de baixo (Shift+Tab volta). O ↺ e o título do produto
saíram do Tab (`tabIndex=-1`; continuam no mouse). **F2** num campo da linha abre o quadro do
produto. O Enter no custo segue pulando de custo em custo.

### Grupos que encolhem (02/12/2026)

Spec `docs/superpowers/specs/2026-12-02-simulador-grupos-recolhiveis-design.md`. A setinha no título
de **Entrada**, **Custo**, **Saída** e **Preço** encolhe o grupo até a coluna-resumo (o Totalizador;
no Preço, o Preço final) e expande de volta. **Desde 29/12/2026 (Gabriel), a grade abre
com Identificação, Estoque, Entrada, Custo, Saída e Reforma encolhidos** (`RECOLHIDOS_NO_INICIO`); Vendas, Compra e Preço abrem
inteiros. O "+" do canto abre tudo num clique. O que a pessoa abrir continua aberto
ao trocar de página, buscar ou consultar de novo; ao sair da tela, volta ao início (`hooks/useColunasDaGrade.ts`). Nada fica no navegador.
A impressão da grade sai como está na tela, então também sai com eles encolhidos.
As células escondidas continuam na página (`display:none` pela classe `recolhe-<grupo>`, no
`globals.css`), e por isso as faixas de cor por posição não mudam; os `colSpan` que cruzam a
tabela diminuem junto. Posições e contas: `lib/gruposRecolhiveis.ts`; teste: sp31. A coluna fixa
do **Produto** também encolhe: fica código, fornecedor e filial, e o nome vai para a dica.

### Preço sugerido na aba Preço (29/12/2026)

Pedido do Gabriel. **Nenhuma conta mudou**: só nome, lugar e o que aparece na abertura.

- **O GROSS depois reforma virou "Preço sugerido sistema"** e foi para a aba **Preço**. É a **última coluna da
  grade**, com o Preço revista à esquerda: ST, Preço antes reforma, Preço oferta, Preço revista, Preço sugerido sistema.
  É o mesmo número (`precoNovo`), com o mesmo verde e o aviso "Verba > custo".
- **A Reforma vem antes do Preço:** Reforma 53–61, Preço 62–66.
- **Coluna nova na Reforma, "Alíquota efetiva"** = CBS % + IBS %, as duas já com a redução da Receita para o produto
  (`aliquotaEfetiva`, em `lib/reformaDaLinha.ts`). Ex.: 2026 → 0,90% + 0,10% = 1,00%. Faltando uma das duas, "—". É a
  coluna que fica com a Reforma recolhida.
- **A Situação RFB começa desmarcada no painel de colunas** (`OCULTAS_NO_INICIO`). O número azul do botão conta só o que
  a pessoa escondeu, e "Todas" mostra também a Situação RFB.
- **Sem a Situação RFB à vista, o preço "—" diz o motivo na dica** (sem cadastro RTC, inconsistência, calculadora fora do
  ar), e a espera da Receita aparece na própria célula do preço.
- **No quadro do produto o nome também é "Preço sugerido sistema"** (a lista ao lado da cascata). Na grade e no quadro a
  dica começa com "É o GROSS depois reforma" (`DICA_DO_PRECO_SUGERIDO`), para quem conhecia o nome antigo.
- **A aba Preço recolhida fica com o Preço sugerido sistema** (antes era o Preço antes reforma).
- **O que não mudou:** Dif. (R$) e Dif. (%) continuam na Reforma; no
  Relatório Pré-Compra o nome é o de antes ("GROSS dep.").

Teste: sp110.

### Linhas alternadas no tema claro (29/12/2026)

Pedido do Gabriel: a mesma paleta do DRE. No claro, a linha escura da grade é o cinza-azulado das linhas de total do DRE
(`--surface-2`, #F1F5F9), nas duas leituras. Antes eram 3% de tinta, o tom das linhas comuns do DRE, que quase não se vê.
A linha Total usa o mesmo fundo também sob as colunas coloridas. O tema escuro e o DRE não mudaram. Teste: sp111.

### Menu "Filtros" (02/12/2026)

Spec `docs/superpowers/specs/2026-12-02-simulador-menu-de-filtros-design.md`. O **Giro** e o **Incluir
fora de linha** saíram da linha dos filtros para o menu "Filtros" (ícone de três linhas, ao lado do
"⋯"), que também tem **Exibir Classe Trib / CST / NCM** — esconder essas colunas não vai ao banco.
O botão fica azul com a quantidade de opções fora do padrão. Tudo volta ao padrão a cada visita.
Componente `MenuDeFiltros.tsx`; regra e contagem em `lib/gruposRecolhiveis.ts`; teste: sp31.

### Vendas dos últimos meses (02/12/2026)

Spec `docs/superpowers/specs/2026-12-02-simulador-vendas-por-mes-design.md`. Grupo **Vendas (un.)** entre o
Estoque e a Compra, da mesma `PCEST` da filial da linha (`LEFT JOIN PCEST ES` da `ConsultaPaginada`,
fora do SQL v3 — o sp5 segue IDENTICO): `QTVENDMES` (mês corrente, até hoje), `QTVENDMES1`, `2` e
`3`. Títulos pelo calendário (opção A do Gabriel), do mais antigo ao corrente desde 03/12/2026: Set/26,
Out/26, Nov/26, Dez/26. Encolhe até o mês corrente. Com
as 4 colunas, a Compra em diante andou 4 posições (Compra 15–18, Entrada 19–24, Custo 25–27, Saída
28–33, Preço 34–35). Testes: sp15 e sp31.

### Escolher as colunas da grade (03/12/2026)

Spec `docs/superpowers/specs/2026-12-03-simulador-escolher-colunas-design.md`. O botão do canto da grade
(como o da 9815) abre o painel com todas as colunas, por grupo, e "Todas". O Código não sai; Nome e
Filial são partes da célula fixa. A setinha dos grupos soma por cima. A regra que esconde é montada
pela tela (`lib/colunasDaGrade.ts`, sp32) e substituiu as regras fixas `recolhe-<grupo>`/`oculta-*`
do `globals.css`. O menu **Filtros** ficou só com **Curva ABC** (antes "Giro") e **Incluir fora de
linha**; as classes A, B e C da Curva ABC são caixas de marcar, como as do painel de colunas. A
coluna "CL. giro est." passou a **Curva ABC**. Tudo à vista a cada visita, menos a Situação RFB, que desde 29/12/2026 já vem desmarcada; dentro dela, desde 29/12/2026, a coluna escondida continua
escondida ao trocar de página, buscar ou consultar de novo. No painel, o
título de cada grupo é maior que os itens e leva uma barra de 3px na cor cheia do grupo (tokens
`--faixa-*-cheia` do `globals.css`, nos dois temas).

### Tela cheia da grade (03/12/2026)

Spec `docs/superpowers/specs/2026-12-03-simulador-tela-cheia-design.md`. Como o "Tela cheia" do DRE:
o botão "Tela cheia" da linha de ações (depois do "Filtros") leva SÓ a grade a cobrir a janela (a
mesma `.tabela-expandida`), saindo do limite de largura da página; o cartão dos filtros fica atrás.
Volta pelo botão azul que aparece no canto direito do cabeçalho da grade ou pelo Esc (menos com um
quadro ou o painel de colunas aberto). Nada guardado no navegador.

### O cartão do resultado, como o do DRE (03/12/2026)

Spec `docs/superpowers/specs/2026-12-03-simulador-cartao-do-resultado-design.md`. O cartão de cima
ficou só com o que consultar (Filial, Região, Fornecedor, Cenário com o selo curto — que saiu em 22/12/2026 —, Parâmetros, Novo
produto, Consultar). A barra e a grade viraram um cartão só (`CabecalhoDoResultado`): título
"Simulação" com o selo inteiro (D17), busca, Só simulados (desde 04/12/2026 "Ver simulados"), Filtros, Tela cheia, ⋯ e Salvar; embaixo, o
resumo da consulta com a paginação. O Desfazer foi para o ⋯, com o Limpar. A tela cheia leva o cartão
inteiro, e o mesmo botão volta ("Voltar ao normal"), como no DRE.

Em 04/12/2026 o Gabriel pediu o **Desfazer** fora do ⋯, **visível no cabeçalho**. Agora ele é um
botão que vem depois do ⋯ e antes do Salvar. Por um momento ficou logo depois do "Importar
simulação", mas o Importar saiu com a edição única (ver "Modo Simulação × modo Compra"). A conta
continua a mesma: volta ao SQL todas as edições da consulta, de todos os fornecedores, e pergunta
antes. O botão aparece com consulta e só fica ativo com produto simulado. O ⋯ ficou só com o Limpar,
e aparece nos dois modos.

O **Consultar** tem a altura do **Apurar** do DRE (03/12/2026): vai do topo dos rótulos ao pé dos
controles; o "Novo produto" fica na linha dos controles. Antes da primeira consulta, a mensagem "Escolha a filial e clique em
Consultar." tem a caixa tracejada e centralizada da tela inicial do DRE.

### Grade compacta (03/12/2026)

Spec `docs/superpowers/specs/2026-12-03-simulador-grade-compacta-design.md`. Só na leitura PADRÃO
(a ampliada fica como estava): margem da célula 4px × 2px, títulos das colunas em até duas linhas
sem espaçamento extra, NCM sem o texto da tributação (vai para a dica da célula) e o campo do custo
de compra com 6,5em. A fonte não muda. O "Caber na tela" (reduzir a fonte até caber) ficou para
depois, se isto com a tela cheia não bastar.

**Largura da página (03/12/2026):** o simulador saiu do teto de largura do DRE (`max-w-[110rem]`,
~1.760px). Num monitor wide sobrava margem dos dois lados; agora a tela usa a janela inteira. O DRE
continua com o teto.

**Títulos centralizados (03/12/2026, Gabriel):** todos os títulos das colunas no centro, inclusive os
de número (IPI, ICMS, PIS, CBS…) e a coluna que sobra de um grupo encolhido. Os números das células
continuam à direita, para as casas decimais se alinharem.

**Correção e divisória (03/12/2026):** a primeira versão não centralizou: o `cn` não resolve conflito, e o
`text-left` da constante `TH` vencia o `text-center` somado. O centro foi para a própria constante. A
linha entre os títulos e os produtos ficou com 2px, na cor dos textos de apoio (a mesma da linha
entre um produto e outro). As divisórias verticais não mudaram.

### Identificação e Estoque encolhem (03/12/2026)

O grupo da Curva ABC, CL. comiss., Classe Trib, CST e NCM ganhou o título "Identificação" e a
setinha (encolhido, fica a Curva ABC); o Estoque também encolhe, até o Estoque disp., a Compra,
até o custo de compra, e a Reforma, até o GROSS depois reforma (desde 29/12/2026, até a Alíquota efetiva). Todos os grupos encolhem. O botão de encolher é um
quadradinho "−" / "+" (como o "Agrupar" do Excel), com a borda na cor do grupo — no lugar da setinha. Ao lado do botão
de colunas, um "+/−" encolhe ou abre todos os grupos (e o nome do produto) de uma vez. Spec
`2026-12-02-simulador-grupos-recolhiveis` (nota de 03/12).

### Linha "Total" do produto nas várias filiais (03/12/2026)

Spec `docs/superpowers/specs/2026-12-03-simulador-total-por-produto-design.md`. Produto em 2+ filiais
ganha, depois da última filial, uma linha mais fina "Total · N filiais" com a soma do Estoque (4), das
Vendas (4) e das Qtd. negociada e bonificada (o valor na tela: travado ou digitado). O resto fica
vazio. Só leitura. As somas em azul. `lib/totalDoProduto.ts`, teste sp33. A linha entre produtos
continua com 2px, mas na cor dos textos de apoio (`--text-muted`), mais escura que o `--border-strong`.

### Verba % e base da verba na grade (03/12/2026)

Spec `docs/superpowers/specs/2026-12-03-simulador-verba-percentual-na-grade-design.md`. O grupo Compra ganhou
"Verba %" e "Base verba" (NET/GROSS), entre a Un. bonificadas e a Verba (R$/un), nos mesmos campos do
quadro do produto. A base não tem padrão: com verba % e sem base, a célula fica vermelha e a linha fica
sem preço novo. A verba total da negociação continua só no quadro e trava só a verba fixa. As colunas
depois da Compra andaram 2 posições (Entrada 21–26, Custo 27–29, Saída 30–35, Preço 36–37, Reforma
38–44; o GROSS depois reforma é a 42). Testes sp30, sp31 e sp32.

### Sell in, Sell out e Verba total (30/12/2026)

[Spec](../../superpowers/specs/2026-12-30-simulador-sell-in-e-sell-out-design.md). A grade e o quadro do produto ganharam **Sell in %** e
**Sell out %**, para digitar, e **Verba total %**, a soma dos três percentuais, só leitura.

```
Verba total %  = Verba % + Sell in % + Sell out %                        (só para ver)
Verba em R$    = Verba % × base escolhida (NET ou GROSS) + (Sell in % + Sell out %) × custo NET + Verba (R$/un)
```

- **O sell in e o sell out são sempre sobre o NET** (Gabriel): o custo depois dos créditos, e não a coluna "NET (sem ST)". A Base da
  verba vale só para a Verba %, e só ela torna a base obrigatória.
- **O preço não sai da Verba total %**: com a base em GROSS, ela junta percentuais de bases diferentes. Não é a "Verba tot. (R$)" da
  negociação, que continua mexendo só na Verba (R$/un).
- **Um lugar só:** a soma, a regra da base e os textos moram em `lib/verbaTotal.ts`; o R$, em `calcularReforma`.
- **A conta do quadro** (cascata e memória) mostra uma linha para cada parte digitada, com a base dela.
- **Carrinho, termo e folha do pré-pedido:** `5,00% (verba 3,00% + sell in 2,00%)`. O Excel tem uma coluna para cada parte e a do total.
- **Gravação:** `sellInPct` e `sellOutPct` vão no JSON do termo (`TAB_PRE_PEDIDO_TERMO`), sem coluna nova, e voltam em "Alterar". Termo
  gravado antes: zero. A soma não é gravada.
- **A Compra tem 20 colunas**, e o que vem depois andou 3: Entrada 40–45, Custo 46–49, Saída 50–55, Reforma 56–64 e Preço 65–69.

Sem sell in e sem sell out, todo número é o de antes. Teste: `sp116_sell_in_e_sell_out.mjs`.

### Pré-compra: carrinho e Termo de Negociação (03/12/2026)

Spec `docs/superpowers/specs/2026-12-03-pre-compra-carrinho-e-termo-design.md` e plano
`docs/superpowers/plans/2026-12-03-pre-compra-carrinho-e-termo.md`. O simulador passou a emitir a
pré-compra:

1. **No quadro do produto**, o rodapé tem "Continuar simulando" ("Cancelar" desde 28/12/2026) e "🛒 Adicionar ao carrinho" (azul).
   **A filial se escolhe na grade** (Gabriel, 03/12/2026): o quadro é de UMA linha, e o botão adiciona
   só a filial dela, com o que está no quadro (confirma as edições, como o Confirmar). Para pôr a F12,
   abra a linha da F12. A filial aparece num **selo amarelo** (`--warning`, o tom do selo
   "estimativa") à esquerda do título do quadro. Filial sem qtd. negociada ou sem preço novo deixa o
   botão desabilitado, com o motivo escrito à esquerda dele. (Uma versão anterior, do mesmo dia,
   marcava várias filiais num checkbox e depois num quadrinho no clique; o Gabriel desfez as duas.)
   Depois, um aviso curto embaixo ("1 item adicionado ao carrinho (1 substituído)").
   **Na grade também** (Gabriel, 03/12/2026): uma coluna estreita 🛒 no fim do grupo Compra, depois
   da verba (R$/un). O botão só aparece na linha com qtd. negociada e preço novo (a mesma regra do
   quadro), fica fora do Tab (o teclado vai pelo quadro, F2) e pergunta antes: "Deseja adicionar 1.000
   unidades (+50 bonificadas) do produto … ao carrinho para a [Filial 7]?" [Voltar à simulação]
   [Adicionar] — com "Já está no carrinho: substitui o anterior" quando for o caso; Esc volta, Enter
   adiciona. O item entra com o que está **confirmado na grade** (a conta das células da linha). A
   coluna nova fez tudo depois da Compra andar 1 posição (Compra 15–21, Entrada 22–27, Custo 28–30,
   Saída 31–36, Preço 37–38, Reforma 39–45; sp31 e sp32).
   **Check verde** (Gabriel, 03/12/2026): a linha cuja filial já está no carrinho ganha um ✓ verde
   (`--positive`) no canto do 🛒; clicar de novo pergunta e substitui. Se a linha mudou e não calcula
   mais, fica só o 🛒 apagado com o ✓, sem botão: o item guardado continua no carrinho.
   **Seleção no lugar do 🛒** (Gabriel, 04/12/2026; spec
   `docs/superpowers/specs/2026-12-04-carrinho-por-selecao-design.md`, sp39): na mesma coluna, o 🛒
   virou um **checkbox** (fora do Tab, só na linha que pode entrar), com o ✓ verde ao lado quando já
   está no carrinho. O título da coluna, **"Adicionar ao carrinho"** (dica "Clique aqui para adicionar
   todos"), tem embaixo o **"marcar todos"** das linhas desta página que podem
   entrar (meio marcado com parte delas). A barra de ações ganhou **"Adicionar N selecionados"**, à
   esquerda do "Ver carrinho": pergunta com a lista (produto, filial, qtd., bonif. e quantos
   substituem) [Voltar à simulação] [Adicionar] e põe todos de uma vez; depois a seleção zera e as
   linhas ficam com o ✓. A seleção vale entre páginas até o F5 (trocar de modo zera); a linha marcada
   acompanha as edições e sai sozinha se deixar de poder entrar. A pergunta de um item só do 🛒 saiu.
2. **O item é congelado**: guarda os números da tela no momento (`lib/carrinho.ts`, `congelarItem`).
   Mudar a simulação depois não mexe nele. Para mudar, adiciona de novo e o novo substitui (mesma chave
   da linha, com a ocorrência).
3. **"Ver carrinho"** no cabeçalho do resultado, com `N itens · Total a pagar: R$`: o total **com
   impostos** (bruto + ST + IPI; Gabriel, 03/12/2026: "a ideia central é ver o total do pedido a pagar
   com impostos" — antes era só Σ qtd. negociada × custo). O mesmo total no topo da tela do carrinho
   e no cabeçalho de cada termo ("a pagar R$ …"). O carrinho é um **painel lateral à direita**, com metade da tela ou o que a tabela dos itens precisa, o que for maior (04/12/2026; a largura mínima, `--largura-carrinho`, desde 22/12/2026), sobre um véu que escurece a grade: fecha no clique fora dele, no "Voltar à simulação" ou no Esc (em tela estreita, a largura toda). Um bloco por termo
   (fornecedor + filial + região + cenário), com a **filial no selo amarelo** (o mesmo do quadro),
   representante, prazo, frete/entrega e validade (padrão: hoje até o fim do mês), e os itens.
   **Abaixo dos itens, a discriminação do total a pagar** (Gabriel, 03/12/2026): total bruto + ST +
   IPI = total a pagar, o total da NF-e do termo (`totalNfe`, sp34), com ST e IPI como na NF-e de
   hoje; verba e créditos não abatem a nota e não entram. O total a pagar do
   carrinho inteiro fica no rodapé. O painel tem três faixas (04/12/2026): o cabeçalho preso, com o
   título e o "Voltar à simulação" na linha de cima (à direita) e o resumo e os controles de exibição
   embaixo; a lista de termos, que é a única parte que rola; e o rodapé preso, com o "Esvaziar" à
   esquerda e o "Total a pagar" do carrinho e o "Emitir pedido" à direita, sempre à vista.
   **O ✕ de cada item é vermelho e pergunta antes de remover** (Gabriel, 22/12/2026): o quadro mostra
   produto, filial e quantidade, e avisa quando é o último item do termo, porque as condições escritas
   nele saem junto. O **"Remover termo"** e o **"Esvaziar"** usam o mesmo quadro, no lugar da janela do
   navegador. O foco começa no "Voltar", então um Enter sem querer não apaga, e ao voltar ele retorna ao
   botão que abriu a pergunta (`ConfirmarRemocao.tsx`, sp34).
   **"Ver impostos"** em cada termo (04/12/2026, abre e fecha ao clicar): decompõe todos os impostos da
   NF-e, só das unidades compradas — ST e IPI ("somam ao preço") e ICMS, PIS, COFINS, CBS, IBS
   estadual e municipal ("já estão no preço") — e o **total em impostos**. ICMS, PIS e COFINS são os
   da nota no cenário (o crédito da Reforma sem o fator da bonificação, guardados no item); CBS e IBS
   saem da alíquota efetiva sobre a base da nota do fornecedor, a mesma do crédito (desde 28/12/2026; ver "Crédito de
   CBS e IBS igual ao da nota do fornecedor"). Item que entrou no carrinho antes disto mostra só ST e IPI, com aviso.
4. **"Emitir pedido"** abre `/simulador-preco/termo` numa aba nova: um Termo por folha A4, fiel ao
   modelo do docx, e a impressão abre sozinha (imprimir ou salvar em PDF pelo navegador). As partes
   (razão social, CNPJ, IE, endereço) vêm da API nova `GET /api/simulador-preco/partes` (sp36,
   conferida pelo Gabriel em 03/12/2026). O que faltar sai `[ ]`, para preencher à mão. Margem de
   **18mm nos quatro lados** (03/12/2026), e não os 12mm laterais do DRE: com 12mm o termo saiu
   com as bordas cortadas no papel (o PDF vinha inteiro). As tabelas cabem nos 174mm úteis.

**Contas do termo** (`totaisDoTermo`): custo, ST e IPI × qtd. comprada; custo NET, verba e créditos ×
(comprada + bonificada), a mesma base do `precoReforma`. ST e ICMS **como na NF-e de hoje**, crus,
sem o fator do cenário (Gabriel, 03/12/2026). Por isso, com bonificação, a verba do termo é maior que a
do modelo do docx, que não tem bonificada na conta.

**O carrinho fica no Local Storage, por base e matrícula — PROVISÓRIO** (Gabriel: "posteriormente
implementaremos o armazenamento no banco de dados"). É exceção consciente à orientação do Dev de não
guardar dados no navegador. O número do termo também é provisório (`AAAAMMDD-HHMM-F<filial>-<fornecedor>`)
até haver sequência no banco.

**Modo Simulação × modo Compra (03/12/2026)** — spec
`docs/superpowers/specs/2026-12-03-simulador-modo-compra-design.md`. Um interruptor à esquerda do
tema (olho = Simulação, o padrão de todo acesso; carrinho = Compra). Na **Simulação**: a simulação
salva, o Salvar, o Limpar e os produtos novos; nada de carrinho (a coluna 🛒 some, o quadro fica sem o
rodapé do carrinho). Na **Compra**: a grade abre limpa (do SQL), as edições ficam só na memória da
aba até o F5 e nunca gravam na simulação salva; aparecem o 🛒, o rodapé do quadro, o "Ver carrinho"
e o **"Importar simulação"**, que lista as salvas das filiais e regiões da tela e copia a escolhida
(pergunta antes de substituir edições da compra). Trocar de modo não perde nada até o F5. Peças:
`lib/modoCompra.ts` (sp37), `InterruptorDoModo.tsx`, o encaixe `controles` do `AppShell`.

**No cartão dos filtros (22/12/2026).** Pedido do Gabriel: os dois saíram da barra do topo, que fica
com o que vale para o app inteiro (aparência e sessão). O modo é o campo **Modo**, depois do
"Parâmetros", com as duas opções à vista e a escolhida em azul (`components/ui/Segmentado.tsx`, o
mesmo do Regime do DRE, que segue no cinza); o `InterruptorDoModo.tsx` saiu. O link é o **"Consultar pré-pedidos existentes"**, ao lado do Consultar
e da mesma altura dele. Na tela dos pré-pedidos, o **"Voltar ao simulador"** também foi para o cartão dos
filtros, no mesmo canto direito. Conferido pelo sp92.

- **Uma linha só, até em 1920.** A folga dos campos e botões do cartão é de 8px, pela variável
  `--campo-x`. O DRE usa os mesmos campos sem defini-la e segue com 12px. Em telas menores, quem desce
  para a linha de baixo são o **"Novo produto"** e o **"Limpar simulação"**, juntos, no começo dela, à
  esquerda, com as larguras da Filial e da Região (`hooks/useBotoesAlinhados.ts`). O Modo não sai do lugar
  ao ser clicado.
- **O selo do cenário, uma vez só.** O selo curto que ficava em cima do "Parâmetros" ("Estimativa",
  "Oficial RFB"…) saiu, porque repetia o cenário escolhido e o selo da grade. O inteiro ("Estimativa — não
  usar para tributação", D17) continua ao lado do título "Simulação", sempre que houver preço na tela. Desde
  então ele aparece também só com produto novo, sem consulta, caso em que antes só havia o curto.
- **"Limpar simulação".** Só no modo Simulação, ao lado do "Novo produto". Abre o mesmo quadro do
  "Descartar edições" do "⋯", com a mesma confirmação, e fica apagado sem nada para limpar. As edições
  são uma só nos dois modos, então elas saem também da Compra; o carrinho não muda.
- **Leitura ampliada.** As fontes do custo médio têm nome curto no filtro: **"Custo m. est."** (Custo
  médio do estoque) e **"Média ult. 3 ent."** (Média das 3 últimas entradas). É o `rotuloDaFonte`, em
  `lib/custoMedio.ts`. O campo fica mais estreito, e a sobra vai para a Região.
- **Leitura normal.** Os dois modos têm as mesmas medidas: no Compra, o lugar dos dois botões fica
  guardado, e os campos não mudam de tamanho nem de posição ao trocar de modo.

**Uma edição só nos dois modos (04/12/2026).** Pedido do Gabriel: "sincronize as edições da
simulação com o modo compra". Ele escolheu **uma edição só**. O parágrafo acima é o histórico:

- **Edições.** Simulação e Compra mostram e mudam as **mesmas** edições: a simulação salva mais o
  rascunho. O que muda num modo aparece no outro na hora.
- **Salvar.** O "Salvar simulação", o aviso de alterações não salvas e o ⋯ (Limpar) aparecem nos dois
  modos. Editar na Compra muda a simulação, e ela é gravada no Salvar.
- **O que saiu.** O "Importar simulação", as edições próprias da Compra e o `sp37`. O
  `lib/modoCompra.ts` ficou só com o tipo `ModoDoSimulador`.
- **O que o modo ainda muda.** Na Compra aparecem o carrinho e o rodapé da seleção, e os produtos
  novos não aparecem, porque não entram no termo. Na Simulação aparecem os produtos novos e o "Novo
  produto".
- O Desfazer pergunta "Só fica gravado no Salvar" nos dois modos.

Testes: sp34 (carrinho, 65 conferências), sp35 (termo, 47), sp37 (modo Compra, 12; removido em 04/12/2026), sp38 (impostos do termo, 20) e sp39 (seleção da grade, 16). Peças: `lib/carrinho.ts`,
`lib/carrinhoDaTela.ts`, `lib/termoDeNegociacao.ts`, `hooks/useCarrinho.ts`, `Carrinho.tsx`,
`TermoDeNegociacao.tsx`, a rota `app/simulador-preco/termo`; na API, `PartesFiliais` e
`PartesFornecedores` em `SimuladorPrecoQueries`, `ParteDoTermo` e o endpoint `partes`.

### Rodapé da seleção e "Verba > custo" (04/12/2026)

Do estudo de redesenho da grade, que o Gabriel desfez em 04/12/2026, ficaram duas peças:

- **Rodapé da seleção** (`RodapeDaSelecao.tsx`, modo Compra). Fica fixo embaixo da grade, dentro do
  cartão do resultado. Com linhas marcadas, mostra:
  - quantas linhas estão marcadas;
  - as unidades, com a bonificação à parte;
  - as verbas;
  - o total a pagar com impostos.

  A conta é `totaisDoTermo`, a mesma do carrinho e do termo, sobre os itens congelados como iriam
  agora. Ao lado vai o botão "Adicionar ao carrinho", que abre a mesma pergunta com a lista. O botão
  "Adicionar selecionados" da barra de ações continua: ficam os dois. Sem nenhuma linha marcada, o
  rodapé mostra só a instrução e não some, para a grade não pular.
- **"Verba > custo" no GROSS depois reforma.** *(Revisto no mesmo dia: ver "Verba maior que o custo, com aviso" abaixo. A verba que passa do custo agora tem preço.)* Quando a verba passa do custo, não há preço novo. Em vez
  do "—", a célula mostra o triângulo de aviso e "Verba > custo", com a frase inteira na dica. Os
  outros motivos sem preço (índice ≥ 100% e falta de base da verba) continuam com o "—".
- **Correção (04/12/2026): produto sem última compra.** O Gabriel viu "Verba > custo" em produtos
  sem última compra e sem verba nenhuma.
  - **Causa:** com custo zero, o custo líquido também dá zero, e `calcularReforma` usava um só
    motivo para todo custo líquido ≤ 0.
  - **Correção:** agora o motivo é **"custo"** só quando há verba (verba > 0). Sem verba, o motivo
    é o novo **"semCusto"** ("sem custo de compra (o produto não tem última compra; digite o
    custo)").
  - **Como aparece:** na grade, "—" com a frase na dica; no quadro do produto, a frase inteira.
  - **Teste:** o 8c do `sp21` (162 conferências), com custo zero sem verba = "semCusto" e custo
    zero com verba fixa = "custo". *(O motivo "custo" saiu na revisão abaixo; o "semCusto" ficou.)*

Nenhum número muda.

**O carrinho todo no rodapé (Gabriel, 04/12/2026).** O cabeçalho do cartão perdeu os dois botões do
carrinho:

- **"Adicionar selecionados" saiu.** O botão de adicionar agora é só o do rodapé.
- **"Ver carrinho" foi para o rodapé.** Primeiro ficou na esquerda. Depois, também em 04/12/2026, o
  Gabriel pediu que ele ficasse **logo à esquerda do "Adicionar ao carrinho"**. Os dois botões ficam
  juntos na ponta direita.

O rodapé, da esquerda para a direita:

1. O resumo do que já está no carrinho: "No carrinho: N itens · R$".
2. As linhas marcadas, com as somas delas. Sem linha marcada, aparece a instrução.
3. O "Ver carrinho" e o "Adicionar ao carrinho". Sem linha marcada, fica só o "Ver carrinho".

No modo Compra, o rodapé aparece também sem consulta, quando o carrinho tem itens.

### Cabeçalho do cartão no padrão do DRE (04/12/2026)

O Gabriel pediu para conferir o cabeçalho contra o da "Visão gerencial" do DRE
(`cabecalho-da-apuracao` em `app/dre-gerencial/page.tsx`). Havia quatro diferenças, todas corrigidas:

1. **Disposição.** O resumo da consulta (base, produtos, simulados, hora, região, paginação) era uma
   segunda linha de ponta a ponta. Agora fica **embaixo do título "Simulação"**, na coluna da
   esquerda, como a linha de período e filiais do DRE. Os controles ficam à direita, centrados na
   altura dessa coluna. A paginação vem no fim do resumo. A base perdeu a pílula e virou texto em
   destaque, como a "base apurada" do DRE.
2. **Botões.** "Ver simulados", "Filtros", "Tela cheia", "Importar simulação" (saiu em 04/12/2026) e "⋯" ganharam a forma
   do "Exibição", "Expandir" e "Exportar" do DRE:
   - canto pequeno e borda fina (`--border`);
   - texto de apoio;
   - ao passar o mouse, a borda escurece, sem fundo.

   Aberto, o menu fica com a borda azul. O "Filtros" não pinta mais o botão de azul com opção fora
   do padrão: mostra a contagem no selo redondo, como o "Exibição". A contagem do "Ver simulados" usa
   o mesmo selo. O "Salvar simulação" continua cheio, mas com a mesma forma e altura dos outros. Os
   botões de página seguem a mesma forma.
3. **Busca.** Usa a caixa do "Filtrar linhas…": 13rem, fundo `--surface-1`, lupa de 1,1em e foco com
   contorno azul.
4. **Espaço entre os controles.** Passou a `gap-x-4`, como no DRE.

Ficam como diferenças de propósito:
- o selo do cenário ao lado do título (D17: perto dos preços);
- o "Salvar" cheio, a única ação que grava.

### Setas do teclado na grade (04/12/2026)

Pedido do Gabriel: "as setas do teclado precisam navegar entre os inputs que o tab navega". A função é
`navegarComSetas` em `TabelaSimulador.tsx`. Os campos do Tab são os seis com `data-campo`:

- custo de compra;
- qtd. negociada;
- un. bonificadas;
- verba %;
- base da verba;
- verba (R$/un).

O resto da linha continua fora do Tab e fora das setas.

| Tecla | O que faz |
|---|---|
| **↑ ↓** | Vai para o mesmo campo na linha de cima ou de baixo. A célula travada pelos totais não é campo e é pulada. |
| **← →** | Vai para o campo anterior ou o seguinte, na ordem do Tab, passando de uma linha para a outra. Num campo de texto, só anda quando o cursor está na ponta ou com o texto todo selecionado, como fica ao chegar no campo. No meio do número, a seta continua andando pelo texto. |
| **Lista da base (NET/GROSS)** | As setas também navegam, para não trocar a base sem querer ao passar por ela. A escolha é pela letra (N, G) ou por Alt+↓. |

O Enter e o Shift+Enter no custo, o Tab e o F2 continuam como eram.

### Prazo de pagamento do cadastro do fornecedor (04/12/2026)

Pedido do Gabriel: "prazo de pagamento do contrato já podemos buscar do cadastro do fornecedor".
A escolha dele foi **preenchido e editável**. O SQL foi aprovado por ele.

- **De onde vem (revisto em 04/12/2026).** A primeira versão lia só `PCFORNEC.PRAZO1..PRAZO6`,
  e o fornecedor 1 saía sem prazo. O Gabriel achou no Tracer da rotina de cadastro que o prazo
  está no **plano de pagamento**: `PCFORNEC.CODPARCELA` → `PCPARCELASC` (cabeçalho) e
  `PCPARCELASI` (uma linha por parcela: `PRAZO` em dias, ordem em `SEQPARCELA`). Não era erro de
  cadastro. `SimuladorPrecoQueries.PartesFornecedores` devolve os dias separados por "/" nesta
  ordem:
  1. as parcelas do plano (plano 20 = `28`; 74 = `28/35/42`; 135 = `0/14`). O plano vale mesmo
     quando o PRAZO1..6 também está preenchido, por escolha do Gabriel;
  2. plano à vista sem parcelas (`TIPOPARCELA = 'AV'`, o 90 "0-A VISTA") = `0`;
  3. sem plano, os dias de PRAZO1..PRAZO6 maiores que zero.

  Nada disso deixa o campo vazio. Conferido pelo Gabriel no banco: fornecedor 1 = `28` (plano
  20), fornecedor 2 = `30/60/90` (plano 78). Nos fornecedores ativos, 1.464 têm plano, 318 têm
  PRAZO1, 289 têm os dois e 11.653 não têm nenhum. A leitura do texto da descrição dos 70 planos
  em uso batia com o número de parcelas em todos, mas a `PCPARCELASI` é mais segura.
- **À vista.** O dia 0 sai escrito, por escolha do Gabriel: `0` → "À vista"; `0/14` → "À vista e 14
  dias"; o resto continua "30/60/90 dias" (`prazoDoCadastro`).
- **⚠️ Permissão.** O usuário da API (EDI) precisa de SELECT na `PCPARCELASC` e na `PCPARCELASI`
  (o Gabriel rodou as consultas como PROD). Sem ele, a consulta das partes falha, e o termo sai com
  `[ ]` e o carrinho sem prazo.
- **Por onde passa.** `ParteDoTermo.PrazoPagamento` → `ParteDto` → `prazoPagamento` no front (só no
  fornecedor). A consulta das partes saiu da página do termo e virou o hook
  `usePartesDoTermo`, usado pelo termo e pelo simulador.
- **No carrinho.** Quando as partes chegam, o termo que ainda não tem condições gravadas ganha as
  condições padrão com o prazo escrito como "30/60/90 dias" (`preencherPrazosDoCadastro` em
  `lib/carrinho.ts`). Isso acontece **uma vez só**. Depois disso, o que o comprador escrever ou
  apagar fica, e o cadastro nunca passa por cima. Fornecedor sem prazo cadastrado não grava nada, e
  o campo fica vazio.
- **No termo.** Sai o prazo do carrinho. Se esse campo estiver vazio, sai o do cadastro.
- `useCarrinho.mudar` não regrava quando a mudança devolve o mesmo carrinho.
- Teste: `sp40_prazo_do_cadastro.mjs` (20 conferências).

### Coluna da filial mais justa (04/12/2026)

Pedido do Gabriel: "reduzir mais o padding da coluna de filiais". Quem manda na largura é o título
"FILIAL", já que o conteúdo ("F12") é menor. Por isso `--largura-da-filial` (em `globals.css`) deixou
de ser fixo, em 4.5rem, e passou a acompanhar a fonte do título: `calc(var(--fs-rotulo) * 4.4)`.

| Modo | Antes | Agora |
|---|---|---|
| Padrão | 72px | 48px |
| Leitura ampliada | 72px | 57px |

Medido no navegador, com o recuo de 4px dos dois lados:

| Modo | "FILIAL" | "F999" |
|---|---|---|
| Padrão | 45px | 42px |
| Leitura ampliada | 52px | 51px |

Na impressão a coluna acompanha o `--fs-rotulo` de lá. No celular continua 3.5rem.

### % dos impostos no carrinho (04/12/2026)

Pedido do Gabriel: mostrar, ao lado dos totais do carrinho, o total em % do imposto. Ele escolheu a
**carga total na nota**. Muda o bloco de totais de cada termo (`TotalAPagar` em `Carrinho.tsx`):

| Linha | O % é sobre |
|---|---|
| + ST, + IPI | o total bruto |
| **Impostos na nota** (linha nova, abaixo do Total a pagar) | o total a pagar |

- **O que entra na carga.** Todos os impostos de `impostosDoTermo`: ST, IPI, ICMS, PIS, COFINS, CBS
  e IBS, só das unidades compradas. É o mesmo "Total em impostos" do "Ver impostos".
- **Item sem decomposição.** Item que entrou antes dessa conta deixa a carga parcial, porque dele
  só contam o ST e o IPI. A linha ganha um `*`, e a dica explica.
- **No "Ver impostos".** Cada imposto ganha o seu % do total a pagar; somados, dão a carga na nota.
- **A linha "Impostos na nota" é o abre-fecha** (Gabriel, 04/12/2026, revisão de UX). Saiu o botão
  "Ver impostos / Ocultar impostos", que ficava embaixo do bloco e abria o detalhe num quadro à
  esquerda, longe do clique. Agora:
  - a linha inteira é clicável (R$ e % também);
  - o rótulo não muda, só a seta gira (▸ / ▾). É um botão de verdade, com Tab, Enter, Espaço e
    `aria-expanded`;
  - cada imposto desce logo abaixo da linha, nas mesmas colunas de R$ e %, recuado e com um fio à
    esquerda;
  - o "Total em impostos" repetido saiu.

  As colunas alinham por `grid-cols-subgrid`.
- A conta é `percentualDe` em `lib/carrinho.ts`. Base zero ou negativa não mostra %. A tela exibe
  uma casa ("7,5%"). Teste: 5 conferências novas no `sp38` (25 no total).

### O ST de cada item no carrinho (22/12/2026)

[Spec](../../superpowers/specs/2026-12-22-simulador-st-por-item-design.md). Na tabela de itens de cada termo, depois do
"Total bruto", duas colunas:

- **ST entrada (no custo):** qtd. negociada × `vlStEntrada`. Já está dentro do total bruto.
- **ST saída (+):** qtd. negociada × `vlSt`. Soma no total a pagar.

Embaixo do R$, o % sobre o total bruto **do item**, com as casas do resumo (duas no de entrada, uma no de saída). A
conta é `stDoItem` em `lib/carrinho.ts`; a linha Total usa os mesmos números do resumo. A bonificada não entra. Sem
ST, "—"; item de antes de 10/12/2026 não guardou o de entrada e mostra "—" com uma dica.

Para caber sem rolagem lateral, o painel tem largura mínima de 70rem (80rem na leitura ampliada). Na grade, nada mudou:
o Gabriel pediu só o carrinho por enquanto. Teste: `sp95_st_por_item.mjs`.

### Verba maior que o custo, com aviso (04/12/2026)

O Gabriel: "Precisamos deixar a opção da verba ser maior que o custo, pode ocorrer em algumas
situações. Mas com um aviso ao comprador".

- **A conta (escolha do Gabriel: "conta normal, mas com valor mínimo do custo sendo 1 centavo").**
  Com verba e custo líquido (custo NET − verba) ≤ 0, `calcularReforma` usa o **piso de R$ 0,01** como
  custo líquido e segue a conta normal até o preço novo. Sem o piso, o preço sairia zero ou negativo.
  - O resultado ganha `verbaPassaDoCusto: true`.
  - Sem verba, custo líquido ≤ 0 continua sem preço, com o motivo "semCusto" (produto sem custo).
  - O motivo "custo" saiu de `MotivoSemPreco`: a verba não tira mais o preço.
  - A verba exatamente igual ao custo também vai ao piso (custo líquido 0).
- **Onde o comprador vê o aviso** (⚠ "Verba > custo", com a frase inteira na dica):
  - **grade:** no GROSS depois reforma, o preço com a linha de aviso embaixo;
  - **quadro do produto:** uma faixa de aviso com a verba R$/un e o custo NET R$/un;
  - **rodapé da seleção:** "N com verba > custo" entre as linhas marcadas;
  - **confirmação de "Adicionar ao carrinho":** o ⚠ ao lado de cada produto e um parágrafo com a
    contagem;
  - **carrinho:** o ⚠ ao lado do produto. O item guarda `verbaPassaDoCusto` quando entra
    (`congelarItem`); os itens de antes não o têm.
- **O Termo de Negociação impresso não leva o aviso**: ele vai para o fornecedor. Confirmado pelo
  Gabriel (04/12/2026): "só no carrinho".
- **Testes:** `sp21` 8b e 8c reescritos (159 conferências): verba de 150% e de 100% do NET vão ao
  piso, com preço; custo zero com verba fixa vai ao piso; custo zero sem verba = "semCusto". `sp34`
  ganhou 2 conferências (67): o item guarda o aviso só quando a conta o deu.

### Base × taxa = valor no quadro simplificado (07/12/2026)

O Gabriel viu 18,18% e 81,82% na coluna "Alíquota" da bonificação, e nenhum dos dois é imposto.
Pediu uma estrutura "clara e evidente, sem margens para erros". Aprovou a prévia ("Sim, implemente").

- **As colunas:** Item · Base (R$) · × Taxa · = Valor (R$) · % do preço. Cada linha mostra a conta
  que se confere na calculadora; embaixo da base vai do que ela é ("custo de compra", "preço base").
- **A etiqueta de cada taxa**, com uma legenda acima da tabela:
  - **alíquota** (azul, `--primary`): imposto;
  - **proporção** (verde, `--positive`): conta de quantidade, como 100 ÷ 550;
  - **comercial** (rosa, `--faixa-vermelha-cheia`): margem, verba e frete — a etiqueta diz qual;
  - **R$ fixo** (cinza): valor digitado ou da nota (verba fixa, ST).
- **As linhas que mudaram** (`lib/cascataDoPreco.ts`):
  - **(=) Preço médio pago** depois da bonificação, só quando há bonificação;
  - **IPI** e **frete FOB** separados (eram "IPI e frete");
  - os créditos, cada um na sua linha (eram "Créditos de impostos" com detalhe ao clicar):
    **crédito de ICMS** (custo × alíquota × proporção das pagas, quando a bonificação não gera
    crédito), **crédito de PIS e COFINS** (custo − ICMS × alíquota) e **crédito de CBS + IBS** (base
    de entrada × alíquota efetiva);
  - a **verba** vem depois dos créditos, na ordem da conta: base NET ou GROSS × verba % + R$ fixo;
  - o **preço base** mostra a fórmula: custo líquido ÷ índice (100% − margem − impostos de saída);
  - **CBS** e **IBS** por fora em linhas separadas (eram "CBS + IBS por fora" com detalhe).
  - Nenhuma linha abre ao clicar: as setas ▸ saíram.
- **Nota no rodapé:** os valores aparecem com 4 casas e a conta usa o número exato; uma soma à mão
  pode diferir em 0,0001.
- **Nenhum número muda.** As taxas são exibição: o teste confere que base × taxas = valor em toda
  linha (CBS e IBS com 0,00005 de tolerância, pelo arredondamento em 4 casas).
- **A fórmula do preço base no hover (Gabriel, 07/12/2026):** passando o mouse na linha, a dica
  mostra a fórmula com os números ("5,1118 ÷ (100% − margem 17% − ICMS de saída 12%) = 5,1118 ÷ 71% =
  7,1997"), por que é divisão (margem e impostos são % do próprio preço base, "por dentro") e a
  conferência (5,1118 + 1,2240 + 0,8640 = 7,1997).
- **Teste:** `sp29` reescrito (136 conferências), com o exemplo do Gabriel (450 + 100, sem crédito
  na bonificação, verba fixa R$ 1).

### A base é o valor de onde a linha parte (07/12/2026)

O Gabriel: "'base' é o valor que utilizamos para calcular a próxima etapa. Você está considerando
'Base' depois de aplicar a margem e ICMS." Ele tinha razão: a margem e o ICMS de saída mostravam como
base o preço base (7,1997), que é o resultado que eles mesmos formam. Ele pediu os cálculos e as
descrições no hover de cada célula, e lembrou que as etapas podem expandir.

- **Regra nova:** toda base é um valor que já apareceu ACIMA na tabela — o custo de compra ou um
  subtotal (=). O teste confere isso linha a linha.
- **Subtotais novos na etapa Custo**, para cada base ter de onde vir:
  - **(=) Custo sem ICMS** (ou "sem ICMS, PIS e COFINS"): a base do crédito de CBS + IBS;
  - **(=) Custo NET**: a base da verba NET.
  - Ordem: custo de compra → bonificação → preço médio pago → IPI/frete → créditos de ICMS e
    PIS/COFINS → custo sem ICMS → crédito de CBS + IBS → custo NET → verba → custo líquido real.
- **Formação parte do custo líquido.** Margem = custo líquido × 17% ÷ 71%; ICMS de saída = custo
  líquido × 12% ÷ 71%; preço base = custo líquido ÷ 71%. Os valores são os mesmos de antes (17% e 12%
  do preço base); a conta só mostra de onde parte. A taxa "÷ 71%" não tem etiqueta: é um passo da
  conta, com a nota "100% − 17% − 12%".
- **Por fora parte do preço base.** CBS = preço base × 88% (100% − ICMS de saída) × 0,36%, arredondada a
  2 casas; IBS igual. Antes a base era "preço base − ICMS", que não aparecia em lugar nenhum.
- **O crédito de PIS e COFINS** parte do custo de compra × (100% − ICMS de entrada) × alíquota.
- **Hover em cada célula:**
  - **Item:** o que a linha é;
  - **Base:** de que linha ela vem;
  - **cada taxa:** o que é e de onde vem ("450 pagas ÷ 550 recebidas", "100% − 17% − 12% = 71%");
  - **Valor:** a conta com os números ("5,1118 × 17% ÷ 71% = 1,2240"). Nos subtotais é a soma desde o
    subtotal anterior ("10,0000 − 1,8182 = 8,1818"). Na CBS e no IBS mostra a conta exata e o
    arredondamento em 4 casas. Nas linhas zeradas, o motivo;
  - **% do preço:** "1,2240 ÷ 8,8173 (o preço de venda) = 13,88% do preço".
- **Expandir:**
  - as linhas com ▸ abrem o passo a passo: bonificação, créditos, verba % + fixa, margem, ICMS de
    saída, preço base, CBS e IBS;
  - o título de cada etapa abre ou fecha todos os passos dela.
  - A dica do preço base (07/12/2026, mais cedo) virou o passo a passo dele.
- **Teste:** `sp29` com 455 conferências: os subtotais fecham, a base de toda linha é um valor de
  cima, todo valor tem a conta no hover, base × taxas = valor.

### CBS e IBS por fora em 4 casas (07/12/2026)

O Gabriel: "Você está arredondando no CBS, 'A receita arredonda em 2 casas', mas vamos usar 4 casas".

- **A conta:** `calcularReforma` arredonda a CBS e o IBS por fora em **4 casas** (`CASAS_CBS_IBS`). Eram 2,
  como a Receita arredonda na nota. O preço novo continua em 6 casas.
- **Os números mudam** (pouco). No exemplo do Gabriel (CD Colgate, filial 7), a CBS passa de 0,02 para
  0,0228 e o IBS de 0,00 para 0,0025: o preço de venda sobe 0,0053. No caso base do `sp21`, CBS 1,16 → 1,1569,
  IBS 0,01 → 0,0103 e preço novo 12,907744 → 12,904944.
- **Telas:** o passo a passo e o hover da CBS e do IBS não falam mais do arredondamento da Receita. A
  dica das colunas CBS e IBS da grade diz "em 4 casas". O modo auditoria mostra as 4 casas (antes
  cortava em 3).
- **Testes:** `sp21` com os valores novos (159 conferências) e `sp29` conferindo as 4 casas.

### Confirmar também no rodapé do quadro (07/12/2026)

O Gabriel pediu o botão Confirmar no rodapé do quadro do produto. Quem lê a decomposição até o fim
termina no rodapé, e o Confirmar só existia no cabeçalho.

- **Produto do cadastro:** o rodapé fica [Cancelar] (até 28/12/2026, "Continuar simulando") [Confirmar] [🛒 Adicionar ao carrinho],
  da saída mais leve à mais forte. O Confirmar é **secundário** (contorno azul): o botão cheio continua
  sendo um só, o do carrinho.
- **Produto novo:** antes não tinha rodapé; agora tem [Cancelar] [Confirmar], com o Confirmar cheio
  (é a ação principal ali).
- O Confirmar do rodapé é o mesmo `type="submit"` do cabeçalho: mesma trava ("Corrija os campos
  marcados no quadro", escrita à esquerda) e o Enter num campo continua confirmando. O cabeçalho
  continua com Cancelar e Confirmar.
- O rodapé (`RodapeDoCarrinho`) virou `RodapeDoQuadro` e aparece nos dois modos.

### GROSS depois reforma em verde (07/12/2026)

**Desde 29/12/2026 a coluna se chama Preço sugerido sistema e fica na aba Preço** (ver "Preço sugerido na aba
Preço"). O verde e a classe `col-gross-reforma` continuam.

O Gabriel pediu destaque verde na coluna GROSS depois reforma, porque é o preço que o quadro do
produto calcula (o "Preço de venda" verde do fim da cascata).

- **Na grade:** a coluna tem fundo `--faixa-verde` e número em `--positive`. O cabeçalho é opaco (a
  mistura do verde sobre o `--surface-1`), porque ele é fixo e os números passariam por trás ao rolar.
  As células são transparentes, então a zebra, a linha editada e o realce do hover continuam aparecendo.
  Classe `col-gross-reforma` no `globals.css`.
- **No quadro:** na lista NET/GROSS ao lado da cascata, o "GROSS depois reforma" tem o mesmo verde.
- **Medido no navegador, nos dois temas:**
  - escuro: célula rgba(108, 239, 163, 0,13) com texto #34d399;
  - claro: rgba(0, 230, 96, 0,09) com texto #047857.
- **Revisto no mesmo dia: texto branco e negrito (Gabriel: "a fonte da coluna precisa ser branca e
  negrito").** O branco não lê sobre a faixa verde transparente (no tema claro ela é quase branca),
  então o fundo da coluna, cabeçalho e células, virou um verde escuro e opaco, um por tema:
  `--coluna-gross` = #065f46 no escuro e #047857 no claro. O texto é branco e em negrito (700).
  - **Contraste medido no navegador:** 7,68:1 no escuro e 5,48:1 no claro (o mínimo é 4,5).
  - **O aviso "Verba > custo"** dentro da coluna usa o `--warning` trocado por #fef3c7 (4,9:1 e 6,9:1),
    porque o âmbar dos temas não lê sobre o verde.
  - **O que se perdeu:** a zebra e a cor de linha editada não aparecem nesta coluna. O realce do hover
    continua aparecendo.
  - **No quadro:** o "GROSS depois reforma" continua com o verde claro de antes.
- **As linhas horizontais da coluna (Gabriel, 07/12/2026: "precisam de um destaque também").** O
  traço entre as linhas da grade é a borda da linha em `--border` (8% a 10%), que sumia sobre o verde
  escuro. Agora cada célula da coluna desenha o seu traço em branco a 35%, junto com o divisor da
  coluna. As linhas de alvo do arrastar continuam com o traço azul. Medido no navegador, nos dois
  temas.

### Impressão da grade (07/12/2026)

O Gabriel pediu para imprimir a grade, e não só o termo. Decisão dele: "no modo simulação temos que
ter um checkbox para impressão, no mesmo lugar do modo adicionar ao carrinho". Assim valem os dois
jeitos: a página da tela e as linhas escolhidas.
Spec: [2026-12-07-simulador-impressao-da-grade-design.md](../../superpowers/specs/2026-12-07-simulador-impressao-da-grade-design.md).
Plano: [2026-12-07-simulador-impressao-da-grade.md](../../superpowers/plans/2026-12-07-simulador-impressao-da-grade.md).

- **O que sai no papel:**
  - **Nada marcado:** sai a página da grade como está na tela, com as edições não salvas, as colunas
    escolhidas e os grupos encolhidos.
  - **Linhas marcadas:** saem só elas, de qualquer página, na ordem da grade (produtos novos
    primeiro), não na ordem em que foram marcadas.
- **Ctrl+P sem o botão:** sai sempre a página da tela. Para sair só com as marcadas, use o menu ou o
  botão do rodapé.
- **Onde fica:**
  - O menu **Exportar** (Imprimir e PDF) é o mesmo da DRE, na barra do resultado, nos dois modos.
    Ele diz antes o que vai sair: "Imprime as 12 linhas marcadas" ou "Imprime esta página (50 linhas)".
    O Excel não aparece: o `onExcel` ausente esconde o item, e na DRE nada muda.
  - **No modo Simulação,** a coluna do checkbox do carrinho vira "Marcar para imprimir". Toda linha
    pode ser marcada, inclusive os produtos novos.
  - O rodapé da impressão mostra "N linhas marcadas · Desmarcar · Imprimir marcadas".
  - **No modo Compra,** as marcadas são as do carrinho, e o menu imprime essas mesmas.
- **Uma seleção só (`lib/linhaMarcada.ts`):** a linha marcada guarda tudo o que precisa para se
  desenhar de novo: o produto, as edições, os campos da Reforma, as travas e as alíquotas da página
  onde foi vista.
  - O carrinho lê só o `pedido` dela (`pedidosDaSelecao`).
  - Por guardar as alíquotas, uma linha marcada na página 1 sai com a Reforma certa quando a
    impressão é feita na página 3.
  - Os números são os da última vez que a linha foi vista, como no carrinho.
  - A seleção fica na memória da tela: nada vai para o navegador. Trocar de modo zera a seleção.
  - As funções de `selecaoDoCarrinho.ts` ficaram genéricas, sem mudar o comportamento (sp39 igual).
- **Como as marcadas chegam ao papel:**
  - Por um instante, a mesma tabela troca as linhas da página pelas marcadas (`flushSync`), o diálogo
    abre e, ao fechar, ela volta.
  - Durante a impressão a tabela fica sem seleção, para nenhuma linha da folha reescrever a seleção.
  - Não abre nova aba: a aba nova não teria as edições não salvas sem passar pelo `localStorage`.
- **A folha:**
  - **Folha e fonte:** são calibradas pelo `useEscalaDeImpressao` da DRE (A4 ou A3 pela largura
    real da tabela).
  - **Cabeçalho, só no papel:** filial e região, cenário, fornecedores, filtros ligados, "Página X
    de Y" ou "N linhas marcadas", data, hora e usuário.
  - **Saem da folha:** o checkbox, o ↺/✕ da linha, os botões de colunas e o "+/−" dos grupos. Os
    campos de edição saem só com o valor.
- **GROSS depois reforma no papel:** texto preto em negrito, com borda verde dos lados, em vez do
  verde escuro com texto branco. Uma coluna inteira em verde escuro gasta tinta, e numa impressora sem
  cor o texto branco fica apagado.
- **Teste:** `sp41_impressao_da_grade.mjs`, com 27 conferências:
  - a ordem na folha;
  - o que entra em cada uso;
  - só os pedidos para o carrinho;
  - o texto do menu;
  - as duas correções da revisão.
- **Corrigido na revisão final (mesmo dia):**
  - **Colunas desalinhadas no papel.** A coluna do checkbox saía com `display: none`, mas os
    `colSpan` dos grupos continuavam contando com ela. Agora ela fica vazia e sem largura, na
    medição e no papel (medido no navegador: largura 0 e "Entrada" alinhado ao IPI).
  - **Ordem trocada ao mudar de página.** Enquanto a próxima página carrega, a grade mostra a
    anterior, e as linhas dela ganhavam o número da página nova. Duas correções:
    - a tabela recebe a página dos dados na tela;
    - a atualização mantém a posição de quando a linha foi marcada (`atualizarMarcada`).
  - **Cenário antigo nas marcadas.** Uma linha marcada antes de trocar de cenário saía com o cenário
    antigo, enquanto o cabeçalho da folha dizia o novo. Agora a folha usa o cenário, os parâmetros e o
    crédito do Simples de agora; da linha vêm só as alíquotas (`contextoNaFolha`).
  - **Check verde no modo Simulação.** O check "já está no carrinho" aparecia ao lado do checkbox de
    impressão. Agora ele só aparece no modo Compra.
- **Ficou para depois (pequeno, anotado na revisão):**
  - as marcadas continuam depois de um novo Consultar com outros filtros, como no carrinho;
  - linha marcada antes de as alíquotas chegarem sai com a Reforma "—";
  - a rolagem da grade não volta à posição depois de imprimir as marcadas;
  - o "Impresso em" do Ctrl+P traz a hora do último desenho da tela;
  - o Total de produto com várias filiais soma só as filiais marcadas;
  - o aviso e a gaveta do carrinho podem sair no Ctrl+P.
- **Falta conferir no navegador, logado:**
  - a troca pelas marcadas e a volta;
  - o cabeçalho da folha;
  - a folha escolhida.

  Sem login, só foi conferido que as regras de papel estão carregadas no CSS.

## Custo NET sem ST e ST de entrada (10/12/2026)

Etapa 1 da pré-compra. Spec `docs/superpowers/specs/2026-12-10-simulador-custo-net-e-st-entrada-design.md`,
plano `docs/superpowers/plans/2026-12-10-simulador-custo-net-e-st-entrada.md`.

**Decisões do gestor (10/12/2026, via Gabriel):**
- as alíquotas do ST de entrada vêm do `PCEST` da filial, da última entrada: `IVAULTENT`,
  `ALIQICMS1ULTENT` e `ALIQICMS2ULTENT`;
- o `VLULTPCOMPRA` já tem o ST dentro: "a 9815 parte do custo já com ST, por isso ela retira".

**A conta.** Ela fica num lugar só, `compraDaLinha` em `client-new-kpi/lib/stEntrada.ts`.

| | ST de entrada | NET | Custo da conta do preço |
|---|---|---|---|
| Não digitado (`C` = `VLULTPCOMPRA`) | `C × (1 + IVA) × int − C × ext` | `C − ST` | `C`, como antes |
| NET digitado (`N`) | `(N + IPI) × (1 + IVA) × int − N × ext` | `N` | `N + ST` |

Prova, sp49: o 65120 da F25 dá ST 1,223655, igual ao do gestor, e NET 3,197064.

**O que mudou:**
- **API:** a consulta traz `PERCIVA`, `PERCALIQINT` e `PERCALIQEXT` do `PCEST E` que já estava no
  FROM. No sp5 é a adaptação A13, e as três colunas entram também no `ROW_NUMBER` da `ConsultaPaginada`
  (sp15).
- **Grade, grupo Compra (9 colunas):**
  - "Custo de compra" passa a ser só leitura e mostra o custo com ST;
  - "NET (sem ST)" é o campo digitável;
  - "ST entrada" é só leitura.
  - Tudo depois da Compra andou 2 posições: `GRUPOS_DA_GRADE`, `GRUPOS_RECOLHIVEIS` e as faixas do
    `globals.css` (sp31, sp32).
  - Encolhido, o grupo fica com o custo, como a spec pede.
- **Quadro do produto:**
  - o campo do custo passa a ser "Custo NET (sem ST)";
  - ao lado dele aparecem, só leitura, "ST entrada" e "Custo c/ ST";
  - o ST editável passa a se chamar "ST saída".
- **Carrinho e termo:**
  - o item guarda `custoSemSt`, `vlStEntrada`, `percIva`, `percAliqInt` e `percAliqExt`, opcionais
    como o `icmsUnit`, então o item de antes soma 0;
  - os totais ganham `totalStEntrada`, e o `totalNfe` não muda;
  - no carrinho: "ST entrada (no custo)" e "+ ST saída";
  - no termo: as colunas "ST saída" e "ST entrada" por item, e os dois totais no resumo (sp34, sp35, sp49).

**Rulings da execução (o que o plano não previa ou dizia diferente):**
- *O campo digitável.* A coluna do custo era o próprio campo, e o plano pedia que ela mostrasse o
  custo com ST **e** recebesse o NET. Segui o desenho da spec: o custo é só leitura, e o NET é o
  campo. Encolhido, o grupo fica com o custo e o campo some, como a spec diz. Se o comprador digitar
  com o grupo encolhido, trocar o `fica` da Compra para 16.
- *O mesmo NET do SQL é a linha do SQL.* Com IPI, `N + ST(N)` não volta ao `C`, porque as duas
  contas da 9815 não se desfazem uma na outra. Sem esse ajuste, abrir o quadro e confirmar sem mexer
  mudaria o preço.
- *Simulação salva antes,* com `preco` e sem `precoNet`: na grade, o digitado continua sendo o
  custo com ST, com os mesmos preços. No quadro, o campo abre com o NET equivalente, e confirmar
  grava o NET. Com IPI o custo muda um pouco, pela mesma razão do item anterior.
- *`custoSemSt`, e não `custoNet`, no item:* `custoNet` já é o custo líquido da Reforma.
- *Os campos novos do item são opcionais,* e o `lerCarrinho` não os inventa: um item antigo abre
  igual e soma 0.
- *O ST de entrada no carrinho não soma no total a pagar,* porque já está no custo e, portanto, no
  bruto. O termo mudou de texto: "Total de ST de Saída/Entrada Estimada no Pedido".

**Revisão final (revisor novo, 10/12/2026), corrigida com teste no sp49 (RED → GREEN):**
- C1: o quadro quebrava enquanto o IPI estava sendo digitado ("6,", que vira NaN); agora vale o IPI
  do SQL até o campo ficar válido.
- C2: a linha "Total · N filiais" tinha 45 células, e não 47; ganhou as do NET e do ST entrada. O
  sp49 agora conta as células dela contra o catálogo.
- I1: numa simulação salva antes, o campo NET da grade mostrava o custo com ST. Agora mostra o NET
  equivalente (`textoDoNet`), como o quadro.
- I3: entrada no `DIVERGENCIAS.md`.

**Ficaram para depois:**
- (I2) com a Compra encolhida, o campo NET some. A spec diz "encolhido: só o custo", e a decisão é
  do Gabriel.
- (minor) um item antigo do carrinho mostra ST entrada 0,0000, e não "—".
- (minor) o placeholder do NET tem 4 casas e o NET do SQL tem 6: redigitar o que aparece simula a linha.
- (minor) `N + ST` não é arredondado quando o NET digitado tem mais de 6 casas.
- (minor) um NET do SQL negativo (com `(1 + IVA) × int − ext > 1`) trava o Confirmar do quadro.
- (minor) só com o IPI trocado e o mesmo NET do SQL, a linha fica no SQL; mudar o NET em 0,000001 faz
  o custo pular.

**Conferido pelo Gabriel no navegador (homologação, 10/12/2026, depois do merge da main):** 65120 F25
com custo com ST 4,4207, NET 3,1971 e ST entrada 1,2237. No carrinho, com 12 un., "ST entrada (no
custo)" R$ 14,68 (12 × 1,223655), 27,7% do bruto, e "+ ST saída" R$ 0,00. O total a pagar ficou
igual ao bruto.
- A conferir: a carga "Impostos na nota" não conta o ST de entrada, porque ele está "no custo". Se ele
  deve somar aos impostos na nota, é a mesma conversa do possível ST em dobro no `totalNfe`.

**Decisões do Gabriel depois da conferência (10/12/2026):**
- com a Compra encolhida, fica o custo, como está, "ao menos por enquanto";
- desde 30/12/2026 a Compra começa pelo **custo médio**, e depois vêm o custo de compra (com ST), o NET (sem ST) e o ST
  entrada (Gabriel: o custo com ST e o sem ST "logo após custo médio"). Só a ordem mudou: encolhida, continua ficando o
  custo de compra;
- a carga "Impostos na nota" continua sem o ST de entrada, como está;
- "quando o ST não é destacado, é importante o comprador visualizar o percentual dele assim mesmo,
  ele tem que saber de tudo". Por isso o **% do ST de entrada** (`percentualStEntrada`,
  `(1 + IVA) × int − ext`; 27,68% no 65120 F25) aparece:
  - na grade, embaixo do valor da coluna ST entrada;
  - no quadro, na nota do campo ST entrada;
  - no termo, na coluna ST entrada: "1,2237 (27,68%)".
  - na tabela do quadro do produto (pedido do Gabriel, 10/12/2026), como LINHA logo abaixo do
    "Custo de compra": na cascata, "ST entrada · 27,68% · já no custo de compra"; no modo auditoria,
    "ST entrada (no custo)" no grupo Entrada. É só informativa: já está dentro do custo, não soma
    de novo, e a cascata fecha igual.
  - Testes: sp49 (37/37), sp35 e sp29 (462, com o bloco 1a). Falta a conferência na tela.
  - No carrinho, o % do ST entrada passou a ter duas casas (Gabriel, 10/12/2026): 27,68%, e não
    27,7%. Os outros % do carrinho continuam com uma casa (regra de 04/12/2026). Como o % é sobre o
    total bruto, só bate com a alíquota quando não há IPI.

**Falta (o resto):**
- a conferência no navegador, logado, depois de reiniciar a API: o 65120 F25 mostra custo
  4,4207, NET 3,1971 e ST entrada 1,2237, nos dois temas;
- a resposta da API para o 65120 F25: `percIva 58.72`, `percAliqInt 25`, `percAliqExt 12`;
- ~~a entrada no `DIVERGENCIAS.md`~~: feita, divergência 1 de [DIVERGENCIAS.md](DIVERGENCIAS.md);
- a conta do ST na API, na gravação (etapa 2).

## Gravar o pré-pedido (etapa 2, 11/12/2026)

Spec `docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md`, plano
`docs/superpowers/plans/2026-12-11-simulador-gravar-pre-pedido.md`.

**Correção D19, o IPI do NET digitado (Task 1).** Com o NET digitado, o IPI da linha passa a ser
calculado sobre o NET, e não mais sobre NET + ST. A 9815 faz assim: na sp50, bloco 6, os 12 itens
deram 5,0000% sobre o `PRNET`. Sem NET digitado, nada muda: o IPI continua sobre o custo com ST,
como a 9815 (sp48; sp50 7b).
- **O que muda na tela:** o IPI e o preço de venda do item com NET digitado **e** IPI.
- **Onde:** `calcular(…, baseIpi)` e `linhaCalculada(p, ajuste)` em `simuladorPreco.ts`, usadas
  pela grade, pelo carrinho e pelo quadro.
- **Teste:** sp49, 42/42.
- **Na Reforma também (11/12/2026):** a base de entrada (V) passou de `N × (1 + IPI% + frete%)` para
  `N × (1 + frete%) + IPI`, em que o IPI é `N × IPI%` (igual a antes) ou, com o NET digitado, o NET × IPI%,
  rateado como o preço médio. Exemplo (sp21): NET 8, custo com ST 10, IPI 5% → V = 9,2, e não 9,3. A
  memória de cálculo e a cascata mostram o mesmo IPI (`ResultadoReforma.ipi`); com o NET digitado, a
  linha do IPI diz "5% do NET digitado" em vez da conta base × taxa, porque o NET não é linha da cascata.
  Testes: sp21 (163) e sp29 (595).

**O botão "Emitir pedido" passou a se chamar "Emitir termo"** (Gabriel, 11/12/2026). Ele só monta
o termo com o que está no carrinho e não grava nada; o nome antigo se confundia com o "Gravar
pré-pedido". O quadro do pré-pedido avisa que, depois de gravar, os itens e os termos do
fornecedor saem do carrinho (D14): quem precisa do termo emite antes.

**Conferência do gravado e documentação (Task 8).** O primeiro pré-pedido da web é o **44266**
(homologação, 11/12/2026), conferido pela sp53: cabeçalho, `OBS4`, item, `TIPOCALCST 'N'`,
`QT_SUGERIDA` nula e a conta batem com a spec. O mesmo produto (66633 F7) na 9815 (44229, 44101)
tem ST 1,084772, e a web 0.
- **Os dois STs (gestor, via Gabriel, 11/12/2026):** **entrada** = a fórmula do gestor com o `PCEST`
  (`IVAULTENT`, `ALIQICMS1ULTENT`, `ALIQICMS2ULTENT`); **saída** = `PCTABPR.VLST`, pronto. A 9815
  usa a fórmula de entrada com os percentuais da figura de saída (`PCTABPR.CODST → PCTRIBUT`), um
  terceiro número. **Na gravação vale o ST de entrada** ("faça conforme o gestor informou"): o
  `VLST` e os percentuais do item vêm do `PCEST`. O `PCTABPR.VLST` não vai para o pré-pedido.
- **Registrado:** [DIVERGENCIAS.md](DIVERGENCIAS.md) 1 (com a gravação e o 66633) e 2 a 7 (da spec,
  seção 9); [SCHEMA_BANCO.md](SCHEMA_BANCO.md), os dois endpoints novos e a situação da pré-compra.
- **Revisão final do código (11/12/2026):** banco ocupado (3ª `ORA-00001` ou tempo limite) responde 409
  "Nada foi gravado; tente de novo", em vez de "Erro interno" ou "Reduza o período"; sem resposta da API, o
  quadro diz que não dá para saber se gravou e manda conferir na 9815; trava síncrona contra o clique
  duplo; o Rollback que falha não esconde mais o erro original (sp51, sp54).

## Lista de pré-pedidos e exportar para o WinThor (etapa 3, 11/12/2026)

Spec `docs/superpowers/specs/2026-12-11-simulador-exportar-pre-pedido-design.md`, plano
`docs/superpowers/plans/2026-12-11-simulador-exportar-pre-pedido.md`.

- **Página nova `/simulador-preco/pre-pedidos`** (link "Pré-pedidos" no topo do simulador e "Ver na
  lista de pré-pedidos" no aviso de gravado do carrinho). Filtros de período e número na URL (D14,
  D18); a lista é a consulta da 9815, 50 por página; os itens do selecionado com as colunas da grade
  que o pré-pedido grava (D19): Custo de compra, NET (sem ST), ST entrada com o %, Qtd. negociada,
  IPI e o total, com subtotal por filial.
- **Exportar para o WinThor:** só o Liberado, com uma confirmação (sem chave por base desde 14/12/2026). Grava a `PCSUGESTAOCOMPRAC/I` com os `INSERT` da 9815 e marca `'E'`, numa transação,
  sem `DELETE`. Já tem sugestão: não exporta e avisa (D17). Produto sem cadastro ou item repetido na
  mesma filial e preço: 400 com o motivo, nada exportado. Banco ocupado: 409, tente de novo.
- **Conferido na tela (homologação, 11/12/2026):** a lista de 01 a 11/12, os itens do 44266, os dois
  temas e o número fora do período (que agora não abre itens de um pré-pedido fora da lista).
- **Exportação de teste (homologação, 14/12/2026):** o 44266 virou a sugestão 42651 (filial 7, 66633,
  100 un, 7,125056), com quem lançou e a data do lançamento, como a 9815; o cabeçalho foi a `E` com o
  Gabriel e a hora. A lista da web bate com a consulta da 9815 (sp59). O pedido foi importado no WinThor.
- **Quem cancela o exportado é a 275** (Gabriel, 14/12/2026; SCHEMA_BANCO, dúvida 11): a confirmação da
  exportação dizia 220 e foi corrigida, com guarda no sp58. O "Confira na 220" do aviso de sugestão já
  existente continua, porque ali é conferir a sugestão, não cancelar.
- **Registrado:** [DIVERGENCIAS.md](DIVERGENCIAS.md) 8 a 11; [SCHEMA_BANCO.md](SCHEMA_BANCO.md), os
  três endpoints. Testes: sp56 (SQL, rodada), sp57 (24), sp58 (119), sp59 (SQL, depois da exportação de
  teste).

## Alterar e cancelar o pré-pedido (etapa 4, 14/12/2026)

Spec `docs/superpowers/specs/2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md`, plano
`docs/superpowers/plans/2026-12-14-simulador-alterar-cancelar-pre-pedido.md`.

- **Cancelar pré-pedido** (vermelho, na página de pré-pedidos): Liberado ou Exportado, com motivo
  obrigatório de até 200 caracteres. Depois, o aviso da 9815: "Pré pedido N cancelado com sucesso.
  LEMBRE-SE DE CANCELAR NO WINTHOR". No exportado, o quadro lembra que o pedido se cancela na 275.
- **Alterar** (só o Liberado): abre o simulador em `?alterar=N`, no modo Compra, com o fornecedor
  travado, as filiais do pré-pedido e as quantidades gravadas na grade e num carrinho próprio, só em
  memória. A simulação salva não é carregada e o "Salvar simulação" fica desligado; o carrinho normal
  não muda. O botão do carrinho diz "Gravar alteração do N", e o quadro vem com o plano e as
  observações do pré-pedido. Gravar põe o novo e troca o antigo para `'D'` na mesma transação.
- **O preço negociado volta (29/12/2026):** o NET que o comprador digitou abre digitado na grade e no
  carrinho; o que veio do sistema é o de hoje. Uma faixa mostra cada preço diferente do de hoje e qual
  ficou. A regra é `origemDoPreco` (lib/alteracaoDoPrePedido.ts); teste sp61, bloco 10. Verba,
  bonificação, cenário e região ainda abrem no padrão, até a etapa B da spec de 29/12/2026.
- **Sair sem gravar:** [Desistir] vermelho com confirmação; um link interno com alteração não gravada
  abre "Continuar editando" (azul) / "Sair mesmo assim" (vermelho); fechar a aba ou F5 mostra o aviso do
  navegador. Produto do pré-pedido que não voltou na consulta aparece numa faixa, com o motivo.
- **Não altera** o exportado ("edite na 220"), nem pré-pedido com item em filial fora do acesso, com
  bonificação, frete ou despesas da 9815, ou com produto repetido: o botão fica desligado com o motivo.
- **Registrado:** [DIVERGENCIAS.md](DIVERGENCIAS.md) 12 a 15; [SCHEMA_BANCO.md](SCHEMA_BANCO.md), os três
  endpoints. Testes: sp60 (SQL, antes), sp61 (46), sp62 (98), sp63 (SQL, depois do teste em homologação).
- **Conferida em homologação em 14/12/2026** (sp63, RESULTADOS): gravar 44269, alterar para 44270 (o
  44269 vira 'D'), cancelar o Liberado 44270 e o Exportado 44264 — as colunas do cancelamento iguais às
  da 9815 (44265), a exportação intacta. Na tela: o aviso de sair, o Desistir, o simulador voltando vazio
  e em Compra, os botões da lista com os motivos, o tema claro da lista. **Em aberto:** o F5 no meio da
  alteração (o painel do app não mostra o aviso do navegador; conferir num navegador comum). Conferidos na
  tela em 14/12/2026, sem gravar (o Liberado 44262 da 9815 aberto em alteração e largado sem Salvar): o
  aviso de sair com uma qtd. digitada só na grade aparece; desfeita a qtd., sai sem aviso; a faixa da
  alteração no tema claro, legível. **F5 no Chrome (15/12/2026):** só recarregava. A página pedia o
  aviso (preventDefault com returnValue vazio), mas o Chrome do Gabriel só abre a janela com um texto
  não vazio. Os dois avisos do simulador (alteração e simulação não salva) passaram a usar
  `pedirAvisoDeSaida` (lib/avisoDeSaida.ts), que faz os dois jeitos; sp61 bloco 9. Conferido pelo Gabriel no
  Chrome em 15/12/2026: o F5 com qtd. digitada na grade abre "Recarregar site?". Os blocos 3 e 4 da sp60 rodaram em 14/12/2026: dos 15.877 Liberados, só
  69 (0,43%) ficariam impedidos de alterar, e o SQL dos impedimentos confere no 44266.

## Alíquotas de CBS e IBS na grade, e só em Parâmetros (14/12/2026)

Pedido do Gabriel: "na GRID precisa aparecer como coluna a alíquota do CBS e IBS também. E no Modal de
edição do produto eles não podem ser alterados, somente podem ser alterados no botão de parâmetros no
Header".

- **Duas colunas novas na Reforma:** **CBS %** antes da CBS (R$) e **IBS %** antes do IBS (R$). Mostram a
  alíquota **efetiva** da linha, a mesma do cálculo: a nominal do cenário × (1 − redução da calculadora
  da Receita para o NCM e a classificação). No IBS, estadual + municipal; a dica da célula mostra as
  duas partes. As colunas mudam junto com o cenário e com os Parâmetros (ex.: 2026 → 0,90% e 0,10%;
  2033 Pleno → 8,80% e 17,70%). A Reforma passou de 7 para 9 colunas (posições 41–49; a grade tem 48
  colunas depois da do produto). Encolhida, fica o GROSS depois reforma, agora na posição 47. Entram no
  painel de colunas e na linha de total. A impressão imprime a mesma tabela (sem posição fixa no
  código), mas não foi conferida no papel.
- **O quadro do produto não altera CBS nem IBS.** A "% CBS" do produto do cadastro (a do SQL, que só vale
  para o preço atual) ficou **só leitura**, com a nota "altere em Parâmetros", fora do Tab, com o fundo
  transparente e a borda tracejada nos dois temas. O quadro nunca teve campo de IBS. No produto novo
  (sem cadastro), o campo continua digitável, porque não há SQL para ler.
- **Uma % CBS digitada antes**, numa simulação salva, é **ignorada**: vale a do SQL
  (`percentuaisEfetivos`). Os outros percentuais digitados continuam valendo.
- **Testes:** sp64 (12), sp31 e sp32 (as posições novas), sp49 (linha de total = 48 + 1).

## ICMS sobre a CBS — lei MG (17/12/2026)

A diretoria decidiu em 17/12/2026 que o preço novo segue **a lei**. Em MG, a partir de 2027, a CBS
entra na base do ICMS e do ICMS-ST (Consulta SEF/MG nº 020/2026). A conta de antes fica atrás de
uma flag, para o dia em que isso cair: o PLP nº 16/2025 ou uma decisão judicial (memorial de
fundamentação, item 7.4). Spec: [2026-12-17-simulador-icms-sobre-cbs](../../superpowers/specs/2026-12-17-simulador-icms-sobre-cbs-design.md).

**As decisões:**
- **D1:** uma caixinha nos filtros, logo abaixo do cenário: "ICMS sobre a CBS (lei MG)".
- **D2:** a caixinha vem marcada toda vez que a tela abre. Como o cenário escolhido, ela não fica
  guardada: nem no banco, nem no navegador.
- **D3:** com a flag, a margem é a do **modo 2** do memorial: exata em % do valor do produto na
  nota (vProd).
- **D4:** a flag só vale no 2027, no 2029 e no Personalizado, e só com fator ICMS/ST > 0. No 2026
  e no 2033 a caixinha fica desabilitada (`icmsSobreCbsVale`).
- **D5:** o IBS não entra na base do ICMS (Flag_IBS = 0).
- **D6:** com a flag desligada, o preço novo sai idêntico ao de antes. A conta é a mesma com
  Φ = 0, e o sp21 passa sem mudança.

**A conta** (`calcularReforma`, só a saída muda):
- T = ICMS saída × fator + (PIS + COFINS) × ativo; M = margem.
- Φ = a CBS efetiva quando a flag vale e o CST tributa a saída. Sem CBS na nota (CST 400, 410…),
  Φ = 0. **Decisão do Gabriel, 17/12/2026:** a SEF/MG (Consulta nº 020/2026) põe a CBS na base porque
  ela passa a ser cobrada do adquirente; com CST 400 ou 410 não há cobrança nem destaque, então não há
  o que somar, e nenhuma norma manda usar uma alíquota cheia fictícia. Não há norma escrita para o caso
  isento ou imune (a NT 2025.002 v1.61 é o leiaute da NF-e e não trata da base do ICMS). A tela explica
  isso no hover da base do ICMS e do ST (`dicaSemCbsNaBase`).
- D = 1 − (M ÷ (1 − T)) × (1 + T × Φ). Com D ≤ 0, não há preço (motivo "índice").
- AK = AD ÷ D. CBS e IBS = AK × alíquota efetiva, em 4 casas.
- Base do ICMS = AK × (1 + Φ) ÷ (1 − T). O ICMS e o PIS/COFINS de saída incidem sobre ela.
- Valor do produto (vProd) = AK + ICMS + PIS/COFINS. No resultado, é o `precoBase`.
- ST = ST da linha × fator × (1 + Φ).
- **Preço novo = vProd + CBS + IBS + ST**, em 6 casas.
- O quadro e a cascata mostram a margem base e o ajuste SEF/MG separados, como os subitens do
  memorial.

**O caso 64595 do memorial** (sp71): com AD = 13,548751, M = 21,5%, ICMS = 12%, CBS = 10,4%,
IBS = 0,1% e ST = 4,895854, dá:
- AK = 18,0018;
- vProd = 20,7119;
- ST = 5,4050;
- preço = 28,0071;
- margem sobre o vProd = 21,50%.

Sem a flag, a mesma entrada dá AK = 17,9292 e vProd = 20,3741, que é a conta de antes.

**No papel e no carrinho:** o item do carrinho guarda se a conta usou a flag
(`cenario.icmsSobreCbs`).
- **Termos:** itens com e sem a flag caem em termos separados. A chave do termo ganha
  `|icms-cbs`, e os termos de antes mantêm a chave.
- **Impressão:** o termo e o relatório dizem "Com ICMS sobre a CBS (lei MG)" ou "Sem ICMS sobre a
  CBS".

Este preço não entra no `DIVERGENCIAS.md`: a 9815 não tem o preço da Reforma.

## Sem o "Salvar simulação" (17/12/2026)

Spec `docs/superpowers/specs/2026-12-17-simulador-sem-salvar-simulacao-design.md`. Com o pré-pedido
gravado no banco e o carrinho guardando o próprio preço, verba e custo de cada item, o botão de
salvar a simulação no navegador ficou sem uso (Gabriel). Ele saiu, e com ele o último dado da
simulação no navegador, como o Dev pediu.

- **Onde vivem as edições.** As edições da grade, os totais da negociação e os produtos novos ficam
  num rascunho, só na memória da aba. O F5 perde tudo, e o navegador pergunta antes. Em PL/SQL: uma
  tabela temporária que nunca recebe o MERGE.
- **Para guardar.** O comprador passa ao modo Compra e põe os itens no carrinho. Os produtos novos não
  entram no carrinho (não têm código) e somem no F5 (Gabriel).
- **Na tela.** No lugar do botão, o aviso "N edições na simulação", com a explicação no `title`. O
  "Limpar simulações" do "⋯" virou **"Descartar edições"**: os mesmos dois quadradinhos e a mesma
  confirmação, só sobre o rascunho da aba.
- **O que estava salvo.** Ao abrir, a tela apaga as chaves `epoca:simulador-preco:v1:*` de todas
  as bases e matrículas (`apagarSimulacoesAntigas`). O carrinho (`…:carrinho:v1:…`) e a ordem do
  DRE têm outro prefixo e ficam.
- **Código que saiu.** O `hooks/useSimulacaoGuardada.ts`, `salvarRascunhos`, `juntarChavesAntigas`,
  `limparSimulacao`, `contarPendenciasDeNovos` e a `chaveDaSimulacao`. O `ajustesNaTela` e o
  `ajustesDasConsultas` leem só o rascunho.
- **Testes.** O `sp13_rascunho_sem_salvar.mjs` substitui o `sp13_salvar_e_limpar.mjs`: a lógica do
  rascunho, a limpeza das chaves (com um armazenamento de mentira, incluindo o bloqueado) e uma
  guarda de código para o Salvar não voltar. O `sp18` ficou só com a chave da consulta, e o `sp28` e
  o `sp61` foram ajustados.
- **O que ficou para trás.** As seções anteriores que falam do "Salvar simulação", da "simulação
  salva" e do "Limpar simulações" são o histórico.

## Imprimir o pré-pedido pela consulta (17/12/2026)

Na consulta de pré-pedidos, o cabeçalho do pré-pedido selecionado ganhou o "Imprimir ▾"
(spec `2026-12-17-simulador-imprimir-pre-pedido-design.md`). "Pré-pedido" abre numa aba nova a folha
no desenho da 9815: cabeçalho com Nro, Fornecedor, Comprador, Prazo e TOTAL; blocos por fornecedor e
filial com as colunas dela; TOTAL DA FIL, TOTAL FINAL, observações e o quadro de agendamento. A folha
imprime sozinha, em A4 deitada, sempre preto no branco no papel. Os dados vêm da rota só de leitura
`GET /api/simulador-preco/pre-pedidos/{n}/impressao`. As contas ficam em `lib/impressaoDoPrePedido.ts`
e são conferidas pela sp73 com a foto do 44272. A diferença do prazo por filial está na entrada 18 do
`DIVERGENCIAS.md`. Desde 30/12/2026, a bonificação e a verba vêm do termo gravado, no lugar de Din e Merc (entrada 29), e
"Termo de negociação" imprime esse termo (entrada 28); sem termo gravado, fica desligado.

## O pré-pedido em Excel (30/12/2026)

[Spec](../../superpowers/specs/2026-12-30-simulador-exportar-excel-design.md). Na consulta de pré-pedidos, "Imprimir ▾ ›
Planilha Excel" baixa o pré-pedido selecionado, pelo mesmo `lib/excel.ts` do DRE:

- **Aba "Itens":** uma linha por produto e filial. O `CODPROD` sai como "Código interno", em número, para o PROCV. Sem linha de
  total: um filtro ou uma tabela dinâmica a somaria em dobro.
- **Os códigos do fornecedor**, que não conhece o nosso: "Código de fábrica" (`CODFAB`) e "Código de barras" (`CODAUXILIAR`, só
  com 8 a 14 dígitos). Conferidos na sp114.
- **Aba "Pré-pedido":** o cabeçalho e os totais por filial.

As contas são as da folha impressa (`folhaDoPrePedido`), com a bonificação e a verba do termo gravado. Sem termo, essas
colunas saem vazias e a segunda aba diz o motivo; se a leitura do termo falhar, o arquivo não é gerado. **Sem margem e sem
preço de venda:** o arquivo pode ir para o fornecedor. A Qt unid. cx sai vazia sem cadastro, e não 1 como na grade.
Fica em `lib/exportarPrePedido.ts`, conferido pela sp115. A grade em Excel foi adiada.

## Voltar das telas de impressão (22/12/2026)

[Spec](../../superpowers/specs/2026-12-22-simulador-voltar-da-impressao-design.md). O termo, o pré-pedido e a tabela
gabarito abrem numa aba nova. As três têm a mesma barra (`BarraDaImpressao.tsx`), com um "Voltar" à esquerda:

- **O clique fecha a aba**, e o navegador mostra a de origem como ela estava: consulta, filtros e carrinho aberto.
- **Antes, a tela pergunta** se o simulador ou a lista de pré-pedidos está aberto em outra aba (`lib/abaDeOrigem.ts`, um
  `BroadcastChannel`). Sem resposta, ou se o navegador não deixar fechar, a própria aba vai para a tela de origem.
  Senão, quem já tivesse fechado a simulação fecharia o navegador ao voltar.
- **Cada aba tem o seu título** ("Pré-pedido 44264"), que também é o nome sugerido do PDF. Ele é reaplicado, porque o
  Next escreve o dele depois.

Tela de impressão nova: usar a `BarraDaImpressao`. Tela nova que abra uma impressão: responder com
`useEffect(responderOutrasAbas, [])`. Teste: `sp96_voltar_da_impressao.mjs`.

## Trava na redução da margem (22/12/2026)

[Spec](../../superpowers/specs/2026-12-22-simulador-trava-da-margem-design.md). O comprador só usa uma margem **menor
que a da `PCTABPR`** (do produto, na região da linha) se tiver o **item 17 da rotina 201**, "gravar com margem
reduzida". Igual ou maior, qualquer um usa.

- **No quadro do produto**, o único lugar onde a margem se altera: abaixo do mínimo, o campo fica em erro, a conta
  não sai e Confirmar e Adicionar ao carrinho ficam desligados. O ↺ devolve a margem da tabela. Com a permissão,
  nada muda. O produto novo fica fora: não tem tabela de preço nem vai ao pré-pedido.
- **Ao gravar o pré-pedido**, a API confere de novo: o item leva a margem e a região, e a API lê a `PCTABPR` de
  hoje. Abaixo, responde 403 dizendo produto, filial, margem e mínimo, e nada é gravado. Pega o carrinho guardado
  no navegador e a tabela que subiu depois. Item de antes desta data não tem a margem: sem a permissão, a API pede
  para adicioná-lo de novo.
- **A região não é escolhida por quem chama:** passa pela mesma regra da consulta (o vínculo do comprador, ou outra
  ativa do cadastro dele).
- **Margem zero na tabela:** o mínimo é zero, e só a negativa é recusada.
- **O que não pega:** uma chamada montada à mão que minta a margem. Ela não é gravada no pré-pedido, então não há
  com o que comparar.

Código: `lib/travaDaMargem.ts`, `PrePedidoService.ConferirMargensAsync`, `PermissoesDoWinthor.cs`. Testes: `sp94`
(tela e API), `sp34` e `sp51` (o item e o envio), `tb4` (login).

## Qt unid. cx na grade (23/12/2026)

O grupo Compra tem a coluna **Qt unid. cx**, antes da Qtd. negociada (Gabriel, 23/12/2026): as unidades por caixa do
cadastro do produto (`PCPRODUT.QTUNITCX`). **É fixa, só leitura** (Gabriel, 30/12/2026): de 28 a 30/12/2026 dava para trocá-la na
tela. Se a caixa mudou, quem muda é o cadastro.

- **Por que ali:** a Qtd. negociada e a bonificada são digitadas em **unidades**, e a coluna mostra quantas
  fecham uma caixa. Desde 28/12/2026, a quantidade negociada tem de fechar essa caixa.
- **É o "Cx" do Relatório Pré-Compra:** mesma coluna, mesma regra (vazio no cadastro conta 1, como a 9815).
- **Na linha Total** fica vazia: é do cadastro, igual em todas as filiais. Produto novo: "—".
- **O SQL:** entra só na `ConsultaPaginada`, pela junção com a `PCPRODUT` que já trazia o fornecedor. A
  `Consulta` conferida contra a v3 (sp5) não muda, e não há bind novo.

Tudo depois da coluna andou uma posição (`lib/colunasDaGrade.ts`, `lib/gruposRecolhiveis.ts` e as faixas de cor do
`globals.css`). Teste: `sp97`, que confere as três juntas.

## Palete na grade (28/12/2026)

Depois da Qt unid. cx, o grupo Compra tem três colunas só leitura (Gabriel, 28/12/2026), do cadastro do produto **na
filial** (`PCPRODFILIAL`): **Cx por palete** (`QTTOTPAL`), **Lastro** (`LASTROPAL`, caixas por camada) e **Altura**
(`ALTURAPAL`, camadas).

- **São os mesmos números da 9815 e do Relatório Pré-Compra** (Palet, Las e Alt). Nos quatro tracers da 9815, os três saem
  da `PCPRODFILIAL` e a Qt unid. cx, da `PCPRODUT`.
- **Cx por palete = lastro × altura.** Medido na homologação em 28/12/2026 (fornecedores 234 e 1): bate em 1.740 de 1.742
  linhas. A grade mostra o que está no cadastro, sem refazer a conta.
- **Mudam por filial:** no fornecedor 234, em 116 dos 147 produtos. Por isso a linha Total fica vazia.
- **Sem cadastro, "—"**, igual ao produto novo. Só a conversão em camadas e paletes usa os três (ver
  [Camadas e paletes negociados](#camadas-e-paletes-negociados-28122026)).
- **O SQL:** pela junção com a `PCPRODFILIAL` que já trazia o fora de linha. A `Consulta` (sp5) não muda, e não há bind novo.
- **Conferido na homologação em 28/12/2026:** as 1.896 linhas dos fornecedores 234 e 1 iguais às do relatório, e a página
  continua em cerca de 1 s.

Tudo depois delas andou três posições. Teste: `sp104`.

## Caixas negociadas (28/12/2026)

A compra é negociada em caixa fechada: com caixa de 24, a quantidade é 24 ou 48, nunca 25 (Gabriel, 28/12/2026; spec
`docs/superpowers/specs/2026-12-28-simulador-caixas-negociadas-design.md`, C1 a C19).

- **Coluna Caixas negociadas**, à esquerda da Qtd. negociada. Digitar um lado preenche o outro. O que se guarda é sempre a
  quantidade em **unidades** (`reforma.qtdComprada`), como a 9815; as caixas são calculadas.
- **Não fecha, não grava:** campo vermelho e "24 ou 48" embaixo. Ao sair, volta o valor de quando a pessoa entrou.
- **A caixa é sempre a do cadastro** (Gabriel, 30/12/2026: "deixe o QTUNITCX como fixo"). A troca na tela, de 28/12/2026, saiu.
- **Pré-pedido reaberto com quantidade que não fecha** (da 9815, ou gravado antes de o cadastro mudar): volta ao carrinho como
  foi gravado, com o aviso em âmbar na grade. Nada é arredondado sozinho.
- **O quadro do produto (F2)** segue a mesma regra e mostra "2 cx de 24" embaixo da quantidade. A bonificada é livre.
- **Não mudam:** preço, verba, totais, carrinho, termo, pré-pedido, papel e API. Todos usam as unidades.

Código: `lib/caixasNegociadas.ts` (a regra), `CelulasDaCaixa.tsx` (os campos), `motivoParaNaoEntrar` (a trava do carrinho).
A coluna é a 28; tudo depois dela andou uma posição. Teste: `sp105`. Difere da 9815:
[DIVERGENCIAS.md, nº 25](DIVERGENCIAS.md).

## Camadas e paletes negociados (28/12/2026)

Depois das Caixas negociadas, duas colunas: **Camadas negociadas** e **Paletes negociados** (Gabriel, 28/12/2026; spec
`docs/superpowers/specs/2026-12-28-simulador-camadas-e-paletes-design.md`, P1 a P14). É o modelo da planilha de pedidos da P&G,
"digite em um campo": caixas, camadas ou paletes. A unidade é a quarta forma.

> **EM REVISÃO: o QTTOTPAL.** Ele é, "normalmente", a quantidade de caixas por palete (Gabriel, 28/12/2026). A conta dos paletes já o
> usa, mas falta confirmar se vale para todos os produtos. Na tela, "em revisão" aparece embaixo de Cx por palete e de Paletes
> negociados, e fica em âmbar a linha em que ele difere de lastro × altura: 1 na P&G e 2 em 1.742 nos fornecedores 234 e 1
> (homologação, 28/12/2026).
>
> | Produto | Lastro | Altura | Lastro × altura | QTTOTPAL |
> |---|---|---|---|---|
> | 60432 F7 | 58 | 5 | 290 | 464 (58 × 8) |
> | 29831 F25 | 28 | 8 | 224 | 112 (28 × 4) |
> | 65662 F25 | 15 | 3 | 45 | 33 (11 × 3) |
>
> Nas três, o QTTOTPAL ainda parece contar caixas, e o lastro ou a altura é que pode estar desatualizado. É hipótese, a confirmar.

- **"un epc" embaixo da Qtd. negociada**, em minúsculo, na grade e nos itens do pré-pedido (Gabriel, 29/12/2026). O nome e a conta
  são os mesmos.
- **As palavras:** altura é a quantidade de camadas; lastro é a quantidade de caixas em cada camada. O cabeçalho mostra as duas.

- **Digitar em qualquer campo preenche os outros.** O que se guarda continua sendo só a quantidade em unidades:
  - camadas × Lastro × Qt unid. cx;
  - paletes × Cx por palete × Qt unid. cx. Sem o Cx por palete no cadastro, vale lastro × altura.
- **Igual à planilha:** 5 paletes do 54815 são 6.240 unidades, 260 caixas e 20 camadas.
- **Aceita fração que dê caixa inteira:** 1,5 palete de 52 são 78 caixas. Se não dá, campo vermelho, e nada é gravado.
- **Camada ou palete incompleto é permitido**, como na planilha. O campo mostra o quebrado: 10 caixas são 0,77 camada.
- **O tamanho da camada e do palete é o da filial**, só leitura. Sem ele, "—" e o motivo na dica. A linha Total fica vazia.
- **A planilha da P&G usa o palete da Época para as duas empresas.** Medido em 28/12/2026 na homologação: na F7, 617 de 622 linhas têm
  a mesma embalagem da planilha; na F34, só 209 de 626. Na F34, a mesma quantidade de paletes pode dar outro total de unidades.
- **Não mudam:** quadro do produto (F2), carrinho, termo, pré-pedido, papel, API e banco.

As colunas são a 29 e a 30, e tudo depois delas andou duas posições: Entrada 37–42, Custo 43–46, Saída 47–52, Preço 53–56, Reforma
57–65. Teste: `sp109`. No painel de escolher colunas, a Compra passou a ocupar duas colunas na tela larga, e o painel fica sempre
inteiro na tela: antes ele abria sob o botão, e o fim podia sair da janela.

## Sair do quadro sem perder a edição (28/12/2026)

O "Continuar simulando" do rodapé fechava o quadro **descartando** o que foi digitado. O quadro mostrava o valor certo, e a
grade ficava com o antigo. É a causa provável do caso do 65118 F7 (1000 caixas + 10 bonificadas) na testes-ian; pelo Confirmar
e pelo Adicionar ao carrinho, quadro e grade batem. Aprovado pelo Gabriel em 28/12/2026:

- **O botão se chama "Cancelar"**, como no cabeçalho e no produto novo.
- **Sair com edição pergunta antes:** "Descartar as edições deste quadro?", com [Voltar] e [Descartar]. Vale para os dois
  Cancelar, o ✕ e o Esc, no produto do cadastro e no novo. O foco começa no Voltar: um Enter sem querer não descarta.
- **Edição é a diferença para o que estava ao abrir o quadro**, e não para o SQL. Abrir e fechar sem mexer não pergunta, nem
  ligar o Modo auditoria. "Desfazer alterações deste produto" é edição: só vale no Confirmar.
- **O Esc é tratado na tecla** (`onKeyDown`), e não só no `cancel` do `<dialog>`: no segundo Esc seguido o Chrome fecha sem
  deixar impedir. Ele para no quadro, senão o mesmo Esc também sairia da tela cheia.

Código: `ConfirmarDescarte.tsx` e `tentarFechar` no `QuadroSimulacao.tsx`. **Campo novo no quadro tem de entrar no
`rascunho`**, e a `sp106` confere.

## Impostos da grade iguais aos do quadro (28/12/2026)

Os grupos **Entrada, Custo e Saída** da grade mostram as parcelas do quadro do produto (Gabriel, 28/12/2026: "Igual ao quadro";
spec [2026-12-28-simulador-impostos-iguais-ao-quadro-design.md](../../superpowers/specs/2026-12-28-simulador-impostos-iguais-ao-quadro-design.md)).
**Substitui a regra de 27/11/2026** "as colunas de hoje não mudam" para estes três grupos. Difere do SQL original:
[DIVERGENCIAS.md, nº 26](DIVERGENCIAS.md).

- **Uma conta só:** `lib/impostosDaLinha.ts` abre o resultado do `calcularReforma` em parcelas, e **a grade e o quadro leem dele**.
  Não escreva uma parcela destas dentro de componente: foi assim que as duas telas divergiram.
- **As somas:** preço médio + IPI + frete − ICMS − PIS − COFINS = Totalizador da Entrada; menos CBS, IBS e verba = Totalizador do
  Custo; mais margem, ICMS, PIS e COFINS = CMV. Com a verba maior que o custo, o Custo fica no piso de R$ 0,01 e não fecha.
- **Custo tem 4 colunas:** CBS, IBS, Verba e Totalizador. A Base CBS saiu e está na dica das células da CBS e do IBS. Tudo depois do
  Custo andou uma posição (Saída 45–50, Preço 51–54, Reforma 55–63).
- **Muda com o cenário:** em 2033 o ICMS zera; no cenário sem PIS/COFINS, eles zeram. A dica de cada título diz o cenário.
- **Sem a conta da Reforma** (sem NCM, CST ou classe; Receita fora do ar; inconsistência; carregando): "—", com o motivo na dica.
  Nunca volta à conta antiga. **Com a conta e sem preço**, mostra até onde ela chega, como o quadro.
- **ICMS sobre a CBS ligado:** a Margem soma o ajuste SEF/MG, e o Índice mostra o D do quadro.
- **Produto novo:** a conta de antes da Reforma, como o quadro dele, com "—" no IBS e na Verba.

Teste: `sp107`. Conferido na tela em 28/12/2026 contra o Modo auditoria: 65118 (F7 e F25), 48556 e 53160, sem edição e com
bonificação, verba, crédito da bonificação, NET digitado e impostos trocados, nos cenários 2026, 2027, 2029 e 2033: nenhuma
diferença.

## Crédito de CBS e IBS igual ao da nota do fornecedor (28/12/2026)

O crédito da compra é o **destacado na nota do fornecedor**, sem o ST e sem o IPI (Ian Barbosa, 28/12/2026, pelo Gabriel; LC
214/2025, art. 12, § 2º, e art. 47). Spec
[2026-12-28-simulador-base-do-credito-cbs-ibs-design.md](../../superpowers/specs/2026-12-28-simulador-base-do-credito-cbs-ibs-design.md).
**Substitui a base (V)** da planilha v3 e da fórmula 4.3 do memorial, só para o crédito.

```
NET da nota     = custo de compra − ST de entrada (ou o NET digitado)
ICMS da nota    = NET × ICMS de entrada; sem crédito de ICMS, NET × alíquota externa do ST (PERCALIQEXT)
Base do crédito = (NET − ICMS da nota − PIS e COFINS da nota + frete FOB) × comprada ÷ (comprada + bonificada)
```

- **O custo não muda de composição.** O ST e o IPI são pagos e continuam no Totalizador da Entrada (V). Só o crédito diminui.
- **Uma conta só:** `baseCredito` e `notaDoFornecedor`, em `calcularReforma`. A grade, o quadro, o carrinho e o termo leem deles.
- **O cenário manda:** o ICMS da nota segue o fator ICMS/ST, e o PIS e a COFINS saem quando o cenário não os tem.
- **"Bonificação gera crédito? SIM"** mexe no ICMS e no PIS/COFINS, e não mais na base da CBS (D16).
- **Sem ST, sem IPI e sem essa opção**, a base é o próprio Totalizador da Entrada, e nenhum número mudou.
- **Onde se vê:** na dica das células CBS e IBS da grade, na linha "Base da nota do fornecedor" do quadro (só quando difere do
  subtotal de cima) e na linha "Base do crédito CBS/IBS" do Modo auditoria.
- **Item que já estava no carrinho** guarda os números de quando entrou, inclusive a CBS e o IBS do termo. O item novo leva a
  `baseCreditoUnit`.
- **Limite:** PIS e COFINS cobrados só na indústria vêm com 0% na nossa consulta e continuam na base. Só pesa em 2026.

Efeito nos números: [DIVERGENCIAS.md, nº 27](DIVERGENCIAS.md). Teste: `sp108`. Conferido na tela em 28/12/2026: quadro × grade no 65118
(F7 e F25) e no 65120 (F25), nos quatro cenários, com bonificação, verba, NET digitado, IPI, PIS, COFINS e frete; e as outras 152
linhas da primeira página da Colgate contra uma conta à parte. Nenhuma diferença.

## Preço revista e Preço oferta na grade (23/12/2026)

O grupo Preço tem duas colunas só leitura (Gabriel, 23/12/2026), entre o Preço antes reforma e o Preço sugerido sistema,
para comparar com os dois. Desde 29/12/2026 a oferta vem antes, e o revista fica ao lado do sugerido:

- **Preço revista:** `PCTABPR.PRECOREVISTA`, na região escolhida para a filial da linha.
- **Preço oferta:** `PCPRECOPROM.PRECOFIXO` da oferta que vale hoje, na mesma região e filial. Com mais de uma, a de
  **maior** preço: a regra que o analista já usa ([DIVERGENCIAS.md](DIVERGENCIAS.md), entrada 24).
- **Sem valor, zero** (NVL). Na oferta, o zero é daquela região: a filial pode ter oferta em outra.
  Produto novo: "—". Na linha Total ficam vazias: preço não se soma.
- **Nenhuma conta usa os dois.** No papel são a P.Revista e a P.Oferta, com 2 casas, como o PV ao lado.
- **Encolhido,** o grupo Preço fica com o Preço sugerido sistema (29/12/2026; antes, com o Preço antes reforma).
- **O SQL:** dois `OUTER APPLY` por fora da página na `ConsultaPaginada`, com um bind novo (`:paresPreco`). A `PCPRECOPROM`
  tem 26 milhões de linhas; a busca usa o índice por produto, região e vigência (sp98). A `Consulta` (sp5) não muda.

A Reforma andou duas posições. Testes: `sp99` (regra, grade e papel) e `sp15` (ordem dos binds).

## Próx. venc. na grade (28/12/2026)

O grupo Estoque termina com a data de validade mais próxima do que há em estoque na filial, só leitura (spec
`2026-12-28-simulador-proximo-vencimento-design.md`, aprovada pelo Gabriel em 28/12/2026):

- **A conta** é a do "Prox Vencimento" da 9815: a menor `DTVAL` da `VW_DTVALIDADE_HARPIA` com `QTEST > 0`, por filial e
  produto.
- **Cores:** vermelho se já venceu, âmbar se vence em até 90 dias (`DIAS_DO_AVISO`, em `lib/proximoVencimento.ts`).
- **Sem data na view, "—"**, e a dica explica que isso não quer dizer "não vence". No fornecedor 234, a F27 não tem
  data nenhuma (sp101). Linha TOTAL e produto novo: em branco.
- **Encolhido,** o grupo Estoque continua no Estoque disp.
- **O papel não mostra a data.** O "Venc" de lá é outra coisa: as unidades já vencidas, da `PCESTENDERECO`. As duas fontes
  não batem (25281 F7: 06/06/2027 na view, 01/10/2025 no endereço); qual está certa, só o depósito confirma.
- **O SQL é à parte** (`ProximosVencimentos`), com as filiais e os produtos da página, e espera no máximo 5 s. A view lê outro
  banco, por database link: se falhar, a grade abre do mesmo jeito, com a palavra "indisponível" no título da coluna. A
  primeira versão tinha a view dentro da consulta da grade, e o ORA-02019 da homologação, onde o link não existe, derrubou a
  grade inteira (28/12/2026). **Na homologação a coluna sai sempre "indisponível"**; as datas foram conferidas na produção (sp103,
  28/12/2026).

Tudo depois do Estoque andou uma posição (`lib/colunasDaGrade.ts`, `lib/gruposRecolhiveis.ts` e as faixas de cor do
`globals.css`). Teste: `sp102`.

## Em aberto

- [x] **EDI e o plano de pagamento:** grant e sinônimos da `PCPARCELASC` e da `PCPARCELASI` criados
      pelo Gabriel e conferidos como EDI (04/12/2026; bloco 3 do `sp7_grants_e_sinonimos.sql`).

- [ ] **Impressão da grade — BACKLOG (Gabriel, 07/12/2026):** ele testou e "temos pontos a alinhar",
      mas fica para depois: a prioridade agora é gravar a pré-compra no banco do Winthor. Os pontos
      ainda não foram listados — pedir a lista ao Gabriel quando o assunto voltar. Somar os pequenos
      da revisão final (seção "Impressão da grade", "Ficou para depois").
- [ ] **Usuário da API trocado de EDI para EPCTI (Gabriel, 08/12/2026)**, para a pré-compra poder
      gravar. Com o EPCTI, o fornecedor respondeu e a consulta do simulador deu tabela não encontrada.
      As tabelas de cada tela estão no [SCHEMA_BANCO.md](SCHEMA_BANCO.md); a conferência, rodada como
      EPCTI, é a `sp42_acesso_do_usuario_da_api.sql`. Depois dela: os grants e sinônimos que faltarem
      (como a sp7 fez para o EDI) e atualizar a AUTENTICACAO.md e o SCHEMA_BANCO.md da plataforma.
- [ ] **Pré-compra:** levar o carrinho, a numeração do termo e as simulações salvas (que desde 04/12/2026 valem nos dois modos) para o banco (hoje Local Storage).
- [ ] **Pré-compra:** conferir na tela (adicionar F7 e F12, substituir, emitir) e o PDF contra o docx.
- [ ] **Custo digitado = NET sem ST e coluna de ST de entrada (Gabriel, 10/12/2026).** Hoje o custo
      digitado substitui o `VLULTPCOMPRA` (com ST) e a grade só mostra o ST de saída
      (`PCTABPR.VLST`). Passa a valer como na 9815: o digitado é NET sem ST, e a simulação ganha o
      ST de entrada, calculado pela figura da região (`PCTRIBUT`: `IVA`, `ALIQICMS1`, `ALIQICMS2`).
      Fórmulas e medição em [SCHEMA_BANCO.md](SCHEMA_BANCO.md) (dúvida 3, sp48). Entra na spec da
      gravação do pré-pedido.
      **Resolvido (gestor, 10/12/2026):** as alíquotas vêm do `PCEST` (`IVAULTENT`, `ALIQICMS1ULTENT`,
      `ALIQICMS2ULTENT`), não da figura da região. O `VLSTULTENT` pronto não serve: só 26% fecha com a
      fórmula (sp48, 8b). Implementado no front; falta conferir no navegador (seção "Custo NET sem ST e
      ST de entrada").
- [x] **ST de entrada e de saída no carrinho e no termo (Gabriel, 10/12/2026):** confirmado — os
      **dois** ficam registrados e detalhados (por item e no total). Entrada (fórmula do gestor com o
      `PCEST`: 0 no 66632 F7, onde a 9815 dá 3,404 pela figura de saída) e saída (`PCTABPR.VLST`,
      3,581) são números diferentes e ambos necessários. Corrigido em 11/12/2026: o 3,404 é o da
      9815, não o nosso (DIVERGENCIAS 1).
- [ ] **Avaliar tirar o "Salvar simulação" (Gabriel, 10/12/2026):** "com a opção de pré-pedido, a
      opção de Salvar simulação não vai ser tão necessária, desde que apliquemos a opção Consultar
      pré-pedido, conforme a rotina atual 9815 faz". Decidir depois das etapas 2 (lista) e 4
      (editar = reabrir no simulador). Também tira dado do navegador (pendência do Dev). Até lá, a
      etapa 1 mantém as simulações salvas com os mesmos números (marca `precoNet`).
- [ ] **A conferir:** `totaisDoTermo` (`lib/carrinho.ts`) faz `totalNfe = bruto + ST + IPI` com o ST
      de saída, e o `bruto` usa o custo de compra, que já tem o ST de entrada dentro
      (`VLULTPCOMPRA`). Ver se o ST não está somado duas vezes no total da NF-e.

- [x] **Teste 3:** caso de redução válido, feito com o produto 41057 (ver acima).
- [x] **Bonificação e verbas são digitadas na tela** (D7).
- [x] **Teste 6:** o endpoint existe em `/api/calculadora/observabilidade/regime-geral` e devolve
      status por item (ver acima).
- [x] Seletor dos 5 cenários (D10).
- [x] Branch criada pelo Gabriel em 26/11/2026: `feat/calculadora-preco-rtc`, a partir da
      `feat/simula-preco`.
- [ ] A **"gera crédito"** da entrada também depende da classe, e não só do CST? A planilha usa
      a tabela de CST para isso (colunas W e X da v3). Confirmar com o fiscal antes da spec.
- [x] De onde vem o **CST de ICMS**: do cadastro (**D15**, Gabriel, 27/11/2026). **Não usar a tabela de CST ICMS da
      planilha**. O SQL v3 já traz o que ela decide, direto do cadastro e como a rotina atual:
      ICMS de entrada (`PCPRODFILIAL.PERCICMS_ENT`), redução de base (`PERC_BASE_RED`), ICMS de
      saída (`PERCICMS_SAID`) e o valor da ST (`PCTABPR.VLST`). O crédito de ICMS (coluna R da
      v3) sai desses percentuais, e o "Fator ICMS/ST" do cenário multiplica cada um.
- [x] "Bonificação gera crédito?": padrão NÃO, só ICMS e PIS/COFINS (D16).
- [ ] Confirmar com o fiscal que a bonificação na nota **não tem CBS/IBS** (base da D16).
- [x] **A base do crédito de CBS/IBS da compra leva o ST de entrada e o IPI?** Não. Respondido em 28/12/2026 (Ian Barbosa, pelo
      Gabriel): "o mesmo valor destacado na nota do fornecedor". Feito: "Crédito de CBS e IBS igual ao da nota do fornecedor".
- [x] **O ST de entrada em 2029 e 2033.** O cenário reduz e depois zera o ICMS e o ST da venda, mas o ST de entrada continua inteiro
      no custo, e o preço dos produtos com ST sai maior. Decisão do Gabriel, 28/12/2026: "Deixar como está".
- [x] Destino: o município da filial (D11).
- [ ] **Origem do código IBGE da filial.** A `PCFILIAL` só tem `CIDADE` (nome, `VARCHAR2(30)`) e
      `UF`. A `PCCIDADE` não aparece para o usuário consultado. As colunas de IBGE visíveis nas
      `PC*` são `PCEMPR.CODIBGE`, `PCNFENT.CODIBGE`, `PCNFSAID.CODIBGE` e
      `PCCONSUM.CLIIBGEOBRG`, e nenhuma é da filial (26/11/2026). Com o usuário **EPCTI**, a
      `PCCIDADE` aparece (`CODCIDADE`, `CODIBGE`, `NOMECIDADE`, `UF`), mas a `PCFILIAL` não tem
      código de cidade, só o nome: a ligação teria de ser por **nome + UF**. Com o **usuário da
      API**, a `PCCIDADE` dá **ORA-00942** (sem permissão). **Decisão do Gabriel: dar o grant.**
      Script: `validacao/sp20_grant_pccidade.sql`. **Feito em 26/11/2026**: o EDI lê a
      `PCCIDADE` (5566 linhas), e todas as filiais acham a sua cidade por nome + UF, uma só cada
      (Contagem 3118601, Serra/ES 3205002, Rio de Janeiro 3304557, Uberlândia 3170206), **exceto
      a filial 99**, que não tem cidade nem UF na `PCFILIAL`.
- [x] **Filial 99:** não é usada (Gabriel, 26/11/2026). Por segurança, se alguma filial ficar
      sem código IBGE, a API devolve uma mensagem clara dizendo qual, em vez de chamar a
      calculadora.
- [ ] Rodar a sp20 na Minas Rural.
- [x] Regime do fornecedor: `PCFORNEC.SIMPLESNACIONAL` (D12). Falta conferir os valores.
- [x] Base da verba: seletor NET / GROSS no modal, ~~NET como padrão~~ sem padrão e obrigatória com verba % (D13, Gabriel, 01/12/2026).
- [x] Nulo na `SIMPLESNACIONAL`: aviso na tela e cálculo como Regime Regular (D12, 27/11/2026).
- [x] Selo "Oficial RFB" no 2026 e aviso de estimativa nos outros cenários (D17).
- [x] Spec completa: [2026-11-27-simulador-calculadora-rtc-design.md](../../superpowers/specs/2026-11-27-simulador-calculadora-rtc-design.md),
      **aprovada pelo Gabriel em 27/11/2026**.
- [ ] **Teste 7:** CST 400 e 410 no Swagger.
- [ ] Colar o **JSON cru do Teste 6**. O parser da API supõe o layout da NF-e
      (`objetos[].tribCalc.IBSCBS…`) e procura os grupos pelo nome, para tolerar variações.
- [ ] Copiar a planilha v3 para `referencia/` e acrescentar o caso da planilha ao sp21.
- [ ] Rodar o sp6 no banco, com `simplesNacional`.
- [ ] Conferir o `aliquotas-rtc` no Scalar: filial 1 com o NCM do Teste 3 → redução 100 na classe
      200013; filial 99 → mensagem do IBGE.
- [ ] Conferir no navegador, pelo roteiro da [spec](../../superpowers/specs/2026-11-27-simulador-calculadora-rtc-design.md)
      e do [plano](../../superpowers/plans/2026-11-27-simulador-calculadora-rtc.md).
- [ ] Rodar o sp20 na Minas Rural (já listado acima).
