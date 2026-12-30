# Schema do banco — tabelas usadas pelo Simulador de Preço

Base **Oracle 19c EE High Performance da Época Distribuição**. As tabelas `PC*` são do ERP
**Winthor**; as `TAB_*`, `FILIAIS` e `EMPRESA` são customizações da Época.

Levantado em 08/12/2026 a partir do **SQL que a API executa** (`api-new-kpi/Infrastructure/
Persistence/Queries/`), e não de trace: é o que o simulador precisa para abrir, consultar,
montar o carrinho e o termo. O DRE tem o seu levantamento em
[SCHEMA_BANCO.md da plataforma](../../plataforma/SCHEMA_BANCO.md).

> **Por que este documento agora.** Em 08/12/2026 o Gabriel trocou o usuário Oracle da API,
> de `EDI` (só `SELECT`) para `EPCTI`, para a pré-compra poder gravar. Com o `EPCTI`, a
> consulta de fornecedor respondeu e a do simulador falhou com uma tabela não encontrada. A
> conferência de cada objeto, com o usuário novo, é a
> [sp42](validacao/sp42_acesso_do_usuario_da_api.sql). Em 28/12/2026 o Gabriel confirmou: só o `EPCTI` está em uso.

---

## Resumo

| Acesso | Objetos |
|---|---|
| **Leitura** | 30 tabelas — todas as listadas abaixo, exceto as da próxima linha |
| **Escrita, hoje** | `TAB_WEB_PREFERENCIA_TELA` — `SELECT, INSERT, UPDATE` (os parâmetros dos cenários e o menu Exibição) |
| **Execução** | `EPCTI.DECRYPT` — confere a senha no login |
| **Escrita, na pré-compra** *(gravar o pré-pedido: implementado em 11/12/2026; sem chave por base desde 14/12/2026: grava no banco da string de conexão)* | `TAB_PRE_PEDIDO_CAB`, `TAB_PRE_PEDIDO_ITEM`, `TAB_PRE_PEDIDO_PRAZO` (o plano por filial, 16/12/2026), `TAB_PRE_PEDIDO_TERMO` (a negociação e o termo, 30/12/2026) e a procedure `STP_VALIDA_CAB_PEDIDO_COMPRA` — ver o fim deste documento |

**Como a API escreve o nome das tabelas:** sem o dono na frente (`FROM PCEST`, e não
`FROM EPOCA.PCEST`). O Oracle acha a tabela, nesta ordem:

1. um objeto do próprio schema do usuário conectado;
2. um **sinônimo privado** desse usuário;
3. um **sinônimo público**.

Se nenhum dos três existir, o erro é `ORA-00942: table or view does not exist`. O mesmo erro
aparece quando o sinônimo existe e falta o `GRANT`: o Oracle não diz qual dos dois falta. Foi
assim com o `EDI` (sp7, sp19, sp20), e é o primeiro suspeito com o `EPCTI`.

**Quem é dono do quê**, até onde já foi medido:

**Medido pela sp42, conectado como `EPCTI`, em 08/12/2026:**

| Dono | Objetos | Como o `EPCTI` chega |
|---|---|---|
| `EPOCA` | todas as `PC*` da lista (inclusive a `PCFILIAL`) | sinônimo privado do `EPCTI` + grant |
| `EPCTI` | `FILIAIS`, `EMPRESA`, `TAB_REG_PR_FILIAL`, `TAB_WEB_PREFERENCIA_TELA`, `TAB_PRE_PEDIDO_CAB`, `TAB_PRE_PEDIDO_ITEM`, `TAB_PRE_PEDIDO_PRAZO`, `TAB_PRE_PEDIDO_TERMO`, `STP_VALIDA_CAB_PEDIDO_COMPRA`, `DECRYPT` e as do DRE (`EPCPARDRE*`, `CLIENTE_ESPECIAL`) | é o dono: resolve sozinho e pode tudo nelas |

**Faltavam duas:** `PCEXPISCOFINSITEM` e `PCFORNECFILIAL` saíram "FALTA SINONIMO". As duas estão no
`FROM` da consulta do simulador, e foi esse o erro de tabela não encontrada. A correção é a
[sp43](validacao/sp43_sinonimos_do_epcti.sql). As outras 60 linhas deram OK.

> **Atenção, segurança:** o `EPCTI` é **dono** das tabelas próprias da Época. Conectada como
> ele, a API pode, em tese, alterar e apagar essas tabelas (inclusive a `EPCPARDRE` do DRE),
> não só as da pré-compra. E não só as dele: na `PCEXPISCOFINSITEM` e na `PCFORNECFILIAL`, do
> `EPOCA`, o `EPCTI` tem grant de **todos** os privilégios, `INSERT`, `UPDATE`, `DELETE` e `ALTER`
> inclusive (sp43, 08/12/2026). E é assim no `EPOCA` inteiro. Medido pelo Gabriel em 08/12/2026
> (`ALL_TAB_PRIVS`, grantee `EPCTI`, dono `EPOCA`):
>
> | Privilégio | Tabelas |
> |---|---|
> | `SELECT` | 1.236 |
> | `INSERT`, `UPDATE` | 1.158 |
> | `DELETE`, `ALTER` | 1.157 |
> | `EXECUTE` | 112 |
>
> Ou seja: a API conectada como `EPCTI` pode gravar, apagar e alterar a estrutura de
> praticamente todas as tabelas do Winthor. O banco não impede. O que segura isso é o código: a API só grava no que a spec da
> pré-compra listar, e todo SQL de escrita passa pelo Gabriel.

---

## Por tela / endpoint

### Login e sessão — `POST /api/auth/login`, `GET /api/sessao`

Vale para a aplicação inteira, não só para o simulador.

| Objeto | Acesso | Para quê |
|---|---|---|
| `PCEMPR` | leitura | matrícula, nome, situação, usuário e senha do banco |
| `PCCONTRO` | leitura | a pessoa pode abrir a rotina |
| `PCCONTROI` | leitura | o controle da rotina; e o item 17 da 201, que libera reduzir a margem (22/12/2026) |
| `PCLIB` | leitura | as filiais da pessoa (`CODTABELA = 1`) |
| `EPCTI.DECRYPT` | execução | a senha é conferida dentro do Oracle; o nome já vem qualificado |

### Filtros — `GET /api/dre-gerencial/filiais` e `/fornecedores`

O simulador reaproveita os dois endpoints do DRE.

| Objeto | Acesso | Para quê |
|---|---|---|
| `FILIAIS` | leitura | a lista de filiais do filtro |
| `EMPRESA` | leitura | o nome da empresa de cada filial |
| `PCFILIAL` | leitura | a UF da filial |
| `PCFORNEC` | leitura | a busca de fornecedor |

### Preferências — `GET/PUT /api/preferencias/simulador-preco`

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_WEB_PREFERENCIA_TELA` | `SELECT, INSERT, UPDATE` | os parâmetros dos cenários e as opções de exibição, por matrícula ([PREFERENCIAS.md](../../plataforma/PREFERENCIAS.md)) |

### Região do comprador — `GET /api/simulador-preco/vinculos`

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_REG_PR_FILIAL` | leitura | matrícula + filial → região |
| `PCREGIAO` | leitura | nome e situação da região |

### A consulta — `POST /api/simulador-preco/consulta`

O SQL da rotina ([referencia/sql-v3.sql](referencia/sql-v3.sql)) mais o que a API junta por
fora (fornecedor, estoque, fora de linha, CST, as vendas dos meses e os dias úteis). O Relatório
Pré-Compra lê as mesmas linhas por esta consulta.

