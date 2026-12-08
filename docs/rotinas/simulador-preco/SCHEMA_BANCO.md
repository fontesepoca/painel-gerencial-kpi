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
> [sp42](validacao/sp42_acesso_do_usuario_da_api.sql).

---

## Resumo

| Acesso | Objetos |
|---|---|
| **Leitura** | 29 tabelas — todas as listadas abaixo, exceto as da próxima linha |
| **Escrita, hoje** | `TAB_WEB_PREFERENCIA_TELA` — `SELECT, INSERT, UPDATE` (a simulação salva e o menu Exibição) |
| **Execução** | `EPCTI.DECRYPT` — confere a senha no login |
| **Escrita, na pré-compra** *(ainda não implementada)* | `TAB_PRE_PEDIDO_CAB`, `TAB_PRE_PEDIDO_ITEM` e a procedure `STP_VALIDA_CAB_PEDIDO_COMPRA` — ver o fim deste documento |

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
| `EPCTI` | `FILIAIS`, `EMPRESA`, `TAB_REG_PR_FILIAL`, `TAB_WEB_PREFERENCIA_TELA`, `TAB_PRE_PEDIDO_CAB`, `TAB_PRE_PEDIDO_ITEM`, `STP_VALIDA_CAB_PEDIDO_COMPRA`, `DECRYPT` e as do DRE (`EPCPARDRE*`, `CLIENTE_ESPECIAL`) | é o dono: resolve sozinho e pode tudo nelas |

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
| `PCCONTROI` | leitura | o controle da rotina |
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
| `TAB_WEB_PREFERENCIA_TELA` | `SELECT, INSERT, UPDATE` | a simulação salva e as opções de exibição, por matrícula ([PREFERENCIAS.md](../../plataforma/PREFERENCIAS.md)) |

### Região do comprador — `GET /api/simulador-preco/vinculos`

| Objeto | Acesso | Para quê |
|---|---|---|
| `TAB_REG_PR_FILIAL` | leitura | matrícula + filial → região |
| `PCREGIAO` | leitura | nome e situação da região |

### A consulta — `POST /api/simulador-preco/consulta`

O SQL da rotina ([referencia/sql-v3.sql](referencia/sql-v3.sql)) mais o que a API junta por
fora (fornecedor, estoque, fora de linha, CST).

| Objeto | Para quê |
|---|---|
| `PCPRODUT` | produto: descrição, NCM, classe, PIS/COFINS, fornecedor |
| `PCPRODFILIAL` | produto na filial: ICMS de entrada e saída, redução, fora de linha |
| `PCEST` | última compra, estoque, vendas dos últimos meses |
| `PCTABTRIBENT` | tributação de entrada: IPI, ST, PIS/COFINS, frete FOB |
| `PCTABPR` | preço por região: margem, ST da saída |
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

---

## Pré-compra — o que vai entrar *(levantado do tracer da 9815, 08/12/2026)*

**Nada disto está implementado.** É o que a rotina 9815 grava ao "Gravar pré-pedido", e
depende da spec e das decisões do Gabriel. A proibição de escrita do
[AGENTS.md](../../../AGENTS.md) continua valendo até a exceção ser escrita lá.

| Objeto | Acesso que a 9815 usa | Situação |
|---|---|---|
| `TAB_PRE_PEDIDO_CAB` | `SELECT, INSERT, UPDATE` (cancelar é `UPDATE` de `POSICAO`) | a decidir na spec |
| `TAB_PRE_PEDIDO_ITEM` | `SELECT, INSERT, DELETE` (cada item é apagado e inserido de novo) | a decidir na spec |
| `STP_VALIDA_CAB_PEDIDO_COMPRA` | execução, depois da gravação | código a ler |
| `PCPARCELASC` | leitura (a lista de planos) | já lida |
| `PCFORNEC` | **`UPDATE CODPARCELA`** — escolher o prazo troca o padrão do fornecedor | **decisão do Gabriel: copiar ou não** |
| `TAB_LOG_EXEC_ROTINA` | `INSERT` do log da apuração, numerado por `max+1` | fora do piloto, como no DRE |

---

## Fora deste levantamento

- O **DRE** usa outras 23 tabelas, e o usuário da API é o mesmo. Trocar o usuário mexe nele
  também: a sp42 confere as dele numa área própria.
- A base **Minas Rural** tem a sua connection string e o seu usuário. A troca de 08/12/2026
  foi na Época.
