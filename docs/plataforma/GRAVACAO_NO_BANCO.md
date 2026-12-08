# Gravação no banco — a lista oficial e o padrão

O jeito de gravar no Oracle, e o teste que impede gravar fora dele. Ler antes de qualquer
tabela nova, coluna nova, `INSERT`, `UPDATE`, `DELETE`, `MERGE` ou chamada de procedure.

**A lista do que a API grava fica no [`api-new-kpi/appsettings.json`](../../api-new-kpi/appsettings.json),
seção `GravacaoNoBanco`.** Este documento explica as regras; a lista é a configuração.

O procedimento passo a passo é a skill [`nova-gravacao`](../../.claude/skills/nova-gravacao/SKILL.md).
Este documento é a **referência**; a skill é o **roteiro**.

---

## Por que existe (08/12/2026)

Até 08/12/2026, a API conectava como `EDI`, um usuário que só tinha `SELECT`. O banco protegia
sozinho: qualquer gravação por engano dava erro de permissão.

Para a pré-compra poder gravar, o Gabriel trocou o usuário da API para o **`EPCTI`**. Medido
por ele no mesmo dia (`ALL_TAB_PRIVS`, grantee `EPCTI`, dono `EPOCA`):

| Privilégio nas tabelas do Winthor (`EPOCA`) | Tabelas |
|---|---|
| `SELECT` | 1.236 |
| `INSERT`, `UPDATE` | 1.158 |
| `DELETE`, `ALTER` | 1.157 |
| `EXECUTE` | 112 |

Além disso, o `EPCTI` é **dono** das tabelas próprias da Época (`FILIAIS`, `EMPRESA`,
`EPCPARDRE*`, `TAB_*`): nelas ele pode tudo, inclusive `DROP`.

**O banco deixou de proteger.** A proteção agora é do código, em três camadas:

1. **A lista oficial** (no `appsettings.json`): o que não está nela não pode ser gravado.
2. **Uma porta só por assunto**: o SQL de gravação num arquivo só, executado por um
   repositório só.
3. **O guarda** [`gv1`](validacao/gv1_guarda_da_gravacao.mjs): lê o código da API e falha se
   as duas primeiras forem quebradas.

---

## A lista oficial

Mora em `api-new-kpi/appsettings.json` → `GravacaoNoBanco:Objetos` (desde 08/12/2026). Fica
na configuração para ser lida direto, sem abrir este documento. É o arquivo **versionado**: o
guarda lê só ele, então um `appsettings.{Ambiente}.json` ou uma variável de ambiente no servidor
não libera gravação nenhuma. Um objeto por tabela ou procedure gravada:

```json
"GravacaoNoBanco": {
  "Objetos": [
    {
      "Objeto": "TAB_WEB_PREFERENCIA_TELA",
      "Operacoes": ["MERGE"],
      "SqlEm": "PreferenciasQueries.cs",
      "ExecutadoPor": "PreferenciasRepository.cs",
      "ChavePorBase": "PreferenciasNoBanco",
      "Aprovado": "Gabriel, 25/11/2026 (docs/plataforma/PREFERENCIAS.md)"
    }
  ]
}
```

| Campo | O que é |
|---|---|
| `Objeto` | a tabela ou a procedure, sem o dono na frente, como a API escreve |
| `Operacoes` | `INSERT`, `UPDATE`, `DELETE`, `MERGE` ou `EXECUTE` (procedure) |
| `SqlEm` | o único arquivo `*Queries.cs` em que esse SQL pode aparecer |
| `ExecutadoPor` | o único repositório que pode rodá-lo (`ExecuteAsync`) |
| `ChavePorBase` | a chave `Bases:<Id>:<...>` que liga a gravação em cada base |
| `Aprovado` | quem aprovou e quando. Sem isso o guarda recusa a lista |

Todos os campos são obrigatórios. Mudar a lista exige aprovação do Gabriel.

**O que nunca entra na lista sem uma decisão escrita do Gabriel, com data e motivo:**
tabela do Winthor (`PC*`), tabela da Época que uma rotina Delphi também grava (`TAB_PRE_PEDIDO_*`,
`TAB_LOG_EXEC_ROTINA`) e qualquer `DELETE`. Para essas, a decisão vai também na seção
**"Exceções de gravação aprovadas"** do [AGENTS.md](../../AGENTS.md), com o escopo exato
(por exemplo: "só `WHERE ID = :id AND MATRICULA = :matricula`, matrícula do token").

---

## O padrão de gravação