**Bifurcação (17/12/2026):** a base Minas Rural ainda não foi conferida. Antes de ligar lá, rodar os
blocos 1 e 2 da sp75: o data mart e a `PCDIASUTEIS` precisam existir com as mesmas colunas. Se faltarem,
a diferença vira configuração em `Bases`, nunca `if` no código.

| Objeto | Para quê |
|---|---|
| `PCPRODUT` | produto: descrição, NCM, classe, PIS/COFINS, fornecedor |
| `PCPRODFILIAL` | produto na filial: ICMS de entrada e saída, redução, fora de linha, palete (`QTTOTPAL`, `LASTROPAL`, `ALTURAPAL`) |
| `PCEST` | última compra, estoque (as vendas dos meses saíram daqui em 17/12/2026) |
| `TAB_GER_DM_FAT_PROD` (EPCTI) | as vendas dos meses: o data mart da 9815, líquido (`QDE − QDE_DEV`, `CONDVENDA IN (1,3,5,6,8)`), por `OUTER APPLY` só nas linhas da página; mês atual até ontem (17/12/2026) |
| `PCDIASUTEIS` | dias úteis da filial no mês (`NVL(DIAVENDAS, DIAFINANCEIRO) = 'S'`), para o ritmo do mês (17/12/2026) |
| `PCTABTRIBENT` | tributação de entrada: IPI, ST, PIS/COFINS, frete FOB |
| `PCTABPR` | preço por região: margem, ST da saída, preço revista (23/12/2026). A `MARGEM` é também o mínimo da trava da margem (22/12/2026): `NVL(MARGEM,0)` por `CODPROD` e `NUMREGIAO`, lida de novo ao gravar o pré-pedido. Zero em 11,3% das linhas da grade, quase todas sem estoque (sp93) |
| `PCPRECOPROM` | a oferta que vale hoje, por produto, região e filial: o Preço oferta da grade e do papel (23/12/2026). Índice conferido pela [sp98](validacao/sp98_preco_oferta.sql). Na homologação, cópia de 23/10/2026, não há oferta valendo hoje: sai zero. Conferida com dado real na produção em 28/12/2026 ([sp100](validacao/sp100_prova_da_oferta.sql)). Em 30/12/2026, uma oferta foi posta em vigor à mão na homologação, só para o teste, e apareceu na grade e no papel ([sp117](validacao/sp117_oferta_na_homologacao.sql)) |
| `VW_DTVALIDADE_HARPIA` (view) | a data de validade do que há em estoque (`DTVAL`, `QTEST > 0`), por filial e produto: o Próx. venc. da grade (28/12/2026), o "Prox Vencimento" da 9815. O `CODPROD` é texto. **Lê outro banco, por database link**: na produção respondeu em 0,4 s ([sp101](validacao/sp101_view_da_validade.sql)); na homologação o link não existe e ela dá ORA-02019. Por isso a API a lê numa consulta à parte (`ProximosVencimentos`, até 5 s): se falhar, a coluna sai "indisponível" e a grade abre. Falta conferir no Minas Rural. As datas não batem com as da `PCESTENDERECO`, de onde sai o Venc do papel |
| `PCTRIBUT` | figura tributária da tabela de preço |
| `PCTRIBUTACAO` | tributação da Reforma: CBS, cClassTrib, CST |
| `PCTRIBUTACAO_FILTRO_NCM` | NCM → tributação da Reforma |
| `PCEXPISCOFINSITEM` | exceção de PIS/COFINS |
| `PCFORNEC` | fornecedor: UF, tipo, Simples Nacional |
| `PCFORNECFILIAL` | fornecedor na filial: frete FOB |
| `PCFILIAL` | UF da filial |
| `PCREGIAO` | região da tabela de preço |
| `PCLIB` | permissão por fornecedor (`CODTABELA = 3`) e departamento (`= 2`) |
| `PCCONSUM` | parâmetros gerais (está no `FROM` da rotina) |
| `PCSECAO`, `PCDEPTO` | seção e departamento |
| `PCPRINCIPATIVO`, `PCLINHAPROD`, `PCCATEGORIA` | junções externas herdadas da rotina |

Tudo leitura.

### Alíquotas da Reforma — `POST /api/simulador-preco/aliquotas-rtc`

| Objeto | Acesso | Para quê |
|---|---|---|
| `PCFILIAL` | leitura | cidade e UF da filial |
| `PCCIDADE` | leitura | o código IBGE do município (sp20) |

### Partes do termo — `GET /api/simulador-preco/partes`

| Objeto | Acesso | Para quê |
|---|---|---|
| `PCFILIAL` | leitura | razão social, CNPJ, IE e endereço da filial |
| `PCFORNEC` | leitura | os mesmos do fornecedor, e o `CODPARCELA` |
| `PCPARCELASC` | leitura | o plano de pagamento (à vista) |
| `PCPARCELASI` | leitura | as parcelas do plano |

### Planos do quadro do pré-pedido — `GET /api/simulador-preco/planos-de-pagamento?fornecedor=N`

| Objeto | Acesso | Para quê |
|---|---|---|
| `PCPARCELASC` | leitura | a lista de planos. Só tira os excluídos (`DTEXCLUSAO` preenchida); nenhum outro filtro, como a 9815 (sp52, bloco 3) |
| `PCFORNEC` | leitura | o `CODPARCELA` do fornecedor, que vem marcado "(do fornecedor)". Fornecedor que não existe: 404 |

### Gravar o pré-pedido — `POST /api/simulador-preco/pre-pedidos` *(11/12/2026)*

Sem chave por base (14/12/2026): grava no banco da string de conexão do ambiente. Uma
chamada por fornecedor, numa transação só, com um `Commit` no fim.

| Objeto | Acesso | Para quê |
|---|---|---|
| `PCPARCELASC` | leitura | cada plano escolhido existe e não foi excluído |
| `PCEST` + `PCPRODUT` | leitura | refaz a conta de cada item (custo, NET, ST de entrada pelo `PCEST`, IPI) e confere que o produto é do fornecedor (sp52) |
| `TAB_PRE_PEDIDO_CAB` | `SELECT` (`MAX + 1`, a `POSICAO`) e `INSERT` | o número e o cabeçalho; até 3 tentativas no `ORA-00001` |
| `TAB_PRE_PEDIDO_ITEM` | `INSERT` | os itens, `NROITEM` de 1 a n |
| `TAB_PRE_PEDIDO_PRAZO` *(16/12/2026)* | `INSERT` | um plano por filial dos itens, sempre (P4), depois dos itens e antes da STP; cada `INSERT` confere 1 linha. O `CODPLPAG` do cabeçalho é o da menor filial (P3) |
| `PCFILIAL`, `PCFORNEC`, `PCPARCELASC` e `PCPARCELASI` *(30/12/2026)* | leitura | as partes do termo, como estão no cadastro na hora de gravar (T8): a mesma consulta do termo do carrinho |
| `TAB_PRE_PEDIDO_TERMO` *(30/12/2026)* | `INSERT` | uma linha por termo (filial, região e cenário), com a negociação em JSON, depois dos prazos e antes da STP; cada `INSERT` confere 1 linha. Nunca `UPDATE` nem `DELETE` (guarda sp113) |
| `STP_VALIDA_CAB_PEDIDO_COMPRA` | execução | depois dos itens, como a 9815 (D9). Hoje só conta; não grava nada |

