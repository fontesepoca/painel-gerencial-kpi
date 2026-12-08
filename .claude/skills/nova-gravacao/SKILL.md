---
name: nova-gravacao
description: Use quando a tarefa grava no Oracle ou muda a estrutura do banco — tabela nova, coluna nova, INSERT, UPDATE, DELETE, MERGE, chamada de procedure que grava, numeração, ou o pedido de "salvar/gravar/emitir/cancelar/apagar" algo no banco, inclusive replicar o que uma rotina Delphi grava (tracer com INSERT/UPDATE).
---

# nova-gravacao — gravar no banco com segurança

O usuário da API (`EPCTI`) pode gravar, apagar e alterar ~1.157 tabelas do Winthor. **O banco
não barra mais nada; quem barra é este roteiro e o guarda `gv1`.**

Referência (o porquê de cada regra): [docs/plataforma/GRAVACAO_NO_BANCO.md](../../../docs/plataforma/GRAVACAO_NO_BANCO.md).
Consulta de leitura continua na skill `new-query`.

## Antes de escrever qualquer coisa

1. **Ler o que já existe.** A lista oficial (`api-new-kpi/appsettings.json` → `GravacaoNoBanco:Objetos`), a
   seção "Exceções de gravação aprovadas" do `AGENTS.md` e o `SCHEMA_BANCO.md` da rotina. Se a
   tabela já é gravada, reaproveite a porta que existe; não abra outra.
2. **Classificar o objeto:**

   | O objeto é | Então |
   |---|---|
   | tabela nova nossa (`TAB_WEB_*`) | segue o roteiro |
   | tabela do Winthor (`PC*`) | **pare.** Só com linha nova nas Exceções do AGENTS.md, escrita pelo Gabriel |
   | tabela da Época que uma rotina Delphi também grava | **pare.** Idem; e a numeração tem de conviver com a da Delphi |
   | qualquer `DELETE` | **pare.** Idem, com o escopo exato do `WHERE` |
   | coluna nova em tabela do Winthor ou da 9815 | **não existe.** O dado vai numa `TAB_WEB_*` ligada pela chave |

3. **Perguntar ao Gabriel, uma decisão por vez:** quais operações, o escopo de cada `WHERE`, a
   numeração (sequence), em que base liga, o que acontece se a gravação falhar. Spec antes de
   código; nada de "é coisa pequena, faz direto".

## O roteiro (nesta ordem)

1. **Script do banco** em `docs/<camada>/validacao/<prefixo>0_<tabela>.sql`, no formato do
   [pr0](../../../docs/plataforma/validacao/pr0_tab_web_preferencia_tela.sql): blocos com
   "como quem roda" (0: quem sou; 1: DDL, sequence, grant; 2: sinônimo; 3: conferência só
   leitura). Você **entrega**; o Gabriel revisa e o DBA roda. Nunca rode, nunca peça a senha.
2. **Objeto na lista oficial**, em `api-new-kpi/appsettings.json` → `GravacaoNoBanco:Objetos`
   (o arquivo versionado, não o `Development`): `Objeto`, `Operacoes`, `SqlEm`, `ExecutadoPor`,
   `ChavePorBase`, `Aprovado` ("Gabriel, <data>"). Todos obrigatórios. Se for exceção, a linha
   nas Exceções do `AGENTS.md` também.
3. **RED: o guarda falha.** Peça para rodar
   `node docs/plataforma/validacao/gv1_guarda_da_gravacao.mjs`. Tem de reclamar que a lista
   aponta para um arquivo que não existe ou para uma gravação que o código não tem. Se passar,
   a linha da lista está errada.
4. **O SQL num arquivo só:** `Infrastructure/Persistence/Queries/<Assunto>GravacaoQueries.cs`.
   Bind posicional, ordem dos `:binds` comentada, alias UPPERCASE (`CONVENCOES_ORACLE.md`).
   Sequence (`SEQ_X.NEXTVAL`), nunca `MAX()+1`. Nada concatenado.
5. **O repositório que grava:** `<Assunto>Repository.cs`, o único que chama `ExecuteAsync`
   para esse SQL. Os repositórios de leitura continuam só com `Query*`.
   - mais de um comando → `BeginTransaction`, um `Commit`, `Rollback` no erro;
   - todo `UPDATE`/`DELETE` confere o número que o `ExecuteAsync` devolve; diferente do
     esperado → `Rollback` e falha;
   - tabela que a Delphi numera por `max+1` → tentar de novo no `ORA-00001`, como o
     `PreferenciasRepository`.
6. **O serviço:** matrícula, base, rotina e filiais do token, nunca do corpo; confere a filial
   contra o token; `Result<T>`; chave `Bases:<Id>:<Assunto>NoBanco` desligada por padrão em
   `appsettings.json` (como a `PreferenciasNoBanco`). Log com o quê e o quem, sem dado pessoal.
7. **GREEN:** `gv1` passa, `dotnet build` sem aviso, `npx tsc --noEmit` limpo. Rodar só com
   permissão do Gabriel.
8. **Conferência do acesso:** SQL no padrão da `sp42` do simulador, para o Gabriel rodar como
   o usuário da API (para onde cada nome aponta, falta sinônimo ou grant, leitura de verdade).
   Escrita não se testa no banco: um `INSERT` de zero linhas dispara trigger.
9. **Documentação junto:** `SCHEMA_BANCO.md` da rotina (a tabela, as colunas, quem grava), o da
   plataforma se for plataforma, e o registro de mudanças da rotina.

## Sinais de que você está saindo do trilho

| Pensamento | Realidade |
|---|---|
| "Ponho o INSERT no repositório que já tem a conexão aberta" | Repositório de leitura não grava. O `gv1` barra. Crie a porta. |
| "A Delphi faz `UPDATE PCFORNEC`, então replico" | Gravação em `PC*` é exceção do Gabriel, não consequência do tracer. Pergunte. |
| "É só um DELETE do próprio usuário" | Todo `DELETE` é exceção escrita, com o `WHERE` exato. |
| "Uso `MAX()+1` como a 9815" | Sequence. Se a Delphi divide a tabela, `ORA-00001` + tentar de novo. |
| "Crio a sequence/tabela no startup da API" | A API nunca roda DDL. Script `.sql`, DBA roda. |
| "Ajusto o guarda para passar" | O guarda só muda com o mesmo cuidado da lista: aprovação do Gabriel. |
| "A matrícula vem no corpo, é mais simples" | Do token. Sempre. |