| # | Regra | Por quê |
|---|---|---|
| 1 | **Lista fechada.** Só grava o que está na lista oficial, com a operação listada. | O banco não barra mais nada. |
| 2 | **Uma porta só.** O SQL de escrita fica em `<Assunto>GravacaoQueries.cs` (ou no `*Queries.cs` listado), e só o repositório listado o executa. Os outros repositórios só usam `Query*`. | Para saber tudo o que a API grava, basta ler a lista e os arquivos dela. |
| 3 | **Conferir as linhas.** Todo `UPDATE` e `DELETE` tem `WHERE` pela chave e confere quantas linhas mexeu (`ExecuteAsync` devolve o número). Diferente do esperado → `ROLLBACK` e erro. | É a proteção contra o "UPDATE sem WHERE". |
| 4 | **Uma transação.** Gravação de mais de um comando (cabeçalho + itens) abre `BeginTransaction`, grava tudo e faz um `Commit` só. Falhou no meio → `Rollback`. | Nada fica gravado pela metade. |
| 5 | **Quem e onde vêm do token.** Matrícula, base, rotina e filiais saem do JWT, nunca do corpo da requisição. O serviço confere se a filial gravada está nas filiais do token. | Ninguém grava em nome de outro, nem para filial que não tem. |
| 6 | **Chave por base, desligada por padrão.** `Bases:<Id>:<Assunto>NoBanco` em `appsettings.json`, como a `PreferenciasNoBanco`. Ligada só na base em que a tabela existe e foi conferida. | O Minas Rural não grava nada que não foi medido lá ([BIFURCACAO_DE_BASES.md](BIFURCACAO_DE_BASES.md)). |
| 7 | **Numeração por sequence**, nunca `SELECT MAX(...)+1`. Se uma rotina Delphi grava na mesma tabela por `max+1`, a API tenta de novo quando der chave duplicada (`ORA-00001`), como o `PreferenciasRepository` faz. | Duas pessoas gravando no mesmo segundo pegam o mesmo número. |
| 8 | **Nada de SQL montado na hora**: nada de `EXECUTE IMMEDIATE`, `DBMS_SQL` ou valor concatenado no texto. Só bind. | Injeção de SQL. |
| 9 | **A API nunca roda DDL.** `CREATE`, `ALTER`, `DROP`, `GRANT` e sinônimo são scripts `.sql` na pasta `validacao/`, que o Gabriel revisa e o DBA executa. | Estrutura do banco não muda por deploy. |
| 10 | **Não logar o conteúdo gravado** se tiver dado pessoal; logar o quê e o quem (matrícula, número do pedido). | AGENTS.md: nada de dado sensível em log. |

---

## Tabela nova, coluna nova

- **Tabela nova:** prefixo próprio da web (`TAB_WEB_...`), no schema `EPCTI`. O DDL vai num
  script de validação (`<prefixo>0_<tabela>.sql`), como o
  [pr0](validacao/pr0_tab_web_preferencia_tela.sql): `CREATE TABLE`, grants, sinônimo e
  conferência, em blocos dizendo quem roda cada um.
- **Coluna nova numa tabela da web:** o mesmo, com `ALTER TABLE ... ADD`, só a coluna, nullable
  ou com `DEFAULT`, para não quebrar o que já grava.
- **Coluna nova numa tabela do Winthor ou da 9815:** **não.** Tabela legada não muda de
  estrutura. Se o dado precisa existir, ele vai numa tabela da web ligada pela chave.
- **Sempre** atualizar o documento de tabelas da rotina (`docs/rotinas/<rotina>/SCHEMA_BANCO.md`)
  e, se for plataforma, o [SCHEMA_BANCO.md](SCHEMA_BANCO.md).

---

## Conferir o acesso do usuário da API

Antes de ligar qualquer gravação, o Gabriel roda, **conectado como o usuário da API**, um
script de conferência no padrão da `sp42` do simulador (`docs/rotinas/simulador-preco/validacao/`
na branch do simulador):

- **bloco 0:** `USER` e `CURRENT_SCHEMA`;
- **bloco 1:** para cada objeto e permissão necessária, para onde o nome aponta (próprio,
  sinônimo privado, público) e se está "OK", "FALTA SINONIMO" ou "FALTA GRANT";
- **bloco 2:** a leitura de verdade (`SELECT COUNT(*) ... WHERE 1 = 0`).

A escrita **não** se testa no banco (um `INSERT` de zero linhas ainda dispara trigger de
comando): ela se confere pelo dicionário e, depois, na homologação.

---

## O guarda

```bash
node docs/plataforma/validacao/gv1_guarda_da_gravacao.mjs
```

Da raiz do repositório. Não toca no banco. Faz parte do "Antes de entregar" do
[AGENTS.md](../../AGENTS.md).

- **Bloco 1:** o guarda testa a si mesmo com casos inventados. Tem de barrar `UPDATE PCFORNEC`,
  `DELETE` sem `FROM`, gravação no arquivo errado, `ExecuteAsync` num repositório de leitura,
  procedure fora da lista, DDL e `EXECUTE IMMEDIATE`. Comentário e `SELECT ... FOR UPDATE`
  passam. Também tem de recusar uma lista incompleta: sem a seção, sem `Aprovado`, sem
  repositório, com operação que não existe.
- **Bloco 2:** lê a lista do `appsettings.json` e varre todos os `.cs` da API contra ela. Também
  falha se a **lista** mentir: objeto listado sem gravação no código, ou arquivo listado que não
  existe.

**O que o guarda não pega:** SQL que não está escrito no código (vindo de configuração ou de
arquivo lido em tempo de execução, o que já é proibido pela regra 8) e procedure que grava por
dentro. Para procedure, a linha da lista é a aprovação do que ela faz: o código dela é lido
antes de entrar.