Nenhum `PC*` é alterado. Usuário: `EPCTI`, dono das três (sp55), da `TAB_PRE_PEDIDO_PRAZO` (sp69, bloco 4) e da `TAB_PRE_PEDIDO_TERMO` (sp112). Conferência do gravado: sp53
(primeiro pré-pedido da web: 44266, homologação, 11/12/2026). As diferenças para a 9815 estão no
[DIVERGENCIAS.md](DIVERGENCIAS.md), 1 a 7.

### Lista de pré-pedidos — `GET /api/simulador-preco/pre-pedidos?de&ate&numero&pagina` *(11/12/2026)*

Só leitura. A consulta do tracer da 9815 (11/12/2026), com binds no lugar dos literais e paginação
por `ROWNUM` (50 por página); as filiais são as do token.

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_PRE_PEDIDO_CAB` + `TAB_PRE_PEDIDO_ITEM` | leitura | os pré-pedidos com item numa filial do token, lançados no período; o total soma todas as filiais (D15) |
| `PCFORNEC` + `PCEMPR` | leitura | fornecedor e comprador (junção interna, como a 9815, D10); quem lançou, exportou, cancelou e liberou (externa) |
| `PCPARCELASC` | leitura | o prazo do plano (`descrição || ' dias'`) |
| `TAB_PRE_PEDIDO_PRAZO` + `PCPARCELASC` *(16/12/2026)* | leitura | os planos por filial dos números da página, numa consulta só (`PrazosDosPrePedidos`, junção externa); sem linhas, vale o do cabeçalho (P5). A consulta da lista não muda |

### Itens do pré-pedido — `GET /api/simulador-preco/pre-pedidos/{n}/itens` *(11/12/2026)*

Só leitura. 404 se o pré-pedido não tiver item numa filial do token.

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_PRE_PEDIDO_ITEM` | leitura | as colunas da grade que o pré-pedido grava (D19), de todas as filiais |
| `PCPRODUT` | leitura | a descrição (junção externa: produto sem cadastro aparece sem descrição) |

### Imprimir o pré-pedido — `GET /api/simulador-preco/pre-pedidos/{n}/impressao` *(17/12/2026)*

Só leitura, com as consultas do tracer da 9815 de 17/12/2026 (spec
`2026-12-17-simulador-imprimir-pre-pedido`). 404 se o pré-pedido não tiver item numa filial do token.
As junções são externas `(+)`: um cadastro faltando deixa o campo vazio, mas a folha sai.

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_PRE_PEDIDO_CAB` | leitura | posição, data, plano e observações |
| `TAB_PRE_PEDIDO_ITEM` | leitura | os itens de todas as filiais, com `BNFDIN` e `BNFMERC` |
| `TAB_PRE_PEDIDO_PRAZO` + `PCPARCELASC` | leitura | o prazo de cada filial e o do cabeçalho |
| `PCFORNEC` + `PCEMPR` | leitura | o fornecedor dos produtos e o comprador |
| `PCPRODUT` | leitura | a descrição, o peso bruto e o volume (× quantidade); `QTUNITCX`, `CODFAB` e `CODAUXILIAR`, só para a planilha (30/12/2026, sp114) |
| `FILIAIS` | leitura | a razão social e o CNPJ da barra "FIL:" |
| `PCFILIAL` | leitura | o quadro de agendamento: `FANTASIA`, `NOMEREMETENTE`, `EMAILREMETENTE` e `EMAIL` (conferido na sp72) |

### Imprimir o termo — `GET /api/simulador-preco/pre-pedidos/{n}/termo` *(30/12/2026)*

Só leitura (spec `2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado`, seção 9). 404 se o pré-pedido não
tiver item numa filial do token. Não devolve a margem, os percentuais digitados nem os parâmetros (T12).

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_PRE_PEDIDO_CAB` | leitura | a posição e a data de lançamento, que é a emissão do termo |
| `TAB_PRE_PEDIDO_ITEM` | leitura | conferir se os itens do termo ainda são os do pré-pedido (T13); se a 9815 mudou, não imprime |
| `TAB_PRE_PEDIDO_TERMO` | leitura | os termos gravados; sem linhas, a resposta diz por quê |

A folha do pré-pedido e a planilha Excel também chamam esta rota, para a bonificação e a verba (DIVERGENCIAS.md, 29).

### Exportar o pré-pedido — `POST /api/simulador-preco/pre-pedidos/{n}/exportar` *(11/12/2026)*

Sem chave por base (14/12/2026). Numa
transação só, com um `Commit` no fim; qualquer falha desfaz tudo.

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_PRE_PEDIDO_CAB` | `SELECT … FOR UPDATE` e `UPDATE` de `POSICAO`, `CODFUNCEXP`, `DTEXP` | trava, confere `'L'` e marca `'E'` com quem exportou |
| `PCSUGESTAOCOMPRAC` | `SELECT` (por `CODEDITAL`, sem índice — sp56) e `INSERT` | confere que não há sugestão (D17); uma sugestão por filial, o `INSERT … SELECT` da 9815 |
| `PCSUGESTAOCOMPRAI` | `INSERT` | os itens, o `INSERT … SELECT` da 9815 (`QTSUGERIDA = QTPEDIDA`, `PCOMPRALIQSUGERIDO = PRNET`) |
| `TAB_PRE_PEDIDO_ITEM` + `PCPRODUT` | leitura | conta filiais e itens para conferir os `INSERT`; acha o produto sem cadastro |

Nenhum `DELETE` (divergência 8). Chaves medidas pela sp56 (homologação, 11/12/2026): PK da C em
`NUMSUGESTAO`; PK da I em `(NUMSUGESTAO, CODPROD, PCOMPRALIQSUGERIDO)`. Conferência do exportado:
sp59. As diferenças para a 9815 estão no [DIVERGENCIAS.md](DIVERGENCIAS.md), 8 a 11.

### Um pré-pedido — `GET /api/simulador-preco/pre-pedidos/{n}` *(etapa 4, 14/12/2026)*

Só leitura. 404 se o pré-pedido não tiver item numa filial do token. Devolve o cabeçalho, os itens e
os impedimentos de alterar (D6, D17, D18), que desligam o botão "Alterar" e abrem o modo alteração.

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_PRE_PEDIDO_CAB` + `PCFORNEC` | leitura | posição, fornecedor (junção externa), plano e `OBS1..OBS3` |
| `TAB_PRE_PEDIDO_ITEM` | leitura | os itens; as filiais deles; extras da 9815 (`NVL(…, 0) <> 0` em 14 colunas ou `NVL(TIPOCALCST, 'N') <> 'N'`) e produto repetido na filial (`GROUP BY … HAVING COUNT(*) > 1`) |
| `TAB_REG_PR_FILIAL` | leitura | a filial do item tem região vinculada ao comprador (a mesma consulta do simulador) |
| `TAB_PRE_PEDIDO_PRAZO` + `PCPARCELASC` *(16/12/2026)* | leitura | os planos por filial, que o quadro da alteração usa para começar cada seletor (P7) |
| `TAB_PRE_PEDIDO_TERMO` *(30/12/2026)* | leitura | o que o comprador negociou, para a alteração trazer de volta; sem linhas, só o preço volta (T4) |

### Cancelar o pré-pedido — `POST /api/simulador-preco/pre-pedidos/{n}/cancelar` *(etapa 4, 14/12/2026)*

Sem chave por base (14/12/2026). Corpo `{ motivo }`, de 1 a 200 caracteres depois de
aparado (`MOTIVOPOS VARCHAR2(200)`, sp60). Numa transação só, com um `Commit` no fim.

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_PRE_PEDIDO_CAB` | `SELECT … FOR UPDATE` e `UPDATE` de `CODFUNCCANCELA`, `DTCANCELA`, `POSICAO = 'C'`, `MOTIVOPOS` | trava, confere `'L'` ou `'E'` (D3) e cancela; o `UPDATE` confere 1 linha |

Mexe só no pré-pedido: a sugestão e o pedido do WinThor ficam como estão, e quem cancela o pedido
exportado é a 275. 409 quando a posição mudou ou o banco estava ocupado (`ORA-01013`, `ORA-00060`,
tempo limite) — nada cancelado. Conferência: sp63, bloco 1. Divergência 13.

### Gravar a alteração — `POST /api/simulador-preco/pre-pedidos` com `substitui` *(etapa 4, 14/12/2026)*

O mesmo `POST` da gravação, com `substitui: N`. Antes de ir ao banco, o serviço confere que o N é
visível (404), do mesmo fornecedor (400) e sem impedimento (400). Na transação da gravação:

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_PRE_PEDIDO_CAB` (o antigo) | `SELECT … FOR UPDATE` antes de numerar o novo | trava o antigo e confere `'L'`; senão 409 "não está mais liberado", nada gravado |
| `TAB_PRE_PEDIDO_CAB` + `TAB_PRE_PEDIDO_ITEM` + `TAB_PRE_PEDIDO_PRAZO` + `TAB_PRE_PEDIDO_TERMO` (o novo) | os mesmos `INSERT` e a mesma STP da gravação | o novo pré-pedido; as linhas de prazo e de termo do antigo ficam como estão (sem `DELETE`, P9) |
| `TAB_PRE_PEDIDO_CAB` (o antigo) | `UPDATE … SET POSICAO = 'D' WHERE … AND POSICAO = 'L'` depois da STP, antes do `Commit` | o antigo vira `'D'` com o novo (D9); confere 1 linha, senão desfaz tudo |

Nenhum `DELETE`, nenhum `PC*` (guarda sp62). Conferência: sp63, bloco 2. Divergências 12, 14 e 15.

---

## Pré-compra — o que vai entrar *(levantado do tracer da 9815, 08/12/2026)*

**Atualização, 11/12/2026:** a gravação (etapa 2) está implementada — ver "Gravar o pré-pedido"
acima. Exportar (etapa 3), editar e cancelar (etapa 4) ainda não. O texto abaixo é o levantamento
original.

É o que a rotina 9815 grava ao "Gravar pré-pedido", e
depende da spec e das decisões do Gabriel. A proibição de escrita do
[AGENTS.md](../../../AGENTS.md) continua valendo até a exceção ser escrita lá.

| Objeto | Acesso que a 9815 usa | Situação |
|---|---|---|
| `TAB_PRE_PEDIDO_CAB` | `SELECT, INSERT, UPDATE` (cancelar é `UPDATE` de `POSICAO`) | etapa 2: `SELECT` e `INSERT`; o `UPDATE` fica para as etapas 3 e 4 |
| `TAB_PRE_PEDIDO_ITEM` | `SELECT, INSERT, DELETE` (cada item é apagado e inserido de novo) | etapa 2: só `INSERT`, uma vez |
| `STP_VALIDA_CAB_PEDIDO_COMPRA` | execução, depois da gravação | chamada na gravação (D9); hoje não grava nada |
| `PCPARCELASC` | leitura (a lista de planos) | já lida |
| `PCFORNEC` | **`UPDATE CODPARCELA`** — escolher o prazo troca o padrão do fornecedor | **não copiado** (Gabriel, 09/12/2026, D8; DIVERGENCIAS 5) |
| `TAB_LOG_EXEC_ROTINA` | `INSERT` do log da apuração, numerado por `max+1` | fora do piloto, como no DRE |

### Estrutura medida *(sp44, rodada como EPCTI em 08/12/2026)*

| O que | Resultado | O que significa para a gravação |
|---|---|---|
| Chaves | `PK_TAB_PRE_PEDIDO_CAB (CODPREPEDIDO)`, `PK_TAB_PRE_PEDIDO_ITEM (CODPREPEDIDO, NROITEM)` | dois pré-pedidos com o mesmo número dão `ORA-00001`, não duplicam |
| FKs | nenhuma | o banco não confere fornecedor, produto nem filial: a API confere |
| Índices | só os das PKs | — |
| Triggers | nenhum | o `INSERT` não dispara nada escondido |
| Sequence | nenhuma | a 9815 numera por `max+1`; a API faz o mesmo e tenta de novo no `ORA-00001` |
| `TAB_PRE_PEDIDO_PRAZO` *(sp69, blocos 1 e 4, 16/12/2026)* | `CODPREPEDIDO NUMBER(12)`, `CODFILIAL VARCHAR2(3)`, `CODPLPAG NUMBER(4)`, as três `NOT NULL`; `PK_TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL)`; dona `EPCTI`, sem FK | uma filial com dois planos dá `ORA-00001`; a API recusa antes, na validação. Criada pelo DBA só na homologação até agora |
| `TAB_PRE_PEDIDO_TERMO` *(sp112, 30/12/2026: criada e conferida na homologação; falta na produção)* | `CODPREPEDIDO NUMBER(12)`, `NROTERMO NUMBER(4)`, `CODFILIAL VARCHAR2(3)`, `DADOS CLOB` com `CHECK (DADOS IS JSON)`, as quatro `NOT NULL`; `PK_TAB_PRE_PEDIDO_TERMO (CODPREPEDIDO, NROTERMO)`; dona `EPCTI`, sem FK | o JSON leva `versao: 1`; o documento inteiro é lido e gravado de uma vez, nunca consultado por campo |

> **Preço oferta, acesso na produção (23/12/2026): conferido.** O usuário da API lê a `PCPRECOPROM` da Época: a
> [sp98](validacao/sp98_preco_oferta.sql) rodou lá com ele. **Falta o mesmo no Minas Rural**, antes de ligar o
> simulador naquela base: sem o grant ou o sinônimo (`ORA-00942`), **a grade inteira para de abrir**, não só a coluna.
>
> **Antes de publicar em produção (termo gravado, 30/12/2026):** criar a `TAB_PRE_PEDIDO_TERMO` com a
> [sp112](validacao/sp112_termo_do_pre_pedido.sql). Sem ela, **gravar, alterar e imprimir o termo dão `ORA-00942`**; a
> lista, os itens, a folha do pré-pedido, o exportar e o cancelar não a usam. **API e front vão juntos:** a API nova
> recusa o corpo sem os termos ("O pré-pedido chegou sem o termo de negociação. Recarregue a tela e tente de novo.").
>
> **Antes de publicar em produção (prazo por filial, 17/12/2026):** criar a `TAB_PRE_PEDIDO_PRAZO` na produção
> e conferir com a sp69, bloco 4. **A lista e a alteração passam a ler a tabela:** sem ela, dão `ORA-00942`
> e a consulta de pré-pedidos para inteira, inclusive para os antigos. **API e front vão juntos:** a API
> nova recusa o corpo antigo (`codPlPag` sem `prazos`) com "Escolha o plano de pagamento.", e a tela nova
> contra a API antiga recebe o mesmo erro. Nada é gravado errado nos dois casos.
| `STP_VALIDA_CAB_PEDIDO_COMPRA` | conta itens com `QTPEDIDA > QT_SUGERIDA`; o `UPDATE POSICAO='A'` e o `COMMIT` estão comentados | hoje não muda nada no banco |
| Dependências | `PRC_ATUALIZA_VENC_PED_COMPRA` usa o cabeçalho; a STP usa o item | ver abaixo |
| `PRC_ATUALIZA_VENC_PED_COMPRA` | job `ATUALIZA_VENC_PED_COMPRA`, de 6 em 6 horas, ligado. Corrige vencimentos do `PCPEDIDO` e, nos pedidos dos últimos 30 dias com `OBS2` e `OBS3` vazias, copia `OBS1`→`OBS2` e `OBS2`→`OBS3` do pré-pedido | o pedido real da 220 guarda o pré-pedido em **`PCPEDIDO.CODEDITAL`**, e as duas primeiras observações nossas chegam ao pedido sozinhas. A procedure só **lê** o pré-pedido |

**Colunas.** O cabeçalho tem fornecedor, plano (`CODPLPAG`, padrão 5), quem e quando lançou,
exportou, cancelou e liberou, `POSICAO` (padrão `'L'`), `MOTIVOPOS` e `OBS1..OBS4`. O item tem
produto, filial, `QTPEDIDA NUMBER(10,0)` (inteira), preços (`PRCOMPRA`, `PRNET`, `PRFINAL`),
bonificação em dinheiro e em mercadoria (`BNFDIN`, `BNFMERC`, em valor e em %), frete, seguro,
despesas, ST, IPI, pauta, IVA, alíquotas e `QT_SUGERIDA`. **Não há coluna** para quantidade
bonificada em unidades, região, cenário, ICMS, PIS/COFINS nem CBS/IBS.

**Uso real.** 44.599 cabeçalhos, mas só 28.867 têm itens. Os vazios (sp44, bloco 12) são
15.734 em `L` (de 09/12/2019 a hoje) e 3 em `E`: **quase todo `L` é cabeçalho sem item** — só
cerca de 250 `L` têm itens. A 9815 deixa cabeçalho órfão quando a gravação não termina; a API
grava cabeçalho e itens numa transação só, e não deixa. Nos que têm itens: 15,5 itens em média
e 556 no maior; 1,3 filial em média e 3 no máximo — **um pré-pedido junta filiais**.
`POSICAO`: `E` 28.369, `L` 15.981, `C` 220, `D` 29 (`D` = editado e substituído,
`C` = cancelado; `L` = liberado e `E` = exportado — confirmados pelo tracer da exportação). O último número
lançado é de 08/12/2026, o dia da medição: **outras pessoas gravam ao mesmo tempo**, e a
numeração tem de aguentar concorrência.

### Exportação para o WinThor *(tracer em homologação, 08/12/2026, pré-pedido 44263)*

**A 9815 grava enquanto o comprador digita.** O cabeçalho nasce na primeira quantidade
digitada, e cada célula alterada faz `DELETE` + `INSERT` do item e `COMMIT`; zerar a
quantidade só apaga. "Gravar pré-pedido" é apenas o `UPDATE` do prazo e das observações
(`OBS4` = "9815 :: Pré-Pedido Nro. 44263") e a chamada da STP. Por isso há 15.734 cabeçalhos
`L` vazios: são telas abandonadas.

**Exportar = gravar uma sugestão de compra do WinThor**, que a 220 lê para gerar o pedido. Num
clique, depois de conferir o controle 30 da `PCCONTROI` (permissão de exportar):

| Ordem | Comando | Observação |
|---|---|---|
| 1 | `DELETE PCSUGESTAOCOMPRAC` dos pré-pedidos `L` sem item na `PCSUGESTAOCOMPRAI`, + `COMMIT` | limpeza **global**, não só do pré-pedido exportado |
| 2 | `INSERT PCSUGESTAOCOMPRAC (numsugestao, codedital, codfornec, codfilial, codusuariosugestao, datasugestao)` — **uma por filial** | número = `max(numsugestao) + rownum`, sem trava; `CODEDITAL` = pré-pedido |
| 3 | `INSERT PCSUGESTAOCOMPRAI (numsugestao, codprod, qtsugerida, pcompraliqsugerido)` | `qtsugerida` = `QTPEDIDA`, `pcompraliqsugerido` = `PRNET` |
| 4 | `UPDATE TAB_PRE_PEDIDO_CAB SET codfuncexp, dtexp = SYSDATE, posicao = 'E'`, + `COMMIT` | |

O que chega ao WinThor é só **fornecedor, filial, produto, quantidade, preço líquido (`PRNET`),
funcionário e data**. O prazo **não** vai na sugestão — provavelmente por isso a 9815 troca o
`PCFORNEC.CODPARCELA` (a sp45, bloco 7, confere). `OBS1` e `OBS2` chegam ao `PCPEDIDO` depois,
pelo job `ATUALIZA_VENC_PED_COMPRA`, que liga os dois por `PCPEDIDO.CODEDITAL`. As outras
colunas do item (bonificação, frete, ST, IPI, pauta…) servem à tela e à impressão da 9815.

**Isto mexe em tabela legada.** `PCSUGESTAOCOMPRAC/I` são do WinThor: o [AGENTS.md](../../../AGENTS.md)
proíbe escrever nelas, e exportar pela API exige uma exceção escrita pelo Gabriel. A estrutura
das duas está na [sp45](validacao/sp45_sugestao_de_compra.sql).

**Medido pela sp45** *(08/12/2026; os blocos 4, 5 e 7 saíram da **produção**, onde o 44263 é
outro pré-pedido — do fornecedor 9626, de 26/10/2026)*:

| O que | Resultado |
|---|---|
| Dono e acesso | tabelas do `EPOCA`, com sinônimo no `EPCTI`; o `EPCTI` tem `SELECT, INSERT, UPDATE, DELETE, ALTER` e outros nas duas |
| Chaves | `PCSUGESTAOCOMPRAC_PK (NUMSUGESTAO)`; `PCSUGESTAOCOMPRAI_PK (NUMSUGESTAO, CODPROD, PCOMPRALIQSUGERIDO)` — o preço faz parte da chave |
| Triggers | nenhum |
| Quem mais grava | 27.446 sugestões vindas da 9815 e **14.497 sem pré-pedido** (outra rotina do WinThor), as duas com gravação em 08/12/2026: **a numeração `max+1` é dividida com o WinThor** |
| Do pré-pedido ao pedido | o 44263 de produção virou a sugestão 42646 (filial 27, 2 itens) e o `PCPEDIDO` 275020, emitido no dia seguinte — a 220 gera o pedido depois, à mão |
| Prazo | pré-pedido 101, fornecedor hoje 101, **pedido 91**: o prazo do pedido não veio do pré-pedido. Não fecha a hipótese do `PCFORNEC.CODPARCELA` (o comprador pode ter trocado na 220, ou o padrão do fornecedor mudou depois) |
| Observações no pedido | `OBS2` e `OBS3` vazias no 275020 |

**Colunas** *(sp45, bloco 1)*. `PCSUGESTAOCOMPRAC`: `NUMSUGESTAO NUMBER(10)`, `CODFORNEC`,
`CODFILIAL VARCHAR2(2)`, `CODUSUARIOSUGESTAO`, `DATASUGESTAO`, `CODEDITAL NUMBER(9)` e mais
`TIPODESCARGA`, `IMPORTACAO`, `TIPOEMBALAGEMPEDIDO`, `DTPREVENT`, que a 9815 deixa vazios.
`PCSUGESTAOCOMPRAI`: `NUMSUGESTAO`, `CODPROD`, `QTSUGERIDA NUMBER(18,6)` — **aceita fração**,
ao contrário do pré-pedido —, `PCOMPRALIQSUGERIDO NUMBER(18,6)` obrigatório, e as colunas que a
220 preenche ao processar: `QTPEDIDO`, `NUMPED`, `STATUS`, `OBS`, `CODUSUARIOPROCESSAMENTO`,
`DATAPROCESSAMENTO`, `CODUSUARIOCANCELAMENTO`.

**O 44263 do tracer, na homologação** *(blocos 4, 5 e 7)*: virou a sugestão 42643 — fornecedor
234, filial 7, usuário 5367, `DATASUGESTAO` = a data de **lançamento** do pré-pedido, não a da
exportação — com um item: produto 66632, 50 unidades, `PCOMPRALIQSUGERIDO` 18,969839 (o `PRNET`
arredondado a 6 casas). Ainda **sem `PCPEDIDO`**: a 220 não processou. Prazo: pré-pedido 156 e
fornecedor 156.

### Dúvidas em aberto *(atualizadas em 08/12/2026, depois do tracer da exportação)*

Tiradas uma por vez, antes da spec.

**Escopo (Gabriel, 08/12/2026):** a web vai até o "Exportar" — gravar a sugestão de compra. O
que a 220 faz com ela é do WinThor e não é medido. O prazo segue a 9815 como ela é: `CODPLPAG`
no pré-pedido e, se o Gabriel decidir copiar, o `PCFORNEC.CODPARCELA`.

**Tabelas do WinThor com escrita (Gabriel, 10/12/2026):** só a `PCSUGESTAOCOMPRAC` e a
`PCSUGESTAOCOMPRAI`, e só com os comandos que a 9815 usa nelas (o `DELETE` da limpeza e os dois
`INSERT`). Toda outra `PC*` continua só leitura — inclusive a `PCFORNEC`, que a 9815 altera e
nós não. Fora do WinThor: `TAB_PRE_PEDIDO_CAB`, `TAB_PRE_PEDIDO_ITEM` e a chamada da
`STP_VALIDA_CAB_PEDIDO_COMPRA` (do EPCTI). A gravação segue na `feat/calculadora-preco-rtc`,
sem esperar a `config/api-security`.

**Ambiente (Gabriel, 08/12/2026):** a gravação **não roda em produção**. Os testes gravam só na
base de homologação; antes de mexer no código da gravação, o Gabriel troca as bases.

**Homologação preparada (09/12/2026):** só tem a base Época (`OracleMinasRural` vazia no
`Development.json`). A sp42 achou cinco nomes faltando; a [sp46](validacao/sp46_homologacao.sql)
mostrou por quê, e o Gabriel corrigiu: `GRANT SELECT` em `PCTRIBUTACAO` e
`PCTRIBUTACAO_FILTRO_NCM` (existiam, sem permissão — `ORA-01031`), os quatro sinônimos, e a
`TAB_WEB_PREFERENCIA_TELA` recriada igual à produção pela [sp47](validacao/sp47_preferencias_na_homologacao.sql)
(conferida com `JSON_MERGEPATCH` e `ROLLBACK`). Os objetos da pré-compra já estavam lá.

1. ~~A web exporta, ou só grava o pré-pedido?~~ **Decidido (Gabriel, 08/12/2026): a web faz
   exatamente o que a 9815 faz, e também exporta** — os quatro comandos da tabela acima, na
   mesma ordem, inclusive a limpeza global do passo 1. Consequências: a exceção de escrita em
   `PCSUGESTAOCOMPRAC/I` entra no AGENTS (mudança de estrutura → branch criada da `main`), e a
   numeração `max+1` dividida com o WinThor precisa da nova tentativa no `ORA-00001`.
2. ~~Um pré-pedido por fornecedor ou um por termo?~~ **Decidido (Gabriel, 08/12/2026,
   corrigindo a resposta anterior):** os **termos não mudam** — fornecedor diferente ou filial
   diferente, termo diferente (`chaveDoTermo` em `client-new-kpi/lib/carrinho.ts`). O
   **pré-pedido fica como na 9815**: um por fornecedor, **juntando as filiais** — os termos do
   mesmo fornecedor entram no mesmo pré-pedido, e a exportação separa uma sugestão por filial
   (confirmado com um comprador). As travas foram aprovadas: chave por base desligada em
   produção e a base mostrada no botão de gravar.
   **Produto repetido (Gabriel, 08/12/2026):** região e cenário não vão ao pré-pedido, que
   aceita uma linha por produto + filial. Se o carrinho tiver o mesmo produto na mesma filial
   mais de uma vez (outra região, outro cenário ou outra ocorrência), a gravação **bloqueia** e
   mostra os repetidos lado a lado; o comprador remove o que não quer e grava de novo.
3. **Que preço vai em `PRNET`**, o único preço que chega ao WinThor — e o que vai nas outras
   colunas do item. **Medido (08/12/2026):** o nosso custo de compra do 66632 na filial 7 é
   22,3738 = o `PRCOMPRA` da 9815, **com ST**. O `PRNET` da 9815 é `PRCOMPRA − VLST`
   (18,9698) — não é o nosso `custoNet`, que desconta créditos. Proposta:
   `PRCOMPRA = custoCompra`, `PRNET = custoCompra − vlSt − vlIpi`. **sp45, bloco 8
   (produção, pré-pedidos > 40000):** com IPI, 7.947 de 8.096 itens seguem
   `PRCOMPRA − VLST − VLIPI` (98%) e nenhum segue só `− VLST`; sem IPI, 27.662 de 29.061 (95%).
   **Nenhum item usou bonificação** nesse período. **Bloco 8c:** os ≈ 1.550 que não seguem a
   fórmula têm `TIPOCALCST = 'G'` e `VLST = 0`, mas o `PRNET` é menor que o `PRCOMPRA` — e o
   `PRNET` é redondo (3,70; 5,05; 4,33): o comprador digitou o preço sem ST e a 9815 calculou o
   `PRCOMPRA` somando um ST que **não** guardou em `VLST`. O `PRFINAL` deles difere do
   `PRCOMPRA` por centavos (frete FOB? não medido — o `PRFINAL` não vai ao WinThor).
   **Bloco 8d:** só **10 itens** usaram bonificação na história, o último em 20/09/2023.
   **Proposta:** `PRCOMPRA = custoCompra`, `VLST = vlSt`, `VLIPI = vlIpi`,
   `PRNET = custoCompra − vlSt − vlIpi` — o mesmo `PRNET` da 9815 nos dois casos, com o ST
   guardado de verdade. O significado de `TIPOCALCST` (`'N'` padrão, `'G'`) está a confirmar.
   **Antes de gravar:** conferir que o nosso custo de compra tem o IPI dentro, como o
   `PRCOMPRA` (comparar um item com IPI de pré-pedido recente com o simulador).
   **Conferido — e a proposta MUDA (sp48, homologação, 09/12/2026).** O custo de compra do
   simulador é o `PCEST.VLULTPCOMPRA`, **com ST e sem IPI** (a consulta soma o IPI por cima:
   `VLIPI = VLULTPCOMPRA × PERIPI`). A 9815 faz igual:
   | Produto | `VLULTPCOMPRA` | `VLST` | `VLIPI` | `PRCOMPRA` | `PRNET` |
   |---|---|---|---|---|---|
   | 35728 (só IPI) | 112,5 | 0 | 10,96875 | 123,46875 = 112,5 + IPI | 112,5 |
   | 66632 (só ST) | 22,37384 | 3,404 | 0 | 22,37384 | 18,96984 = 22,37 − ST |
   Os outros dois (43438 e 604) têm preço digitado pelo comprador e não servem de prova.
   **Regra nova:** `PRCOMPRA = custoCompra + vlIpi`; `PRNET = custoCompra − vlSt` (o IPI
   nunca esteve no custo, então não sai do `PRNET`). Continua valendo
   `PRNET = PRCOMPRA − VLST − VLIPI`. Quantidade e preço na **unidade de venda** do produto
   (`PCPRODUT.UNIDADE`: o mel é `UN`, a cera é `CX`), a mesma do `PCEST`.
   **Conferido na tela (09/12/2026):** o IPI bate (35728 F7: 10,9688 nos dois). **O ST não:**
   66632 F7 — simulador 3,5810, 9815 3,404. O do simulador é o `PCTABPR.VLST` (ST da tabela
   de preço de **venda**); o da 9815 fecha com o ST de **entrada** calculado pelas colunas
   do item: `22,37384 × (1 + 51,19%) × 18% − 22,37384 × 12% = 3,40400`. Logo o `VLST` e o
   `PRNET` do pré-pedido **não podem** usar o `vlSt` do carrinho: a API calcula o ST de
   entrada como a 9815 e grava `PERCIVA`, `PERCALIQINT`, `PERCALIQEXT`. A base exata está na
   sp48, bloco 4.
   **sp48 bloco 4 (produção, 13.942 itens com ST e `TIPOCALCST = 'N'`):**
   - 12.429 (89%) fecham com `VLST = (PRNET + VLIPI) × (1 + IVA) × int − PRNET × ext` — a conta
     clássica do ST, partindo do preço **sem ST** (o `PRNET`);
   - 719 (5%) fecham com a base no custo **com ST** (como o 66632 do tracer, preço não editado:
     `VLST = C × (1 + IVA) × int − C × ext`, `C = VLULTPCOMPRA`);
   - ~800 não fecham em nenhuma.
   Hipótese: a 9815 tem dois caminhos — preço digitado pelo comprador é tratado como **sem ST**
   (caminho clássico), preço da última compra é usado como veio. **A decidir:** o que o custo
   digitado no simulador significa.
   **Comprador (09/12/2026):** na 9815, o preço digitado é **NET e sem ST**; "ele faz cálculo
   com ST, só que [não] puxa certo, não parece; só na futura faz certo" (sentido a confirmar).
   Confirma a hipótese dos 89%.
   **sp48 bloco 4b:** a `PCTABTRIBENT` SP→MG do 66632 tem `PERCIVA`, `PERCALIQINT`,
   `PERCALIQEXT` e `PERCST` **zerados** (`SITTRIBUT 60`), mas o item 44263 gravou 51,19 / 18 /
   12. Origem em aberto — sp48 bloco 5 (UF do fornecedor do pré-pedido × fornecedor principal
   do produto; outras UFs).
   **Achado (sp48 blocos 5 e 6, homologação, 10/12/2026):** o fornecedor (234) e o produto
   são de SP, a filial 7 é de MG — a ligação era a certa. O IVA vem da **figura de saída**:
   `PCTABPR.CODST` → `PCTRIBUT`. Região 1 do 66632: `CODST 396`, `IVA 51,19`,
   `ALIQICMS1 18` (= `PERCALIQINT`), `ALIQICMS2 12` (= `PERCALIQEXT`), `VLST` 3,581023 (o
   que o simulador mostra). As regiões 13 e 14 têm outra figura (365, IVA 77,07); a maioria
   não tem ST. O simulador já lê essa mesma figura; muda só a base da conta.
   **Regra proposta para a gravação** (a mesma da 9815, inclusive no que parece defeito):
   - custo **não editado** (`C = VLULTPCOMPRA`): `VLST = C × (1 + IVA) × int − C × ext`;
     `PRCOMPRA = C + VLIPI`; `PRNET = C − VLST`;
   - custo **digitado** (NET sem ST): `PRNET = digitado`;
     `VLST = (PRNET + VLIPI) × (1 + IVA) × int − PRNET × ext`; `PRCOMPRA = PRNET + VLST + VLIPI`;
   - grava `PERCIVA`, `PERCALIQINT`, `PERCALIQEXT` da figura da região do item.
   **sp48 bloco 8 (homologação, 10/12/2026) — o `PCEST` tem o ST da última entrada**
   (`IVAULTENT`, `ALIQICMS1ULTENT`, `ALIQICMS2ULTENT`, `VLSTULTENT`), validado pelo gestor com
   `%ST = (1 + IVA) × int − ext` e `ST = VLULTPCOMPRA × %ST`. Mas as fontes **divergem**:
   | Produto | `PCEST` (última entrada) | Figura da região (`PCTRIBUT`) | A 9815 gravou |
   |---|---|---|---|
   | 65120 F25 | IVA 58,72 · 25 · 12 → `VLSTULTENT` 1,223655 = a fórmula | — | — |
   | 35728 F7 | IVA 65 · 18 · 12; fórmula 19,9125 ≠ `VLSTULTENT` 8,571791 | sem ST | ST 0 (44248) |
   | 66632 F7 | tudo zero | 396: 51,19 · 18 · 12 | ST 3,404 (44263) |
   8b: só **6.343 de 24.153** (26%) `VLSTULTENT` fecham com a fórmula sobre o `VLULTPCOMPRA`.
   E o 65120 mostra o ST **por cima** do `VLULTPCOMPRA` — ou seja, ali o custo da última compra é
   **sem ST**, ao contrário do que a 9815 faz no caminho não digitado (`PRNET = C − ST`).
   **Em aberto (gestor):** (1) qual fonte do IVA e das alíquotas vale; (2) o `VLULTPCOMPRA` tem ou
   não o ST dentro. A etapa 1 está pausada até isso.
   **(1) Decidido (gestor, via Gabriel, 10/12/2026): as alíquotas vêm do `PCEST`** (`IVAULTENT`,
   `ALIQICMS1ULTENT`, `ALIQICMS2ULTENT`). A figura de saída da região "realmente não é pra ter":
   quando há ST na compra, não há na venda dentro do estado. **Diverge da 9815** (que gravou
   51,19 / 18 / 12 da figura no 66632) — vai para o `DIVERGENCIAS.md`.
   **(2) Decidido (gestor, 10/12/2026): o `VLULTPCOMPRA` já tem o ST dentro** — "a 9815 parte do
   custo já com ST, por isso ela retira". Não editado: `ST = C × ((1 + IVA) × int − ext)` e
   `NET = C − ST`, como a 9815 (só a fonte das alíquotas muda). Opção A mantida.
   **Decidido (Gabriel, 10/12/2026):** o custo digitado no simulador passa a ser **NET sem
   ST**, como na 9815. Motivo: a simulação vai ganhar a coluna de **ST de entrada** (hoje só
   tem a de saída, `PCTABPR.VLST`). A mudança na conta da simulação entra na spec da gravação.
4. ~~Onde guardar o que não tem coluna?~~ **Decidido (Gabriel, 08/12/2026, orientação do
   gestor e de um comprador):** verba e bonificação **não são gravadas** — quem calcula e grava
   é o WinThor, na 220, e um processo à parte arriscaria ramificações que não conhecemos. No
   simulador elas são **só visualização**. No pré-pedido, `BNFDIN`, `BNFDIN_PERC`, `BNFMERC` e
   `BNFMERC_PERC` ficam zerados (como em todos os pré-pedidos da 9815 desde 2023);
   `QTPEDIDA` é só a quantidade **comprada**, sem a bonificada; o `PRNET` não desconta verba.
   Região, cenário e impostos da Reforma também não são gravados.
5. ~~Quantidade fracionada?~~ **Decidido (Gabriel, 08/12/2026):** o simulador só aceita
   inteiros, e `QTPEDIDA NUMBER(10,0)` recebe direto. A API confere de novo (inteiro, maior
   que zero) e recusa o resto, sem arredondar.
6. **Prazo:** **Decidido (Gabriel, 09/12/2026): quadro ao gravar**, como a 9815 — um por
   fornecedor (pré-pedido), com a base no topo, a lista de planos da `PCPARCELASC` (código vai
   em `CODPLPAG`) já marcando o plano do cadastro do fornecedor, o prazo escrito no termo ao
   lado (aviso se não bater, sem bloquear) e as três observações (`OBS1..OBS3`, até 100
   caracteres cada). O termo não muda.
   **`OBS4` (Gabriel, 09/12/2026):** identifica a web — "Simulador web :: Pré-Pedido Nro. N"
   (a 9815 grava "9815 :: Pré-Pedido Nro. N"). Nada no banco lê a `OBS4`; a diferença de texto
   vai ao `DIVERGENCIAS.md`.
   **Permissão (Gabriel, 09/12/2026):** o controle 30 da 9815 é **"Permitir liberar pedido de
   compra"**, e a web **valida**: a API confere a `PCCONTROI` (rotina 9815, controle 30,
   `ACESSO = 'S'`) antes de gravar, e a tela mostra o botão bloqueado com o motivo. **A
   confirmar na homologação:** a 9815 lê o controle 30 ao abrir a lista de pré-pedidos, antes
   do "Exportar"; não se sabe se ele trava a exportação ou só a liberação de pré-pedidos em
   `'A'` (posição que a STP gravaria, mas está comentada). **Testado (Gabriel, 09/12/2026,
   homologação, pré-pedido 44265, usuário sem o controle 30):** a 9815 leu o controle 30 ao
   abrir a lista e **exportou mesmo assim** — o controle não trava a exportação. Validar na web
   seria mais rígido que a 9815. **Decidido (Gabriel, 09/12/2026, corrigindo a anterior):**
   como na 9815, **gravar e exportar não exigem o controle 30**; ele vale **só para liberar**
   pré-pedido em análise (`'A'`). Hoje não há nenhum em `'A'`, e liberar fica fora desta
   etapa; quando entrar, exige o controle 30. O mesmo tracer mostrou de
   novo o `UPDATE pcfornec SET CODPARCELA` ao escolher o prazo (que a web não fará) e
   `TIPOCALCST = 'N'` no item comum.
   ~~Troca o padrão do fornecedor?~~ **Decidido (Gabriel, 09/12/2026): não troca** — a web
   **não** faz o `UPDATE PCFORNEC SET CODPARCELA`, e a `PCFORNEC` sai da lista de gravação
   (diverge da 9815 de propósito; vai ao `DIVERGENCIAS.md`).
7. ~~`STP_VALIDA_CAB_PEDIDO_COMPRA`: chamar ou não?~~ **Decidido (Gabriel, 09/12/2026):
   chamar**, como a 9815, depois do cabeçalho e dos itens. Proposta para a spec: na mesma
   transação, chamar a STP e reler a `POSICAO`; se continuar `'L'`, exportar; se um dia vier
   `'A'` (o `UPDATE` hoje comentado), **não** exportar e avisar "em análise" — liberar exige o
   controle 30.
8. ~~Editar e cancelar entram já nesta etapa?~~ **Decidido (Gabriel, 09/12/2026): entram, e
   replicam a 9815.**
   - **Cancelar** (tracer de 08/12, pré-pedido 44600): `UPDATE tab_pre_pedido_cab SET
     codfunccancela, dtcancela = SYSDATE, posicao = 'C', motivopos = <motivo>`. Mexe **só no
     pré-pedido**: a sugestão e o pedido do WinThor o comprador cancela na **275** (Gabriel, 14/12/2026), como hoje. A
     web mostra o mesmo aviso, exportado ou não: "Pré pedido XXXX cancelado com sucesso.
     LEMBRE-SE DE CANCELAR NO WINTHOR" (botão OK).
   - **Editar** (tracer de 08/12, 44599 → 44600): `UPDATE ... SET posicao = 'D'` no antigo,
     com `COMMIT`, **logo ao clicar**; a 9815 reabre a apuração com os itens, e o novo
     pré-pedido nasce ao gravar. `D` = "Em digitação", provavelmente (Gabriel).
     **Exportado não se altera (Gabriel, 14/12/2026):** depois de integrado, só a 220 edita o
     pedido no WinThor. A web só altera pré-pedido Liberado (`'L'`).
     **Na web (Gabriel, 09/12/2026): o antigo só vira `'D'` quando o novo é gravado**, na
     mesma transação; desistir da edição não mexe no antigo. Diverge da 9815 (que deixa `'D'`
     sem substituto) → `DIVERGENCIAS.md`.
     **Como volta ao simulador (Gabriel, 09/12/2026): reconsulta, como a 9815** — abre o
     simulador filtrado pelo fornecedor e pelas filiais do pré-pedido, consulta com os preços
     de **hoje** e preenche as quantidades gravadas, pondo os itens no carrinho. Cenário,
     verba, bonificada e região voltam no padrão (não são gravados). Produto do pré-pedido que
     não volta na consulta é listado num aviso, nunca descartado calado.
   - Precisam de uma **lista de pré-pedidos** na web para escolher qual editar ou cancelar
     (a 9815 tem uma, por período, filiais e posição). **Quem vê (Gabriel, 09/12/2026):
     como a 9815** — qualquer pré-pedido com ao menos um item numa filial do usuário, de
     qualquer comprador; as filiais vêm do JWT (`PCLIB` no login), nunca da requisição. Vale
     para listar, editar e cancelar; cancelar atinge o pré-pedido inteiro.
9. **Base e ambiente** do primeiro teste.
10. ~~`QT_SUGERIDA`?~~ **Decidido (Gabriel, 09/12/2026): fica vazia (nula).** O simulador não
    calcula sugestão de compra; calcular como a 9815 traria a apuração dela (estoque por
    endereço, validade, movimentação, faturamento, pedidos em aberto, cotas, promoção, dias
    úteis, `PCAUXPRO`) — projeto à parte. A STP compara com nulo e não marca nada. Diverge da
    9815 → `DIVERGENCIAS.md`.

**Todas as dúvidas fechadas em 09/12/2026.** Próximo: a spec da gravação, da exportação, da
lista, do editar e do cancelar, com estas decisões.

11. ~~Qual rotina do WinThor cancela o pedido depois de exportado: a 220 ou a 275?~~ **Decidido
    (Gabriel, 14/12/2026): a 275.** Trocado na confirmação da exportação (guarda no sp58). O "Confira na
    220" do aviso de sugestão já existente fica: ali o comprador **confere a sugestão**, que é a 220 que
    lê — não cancela. Texto original da dúvida, aberta em 14/12/2026: Os textos da exportação dizem **220**: a confirmação
    ("Depois de exportado, só a 220 cancela o pedido", `ConfirmarExportacao.tsx`), o aviso de sugestão
    já existente ("Confira na 220 antes de exportar de novo", `mensagemDaExportacao` em
    `lib/prePedido.ts`, com o teste no sp57) e a divergência 11. O Gabriel acha que quem cancela é a
    **275**. Validado, troca-se o número nesses quatro lugares, e no item 8 acima, se também valer
    para o cancelar.

Já resolvido, sem pergunta: numeração por `max+1` com nova tentativa no `ORA-00001`;
cabeçalho e itens numa transação só, gravados no fim e não a cada célula; sem o `DELETE`
(o pré-pedido nasce novo).

---

## Fora deste levantamento

- O **DRE** usa outras 23 tabelas, e o usuário da API é o mesmo. Trocar o usuário mexe nele
  também: a sp42 confere as dele numa área própria.
- A base **Minas Rural** tem a sua connection string e o seu usuário. A troca de 08/12/2026
  foi na Época.
