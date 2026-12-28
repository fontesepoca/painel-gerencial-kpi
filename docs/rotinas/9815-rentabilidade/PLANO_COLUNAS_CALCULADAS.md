# Rentabilidade — colunas calculadas · Plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development
> (recomendada) ou superpowers:executing-plans, tarefa a tarefa. Os passos usam caixas
> (`- [ ]`) para acompanhar.
>
> **Para quem revisa:** a leitura é até a [Ordem das tarefas](#ordem-das-tarefas). Dali em diante é o
> código, inteiro, para quem executa.

**Objetivo:** as colunas que cada pessoa criou no "Col Calculada" da 9815 aparecem na Rentabilidade da web,
com o mesmo número, e ela passa a criar, editar e excluir as suas numa janela que mostra a conta com os
números de uma linha de verdade.

**Arquitetura:** a API lê a `FORMULA` gravada e a transforma numa lista de partes, conferida contra uma
lista fechada (20 colunas, 25 contagens, números, operadores e 3 funções). As **contagens** entram na
consulta, nos mesmos lugares em que a 9815 as põe; as **contas** são feitas no navegador, sobre os números
que a API mandou. Uma função só acrescenta as colunas ao resultado, antes da grade, da ordenação, da
comparação e do Excel. Ao gravar, o caminho é o inverso: a tela manda as partes e **a API escreve o texto**.

**Stack:** .NET 10 + Dapper + ODP.NET; Next.js 16 + React Query 5 + ExcelJS. **Nenhuma dependência
nova.**

**Spec:** [ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md), aprovada em
28/12/2026. Ela é a autoridade, e este plano argumenta a partir dela.

## De onde vem o código

O código abaixo já foi escrito, compilado e testado numa **cópia descartável** do repositório, fora do
projeto. Nas tarefas com teste, ele falhou antes do código e passou depois; o `tsc` e o `eslint` estão limpos, e a
janela foi conferida no navegador, nos dois temas e em 375 px, com uma API de mentira. **O projeto não tem
nada dele.**

O que ainda não foi provado, porque precisa do banco ou da 9815:

| O quê | Quem prova |
|---|---|
| Clientes por RCA igual ao R56, e o tempo que as contagens custam | `rt30`, tarefa 6 |
| criar, mudar e excluir na `TAB_GER_FORMULA` | `rt31`, tarefa 10 |
| uma coluna criada na web apurar na 9815, e uma "só na web" não atrapalhar | a própria 9815, tarefa 10 |
| o Mix igual ao da 9815 | falta uma exportação de referência, tarefa 10 |

## Restrições globais

- **Nunca conectar no Oracle.** `rt30` e `rt31` falam com a API real, e quem os roda é o Gabriel.
- **Nunca digitar nem repetir a senha do Winthor.** Os scripts leem `KPI_LOGIN` e `KPI_SENHA` do
  ambiente e não os imprimem.
- **Commit só com pedido do Gabriel.** Cada tarefa termina num **checkpoint**: `git status --short` e o
  resultado da validação. Se ele autorizar commits locais no início, o checkpoint vira um commit com a
  mensagem que está nele e o rodapé `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Push, só
  quando ele pedir.
- **Onde:** a pasta `Projeto Novo KPI - comparativo`, numa branch nova, `feat/rentabilidade-colunas-calculadas`,
  a partir da `feat/rotina-9815-rentabilidade`. A pasta principal é a do Gabriel, com a API (5207) e o front
  (3000) dele rodando: **não editar nada nela e não parar esses processos**.
- **Antes da tarefa 1 e antes de entregar:** `git fetch origin` e `git log --oneline HEAD..origin/main`,
  que tem de vir vazio.
- **A chave `Bases:<Id>:ColunasCalculadas` fica `false` nas duas bases.** Ligar é um pedido à parte, depois
  do `rt30 --tempo`.
- **Nenhuma biblioteca nova**, nem no back nem no front.
- **Regra de base é configuração**, nunca `if` no código.
- **Os números são os da 9815**, salvo o que está no [DIVERGENCIAS.md](DIVERGENCIAS.md).
- **Nada da `FORMULA` gravada nem do que a tela manda vira SQL sem passar pela `ContaDaColuna`.** Tudo o
  mais vai por bind, e a matrícula vem sempre do token.
- **Toda tela fica dentro do `AppShell`**, e as cores vêm dos tokens do `globals.css`, nos dois temas.
- **Testes** seguem o padrão do projeto: programas de arquivo único `.cs` e scripts `.mjs`, em
  `docs/rotinas/9815-rentabilidade/validacao/`, com o prefixo `rt`. Todos os comandos rodam **da raiz do
  repositório**, no Git Bash. Os `.cs` levam `--no-cache` e `-p:BaseOutputPath="$TEMP/<nome>/"`.
- **Dois `.cs` ao mesmo tempo logo depois de mudar a API** disputam a pasta `obj` e um deles pode falhar
  com `CS2012`. Rode o primeiro sozinho; depois, dois de cada vez.
- **O `rt21`, o `rt22`, o `rt23`, o `rt12` e o `rt16` leem os `export.tsv`** da `referencia-oficial/`, que são
  gerados e ficam fora do git. A pasta do comparativo já tem os do R01 e do R58; se faltar algum, copie-o da
  pasta principal. O `rt00` também os gera, mas reescreve os `consulta.sql` com outro fim de linha.
- **Não rodar `next build` nem o prettier** em arquivo inteiro.

## Como aplicar os blocos

Todo código deste plano está num bloco depois de uma linha **Criar** ou **Modificar** com o caminho do
arquivo. *Criar* traz o arquivo inteiro; *Modificar* traz os trechos em formato `diff`. Para não redigitar
(e não errar), salve o programa abaixo como `aplicar.mjs` na pasta de trabalho do plano (a que o
`sdd-workspace` imprime, fora do git) e aplique um passo por vez, da raiz do repositório:

```bash
node .superpowers/sdd/PLANO_COLUNAS_CALCULADAS/aplicar.mjs docs/rotinas/9815-rentabilidade/PLANO_COLUNAS_CALCULADAS.md 1 1
```

O exemplo aplica a tarefa 1, passo 1. Ele para com erro se um arquivo a criar já existir ou se um trecho
não encaixar.

```js
// node aplicar.mjs <plano.md> <tarefa> [passo] — aplica os blocos "Criar" e "Modificar" do plano, da raiz do repositório.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [plano, tarefa, passo] = process.argv.slice(2);
const linhas = fs.readFileSync(plano, "utf8").split(/\r?\n/);
const fimDeLinha = process.platform === "win32" ? "\r\n" : "\n"; // os arquivos do projeto são CRLF no Windows
let t = "", p = "", alvo = null, feitos = 0;

for (let i = 0; i < linhas.length; i++) {
  const cerca = /^`{3,}/.exec(linhas[i])?.[0];
  if (cerca) {
    const fim = linhas.indexOf(cerca, i + 1);
    if (alvo && t === tarefa && (!passo || p === passo)) aplicar(alvo, linhas.slice(i + 1, fim));
    alvo = null;
    i = fim;
    continue;
  }
  const novaTarefa = /^### Tarefa (\d+):/.exec(linhas[i])?.[1];
  if (novaTarefa) [t, p] = [novaTarefa, ""];
  p = /^- \[.\] \*\*Passo (\d+):/.exec(linhas[i])?.[1] ?? p;
  const m = /^\*\*(Criar|Modificar)\*\* `([^`]+)`/.exec(linhas[i]);
  if (m) alvo = { acao: m[1], arquivo: m[2] };
}

function aplicar({ acao, arquivo }, corpo) {
  if (acao === "Criar") {
    if (fs.existsSync(arquivo)) throw new Error(`${arquivo} já existe`);
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.writeFileSync(arquivo, corpo.join(fimDeLinha) + fimDeLinha);
  } else {
    const trechos = `--- a/${arquivo}\n+++ b/${arquivo}\n${corpo.join("\n")}\n`;
    execFileSync("git", ["apply", "--whitespace=nowarn", "-"], { input: trechos, stdio: ["pipe", "inherit", "inherit"] });
  }
  feitos++;
  console.log(`${acao} ${arquivo}`);
}

if (feitos === 0) throw new Error(`nenhum bloco na tarefa ${tarefa}${passo ? `, passo ${passo}` : ""}`);
```

Os scripts das skills de execução (`task-brief` e `task-start`) procuram títulos "Task N", em inglês. Dê a eles uma
cópia do plano com os títulos trocados, na mesma pasta de trabalho e com o mesmo nome:

```bash
sed 's/^### Tarefa /### Task /' docs/rotinas/9815-rentabilidade/PLANO_COLUNAS_CALCULADAS.md > .superpowers/sdd/PLANO_COLUNAS_CALCULADAS/PLANO_COLUNAS_CALCULADAS.md
```

## Decisões deste plano sobre a spec

O que a spec não fixou, ou fixou de um jeito que o código precisou completar:

**Na leitura e na gravação**

1. **`--` e `/*` no texto gravado tornam a conta ilegível.** No Oracle eles começam um comentário: a conta
   que a 9815 executa não seria a que a web mostrasse.
2. **Limites:** números de até 15 dígitos (o que o navegador representa sem arredondar), 400 letras (o
   campo) e 200 partes. A API lê de volta o que escreveu antes de gravar.
3. **Uma coluna que a web não lê só pode ser excluída.** Nem renomear nem ligar: ligar poria na 9815 um
   texto que ninguém conferiu.
4. **Toda mudança confere de novo o código da rotina**, mesmo renomear ou ligar.
5. **A API não confere o acesso 15 ao gravar.** A janela não oferece as colunas de custo a quem não o tem, e
   a tela não mostra a conta que as usa. Se alguém mandar o pedido por fora, grava uma fórmula que a janela
   da 9815 já o deixa gravar, e a web continua sem mostrá-la.
6. **As rotas usam `PUT` e `DELETE`**, que o BFF do Next ainda não repassava. Uma linha no `route.ts`.

**Na apuração e na grade**

7. **O campo `contagens` do pedido funciona com a chave da base desligada.** Ele só conta campos que a
   consulta já tem, e assim o `rt30` mede o tempo antes de ligar para todo mundo.
8. **Se a lista de colunas falhar ou demorar, a apuração não espera.** Ela sai sem as contagens, e a barra
   diz: `Apure de novo para ver "Mix": esta apuração não contou Mix.`
9. **Na comparação de períodos, guarda-se a coluna calculada *desmarcada***, e não a marcada. É o que faz
   uma recém-criada já aparecer, mesmo para quem já escolheu as colunas.
10. **Excluir uma coluna apaga a marca dela.** O código volta a ser usado (`max + 1`), e a próxima coluna a
    recebê-lo nasceria desmarcada.
11. **O nome "NOVOCAMPO" vira a conta com até 40 letras**; a conta inteira fica no `title`.

**Na janela** — refeita no mesmo dia, depois deste plano, com a conta armada: vale o §7 da
[especificação](ESPECIFICACAO_COLUNAS_CALCULADAS.md#7-a-janela). As decisões 12 e 13 valem hoje só para o editor de fórmula.

12. **O campo de busca fica dentro da caixa da conta**, e é o mesmo em que se digitam números e operadores. A
    spec desenhava um "Buscar" separado: eram dois lugares para digitar, e era preciso saber qual.
13. **Dá para mexer no meio da conta.** Clicar numa parte a remove, e a próxima entra no lugar dela; as setas
    movem o cursor. A spec só previa o fim.
14. **Número à brasileira:** `1.500` é mil e quinhentos; `1,2` e `1.2` são um e dois décimos.
15. **O nome acompanha a conta enquanto ninguém o trocar.** Editar a conta de uma coluna chamada pela
    própria conta atualiza o nome; um nome que a pessoa deu fica.
16. **Ligar, desligar, renomear e editar valem na tela na hora**, e voltam se a gravação falhar. Criar e
    excluir esperam a resposta: o código é do banco, e excluir não tem volta.
17. **A janela só abre depois da primeira apuração**, porque o botão fica na barra da grade. O "antes da
    primeira apuração" da spec §7 não chega a acontecer.
18. **A moldura dos modais ganha duas opções** (`rodape` e `alturaFixa`), para a janela não ter Aplicar nem
    Cancelar e não pular de altura durante a busca. Os outros modais não mudam.

**Nos testes**

19. **O `rt30` são dois comandos.** O padrão confere os números, com uma apuração; `--tempo` faz cinco,
    alternadas, uns cinco minutos. `--ensaio` prova o próprio script, sem API.
20. **O `rt31` sem `--gravar` só lê** e diz o que faria.

## Foco da revisão

Cinco situações que a spec não cita, ou cita de passagem, e que mais provavelmente pegariam quem usa a
tela. Cada uma tem um teste na tarefa dona do código:

1. **Apurar antes de a lista de colunas chegar**, ou com ela fora do ar: a grade sai sem a coluna, sem a
   contagem crua à vista, e a barra diz o que fazer. Teste: `rt29`, "a contagem não aparece crua se a lista
   falhar" e "o aviso diz qual coluna e qual contagem", na tarefa 4.
2. **Excluir uma coluna desmarcada e criar outra**, que recebe o mesmo código: a nova aparece marcada. Teste:
   `rt29`, "excluir esquece a marca", na tarefa 4.
3. **RCA que só existe num dos dois períodos**, com contagem: zero no lado sem movimento, "—" na conta que
   divide por ela. Testes: `rt25`, na tarefa 2, e `rt29`, na tarefa 4.
4. **Uma fórmula da 9815 com comentário do Oracle** (`LB - -- 1`): a web não a lê, em vez de mostrar outra
   conta. Teste: `rt28` C, na tarefa 1.
5. **Número digitado pela metade ou malfeito** (`1,2,3`, `12,`): fica no campo, sem entrar errado na conta.
   Teste: `rt29`, "número malfeito fica no campo", na tarefa 8.

## Mapa de arquivos

**API**

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `Application/Features/Rentabilidade/CatalogoDaConta.cs` **(novo)** | 1 | as 20 colunas e as 25 contagens que uma conta pode usar, com o rótulo |
| `Application/Features/Rentabilidade/ContaDaColuna.cs` **(novo)** | 1 | lê o texto gravado, confere as partes e escreve o texto que se grava |
| `Application/Features/Rentabilidade/BlocosDaRentabilidade.cs` | 2 | as linhas da contagem no SQL |
| `Application/Features/Rentabilidade/MontadorRentabilidade.cs` | 2 | põe as contagens nos três SELECT |
| `Application/Features/Rentabilidade/PedidoRentabilidade.cs` | 2 | confere as contagens do pedido |
| `Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs` | 2 | `contagens` no pedido |
| `Application/Features/Rentabilidade/RentabilidadeService.cs` | 2 | as colunas `CONT_…` no resultado |
| `Application/Features/Rentabilidade/RodapeDaRentabilidade.cs` | 2 | contagem sem total |
| `Application/Common/Bases/OpcaoDeBase.cs`, `RegistroDeBases.cs`, `Domain/Entities/BaseConfigurada.cs`, `appsettings.json` | 3 | a chave `ColunasCalculadas`, desligada |
| `Domain/Entities/FormulaGravada.cs` **(novo)** | 3, 7 | a linha da tabela, os dois códigos de rotina e o que muda nela |
| `Domain/Interfaces/IColunasCalculadasRepository.cs` **(novo)** | 3, 7 | ler; depois, criar, alterar e excluir |
| `Infrastructure/Persistence/Queries/ColunasCalculadasQueries.cs` **(novo)** | 3, 7 | o SQL da `TAB_GER_FORMULA` |
| `Infrastructure/Persistence/Repositories/ColunasCalculadasRepository.cs` **(novo)** | 3, 7 | os binds e o código repetido (ORA-00001) |
| `Application/Features/Rentabilidade/Dtos/ColunasCalculadasDtos.cs` **(novo)** | 3, 7 | o que vai e o que vem da tela |
| `Application/Features/Rentabilidade/ColunasCalculadasService.cs` **(novo)** | 3, 7 | as regras: nome, conta, código da rotina, as tentativas |
| `Application/Features/Rentabilidade/RentabilidadeModule.cs` | 3 | o registro do serviço e do repositório |
| `Controllers/ColunasCalculadasController.cs` **(novo)** | 3, 7 | as quatro rotas |
| `Controllers/PreferenciasController.cs` | 7 | um comentário que deixou de ser verdade |

**Front**

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `types/rentabilidade.ts` | 4 | o espelho dos campos novos |
| `lib/rentabilidade/conta.ts` **(novo)** | 4 | a conta: em texto, em árvore, calculada, ou o que falta nela |
| `lib/rentabilidade/colunasCalculadas.ts` **(novo)** | 4 | as colunas da pessoa dentro do resultado, o rodapé, o aviso |
| `lib/rentabilidade/tabelaDaGrade.ts` | 4 | a calculada nasce marcada na comparação |
| `lib/rentabilidade/formato.ts`, `exportar.ts` | 4 | "—" na divisão por zero; vazio no total que não existe |
| `hooks/useColunasCalculadas.ts` **(novo)** | 5, 9 | a leitura; depois, as gravações em fila |
| `lib/chavesPorBase.ts` | 5 | a chave do cache, por base e matrícula |
| `app/rentabilidade/GradeVirtual.tsx` | 5 | o `title` do título e do total |
| `app/rentabilidade/page.tsx` | 5, 9 | liga tudo; depois, o botão e a janela |
| `app/api/[...caminho]/route.ts` | 7 | o BFF repassa `PUT` e `DELETE` |
| `lib/rentabilidade/editorDaConta.ts` **(novo)** | 8 | o rascunho da conta: digitar, buscar, inserir, remover, sugerir o nome |
| `app/rentabilidade/JanelaDeColunasCalculadas.tsx` **(novo)** | 9 | a janela |
| `components/ui/ModalDeEdicao.tsx`, `app/globals.css` | 9 | a moldura com rodapé próprio e altura fixa; o foco do campo da conta |

Os caminhos são a partir de `api-new-kpi/` e de `client-new-kpi/`.

**Testes, scripts e documentos**

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `validacao/rt28_colunas_calculadas.cs` **(novo)** | 1, 2, 3, 7 | a API inteira, sem banco |
| `validacao/rt25_comparativo.cs` | 2 | as contagens nos dois períodos |
| `validacao/rt29_colunas_calculadas.mjs` **(novo)** | 4, 8 | a conta, a grade, o Excel e o editor |
| `validacao/rt30_contagem_contra_9815.mjs` **(novo)** | 6 | **com banco:** os clientes do R56 e o tempo |
| `validacao/rt31_gravar_coluna.mjs` **(novo)** | 10 | **com banco, e grava:** cria, muda e exclui |
| `DIVERGENCIAS.md`, `MEDICOES.md`, `ESPECIFICACAO.md`, `README.md` e a spec | 6, 10 | a divergência nº 9, a decisão no "Para a web" do R56 e o estado |
| `docs/plataforma/SCHEMA_BANCO.md` | 6, 10 | a `TAB_GER_FORMULA`, e a segunda exceção à regra de só ler |
| `docs/plataforma/BIFURCACAO_DE_BASES.md` | 6 | a chave por base |
| `docs/plataforma/AUTENTICACAO.md`, `AGENTS.md` | 10 | as duas únicas tabelas em que a API grava |

## Ordem das tarefas

**Etapa 1 — mostrar o que já existe.** 1. a conta · 2. as contagens na consulta · 3. a leitura da tabela ·
4. as colunas no resultado · 5. a tela · 6. os números e os documentos.

**Etapa 2 — a janela.** 7. gravar · 8. o editor · 9. a janela · 10. a gravação de verdade e a 9815.

A tarefa 6 fecha uma entrega completa, que não grava nada. A execução segue direto para a 7: com a chave
desligada, quem usa a tela não vê diferença até ela ser ligada.

### Tarefa 1: a conta, lida e escrita

A peça de segurança de tudo: nada entra numa consulta nem na tabela sem passar por ela.

**Arquivos:**
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs`
- Criar: `api-new-kpi/Application/Features/Rentabilidade/CatalogoDaConta.cs`
- Criar: `api-new-kpi/Application/Features/Rentabilidade/ContaDaColuna.cs`

**Interfaces:**
- Produz:
  - `CatalogoDaConta.Colunas` (20), `.Contagens` (25), `.ColunaPor(string?)`, `.ContagemPor(string?)`;
    `Contagem` tem `Campo` e `Rotulo`.
  - `ItemDaConta(TipoDeItem Tipo, string Valor)`, com `TipoDeItem { Coluna, Contagem, Numero, Operador, Funcao }`.
  - `ContaDaColuna.DoTexto(string?) : ContaDaColuna?` — `null` se a web não lê.
  - `ContaDaColuna.DosItens(IReadOnlyList<ItemDaConta>?) : Result<ContaDaColuna>`.
  - `ContaDaColuna.Itens`, `.Texto`, `.Contagens`, `.SoNaWeb`.

- [ ] **Passo 1: escrever o teste que falha.** Os 41 textos que existem na tabela, o texto que se grava e o
  que tem de ser recusado.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs`:

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt28 — as colunas calculadas na API (ESPECIFICACAO_COLUNAS_CALCULADAS §4 e §5). Sem banco. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt28/".
using Epoca.Kpi.Api.Application.Features.Rentabilidade;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

static string Em(ContaDaColuna? c) => c is null ? "(não lê)" : string.Join(" ", c.Itens.Select(i => i.Tipo == TipoDeItem.Contagem ? $"#{i.Valor}" : i.Valor));
static ItemDaConta Col(string v) => new(TipoDeItem.Coluna, v);
static ItemDaConta Cont(string v) => new(TipoDeItem.Contagem, v);
static ItemDaConta Num(string v) => new(TipoDeItem.Numero, v);
static ItemDaConta Op(string v) => new(TipoDeItem.Operador, v);

// ── A. O que já existe na TAB_GER_FORMULA (os 41 textos da consulta de 28/12/2026) ──────────────────────────
Console.WriteLine("A — as 41 fórmulas da Época");
{
    (string Texto, string Lida)[] existentes =
    [
        (" COUNT(DISTINCT CODCLI) ", "#CODCLI"), (" COUNT(DISTINCT CODPROD) ", "#CODPROD"), (" COUNT(DISTINCT NUMPED) ", "#NUMPED"),
        (" COUNT(DISTINCT CODSEC) ", "#CODSEC"), (" COUNT(DISTINCT NUMNOTA) ", "#NUMNOTA"), (" COUNT(DISTINCT CODMOTORISTA) ", "#CODMOTORISTA"),
        (" COUNT(DISTINCT CODFORNEC) ", "#CODFORNEC"), (" COUNT(DISTINCT CODCATEGORIA) ", "#CODCATEGORIA"),
        (" COUNT(DISTINCT CODRAMO) ", "#CODRAMO"), (" COUNT(DISTINCT CODRCA) ", "#CODRCA"),
        ("RECEITA_BRUTA - ABAT_DESC - DEVOLUCAO", "RECEITA_BRUTA - ABAT_DESC - DEVOLUCAO"),
        ("(RECEITA_LIQUIDA+VLST_LIQ)", "( RECEITA_LIQUIDA + VLST_LIQ )"),
        ("RECEITA_BRUTA - DEVOLUCAO - ABAT_DESC", "RECEITA_BRUTA - DEVOLUCAO - ABAT_DESC"),
        ("QDE - QDE_DEV", "QDE - QDE_DEV"), ("RECEITA_LIQUIDA + VLST_LIQ", "RECEITA_LIQUIDA + VLST_LIQ"),
        ("RECEITA_LIQUIDA + ABAT_DESC", "RECEITA_LIQUIDA + ABAT_DESC"), ("QDE - QDE_DEV - QDE_BNF", "QDE - QDE_DEV - QDE_BNF"),
        ("RECEITA_BRUTA - RECEITA_LIQUIDA", "RECEITA_BRUTA - RECEITA_LIQUIDA"), ("RECEITA_LIQUIDA + CMV_LIQ", "RECEITA_LIQUIDA + CMV_LIQ"),
        ("RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO )", "RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO )"), ("0.00", "0.00"), ("0", "0"),
        ("RECEITA_BRUTA - ( DEVOLUCAO + ABAT_DESC )", "RECEITA_BRUTA - ( DEVOLUCAO + ABAT_DESC )"),
        ("RECEITA_BRUTA - DEVOLUCAO", "RECEITA_BRUTA - DEVOLUCAO"), ("RECEITA_BRUTA - DEVOLUCAO -ABAT_DESC", "RECEITA_BRUTA - DEVOLUCAO - ABAT_DESC"),
        ("RECEITA_LIQUIDA / nullif(PESOBRUTO,0)", "RECEITA_LIQUIDA / pesobruto"), ("5+5", "5 + 5"),
        ("RECEITA_BRUTA / nullif(PESOBRUTO,0)", "RECEITA_BRUTA / pesobruto"), ("RECEITA_LIQUIDA - LIV_DEB", "RECEITA_LIQUIDA - liv_deb"),
        ("QDECX", "QDECX"), ("trunc(QDECX)", "TRUNC ( QDECX )"), ("LB", "LB"),
        ("( RECEITA_LIQUIDA - LB ) / QDE", "( RECEITA_LIQUIDA - LB ) / QDE"), ("20", "20"), ("QDE * 1.2", "QDE * 1.2"), ("QDE * 1.20", "QDE * 1.20"),
        ("DECODE(PESOBRUTO,0,0, RECEITA_BRUTA / PESOBRUTO)", "DECODE ( pesobruto , 0 , 0 , RECEITA_BRUTA / pesobruto )"),
        ("DECODE( PESOBRUTO,0,0, RECEITA_LIQUIDA / PESOBRUTO)", "DECODE ( pesobruto , 0 , 0 , RECEITA_LIQUIDA / pesobruto )"),
    ];
    Afirmar(existentes.Length == 38, "são 38 as que a web lê", $"({existentes.Length})");
    foreach (var (texto, lida) in existentes)
    {
        var conta = ContaDaColuna.DoTexto(texto);
        Afirmar(Em(conta) == lida, $"lê \"{texto}\"", conta is not null && Em(conta) == lida ? "" : $"→ {Em(conta)}");
        // Regravar não muda o sentido: o que se grava, lido de novo, é a mesma conta — e o segundo texto é igual ao primeiro.
        var regravada = ContaDaColuna.DosItens(conta?.Itens).Valor;
        Afirmar(regravada is not null && Em(ContaDaColuna.DoTexto(regravada.Texto)) == lida
            && ContaDaColuna.DosItens(ContaDaColuna.DoTexto(regravada.Texto)!.Itens).Valor!.Texto == regravada.Texto, "  e regrava igual", regravada?.Texto ?? "");
    }
    foreach (var texto in new string?[] { "(Venda_Liq+VLST_LIQ)", "SUM(QT*PUNIT)", "", null, "   " })
        Afirmar(ContaDaColuna.DoTexto(texto) is null, $"não lê \"{texto}\"");
}

// ── B. O texto que se grava ───────────────────────────────────────────────────────────────────────────────
Console.WriteLine("\nB — o texto gravado");
{
    string Texto(params ItemDaConta[] itens) => ContaDaColuna.DosItens(itens) is { Sucesso: true } r ? r.Valor!.Texto : "(recusa)";
    Afirmar(Texto(Cont("CODCLI")) == " COUNT(DISTINCT CODCLI) ", "a contagem é o texto do monitor do R56, com o espaço antes");
    // As duas contas que a 9815 faz sobre o texto para achar a contagem (UBase.pas:12735 e 16178).
    foreach (var c in CatalogoDaConta.Contagens)
    {
        var t = Texto(Cont(c.Campo));
        Afirmar(t[..6].Trim() == "COUNT" && t.Substring(16, t.IndexOf(')') + 1 - 17).Trim() == c.Campo, $"a 9815 acha {c.Campo} em \"{t}\"");
    }
    Afirmar(CatalogoDaConta.Contagens.Count == 25 && CatalogoDaConta.Colunas.Count == 20, "25 contagens e 20 colunas");

    Afirmar(Texto(Col("RECEITA_LIQUIDA"), Op("/"), Col("pesobruto")) == "RECEITA_LIQUIDA / NULLIF(PESOBRUTO, 0)", "a divisão sai protegida");
    Afirmar(Texto(Col("LB"), Op("/"), Op("("), Col("QDE"), Op("-"), Col("QDE_DEV"), Op(")")) == "LB / NULLIF(QDE - QDE_DEV, 0)", "divisor composto");
    var composta = ContaDaColuna.DoTexto("LB / NULLIF(QDE - QDE_DEV, 0)");
    Afirmar(Em(composta) == "LB / ( QDE - QDE_DEV )", "e volta com os parênteses, sem mudar de sentido", Em(composta));
    Afirmar(Texto(Col("LB"), Op("*"), Op("-"), Op("-"), Num("1")) == "LB * - - 1", "dois sinais nunca viram comentário (--)");
    Afirmar(Em(ContaDaColuna.DoTexto("QDE * NULLIF(LB, 0)")) == "QDE * NULLIF ( LB , 0 )", "NULLIF fora de um divisor fica à vista");
    Afirmar(Em(ContaDaColuna.DoTexto("QDE / NULLIF(LB, 5)")) == "QDE / NULLIF ( LB , 5 )", "NULLIF com outro valor também");
    Afirmar(Em(ContaDaColuna.DoTexto(" receita_liquida\r\n +  Vlst_Liq\t")) == "RECEITA_LIQUIDA + VLST_LIQ", "espaço, linha e caixa não importam");

    ContaDaColuna Conta(params ItemDaConta[] itens) => ContaDaColuna.DosItens(itens).Valor!;
    Afirmar(!Conta(Cont("CODCLI")).SoNaWeb && !Conta(Col("LB")).SoNaWeb, "contagem sozinha e conta sem contagem: as duas telas");
    var venda = Conta(Col("RECEITA_LIQUIDA"), Op("/"), Cont("CODCLI"), Op("+"), Cont("CODPROD"), Op("*"), Cont("CODCLI"));
    Afirmar(venda.SoNaWeb && venda.Contagens.SequenceEqual(["CODCLI", "CODPROD"]), "contagem numa conta: só na web, e cada campo uma vez");
    Afirmar(Em(ContaDaColuna.DoTexto(venda.Texto)) == "RECEITA_LIQUIDA / #CODCLI + #CODPROD * #CODCLI", "e a web a lê de volta", venda.Texto);
}

// ── C. O que não passa ────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("\nC — o que é recusado");
{
    foreach (var texto in new[]
    {
        "LB) FROM DUAL --", "LB /* x */", "LB; DROP TABLE X", "(SELECT 1 FROM DUAL)", "LB || 'x'", "COUNT(CODCLI)", "COUNT(DISTINCT CPF)", "COUNT(DISTINCT CODCLI",
        "LB +", "+", "( LB", "LB )", "LB QDE", "LB (QDE)", "1.2.3", ".", "1234567890123456", "1E5", "LB / ", "TRUNC(LB, 2)", "NULLIF(LB)", "DECODE(LB, 0)", "TRUNC LB",
        "PERC_PART", "PUNIT_MED", "vlestoque", "LB - -- 1", "'1'", "\"LB\"", "CASE WHEN LB > 0 THEN 1 END",
    })
        Afirmar(ContaDaColuna.DoTexto(texto) is null, $"não lê {texto}", Em(ContaDaColuna.DoTexto(texto)) is "(não lê)" ? "" : Em(ContaDaColuna.DoTexto(texto)));

    string? Erro(params ItemDaConta[]? itens) => ContaDaColuna.DosItens(itens) is { Falha: true } r ? r.Erro : null;
    Afirmar(Erro(null) == "Monte a conta da coluna." && Erro() == "Monte a conta da coluna.", "conta vazia");
    foreach (var ruim in new[] { Col("CPF"), Col("(SELECT 1)"), Cont("CPF"), Cont("CODCLI) ) FROM DUAL"), Num("1,5"), Num("-1"), Num("1;2"), Num(""), Num("²"), Op("||"), Op(";"), new(TipoDeItem.Funcao, "SUM"), new((TipoDeItem)99, "LB"), new(TipoDeItem.Coluna, null!) })
        Afirmar(Erro(ruim)?.StartsWith("A conta tem uma parte que não existe", StringComparison.Ordinal) == true, $"recusa {ruim.Tipo} \"{ruim.Valor}\"");
    Afirmar(Erro([null!]) is not null, "recusa parte nula");
    Afirmar(Erro(Col("LB"), Op("+")) == "A conta está incompleta: confira os operadores e os parênteses.", "conta incompleta");
    var longa = Enumerable.Range(0, 40).SelectMany(i => i == 0 ? new[] { Col("RECEITA_LIQUIDA") } : [Op("+"), Col("RECEITA_LIQUIDA")]).ToArray();
    Afirmar(Erro(longa)?.Contains("400 letras") == true, "passa de 400 letras");
    Afirmar(Erro([.. Enumerable.Repeat(Op("("), 5000)])?.Contains("partes demais") == true, "5.000 parênteses não estouram a pilha");
    Afirmar(ContaDaColuna.DoTexto(new string('(', 399)) is null, "nem no texto gravado");
    // Cabe no limite de partes, mas o texto não: cada divisão ganha um NULLIF ao ser escrita.
    var divisoes = Enumerable.Range(0, 5).SelectMany(_ => new[] { Op("/"), Num("1") });
    ItemDaConta[] funda = [.. Enumerable.Repeat(Op("("), 90), Num("1"), .. divisoes, .. Enumerable.Repeat(Op(")"), 90)];
    Afirmar(Erro(funda)?.Contains("partes demais") == true, "o que a web não leria de volta não é gravado");
}

Console.WriteLine(falhas == 0 ? "\nrt28: tudo ok" : $"\nrt28: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
dotnet run --no-cache docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs -p:BaseOutputPath="$TEMP/rt28/"
```

Esperado: não compila, com `CS0103` ou `CS0246` em `ContaDaColuna`.

- [ ] **Passo 3: o catálogo e a conta.**

**Criar** `api-new-kpi/Application/Features/Rentabilidade/CatalogoDaConta.cs`:

```csharp
namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>Um campo que se pode contar sem repetir, com o nome dele no SQL da apuração (<c>CODCLI</c>).</summary>
public sealed record Contagem(string Campo, string Rotulo);

/// <summary>
/// O que uma coluna calculada pode usar (ESPECIFICACAO_COLUNAS_CALCULADAS §4.3). É uma lista fechada: o que não está aqui
/// não é lido, não é gravado e não entra no SQL.
/// </summary>
public static class CatalogoDaConta
{
    /// <summary>O começo da chave de uma contagem no resultado: <c>CONT_CODCLI</c>.</summary>
    public const string PrefixoDaContagem = "CONT_";

    /// <summary>Os 25 campos do "Contar" da 9815, na ordem da janela dela.</summary>
    public static IReadOnlyList<Contagem> Contagens { get; } =
    [
        new("CODCLI", "Clientes"),
        new("CODCLIPRINC", "Clientes princ."),
        new("CODRAMO", "Ramos"),
        new("CODGERENTE", "Ger. gerais"),
        new("CODGA", "Ger. de área"),
        new("CODRCA", "RCAs"),
        new("CODCIDADE", "Cidades"),
        new("CODPRACA", "Praças"),
        new("CODROTA", "Rotas"),
        new("NUMREGIAO", "Regiões"),
        new("UF", "UFs"),
        new("CODMOTORISTA", "Motoristas"),
        new("CODPROD", "Mix"),
        new("CODEPTO", "Departamentos"),
        new("CODSEC", "Seções"),
        new("CODCATEGORIA", "Categorias"),
        new("CODSUBCATEGORIA", "Subcategorias"),
        new("COD_COMPRADOR", "Compradores"),
        new("CODFORNEC", "Fornecedores"),
        new("COD_FORN_PRINC", "Fornec. princ."),
        new("CODCOB", "Cobranças"),
        new("CODPLPAG", "Planos de pag."),
        new("NUMPED", "Pedidos"),
        new("NUMNOTA", "Notas"),
        new("CODEMITENTE", "Emitentes"),
    ];

    /// <summary>
    /// As colunas da grade que entram numa conta: as 19 da janela da 9815 e o <c>VLST_LIQ</c>, que ela não lista mas aceita, e
    /// que há gente usando. O nome no SQL é o da chave, sem diferenciar maiúsculas.
    /// </summary>
    public static IReadOnlyList<Coluna> Colunas { get; } =
    [
        .. new[]
        {
            "RECEITA_BRUTA", "ABAT_DESC", "Perc_Desc", "DEVOLUCAO", "Perc_Dev", "RECEITA_LIQUIDA", "VLST_LIQ", "CMV", "CMV_DEV",
            "CMV_LIQ", "LB", "PERC_LB", "MKP", "PzMedio", "QDE", "QDECX", "QDE_DEV", "QDE_BNF", "pesobruto", "liv_deb",
        }.Select(chave => CatalogoDeColunas.Metricas.Single(c => c.Chave == chave)),
    ];

    public static Contagem? ContagemPor(string? campo) =>
        Contagens.FirstOrDefault(c => string.Equals(c.Campo, campo, StringComparison.OrdinalIgnoreCase));

    public static Coluna? ColunaPor(string? nome) =>
        Colunas.FirstOrDefault(c => string.Equals(c.Chave, nome, StringComparison.OrdinalIgnoreCase));

    /// <summary>A coluna do resultado que traz a contagem. A tela a usa nas contas e não a mostra.</summary>
    public static Coluna ColunaDa(Contagem contagem) =>
        new(PrefixoDaContagem + contagem.Campo, contagem.Rotulo, TipoDeColuna.Quantidade, 0, null);
}
```

**Criar** `api-new-kpi/Application/Features/Rentabilidade/ContaDaColuna.cs`:

```csharp
using System.Globalization;
using System.Text;
using Epoca.Kpi.Api.Application.Common;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

public enum TipoDeItem { Coluna, Contagem, Numero, Operador, Funcao }

/// <summary>
/// Uma parte da conta: uma coluna da grade (<c>Valor</c> = a chave), uma contagem (o campo), um número (com ponto), um operador
/// (<c>+ - * / ( ) ,</c>) ou uma função (<c>NULLIF</c>, <c>DECODE</c>, <c>TRUNC</c>).
/// </summary>
public sealed record ItemDaConta(TipoDeItem Tipo, string Valor);

/// <summary>
/// A conta de uma coluna calculada, já conferida contra o <see cref="CatalogoDaConta"/>. Só nasce de <see cref="DoTexto"/>, que lê a
/// <c>FORMULA</c> gravada, ou de <see cref="DosItens"/>, que recebe o que a tela montou: ter uma <c>ContaDaColuna</c> na mão é ter
/// uma conta que só usa a lista fechada.
///
/// <para><b>O <see cref="Texto"/> é sempre gerado aqui, nunca repassado.</b> A 9815 cola a <c>FORMULA</c> dentro do SQL dela sem
/// conferir; um texto livre gravado pela web seria executado por ela.</para>
/// </summary>
public sealed class ContaDaColuna
{
    /// <summary>O tamanho da coluna <c>FORMULA</c>.</summary>
    public const int TamanhoMaximoDoTexto = 400;

    /// <summary>Mais partes do que cabem em 400 letras: barra o pedido absurdo antes de o analisar.</summary>
    private const int MaximoDeItens = 200;

    private const string PartesDemais = "A conta tem partes demais. Divida-a em duas colunas.";

    /// <summary>Até onde o número da tela (15 dígitos) representa sem arredondar.</summary>
    private const int MaximoDeDigitos = 15;

    private ContaDaColuna(No raiz)
    {
        var itens = new List<ItemDaConta>();
        raiz.Listar(itens);
        Itens = itens;

        // A contagem sozinha leva UM espaço antes: a 9815 a reconhece por TRIM(SUBSTR(formula,1,6)) = 'COUNT' e tira o campo a
        // partir da posição 17. É o texto que ela mesma grava (R56).
        Texto = raiz is NoContagem ? $" {raiz.Escrever()} " : raiz.Escrever();
        Contagens = [.. itens.Where(i => i.Tipo == TipoDeItem.Contagem).Select(i => i.Valor).Distinct()];
        SoNaWeb = Contagens.Count > 0 && raiz is not NoContagem;
    }

    /// <summary>A conta em partes, como a tela a mostra: a divisão protegida (<c>X / NULLIF(Y, 0)</c>) sai como <c>X / Y</c>.</summary>
    public IReadOnlyList<ItemDaConta> Itens { get; }

    /// <summary>O texto que vai para a <c>FORMULA</c>.</summary>
    public string Texto { get; }

    /// <summary>Os campos contados, sem repetição.</summary>
    public IReadOnlyList<string> Contagens { get; }

    /// <summary>Tem contagem dentro de uma conta: a 9815 não consegue executá-la.</summary>
    public bool SoNaWeb { get; }

    /// <summary>Lê a <c>FORMULA</c> gravada, ou <c>null</c> se ela tem algo fora da lista.</summary>
    public static ContaDaColuna? DoTexto(string? formula)
    {
        if (string.IsNullOrWhiteSpace(formula) || Separar(formula) is not { Count: > 0 and <= MaximoDeItens } itens) return null;
        var lida = Montar(itens);
        return lida.Sucesso ? lida.Valor : null;
    }

    /// <summary>A conta que a tela montou, ou a razão da recusa.</summary>
    public static Result<ContaDaColuna> DosItens(IReadOnlyList<ItemDaConta>? itens)
    {
        if (itens is null || itens.Count == 0) return Recusa("Monte a conta da coluna.");
        if (itens.Count > MaximoDeItens) return Recusa(PartesDemais);

        var conferidos = new List<ItemDaConta>(itens.Count);
        foreach (var item in itens)
        {
            // O JSON aceita null na lista.
            var valor = item?.Valor;
            ItemDaConta? conferido = item?.Tipo switch
            {
                TipoDeItem.Coluna => CatalogoDaConta.ColunaPor(valor) is { } c ? new(TipoDeItem.Coluna, c.Chave) : null,
                TipoDeItem.Contagem => CatalogoDaConta.ContagemPor(valor) is { } c ? new(TipoDeItem.Contagem, c.Campo) : null,
                TipoDeItem.Numero => Numero(valor) is { } n ? new(TipoDeItem.Numero, n) : null,
                TipoDeItem.Operador => valor is "+" or "-" or "*" or "/" or "(" or ")" or "," ? item : null,
                TipoDeItem.Funcao => valor is "NULLIF" or "DECODE" or "TRUNC" ? item : null,
                _ => null,
            };
            if (conferido is null) return Recusa($"A conta tem uma parte que não existe: \"{valor}\".");
            conferidos.Add(conferido);
        }

        var montada = Montar(conferidos);
        if (montada.Falha) return montada;
        var texto = montada.Valor!.Texto;
        if (texto.Length > TamanhoMaximoDoTexto)
            return Recusa($"A conta passa de {TamanhoMaximoDoTexto} letras, o que cabe na tabela. Divida-a em duas colunas.");
        // A proteção das divisões acrescenta partes: uma conta no limite viraria um texto que a própria web não lê.
        return DoTexto(texto)?.Texto == texto ? montada : Recusa(PartesDemais);
    }

    private static Result<ContaDaColuna> Recusa(string razao) => Result<ContaDaColuna>.Invalido(razao);

    // ── O texto em partes ───────────────────────────────────────────────────

    /// <summary>As partes do texto, ou <c>null</c> no primeiro pedaço que não é da lista.</summary>
    private static List<ItemDaConta>? Separar(string texto)
    {
        // No Oracle, -- e /* começam comentário: a conta que a 9815 executa não seria a que se lê aqui.
        if (texto.Contains("--", StringComparison.Ordinal) || texto.Contains("/*", StringComparison.Ordinal)) return null;

        var itens = new List<ItemDaConta>();
        var i = 0;

        void PularEspaco() { while (i < texto.Length && char.IsWhiteSpace(texto[i])) i++; }
        string Palavra()
        {
            var inicio = i;
            while (i < texto.Length && (char.IsAsciiLetterOrDigit(texto[i]) || texto[i] == '_')) i++;
            return texto[inicio..i];
        }
        bool Sinal(char esperado)
        {
            PularEspaco();
            if (i >= texto.Length || texto[i] != esperado) return false;
            i++;
            return true;
        }

        while (true)
        {
            PularEspaco();
            if (i >= texto.Length) return itens;

            var letra = texto[i];
            if ("+-*/(),".Contains(letra))
            {
                itens.Add(new(TipoDeItem.Operador, letra.ToString()));
                i++;
            }
            else if (char.IsAsciiDigit(letra) || letra == '.')
            {
                var inicio = i;
                while (i < texto.Length && (char.IsAsciiDigit(texto[i]) || texto[i] == '.')) i++;
                if (Numero(texto[inicio..i]) is not { } numero) return null;
                itens.Add(new(TipoDeItem.Numero, numero));
            }
            else if (char.IsAsciiLetter(letra))
            {
                var nome = Palavra().ToUpperInvariant();
                if (nome == "COUNT")
                {
                    if (!Sinal('(')) return null;
                    PularEspaco();
                    if (!Palavra().Equals("DISTINCT", StringComparison.OrdinalIgnoreCase)) return null;
                    PularEspaco();
                    if (CatalogoDaConta.ContagemPor(Palavra()) is not { } contagem || !Sinal(')')) return null;
                    itens.Add(new(TipoDeItem.Contagem, contagem.Campo));
                }
                else if (nome is "NULLIF" or "DECODE" or "TRUNC") itens.Add(new(TipoDeItem.Funcao, nome));
                else if (CatalogoDaConta.ColunaPor(nome) is { } coluna) itens.Add(new(TipoDeItem.Coluna, coluna.Chave));
                else return null;
            }
            else return null;
        }
    }

    /// <summary>
    /// O número como vai ao SQL: dígitos e um ponto (<c>1.20</c>, <c>0.5</c>), até 15 dígitos. <c>null</c> se não for isso.
    /// </summary>
    private static string? Numero(string? texto)
    {
        if (string.IsNullOrEmpty(texto) || texto.Any(c => !char.IsAsciiDigit(c) && c != '.')) return null;
        if (texto.Count(char.IsAsciiDigit) is 0 or > MaximoDeDigitos) return null;
        return decimal.TryParse(texto, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var n)
            ? n.ToString(CultureInfo.InvariantCulture)
            : null;
    }

    // ── As partes em conta ──────────────────────────────────────────────────

    private static Result<ContaDaColuna> Montar(IReadOnlyList<ItemDaConta> itens)
    {
        var leitor = new Leitor(itens);
        var raiz = leitor.Expressao();
        if (raiz is not null && leitor.Acabou) return Result<ContaDaColuna>.Ok(new ContaDaColuna(raiz));
        return Recusa("A conta está incompleta: confira os operadores e os parênteses.");
    }

    /// <summary>
    /// Descida recursiva, com a precedência do Oracle: primeiro <c>* /</c>, depois <c>+ -</c>, da esquerda para a direita. Devolve
    /// <c>null</c> no primeiro ponto em que a conta não fecha. A profundidade é limitada pelo <see cref="MaximoDeItens"/>.
    /// </summary>
    private sealed class Leitor(IReadOnlyList<ItemDaConta> itens)
    {
        private int _posicao;

        public bool Acabou => _posicao == itens.Count;

        private bool Se(string operador)
        {
            if (Acabou || itens[_posicao] is not { Tipo: TipoDeItem.Operador } item || item.Valor != operador) return false;
            _posicao++;
            return true;
        }

        public No? Expressao() => Sequencia(Termo, "+", "-");

        private No? Termo() => Sequencia(Fator, "*", "/");

        private No? Sequencia(Func<No?> parte, string um, string outro)
        {
            var esquerda = parte();
            while (esquerda is not null)
            {
                var operador = Se(um) ? um : Se(outro) ? outro : null;
                if (operador is null) return esquerda;
                if (parte() is not { } direita) return null;
                esquerda = new NoOperacao(esquerda, operador, operador == "/" ? NoOperacao.SemProtecao(direita) : direita);
            }
            return null;
        }

        private No? Fator()
        {
            if (Se("-")) return Fator() is { } negado ? new NoSinal("-", negado) : null;
            if (Se("+")) return Fator() is { } mantido ? new NoSinal("+", mantido) : null;
            if (Se("(")) return Expressao() is { } dentro && Se(")") ? new NoGrupo(dentro) : null;
            if (Acabou) return null;

            var item = itens[_posicao++];
            return item.Tipo switch
            {
                TipoDeItem.Contagem => new NoContagem(item.Valor),
                TipoDeItem.Coluna or TipoDeItem.Numero => new NoValor(item),
                TipoDeItem.Funcao => Funcao(item.Valor),
                _ => null,
            };
        }

        private NoFuncao? Funcao(string nome)
        {
            if (!Se("(")) return null;
            var argumentos = new List<No>();
            do
            {
                if (Expressao() is not { } argumento) return null;
                argumentos.Add(argumento);
            }
            while (Se(","));
            var certo = nome switch { "TRUNC" => argumentos.Count == 1, "NULLIF" => argumentos.Count == 2, _ => argumentos.Count >= 3 };
            return certo && Se(")") ? new NoFuncao(nome, argumentos) : null;
        }
    }

    // ── A conta em árvore ───────────────────────────────────────────────────

    private abstract class No
    {
        /// <summary>O SQL.</summary>
        public abstract string Escrever();

        /// <summary>As partes, na ordem de leitura.</summary>
        public abstract void Listar(List<ItemDaConta> itens);

        protected static ItemDaConta Operador(string valor) => new(TipoDeItem.Operador, valor);
    }

    private sealed class NoValor(ItemDaConta item) : No
    {
        public bool Zero => item.Tipo == TipoDeItem.Numero && decimal.Parse(item.Valor, CultureInfo.InvariantCulture) == 0;

        // Em maiúsculas, como a janela da 9815 escreve.
        public override string Escrever() => item.Valor.ToUpperInvariant();
        public override void Listar(List<ItemDaConta> itens) => itens.Add(item);
    }

    private sealed class NoContagem(string campo) : No
    {
        public override string Escrever() => $"COUNT(DISTINCT {campo})";
        public override void Listar(List<ItemDaConta> itens) => itens.Add(new(TipoDeItem.Contagem, campo));
    }

    private sealed class NoGrupo(No dentro) : No
    {
        public No Dentro => dentro;
        public override string Escrever() => $"({dentro.Escrever()})";
        public override void Listar(List<ItemDaConta> itens)
        {
            itens.Add(Operador("("));
            dentro.Listar(itens);
            itens.Add(Operador(")"));
        }
    }

    private sealed class NoSinal(string sinal, No valor) : No
    {
        // O espaço impede o "--" de dois sinais seguidos, que no Oracle começa um comentário.
        public override string Escrever() => $"{sinal} {valor.Escrever()}";
        public override void Listar(List<ItemDaConta> itens)
        {
            itens.Add(Operador(sinal));
            valor.Listar(itens);
        }
    }

    private sealed class NoOperacao(No esquerda, string operador, No direita) : No
    {
        /// <summary>
        /// O divisor sem o <c>NULLIF(…, 0)</c>: na web toda divisão por zero já sai vazia, e a proteção volta ao gravar. Um divisor
        /// composto fica entre parênteses, para a conta não mudar de sentido.
        /// </summary>
        public static No SemProtecao(No divisor) =>
            divisor is NoFuncao { Nome: "NULLIF" } f && f.Argumentos[1] is NoValor { Zero: true }
                ? f.Argumentos[0] is NoOperacao or NoSinal ? new NoGrupo(f.Argumentos[0]) : f.Argumentos[0]
                : divisor;

        public override string Escrever() => operador == "/"
            ? $"{esquerda.Escrever()} / NULLIF({(direita is NoGrupo g ? g.Dentro : direita).Escrever()}, 0)"
            : $"{esquerda.Escrever()} {operador} {direita.Escrever()}";

        public override void Listar(List<ItemDaConta> itens)
        {
            esquerda.Listar(itens);
            itens.Add(Operador(operador));
            direita.Listar(itens);
        }
    }

    private sealed class NoFuncao(string nome, IReadOnlyList<No> argumentos) : No
    {
        public string Nome => nome;
        public IReadOnlyList<No> Argumentos => argumentos;

        public override string Escrever() =>
            new StringBuilder(nome).Append('(').AppendJoin(", ", argumentos.Select(a => a.Escrever())).Append(')').ToString();

        public override void Listar(List<ItemDaConta> itens)
        {
            itens.Add(new(TipoDeItem.Funcao, nome));
            itens.Add(Operador("("));
            for (var i = 0; i < argumentos.Count; i++)
            {
                if (i > 0) itens.Add(Operador(","));
                argumentos[i].Listar(itens);
            }
            itens.Add(Operador(")"));
        }
    }
}
```

- [ ] **Passo 4: rodar e ver passar.** O comando do passo 2.

Esperado: `rt28: tudo ok`.

- [ ] **Passo 5: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): ler e escrever a conta das colunas calculadas`.

### Tarefa 2: as contagens na consulta

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs`, `rt25_comparativo.cs`
- Modificar: em `api-new-kpi/Application/Features/Rentabilidade/`: `Dtos/RentabilidadeDtos.cs`,
  `PedidoRentabilidade.cs`, `BlocosDaRentabilidade.cs`, `MontadorRentabilidade.cs`, `RentabilidadeService.cs`,
  `RodapeDaRentabilidade.cs`

**Interfaces:**
- Consome: `CatalogoDaConta.ContagemPor` e `.Contagens` (tarefa 1).
- Produz: `ApuracaoRentabilidadeDto.Contagens` (`IReadOnlyList<string>?`, último parâmetro, padrão `null`);
  `PedidoRentabilidade.Contagens`; no resultado, uma coluna `CONT_<CAMPO>` por contagem, **depois** de todas as
  outras, com o rodapé `null`.

- [ ] **Passo 1: escrever os testes que falham.** O SQL com a contagem contra o do monitor do R56; sem
  contagem, o SQL de hoje; e a contagem nos dois períodos da comparação.

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs`:

```diff
@@ -1,7 +1,12 @@
 #:project ../../../../api-new-kpi/api-new-kpi.csproj
+#:project _apoio/ApoioDaValidacao.csproj
 #:property PublishAot=false
-// rt28 — as colunas calculadas na API (ESPECIFICACAO_COLUNAS_CALCULADAS §4 e §5). Sem banco. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt28/".
+// rt28 — as colunas calculadas na API (ESPECIFICACAO_COLUNAS_CALCULADAS §4 e §5). Sem banco: o SQL é comparado com o do monitor do R56 e
+// o repositório é falso. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt28/".
+using ApoioDaValidacao;
 using Epoca.Kpi.Api.Application.Features.Rentabilidade;
+using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
+using Epoca.Kpi.Api.Domain.Entities;
 
 var falhas = 0;
 void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }
@@ -107,5 +112,51 @@ Console.WriteLine("\nC — o que é recusado");
     Afirmar(Erro(funda)?.Contains("partes demais") == true, "o que a web não leria de volta não é gravado");
 }
 
+// ── D. O SQL com contagem ─────────────────────────────────────────────────────────────────────────────────
+Console.WriteLine("\nD — o SQL da apuração");
+{
+    var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };
+    var hoje = new DateOnly(2026, 12, 21);
+    var r01 = Cenarios.Carregar()["R01"];
+    ConsultaMontada Montar(ApuracaoRentabilidadeDto dto, AcessosDaRentabilidade? a = null, OpcoesDaMontagem? o = null) =>
+        MontadorRentabilidade.Montar(PedidoRentabilidade.De(dto).Valor!, a ?? AcessosDaRentabilidade.Total, hoje, o ?? new OpcoesDaMontagem(33.516m, false, ""));
+
+    // O R56 é o R01 com a contagem de clientes (FORM_2466) e uma conta (FORM_2469), que na web é feita na tela.
+    var monitor = File.ReadAllText($"{Cenarios.Pasta}/referencia-oficial/R56/monitor.txt").ReplaceLineEndings("\n");
+    var inicio = monitor.IndexOf(" select \n        '' as Rank,", StringComparison.Ordinal);
+    var esperado = monitor[inicio..monitor.IndexOf("\n\nElapsed time", inicio, StringComparison.Ordinal)]
+        .Replace(" , ( RECEITA_LIQUIDA - CMV_LIQ) as FORM_2469\n", "").Replace("FORM_2466", "CONT_CODCLI");
+    var comContagem = Montar(r01 with { Contagens = ["codcli"] });
+    var (igual, relato) = Golden.Comparar(esperado, epoca.Aplicar(comContagem.Sql));
+    Afirmar(igual, "R56: o SQL da 9815 com a contagem de clientes", relato);
+    Afirmar(comContagem.Colunas[^1] is { Chave: "CONT_CODCLI", Rotulo: "Clientes", Tipo: TipoDeColuna.Quantidade, Casas: 0 }, "a contagem é a última coluna");
+
+    // Que ele é o de antes, letra por letra, quem prova são os golden tests rt05 a rt08.
+    Afirmar(!Montar(r01).Sql.Contains("CONT_") && Montar(r01 with { Contagens = [] }).Sql == Montar(r01).Sql, "sem contagem, o SQL não muda");
+
+    var duas = Montar(r01 with { Contagens = ["CODPROD", "CODCLI", "CODPROD"] });
+    Afirmar(duas.Colunas.TakeLast(2).Select(c => c.Chave).SequenceEqual(["CONT_CODCLI", "CONT_CODPROD"]), "repetida entra uma vez, na ordem do catálogo");
+    Afirmar(duas.Sql.Split("COUNT(DISTINCT CODPROD)").Length == 2, "e é contada uma vez no SQL");
+
+    // Com o LB_DE calculado na API, a lista do SELECT externo termina sem vírgula: a contagem tem de vir logo depois.
+    var semLbDe = Montar(r01 with { Contagens = ["CODCLI"] }, null, new OpcoesDaMontagem(null, true, "")).Sql;
+    Afirmar(System.Text.RegularExpressions.Regex.IsMatch(semLbDe, @"QDECX\s+, CONT_CODCLI\s+FROM"), "com o %Desp em paralelo, sem vírgula dupla nem faltando");
+
+    var comEstoque = Montar(r01 with { Agrupamentos = ["produto"], Contagens = ["CODPROD"] });
+    Afirmar(comEstoque.TemEstoque && comEstoque.Colunas[^1].Chave == "CONT_CODPROD"
+        && System.Text.RegularExpressions.Regex.IsMatch(comEstoque.Sql, @"as CONT_CODPROD\s+, sum\(nvl\(VLCUSTOREP,0\)\) as vlestoque"), "com estoque, a contagem vem antes dele");
+    foreach (var c in CatalogoDaConta.Contagens)
+        Afirmar(Montar(r01 with { Agrupamentos = ["produto"], Contagens = [c.Campo] }).Sql.Contains($"( COUNT(DISTINCT {c.Campo}) ) as CONT_{c.Campo}"), $"conta {c.Campo}");
+
+    var recusa = PedidoRentabilidade.De(r01 with { Contagens = ["CPF"] });
+    Afirmar(recusa.Falha && recusa.Erro == "Contagem desconhecida: \"CPF\".", "campo fora da lista é recusado");
+    Afirmar(PedidoRentabilidade.De(r01 with { Contagens = [null!] }).Falha, "campo nulo também");
+
+    // O rodapé: distintos não se somam.
+    Coluna[] colunas = [new("CODRCA", "RCA", TipoDeColuna.Texto, 0, null), CatalogoDeColunas.Metricas[0], CatalogoDaConta.ColunaDa(CatalogoDaConta.Contagens[0])];
+    var rodape = RodapeDaRentabilidade.Calcular(colunas, [["1", 10m, 91m], ["2", 5m, 32m]]);
+    Afirmar(rodape is [null, 15m, null], "a contagem não tem total", string.Join(" | ", rodape.Select(v => v ?? "null")));
+}
+
 Console.WriteLine(falhas == 0 ? "\nrt28: tudo ok" : $"\nrt28: {falhas} falha(s)");
 return falhas == 0 ? 0 : 1;
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt25_comparativo.cs`:

```diff
@@ -163,6 +163,14 @@ Console.WriteLine("D — o resultado do comparativo, pelo serviço");
     Afirmar(r.FiltroAplicado.Comparacao == outubro, "o filtroAplicado traz o segundo período");
     Afirmar(repo.Chamadas.Count(x => x == "pccontroi") == 1, "os acessos são lidos uma vez só");
 
+    // As contagens das colunas calculadas: nos dois períodos, zero na linha que só o outro tem, e sem total.
+    var (sk, rk, _) = Montar();
+    var k = Resultado(await Apurar(sk, Pedido(outubro) with { Contagens = ["CODCLI"] }));
+    Afirmar(rk.Sqls.Count(q => q.Contains("COUNT(DISTINCT CODCLI)")) == 2 && k.Colunas[^1].Chave == "CONT_CODCLI", "a contagem vai nas duas apurações");
+    Afirmar(k.Linhas.Select(l => l[^1]).SequenceEqual([10m, 20m, 0m]) && k.Comparacao!.Linhas.Select(l => l[^1]).SequenceEqual([100m, 0m, 200m]),
+        "cada período com a sua, e zero onde não houve movimento", string.Join(" ", k.Linhas.Concat(k.Comparacao.Linhas).Select(l => l[^1])));
+    Afirmar(k.Rodape[^1] is null && k.Comparacao.Rodape[^1] is null, "sem total em nenhum dos dois");
+
     var (sx, rx, _) = Montar();
     await Apurar(sx, Pedido(outubro, "fornecprinc") with { FornecedorExclusivo = true });
     var comExclusivo = rx.Sqls.Where(q => q.Contains("RECEITA_LIQUIDA")).ToList();
```

- [ ] **Passo 2: rodar e ver falhar.** O comando do passo 2 da tarefa 1.

Esperado: `CS0117`, `ApuracaoRentabilidadeDto` sem `Contagens`.

- [ ] **Passo 3: o pedido, o SQL, o resultado e o rodapé.**

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs`:

```diff
@@ -13,6 +13,8 @@ namespace Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
 /// ("197, 198"); no %ICMS, itens separados por <c>;</c> e decimal com vírgula ou ponto ("12,5; 7").</param>
 /// <param name="FornecedorExclusivo">subopção do fornecedor principal; só vale com <c>fornecprinc</c> agrupado.</param>
 /// <param name="Comparacao">o segundo período do comparativo (ESPECIFICACAO_COMPARATIVO §4.2); <c>null</c> = a apuração normal.</param>
+/// <param name="Contagens">os campos que as colunas calculadas da pessoa contam (<c>CODCLI</c>, <c>CODPROD</c>…); cada um vira uma coluna
+/// <c>CONT_…</c> do resultado. <c>null</c> ou vazio = nenhum.</param>
 public sealed record ApuracaoRentabilidadeDto(
     IReadOnlyList<string> Filiais, DateOnly? Inicio, DateOnly? Fim,
     string TipoAnalise,                    // faturamento | venda | so-devolucao | resultado
@@ -25,7 +27,8 @@ public sealed record ApuracaoRentabilidadeDto(
     IReadOnlyDictionary<string, string> Filtros,
     int LimiteGrafico,
     bool FornecedorExclusivo = false,
-    PeriodoDto? Comparacao = null) : IPedidoComFiliais;
+    PeriodoDto? Comparacao = null,
+    IReadOnlyList<string>? Contagens = null) : IPedidoComFiliais;
 
 /// <summary>Um intervalo de datas como chega da tela, ainda sem validar.</summary>
 public sealed record PeriodoDto(DateOnly? Inicio, DateOnly? Fim);
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/PedidoRentabilidade.cs`:

```diff
@@ -28,6 +28,9 @@ public sealed record PedidoRentabilidade(
     bool FornecedorExclusivo = false,
     Periodo? Comparacao = null)
 {
+    /// <summary>Os campos a contar sem repetir, na ordem do catálogo; vazio = nenhum, e o SQL é o da 9815 sem coluna calculada.</summary>
+    public IReadOnlyList<Contagem> Contagens { get; init; } = [];
+
     /// <summary>
     /// Quantos códigos cabem num <c>IN</c> do Oracle (acima, ORA-01795). É o limite de um filtro digitado; as listas que vêm do banco
     /// — PCLIB e Exclusivo — não passam pelo <see cref="De"/>, e o montador as divide em blocos deste tamanho.
@@ -128,6 +131,10 @@ public sealed record PedidoRentabilidade(
             if (itens.Count > 0) filtros[chave] = itens;
         }
 
+        foreach (var campo in dto.Contagens ?? [])
+            if (CatalogoDaConta.ContagemPor(campo) is null) return Recusa($"Contagem desconhecida: \"{campo}\".");
+        var contagens = CatalogoDaConta.Contagens.Where(c => (dto.Contagens ?? []).Contains(c.Campo, StringComparer.OrdinalIgnoreCase)).ToList();
+
         if (dto.FornecedorExclusivo && !agrupamentos.Any(d => d.Chave == "fornecprinc"))
             return Recusa("A opção Exclusivo só vale com o agrupamento Fornec. princ. marcado.");
 
@@ -146,7 +153,7 @@ public sealed record PedidoRentabilidade(
             filiais, inicio, fim, tipo, faturado && !naoFaturado, naoFaturado && !faturado, especial,
             dto.FCont, dto.DeduzirDevolucao, dto.Ckt,
             tiposCliente.Count == 1 ? tiposCliente[0] : null,
-            tiposVenda, agrupamentos, filtros, dto.LimiteGrafico, dto.FornecedorExclusivo, comparacao));
+            tiposVenda, agrupamentos, filtros, dto.LimiteGrafico, dto.FornecedorExclusivo, comparacao) { Contagens = contagens });
     }
 
     /// <summary>
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/BlocosDaRentabilidade.cs`:

```diff
@@ -615,6 +615,23 @@ public static class BlocosDaRentabilidade
             : throw new InvalidOperationException($"O trecho esperado aparece {achados} vez(es) no bloco, e deveria aparecer uma: {de}");
     }
 
+    // ── Contagens das colunas calculadas (R56) ───────
+
+    /// <summary>
+    /// As contagens no agregador, depois das somas e antes do estoque (UBase.pas:16175-16190): <c>, ( COUNT(DISTINCT CODCLI) ) as
+    /// CONT_CODCLI</c>. É o SQL do R56, com <c>CONT_&lt;campo&gt;</c> no lugar do <c>FORM_&lt;código&gt;</c> da 9815. <c>null</c> sem contagem.
+    /// </summary>
+    public static string? ContagensDoAgregador(IReadOnlyList<Contagem> contagens) => Contagens(contagens,
+        c => $" , ( COUNT(DISTINCT {c.Campo}) ) as {CatalogoDaConta.PrefixoDaContagem}{c.Campo}");
+
+    /// <summary>O repasse das contagens no SELECT médio e no externo, no fim da lista de cada um (UBase.pas:16046-16056 e 15885-15895).
+    /// <c>null</c> sem contagem.</summary>
+    public static string? RepasseDasContagens(IReadOnlyList<Contagem> contagens) => Contagens(contagens,
+        c => $" , {CatalogoDaConta.PrefixoDaContagem}{c.Campo}");
+
+    private static string? Contagens(IReadOnlyList<Contagem> contagens, Func<Contagem, string> linha) =>
+        contagens.Count == 0 ? null : string.Join("\n", contagens.Select(linha));
+
     // ── Estoque (R22) ────────────────────────────────
 
     /// <summary>As colunas do estoque no SELECT externo, depois do QDE_BNF e antes do resto das métricas (UBase.pas:15869-15870). <c>R22/consulta.sql</c> 5.</summary>
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/MontadorRentabilidade.cs`:

```diff
@@ -85,16 +85,19 @@ public static class MontadorRentabilidade
                 : acessos.VeDespesas
                     ? Blocos.LbMenosDespesas(opcoes.PercentualNoSql is { } desp ? Percentual(desp) : "0")
                     : Blocos.LbMenosDespesasSemPercentual,
+            Blocos.RepasseDasContagens(pedido.Contagens),
 
             Blocos.SelectMedio,
             Blocos.AgrupamentoDoSelectMedio(string.Join(", ", agrupar.Select(c => "A." + c))),
             Blocos.MetricasDoSelectMedio,
             temEstoque ? Blocos.EstoqueDoSelectMedio : null,
             Blocos.MetricasFinaisDoSelectMedio,
+            Blocos.RepasseDasContagens(pedido.Contagens),
 
             Blocos.Agregador,
             Blocos.AgrupamentoDoAgregador(colunas),
             Blocos.SomasDoAgregador,
+            Blocos.ContagensDoAgregador(pedido.Contagens),
             temEstoque ? Blocos.EstoqueDoAgregador : null,
             Blocos.AberturaDosRamos,
             string.Join("\n" + Blocos.UniaoDosRamos + "\n", Ramos(pedido, literais, acessos, opcoes.Hint)),
@@ -111,7 +114,9 @@ public static class MontadorRentabilidade
         // Os blocos trazem a quebra de linha do arquivo-fonte (CRLF no Windows, LF no Docker); o SQL
         // sai igual nos dois.
         var sql = string.Join("\n", partes.Where(p => p is not null)).ReplaceLineEndings("\n");
-        return new ConsultaMontada(sql, ColunasDaGrade(acessos, temEstoque, pedido.Tipo), temEstoque,
+        IReadOnlyList<Coluna> metricas =
+            [.. ColunasDaGrade(acessos, temEstoque, pedido.Tipo), .. pedido.Contagens.Select(CatalogoDaConta.ColunaDa)];
+        return new ConsultaMontada(sql, metricas, temEstoque,
             temEstoque ? DataDoEstoque(pedido.Fim, hoje) : null);
     }
 
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/RentabilidadeService.cs`:

```diff
@@ -392,5 +392,6 @@ public sealed class RentabilidadeService
             f => string.Join(CatalogoDeDimensoes.Por(f.Key)?.Filtro == TipoDeFiltro.Decimal ? ";" : ",", f.Value)),
         p.LimiteGrafico,
         fornecedorExclusivo,
-        p.Comparacao is { } c ? new PeriodoDto(c.Inicio, c.Fim) : null);
+        p.Comparacao is { } c ? new PeriodoDto(c.Inicio, c.Fim) : null,
+        p.Contagens.Count == 0 ? null : [.. p.Contagens.Select(x => x.Campo)]);
 }
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/RodapeDaRentabilidade.cs`:

```diff
@@ -52,6 +52,8 @@ public static class RodapeDaRentabilidade
                 "PUNIT_MED" or "PUNIT_MED_CX" or "LB_DE" => null,
                 // %P. RL e %P. Est. são somas das linhas (100 ± arredondamento: no R22, 100,0003 na %P. RL e 100,0001 na %P. Est.).
                 _ when c.Tipo == TipoDeColuna.Texto => null,
+                // Somar os clientes de cada linha contaria duas vezes quem compra de duas.
+                _ when c.Chave.StartsWith(CatalogoDaConta.PrefixoDaContagem, StringComparison.Ordinal) => null,
                 _ => Soma(c.Chave),
             };
         }
```

- [ ] **Passo 4: rodar e ver passar.** O `rt28` sozinho; depois, dois de cada vez, os que comparam o SQL e o
  resultado: `rt05` a `rt12`, `rt16` e `rt25`. São eles que provam que, sem contagem, a consulta não mudou uma
  letra.

```bash
dotnet run --no-cache docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs -p:BaseOutputPath="$TEMP/rt28/"
```

```bash
um(){ f=$(ls docs/rotinas/9815-rentabilidade/validacao/$1_*.cs | head -1); dotnet run --no-cache "$f" -p:BaseOutputPath="$TEMP/$1/" > "$TEMP/$1.txt" 2>&1; echo "$1 saída $?"; }; export -f um; printf '%s\n' rt05 rt06 rt07 rt08 rt09 rt10 rt11 rt12 rt16 rt25 | xargs -P 2 -I{} bash -c 'um {}'
```

Esperado: `rt28: tudo ok` e `saída 0` nos dez.

- [ ] **Passo 5: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): contar clientes, produtos e outros campos na apuração`.

### Tarefa 3: a leitura da tabela

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs`
- Modificar: `api-new-kpi/Application/Common/Bases/OpcaoDeBase.cs`, `RegistroDeBases.cs`,
  `api-new-kpi/Domain/Entities/BaseConfigurada.cs`, `api-new-kpi/appsettings.json`,
  `api-new-kpi/Application/Features/Rentabilidade/RentabilidadeModule.cs`
- Criar: `FormulaGravada`, `IColunasCalculadasRepository`, `ColunasCalculadasQueries`,
  `ColunasCalculadasRepository`, `ColunasCalculadasDtos`, `ColunasCalculadasService` e
  `ColunasCalculadasController`

**Interfaces:**
- Consome: `ContaDaColuna.DoTexto` e `CatalogoDaConta` (tarefa 1).
- Produz: `GET /api/rentabilidade/colunas-calculadas` → `ColunasCalculadasDto(Disponivel, Calculadas, Colunas,
  Contagens)`; cada calculada é `ColunaCalculadaDto(Codigo, Nome, Ativa, SoNaWeb, Itens, TextoOriginal)`, e
  cada parte, `{"tipo":"coluna","valor":"LB"}`. `BaseConfigurada.ColunasCalculadas : bool`.

- [ ] **Passo 1: escrever o teste que falha.**

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs`:

```diff
@@ -4,9 +4,11 @@
 // rt28 — as colunas calculadas na API (ESPECIFICACAO_COLUNAS_CALCULADAS §4 e §5). Sem banco: o SQL é comparado com o do monitor do R56 e
 // o repositório é falso. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt28/".
 using ApoioDaValidacao;
+using Epoca.Kpi.Api.Application.Common.Bases;
 using Epoca.Kpi.Api.Application.Features.Rentabilidade;
 using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
 using Epoca.Kpi.Api.Domain.Entities;
+using Epoca.Kpi.Api.Domain.Interfaces;
 
 var falhas = 0;
 void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }
@@ -158,5 +160,46 @@ Console.WriteLine("\nD — o SQL da apuração");
     Afirmar(rodape is [null, 15m, null], "a contagem não tem total", string.Join(" | ", rodape.Select(v => v ?? "null")));
 }
 
+// ── E. As colunas da pessoa ───────────────────────────────────────────────────────────────────────────────
+Console.WriteLine("\nE — as colunas de quem está logado");
+{
+    var repo = new TabelaFalsa();
+    repo.Linhas.AddRange([
+        (4893, new FormulaGravada { CodFormula = 2466, CodRotina = 9815, Formula = " COUNT(DISTINCT CODCLI) ", NomeCampo = "Clientes ", Ativo = "S" }),
+        (4893, new FormulaGravada { CodFormula = 2470, CodRotina = -9815, Formula = "RECEITA_LIQUIDA / NULLIF(COUNT(DISTINCT CODCLI), 0)", NomeCampo = "Venda/cliente", Ativo = "S" }),
+        (4893, new FormulaGravada { CodFormula = 2471, CodRotina = 9815, Formula = "(Venda_Liq+VLST_LIQ)", NomeCampo = null, Ativo = null }),
+        (144, new FormulaGravada { CodFormula = 2472, CodRotina = 9815, Formula = "LB", NomeCampo = "de outro", Ativo = "S" }),
+    ]);
+    var r = await new ColunasCalculadasService(repo, new BaseFalsa(true)).ListarAsync(4893);
+    Afirmar(r.Disponivel && r.Calculadas.Select(c => c.Codigo).SequenceEqual([2466, 2470, 2471]), "só as dela, na ordem do código");
+    Afirmar(r.Calculadas[0] is { Nome: "Clientes", Ativa: true, SoNaWeb: false, TextoOriginal: null, Itens: [{ Tipo: "contagem", Valor: "CODCLI" }] }, "a contagem da 9815");
+    Afirmar(r.Calculadas[1] is { SoNaWeb: true, Itens: [{ Tipo: "coluna" }, { Tipo: "operador", Valor: "/" }, { Tipo: "contagem" }] }, "a que só a web entende");
+    Afirmar(r.Calculadas[2] is { Nome: "", Ativa: false, Itens: null, TextoOriginal: "(Venda_Liq+VLST_LIQ)" }, "a que a web não lê vem com o texto; ATIVO nulo é desativada");
+    Afirmar(r.Colunas.Count == 20 && r.Contagens.Count == 25, "o que uma conta pode usar");
+    Afirmar(r.Colunas.Where(c => c.PrecisaDeCusto).Select(c => c.Chave).SequenceEqual(["CMV", "CMV_DEV", "CMV_LIQ", "LB", "PERC_LB", "MKP"]), "as seis que pedem o acesso 15");
+
+    var desligada = await new ColunasCalculadasService(repo, new BaseFalsa(false)).ListarAsync(4893);
+    Afirmar(desligada is { Disponivel: false, Calculadas.Count: 0 } && repo.Leituras == 1, "base sem a tabela: nada, e sem consultar");
+    Afirmar(!new BaseConfigurada("x", "X", "", new RegrasDaBase()).ColunasCalculadas && !new OpcaoDeBase().ColunasCalculadas, "a chave nasce desligada");
+}
+
 Console.WriteLine(falhas == 0 ? "\nrt28: tudo ok" : $"\nrt28: {falhas} falha(s)");
 return falhas == 0 ? 0 : 1;
+
+sealed class BaseFalsa(bool ligada) : IBaseAtual
+{
+    public BaseConfigurada Base { get; } = new("teste", "Base de teste", "", new RegrasDaBase(), colunasCalculadas: ligada);
+}
+
+/// <summary>A TAB_GER_FORMULA em memória, com a matrícula de cada linha.</summary>
+sealed class TabelaFalsa : IColunasCalculadasRepository
+{
+    public List<(int Matricula, FormulaGravada Linha)> Linhas { get; } = [];
+    public int Leituras { get; private set; }
+
+    public Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken cancellationToken)
+    {
+        Leituras++;
+        return Task.FromResult<IReadOnlyList<FormulaGravada>>([.. Linhas.Where(l => l.Matricula == matricula).Select(l => l.Linha).OrderBy(l => l.CodFormula)]);
+    }
+}
```

- [ ] **Passo 2: rodar e ver falhar.** O comando do passo 2 da tarefa 1.

Esperado: `CS0246` em `FormulaGravada` e `IColunasCalculadasRepository`.

- [ ] **Passo 3: a chave da base.**

**Modificar** `api-new-kpi/Application/Common/Bases/OpcaoDeBase.cs`:

```diff
@@ -14,4 +14,10 @@ public sealed class OpcaoDeBase
     /// existe. Ausente vale <c>false</c>. Ver docs/plataforma/PREFERENCIAS.md.
     /// </summary>
     public bool PreferenciasNoBanco { get; set; }
+
+    /// <summary>
+    /// Liga as colunas calculadas da Rentabilidade, que leem e gravam na <c>TAB_GER_FORMULA</c> da 9815. Só onde a tabela existe e
+    /// o usuário da API pode gravar nela. Ausente vale <c>false</c>.
+    /// </summary>
+    public bool ColunasCalculadas { get; set; }
 }
```

**Modificar** `api-new-kpi/Application/Common/Bases/RegistroDeBases.cs`:

```diff
@@ -54,7 +54,7 @@ public sealed partial class RegistroDeBases
             }
 
             lista.Add(new BaseConfigurada(
-                id, opcao.Rotulo.Trim(), conexao, opcao.Regras, opcao.PreferenciasNoBanco));
+                id, opcao.Rotulo.Trim(), conexao, opcao.Regras, opcao.PreferenciasNoBanco, opcao.ColunasCalculadas));
         }
 
         Disponiveis = lista;
```

**Modificar** `api-new-kpi/Domain/Entities/BaseConfigurada.cs`:

```diff
@@ -10,13 +10,15 @@ public sealed class BaseConfigurada
         string rotulo,
         string connectionString,
         RegrasDaBase regras,
-        bool preferenciasNoBanco = false)
+        bool preferenciasNoBanco = false,
+        bool colunasCalculadas = false)
     {
         Id = id;
         Rotulo = rotulo;
         ConnectionString = connectionString;
         Regras = regras;
         PreferenciasNoBanco = preferenciasNoBanco;
+        ColunasCalculadas = colunasCalculadas;
     }
 
     /// <summary>O identificador estável (<c>Epoca</c>, <c>MinasRural</c>) — vai no token.</summary>
@@ -38,6 +40,12 @@ public sealed class BaseConfigurada
     /// </summary>
     public bool PreferenciasNoBanco { get; }
 
+    /// <summary>
+    /// Se as colunas calculadas da Rentabilidade valem nesta base (a <c>TAB_GER_FORMULA</c> da 9815). Desligada, a API não consulta
+    /// a tabela e a tela não mostra o botão.
+    /// </summary>
+    public bool ColunasCalculadas { get; }
+
     /// <summary>
     /// Só o id. O <c>ToString</c> padrão de um objeto sem este método é o nome do tipo, mas o
     /// de um <c>record</c> imprimiria todos os membros — incluída a string de conexão, no dia
```

**Modificar** `api-new-kpi/appsettings.json`:

```diff
@@ -15,6 +15,7 @@
     "Epoca": {
       "Rotulo": "Época Distribuição",
       "PreferenciasNoBanco": true,
+      "ColunasCalculadas": false,
       "Regras": {
         "SecaoSemCusto": 1601,
         "DepartamentoForaDoEstoque": 16,
@@ -37,6 +38,7 @@
     "MinasRural": {
       "Rotulo": "Minas Rural",
       "PreferenciasNoBanco": true,
+      "ColunasCalculadas": false,
       "Regras": {
         "SecaoSemCusto": 1401,
         "DepartamentoForaDoEstoque": 14,
```

- [ ] **Passo 4: a linha, o repositório, o serviço e a rota.**

**Criar** `api-new-kpi/Domain/Entities/FormulaGravada.cs`:

```csharp
namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// Uma linha da <c>TAB_GER_FORMULA</c>, a tabela da 9815 onde moram as colunas calculadas de cada usuário. Os textos vêm como
/// estão: quem os interpreta é o <c>ContaDaColuna</c>.
/// </summary>
public sealed record FormulaGravada
{
    /// <summary>O <c>CODROTINA</c> das fórmulas que a 9815 lê.</summary>
    public const int RotinaDa9815 = 9815;

    /// <summary>
    /// O <c>CODROTINA</c> das que só a web entende (contagem dentro de uma conta). Negativo: nunca será o de uma rotina, e a 9815, que
    /// filtra <c>codrotina = 9815</c>, não as enxerga.
    /// </summary>
    public const int RotinaSoDaWeb = -9815;

    public int CodFormula { get; init; }
    public int CodRotina { get; init; }
    public string? Formula { get; init; }
    public string? NomeCampo { get; init; }

    /// <summary><c>S</c> = ativa; qualquer outra coisa, inclusive nulo, é desativada, como na 9815.</summary>
    public string? Ativo { get; init; }
}
```

**Criar** `api-new-kpi/Domain/Interfaces/IColunasCalculadasRepository.cs`:

```csharp
using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Domain.Interfaces;

/// <summary>
/// As colunas calculadas na <c>TAB_GER_FORMULA</c>, na base da sessão. A tabela é da 9815, que continua lendo e gravando nela; todo
/// método recebe a matrícula, e nenhum toca em fórmula de outra pessoa nem de outra rotina.
/// </summary>
public interface IColunasCalculadasRepository
{
    /// <summary>As fórmulas da pessoa, ativas ou não, na ordem do código.</summary>
    Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken cancellationToken);
}
```

**Criar** `api-new-kpi/Infrastructure/Persistence/Queries/ColunasCalculadasQueries.cs`:

```csharp
using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// A <c>TAB_GER_FORMULA</c> (do <c>EPCTI</c>, não é tabela do Winthor), com bind posicional: a ordem dos <c>Add</c> no repositório é a
/// dos marcadores. A rotina entra como literal porque é constante do código.
/// </summary>
public static class ColunasCalculadasQueries
{
    private static readonly string Rotinas = $"({FormulaGravada.RotinaDa9815}, {FormulaGravada.RotinaSoDaWeb})";

    /// <summary>Bind: <c>:matricula</c>.</summary>
    public static readonly string Listar = $"""
        SELECT CODFORMULA AS CodFormula, CODROTINA AS CodRotina, FORMULA AS Formula, NOME_CAMPO AS NomeCampo, ATIVO AS Ativo
          FROM TAB_GER_FORMULA
         WHERE MATRICULA = :matricula
           AND CODROTINA IN {Rotinas}
         ORDER BY CODFORMULA
        """;
}
```

**Criar** `api-new-kpi/Infrastructure/Persistence/Repositories/ColunasCalculadasRepository.cs`:

```csharp
using Dapper;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Context;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

namespace Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;

/// <inheritdoc cref="IColunasCalculadasRepository"/>
public sealed class ColunasCalculadasRepository : IColunasCalculadasRepository
{
    private const int TempoLimiteSegundos = 10;

    private readonly IOracleConnectionFactory _conexoes;

    public ColunasCalculadasRepository(IOracleConnectionFactory conexoes) => _conexoes = conexoes;

    public async Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken cancellationToken)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var linhas = await conexao.QueryAsync<FormulaGravada>(new CommandDefinition(
            ColunasCalculadasQueries.Listar, new { matricula }, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken));
        return linhas.ToList();
    }
}
```

**Criar** `api-new-kpi/Application/Features/Rentabilidade/Dtos/ColunasCalculadasDtos.cs`:

```csharp
namespace Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

/// <summary>Uma parte da conta em JSON: <c>{"tipo":"coluna","valor":"LB"}</c>. <c>Tipo</c>: <c>coluna</c>, <c>contagem</c>,
/// <c>numero</c>, <c>operador</c> ou <c>funcao</c> (<see cref="ItemDaConta"/>).</summary>
public sealed record ItemDaContaDto(string Tipo, string Valor)
{
    public static ItemDaContaDto De(ItemDaConta item) => new(item.Tipo.ToString().ToLowerInvariant(), item.Valor);
}

/// <summary>Uma coluna calculada da pessoa.</summary>
/// <param name="Nome">o <c>NOME_CAMPO</c> como está na tabela; vazio se nulo. O que a tela mostra no lugar de "NOVOCAMPO" é dela.</param>
/// <param name="SoNaWeb">a 9815 não a executa, e por isso não a mostra.</param>
/// <param name="Itens">a conta em partes; <c>null</c> quando a web não lê a fórmula, e então vem o <paramref name="TextoOriginal"/>.</param>
public sealed record ColunaCalculadaDto(
    int Codigo, string Nome, bool Ativa, bool SoNaWeb, IReadOnlyList<ItemDaContaDto>? Itens, string? TextoOriginal);

/// <summary>Uma coluna da grade que a conta pode usar.</summary>
/// <param name="PrecisaDeCusto">só a vê quem tem o acesso 15.</param>
public sealed record ColunaDaContaDto(string Chave, string Rotulo, bool PrecisaDeCusto);

/// <summary>Um campo que se pode contar.</summary>
public sealed record ContagemDaContaDto(string Campo, string Rotulo);

/// <summary>A resposta do <c>GET /api/rentabilidade/colunas-calculadas</c>.</summary>
/// <param name="Disponivel">a base guarda colunas calculadas (<c>Bases:&lt;Id&gt;:ColunasCalculadas</c>). Desligada, a tela não mostra
/// o botão, e a API nem consulta a tabela.</param>
public sealed record ColunasCalculadasDto(
    bool Disponivel,
    IReadOnlyList<ColunaCalculadaDto> Calculadas,
    IReadOnlyList<ColunaDaContaDto> Colunas,
    IReadOnlyList<ContagemDaContaDto> Contagens);
```

**Criar** `api-new-kpi/Application/Features/Rentabilidade/ColunasCalculadasService.cs`:

```csharp
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// As colunas calculadas de quem está logado (ESPECIFICACAO_COLUNAS_CALCULADAS): lê da <c>TAB_GER_FORMULA</c>, a mesma tabela da 9815,
/// para quem já tem coluna lá continuar com ela aqui.
/// </summary>
public sealed class ColunasCalculadasService
{
    private readonly IColunasCalculadasRepository _repositorio;
    private readonly IBaseAtual _baseAtual;

    public ColunasCalculadasService(IColunasCalculadasRepository repositorio, IBaseAtual baseAtual)
    {
        _repositorio = repositorio;
        _baseAtual = baseAtual;
    }

    /// <summary>As colunas da pessoa e o que uma conta pode usar. Base sem a tabela: nada, e sem consultar.</summary>
    public async Task<ColunasCalculadasDto> ListarAsync(int matricula, CancellationToken cancellationToken = default)
    {
        if (!_baseAtual.Base.ColunasCalculadas) return new ColunasCalculadasDto(false, [], [], []);

        var gravadas = await _repositorio.ListarAsync(matricula, cancellationToken);
        return new ColunasCalculadasDto(
            true,
            [.. gravadas.Select(ComoDto)],
            [.. CatalogoDaConta.Colunas.Select(c => new ColunaDaContaDto(c.Chave, c.Rotulo, c.Acesso == 15))],
            [.. CatalogoDaConta.Contagens.Select(c => new ContagemDaContaDto(c.Campo, c.Rotulo))]);
    }

    private static ColunaCalculadaDto ComoDto(FormulaGravada gravada)
    {
        var conta = ContaDaColuna.DoTexto(gravada.Formula);
        return new ColunaCalculadaDto(
            gravada.CodFormula,
            gravada.NomeCampo?.Trim() ?? "",
            gravada.Ativo == "S",
            gravada.CodRotina == FormulaGravada.RotinaSoDaWeb,
            conta is null ? null : [.. conta.Itens.Select(ItemDaContaDto.De)],
            conta is null ? gravada.Formula?.Trim() ?? "" : null);
    }
}
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/RentabilidadeModule.cs`:

```diff
@@ -24,5 +24,7 @@ public sealed class RentabilidadeModule : IModuleInstaller
 
         services.AddScoped<IRentabilidadeRepository, RentabilidadeRepository>();
         services.AddScoped<RentabilidadeService>();
+        services.AddScoped<IColunasCalculadasRepository, ColunasCalculadasRepository>();
+        services.AddScoped<ColunasCalculadasService>();
     }
 }
```

**Criar** `api-new-kpi/Controllers/ColunasCalculadasController.cs`:

```csharp
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Epoca.Kpi.Api.Controllers;

/// <summary>
/// As colunas calculadas da Rentabilidade, por usuário. O acesso é o da tela, e a matrícula vem sempre do token: ninguém lê nem muda a
/// coluna de outra pessoa.
/// </summary>
[ApiController]
[Authorize(Policy = Politicas.Rentabilidade)]
[Route("api/rentabilidade/colunas-calculadas")]
public sealed class ColunasCalculadasController : ControllerBase
{
    private readonly ColunasCalculadasService _servico;

    public ColunasCalculadasController(ColunasCalculadasService servico) => _servico = servico;

    /// <summary>As colunas da pessoa, com a conta em partes, e a lista do que uma conta pode usar.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(ApiResponse<ColunasCalculadasDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken)
    {
        if (SessaoDaRentabilidade.De(User) is not { } sessao) return SemMatricula();
        return Ok(ApiResponse<ColunasCalculadasDto>.Ok(await _servico.ListarAsync(sessao.Matricula, cancellationToken)));
    }

    // 403, e não 401, como nas preferências: um 401 encerraria a sessão no BFF, e entrar de novo não traria a matrícula.
    private ObjectResult SemMatricula() =>
        StatusCode(StatusCodes.Status403Forbidden, ApiResponse<object>.Falha("Sessão sem matrícula. Entre novamente."));
}
```

- [ ] **Passo 5: rodar e ver passar.** O comando do passo 2 da tarefa 1.

Esperado: `rt28: tudo ok`.

- [ ] **Passo 6: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): ler as colunas calculadas da TAB_GER_FORMULA`.

### Tarefa 4: as colunas dentro do resultado

**Arquivos:**
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt29_colunas_calculadas.mjs`
- Criar: `client-new-kpi/lib/rentabilidade/conta.ts`, `colunasCalculadas.ts`
- Modificar: `client-new-kpi/types/rentabilidade.ts`, `client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts`,
  `formato.ts`, `exportar.ts`

**Interfaces:**
- Consome: o JSON do `GET` (tarefa 3) e as colunas `CONT_…` do resultado (tarefa 2).
- Produz:
  - tipos `ItemDaConta`, `ColunaCalculada`, `ColunasCalculadas`; `dica` e `dicaDoTotal` na
    `ColunaRentabilidade`; `contagens` no pedido.
  - `conta.ts`: `textoDoItem`, `textoDaConta`, `interpretar(itens, catalogo): { arvore } | { erro }`,
    `calcular(arvore, valorDe): number | null`.
  - `colunasCalculadas.ts`: `comColunasCalculadas(resultado, dados)`, `contagensDoPedido(dados, veCusto)`,
    `avisoDeContagem(resultado, dados)`, `colunaSemAcesso(itens, catalogo, veCusto)`, `chaveDaCalculada(codigo)`,
    `contaPorExtenso`, `nomeDaColuna`, `temNomeProprio`.
  - `tabelaDaGrade.ts`: `esquecerCalculada(marcadas, chave)`.

- [ ] **Passo 1: escrever o teste que falha.**

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt29_colunas_calculadas.mjs`:

```js
/**
 * rt29 — as colunas calculadas na tela, sem navegador e sem API (ESPECIFICACAO_COLUNAS_CALCULADAS §5 a §7): a conta e as mensagens
 * dela, as colunas no resultado, o rodapé, a comparação de períodos e o Excel.
 *
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt29_colunas_calculadas.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  avisoDeContagem,
  chaveDaCalculada,
  colunaSemAcesso,
  comColunasCalculadas,
  contagensDoPedido,
  nomeDaColuna,
} from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
import { calcular, interpretar, textoDaConta } from "../../../../client-new-kpi/lib/rentabilidade/conta.ts";
import { gerarPlanilha } from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
import { formatar } from "../../../../client-new-kpi/lib/rentabilidade/formato.ts";
import { ordenar } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
import {
  alternarMetrica,
  esquecerCalculada,
  metricasForaDoPadrao,
  metricasVisiveis,
  tabelaDaGrade,
} from "../../../../client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const catalogo = {
  colunas: [
    ["RECEITA_BRUTA", "Receita Bruta"], ["ABAT_DESC", "Abat./Desc."], ["DEVOLUCAO", "Devolução"], ["RECEITA_LIQUIDA", "Receita Líq."],
    ["VLST_LIQ", "ST Liq."], ["CMV_LIQ", "CMV Liq.", true], ["LB", "Lucro Bruto", true], ["QDE", "QDE Fat."], ["QDECX", "QDE CX"],
    ["QDE_DEV", "QDE Dev."], ["pesobruto", "Peso Br."],
  ].map(([chave, rotulo, precisaDeCusto = false]) => ({ chave, rotulo, precisaDeCusto })),
  contagens: [["CODCLI", "Clientes"], ["CODPROD", "Mix"], ["NUMPED", "Pedidos"]].map(([campo, rotulo]) => ({ campo, rotulo })),
};

/** "LB / #CODCLI" em partes, como a API as manda (o mesmo jeito de escrever do rt28). */
const itens = (texto) =>
  texto.split(" ").filter(Boolean).map((v) =>
    v.startsWith("#") ? { tipo: "contagem", valor: v.slice(1) }
    : /^[\d.]+$/.test(v) ? { tipo: "numero", valor: v }
    : /^[-+*/(),]$/.test(v) ? { tipo: "operador", valor: v }
    : ["NULLIF", "DECODE", "TRUNC"].includes(v) ? { tipo: "funcao", valor: v }
    : { tipo: "coluna", valor: v });

// ── A conta ──────────────────────────────────────────────────────────────────
const valores = { RECEITA_BRUTA: 1000, ABAT_DESC: 100, DEVOLUCAO: 50, RECEITA_LIQUIDA: 850, LB: 170, QDE: 10, QDE_DEV: 10, pesobruto: 0, "#CODCLI": 4, VLST_LIQ: null };
const conta = (texto, v = valores) => {
  const r = interpretar(itens(texto), catalogo);
  assert.ok(!("erro" in r), `${texto}: ${r.erro}`);
  return calcular(r.arvore, (i) => v[(i.tipo === "contagem" ? "#" : "") + i.valor] ?? null);
};
eq(conta("RECEITA_BRUTA - ABAT_DESC - DEVOLUCAO"), 850, "da esquerda para a direita");
eq(conta("RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO )"), 850, "parênteses");
eq(conta("RECEITA_BRUTA - ( ABAT_DESC - DEVOLUCAO )"), 950, "parênteses que mudam a conta");
eq(conta("RECEITA_BRUTA + ABAT_DESC * 2 / 4"), 1050, "× e ÷ antes de + e −");
eq(conta("RECEITA_BRUTA / QDE / 5"), 20, "divisões da esquerda para a direita");
eq(conta("QDE * 1.20"), 12, "número com ponto");
eq(conta("- LB * - 2"), 340, "sinal na frente");
eq(conta("5 + 5"), 10, "só números");
eq(conta("RECEITA_LIQUIDA / #CODCLI"), 212.5, "com contagem");
eq(conta("RECEITA_LIQUIDA / pesobruto"), null, "÷ 0 é vazio");
eq(conta("LB + RECEITA_LIQUIDA / ( QDE - QDE_DEV )"), null, "e esvazia a conta inteira");
eq(conta("LB + VLST_LIQ"), null, "valor vazio também");
eq(conta("RECEITA_LIQUIDA / 0.00"), null, "÷ 0,00");
eq(conta("TRUNC ( - 2.7 )"), -2, "TRUNC corta, não arredonda");
eq(conta("NULLIF ( QDE , QDE_DEV )"), null, "NULLIF de iguais");
eq(conta("NULLIF ( QDE , 5 )"), 10, "NULLIF de diferentes");
eq(conta("DECODE ( pesobruto , 0 , 0 , RECEITA_LIQUIDA / pesobruto )"), 0, "o DECODE que há na tabela, com peso zero");
eq(conta("DECODE ( pesobruto , 0 , 0 , RECEITA_LIQUIDA / pesobruto )", { ...valores, pesobruto: 85 }), 10, "e com peso");
eq(conta("DECODE ( QDE , 1 , 100 , 10 , 200 , 300 )"), 200, "segundo caso");
eq(conta("DECODE ( QDE , 1 , 100 )"), null, "nenhum caso e sem o senão");
eq(conta("DECODE ( VLST_LIQ , NULLIF ( 1 , 1 ) , 7 , 8 )"), 7, "no DECODE do Oracle, vazio é igual a vazio");
ok(Math.abs(conta("RECEITA_BRUTA - 999.9") - 0.1) < 1e-9, "decimais");

const erro = (texto) => interpretar(itens(texto), catalogo).erro;
for (const [texto, mensagem] of [
  ["", ""],
  ["RECEITA_LIQUIDA #CODCLI", 'Falta um operador entre "Receita Líq." e "Clientes".'],
  ["LB (", 'Falta um operador entre "Lucro Bruto" e (.'],
  ["( LB + QDE", "Falta fechar o parêntese."],
  ["( LB QDE )", 'Falta um operador entre "Lucro Bruto" e "QDE Fat.".'],
  ["LB )", "Há um parêntese fechado a mais."],
  [")", "Há um parêntese fechado a mais."],
  ["( )", "Falta um valor dentro do parêntese."],
  ["LB /", "Falta um valor depois de ÷."],
  ["( LB + )", "Falta um valor depois de +."],
  ["* LB", "Falta um valor antes de ×."],
  ["LB + / QDE", "Falta um valor entre + e ÷."],
  ["LB , QDE", "Há um ; fora de uma função."],
  ["DECODE ( LB , 0 )", "A função DECODE está incompleta."],
  ["TRUNC", "A função TRUNC está incompleta."],
  ["TRUNC ( LB", "Falta fechar o parêntese."],
]) eq(erro(texto), mensagem, `"${texto}"`);

const texto = (t) => textoDaConta(itens(t), catalogo);
eq(texto("RECEITA_LIQUIDA / #CODCLI"), "Receita Líq. ÷ Clientes", "a conta por extenso");
eq(texto("( RECEITA_LIQUIDA - LB ) / QDE"), "(Receita Líq. − Lucro Bruto) ÷ QDE Fat.", "parênteses colados");
eq(texto("- LB * - 1.5"), "−Lucro Bruto × −1,5", "o sinal fica colado no valor");
eq(texto("DECODE ( pesobruto , 0 , 0 , LB / pesobruto )"), "DECODE(Peso Br.; 0; 0; Lucro Bruto ÷ Peso Br.)", "função");

// ── As colunas no resultado ──────────────────────────────────────────────────
const calculada = (codigo, nome, conta, resto = {}) => ({
  codigo, nome, ativa: true, soNaWeb: false, itens: conta === null ? null : itens(conta), textoOriginal: conta === null ? "SUM(QT*PUNIT)" : null, ...resto,
});
const dados = (...calculadas) => ({ disponivel: true, calculadas, ...catalogo });
const col = (chave, rotulo, tipo, casas = 2) => ({ chave, rotulo, tipo, casas });
const pedido = {
  filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30", tipoAnalise: "faturamento", situacaoVenda: [], clienteEspecial: "nao", fCont: false,
  deduzirDevolucao: true, ckt: false, tiposCliente: ["F", "J"], tiposVenda: [1], agrupamentos: ["rca"], filtros: {}, limiteGrafico: 10,
  fornecedorExclusivo: false, comparacao: null,
};
const resultado = {
  colunas: [
    col("RCA", "RCA", "texto", 0), col("RECEITA_LIQUIDA", "Receita Líq.", "valor"), col("LB", "Lucro Bruto", "valor"),
    col("pesobruto", "Peso Br.", "quantidade"), col("CONT_CODCLI", "Clientes", "quantidade", 0),
  ],
  linhas: [["ANA", 3624679.88, 100, 10, 91], ["BIA", -30, 6, 0, 0]],
  rodape: [null, 3624649.88, 106, 10, null],
  percentualDespesas: null, estoqueApuradoEm: null, filtroAplicado: pedido, base: { id: "Epoca", rotulo: "Época Distribuição" }, comparacao: null,
};
{
  const r = comColunasCalculadas(resultado, dados(
    calculada(10, "Clientes ", "#CODCLI"),
    calculada(11, "Venda/cliente", "RECEITA_LIQUIDA / #CODCLI", { soNaWeb: true }),
    calculada(12, "NOVOCAMPO", "RECEITA_LIQUIDA / pesobruto"),
    calculada(13, "Desligada", "LB", { ativa: false }),
    calculada(14, "Ilegível", null),
    calculada(15, "Mix", "#CODPROD"),
    calculada(16, "Sem a coluna", "CMV_LIQ + LB"),
  ));
  eq(r.colunas.map((c) => c.chave), ["RCA", "RECEITA_LIQUIDA", "LB", "pesobruto", "CALC_10", "CALC_11", "CALC_12"], "no fim, na ordem do código, sem a CONT_");
  eq(r.colunas.slice(4).map((c) => [c.rotulo, c.tipo, c.casas]), [["Clientes", "quantidade", 0], ["Venda/cliente", "calculada", 2], ["Receita Líq. ÷ Peso Br.", "calculada", 2]],
    "contagem sem casas, conta com duas, e o NOVOCAMPO com a própria conta");
  eq(r.linhas[0].slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["91", "39.831,65", "362.467,99"], "a primeira linha do R56: 39.831,65 por cliente");
  eq(r.linhas[1].slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["0", "—", "—"], "divisão por zero");
  eq(r.rodape.slice(4), ["", "", 362464.988], "o total refaz a conta; o que usa contagem fica vazio");
  eq(r.rodape.slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["", "", "362.464,99"], "e aparece vazio, não como traço");
  ok(r.colunas[4].dicaDoTotal.startsWith("Sem total") && r.colunas[5].dicaDoTotal && !r.colunas[6].dicaDoTotal, "a razão do total vazio");
  eq(r.colunas[5].dica, "Venda/cliente = Receita Líq. ÷ Clientes", "a conta no title");
  eq(ordenar(r.linhas, 5, "asc").map((l) => l[0]), ["ANA", "BIA"], "o vazio fica no fim da ordenação");
  eq(resultado.linhas[0].length, 5, "o resultado da API não é alterado");

  const semCusto = { ...resultado, colunas: resultado.colunas.filter((c) => c.chave !== "LB"), linhas: resultado.linhas.map((l) => l.toSpliced(2, 1)), rodape: resultado.rodape.toSpliced(2, 1) };
  eq(comColunasCalculadas(semCusto, dados(calculada(1, "A", "LB * 2"), calculada(2, "B", "RECEITA_LIQUIDA * 2"))).colunas.map((c) => c.chave),
    ["RCA", "RECEITA_LIQUIDA", "pesobruto", "CALC_2"], "a conta com custo não aparece para quem não vê o custo");

  const semContagem = { ...resultado, colunas: resultado.colunas.slice(0, 4), linhas: resultado.linhas.map((l) => l.slice(0, 4)), rodape: resultado.rodape.slice(0, 4) };
  ok(comColunasCalculadas(semContagem, dados()) === semContagem && comColunasCalculadas(semContagem, undefined) === semContagem, "sem coluna calculada, o mesmo objeto");
  eq(comColunasCalculadas(resultado, undefined).colunas.length, 4, "a contagem não aparece crua se a lista falhar");
  eq(comColunasCalculadas({ ...resultado, linhas: [], rodape: [null, 0, 0, 0, null] }, dados(calculada(1, "x", "LB / pesobruto"))).rodape.at(-1), null, "sem linhas");

  eq(avisoDeContagem(resultado, dados(calculada(1, "Clientes", "#CODCLI"))), null, "tudo contado: sem aviso");
  eq(avisoDeContagem(resultado, dados(calculada(1, "Mix", "#CODPROD"), calculada(2, "NOVOCAMPO", "#NUMPED / #CODCLI"), calculada(3, "x", "#NUMPED", { ativa: false }))),
    'Apure de novo para ver "Mix" e "Pedidos ÷ Clientes": esta apuração não contou Mix e Pedidos.', "o aviso diz qual coluna e qual contagem");
  eq(avisoDeContagem(resultado, undefined), null, "sem a lista, sem aviso");
}
eq(nomeDaColuna(calculada(1, "", "RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO ) + VLST_LIQ"), catalogo), "Receita Bruta − (Abat./Desc. + Devoluçã…", "título até 40 letras");
eq(nomeDaColuna(calculada(1, "novocampo", null), catalogo), "SUM(QT*PUNIT)", "a que a web não lê mostra o original");

// ── O que a apuração tem de contar ───────────────────────────────────────────
{
  const lista = dados(calculada(1, "a", "#CODCLI"), calculada(2, "b", "LB / #NUMPED"), calculada(3, "c", "QDE / #CODCLI"), calculada(4, "d", "#CODPROD", { ativa: false }), calculada(5, "e", null));
  eq(contagensDoPedido(lista, true), ["CODCLI", "NUMPED"], "as das ativas, cada uma uma vez");
  eq(contagensDoPedido(lista, false), ["CODCLI"], "sem contar para uma coluna que o acesso não mostra");
  eq(contagensDoPedido(undefined, true), [], "sem a lista, nenhuma");
  eq([colunaSemAcesso(itens("QDE + LB"), catalogo, false), colunaSemAcesso(itens("QDE + LB"), catalogo, true), colunaSemAcesso(itens("QDE"), catalogo, false)], ["Lucro Bruto", null, null], "a coluna que falta");
}

// ── Na comparação de períodos ────────────────────────────────────────────────
const comparado = {
  ...resultado,
  filtroAplicado: { ...pedido, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } },
  // Só as métricas, como a API manda.
  comparacao: { linhas: [[1000, 50, 5, 10], [0, 0, 0, 0]], rodape: [1000, 50, 5, null], percentualDespesas: null, estoqueApuradoEm: null },
};
const lista = dados(calculada(10, "Clientes", "#CODCLI"), calculada(11, "Venda/cliente", "RECEITA_LIQUIDA / #CODCLI"));
{
  const r = comColunasCalculadas(comparado, lista);
  eq(r.comparacao.linhas, [[1000, 50, 5, 10, 100], [0, 0, 0, 0, null]], "o outro período, sem a CONT_ e com as contas dele");
  eq(r.comparacao.rodape, [1000, 50, 5, "", ""], "e o rodapé");
  const t = tabelaDaGrade(r, ["LB"]);
  eq(t.grupos.map((g) => [g.rotulo, g.dica]), [["Lucro Bruto", undefined], ["Clientes", "Contagem sem repetir: Clientes"], ["Venda/cliente", "Venda/cliente = Receita Líq. ÷ Clientes"]], "as calculadas entram mesmo com uma escolha guardada");
  const ana = t.linhas[0].slice(4);
  eq(ana.map((v, i) => formatar(v, t.colunas[4 + i])), ["91", "10", "+810,0", "39.831,65", "100,00", "+39.731,6"], "os dois períodos e a variação em %");
  eq(t.rodape.slice(4), ["", "", "", "", "", ""], "sem total nos três");
  eq(t.linhas[1].slice(7).map((v, i) => formatar(v, t.colunas[7 + i])), ["—", "—", ""], "sem número não há variação");
}
{
  const metricas = comColunasCalculadas(comparado, lista).colunas.slice(1);
  eq(metricasVisiveis(metricas, null), ["RECEITA_LIQUIDA", "LB", "CALC_10", "CALC_11"], "no padrão, todas as calculadas");
  const sem10 = alternarMetrica(metricas, null, "CALC_10", false);
  eq(sem10, ["RECEITA_LIQUIDA", "LB", "CALC_11", "-CALC_10"], "a desmarcada fica guardada como desmarcada");
  eq(metricasVisiveis(metricas, sem10), ["RECEITA_LIQUIDA", "LB", "CALC_11"], "e continua fora");
  eq(metricasForaDoPadrao(metricas, sem10), 1, "o balão conta uma");
  eq(metricasVisiveis([...metricas, col("CALC_12", "Nova", "calculada")], sem10).at(-1), "CALC_12", "a criada depois entra marcada");
  eq(alternarMetrica(metricas, sem10, "CALC_10", true), ["RECEITA_LIQUIDA", "LB", "CALC_10", "CALC_11"], "marcar de novo tira a marca");
  const so = ["RECEITA_LIQUIDA", "LB", "CALC_10"].reduce((e, c) => alternarMetrica(metricas, e, c, false), null);
  eq(metricasVisiveis(metricas, so), ["CALC_11"], "dá para ficar só com a calculada");
  eq(alternarMetrica(metricas, so, "CALC_11", false), so, "a última não sai");
  eq(alternarMetrica(metricas.slice(0, 3), sem10, "LB", false), ["RECEITA_LIQUIDA", "CALC_11", "-CALC_10"], "o que não está neste resultado continua guardado");
  eq(esquecerCalculada(sem10, chaveDaCalculada(10)), ["RECEITA_LIQUIDA", "LB", "CALC_11"], "excluir esquece a marca");
  eq(esquecerCalculada(["CALC_9"], "CALC_9"), null, "sem mais nada, volta ao padrão");
  ok(esquecerCalculada(sem10, "CALC_99") === sem10 && esquecerCalculada(null, "CALC_1") === null, "sem marca, nada muda");
}

// ── No Excel ─────────────────────────────────────────────────────────────────
{
  const ExcelJS = createRequire(path.join(raiz, "client-new-kpi", "package.json"))("exceljs");
  const opcoes = {
    dimensoes: [], filiais: [], acessos: { veCusto: true, filtrosTravados: {} },
    padroes: { tipoAnalise: "faturamento", clienteEspecial: "nao", deduzirDevolucao: true, tiposCliente: ["F", "J"], tiposVenda: [1], limiteGrafico: 10 },
  };
  const abrir = async (r, metricas) => {
    const livro = new ExcelJS.Workbook();
    await livro.xlsx.load(await gerarPlanilha(r, metricas, new Date(2026, 11, 28, 10, 0), { opcoes, ordem: null }));
    const linhas = [];
    livro.worksheets[0].eachRow({ includeEmpty: true }, (l) => linhas.push(l.values.slice(1)));
    const topo = linhas.findIndex((l) => l[0] === "Rank");
    return { titulos: linhas[topo], corpo: linhas.slice(topo + 1), celula: (l, c) => livro.worksheets[0].getCell(topo + 1 + l, c) };
  };
  const um = await abrir(comColunasCalculadas(resultado, dados(...lista.calculadas, calculada(12, "NOVOCAMPO", "RECEITA_LIQUIDA / pesobruto"))), null);
  eq(um.titulos.slice(5), ["Clientes", "Venda/cliente", "Receita Líq. ÷ Peso Br."], "os títulos da grade");
  eq(um.corpo[0].slice(5), [91, 3624679.88 / 91, 362467.988], "os números inteiros");
  eq(um.celula(1, 7).numFmt, "#,##0.00;(#,##0.00)", "com duas casas");
  eq([um.celula(2, 7).value, um.celula(2, 8).value], [null, null], "÷ 0: célula vazia, sem traço nem zero");
  eq([um.celula(3, 6).value, um.celula(3, 7).value, um.celula(3, 8).value], [null, null, 362464.988], "o rodapé");
  const dois = await abrir(comColunasCalculadas(comparado, lista), ["LB"]);
  eq(dois.titulos.slice(5), ["Clientes nov/2026", "Clientes out/2026", "Clientes var. %", "Venda/cliente nov/2026", "Venda/cliente out/2026", "Venda/cliente var. %"], "na comparação, as três de cada uma");
}

console.log(`rt29: ${n} verificações ok`);
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt29_colunas_calculadas.mjs
```

Esperado: `ERR_MODULE_NOT_FOUND` com `colunasCalculadas.ts`.

- [ ] **Passo 3: os tipos, a conta e as colunas.**

**Modificar** `client-new-kpi/types/rentabilidade.ts`:

```diff
@@ -50,14 +50,23 @@ export interface ApuracaoRentabilidade {
   fornecedorExclusivo: boolean;
   /** O segundo período, na comparação; `null` na apuração de um período só. */
   comparacao: ComparacaoDoPedido | null;
+  /** Os campos que as colunas calculadas da pessoa contam (`CODCLI`); ausente = nenhum. */
+  contagens?: string[];
 }
 
-/** `tipo` da coluna: `texto` (agrupamento), `valor`, `percentual`, `quantidade` ou `dias`. */
+/**
+ * `tipo` da coluna: `texto` (agrupamento), `valor`, `percentual`, `quantidade` ou `dias`. Dois são só da tela: `variacao` (a
+ * comparação) e `calculada` (a conta da pessoa).
+ */
 export interface ColunaRentabilidade {
   chave: string;
   rotulo: string;
   tipo: string;
   casas: number;
+  /** Só da tela: o que o `title` diz do título da coluna. */
+  dica?: string;
+  /** Só da tela: por que o total está vazio. */
+  dicaDoTotal?: string;
 }
 
 /** Uma célula: número, texto (agrupamento e datas ISO) ou nulo. */
@@ -148,6 +157,39 @@ export interface OpcoesRentabilidade {
   padroes: PadroesDaTela;
 }
 
+/**
+ * Uma parte da conta de uma coluna calculada (`ItemDaContaDto`). `valor`: a chave da coluna, o campo da contagem, o número com
+ * ponto, o operador (`+ - * / ( ) ,`) ou a função (`NULLIF`, `DECODE`, `TRUNC`).
+ */
+export interface ItemDaConta {
+  tipo: "coluna" | "contagem" | "numero" | "operador" | "funcao";
+  valor: string;
+}
+
+/** Uma coluna calculada da pessoa (`ColunaCalculadaDto`). */
+export interface ColunaCalculada {
+  codigo: number;
+  /** O nome gravado; vazio se não há. O que a tela mostra é `nomeDaColuna`. */
+  nome: string;
+  ativa: boolean;
+  /** Tem contagem dentro de uma conta: a 9815 não a executa. */
+  soNaWeb: boolean;
+  /** `null`: a web não lê a fórmula, e o `textoOriginal` a traz. */
+  itens: ItemDaConta[] | null;
+  textoOriginal: string | null;
+}
+
+/** A resposta do `GET /api/rentabilidade/colunas-calculadas` (`ColunasCalculadasDto`). */
+export interface ColunasCalculadas {
+  /** `false`: a base não guarda colunas calculadas, e a tela não mostra o botão. */
+  disponivel: boolean;
+  calculadas: ColunaCalculada[];
+  /** As colunas da grade que uma conta pode usar. */
+  colunas: { chave: string; rotulo: string; precisaDeCusto: boolean }[];
+  /** Os campos que se pode contar sem repetir. */
+  contagens: { campo: string; rotulo: string }[];
+}
+
 /** Uma linha da busca da lupa. `codigo` é texto: zero à esquerda não se perde. */
 export interface ItemDeBusca {
   codigo: string;
```

**Criar** `client-new-kpi/lib/rentabilidade/conta.ts`:

```ts
import type { ColunasCalculadas, ItemDaConta } from "@/types/rentabilidade";

/**
 * A conta de uma coluna calculada, na tela (ESPECIFICACAO_COLUNAS_CALCULADAS §4.3, §5.3 e §7): das partes que a API manda à
 * árvore que se calcula, ou ao que falta para ela fechar. A gramática é a do `ContaDaColuna` da API. Puro, para o `rt29`.
 */

/** Os rótulos das colunas e das contagens (`GET /api/rentabilidade/colunas-calculadas`). */
export type CatalogoDaConta = Pick<ColunasCalculadas, "colunas" | "contagens">;

export type Arvore =
  | { tipo: "valor"; item: ItemDaConta }
  | { tipo: "sinal"; negativo: boolean; valor: Arvore }
  | { tipo: "operacao"; operador: string; esquerda: Arvore; direita: Arvore }
  | { tipo: "funcao"; nome: string; argumentos: Arvore[] };

/** Os operadores como se leem; no nome gravado vai o hífen comum, que o banco tem (`WE8MSWIN1252` não tem o `−`). */
const SINAIS: Record<string, string> = { "*": "×", "/": "÷", "-": "−", ",": ";" };

/** O texto de uma parte: o rótulo da coluna ou da contagem, o número com vírgula, o operador como se lê. */
export function textoDoItem(item: ItemDaConta, catalogo: CatalogoDaConta): string {
  switch (item.tipo) {
    case "coluna":
      return catalogo.colunas.find((c) => c.chave === item.valor)?.rotulo ?? item.valor;
    case "contagem":
      return catalogo.contagens.find((c) => c.campo === item.valor)?.rotulo ?? item.valor;
    case "numero":
      return item.valor.replace(".", ",");
    case "operador":
      return SINAIS[item.valor] ?? item.valor;
    default:
      return item.valor;
  }
}

const ehOperador = (item: ItemDaConta | undefined, ...valores: string[]): boolean =>
  item?.tipo === "operador" && valores.includes(item.valor);

/** A conta inteira em texto: "(Receita Líq. − Lucro Bruto) ÷ QDE Fat.". */
export function textoDaConta(itens: readonly ItemDaConta[], catalogo: CatalogoDaConta): string {
  let texto = "";
  itens.forEach((item, i) => {
    const antes = itens[i - 1];
    // Colado: depois de abrir, antes de fechar e de `;`, no abre de uma função e depois de um sinal ("−Lucro").
    const sinalAntes = ehOperador(antes, "-", "+") && !fechaValor(itens[i - 2]);
    const colado =
      i === 0 || ehOperador(antes, "(") || ehOperador(item, ")", ",") || (antes?.tipo === "funcao" && ehOperador(item, "(")) || sinalAntes;
    texto += (colado ? "" : " ") + textoDoItem(item, catalogo);
  });
  return texto;
}

/** Depois desta parte cabe um operador: ela termina um valor. */
function fechaValor(item: ItemDaConta | undefined): boolean {
  return item !== undefined && (item.tipo === "coluna" || item.tipo === "contagem" || item.tipo === "numero" || ehOperador(item, ")"));
}

/** A conta não fecha; a mensagem diz o que falta. */
class ContaIncompleta extends Error {}

/**
 * As partes em árvore, com a precedência de sempre (`×` e `÷` antes de `+` e `−`, da esquerda para a direita), ou o que falta. A
 * conta vazia não tem mensagem: ainda não há o que corrigir.
 */
export function interpretar(
  itens: readonly ItemDaConta[],
  catalogo: CatalogoDaConta,
): { arvore: Arvore } | { erro: string } {
  if (itens.length === 0) return { erro: "" };
  const nome = (item: ItemDaConta) =>
    item.tipo === "operador" ? textoDoItem(item, catalogo) : `"${textoDoItem(item, catalogo)}"`;
  let i = 0;

  const se = (...valores: string[]): string | null => {
    const item = itens[i];
    if (!ehOperador(item, ...valores)) return null;
    i++;
    return item!.valor;
  };

  const sequencia = (parte: () => Arvore, ...operadores: string[]): Arvore => {
    let esquerda = parte();
    for (let operador = se(...operadores); operador !== null; operador = se(...operadores)) {
      esquerda = { tipo: "operacao", operador, esquerda, direita: parte() };
    }
    return esquerda;
  };
  const expressao = (): Arvore => sequencia(termo, "+", "-");
  const termo = (): Arvore => sequencia(fator, "*", "/");

  const fator = (): Arvore => {
    const sinal = se("-", "+");
    if (sinal !== null) return { tipo: "sinal", negativo: sinal === "-", valor: fator() };
    if (se("(") !== null) return fechar(expressao());

    const item = itens[i];
    const antes = itens[i - 1];
    if (item === undefined || item.tipo === "operador") {
      if (ehOperador(antes, "(") && ehOperador(item, ")")) throw new ContaIncompleta("Falta um valor dentro do parêntese.");
      if (antes === undefined) {
        throw new ContaIncompleta(ehOperador(item, ")") ? "Há um parêntese fechado a mais." : `Falta um valor antes de ${nome(item!)}.`);
      }
      if (item === undefined || ehOperador(item, ")", ",")) throw new ContaIncompleta(`Falta um valor depois de ${nome(antes)}.`);
      throw new ContaIncompleta(`Falta um valor entre ${nome(antes)} e ${nome(item)}.`);
    }
    i++;
    return item.tipo === "funcao" ? funcao(item.valor) : { tipo: "valor", item };
  };

  const fechar = <T,>(dentro: T): T => {
    if (se(")") !== null) return dentro;
    sobrou();
    throw new ContaIncompleta("Falta fechar o parêntese.");
  };

  const funcao = (nomeDela: string): Arvore => {
    const incompleta = new ContaIncompleta(`A função ${nomeDela} está incompleta.`);
    if (se("(") === null) throw incompleta;
    const argumentos = [expressao()];
    while (se(",") !== null) argumentos.push(expressao());
    const n = argumentos.length;
    if (nomeDela === "TRUNC" ? n !== 1 : nomeDela === "NULLIF" ? n !== 2 : n < 3) throw incompleta;
    return fechar({ tipo: "funcao", nome: nomeDela, argumentos });
  };

  /** Parou no meio: dois valores seguidos, ou algo que não cabe ali. */
  const sobrou = () => {
    const item = itens[i];
    if (item === undefined) return;
    if (ehOperador(item, ")")) throw new ContaIncompleta("Há um parêntese fechado a mais.");
    if (ehOperador(item, ",")) throw new ContaIncompleta(`Há um ${nome(item)} fora de uma função.`);
    throw new ContaIncompleta(`Falta um operador entre ${nome(itens[i - 1]!)} e ${nome(item)}.`);
  };

  try {
    const arvore = expressao();
    sobrou();
    return { arvore };
  } catch (e) {
    if (e instanceof ContaIncompleta) return { erro: e.message };
    throw e;
  }
}

/**
 * O resultado da conta, com as regras do Oracle: um valor vazio esvazia a conta, e só o `DECODE` compara vazio com vazio. **Divisão
 * por zero dá vazio** (`null`), e não erro.
 */
export function calcular(arvore: Arvore, valorDe: (item: ItemDaConta) => number | null): number | null {
  const conta = (a: Arvore): number | null => {
    switch (a.tipo) {
      case "valor":
        return a.item.tipo === "numero" ? Number(a.item.valor) : valorDe(a.item);
      case "sinal": {
        const v = conta(a.valor);
        return v === null || !a.negativo ? v : -v;
      }
      case "operacao": {
        const e = conta(a.esquerda);
        const d = conta(a.direita);
        if (e === null || d === null) return null;
        if (a.operador === "+") return e + d;
        if (a.operador === "-") return e - d;
        if (a.operador === "*") return e * d;
        return d === 0 ? null : e / d;
      }
      case "funcao": {
        const args = a.argumentos;
        if (a.nome === "TRUNC") {
          const v = conta(args[0]!);
          return v === null ? null : Math.trunc(v);
        }
        const primeiro = conta(args[0]!);
        if (a.nome === "NULLIF") return primeiro !== null && primeiro === conta(args[1]!) ? null : primeiro;
        // DECODE(x, caso1, valor1, caso2, valor2, …, senão): só calcula o caso que vale.
        for (let k = 1; k + 1 < args.length; k += 2) if (conta(args[k]!) === primeiro) return conta(args[k + 1]!);
        return args.length % 2 === 0 ? conta(args[args.length - 1]!) : null;
      }
    }
  };
  const resultado = conta(arvore);
  return resultado !== null && Number.isFinite(resultado) ? resultado : null;
}
```

**Criar** `client-new-kpi/lib/rentabilidade/colunasCalculadas.ts`:

```ts
import { calcular, interpretar, textoDaConta, type Arvore, type CatalogoDaConta } from "@/lib/rentabilidade/conta";
import type {
  CelulaRentabilidade,
  ColunaCalculada,
  ColunaRentabilidade,
  ColunasCalculadas,
  ItemDaConta,
  ResultadoRentabilidade,
} from "@/types/rentabilidade";

/**
 * As colunas calculadas da pessoa dentro do resultado (ESPECIFICACAO_COLUNAS_CALCULADAS §5 e §6). A API manda as contagens
 * (`CONT_CODCLI`); daqui sai o resultado que a grade, a ordenação, a comparação e o Excel mostram, com as colunas `CALC_<código>` no
 * fim. **A conta é feita sobre os números inteiros**, e refeita na hora quando uma coluna muda. Puro, para o `rt29`.
 */

const CONTAGEM = "CONT_";
const CALCULADA = "CALC_";

/** O nome que a 9815 dá a toda coluna nova, e que quase ninguém troca. */
const NOME_DA_9815 = "NOVOCAMPO";

/** Até onde vai o título de uma coluna que mostra a própria conta; inteira, ela está no `title`. */
const MAXIMO_DO_TITULO = 40;

export const chaveDaCalculada = (codigo: number): string => `${CALCULADA}${codigo}`;

const cortar = (texto: string, maximo: number): string =>
  texto.length <= maximo ? texto : `${texto.slice(0, maximo - 1).trimEnd()}…`;

/** A conta em texto, ou o texto original quando a web não a lê. */
export function contaPorExtenso(coluna: ColunaCalculada, catalogo: CatalogoDaConta): string {
  return coluna.itens === null ? (coluna.textoOriginal ?? "") : textoDaConta(coluna.itens, catalogo);
}

/** Alguém deu um nome à coluna: não é o "NOVOCAMPO" da 9815, nem está vazio. */
export function temNomeProprio(coluna: ColunaCalculada): boolean {
  const nome = coluna.nome.trim();
  return nome !== "" && nome.toUpperCase() !== NOME_DA_9815;
}

/** O nome na tela: o da tabela ou, sem um próprio, a conta. */
export function nomeDaColuna(coluna: ColunaCalculada, catalogo: CatalogoDaConta): string {
  return temNomeProprio(coluna) ? coluna.nome.trim() : cortar(contaPorExtenso(coluna, catalogo), MAXIMO_DO_TITULO);
}

const camposContados = (itens: readonly ItemDaConta[]): string[] => [
  ...new Set(itens.flatMap((i) => (i.tipo === "contagem" ? [i.valor] : []))),
];

/** O rótulo da primeira coluna da conta que o acesso da pessoa não mostra, ou `null`. */
export function colunaSemAcesso(
  itens: readonly ItemDaConta[] | null,
  catalogo: CatalogoDaConta,
  veCusto: boolean,
): string | null {
  if (veCusto || itens === null) return null;
  const usadas = new Set(itens.flatMap((i) => (i.tipo === "coluna" ? [i.valor] : [])));
  return catalogo.colunas.find((c) => c.precisaDeCusto && usadas.has(c.chave))?.rotulo ?? null;
}

/** Os campos que a apuração tem de contar: os das colunas ativas que a pessoa pode ver, cada um uma vez. */
export function contagensDoPedido(dados: ColunasCalculadas | undefined, veCusto: boolean): string[] {
  if (!dados) return [];
  const visiveis = dados.calculadas.filter((c) => c.ativa && c.itens && colunaSemAcesso(c.itens, dados, veCusto) === null);
  return [...new Set(visiveis.flatMap((c) => camposContados(c.itens!)))];
}

/** Onde está, numa linha do resultado, o valor de cada parte de uma conta. */
type Posicoes = (item: ItemDaConta) => number;

const chaveDoItem = (item: ItemDaConta): string => (item.tipo === "contagem" ? CONTAGEM + item.valor : item.valor);

function valorNaLinha(linha: readonly CelulaRentabilidade[], indice: number): number | null {
  const v = linha[indice] ?? null;
  if (v === null || v === "") return null;
  const numero = Number(v);
  return Number.isFinite(numero) ? numero : null;
}

interface Pronta {
  coluna: ColunaRentabilidade;
  arvore: Arvore;
  /** Usa contagem: não tem total, porque distintos não se somam. */
  semTotal: boolean;
}

const SEM_TOTAL =
  "Sem total: somar as contagens das linhas contaria duas vezes o que se repete entre elas (o cliente que compra de dois RCAs, por exemplo).";

/** As colunas ativas que este resultado consegue mostrar, e as que esperam uma contagem que ele não tem. */
function separar(resultado: ResultadoRentabilidade, dados: ColunasCalculadas): { prontas: Pronta[]; esperando: ColunaCalculada[] } {
  const presentes = new Set(resultado.colunas.map((c) => c.chave));
  const prontas: Pronta[] = [];
  const esperando: ColunaCalculada[] = [];
  for (const c of dados.calculadas) {
    if (!c.ativa || c.itens === null) continue;
    // Uma coluna que não veio é a que o acesso de quem apurou não mostra: a conta com ela não aparece.
    if (c.itens.some((i) => i.tipo === "coluna" && !presentes.has(i.valor))) continue;
    const lida = interpretar(c.itens, dados);
    if ("erro" in lida) continue;
    const contados = camposContados(c.itens);
    if (contados.some((campo) => !presentes.has(CONTAGEM + campo))) {
      esperando.push(c);
      continue;
    }
    const contagemSozinha = lida.arvore.tipo === "valor" && lida.arvore.item.tipo === "contagem";
    const rotulo = nomeDaColuna(c, dados);
    const conta = contaPorExtenso(c, dados);
    prontas.push({
      coluna: {
        chave: chaveDaCalculada(c.codigo),
        rotulo,
        tipo: contagemSozinha ? "quantidade" : "calculada",
        casas: contagemSozinha ? 0 : 2,
        dica: contagemSozinha ? `Contagem sem repetir: ${conta}` : `${rotulo} = ${conta}`,
        ...(contados.length > 0 ? { dicaDoTotal: SEM_TOTAL } : {}),
      },
      arvore: lida.arvore,
      semTotal: contados.length > 0,
    });
  }
  return { prontas, esperando };
}

/**
 * O resultado com as colunas calculadas no fim, na ordem do código, e sem as contagens que a API mandou só para elas. Sem nenhuma das
 * duas, **devolve o mesmo objeto**: quem não tem coluna calculada continua com a grade de antes.
 *
 * O total é a conta refeita com os totais das colunas; com contagem, fica vazio.
 */
export function comColunasCalculadas(
  resultado: ResultadoRentabilidade,
  dados: ColunasCalculadas | undefined,
): ResultadoRentabilidade {
  const prontas = dados ? separar(resultado, dados).prontas : [];
  const ficam = resultado.colunas.flatMap((c, i) => (c.chave.startsWith(CONTAGEM) ? [] : [i]));
  if (prontas.length === 0 && ficam.length === resultado.colunas.length) return resultado;

  const todas = resultado.colunas.map((c) => c.chave);
  /** As linhas do período comparado só têm as métricas: a posição delas é outra. */
  const metricas = resultado.colunas.filter((c) => c.tipo !== "texto").map((c) => c.chave);

  const posicoesEm = (chaves: readonly string[]): Posicoes => {
    const mapa = new Map(chaves.map((chave, i) => [chave, i]));
    return (item) => mapa.get(chaveDoItem(item)) ?? -1;
  };
  const naLinha = (linha: readonly CelulaRentabilidade[], posicao: Posicoes): CelulaRentabilidade[] =>
    prontas.map((p) => calcular(p.arvore, (item) => valorNaLinha(linha, posicao(item))));
  // No rodapé, `""` é "não há total"; `null`, a divisão por zero.
  const noRodape = (rodape: readonly CelulaRentabilidade[], posicao: Posicoes): CelulaRentabilidade[] =>
    prontas.map((p) => (p.semTotal ? "" : calcular(p.arvore, (item) => valorNaLinha(rodape, posicao(item)))));

  const principal = posicoesEm(todas);
  const comparada = posicoesEm(metricas);
  const semContagens = (linha: readonly CelulaRentabilidade[]) => ficam.map((i) => linha[i] ?? null);
  const ficamNaComparada = metricas.flatMap((chave, i) => (chave.startsWith(CONTAGEM) ? [] : [i]));
  const semContagensNaComparada = (linha: readonly CelulaRentabilidade[]) => ficamNaComparada.map((i) => linha[i] ?? null);

  return {
    ...resultado,
    colunas: [...ficam.map((i) => resultado.colunas[i]!), ...prontas.map((p) => p.coluna)],
    linhas: resultado.linhas.map((linha) => [...semContagens(linha), ...naLinha(linha, principal)]),
    rodape: [...semContagens(resultado.rodape), ...noRodape(resultado.rodape, principal)],
    comparacao: resultado.comparacao
      ? {
          ...resultado.comparacao,
          linhas: resultado.comparacao.linhas.map((linha) => [...semContagensNaComparada(linha), ...naLinha(linha, comparada)]),
          rodape: [...semContagensNaComparada(resultado.comparacao.rodape), ...noRodape(resultado.comparacao.rodape, comparada)],
        }
      : resultado.comparacao,
  };
}

const LISTA = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/**
 * O aviso da barra quando uma coluna ativa precisa de uma contagem que esta apuração não fez (a pessoa a ligou depois de apurar, ou a
 * lista chegou depois), ou `null`. É o único caso em que a coluna calculada pede nova apuração.
 */
export function avisoDeContagem(resultado: ResultadoRentabilidade, dados: ColunasCalculadas | undefined): string | null {
  if (!dados) return null;
  const { esperando } = separar(resultado, dados);
  if (esperando.length === 0) return null;
  const presentes = new Set(resultado.colunas.map((c) => c.chave));
  const faltam = [...new Set(esperando.flatMap((c) => camposContados(c.itens!)))].filter((campo) => !presentes.has(CONTAGEM + campo));
  const rotulos = faltam.map((campo) => dados.contagens.find((c) => c.campo === campo)?.rotulo ?? campo);
  const nomes = esperando.map((c) => `"${nomeDaColuna(c, dados)}"`);
  return `Apure de novo para ver ${LISTA.format(nomes)}: esta apuração não contou ${LISTA.format(rotulos)}.`;
}
```

- [ ] **Passo 4: a comparação, o texto da célula e o Excel.**

**Modificar** `client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts`:

```diff
@@ -12,11 +12,10 @@ import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade }
  * modos. Só o cabeçalho sabe dos grupos. Puro, para o `rt26b` provar sem navegador.
  */
 
+/** Na comparação, a `dica` são as datas completas do período. */
 export interface ColunaDaTabela extends ColunaRentabilidade {
   /** O nome embaixo do grupo ("nov/2026", "Var. %"); o `rotulo` é o inteiro ("Lucro Bruto nov/2026"). */
   curto?: string;
-  /** As datas completas, para o `title`. */
-  dica?: string;
   /** A primeira das três colunas do grupo: leva a divisória mais forte. */
   abreGrupo?: boolean;
 }
@@ -26,6 +25,8 @@ export interface GrupoDaTabela {
   chave: string;
   rotulo: string;
   colunas: number;
+  /** O `title`: a conta, numa coluna calculada. */
+  dica?: string;
 }
 
 export interface TabelaDaGrade {
@@ -57,21 +58,30 @@ export function metricasDe(colunas: readonly ColunaRentabilidade[]): ColunaRenta
   return colunas.filter((c) => c.tipo !== "texto");
 }
 
+/** Uma coluna calculada da pessoa (`CALC_123`, de `colunasCalculadas`). */
+const ehCalculada = (chave: string): boolean => chave.startsWith("CALC_");
+
+/** O que se guarda de uma calculada desmarcada: ela nasce marcada, então a escolha tem de dizer que saiu. */
+const desmarcada = (chave: string): string => `-${chave}`;
+
 /**
  * As métricas que a grade mostra: as `marcadas` que existem neste resultado, na ordem da API.
  * `null`, ou nenhuma delas aqui (o acesso mudou, ou eram as do estoque num agrupamento sem
  * estoque), é o padrão; e, se nem o padrão existe, são todas.
+ *
+ * As colunas calculadas entram marcadas, mesmo a criada depois de a escolha ser guardada: só saem com a marca de desmarcada.
  */
 export function metricasVisiveis(
   metricas: readonly ColunaRentabilidade[],
   marcadas: readonly string[] | null,
 ): string[] {
   const existentes = metricas.map((c) => c.chave);
+  const calculadas = existentes.filter((c) => ehCalculada(c) && !marcadas?.includes(desmarcada(c)));
   for (const lista of [marcadas ?? [], METRICAS_INICIAIS]) {
-    const visiveis = existentes.filter((chave) => lista.includes(chave));
-    if (visiveis.length > 0) return visiveis;
+    if (!existentes.some((chave) => lista.includes(chave))) continue;
+    return existentes.filter((chave) => (ehCalculada(chave) ? calculadas.includes(chave) : lista.includes(chave)));
   }
-  return existentes;
+  return existentes.filter((chave) => !ehCalculada(chave) || calculadas.includes(chave));
 }
 
 /**
@@ -90,7 +100,21 @@ export function alternarMetrica(
   const novas = existentes.filter((c) => (c === chave ? marcar : visiveis.includes(c)));
   // Ao menos uma fica: desmarcar a última não faz nada.
   if (novas.length === 0) return [...(marcadas ?? visiveis)];
-  return [...novas, ...(marcadas ?? []).filter((c) => !existentes.includes(c))];
+  return [
+    ...novas,
+    ...existentes.filter((c) => ehCalculada(c) && !novas.includes(c)).map(desmarcada),
+    ...(marcadas ?? []).filter((c) => !existentes.includes(c.replace(/^-/, ""))),
+  ];
+}
+
+/**
+ * A escolha sem nada sobre a calculada `chave`. O código de uma coluna excluída volta a ser usado (`max + 1`): sem isto, a próxima
+ * a recebê-lo nasceria desmarcada.
+ */
+export function esquecerCalculada(marcadas: readonly string[] | null, chave: string): readonly string[] | null {
+  if (!marcadas?.some((c) => c === chave || c === desmarcada(chave))) return marcadas;
+  const resto = marcadas.filter((c) => c !== chave && c !== desmarcada(chave));
+  return resto.length === 0 ? null : resto;
 }
 
 /** Quantas métricas estão diferentes do padrão, para o balão do botão Colunas. */
@@ -200,7 +224,12 @@ export function tabelaDaGrade(resultado: ResultadoRentabilidade, marcadas: reado
       return [...textos.map((t) => linha[t.indice] ?? null), ...tripla(linha, comparacao.linhas[i] ?? [])];
     }),
     rodape: [...textos.map((t) => rodape[t.indice] ?? null), ...tripla(rodape, comparacao.rodape)],
-    grupos: mostradas.map(({ coluna }) => ({ chave: coluna.chave, rotulo: coluna.rotulo, colunas: 3 })),
+    grupos: mostradas.map(({ coluna }) => ({
+      chave: coluna.chave,
+      rotulo: coluna.rotulo,
+      colunas: 3,
+      ...(coluna.dica ? { dica: coluna.dica } : {}),
+    })),
     ordemInicial: rl < 0 ? null : `${colunas[rl]!.rotulo} ${nome.principal}`,
   };
 }
```

**Modificar** `client-new-kpi/lib/rentabilidade/formato.ts`:

```diff
@@ -34,7 +34,7 @@ const VARIACAO = new Intl.NumberFormat("pt-BR", {
   signDisplay: "exceptZero",
 });
 
-/** O lugar de uma variação que não existe: o período comparado é zero. */
+/** O lugar do número que não existe: a variação contra zero e a conta que dividiu por zero. */
 export const SEM_VARIACAO = "—";
 
 /** `2026-11-30` ou `2026-11-30T14:05:09` — as datas que a API manda nas colunas de agrupamento. */
@@ -51,14 +51,17 @@ const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}:\d{2}))?$/;
  *   `dd/mm/aaaa`;
  * - `null` é `""` — no rodapé, as colunas que a 9815 deixa em branco (§3.5);
  * - **variação** (só na comparação de períodos): com sinal, e não entre parênteses — "+14,1" e
- *   "-14,0" dizem subiu e desceu. Nela `null` é "—" (ver `variacao`, em `tabelaDaGrade`).
+ *   "-14,0" dizem subiu e desceu. Nela `null` é "—" (ver `variacao`, em `tabelaDaGrade`);
+ * - **calculada:** como um valor, e `null` também é "—": a conta dividiu por zero.
  */
 export function formatar(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): string {
   if (coluna.tipo === "variacao") {
     if (valor === null) return SEM_VARIACAO;
     return valor === "" ? "" : VARIACAO.format(Number(valor));
   }
-  if (valor === null) return "";
+  if (coluna.tipo === "calculada" && valor === null) return SEM_VARIACAO;
+  // `""` é o total que não existe (o de uma contagem): `Number("")` seria um zero.
+  if (valor === null || valor === "") return "";
 
   if (coluna.tipo === "texto") {
     if (typeof valor === "number") return String(valor).replace(".", ",");
```

**Modificar** `client-new-kpi/lib/rentabilidade/exportar.ts`:

```diff
@@ -58,9 +58,9 @@ const FORMATO_DA_VARIACAO = "+#,##0.0;-#,##0.0;0.0";
  * texto que a grade mostra.
  */
 function celula(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): Celula {
-  if (valor === null) return { v: null };
+  if (valor === null || valor === "") return { v: null };
   // A variação que não existe ("—" na tela) vai vazia: um traço viraria texto numa coluna de números.
-  if (coluna.tipo === "variacao") return valor === "" ? { v: null } : { v: Number(valor), z: FORMATO_DA_VARIACAO };
+  if (coluna.tipo === "variacao") return { v: Number(valor), z: FORMATO_DA_VARIACAO };
   if (coluna.tipo === "texto") {
     if (typeof valor === "number") return Number.isInteger(valor) ? { v: valor, z: "0" } : { v: valor };
     return { v: formatar(valor, coluna) };
```

- [ ] **Passo 5: rodar e ver passar.** O comando do passo 2, e os testes da grade, do Excel e da comparação:

```bash
for t in rt21_grade rt23_exportacao rt26b_tabela_da_comparacao; do node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/$t.mjs & done; wait
```

```bash
cd client-new-kpi && npx tsc --noEmit
```

Esperado: `rt29: 89 verificações ok`; `rt21` com 321, `rt23` com 61 e `rt26b` com 77 conferências; `tsc` sem
saída.

- [ ] **Passo 6: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): calcular as colunas calculadas na tela`.

### Tarefa 5: a tela mostra as colunas

**Arquivos:**
- Criar: `client-new-kpi/hooks/useColunasCalculadas.ts`
- Modificar: `client-new-kpi/lib/chavesPorBase.ts`, `client-new-kpi/app/rentabilidade/GradeVirtual.tsx`,
  `client-new-kpi/app/rentabilidade/page.tsx`

**Interfaces:**
- Consome: `comColunasCalculadas`, `contagensDoPedido` e `avisoDeContagem` (tarefa 4).
- Produz: `useColunasCalculadas()`, a consulta do React Query; `chaveDeColunasCalculadas(baseId, matricula)`.

- [ ] **Passo 1: a leitura e a grade.** A regra está toda nas funções da tarefa 4, já testadas: aqui é só
  ligação, e quem confere é o `tsc`, o `eslint` e a tela (tarefa 6).

**Modificar** `client-new-kpi/lib/chavesPorBase.ts`:

```diff
@@ -40,6 +40,10 @@ export const chaveDeFornecedores = (baseId: string | null, termo: string) =>
 export const chaveDeOpcoesRentabilidade = (baseId: string | null, matricula: number | null) =>
   ["rentabilidade", "opcoes", baseId, matricula] as const;
 
+/** As colunas calculadas da Rentabilidade: são de cada pessoa. */
+export const chaveDeColunasCalculadas = (baseId: string | null, matricula: number | null) =>
+  ["rentabilidade", "colunas-calculadas", baseId, matricula] as const;
+
 /** A busca da lupa da Rentabilidade, por base, matrícula (os acessos 10, 21 e 22 restringem) e dimensão. */
 export const chaveDeBuscaRentabilidade = (
   baseId: string | null,
```

**Criar** `client-new-kpi/hooks/useColunasCalculadas.ts`:

```ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { useSessao } from "@/hooks/useSessao";
import { chaveDeColunasCalculadas } from "@/lib/chavesPorBase";
import { apiClient } from "@/services/apiClient";
import type { ColunasCalculadas } from "@/types/rentabilidade";

const CAMINHO = "/api/rentabilidade/colunas-calculadas";

/**
 * As colunas calculadas da pessoa, lidas ao abrir a tela. A tabela é a da 9815, onde ela também pode ter mexido: por isso a leitura
 * vence em um minuto, como a do `/opcoes`. Base sem colunas calculadas responde `disponivel: false`, com as listas vazias.
 */
export function useColunasCalculadas() {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id ?? null;
  const matricula = usuario?.matricula ?? null;

  return useQuery({
    queryKey: chaveDeColunasCalculadas(baseId, matricula),
    queryFn: () => apiClient.get<ColunasCalculadas>(CAMINHO),
    enabled: baseId !== null,
    staleTime: 60 * 1000,
  });
}
```

**Modificar** `client-new-kpi/app/rentabilidade/GradeVirtual.tsx`:

```diff
@@ -302,6 +302,7 @@ export const GradeVirtual = memo(function GradeVirtual({
                 key={g.chave}
                 scope="colgroup"
                 colSpan={g.colunas}
+                title={g.dica}
                 className={cn(CABECALHO, "col-bloco text-center text-[var(--text-secondary)]")}
               >
                 {g.rotulo}
@@ -362,6 +363,7 @@ export const GradeVirtual = memo(function GradeVirtual({
                     classeDaPresa(p),
                   )}
                   style={estiloDaPresa(p)}
+                  title={c.coluna.dicaDoTotal}
                 >
                   {texto}
                   <Medida largura={c.largura} />
```

**Modificar** `client-new-kpi/app/rentabilidade/page.tsx`:

```diff
@@ -10,9 +10,11 @@ import { GradeVirtual } from "@/app/rentabilidade/GradeVirtual";
 import { GraficoDeColunas } from "@/app/rentabilidade/GraficoDeColunas";
 import { MenuDeColunas } from "@/app/rentabilidade/MenuDeColunas";
 import { BotaoExpandir } from "@/components/ui/BotaoExpandir";
+import { useColunasCalculadas } from "@/hooks/useColunasCalculadas";
 import { useColunasDoComparativo } from "@/hooks/useColunasDoComparativo";
 import { useApuracaoRentabilidade, useOpcoesRentabilidade } from "@/hooks/useRentabilidade";
 import { cn } from "@/lib/cn";
+import { avisoDeContagem, comColunasCalculadas, contagensDoPedido } from "@/lib/rentabilidade/colunasCalculadas";
 import { fatosDoResultado } from "@/lib/rentabilidade/formato";
 import { exportarRentabilidade, type ContextoDaExportacao } from "@/lib/rentabilidade/exportar";
 import type { Ordem } from "@/lib/rentabilidade/ordenacao";
@@ -28,7 +30,12 @@ import {
 import { pedidoPadrao, pedidoPesado } from "@/lib/rentabilidade/pedido";
 import { metricasDe, metricasVisiveis, tabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
 import type { Escolha } from "@/lib/rentabilidade/colunasDoComparativo";
-import type { ApuracaoRentabilidade, OpcoesRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";
+import type {
+  ApuracaoRentabilidade,
+  ColunasCalculadas,
+  OpcoesRentabilidade,
+  ResultadoRentabilidade,
+} from "@/types/rentabilidade";
 
 /**
  * A Rentabilidade (9815, aba 2-Vendas, sub-aba 2.3). ESPECIFICACAO §6.
@@ -44,10 +51,13 @@ import type { ApuracaoRentabilidade, OpcoesRentabilidade, ResultadoRentabilidade
  * - **A grade** (tarefa 21, `GradeVirtual`) logo abaixo da barra, na altura que sobra da janela.
  * - **O gráfico** (tarefa 22, `GraficoDeColunas`) num painel recolhível abaixo da grade.
  * - **A exportação** (tarefa 23, `lib/rentabilidade/exportar`): o que está na tela, na ordem da grade.
+ * - **As colunas calculadas** da pessoa (ESPECIFICACAO_COLUNAS_CALCULADAS): a apuração leva as contagens que elas usam, e a conta é
+ *   feita aqui. A leitura delas não segura a tela nem a apuração.
  */
 export default function RentabilidadePage() {
   const opcoes = useOpcoesRentabilidade();
   const apuracao = useApuracaoRentabilidade();
+  const calculadas = useColunasCalculadas();
 
   /**
    * O pedido da barra. `null` = o padrão do `/opcoes` (sem efeito para copiá-lo ao chegar: o
@@ -156,7 +166,8 @@ export default function RentabilidadePage() {
 
   const aoApurar = () => {
     if (motivo !== null || apurando) return;
-    const envio = pedidoParaEnvio(pedido, dados.acessos);
+    const contagens = contagensDoPedido(calculadas.data, dados.acessos.veCusto);
+    const envio = { ...pedidoParaEnvio(pedido, dados.acessos), ...(contagens.length > 0 ? { contagens } : {}) };
     const aviso = pedidoPesado(envio);
     if (aviso) setPesado({ aviso, pedido: envio });
     else executar(envio);
@@ -222,6 +233,8 @@ export default function RentabilidadePage() {
         <div className="relative flex min-h-0 flex-1 flex-col max-md:flex-none">
           <AreaDoResultado
             resultado={exibido}
+            calculadas={calculadas.data}
+            semCalculadas={calculadas.isError && !calculadas.data}
             opcoes={dados}
             apurando={apurando}
             devolvido={devolvido}
@@ -313,6 +326,8 @@ function Inicial({ motivo }: { motivo: React.ReactNode }) {
  */
 function AreaDoResultado({
   resultado,
+  calculadas,
+  semCalculadas,
   opcoes,
   apurando,
   devolvido,
@@ -321,6 +336,9 @@ function AreaDoResultado({
   motivo,
 }: {
   resultado: ResultadoRentabilidade;
+  calculadas: ColunasCalculadas | undefined;
+  /** A leitura das colunas calculadas falhou: a grade sai sem elas. */
+  semCalculadas: boolean;
   opcoes: OpcoesRentabilidade;
   apurando: boolean;
   /** %Despesas, estoque, linhas e duração (`fatosDoResultado`); vazio enquanto apura. */
@@ -339,13 +357,18 @@ function AreaDoResultado({
   // A mesma tabela enquanto nada muda: a página se redesenha a cada segundo da apuração, e a grade é
   // `memo`. Num período só ela não depende da escolha.
   const marcadas = resultado.comparacao ? escolha : null;
-  const tabela = useMemo(() => tabelaDaGrade(resultado, marcadas), [resultado, marcadas]);
+  const completo = useMemo(() => comColunasCalculadas(resultado, calculadas), [resultado, calculadas]);
+  // A origem é o resultado da API: ligar uma coluna calculada não devolve a rolagem ao começo.
+  const tabela = useMemo(
+    () => ({ ...tabelaDaGrade(completo, marcadas), origem: resultado }),
+    [completo, resultado, marcadas],
+  );
 
   const aoMudarColunas = (nova: Escolha) => {
     mudarEscolha(nova);
     // Saiu a coluna que dava a ordem: volta a inicial, e marcá-la de novo não traz a ordem de volta.
     const metrica = ordem?.chave.split("|")[0];
-    const metricas = metricasDe(resultado.colunas);
+    const metricas = metricasDe(completo.colunas);
     if (metricas.some((c) => c.chave === metrica) && !metricasVisiveis(metricas, nova).includes(metrica ?? "")) {
       setOrdem(null);
     }
@@ -381,6 +404,11 @@ function AreaDoResultado({
           <p role="status" className="text-[length:var(--fs-apoio)] text-[var(--warning)] empty:sr-only">
             {!apurando && avisoDoExclusivo(resultado.filtroAplicado)}
           </p>
+          <p role="status" className="text-[length:var(--fs-apoio)] text-[var(--warning)] empty:sr-only">
+            {semCalculadas
+              ? "As suas colunas calculadas não carregaram, e a grade está sem elas. Recarregue a página para tentar de novo."
+              : !apurando && avisoDeContagem(resultado, calculadas)}
+          </p>
           {motivo}
         </div>
 
@@ -388,11 +416,11 @@ function AreaDoResultado({
         <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
           {devolvido.length > 0 && <FatosDaBarra titulo="O que a apuração devolveu" fatos={devolvido} discreto />}
           {resultado.comparacao && (
-            <MenuDeColunas metricas={metricasDe(resultado.colunas)} escolha={escolha} onMudar={aoMudarColunas} />
+            <MenuDeColunas metricas={metricasDe(completo.colunas)} escolha={escolha} onMudar={aoMudarColunas} />
           )}
           <BotaoExpandir expandida={expandida} onAlternar={() => setExpandida((e) => !e)} oQue="a grade" />
           <BotaoExportar
-            resultado={resultado}
+            resultado={completo}
             contexto={{ opcoes, ordem, metricas: escolha }}
             apurando={apurando}
           />
```

- [ ] **Passo 2: conferir.**

```bash
cd client-new-kpi && npx tsc --noEmit
```

```bash
cd client-new-kpi && npx eslint app components/ui hooks lib
```

Esperado: os dois sem saída.

- [ ] **Passo 3: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): mostrar as colunas calculadas na grade, na comparação e no Excel`.

### Tarefa 6: os números, o tempo e os documentos da etapa 1

**Arquivos:**
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs`
- Modificar: `DIVERGENCIAS.md`, `MEDICOES.md`, `ESPECIFICACAO.md`, `ESPECIFICACAO_COLUNAS_CALCULADAS.md` e
  `README.md`, da rotina; `docs/plataforma/SCHEMA_BANCO.md` e `BIFURCACAO_DE_BASES.md`

**Interfaces:**
- Consome: `_apurar.mjs` (já existe), `comColunasCalculadas` (tarefa 4) e a exportação do R56.

- [ ] **Passo 1: o script.** Ele não depende da chave da base: a contagem vai no pedido da apuração.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs`:

```js
/**
 * rt30 — a contagem e a conta contra a 9815, e o tempo que as contagens custam (ESPECIFICACAO_COLUNAS_CALCULADAS §8).
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs
 *   …rt30_contagem_contra_9815.mjs --tempo          o tempo com e sem Clientes e Mix (5 apurações, uns 5 minutos)
 *   …rt30_contagem_contra_9815.mjs --ensaio         confere o próprio script, sem API e sem banco
 *
 * ESTE SCRIPT FALA COM A API REAL, e a API fala com o Oracle da base escolhida. Quem o roda é o Gabriel. Ele não depende da chave
 * `ColunasCalculadas`: a contagem vai no pedido da apuração.
 *
 * O cenário é o do R56: filial 7, novembro/2026, por RCA. Sem `--tempo` é uma apuração só, com menos de dois minutos.
 */
import fs from "node:fs";
import path from "node:path";
import * as XLSX from "../../../../client-new-kpi/node_modules/xlsx/xlsx.mjs";
import { chaveDaCalculada, comColunasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
import { PEDIDO_BASE, apurar, entrar, s1 } from "./_apurar.mjs";

XLSX.set_fs(fs);
const NOVEMBRO = { ...PEDIDO_BASE, inicio: "2026-11-01", fim: "2026-11-30" };
const CONTAGENS = ["CODCLI", "CODPROD"];

/** Código do RCA → clientes, da exportação: a primeira das duas colunas "NOVOCAMPO". */
function clientesDaExportacao() {
  const livro = XLSX.readFile(path.resolve(import.meta.dirname, "../referencia-oficial/R56/export.xlsx"));
  const [cabecalho, ...linhas] = XLSX.utils.sheet_to_json(livro.Sheets[livro.SheetNames[0]], { header: 1, raw: true, defval: null });
  const rca = cabecalho.indexOf("CODRCA"), clientes = cabecalho.indexOf("NOVOCAMPO");
  if (rca < 0 || clientes < 0) throw new Error("a exportação do R56 mudou de colunas");
  return new Map(linhas.filter((l) => l[rca] !== null).map((l) => [String(l[rca]), Number(l[clientes])]));
}

/** A conta do R56, Receita Líq. − CMV Liq., feita pelo mesmo código da tela. */
const CONTA = {
  disponivel: true,
  colunas: [{ chave: "RECEITA_LIQUIDA", rotulo: "Receita Líq.", precisaDeCusto: false }, { chave: "CMV_LIQ", rotulo: "CMV Liq.", precisaDeCusto: true }],
  contagens: [],
  calculadas: [{
    codigo: 1, nome: "RL - CMV", ativa: true, soNaWeb: false, textoOriginal: null,
    itens: [{ tipo: "coluna", valor: "RECEITA_LIQUIDA" }, { tipo: "operador", valor: "-" }, { tipo: "coluna", valor: "CMV_LIQ" }],
  }],
};

/** As diferenças, em texto. Vazio: tudo igual. */
function conferir(resultado, esperados) {
  const difs = [];
  const indice = (r, chave) => {
    const i = r.colunas.findIndex((c) => c.chave === chave);
    if (i < 0) throw new Error(`o resultado não trouxe ${chave}: a API já tem o código das colunas calculadas, e a sua matrícula o acesso 15?`);
    return i;
  };
  const [rca, clientes, mix] = [indice(resultado, "CODRCA"), indice(resultado, "CONT_CODCLI"), indice(resultado, "CONT_CODPROD")];
  const vistos = new Set();
  for (const l of resultado.linhas) {
    const codigo = String(l[rca]);
    vistos.add(codigo);
    if (!esperados.has(codigo)) difs.push(`RCA ${codigo}: não está na 9815`);
    else if (Number(l[clientes]) !== esperados.get(codigo)) difs.push(`RCA ${codigo}: ${l[clientes]} clientes na web, ${esperados.get(codigo)} na 9815`);
    if (!(Number(l[mix]) >= 1)) difs.push(`RCA ${codigo}: mix ${l[mix]}`);
  }
  for (const codigo of esperados.keys()) if (!vistos.has(codigo)) difs.push(`RCA ${codigo}: falta na web`);
  if (resultado.rodape[clientes] !== null || resultado.rodape[mix] !== null) difs.push("a contagem veio com total");

  const comConta = comColunasCalculadas(resultado, CONTA, true);
  const [conta, lucro] = [indice(comConta, chaveDaCalculada(1)), indice(comConta, "LB")];
  for (const l of [...comConta.linhas, comConta.rodape])
    if (Math.abs(Number(l[conta]) - Number(l[lucro])) > 0.005) difs.push(`Receita Líq. − CMV Liq. = ${l[conta]}, e o Lucro Bruto é ${l[lucro]} (${l[rca] ?? "total"})`);
  return difs;
}

function relatar(difs, linhas) {
  if (difs.length === 0) console.log(`✓ ${linhas} RCAs: clientes iguais aos da 9815, e Receita Líq. − CMV Liq. igual ao Lucro Bruto`);
  difs.slice(0, 15).forEach((d) => console.log(`✗ ${d}`));
  if (difs.length > 15) console.log(`  … e mais ${difs.length - 15}`);
}

if (process.argv.includes("--ensaio")) {
  // Um resultado feito da própria exportação passa; com um cliente a mais, um RCA a menos ou o lucro mexido, não.
  const esperados = clientesDaExportacao();
  const colunas = ["CODRCA", "RECEITA_LIQUIDA", "CMV_LIQ", "LB", "CONT_CODCLI", "CONT_CODPROD"].map((chave, i) => ({
    chave, rotulo: chave, tipo: i === 0 ? "texto" : i > 3 ? "quantidade" : "valor", casas: i > 0 && i < 4 ? 2 : 0, explicacao: null,
  }));
  const feito = () => ({ colunas, linhas: [...esperados].map(([c, n]) => [Number(c), 30, 10, 20, n, 1]), rodape: [null, 30, 10, 20, null, null], comparacao: null });
  const casos = [
    ["igual", (r) => r, 0],
    ["um cliente a mais", (r) => { r.linhas[0][4]++; return r; }, 1],
    ["um RCA a menos", (r) => { r.linhas.pop(); return r; }, 1],
    ["o lucro mexido em um centavo", (r) => { r.linhas[3][3] += 0.01; return r; }, 1],
    ["a contagem com total", (r) => { r.rodape[4] = 1; return r; }, 1],
  ];
  const erros = casos.filter(([, mexer, n]) => conferir(mexer(feito()), esperados).length !== n);
  erros.forEach(([nome]) => console.log(`✗ ${nome}`));
  if (esperados.size !== 275) { console.log(`✗ ${esperados.size} RCAs na exportação, e não 275`); erros.push(0); }
  console.log(erros.length ? "✗ rt30, ensaio: o script não confere" : `✓ rt30, ensaio: ${casos.length} casos, ${esperados.size} RCAs na referência`);
  process.exit(erros.length ? 1 : 0);
}

await entrar();
try {
  if (!process.argv.includes("--tempo")) {
    const { resultado, segundos } = await apurar({ ...NOVEMBRO, contagens: CONTAGENS });
    console.log(`rt30 — novembro/2026, filial 7, por RCA, com Clientes e Mix: ${s1(segundos)} s\n`);
    const difs = conferir(resultado, clientesDaExportacao());
    relatar(difs, resultado.linhas.length);
    process.exit(difs.length ? 1 : 0);
  }

  // Ordem espelhada: nem o cache nem a hora favorecem um lado.
  console.log("rt30 — o tempo com e sem Clientes e Mix, novembro/2026, filial 7, por RCA\n");
  const tempos = { sem: [], com: [] }, totais = new Set();
  for (const [nome, lado] of [["aquecimento", null], ["sem", "sem"], ["com", "com"], ["com", "com"], ["sem", "sem"]]) {
    const { resultado, segundos } = await apurar(lado === "com" ? { ...NOVEMBRO, contagens: CONTAGENS } : NOVEMBRO);
    if (lado) tempos[lado].push(segundos);
    totais.add(resultado.rodape[resultado.colunas.findIndex((c) => c.chave === "RECEITA_LIQUIDA")]?.toFixed(2));
    console.log(`${nome.padEnd(12)} ${s1(segundos).padStart(7)} s`);
  }
  if (totais.size !== 1) throw new Error("as passadas deram totais diferentes: os dados mudaram no meio da medição. Rode de novo");
  const media = (l) => l.reduce((s, x) => s + x, 0) / l.length;
  const acrescimo = 100 * (media(tempos.com) / media(tempos.sem) - 1);
  const ruido = Math.max(...Object.values(tempos).map((l) => 100 * (Math.max(...l) / Math.min(...l) - 1)));
  console.log(`\nMédia: ${s1(media(tempos.sem))} s sem, ${s1(media(tempos.com))} s com: ${s1(Math.abs(acrescimo))}% ${acrescimo >= 0 ? "a mais" : "a menos"}. Duas passadas iguais variaram até ${s1(ruido)}%.`);
} catch (e) {
  console.error(`\n✗ parou: ${e.message}`);
  process.exit(1);
}
```

- [ ] **Passo 2: o ensaio, sem API.** Ele prova que o script pega uma diferença.

```bash
node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs --ensaio
```

Esperado: `✓ rt30, ensaio: 5 casos, 275 RCAs na referência`.

- [ ] **Passo 3: os documentos.**

**Modificar** `docs/rotinas/9815-rentabilidade/DIVERGENCIAS.md`:

```diff
@@ -17,6 +17,7 @@ inclusive nos pontos que parecem defeito.
 | [6](#6-comparativa-por-ano-com-o-ano-final-inteiro) | Na COMPARATIVA por ANO, o 2º período vai de 01/01 a 31/12 do ano final, e não de 01/12 a 31/12 | filial 7, 2025 × 2026: a banda "2026" da 9815 tem RB 27.472.774,32, só dezembro; na web, o ano inteiro | **decidida** em 21/12/2026 |
 | [7](#7-pedidos-que-a-9815-não-apura-são-recusados-antes-de-consultar) | Pedidos que a 9815 não apura são recusados antes de consultar, com a razão em português | nenhum número: na rotina o pedido termina em erro do Oracle | **aprovada** com a especificação em 21/12/2026; o caso do SÓ DEVOLUÇÃO, confirmado em 23/12/2026 |
 | [8](#8-comparativa-com-datas-livres-variação-e-total) | A COMPARATIVA compara dois períodos de datas livres, com variação, total e gráfico, e cada período tem o seu %Despesas | nas métricas, nenhum além do nº 5; no %Despesas, a 9815 mostrou o de novembro (33,516) para outubro e novembro juntos | **decidida** em 23/12/2026 |
+| [9](#9-colunas-calculadas-com-total-e-sem-erro-na-divisão-por-zero) | As colunas calculadas ("Col Calculada") têm total no rodapé e mostram "—" na divisão por zero; a conta com custo não aparece sem o acesso 15 | nenhum nas contagens e nas contas que a 9815 consegue apurar | **decidida** em 28/12/2026 |
 
 ---
 
@@ -181,6 +182,26 @@ pessoa informou.
 dele. Contra a comparativa da 9815 conferem 14 das 18 métricas; LB, %LB, %MKP e % Part divergem pelo
 nº 5. O script é o [rt27](validacao/rt27_comparativo_contra_linear_e_9815.mjs).
 
+## 9. Colunas calculadas com total e sem erro na divisão por zero
+
+A web lê as fórmulas do "Col Calculada" na mesma `TAB_GER_FORMULA` da 9815, por usuário
+([R56](MEDICOES.md#r56--col-calculada-contagem-de-clientes-e-rl--cmv-líq)). As contagens e as contas dão
+o número dela, inclusive nos dois pontos que estranham: Clientes conta quem só devolveu, e Mix conta o
+produto que só tem estoque.
+
+| O que muda | Na 9815 | Na web | Tipo |
+|---|---|---|---|
+| Divisão por zero numa linha | derruba a apuração inteira (`ORA-01476`) | "—" na linha; célula vazia no Excel | número |
+| Total das contas no rodapé | vazio | a conta refeita com os totais das colunas. A contagem, e a conta que a usa, continuam sem total: distintos não se somam | acréscimo |
+| Conta com CMV ou Lucro Bruto, para quem não tem o acesso 15 | aparece, e revela o custo | não aparece; a janela diz qual coluna falta | restrição |
+| Coluna que ficou com o nome "NOVOCAMPO" | mostra "NOVOCAMPO" | mostra a própria conta; o nome gravado não muda | forma |
+
+**Decisão do Gabriel, em 28/12/2026**, com a
+[ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md).
+
+**Homologação:** o [rt30](validacao/rt30_contagem_contra_9815.mjs) confere os clientes por RCA contra o
+R56. O Mix ainda não tem exportação da 9815 para comparar.
+
 ---
 
 ## Em aberto no Minas Rural
```

**Modificar** `docs/rotinas/9815-rentabilidade/MEDICOES.md`:

```diff
@@ -1513,9 +1513,10 @@ de `max + 1` sem sequence nem lock.
 
 **Para a web:**
 
-- Uma "positivação" que conta quem só devolveu não é positivação. Se a web oferecer a contagem, que conte só quem comprou, e que seja registrado no DIVERGENCIAS.
-- As fórmulas do usuário ficam numa tabela nova, com prefixo próprio (EF Core), nunca na `tab_ger_formula`.
+- As fórmulas do usuário continuam na `tab_ger_formula`, a mesma da 9815, para quem já tem coluna lá continuar com ela na web. **Decisão do Gabriel em 28/12/2026**, no lugar da sugestão de 21/12/2026 (uma tabela nova).
+- A contagem é a da 9815, e conta quem só devolveu: a mesma coluna aparece nas duas telas e não pode dar dois números. Também de 28/12/2026, no lugar da sugestão de contar só quem comprou.
 - Na web, excluir uma fórmula grava na hora. Na 9815 a exclusão depende do próximo Adicionar (tabela acima).
+- O desenho é o da [ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md); o que difere da 9815 está no [DIVERGENCIAS nº 9](DIVERGENCIAS.md#9-colunas-calculadas-com-total-e-sem-erro-na-divisão-por-zero).
 
 **Limpeza:** o ✔ do rodapé da grade não habilita depois da lixeira (`print_06_grade_vazia_sem_gravar.png`). Em 21/12/2026 o Gabriel rodou no banco `DELETE FROM tab_ger_formula WHERE codrotina = 9815 AND matricula = 4893 AND codformula IN (2466, 2469)` → 2 linhas, `COMMIT`. A consulta de conferência voltou vazia: a matrícula 4893 está sem coluna calculada, como antes do R56.
 
```

**Modificar** `docs/rotinas/9815-rentabilidade/ESPECIFICACAO.md`:

```diff
@@ -37,7 +37,8 @@ rodapé.
 Comparativa (com as divergências nº 5 e nº 6), curva ABC, impressão, colunas calculadas,
 preferências de coluna (o equivalente da `tab_grid_control`). A Comparativa veio depois, com a
 [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md): até ela, o modo "Comparar períodos"
-aparecia no menu do Período como "em breve" (decisão do Gabriel em 22/12/2026; §6.1).
+aparecia no menu do Período como "em breve" (decisão do Gabriel em 22/12/2026; §6.1). As colunas
+calculadas têm a [ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md).
 
 ### Não entra (decidido)
 
```

**Modificar** `docs/rotinas/9815-rentabilidade/ESPECIFICACAO_COLUNAS_CALCULADAS.md`:

```diff
@@ -1,7 +1,8 @@
 # 9815 — Rentabilidade · Especificação das colunas calculadas
 
-> **Estado:** aprovada pelo Gabriel em 28/12/2026. Nada implementado: o plano é o
-> [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md).
+> **Estado:** aprovada pelo Gabriel em 28/12/2026. A primeira entrega do §10 (mostrar as colunas que já
+> existem) está implementada pelo [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), que diz o
+> que ele decidiu onde esta especificação não fixou. Falta a janela e a conferência com o banco (§8, `rt30`).
 > Completa a [ESPECIFICACAO.md](ESPECIFICACAO.md) (a apuração linear) e a
 > [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md): o que não está dito aqui segue o que
 > está lá. O "Col Calculada" da 9815 foi medido no R00d e no R56 ([MEDICOES.md](MEDICOES.md)).
```

**Modificar** `docs/rotinas/9815-rentabilidade/README.md`:

```diff
@@ -34,4 +34,4 @@ defeito, salvo divergência aprovada.
 | Plano da fatia 1 | ✅ [PLANO_FATIA_1.md](PLANO_FATIA_1.md) executado; os ganhos de tempo foram ligados em 23/12/2026. A consulta enxuta foi retirada em 22/12/2026 |
 | Implementação da fatia 1 | ✅ API e tela. Rodada final na Época em 23/12/2026: 41 cenários batem e 10 divergem, os já conhecidos ([TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md) §4). No Minas Rural os quatro cenários batem (R59 a R62). Falta reexportar R28, R29 e R40c |
 | Comparativo de períodos | implementado na API e na tela, pelo [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md). **Falta a conferência com o banco**: o [rt27](validacao/rt27_comparativo_contra_linear_e_9815.mjs) |
-| Colunas calculadas | [especificação](ESPECIFICACAO_COLUNAS_CALCULADAS.md) aprovada em 28/12/2026; [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md) escrito, aguarda a revisão do Gabriel. Nada implementado |
+| Colunas calculadas | [especificação](ESPECIFICACAO_COLUNAS_CALCULADAS.md) aprovada em 28/12/2026; a web já mostra as que existem na 9815, pelo [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), **desligadas nas duas bases** (`Bases:<Id>:ColunasCalculadas`). Falta a janela e o [rt30](validacao/rt30_contagem_contra_9815.mjs), que confere os números e mede o tempo |
```

**Modificar** `docs/plataforma/SCHEMA_BANCO.md`:

```diff
@@ -169,6 +169,22 @@ grupo `8501` sem linha correspondente.
 | `cliente_especial` | `CODCLI`, `CODFIL`, `MOSTRA_DRE` | entra se `MOSTRA_DRE = 'S'` **ou** `CONDVENDA = 5` |
 | `tab_ger_restricao_data_dre` | `MATRICULA`, `DTINI`, `DTFIM` | janela de data por usuário. **1 linha só** (matrícula 51, janela aberta) — fora do escopo do piloto |
 
+### `TAB_GER_FORMULA` — as colunas calculadas da Rentabilidade, por usuário
+
+Do `EPCTI`, criada para o "Col Calculada" da 9815. Chave: `PK_TAB_GER_FORMULA`, em `CODFORMULA`.
+
+| Coluna | Conteúdo |
+|---|---|
+| `CODFORMULA` | `NUMBER(8)`, `max + 1` sem sequence; único na tabela inteira |
+| `MATRICULA` | `NUMBER(8)`, o dono da coluna |
+| `CODROTINA` | `NUMBER(4)`: `9815`, ou `-9815` nas contas com contagem dentro, que só a web calcula |
+| `FORMULA` | `VARCHAR2(400)`: ` COUNT(DISTINCT CODCLI) ` ou `RECEITA_LIQUIDA - CMV_LIQ`. A 9815 o cola no SQL dela sem conferir |
+| `NOME_CAMPO` | `VARCHAR2(30)`; `NOVOCAMPO` é o que a 9815 dá a toda coluna nova |
+| `ATIVO` | `S` ou `N`; nulo vale como `N` |
+
+O banco é `WE8MSWIN1252`: uma letra acentuada ocupa um byte. Ver
+[ESPECIFICACAO_COLUNAS_CALCULADAS.md](../rotinas/9815-rentabilidade/ESPECIFICACAO_COLUNAS_CALCULADAS.md).
+
 ### `tab_log_exec_rotina` — a única escrita da 9815, **não usada no piloto**
 
 | Coluna | Conteúdo |
```

**Modificar** `docs/plataforma/BIFURCACAO_DE_BASES.md`:

```diff
@@ -252,6 +252,11 @@ lá → só então ligar regras. Nenhuma consulta é editada.
   (`false` — a tela abre no padrão e não lembra, sem erro). Para ligar lá: o bloco do
   [pr0](validacao/pr0_tab_web_preferencia_tela.sql) e a chave em `true`. Ver
   [PREFERENCIAS.md](PREFERENCIAS.md).
+- **Colunas calculadas da Rentabilidade.** `Bases:<Id>:ColunasCalculadas` (28/12/2026) nasce `false` nas
+  duas bases: a tela não mostra nada e a API não consulta. Na Época, liga depois do
+  [rt30](../rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs) `--tempo`. No Minas Rural,
+  só depois de conferir que a `TAB_GER_FORMULA` existe lá, com a mesma chave e o mesmo conjunto de
+  caracteres, e que o usuário da API pode ler e gravar nela.
 - **Dados de ambiente local.** Quem desenvolve precisa da `OracleMinasRural` no
   `appsettings.Development.json`, com o `EDI`; o `appsettings.example.json` ganha a chave.
 
```

- [ ] **Passo 4: conferir na tela, sem banco.** Quem coordena a execução sobe o front desta pasta na porta 3100
  com uma API de mentira que devolve os números do R56 e quatro colunas: Clientes, `RL − CMV Liq.` com o nome
  "NOVOCAMPO", uma desligada e uma que a web não lê. Nos **dois temas**:

| O que fazer | O que tem de aparecer |
|---|---|
| Apurar por RCA, novembro/2026 | duas colunas no fim: "Clientes", sem casas, e "Receita Líq. − CMV Liq.", com duas |
| Passar o mouse no título e no total vazio | a conta inteira; a razão de não haver total |
| Ordenar pela coluna nova | os "—" no fim, nos dois sentidos |
| Exportar | as duas colunas, com o número inteiro na célula |
| Comparar com outubro | as duas com os dois períodos e a "Var. %", já marcadas no botão Colunas |
| Entrar sem o acesso 15 | "Receita Líq. − CMV Liq." não aparece |
| Desligar a chave da base | a tela de antes, sem aviso nenhum |
| A leitura das colunas falhar | a grade sem elas, com o aviso na barra |

- [ ] **Passo 5: entregar o `rt30` ao Gabriel.** Com a API **desta branch** no ar e `KPI_LOGIN` e `KPI_SENHA` na
  sessão. O primeiro faz uma apuração, menos de dois minutos; o segundo, cinco, uns cinco minutos.

```powershell
node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs
```

```powershell
node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs --tempo
```

  Esperado no primeiro: os 275 RCAs iguais. **A execução não espera por ele:** segue para a tarefa 7. Quando a
  saída chegar, o tempo vai para o `TEMPO_DE_RESPOSTA.md`, antes de "O que não foi medido ou ficou sem
  explicação", e ligar a chave na Época é um pedido à parte ao Gabriel.

- [ ] **Passo 6: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `docs(rentabilidade): rt30 e a divergência nº 9, das colunas calculadas`.

### Tarefa 7: a API grava

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs`
- Modificar: `FormulaGravada`, `IColunasCalculadasRepository`, `ColunasCalculadasQueries`,
  `ColunasCalculadasRepository`, `ColunasCalculadasDtos`, `ColunasCalculadasService`,
  `ColunasCalculadasController`, `PreferenciasController`
- Modificar: `client-new-kpi/app/api/[...caminho]/route.ts`

**Interfaces:**
- Consome: `ContaDaColuna.DosItens`, `.Texto` e `.SoNaWeb` (tarefa 1); o serviço e o repositório da tarefa 3.
- Produz: `POST` com `{ nome, itens }` e `PUT /{codigo}` com `{ nome?, itens?, ativa? }`, que devolvem a
  `ColunaCalculadaDto`; `DELETE /{codigo}`, que devolve o código. Recusa é 400; coluna que não é da pessoa,
  404; cinco códigos repetidos seguidos, 409. Sempre com a mensagem em português.

- [ ] **Passo 1: escrever o teste que falha.**

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt28_colunas_calculadas.cs`:

```diff
@@ -9,6 +9,7 @@ using Epoca.Kpi.Api.Application.Features.Rentabilidade;
 using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
 using Epoca.Kpi.Api.Domain.Entities;
 using Epoca.Kpi.Api.Domain.Interfaces;
+using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;
 
 var falhas = 0;
 void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }
@@ -183,6 +184,76 @@ Console.WriteLine("\nE — as colunas de quem está logado");
     Afirmar(!new BaseConfigurada("x", "X", "", new RegrasDaBase()).ColunasCalculadas && !new OpcaoDeBase().ColunasCalculadas, "a chave nasce desligada");
 }
 
+// ── F. Criar, mudar e excluir ─────────────────────────────────────────────────────────────────────────────
+Console.WriteLine("\nF — o que se grava");
+{
+    static List<ItemDaContaDto?> Itens(params ItemDaConta[] itens) => [.. itens.Select(ItemDaContaDto.De)];
+    (ColunasCalculadasService Servico, TabelaFalsa Tabela) Montar(bool ligada = true)
+    {
+        var tabela = new TabelaFalsa();
+        tabela.Linhas.Add((144, new FormulaGravada { CodFormula = 2466, CodRotina = 9815, Formula = "LB", NomeCampo = "de outro", Ativo = "S" }));
+        return (new ColunasCalculadasService(tabela, new BaseFalsa(ligada)), tabela);
+    }
+    var (s, tabela) = Montar();
+
+    var clientes = await s.CriarAsync(4893, new(" Clientes ", Itens(Cont("CODCLI"))));
+    Afirmar(clientes.Valor is { Codigo: 2467, Nome: "Clientes", Ativa: true, SoNaWeb: false }, "o código é o próximo da tabela inteira");
+    Afirmar(tabela.Linhas[^1] is (4893, { CodRotina: 9815, Formula: " COUNT(DISTINCT CODCLI) ", NomeCampo: "Clientes", Ativo: "S" }), "gravada como a 9815 grava");
+    var porCliente = await s.CriarAsync(4893, new("Venda ÷ cliente, média", Itens(Col("RECEITA_LIQUIDA"), Op("/"), Cont("CODCLI"))));
+    Afirmar(porCliente.Valor is { Codigo: 2468, SoNaWeb: true } && tabela.Linhas[^1].Linha is { CodRotina: -9815, Formula: "RECEITA_LIQUIDA / NULLIF(COUNT(DISTINCT CODCLI), 0)" }, "com contagem dentro vai no -9815");
+
+    tabela.CodigosTomados = 3;
+    var disputada = await s.CriarAsync(4893, new("x", Itens(Col("QDE"))));
+    Afirmar(disputada.Valor?.Codigo == 2472, "código tomado no meio do caminho: pega o próximo", $"({disputada.Valor?.Codigo})");
+    tabela.CodigosTomados = 5;
+    Afirmar((await s.CriarAsync(4893, new("x", Itens(Col("QDE"))))).TipoErro == Epoca.Kpi.Api.Application.Common.ResultErrorType.Conflito, "cinco vezes seguidas: desiste e avisa");
+
+    foreach (var (nome, erro) in new (string?, string)[]
+    {
+        (null, "Dê um nome à coluna."), ("  ", "Dê um nome à coluna."), (new string('ã', 31), "O nome vai até 30 letras."), ("a\nb", "O nome tem uma quebra de linha ou tabulação."),
+        ("Venda − custo", "O banco não guarda o caractere \"−\". Troque-o no nome."), ("Top 😀", "O banco não guarda o caractere \"😀\". Troque-o no nome."),
+    })
+        Afirmar((await s.CriarAsync(4893, new(nome, Itens(Col("QDE"))))).Erro == erro, $"nome \"{nome?.ReplaceLineEndings("\\n")}\": {erro}");
+    Afirmar((await s.CriarAsync(4893, new(new string('ã', 30), Itens(Col("QDE"))))).Sucesso, "30 letras com acento cabem");
+    var antes = tabela.Linhas.Count;
+    Afirmar((await s.CriarAsync(4893, new("x", [new("coluna", "LB) FROM DUAL --")]))).Falha && (await s.CriarAsync(4893, new("x", [new("sql", "1")]))).Falha
+        && (await s.CriarAsync(4893, new("x", [new("0", "LB")]))).Falha && (await s.CriarAsync(4893, new("x", [null]))).Falha && (await s.CriarAsync(4893, new("x", null))).Falha, "parte que não é da lista");
+    Afirmar(tabela.Linhas.Count == antes, "nada recusado chega à tabela");
+
+    // Mudar: só o que veio, e só na linha da pessoa.
+    var renomeada = await s.AlterarAsync(4893, 2467, new(Nome: "Positivação"));
+    Afirmar(renomeada.Valor is { Nome: "Positivação", Ativa: true } && tabela.De(2467) is { Formula: " COUNT(DISTINCT CODCLI) ", CodRotina: 9815 }, "renomear não mexe na fórmula");
+    Afirmar((await s.AlterarAsync(4893, 2467, new(Ativa: false))).Valor is { Ativa: false, Nome: "Positivação" } && tabela.De(2467).Ativo == "N", "desligar");
+    await s.AlterarAsync(4893, 2467, new(Itens: Itens(Col("QDE"), Op("/"), Cont("CODCLI"))));
+    Afirmar(tabela.De(2467) is { CodRotina: -9815, Ativo: "N", NomeCampo: "Positivação" }, "passou a usar contagem numa conta: sai da 9815");
+    await s.AlterarAsync(4893, 2467, new(Itens: Itens(Col("QDE"))));
+    Afirmar(tabela.De(2467) is { CodRotina: 9815, Formula: "QDE" }, "deixou de usar: volta");
+    Afirmar((await s.AlterarAsync(4893, 2467, new())).Erro == "Nada a mudar na coluna.", "corpo vazio");
+
+    tabela.Linhas.Add((4893, new FormulaGravada { CodFormula = 3000, CodRotina = 9815, Formula = "SUM(QT*PUNIT)", NomeCampo = "velha", Ativo = "N" }));
+    Afirmar((await s.AlterarAsync(4893, 3000, new(Ativa: true))).Erro == "A web não lê esta conta: só dá para excluí-la." && tabela.De(3000).Ativo == "N", "a que a web não lê não pode ser ligada");
+    tabela.Linhas.Add((4893, new FormulaGravada { CodFormula = 3001, CodRotina = 9815, Formula = "QDE / COUNT(DISTINCT CODCLI)", NomeCampo = "à mão", Ativo = "N" }));
+    Afirmar((await s.AlterarAsync(4893, 3001, new(Ativa: true))).Sucesso && tabela.De(3001).CodRotina == -9815, "ligar uma que derrubaria a 9815 a tira de lá");
+
+    foreach (var (matricula, codigo) in new[] { (4893, 2466), (144, 2467), (4893, 9999) })
+        Afirmar((await s.AlterarAsync(matricula, codigo, new(Nome: "roubada"))).TipoErro == Epoca.Kpi.Api.Application.Common.ResultErrorType.NaoEncontrado
+            && (await s.ExcluirAsync(matricula, codigo)).TipoErro == Epoca.Kpi.Api.Application.Common.ResultErrorType.NaoEncontrado, $"a matrícula {matricula} não alcança a fórmula {codigo}");
+    Afirmar(tabela.De(2466).NomeCampo == "de outro" && tabela.De(2467).NomeCampo == "Positivação", "e elas continuam como estavam");
+    Afirmar((await s.ExcluirAsync(4893, 2467)).Valor == 2467 && tabela.Linhas.All(l => l.Linha.CodFormula != 2467), "excluir tira da tabela");
+
+    var (desligada, intocada) = Montar(ligada: false);
+    Afirmar((await desligada.CriarAsync(4893, new("x", Itens(Col("QDE"))))).Falha && (await desligada.AlterarAsync(144, 2466, new(Ativa: false))).Falha
+        && (await desligada.ExcluirAsync(144, 2466)).Falha && intocada.De(2466).Ativo == "S" && intocada.Leituras == 0, "base sem colunas calculadas: não grava nem lê");
+
+    // Os binds são posicionais: a ordem no SQL é a dos Add do repositório.
+    static string[] Binds(string sql) => [.. System.Text.RegularExpressions.Regex.Matches(sql, @":(\w+)").Select(m => m.Groups[1].Value)];
+    Afirmar(Binds(ColunasCalculadasQueries.Inserir).SequenceEqual(["codigo", "matricula", "rotina", "formula", "nome", "ativo"]), "binds do INSERT");
+    Afirmar(Binds(ColunasCalculadasQueries.Alterar).SequenceEqual(["nome", "formula", "rotina", "ativo", "codigo", "matricula"]), "binds do UPDATE");
+    Afirmar(Binds(ColunasCalculadasQueries.Excluir).SequenceEqual(["codigo", "matricula"]), "binds do DELETE");
+    foreach (var sql in new[] { ColunasCalculadasQueries.Listar, ColunasCalculadasQueries.Alterar, ColunasCalculadasQueries.Excluir })
+        Afirmar(sql.Contains("CODROTINA IN (9815, -9815)") && sql.Contains(":matricula"), "só as da pessoa e só as duas rotinas");
+}
+
 Console.WriteLine(falhas == 0 ? "\nrt28: tudo ok" : $"\nrt28: {falhas} falha(s)");
 return falhas == 0 ? 0 : 1;
 
@@ -196,10 +267,40 @@ sealed class TabelaFalsa : IColunasCalculadasRepository
 {
     public List<(int Matricula, FormulaGravada Linha)> Linhas { get; } = [];
     public int Leituras { get; private set; }
+    /// <summary>Quantos dos próximos códigos outra pessoa grava antes.</summary>
+    public int CodigosTomados { get; set; }
+
+    public FormulaGravada De(int codigo) => Linhas.Single(l => l.Linha.CodFormula == codigo).Linha;
 
     public Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken cancellationToken)
     {
         Leituras++;
         return Task.FromResult<IReadOnlyList<FormulaGravada>>([.. Linhas.Where(l => l.Matricula == matricula).Select(l => l.Linha).OrderBy(l => l.CodFormula)]);
     }
+
+    public Task<int> ProximoCodigoAsync(CancellationToken cancellationToken) => Task.FromResult(Linhas.Max(l => l.Linha.CodFormula) + 1);
+
+    public Task<bool> InserirAsync(int matricula, FormulaGravada formula, CancellationToken cancellationToken)
+    {
+        if (CodigosTomados > 0)
+        {
+            CodigosTomados--;
+            Linhas.Add((1, formula with { NomeCampo = "de outra pessoa" }));
+            return Task.FromResult(false);
+        }
+        Linhas.Add((matricula, formula));
+        return Task.FromResult(true);
+    }
+
+    public Task<bool> AlterarAsync(int matricula, int codigo, MudancaDaFormula m, CancellationToken cancellationToken)
+    {
+        var i = Linhas.FindIndex(l => l.Matricula == matricula && l.Linha.CodFormula == codigo);
+        if (i < 0) return Task.FromResult(false);
+        var l = Linhas[i].Linha;
+        Linhas[i] = (matricula, l with { NomeCampo = m.NomeCampo ?? l.NomeCampo, Formula = m.Formula ?? l.Formula, CodRotina = m.CodRotina ?? l.CodRotina, Ativo = m.Ativo ?? l.Ativo });
+        return Task.FromResult(true);
+    }
+
+    public Task<bool> ExcluirAsync(int matricula, int codigo, CancellationToken cancellationToken) =>
+        Task.FromResult(Linhas.RemoveAll(l => l.Matricula == matricula && l.Linha.CodFormula == codigo) > 0);
 }
```

- [ ] **Passo 2: rodar e ver falhar.** O comando do passo 2 da tarefa 1.

Esperado: `CS0246` em `MudancaDaFormula`.

- [ ] **Passo 3: o repositório.** A matrícula vai em todo `WHERE`.

**Modificar** `api-new-kpi/Domain/Entities/FormulaGravada.cs`:

```diff
@@ -23,3 +23,6 @@ public sealed record FormulaGravada
     /// <summary><c>S</c> = ativa; qualquer outra coisa, inclusive nulo, é desativada, como na 9815.</summary>
     public string? Ativo { get; init; }
 }
+
+/// <summary>O que muda numa fórmula; <c>null</c> deixa a coluna da tabela como está.</summary>
+public sealed record MudancaDaFormula(string? NomeCampo, string? Formula, int? CodRotina, string? Ativo);
```

**Modificar** `api-new-kpi/Domain/Interfaces/IColunasCalculadasRepository.cs`:

```diff
@@ -10,4 +10,16 @@ public interface IColunasCalculadasRepository
 {
     /// <summary>As fórmulas da pessoa, ativas ou não, na ordem do código.</summary>
     Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken cancellationToken);
+
+    /// <summary>O próximo código livre da tabela inteira: <c>max + 1</c>, como a 9815.</summary>
+    Task<int> ProximoCodigoAsync(CancellationToken cancellationToken);
+
+    /// <summary>Grava a linha. <c>false</c>: outra pessoa gravou este código antes (<c>PK_TAB_GER_FORMULA</c>), e é preciso outro.</summary>
+    Task<bool> InserirAsync(int matricula, FormulaGravada formula, CancellationToken cancellationToken);
+
+    /// <summary>Muda só o que vier preenchido. <c>false</c>: a pessoa não tem essa fórmula (mais).</summary>
+    Task<bool> AlterarAsync(int matricula, int codigo, MudancaDaFormula mudanca, CancellationToken cancellationToken);
+
+    /// <summary><c>false</c>: a pessoa não tem essa fórmula (mais).</summary>
+    Task<bool> ExcluirAsync(int matricula, int codigo, CancellationToken cancellationToken);
 }
```

**Modificar** `api-new-kpi/Infrastructure/Persistence/Queries/ColunasCalculadasQueries.cs`:

```diff
@@ -18,4 +18,36 @@ public static class ColunasCalculadasQueries
            AND CODROTINA IN {Rotinas}
          ORDER BY CODFORMULA
         """;
+
+    /// <summary>Sem bind. O código é único na tabela inteira, e não por pessoa.</summary>
+    public const string ProximoCodigo = "SELECT NVL(MAX(CODFORMULA), 0) + 1 FROM TAB_GER_FORMULA";
+
+    /// <summary>Binds, nesta ordem: <c>:codigo</c>, <c>:matricula</c>, <c>:rotina</c>, <c>:formula</c>, <c>:nome</c>, <c>:ativo</c>.</summary>
+    public const string Inserir = """
+        INSERT INTO TAB_GER_FORMULA (CODFORMULA, MATRICULA, CODROTINA, FORMULA, NOME_CAMPO, ATIVO)
+        VALUES (:codigo, :matricula, :rotina, :formula, :nome, :ativo)
+        """;
+
+    /// <summary>
+    /// Binds, nesta ordem: <c>:nome</c>, <c>:formula</c>, <c>:rotina</c>, <c>:ativo</c>, <c>:codigo</c>, <c>:matricula</c>. O que vier
+    /// nulo fica como está. A matrícula no <c>WHERE</c> é o que impede mudar a fórmula de outra pessoa.
+    /// </summary>
+    public static readonly string Alterar = $"""
+        UPDATE TAB_GER_FORMULA
+           SET NOME_CAMPO = NVL(:nome, NOME_CAMPO),
+               FORMULA    = NVL(:formula, FORMULA),
+               CODROTINA  = NVL(:rotina, CODROTINA),
+               ATIVO      = NVL(:ativo, ATIVO)
+         WHERE CODFORMULA = :codigo
+           AND MATRICULA  = :matricula
+           AND CODROTINA IN {Rotinas}
+        """;
+
+    /// <summary>Binds, nesta ordem: <c>:codigo</c>, <c>:matricula</c>.</summary>
+    public static readonly string Excluir = $"""
+        DELETE FROM TAB_GER_FORMULA
+         WHERE CODFORMULA = :codigo
+           AND MATRICULA  = :matricula
+           AND CODROTINA IN {Rotinas}
+        """;
 }
```

**Modificar** `api-new-kpi/Infrastructure/Persistence/Repositories/ColunasCalculadasRepository.cs`:

```diff
@@ -1,8 +1,10 @@
+using System.Data;
 using Dapper;
 using Epoca.Kpi.Api.Domain.Entities;
 using Epoca.Kpi.Api.Domain.Interfaces;
 using Epoca.Kpi.Api.Infrastructure.Persistence.Context;
 using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;
+using Oracle.ManagedDataAccess.Client;
 
 namespace Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;
 
@@ -11,6 +13,9 @@ public sealed class ColunasCalculadasRepository : IColunasCalculadasRepository
 {
     private const int TempoLimiteSegundos = 10;
 
+    /// <summary>ORA-00001: chave primária duplicada.</summary>
+    private const int ChaveDuplicada = 1;
+
     private readonly IOracleConnectionFactory _conexoes;
 
     public ColunasCalculadasRepository(IOracleConnectionFactory conexoes) => _conexoes = conexoes;
@@ -22,4 +27,60 @@ public sealed class ColunasCalculadasRepository : IColunasCalculadasRepository
             ColunasCalculadasQueries.Listar, new { matricula }, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken));
         return linhas.ToList();
     }
+
+    public async Task<int> ProximoCodigoAsync(CancellationToken cancellationToken)
+    {
+        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
+        return await conexao.ExecuteScalarAsync<int>(new CommandDefinition(
+            ColunasCalculadasQueries.ProximoCodigo, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken));
+    }
+
+    public async Task<bool> InserirAsync(int matricula, FormulaGravada formula, CancellationToken cancellationToken)
+    {
+        // A ORDEM É A DO SQL.
+        var parametros = new DynamicParameters();
+        parametros.Add("codigo", formula.CodFormula);
+        parametros.Add("matricula", matricula);
+        parametros.Add("rotina", formula.CodRotina);
+        parametros.Add("formula", formula.Formula, DbType.String);
+        parametros.Add("nome", formula.NomeCampo, DbType.String);
+        parametros.Add("ativo", formula.Ativo, DbType.String);
+        try
+        {
+            return await ExecutarAsync(ColunasCalculadasQueries.Inserir, parametros, cancellationToken) > 0;
+        }
+        catch (OracleException erro) when (erro.Number == ChaveDuplicada)
+        {
+            return false;
+        }
+    }
+
+    public async Task<bool> AlterarAsync(int matricula, int codigo, MudancaDaFormula mudanca, CancellationToken cancellationToken)
+    {
+        // A ORDEM É A DO SQL.
+        var parametros = new DynamicParameters();
+        parametros.Add("nome", mudanca.NomeCampo, DbType.String);
+        parametros.Add("formula", mudanca.Formula, DbType.String);
+        parametros.Add("rotina", mudanca.CodRotina, DbType.Int32);
+        parametros.Add("ativo", mudanca.Ativo, DbType.String);
+        parametros.Add("codigo", codigo);
+        parametros.Add("matricula", matricula);
+        return await ExecutarAsync(ColunasCalculadasQueries.Alterar, parametros, cancellationToken) > 0;
+    }
+
+    public async Task<bool> ExcluirAsync(int matricula, int codigo, CancellationToken cancellationToken)
+    {
+        var parametros = new DynamicParameters();
+        parametros.Add("codigo", codigo);
+        parametros.Add("matricula", matricula);
+        return await ExecutarAsync(ColunasCalculadasQueries.Excluir, parametros, cancellationToken) > 0;
+    }
+
+    /// <summary>Sem transação, o ODP.NET confirma o comando sozinho (autocommit).</summary>
+    private async Task<int> ExecutarAsync(string sql, DynamicParameters parametros, CancellationToken cancellationToken)
+    {
+        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
+        return await conexao.ExecuteAsync(new CommandDefinition(
+            sql, parametros, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken));
+    }
 }
```

- [ ] **Passo 4: as regras e as rotas.**

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/Dtos/ColunasCalculadasDtos.cs`:

```diff
@@ -5,6 +5,19 @@ namespace Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
 public sealed record ItemDaContaDto(string Tipo, string Valor)
 {
     public static ItemDaContaDto De(ItemDaConta item) => new(item.Tipo.ToString().ToLowerInvariant(), item.Valor);
+
+    /// <summary>O item como a API o entende. Tipo que não existe vira um que o <see cref="ContaDaColuna"/> recusa.</summary>
+    public ItemDaConta ParaItem() => new(
+        Tipo switch
+        {
+            "coluna" => TipoDeItem.Coluna,
+            "contagem" => TipoDeItem.Contagem,
+            "numero" => TipoDeItem.Numero,
+            "operador" => TipoDeItem.Operador,
+            "funcao" => TipoDeItem.Funcao,
+            _ => (TipoDeItem)(-1),
+        },
+        Valor);
 }
 
 /// <summary>Uma coluna calculada da pessoa.</summary>
@@ -14,6 +27,12 @@ public sealed record ItemDaContaDto(string Tipo, string Valor)
 public sealed record ColunaCalculadaDto(
     int Codigo, string Nome, bool Ativa, bool SoNaWeb, IReadOnlyList<ItemDaContaDto>? Itens, string? TextoOriginal);
 
+/// <summary>O corpo do <c>POST</c>: uma coluna nova, que nasce ativa.</summary>
+public sealed record NovaColunaCalculadaDto(string? Nome, IReadOnlyList<ItemDaContaDto?>? Itens);
+
+/// <summary>O corpo do <c>PUT</c>: só muda o que vier. Sem <c>Itens</c>, a fórmula gravada não é reescrita.</summary>
+public sealed record MudancaDaColunaCalculadaDto(string? Nome = null, IReadOnlyList<ItemDaContaDto?>? Itens = null, bool? Ativa = null);
+
 /// <summary>Uma coluna da grade que a conta pode usar.</summary>
 /// <param name="PrecisaDeCusto">só a vê quem tem o acesso 15.</param>
 public sealed record ColunaDaContaDto(string Chave, string Rotulo, bool PrecisaDeCusto);
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/ColunasCalculadasService.cs`:

```diff
@@ -1,3 +1,4 @@
+using System.Text;
 using Epoca.Kpi.Api.Application.Common;
 using Epoca.Kpi.Api.Application.Common.Bases;
 using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
@@ -7,11 +8,26 @@ using Epoca.Kpi.Api.Domain.Interfaces;
 namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;
 
 /// <summary>
-/// As colunas calculadas de quem está logado (ESPECIFICACAO_COLUNAS_CALCULADAS): lê da <c>TAB_GER_FORMULA</c>, a mesma tabela da 9815,
-/// para quem já tem coluna lá continuar com ela aqui.
+/// As colunas calculadas de quem está logado (ESPECIFICACAO_COLUNAS_CALCULADAS): lê e grava na <c>TAB_GER_FORMULA</c>, a mesma tabela
+/// da 9815, para quem já tem coluna lá continuar com ela aqui.
+///
+/// <para><b>O que se grava é sempre o texto da <see cref="ContaDaColuna"/></b>, nunca um que a tela mandou: a 9815 o cola no SQL dela.</para>
 /// </summary>
 public sealed class ColunasCalculadasService
 {
+    /// <summary>O tamanho do <c>NOME_CAMPO</c>. O banco é de um byte por letra: 30 letras, com ou sem acento.</summary>
+    public const int TamanhoMaximoDoNome = 30;
+
+    /// <summary>Quantas vezes pegar outro código quando o do <c>max + 1</c> já foi usado no meio do caminho.</summary>
+    private const int TentativasDeCodigo = 5;
+
+    private const string SemColunas = "Esta base não guarda colunas calculadas.";
+    private const string NaoExiste = "Esta coluna não existe mais. Ela pode ter sido excluída na 9815.";
+
+    /// <summary>O <c>WE8MSWIN1252</c> do banco: o que não cabe nele viraria <c>¿</c> ao gravar.</summary>
+    private static readonly Encoding LetrasDoBanco = CodePagesEncodingProvider.Instance.GetEncoding(
+        1252, EncoderFallback.ExceptionFallback, DecoderFallback.ExceptionFallback)!;
+
     private readonly IColunasCalculadasRepository _repositorio;
     private readonly IBaseAtual _baseAtual;
 
@@ -34,6 +50,102 @@ public sealed class ColunasCalculadasService
             [.. CatalogoDaConta.Contagens.Select(c => new ContagemDaContaDto(c.Campo, c.Rotulo))]);
     }
 
+    /// <summary>Cria a coluna, já ativa. O código da rotina sai da conta: com contagem dentro, a 9815 não pode enxergá-la.</summary>
+    public async Task<Result<ColunaCalculadaDto>> CriarAsync(
+        int matricula, NovaColunaCalculadaDto nova, CancellationToken cancellationToken = default)
+    {
+        if (!_baseAtual.Base.ColunasCalculadas) return Result<ColunaCalculadaDto>.Invalido(SemColunas);
+        var nome = NomeValido(nova.Nome);
+        if (nome.Falha) return Result<ColunaCalculadaDto>.Invalido(nome.Erro!);
+        var conta = Conta(nova.Itens);
+        if (conta.Falha) return Result<ColunaCalculadaDto>.Invalido(conta.Erro!);
+
+        for (var i = 0; i < TentativasDeCodigo; i++)
+        {
+            var linha = new FormulaGravada
+            {
+                CodFormula = await _repositorio.ProximoCodigoAsync(cancellationToken),
+                CodRotina = RotinaDa(conta.Valor!),
+                Formula = conta.Valor!.Texto,
+                NomeCampo = nome.Valor,
+                Ativo = "S",
+            };
+            if (await _repositorio.InserirAsync(matricula, linha, cancellationToken))
+                return Result<ColunaCalculadaDto>.Ok(ComoDto(linha));
+        }
+        return Result<ColunaCalculadaDto>.Conflito("Muitas colunas estão sendo criadas agora. Tente de novo.");
+    }
+
+    /// <summary>Muda o nome, a conta ou se está ativa: só o que vier.</summary>
+    public async Task<Result<ColunaCalculadaDto>> AlterarAsync(
+        int matricula, int codigo, MudancaDaColunaCalculadaDto mudanca, CancellationToken cancellationToken = default)
+    {
+        if (!_baseAtual.Base.ColunasCalculadas) return Result<ColunaCalculadaDto>.Invalido(SemColunas);
+        if (mudanca is { Nome: null, Itens: null, Ativa: null }) return Result<ColunaCalculadaDto>.Invalido("Nada a mudar na coluna.");
+
+        string? nome = null;
+        if (mudanca.Nome is not null)
+        {
+            var conferido = NomeValido(mudanca.Nome);
+            if (conferido.Falha) return Result<ColunaCalculadaDto>.Invalido(conferido.Erro!);
+            nome = conferido.Valor;
+        }
+        ContaDaColuna? nova = null;
+        if (mudanca.Itens is not null)
+        {
+            var conferida = Conta(mudanca.Itens);
+            if (conferida.Falha) return Result<ColunaCalculadaDto>.Invalido(conferida.Erro!);
+            nova = conferida.Valor;
+        }
+
+        var gravada = await ObterAsync(matricula, codigo, cancellationToken);
+        if (gravada is null) return Result<ColunaCalculadaDto>.NaoEncontrado(NaoExiste);
+        // Ligar uma conta que a web não lê poria na apuração da 9815 um texto que ninguém conferiu.
+        if ((nova ?? ContaDaColuna.DoTexto(gravada.Formula)) is not { } conta)
+            return Result<ColunaCalculadaDto>.Invalido("A web não lê esta conta: só dá para excluí-la.");
+
+        var mudou = await _repositorio.AlterarAsync(matricula, codigo,
+            new MudancaDaFormula(nome, nova?.Texto, RotinaDa(conta), mudanca.Ativa is { } ativa ? (ativa ? "S" : "N") : null), cancellationToken);
+        return mudou && await ObterAsync(matricula, codigo, cancellationToken) is { } atual
+            ? Result<ColunaCalculadaDto>.Ok(ComoDto(atual))
+            : Result<ColunaCalculadaDto>.NaoEncontrado(NaoExiste);
+    }
+
+    /// <summary>Exclui de verdade, das duas telas. O valor é o código excluído.</summary>
+    public async Task<Result<int>> ExcluirAsync(int matricula, int codigo, CancellationToken cancellationToken = default)
+    {
+        if (!_baseAtual.Base.ColunasCalculadas) return Result<int>.Invalido(SemColunas);
+        return await _repositorio.ExcluirAsync(matricula, codigo, cancellationToken)
+            ? Result<int>.Ok(codigo)
+            : Result<int>.NaoEncontrado(NaoExiste);
+    }
+
+    private async Task<FormulaGravada?> ObterAsync(int matricula, int codigo, CancellationToken cancellationToken) =>
+        (await _repositorio.ListarAsync(matricula, cancellationToken)).FirstOrDefault(f => f.CodFormula == codigo);
+
+    private static int RotinaDa(ContaDaColuna conta) => conta.SoNaWeb ? FormulaGravada.RotinaSoDaWeb : FormulaGravada.RotinaDa9815;
+
+    private static Result<ContaDaColuna> Conta(IReadOnlyList<ItemDaContaDto?>? itens) =>
+        ContaDaColuna.DosItens(itens?.Select(i => i?.ParaItem()!).ToList());
+
+    private static Result<string> NomeValido(string? texto)
+    {
+        var nome = texto?.Trim() ?? "";
+        if (nome.Length == 0) return Result<string>.Invalido("Dê um nome à coluna.");
+        if (nome.Length > TamanhoMaximoDoNome) return Result<string>.Invalido($"O nome vai até {TamanhoMaximoDoNome} letras.");
+        if (nome.Any(char.IsControl)) return Result<string>.Invalido("O nome tem uma quebra de linha ou tabulação.");
+        try
+        {
+            LetrasDoBanco.GetByteCount(nome);
+            return Result<string>.Ok(nome);
+        }
+        catch (EncoderFallbackException e)
+        {
+            var letra = e.CharUnknownHigh != 0 ? new string([e.CharUnknownHigh, e.CharUnknownLow]) : e.CharUnknown.ToString();
+            return Result<string>.Invalido($"O banco não guarda o caractere \"{letra}\". Troque-o no nome.");
+        }
+    }
+
     private static ColunaCalculadaDto ComoDto(FormulaGravada gravada)
     {
         var conta = ContaDaColuna.DoTexto(gravada.Formula);
```

**Modificar** `api-new-kpi/Controllers/ColunasCalculadasController.cs`:

```diff
@@ -16,6 +16,9 @@ namespace Epoca.Kpi.Api.Controllers;
 [Route("api/rentabilidade/colunas-calculadas")]
 public sealed class ColunasCalculadasController : ControllerBase
 {
+    /// <summary>Uma conta de 200 partes tem uns 10 KB.</summary>
+    private const int TamanhoMaximoDoCorpo = 32 * 1024;
+
     private readonly ColunasCalculadasService _servico;
 
     public ColunasCalculadasController(ColunasCalculadasService servico) => _servico = servico;
@@ -29,6 +32,47 @@ public sealed class ColunasCalculadasController : ControllerBase
         return Ok(ApiResponse<ColunasCalculadasDto>.Ok(await _servico.ListarAsync(sessao.Matricula, cancellationToken)));
     }
 
+    /// <summary>Cria uma coluna, já ativa.</summary>
+    [HttpPost]
+    [RequestSizeLimit(TamanhoMaximoDoCorpo)]
+    [ProducesResponseType(typeof(ApiResponse<ColunaCalculadaDto>), StatusCodes.Status200OK)]
+    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status400BadRequest)]
+    public async Task<IActionResult> Criar([FromBody] NovaColunaCalculadaDto nova, CancellationToken cancellationToken)
+    {
+        if (SessaoDaRentabilidade.De(User) is not { } sessao) return SemMatricula();
+        return Resposta(await _servico.CriarAsync(sessao.Matricula, nova, cancellationToken));
+    }
+
+    /// <summary>Muda o nome, a conta ou se está ativa: só o que vier no corpo. 404 se a coluna não é (mais) da pessoa.</summary>
+    [HttpPut("{codigo:int}")]
+    [RequestSizeLimit(TamanhoMaximoDoCorpo)]
+    [ProducesResponseType(typeof(ApiResponse<ColunaCalculadaDto>), StatusCodes.Status200OK)]
+    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status400BadRequest)]
+    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status404NotFound)]
+    public async Task<IActionResult> Alterar(int codigo, [FromBody] MudancaDaColunaCalculadaDto mudanca, CancellationToken cancellationToken)
+    {
+        if (SessaoDaRentabilidade.De(User) is not { } sessao) return SemMatricula();
+        return Resposta(await _servico.AlterarAsync(sessao.Matricula, codigo, mudanca, cancellationToken));
+    }
+
+    /// <summary>Exclui a coluna, das duas telas. Devolve o código excluído.</summary>
+    [HttpDelete("{codigo:int}")]
+    [ProducesResponseType(typeof(ApiResponse<int>), StatusCodes.Status200OK)]
+    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status404NotFound)]
+    public async Task<IActionResult> Excluir(int codigo, CancellationToken cancellationToken)
+    {
+        if (SessaoDaRentabilidade.De(User) is not { } sessao) return SemMatricula();
+        return Resposta(await _servico.ExcluirAsync(sessao.Matricula, codigo, cancellationToken));
+    }
+
+    private IActionResult Resposta<T>(Result<T> resultado) => resultado switch
+    {
+        { Sucesso: true } => Ok(ApiResponse<T>.Ok(resultado.Valor!)),
+        { TipoErro: ResultErrorType.NaoEncontrado } => NotFound(ApiResponse<object>.Falha(resultado.Erro!)),
+        { TipoErro: ResultErrorType.Conflito } => Conflict(ApiResponse<object>.Falha(resultado.Erro!)),
+        _ => BadRequest(ApiResponse<object>.Falha(resultado.Erro!)),
+    };
+
     // 403, e não 401, como nas preferências: um 401 encerraria a sessão no BFF, e entrar de novo não traria a matrícula.
     private ObjectResult SemMatricula() =>
         StatusCode(StatusCodes.Status403Forbidden, ApiResponse<object>.Falha("Sessão sem matrícula. Entre novamente."));
```

**Modificar** `client-new-kpi/app/api/[...caminho]/route.ts`:

```diff
@@ -53,4 +53,4 @@ async function repassar(requisicao: Request, { params }: Contexto) {
   return resposta;
 }
 
-export { repassar as GET, repassar as POST };
+export { repassar as DELETE, repassar as GET, repassar as POST, repassar as PUT };
```

**Modificar** `api-new-kpi/Controllers/PreferenciasController.cs`:

```diff
@@ -37,8 +37,7 @@ public sealed class PreferenciasController : ControllerBase
     /// <summary>
     /// Junta o trecho do corpo ao guardado — só as chaves enviadas mudam.
     ///
-    /// <para><c>POST</c>, e não <c>PATCH</c>: o BFF do Next só repassa <c>GET</c> e
-    /// <c>POST</c>.</para>
+    /// <para><c>POST</c>, e não <c>PATCH</c>: o BFF do Next não repassa <c>PATCH</c>.</para>
     /// </summary>
     [HttpPost("{tela}")]
     [RequestSizeLimit(64 * 1024)]
```

- [ ] **Passo 5: rodar e ver passar.** O comando do passo 2 da tarefa 1.

Esperado: `rt28: tudo ok`.

- [ ] **Passo 6: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): criar, mudar e excluir colunas calculadas na API`.

### Tarefa 8: o editor da conta

O que a janela faz, sem a janela: tudo puro, para o `rt29` provar sem navegador.

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt29_colunas_calculadas.mjs`
- Criar: `client-new-kpi/lib/rentabilidade/editorDaConta.ts`

**Interfaces:**
- Consome: `calcular`, `interpretar`, `textoDaConta` e `temNomeProprio` (tarefa 4).
- Produz: `Rascunho { itens, posicao, campo }`, `RASCUNHO_VAZIO`, `rascunhoDe`; `digitar`, `confirmar`, `inserir`,
  `apagar`, `remover`, `mover` e `itensDoRascunho`; `buscar(campo, dados, veCusto): { colunas, contagens }`;
  `exemplo(…): Exemplo`, os números da linha; `nomeSugerido`, `nomeAoSalvar`, `MAXIMO_DO_NOME`;
  `MudancaDaColuna`, `comMudanca`, `comColuna` e `semColuna`, que mudam a lista sem alterar a anterior.

- [ ] **Passo 1: escrever o teste que falha.**

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt29_colunas_calculadas.mjs`:

```diff
@@ -19,6 +19,25 @@ import {
   nomeDaColuna,
 } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
 import { calcular, interpretar, textoDaConta } from "../../../../client-new-kpi/lib/rentabilidade/conta.ts";
+import {
+  RASCUNHO_VAZIO,
+  apagar,
+  buscar,
+  comColuna,
+  comMudanca,
+  confirmar,
+  digitar,
+  exemplo,
+  inserir,
+  itensDoRascunho,
+  mover,
+  nomeAoSalvar,
+  nomeSugerido,
+  numeroDigitado,
+  rascunhoDe,
+  remover,
+  semColuna,
+} from "../../../../client-new-kpi/lib/rentabilidade/editorDaConta.ts";
 import { gerarPlanilha } from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
 import { formatar } from "../../../../client-new-kpi/lib/rentabilidade/formato.ts";
 import { ordenar } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
@@ -245,4 +264,71 @@ const lista = dados(calculada(10, "Clientes", "#CODCLI"), calculada(11, "Venda/c
   eq(dois.titulos.slice(5), ["Clientes nov/2026", "Clientes out/2026", "Clientes var. %", "Venda/cliente nov/2026", "Venda/cliente out/2026", "Venda/cliente var. %"], "na comparação, as três de cada uma");
 }
 
+// ── Montar a conta na janela ─────────────────────────────────────────────────
+{
+  const col = (valor) => ({ tipo: "coluna", valor });
+  const conta = (r) => textoDaConta(r.itens, catalogo) + (r.campo ? ` [${r.campo}]` : "");
+  /** Digita letra por letra, como o campo recebe. */
+  const teclar = (r, texto) => [...texto].reduce((a, letra) => digitar(a, a.campo + letra), r);
+
+  let r = inserir(RASCUNHO_VAZIO, col("QDE"));
+  r = teclar(r, "*1,2");
+  eq(conta(r), "QDE Fat. × [1,2]", "operador entra na hora; o número espera no campo");
+  eq(textoDaConta(itensDoRascunho(r), catalogo), "QDE Fat. × 1,2", "mas a conta já o mostra");
+  eq(conta(confirmar(r, [])), "QDE Fat. × 1,2", "Enter confirma o número");
+  eq(conta(teclar(r, "+")), "QDE Fat. × 1,2 +", "o operador também");
+  eq(conta(inserir(teclar(r, "/"), col("LB"))), "QDE Fat. × 1,2 ÷ Lucro Bruto", "e o clique numa coluna");
+  eq(conta(teclar(RASCUNHO_VAZIO, "(2+3)*4/")), "(2 + 3) × 4 ÷", "uma conta inteira pelo teclado");
+  eq(conta(digitar(RASCUNHO_VAZIO, " 10 − 2 ÷ 5")), "10 − 2 ÷ [5]", "ou colada");
+  eq(conta(teclar(RASCUNHO_VAZIO, "abat./d")), " [abat./d]", "depois da primeira letra, o sinal é da busca");
+  eq(conta(confirmar(teclar(RASCUNHO_VAZIO, "cli"), buscar("cli", catalogo, true).contagens.map((o) => o.item))), "Clientes", "Enter na busca escolhe a primeira");
+  eq(conta(confirmar(teclar(RASCUNHO_VAZIO, "xyz"), [])), " [xyz]", "sem achados, o texto fica");
+  eq(conta(inserir(teclar(RASCUNHO_VAZIO, "luc"), col("LB"))), "Lucro Bruto", "o clique limpa a busca");
+  eq(confirmar(RASCUNHO_VAZIO, [col("LB")]), RASCUNHO_VAZIO, "Enter com o campo vazio não faz nada");
+
+  r = rascunhoDe(itens("RECEITA_LIQUIDA / QDE + LB"));
+  eq(conta(apagar(r)), "Receita Líq. ÷ QDE Fat. +", "Backspace tira a última");
+  const semQde = remover(r, 2);
+  eq(conta(inserir(semQde, { tipo: "contagem", valor: "CODCLI" })), "Receita Líq. ÷ Clientes + Lucro Bruto", "a parte nova entra no lugar da que saiu");
+  eq(conta(inserir(mover(semQde, 99), { tipo: "operador", valor: "-" })), "Receita Líq. ÷ +Lucro Bruto −", "e o cursor volta ao fim");
+  ok(apagar(RASCUNHO_VAZIO) === RASCUNHO_VAZIO && mover(r, -3).posicao === 0, "nos limites, nada quebra");
+
+  eq(["1.500", "1.500,75", "1.2", "1,20", ",5", "12,", "007", "0,00", "1.234.567"].map(numeroDigitado), ["1500", "1500.75", "1.2", "1.20", "0.5", "12", "7", "0.00", "1234567"], "números em pt-BR");
+  eq(["", "abc", "1,2,3", "1.2.3", ".", ",", "1234567890123456"].map(numeroDigitado), Array(7).fill(null), "o que não é número");
+  eq(conta(teclar(RASCUNHO_VAZIO, "1,2,3+")), " [1,2,3+]", "número malfeito fica no campo, sem entrar na conta");
+
+  const nomes = (campo, veCusto = true) => { const b = buscar(campo, catalogo, veCusto); return [...b.colunas, ...b.contagens].map((o) => o.rotulo); };
+  eq(nomes("liq"), ["Receita Líq.", "ST Liq.", "CMV Liq."], "busca sem acento");
+  eq(nomes("DEVOLUÇ"), ["Devolução"], "com acento e maiúscula");
+  eq(nomes("br"), ["Receita Bruta", "Lucro Bruto", "Peso Br."], "no meio do nome");
+  eq(nomes("p"), ["Peso Br.", "Pedidos"], "colunas antes das contagens");
+  eq(nomes("lucro", false), [], "o que o acesso não mostra não é oferecido");
+  eq(nomes("12,5").length, 14, "com um número no campo, a lista inteira");
+
+  eq(nomeSugerido(itens("RECEITA_LIQUIDA - LB"), catalogo), "Receita Líq. - Lucro Bruto", "o hífen no lugar do −, que o banco não tem");
+  const longo = nomeSugerido(itens("RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO )"), catalogo);
+  ok(longo.length <= 30 && longo.endsWith("…"), `até 30 letras: "${longo}"`);
+
+  const nova = itens("LB / QDE");
+  const aoSalvar = (nome, conta) => nomeAoSalvar({ ...calculada(5, nome, conta) }, nova, catalogo);
+  eq(nomeAoSalvar(null, nova, catalogo), "Lucro Bruto ÷ QDE Fat.", "coluna nova: a conta");
+  eq(aoSalvar("Meu lucro", "LB"), "Meu lucro", "o nome que alguém deu fica");
+  eq(aoSalvar("Lucro Bruto", "LB"), "Lucro Bruto ÷ QDE Fat.", "o que era a conta acompanha a nova");
+  eq(aoSalvar("NOVOCAMPO", "LB"), "Lucro Bruto ÷ QDE Fat.", "e o da 9815 também");
+
+  const partes = (conta, i = 0) => exemplo(resultado, i, itens(conta), catalogo);
+  eq(partes("RECEITA_LIQUIDA / #CODCLI"), { linha: "ANA", partes: ["3.624.679,88", "", "91"], total: "39.831,65" }, "os números de uma linha de verdade");
+  eq(partes("RECEITA_LIQUIDA / #CODCLI", 1), { linha: "BIA", partes: ["(30,00)", "", "0"], total: "—" }, "na outra linha, a divisão por zero");
+  eq(partes("RECEITA_LIQUIDA / #CODPROD"), { linha: "ANA", partes: ["3.624.679,88", "", null], total: null }, "contagem não apurada");
+  eq(partes("RECEITA_LIQUIDA /").total, null, "conta incompleta");
+  eq(partes("#CODCLI").total, "91", "contagem sozinha sem casas");
+  eq(exemplo({ ...resultado, linhas: [] }, 0, itens("LB"), catalogo), null, "sem linhas");
+
+  const lista = dados(calculada(5, "a", "LB"), calculada(9, "b", "QDE"));
+  eq(comMudanca(lista, 5, { ativa: false }).calculadas.map((c) => c.ativa), [false, true], "ligar e desligar na hora");
+  eq(comColuna(lista, calculada(7, "c", "LB")).calculadas.map((c) => c.codigo), [5, 7, 9], "a nova na ordem do código");
+  eq(semColuna(lista, 5).calculadas.map((c) => c.codigo), [9], "excluir");
+  ok(lista.calculadas[0].ativa, "a lista de antes não muda: é a que volta se a gravação falhar");
+}
+
 console.log(`rt29: ${n} verificações ok`);
```

- [ ] **Passo 2: rodar e ver falhar.** O comando do passo 2 da tarefa 4.

Esperado: `ERR_MODULE_NOT_FOUND` com `editorDaConta.ts`.

- [ ] **Passo 3: o editor.**

**Criar** `client-new-kpi/lib/rentabilidade/editorDaConta.ts`:

```ts
import { temNomeProprio } from "@/lib/rentabilidade/colunasCalculadas";
import { calcular, interpretar, textoDaConta, type CatalogoDaConta } from "@/lib/rentabilidade/conta";
import { formatar } from "@/lib/rentabilidade/formato";
import type { ColunaCalculada, ColunasCalculadas, ItemDaConta, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * Montar a conta na janela (ESPECIFICACAO_COLUNAS_CALCULADAS §7): o que cada tecla e cada clique fazem com o rascunho, a busca, o nome
 * sugerido e os números de exemplo. Puro, para o `rt29`; o desenho está em `app/rentabilidade/JanelaDeColunasCalculadas.tsx`.
 */

export interface Rascunho {
  itens: readonly ItemDaConta[];
  /** Onde entra a próxima parte: antes deste índice. Tirar uma parte o leva para o lugar dela, e a nova entra ali. */
  posicao: number;
  /** O que está escrito no campo e ainda não virou parte: um número pela metade, ou uma busca. */
  campo: string;
}

export const RASCUNHO_VAZIO: Rascunho = { itens: [], posicao: 0, campo: "" };

export const rascunhoDe = (itens: readonly ItemDaConta[]): Rascunho => ({ itens, posicao: itens.length, campo: "" });

/** O que se digita e o operador que vai à conta. */
const OPERADORES: Record<string, string> = { "+": "+", "-": "-", "−": "-", "*": "*", "×": "*", "/": "/", "÷": "/", "(": "(", ")": ")" };

/** O começo do campo que ainda pode ser um número: "1.234,5", "12,", ",5". */
const NUMERO = /^(?:\d[\d.]*,?\d*|,\d*)/;

/**
 * O número digitado, com ponto, ou `null`. Vírgula é o decimal; ponto seguido de três algarismos é o milhar ("1.500" é mil e
 * quinhentos), e qualquer outro ponto é o decimal ("1.2", como se escrevia na 9815). Até 15 algarismos, o que a conta guarda exato.
 */
export function numeroDigitado(texto: string): string | null {
  const limpo = texto.trim();
  let numero: string;
  if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(limpo)) numero = limpo.replaceAll(".", "").replace(",", ".");
  else if (/^(\d+([.,]\d*)?|[.,]\d+)$/.test(limpo)) numero = limpo.replace(",", ".");
  else return null;
  if (numero.replace(".", "").length > 15) return null;
  const [inteiro = "", decimal = ""] = numero.split(".");
  return `${inteiro.replace(/^0+(?=\d)/, "") || "0"}${decimal ? `.${decimal}` : ""}`;
}

function comItem(r: Rascunho, item: ItemDaConta): Rascunho {
  return { itens: r.itens.toSpliced(r.posicao, 0, item), posicao: r.posicao + 1, campo: "" };
}

/** O número que está no campo vira parte; uma busca só sai do campo. */
function semCampo(r: Rascunho): Rascunho {
  const numero = numeroDigitado(r.campo);
  return numero === null ? { ...r, campo: "" } : comItem(r, { tipo: "numero", valor: numero });
}

/** O clique numa coluna, numa contagem ou num operador. O número que estava no campo entra antes. */
export const inserir = (r: Rascunho, item: ItemDaConta): Rascunho => comItem(semCampo(r), item);

/**
 * O campo mudou. Número fica no campo até aparecer outra coisa; operador entra na conta na hora, com o número que vinha antes. Depois da
 * primeira letra tudo é busca, porque há nomes com sinal ("Abat./Desc.").
 */
export function digitar(r: Rascunho, campo: string): Rascunho {
  let atual: Rascunho = { ...r, campo: "" };
  let resto = campo.trimStart();
  while (resto !== "") {
    const escrito = NUMERO.exec(resto)?.[0] ?? "";
    const depois = resto.slice(escrito.length).trimStart();
    const operador = OPERADORES[depois[0] ?? ""];
    if (operador === undefined || (escrito !== "" && numeroDigitado(escrito) === null)) return { ...atual, campo: resto };
    if (escrito !== "") atual = semCampo({ ...atual, campo: escrito });
    atual = comItem(atual, { tipo: "operador", valor: operador });
    resto = depois.slice(1).trimStart();
  }
  return atual;
}

/** `Enter`: o número do campo entra; numa busca, a primeira achada. Sem o que fazer, nada muda. */
export function confirmar(r: Rascunho, achados: readonly ItemDaConta[]): Rascunho {
  if (numeroDigitado(r.campo) !== null) return semCampo(r);
  const primeiro = achados[0];
  return r.campo.trim() !== "" && primeiro ? comItem(r, primeiro) : r;
}

/** `Backspace` com o campo vazio: a parte antes do cursor sai. */
export const apagar = (r: Rascunho): Rascunho => (r.posicao === 0 ? r : remover(r, r.posicao - 1));

/** O clique numa parte: ela sai, e o cursor fica no lugar dela. */
export const remover = (r: Rascunho, indice: number): Rascunho => ({ ...r, itens: r.itens.toSpliced(indice, 1), posicao: indice });

export const mover = (r: Rascunho, posicao: number): Rascunho => ({
  ...r,
  posicao: Math.max(0, Math.min(r.itens.length, posicao)),
});

/** A conta como ficará: com o número que ainda está no campo. */
export const itensDoRascunho = (r: Rascunho): readonly ItemDaConta[] => (numeroDigitado(r.campo) === null ? r.itens : semCampo(r).itens);

const semAcento = (texto: string): string =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export interface Opcao {
  item: ItemDaConta;
  rotulo: string;
}

/**
 * As colunas e as contagens que se oferecem, pelo nome, com ou sem acento; quem começa pelo que foi digitado vem antes. A coluna que o
 * acesso da pessoa não mostra não aparece. Com um número no campo, a lista fica inteira.
 */
export function buscar(campo: string, dados: CatalogoDaConta, veCusto: boolean): { colunas: Opcao[]; contagens: Opcao[] } {
  const termo = numeroDigitado(campo) === null ? semAcento(campo) : "";
  const filtrar = (opcoes: Opcao[]): Opcao[] => {
    const achadas = opcoes.filter((o) => semAcento(o.rotulo).includes(termo));
    return [
      ...achadas.filter((o) => semAcento(o.rotulo).startsWith(termo)),
      ...achadas.filter((o) => !semAcento(o.rotulo).startsWith(termo)),
    ];
  };
  return {
    colunas: filtrar(
      dados.colunas
        .filter((c) => veCusto || !c.precisaDeCusto)
        .map((c) => ({ item: { tipo: "coluna", valor: c.chave }, rotulo: c.rotulo })),
    ),
    contagens: filtrar(dados.contagens.map((c) => ({ item: { tipo: "contagem", valor: c.campo }, rotulo: c.rotulo }))),
  };
}

/** O tamanho do `NOME_CAMPO` no banco. */
export const MAXIMO_DO_NOME = 30;

/** O nome que a própria conta sugere, no tamanho e com as letras que o banco guarda (o `−` não existe nele). */
export function nomeSugerido(itens: readonly ItemDaConta[], catalogo: CatalogoDaConta): string {
  const texto = textoDaConta(itens, catalogo).replaceAll("−", "-");
  return texto.length <= MAXIMO_DO_NOME ? texto : `${texto.slice(0, MAXIMO_DO_NOME - 1).trimEnd()}…`;
}

/**
 * O nome com que a conta montada será gravada. Numa coluna que já existe, o nome que alguém deu fica; o que era a própria conta (ou o
 * "NOVOCAMPO" da 9815) acompanha a conta nova.
 */
export function nomeAoSalvar(emEdicao: ColunaCalculada | null, itens: readonly ItemDaConta[], catalogo: CatalogoDaConta): string {
  const dado = emEdicao !== null && temNomeProprio(emEdicao) && emEdicao.nome !== nomeSugerido(emEdicao.itens ?? [], catalogo);
  return dado ? emEdicao.nome : nomeSugerido(itens, catalogo);
}

export interface Exemplo {
  /** O nome da linha, como na grade: "6890 · ANA SOUZA". */
  linha: string;
  /** O valor de cada parte; `""` nos operadores e nos números, `null` na contagem que esta apuração não fez. */
  partes: (string | null)[];
  /** O resultado da conta; `null` enquanto ela não fecha ou falta uma contagem. */
  total: string | null;
}

/**
 * A conta com os números de uma linha da apuração, ou `null` sem linhas. Na comparação de períodos, os do período principal.
 * `resultado` é o da API, que tem as contagens.
 */
export function exemplo(
  resultado: ResultadoRentabilidade,
  indice: number,
  itens: readonly ItemDaConta[],
  catalogo: CatalogoDaConta,
): Exemplo | null {
  const linha = resultado.linhas[indice];
  if (linha === undefined) return null;
  const posicaoDe = (item: ItemDaConta) =>
    resultado.colunas.findIndex((c) => c.chave === (item.tipo === "contagem" ? `CONT_${item.valor}` : item.valor));
  const naConta = (item: ItemDaConta) => item.tipo === "coluna" || item.tipo === "contagem";

  const partes = itens.map((item) => {
    if (!naConta(item)) return "";
    const i = posicaoDe(item);
    return i < 0 ? null : formatar(linha[i] ?? null, resultado.colunas[i]!);
  });
  const lida = interpretar(itens, catalogo);
  const falta = itens.some((item) => naConta(item) && posicaoDe(item) < 0);
  const soContagem = itens.length === 1 && itens[0]!.tipo === "contagem";
  const total =
    "erro" in lida || falta
      ? null
      : formatar(
          calcular(lida.arvore, (item) => {
            const v = linha[posicaoDe(item)] ?? null;
            return v === null ? null : Number(v);
          }),
          { chave: "", rotulo: "", tipo: "calculada", casas: soContagem ? 0 : 2 },
        );
  const nome = resultado.colunas.flatMap((c, i) => (c.tipo === "texto" && linha[i] !== null ? [formatar(linha[i]!, c)] : []));
  return { linha: nome.join(" · "), partes, total };
}

// ── A lista em cache ─────────────────────────────────────────────────────────

export type MudancaDaColuna = Partial<Pick<ColunaCalculada, "nome" | "itens" | "ativa">>;

/** A lista com a coluna mudada, antes ou depois de o banco responder. */
export const comMudanca = (dados: ColunasCalculadas, codigo: number, mudanca: Partial<ColunaCalculada>): ColunasCalculadas => ({
  ...dados,
  calculadas: dados.calculadas.map((c) => (c.codigo === codigo ? { ...c, ...mudanca } : c)),
});

/** A lista com a coluna criada, na ordem do código. */
export const comColuna = (dados: ColunasCalculadas, coluna: ColunaCalculada): ColunasCalculadas => ({
  ...dados,
  calculadas: [...dados.calculadas.filter((c) => c.codigo !== coluna.codigo), coluna].sort((a, b) => a.codigo - b.codigo),
});

export const semColuna = (dados: ColunasCalculadas, codigo: number): ColunasCalculadas => ({
  ...dados,
  calculadas: dados.calculadas.filter((c) => c.codigo !== codigo),
});
```

- [ ] **Passo 4: rodar e ver passar.** O comando do passo 2 da tarefa 4, e o `tsc`.

Esperado: `rt29: 130 verificações ok`; `tsc` sem saída.

- [ ] **Passo 5: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): o editor da conta das colunas calculadas`.

### Tarefa 9: a janela

**Arquivos:**
- Criar: `client-new-kpi/app/rentabilidade/JanelaDeColunasCalculadas.tsx`
- Modificar: `client-new-kpi/hooks/useColunasCalculadas.ts`, `client-new-kpi/app/rentabilidade/page.tsx`,
  `client-new-kpi/components/ui/ModalDeEdicao.tsx`, `client-new-kpi/app/globals.css`

**Interfaces:**
- Consome: as rotas da tarefa 7, o editor da tarefa 8 e `esquecerCalculada` (tarefa 4).
- Produz: `useEdicaoDasCalculadas(): EdicaoDasCalculadas { criar, mudar, excluir }`; no `ModalDeEdicao`, as
  propriedades opcionais `rodape` e `alturaFixa`, com `onAplicar` agora opcional.

- [ ] **Passo 1: as gravações.** Uma de cada vez, na ordem dos cliques.

**Modificar** `client-new-kpi/hooks/useColunasCalculadas.ts`:

```diff
@@ -1,22 +1,26 @@
 "use client";
 
-import { useQuery } from "@tanstack/react-query";
+import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
 import { useSessao } from "@/hooks/useSessao";
 import { chaveDeColunasCalculadas } from "@/lib/chavesPorBase";
+import { comColuna, comMudanca, semColuna, type MudancaDaColuna } from "@/lib/rentabilidade/editorDaConta";
 import { apiClient } from "@/services/apiClient";
-import type { ColunasCalculadas } from "@/types/rentabilidade";
+import type { ColunaCalculada, ColunasCalculadas, ItemDaConta } from "@/types/rentabilidade";
 
 const CAMINHO = "/api/rentabilidade/colunas-calculadas";
 
+function useChave() {
+  const { data: usuario } = useSessao();
+  return { baseId: usuario?.base.id ?? null, matricula: usuario?.matricula ?? null };
+}
+
 /**
- * As colunas calculadas da pessoa, lidas ao abrir a tela. A tabela é a da 9815, onde ela também pode ter mexido: por isso a leitura
- * vence em um minuto, como a do `/opcoes`. Base sem colunas calculadas responde `disponivel: false`, com as listas vazias.
+ * As colunas calculadas da pessoa, lidas ao abrir a tela e de novo ao abrir a janela (`refetch`). A tabela é a da 9815, onde ela também
+ * pode ter mexido: por isso a leitura vence em um minuto, como a do `/opcoes`. Base sem colunas calculadas responde
+ * `disponivel: false`, com as listas vazias.
  */
 export function useColunasCalculadas() {
-  const { data: usuario } = useSessao();
-  const baseId = usuario?.base.id ?? null;
-  const matricula = usuario?.matricula ?? null;
-
+  const { baseId, matricula } = useChave();
   return useQuery({
     queryKey: chaveDeColunasCalculadas(baseId, matricula),
     queryFn: () => apiClient.get<ColunasCalculadas>(CAMINHO),
@@ -24,3 +28,69 @@ export function useColunasCalculadas() {
     staleTime: 60 * 1000,
   });
 }
+
+export interface EdicaoDasCalculadas {
+  criar: (nova: { nome: string; itens: readonly ItemDaConta[] }) => Promise<ColunaCalculada>;
+  mudar: (codigo: number, mudanca: MudancaDaColuna) => Promise<ColunaCalculada>;
+  excluir: (codigo: number) => Promise<number>;
+}
+
+/** Uma gravação de cada vez, na ordem dos cliques: ligar e desligar depressa não pode chegar trocado ao banco. */
+const EM_FILA = { id: "colunas-calculadas" };
+
+/**
+ * As gravações da janela. **Mudar vale na tela na hora**, e volta ao que era se a API recusar; criar e excluir esperam a resposta (o
+ * código é do banco, e excluir não tem volta). Quem chama mostra o erro ao lado da linha.
+ */
+export function useEdicaoDasCalculadas(): EdicaoDasCalculadas {
+  const cliente = useQueryClient();
+  const { baseId, matricula } = useChave();
+  const queryKey = chaveDeColunasCalculadas(baseId, matricula);
+  const naLista = (f: (dados: ColunasCalculadas) => ColunasCalculadas) =>
+    cliente.setQueryData<ColunasCalculadas>(queryKey, (dados) => dados && f(dados));
+
+  const criar = useMutation({
+    scope: EM_FILA,
+    mutationFn: (nova: { nome: string; itens: readonly ItemDaConta[] }) => apiClient.post<ColunaCalculada>(CAMINHO, nova),
+    // Uma leitura em curso traria a lista de antes da gravação.
+    onMutate: () => cliente.cancelQueries({ queryKey }),
+    onSuccess: (coluna) => naLista((dados) => comColuna(dados, coluna)),
+  });
+
+  const mudar = useMutation({
+    scope: EM_FILA,
+    mutationFn: ({ codigo, mudanca }: { codigo: number; mudanca: MudancaDaColuna }) =>
+      apiClient.put<ColunaCalculada>(`${CAMINHO}/${codigo}`, mudanca),
+    onMutate: async ({ codigo, mudanca }) => {
+      await cliente.cancelQueries({ queryKey });
+      const antes = cliente.getQueryData<ColunasCalculadas>(queryKey)?.calculadas.find((c) => c.codigo === codigo);
+      naLista((dados) => comMudanca(dados, codigo, mudanca));
+      return antes;
+    },
+    onSuccess: ({ soNaWeb }, { codigo, mudanca }) => {
+      // Só o que a tela não sabia: um clique dado enquanto esta gravava já vale na lista.
+      if (mudanca.itens) naLista((dados) => comMudanca(dados, codigo, { soNaWeb }));
+    },
+    onError: (_erro, { codigo, mudanca }, antes) => {
+      if (antes) {
+        const desfeito = Object.fromEntries(Object.keys(mudanca).map((campo) => [campo, antes[campo as keyof MudancaDaColuna]]));
+        naLista((dados) => comMudanca(dados, codigo, desfeito));
+      }
+      void cliente.invalidateQueries({ queryKey });
+    },
+  });
+
+  const excluir = useMutation({
+    scope: EM_FILA,
+    mutationFn: (codigo: number) => apiClient.delete<number>(`${CAMINHO}/${codigo}`),
+    onMutate: () => cliente.cancelQueries({ queryKey }),
+    onSuccess: (_resposta, codigo) => naLista((dados) => semColuna(dados, codigo)),
+    onError: () => void cliente.invalidateQueries({ queryKey }),
+  });
+
+  return {
+    criar: criar.mutateAsync,
+    mudar: (codigo, mudanca) => mudar.mutateAsync({ codigo, mudanca }),
+    excluir: excluir.mutateAsync,
+  };
+}
```

- [ ] **Passo 2: a moldura.** Os modais que já existem não passam as propriedades novas, e ficam como estão.

**Modificar** `client-new-kpi/components/ui/ModalDeEdicao.tsx`:

```diff
@@ -1,6 +1,7 @@
 "use client";
 
 import { useEffect, useId, useRef } from "react";
+import { cn } from "@/lib/cn";
 
 /**
  * Um modal que edita um RASCUNHO e só grava no Aplicar — nasceu para os filtros da
@@ -12,6 +13,8 @@ import { useEffect, useId, useRef } from "react";
  * dimensões, o Aplicar não pode sumir para o fim dela.
  *
  * - **Aplicar** grava (`onAplicar`); **Cancelar**, o × e o `Esc` descartam (`onCancelar`).
+ * - **Com `rodape` próprio não há rascunho**: cada ação do modal já grava, o rodapé é o de quem chama, e o × e o
+ *   `Esc` só fecham.
  * - **Clique no fundo não fecha**, como no detalhamento da DRE: um clique fora dado sem querer
  *   jogaria fora o que a pessoa marcou. Restam as saídas deliberadas.
  * - Ao abrir, o foco vai a `focoInicial` (senão o navegador o dá ao primeiro controle, que é o
@@ -27,6 +30,8 @@ export function ModalDeEdicao({
   devolverFocoA,
   onCancelar,
   onAplicar,
+  rodape,
+  alturaFixa = false,
   children,
 }: {
   aberto: boolean;
@@ -38,7 +43,11 @@ export function ModalDeEdicao({
   focoInicial?: React.RefObject<HTMLElement | null>;
   devolverFocoA: React.RefObject<HTMLElement | null>;
   onCancelar: () => void;
-  onAplicar: () => void;
+  onAplicar?: () => void;
+  /** No lugar do Cancelar e do Aplicar. */
+  rodape?: React.ReactNode;
+  /** Para o conteúdo que muda de tamanho enquanto se digita. */
+  alturaFixa?: boolean;
   children: React.ReactNode;
 }) {
   const ref = useRef<HTMLDialogElement>(null);
@@ -65,7 +74,7 @@ export function ModalDeEdicao({
         e.preventDefault();
         onCancelar();
       }}
-      className="dialogo-de-edicao"
+      className={cn("dialogo-de-edicao", alturaFixa && "altura-fixa")}
       style={{ "--largura-do-modal": largura } as React.CSSProperties}
     >
       {aberto && (
@@ -77,8 +86,8 @@ export function ModalDeEdicao({
             <button
               type="button"
               onClick={onCancelar}
-              aria-label="Fechar sem aplicar"
-              title="Fechar sem aplicar"
+              aria-label={rodape ? "Fechar" : "Fechar sem aplicar"}
+              title={rodape ? "Fechar" : "Fechar sem aplicar"}
               className="grid size-[var(--altura-controle)] shrink-0 place-items-center rounded-[var(--radius-md)] border border-[var(--border-strong)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
             >
               <svg
@@ -100,20 +109,24 @@ export function ModalDeEdicao({
           <div className="min-h-0 flex-1 overflow-auto px-5 py-4">{children}</div>
 
           <footer className="flex flex-wrap justify-end gap-3 border-t border-[var(--border)] px-5 py-4">
-            <button
-              type="button"
-              onClick={onCancelar}
-              className="h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
-            >
-              Cancelar
-            </button>
-            <button
-              type="button"
-              onClick={onAplicar}
-              className="h-[var(--altura-controle)] rounded-[var(--radius-md)] bg-[var(--primary)] px-5 text-[length:var(--fs-base)] font-semibold text-white transition-opacity hover:opacity-90"
-            >
-              Aplicar
-            </button>
+            {rodape ?? (
+              <>
+                <button
+                  type="button"
+                  onClick={onCancelar}
+                  className="h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
+                >
+                  Cancelar
+                </button>
+                <button
+                  type="button"
+                  onClick={onAplicar}
+                  className="h-[var(--altura-controle)] rounded-[var(--radius-md)] bg-[var(--primary)] px-5 text-[length:var(--fs-base)] font-semibold text-white transition-opacity hover:opacity-90"
+                >
+                  Aplicar
+                </button>
+              </>
+            )}
           </footer>
         </>
       )}
```

**Modificar** `client-new-kpi/app/globals.css`:

```diff
@@ -2304,6 +2304,29 @@ html[data-tema="claro"] .cartao-login {
   background: rgb(0 0 0 / 0.6);
 }
 
+/* Janela cuja lista encolhe com a busca: sem altura fixa, ela pularia a cada letra. */
+.dialogo-de-edicao.altura-fixa {
+  height: 85vh;
+}
+
+/* O campo dentro da conta, nas colunas calculadas da Rentabilidade. No fim da conta
+   ele ocupa o que sobra da linha; entre duas partes, o bastante para o cursor e um
+   número, e cresce com o que se escreve onde o navegador sabe medir. */
+.campo-da-conta {
+  min-width: 9em;
+}
+
+/* Quem mostra o foco é a caixa da conta inteira. */
+.campo-da-conta:focus-visible {
+  outline: none;
+}
+
+.campo-da-conta.no-meio {
+  min-width: 2.5em;
+  width: 5em;
+  field-sizing: content;
+}
+
 /* A busca de dimensões, no alto do "Agrupar e filtrar". */
 .busca-de-dimensoes {
   width: 16em;
```

- [ ] **Passo 3: a janela e o botão.**

**Criar** `client-new-kpi/app/rentabilidade/JanelaDeColunasCalculadas.tsx`:

```tsx
"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { EdicaoDasCalculadas } from "@/hooks/useColunasCalculadas";
import { chaveDaCalculada, colunaSemAcesso, contaPorExtenso, nomeDaColuna, temNomeProprio } from "@/lib/rentabilidade/colunasCalculadas";
import { interpretar, textoDoItem } from "@/lib/rentabilidade/conta";
import {
  MAXIMO_DO_NOME,
  RASCUNHO_VAZIO,
  apagar,
  buscar,
  confirmar,
  digitar,
  exemplo,
  inserir,
  itensDoRascunho,
  mover,
  nomeAoSalvar,
  rascunhoDe,
  remover,
  type Opcao,
  type Rascunho,
} from "@/lib/rentabilidade/editorDaConta";
import { ModalDeEdicao } from "@/components/ui/ModalDeEdicao";
import type { ColunaCalculada, ColunasCalculadas, ItemDaConta, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * A janela das colunas calculadas (ESPECIFICACAO_COLUNAS_CALCULADAS §7): em cima, as colunas da pessoa, que se ligam, se renomeiam e se
 * excluem na própria linha; embaixo, a conta que se monta **com os números de uma linha da grade**, para conferir antes de salvar.
 *
 * Cada ação grava na hora: não há Aplicar. O rascunho da conta sobrevive a fechar e abrir a janela. As regras são as de
 * `lib/rentabilidade/editorDaConta.ts`.
 */

const FOCO = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

const BOTAO =
  "cursor-pointer rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-1 " +
  "text-[length:var(--fs-apoio)] text-[var(--text-primary)] hover:border-[var(--primary)] " + FOCO;

const TITULO = "text-[length:var(--fs-apoio)] font-semibold text-[var(--text-secondary)]";

const OPERADORES: { valor: string; nome: string }[] = [
  { valor: "+", nome: "mais" },
  { valor: "-", nome: "menos" },
  { valor: "*", nome: "vezes" },
  { valor: "/", nome: "dividido por" },
  { valor: "(", nome: "abre parêntese" },
  { valor: ")", nome: "fecha parêntese" },
];

const mensagemDe = (e: unknown): string => (e instanceof Error ? e.message : "Não foi possível gravar.");

/** O clique não tira o foco do campo: quem alterna entre digitar e clicar continua digitando. */
const semTirarOFoco = (e: React.MouseEvent) => e.preventDefault();

export function JanelaDeColunasCalculadas({
  aberta,
  dados,
  resultado,
  veCusto,
  edicao,
  aoReusarCodigo,
  onFechar,
  devolverFocoA,
}: {
  aberta: boolean;
  dados: ColunasCalculadas;
  /** O resultado da API, com as contagens: é dele a linha de exemplo. */
  resultado: ResultadoRentabilidade;
  veCusto: boolean;
  edicao: EdicaoDasCalculadas;
  /** Uma coluna nasceu ou saiu: a escolha guardada do comparativo esquece o código dela. */
  aoReusarCodigo: (chave: string) => void;
  onFechar: () => void;
  devolverFocoA: React.RefObject<HTMLElement | null>;
}) {
  const [rascunho, setRascunho] = useState<Rascunho>(RASCUNHO_VAZIO);
  /** A coluna cuja conta está em edição; `null`: uma nova. */
  const [editando, setEditando] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const refCampo = useRef<HTMLInputElement>(null);

  // A que estava em edição pode ter sido excluída aqui ou na 9815: a conta montada vira uma nova.
  const emEdicao = dados.calculadas.find((c) => c.codigo === editando) ?? null;
  const itens = itensDoRascunho(rascunho);
  const nome = nomeAoSalvar(emEdicao, itens, dados);
  const lida = interpretar(itens, dados);
  const impedimento = "erro" in lida ? lida.erro || "Monte a conta da coluna." : null;

  const mudar = (r: Rascunho) => {
    setErro(null);
    setRascunho(r);
  };
  const limpar = () => {
    mudar(RASCUNHO_VAZIO);
    setEditando(null);
  };

  const salvar = async () => {
    if (salvando || impedimento !== null) return;
    setSalvando(true);
    setErro(null);
    try {
      if (emEdicao) {
        await edicao.mudar(emEdicao.codigo, { itens: [...itens], ...(nome !== emEdicao.nome ? { nome } : {}) });
      } else {
        const criada = await edicao.criar({ nome, itens });
        aoReusarCodigo(chaveDaCalculada(criada.codigo));
      }
      setRascunho(RASCUNHO_VAZIO);
      setEditando(null);
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ModalDeEdicao
      aberto={aberta}
      titulo="Colunas calculadas"
      largura="60rem"
      alturaFixa
      focoInicial={refCampo}
      devolverFocoA={devolverFocoA}
      onCancelar={onFechar}
      rodape={
        <>
          <p role="alert" className="mr-auto min-w-0 self-center text-[length:var(--fs-apoio)] text-[var(--negative)] empty:hidden">
            {erro}
          </p>
          <button
            type="button"
            onClick={limpar}
            aria-disabled={itens.length === 0 && rascunho.campo === "" && !emEdicao}
            className={cn(
              "h-[var(--altura-controle)] cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5",
              "text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              "aria-disabled:cursor-not-allowed aria-disabled:text-[var(--text-muted)]",
              FOCO,
            )}
          >
            {emEdicao ? "Desistir da edição" : "Limpar"}
          </button>
          <button
            type="button"
            onClick={() => void salvar()}
            aria-disabled={impedimento !== null || salvando}
            aria-busy={salvando}
            title={impedimento ?? undefined}
            className={cn(
              "h-[var(--altura-controle)] cursor-pointer rounded-[var(--radius-md)] bg-[var(--primary)] px-5",
              "text-[length:var(--fs-base)] font-semibold text-white hover:opacity-90",
              "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
              FOCO,
            )}
          >
            {salvando ? "Gravando…" : emEdicao ? "Salvar a conta" : "Adicionar coluna"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <section aria-label="Suas colunas" className="flex flex-col gap-2">
          <h3 className={TITULO}>Suas colunas</h3>
          {dados.calculadas.length === 0 ? (
            <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
              Você ainda não tem nenhuma. Monte a primeira abaixo: ela aparece no fim da grade, em toda apuração sua.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)]">
              {dados.calculadas.map((c) => (
                <LinhaDaColuna
                  key={c.codigo}
                  coluna={c}
                  dados={dados}
                  veCusto={veCusto}
                  emEdicao={c.codigo === emEdicao?.codigo}
                  edicao={edicao}
                  onEditar={(partes) => {
                    mudar(rascunhoDe(partes));
                    setEditando(c.codigo);
                    refCampo.current?.focus();
                  }}
                  aoExcluir={() => {
                    if (editando === c.codigo) limpar();
                    aoReusarCodigo(chaveDaCalculada(c.codigo));
                  }}
                />
              ))}
            </ul>
          )}
        </section>

        <Montagem
          titulo={emEdicao ? `Conta de "${nomeDaColuna(emEdicao, dados)}"` : "Nova coluna"}
          dados={dados}
          resultado={resultado}
          veCusto={veCusto}
          rascunho={rascunho}
          itens={itens}
          mensagem={"erro" in lida ? lida.erro : null}
          nome={nome}
          refCampo={refCampo}
          onMudar={mudar}
        />
      </div>
    </ModalDeEdicao>
  );
}

// ── As colunas da pessoa ─────────────────────────────────────────────────────

function LinhaDaColuna({
  coluna: c,
  dados,
  veCusto,
  emEdicao,
  edicao,
  onEditar,
  aoExcluir,
}: {
  coluna: ColunaCalculada;
  dados: ColunasCalculadas;
  veCusto: boolean;
  emEdicao: boolean;
  edicao: EdicaoDasCalculadas;
  onEditar: (itens: ItemDaConta[]) => void;
  aoExcluir: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const refExcluir = useRef<HTMLButtonElement>(null);
  const nome = nomeDaColuna(c, dados);
  const conta = contaPorExtenso(c, dados);
  const semAcesso = colunaSemAcesso(c.itens, dados, veCusto);

  const gravar = async (acao: () => Promise<unknown>) => {
    setErro(null);
    try {
      await acao();
      return true;
    } catch (e) {
      setErro(mensagemDe(e));
      return false;
    }
  };
  const excluir = async () => {
    if (excluindo) return;
    setExcluindo(true);
    if (await gravar(() => edicao.excluir(c.codigo))) aoExcluir();
    else {
      setExcluindo(false);
      setConfirmando(false);
    }
  };

  return (
    <li className={cn("flex flex-col gap-1 px-3 py-2", emEdicao && "bg-[var(--primary-dim)]")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {c.itens === null ? (
          <span className="w-[21.5em] max-w-full truncate pl-[2.375rem] text-[length:var(--fs-base)] text-[var(--text-muted)]" title={nome}>
            {nome}
          </span>
        ) : (
          <div className="flex w-[21.5em] max-w-full items-center gap-3 text-[length:var(--fs-base)]">
            <input
              type="checkbox"
              checked={c.ativa}
              onChange={(e) => void gravar(() => edicao.mudar(c.codigo, { ativa: e.target.checked }))}
              aria-label={`Mostrar "${nome}" na grade`}
              title={c.ativa ? "Tirar da grade, sem excluir" : "Mostrar na grade"}
              className="size-4 shrink-0 cursor-pointer accent-[var(--primary)]"
            />
            <CampoDoNome
              // Outro nome chegou (a 9815, ou a volta de uma gravação que falhou): o campo recomeça dele.
              key={c.nome}
              nome={temNomeProprio(c) ? c.nome : ""}
              rotulo={nome}
              onGravar={(novo) => void gravar(() => edicao.mudar(c.codigo, { nome: novo }))}
            />
          </div>
        )}
        {/* A conta que já é o nome não se repete. */}
        <span className="min-w-0 flex-1 truncate text-[length:var(--fs-apoio)] text-[var(--text-secondary)]" title={conta}>
          {conta !== nome && conta}
        </span>
        {c.soNaWeb && (
          <span
            title="A 9815 não faz conta com contagem: lá esta coluna não aparece."
            className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-1.5 text-[length:var(--fs-rotulo)] text-[var(--text-secondary)]"
          >
            só na web
          </span>
        )}
        <div className="flex shrink-0 gap-1">
          {c.itens !== null && semAcesso === null && (
            <button type="button" onClick={() => onEditar(c.itens!)} className={BOTAO} aria-label={`Editar a conta de "${nome}"`}>
              Editar
            </button>
          )}
          <button
            ref={refExcluir}
            type="button"
            onClick={() => setConfirmando(true)}
            aria-expanded={confirmando}
            className={BOTAO}
            aria-label={`Excluir "${nome}"`}
          >
            Excluir
          </button>
        </div>
      </div>

      {c.itens === null && <Nota>A web não lê esta conta. Ela continua na 9815; aqui, só dá para excluí-la.</Nota>}
      {semAcesso !== null && <Nota>Usa {semAcesso}, que o seu acesso não mostra: não aparece na grade.</Nota>}
      {confirmando && (
        <div className="flex flex-wrap items-center gap-2 pl-7 text-[length:var(--fs-apoio)] text-[var(--text-primary)]">
          <span>{c.soNaWeb ? "Excluir de vez?" : "Excluir de vez? Ela some também da 9815."}</span>
          <button
            type="button"
            autoFocus
            onClick={() => {
              setConfirmando(false);
              refExcluir.current?.focus();
            }}
            className={BOTAO}
          >
            Manter
          </button>
          <button
            type="button"
            onClick={() => void excluir()}
            aria-busy={excluindo}
            className={cn(
              "cursor-pointer rounded-[var(--radius-sm)] border border-[var(--negative)] px-2.5 py-1 font-medium text-[var(--negative)] hover:bg-[var(--negative-glow)]",
              FOCO,
            )}
          >
            {excluindo ? "Excluindo…" : "Excluir"}
          </button>
        </div>
      )}
      <p role="alert" className="pl-7 text-[length:var(--fs-apoio)] text-[var(--negative)] empty:hidden">
        {erro}
      </p>
    </li>
  );
}

function Nota({ children }: { children: React.ReactNode }) {
  return <p className="pl-7 text-[length:var(--fs-apoio)] leading-snug text-[var(--warning)]">{children}</p>;
}

/** O nome, que se troca no lugar: grava no `Enter` ou ao sair do campo; `Esc` desiste. Sem um próprio, mostra o da grade. */
function CampoDoNome({ nome, rotulo, onGravar }: { nome: string; rotulo: string; onGravar: (nome: string) => void }) {
  const [texto, setTexto] = useState(nome);
  const gravar = () => {
    const novo = texto.trim();
    if (novo === "" || novo === nome.trim()) setTexto(nome);
    else onGravar(novo);
  };
  return (
    <input
      type="text"
      value={texto}
      maxLength={MAXIMO_DO_NOME}
      placeholder={rotulo}
      aria-label={`Nome de "${rotulo}"`}
      title="Clique para trocar o nome"
      onChange={(e) => setTexto(e.target.value)}
      onBlur={gravar}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape" && texto !== nome) {
          // Só desfaz o nome: sem isto, o mesmo `Esc` fecharia a janela.
          e.preventDefault();
          setTexto(nome);
        }
      }}
      className={cn(
        "min-w-0 flex-1 text-ellipsis rounded-[var(--radius-sm)] border border-transparent bg-transparent px-2 py-0.5",
        "text-[length:var(--fs-base)] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-primary)] placeholder:opacity-100",
        "hover:border-[var(--border-strong)] focus:border-[var(--primary)] focus:bg-[var(--surface-2)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
      )}
    />
  );
}

// ── A conta ──────────────────────────────────────────────────────────────────

function Montagem({
  titulo,
  dados,
  resultado,
  veCusto,
  rascunho,
  itens,
  mensagem,
  nome,
  refCampo,
  onMudar,
}: {
  titulo: string;
  dados: ColunasCalculadas;
  resultado: ResultadoRentabilidade;
  veCusto: boolean;
  rascunho: Rascunho;
  /** A conta com o número que ainda está no campo. */
  itens: readonly ItemDaConta[];
  /** O que falta para a conta fechar; `null` quando fecha. */
  mensagem: string | null;
  /** O título que a coluna terá na grade. */
  nome: string;
  refCampo: React.RefObject<HTMLInputElement | null>;
  onMudar: (rascunho: Rascunho) => void;
}) {
  const id = useId();
  const [linha, setLinha] = useState(0);
  const total = resultado.linhas.length;
  const indice = Math.min(linha, Math.max(0, total - 1));
  const daLinha = exemplo(resultado, indice, itens, dados);
  // Os valores embaixo das partes: as do rascunho, sem o número do campo.
  const valores = exemplo(resultado, indice, rascunho.itens, dados)?.partes ?? null;
  const achados = buscar(rascunho.campo, dados, veCusto);
  const nenhum = achados.colunas.length + achados.contagens.length === 0;
  const contagemNaConta = itens.length > 1 && itens.some((i) => i.tipo === "contagem");

  // O campo muda de lugar entre as partes, e o navegador tira o foco de quem é movido.
  const comFoco = useRef(false);
  useLayoutEffect(() => {
    if (comFoco.current) refCampo.current?.focus();
  }, [rascunho.posicao, refCampo]);

  const aoTeclar = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      onMudar(confirmar(rascunho, [...achados.colunas, ...achados.contagens].map((o) => o.item)));
    } else if (e.key === "Escape" && rascunho.campo !== "") {
      e.preventDefault();
      onMudar({ ...rascunho, campo: "" });
    } else if (rascunho.campo === "") {
      const destino = { ArrowLeft: rascunho.posicao - 1, ArrowRight: rascunho.posicao + 1, Home: 0, End: rascunho.itens.length }[e.key];
      if (e.key === "Backspace") onMudar(apagar(rascunho));
      else if (destino !== undefined) onMudar(mover(rascunho, destino));
      else return;
      e.preventDefault();
    }
  };

  const campo = (
    <input
      key="campo"
      ref={refCampo}
      type="text"
      value={rascunho.campo}
      onChange={(e) => onMudar(digitar(rascunho, e.target.value))}
      onKeyDown={aoTeclar}
      onFocus={() => (comFoco.current = true)}
      onBlur={() => (comFoco.current = false)}
      placeholder={rascunho.itens.length === 0 ? "Clique numa coluna ou digite: receita, clientes, 1,2…" : ""}
      aria-label="Número, operador ou nome da coluna"
      aria-describedby={`${id}-resultado`}
      autoComplete="off"
      spellCheck={false}
      className={cn(
        "campo-da-conta bg-transparent text-[length:var(--fs-base)] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]",
        rascunho.posicao === rascunho.itens.length ? "flex-1" : "no-meio",
      )}
    />
  );
  const partes = rascunho.itens.map((item, i) => (
    <Parte
      key={`${i}-${item.tipo}-${item.valor}`}
      texto={textoDoItem(item, dados)}
      item={item}
      valor={valores === null ? "" : (valores[i] ?? null)}
      onTirar={() => onMudar(remover(rascunho, i))}
    />
  ));

  return (
    <section aria-label={titulo} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className={TITULO}>{titulo}</h3>
        {total > 0 && (
          <div className="flex min-w-0 items-center gap-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
            <button type="button" aria-label="Linha anterior" aria-disabled={indice === 0} onClick={() => setLinha(Math.max(0, indice - 1))} className={cn(BOTAO, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}>
              ‹
            </button>
            <span className="min-w-0 truncate" title={`Os números são desta linha da grade: ${daLinha?.linha}`}>
              {daLinha?.linha} <span className="text-[var(--text-muted)]">({indice + 1} de {total.toLocaleString("pt-BR")})</span>
            </span>
            <button type="button" aria-label="Próxima linha" aria-disabled={indice >= total - 1} onClick={() => setLinha(Math.min(total - 1, indice + 1))} className={cn(BOTAO, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}>
              ›
            </button>
          </div>
        )}
      </div>

      {/* A conta e o campo, no mesmo lugar: o que se digita entra onde o campo está. Clicar no vazio leva ao campo. */}
      <div
        onMouseDown={(e) => {
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          refCampo.current?.focus();
        }}
        className="flex min-h-[4.5em] cursor-text flex-wrap items-center gap-x-1.5 gap-y-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--fs-base)] focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary-ring)]"
      >
        {[...partes.slice(0, rascunho.posicao), campo, ...partes.slice(rascunho.posicao)]}
      </div>

      <div id={`${id}-resultado`} role="status" className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="min-w-0 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
          {itens.length === 0 ? "O resultado aparece aqui, com os números da linha." : (mensagem ?? `Na grade: ${nome}`)}
        </span>
        {mensagem === null &&
          daLinha &&
          (daLinha.total === null ? (
            <span className="text-[length:var(--fs-apoio)] text-[var(--warning)]">Apure de novo para ver o número</span>
          ) : (
            <span className="tabular text-[length:var(--fs-titulo)] leading-none text-[var(--text-primary)]">{daLinha.total}</span>
          ))}
      </div>
      {contagemNaConta && mensagem === null && (
        <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          Esta coluna aparece só na web: a 9815 não faz conta com contagem.
        </p>
      )}

      <div role="group" aria-label="Operadores" className="flex flex-wrap gap-1.5">
        {OPERADORES.map((o) => (
          <button
            key={o.valor}
            type="button"
            aria-label={o.nome}
            title={o.nome}
            onMouseDown={semTirarOFoco}
            onClick={() => onMudar(inserir(rascunho, { tipo: "operador", valor: o.valor }))}
            className={cn(BOTAO, "min-w-[2.5em] text-center text-[length:var(--fs-base)]")}
          >
            {textoDoItem({ tipo: "operador", valor: o.valor }, dados)}
          </button>
        ))}
      </div>

      {nenhum && (
        <p role="status" className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
          Nenhuma coluna com “{rascunho.campo.trim()}” no nome.
        </p>
      )}
      <Oferta titulo="Colunas" opcoes={achados.colunas} onEscolher={(item) => onMudar(inserir(rascunho, item))} />
      <Oferta
        titulo="Contagens"
        dica="Quantos diferentes há na linha: o cliente que comprou dez vezes conta uma."
        opcoes={achados.contagens}
        onEscolher={(item) => onMudar(inserir(rascunho, item))}
      />
    </section>
  );
}

/** Uma parte da conta, com o valor dela na linha de exemplo embaixo. Clicar a tira. */
function Parte({
  texto,
  item,
  valor,
  onTirar,
}: {
  texto: string;
  item: ItemDaConta;
  /** `null`: a contagem não foi apurada. */
  valor: string | null;
  onTirar: () => void;
}) {
  const daGrade = item.tipo === "coluna" || item.tipo === "contagem";
  return (
    <button
      type="button"
      onMouseDown={semTirarOFoco}
      onClick={onTirar}
      title={`Tirar ${texto} da conta`}
      aria-label={`${texto}${daGrade && valor ? `, ${valor}` : ""}. Tirar da conta`}
      className={cn(
        "flex cursor-pointer flex-col items-center rounded-[var(--radius-sm)] border hover:border-[var(--negative)] hover:line-through",
        daGrade ? "border-[var(--border-strong)] bg-[var(--surface-1)] px-2.5 py-1" : "border-transparent px-1 py-1",
        FOCO,
      )}
    >
      <span className={cn("text-[length:var(--fs-base)] text-[var(--text-primary)]", item.tipo === "numero" && "tabular")}>{texto}</span>
      {daGrade && (
        <span className={cn("text-[length:var(--fs-apoio)]", valor === null ? "text-[var(--warning)]" : "tabular text-[var(--text-secondary)]")}>
          {valor ?? "apure para ver"}
        </span>
      )}
    </button>
  );
}

function Oferta({
  titulo,
  dica,
  opcoes,
  onEscolher,
}: {
  titulo: string;
  dica?: string;
  opcoes: Opcao[];
  onEscolher: (item: ItemDaConta) => void;
}) {
  if (opcoes.length === 0) return null;
  return (
    <div role="group" aria-label={titulo} className="flex flex-col gap-1.5">
      <h4 className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
        {titulo}
        {dica && <span className="text-[var(--text-muted)]"> · {dica}</span>}
      </h4>
      <div className="flex flex-wrap gap-1.5">
        {opcoes.map((o) => (
          <button key={o.item.valor} type="button" onMouseDown={semTirarOFoco} onClick={() => onEscolher(o.item)} className={BOTAO}>
            {o.rotulo}
          </button>
        ))}
      </div>
    </div>
  );
}
```

**Modificar** `client-new-kpi/app/rentabilidade/page.tsx`:

```diff
@@ -8,9 +8,10 @@ import { FatosDaBarra } from "@/app/rentabilidade/FatosDaBarra";
 import { FiltrosRentabilidade, OPCOES_CARREGANDO } from "@/app/rentabilidade/FiltrosRentabilidade";
 import { GradeVirtual } from "@/app/rentabilidade/GradeVirtual";
 import { GraficoDeColunas } from "@/app/rentabilidade/GraficoDeColunas";
+import { JanelaDeColunasCalculadas } from "@/app/rentabilidade/JanelaDeColunasCalculadas";
 import { MenuDeColunas } from "@/app/rentabilidade/MenuDeColunas";
 import { BotaoExpandir } from "@/components/ui/BotaoExpandir";
-import { useColunasCalculadas } from "@/hooks/useColunasCalculadas";
+import { useColunasCalculadas, useEdicaoDasCalculadas } from "@/hooks/useColunasCalculadas";
 import { useColunasDoComparativo } from "@/hooks/useColunasDoComparativo";
 import { useApuracaoRentabilidade, useOpcoesRentabilidade } from "@/hooks/useRentabilidade";
 import { cn } from "@/lib/cn";
@@ -28,7 +29,7 @@ import {
   reconciliarTravas,
 } from "@/lib/rentabilidade/painel";
 import { pedidoPadrao, pedidoPesado } from "@/lib/rentabilidade/pedido";
-import { metricasDe, metricasVisiveis, tabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
+import { esquecerCalculada, metricasDe, metricasVisiveis, tabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
 import type { Escolha } from "@/lib/rentabilidade/colunasDoComparativo";
 import type {
   ApuracaoRentabilidade,
@@ -52,7 +53,7 @@ import type {
  * - **O gráfico** (tarefa 22, `GraficoDeColunas`) num painel recolhível abaixo da grade.
  * - **A exportação** (tarefa 23, `lib/rentabilidade/exportar`): o que está na tela, na ordem da grade.
  * - **As colunas calculadas** da pessoa (ESPECIFICACAO_COLUNAS_CALCULADAS): a apuração leva as contagens que elas usam, e a conta é
- *   feita aqui. A leitura delas não segura a tela nem a apuração.
+ *   feita aqui. A leitura delas não segura a tela nem a apuração. Cada pessoa monta as suas na `JanelaDeColunasCalculadas`.
  */
 export default function RentabilidadePage() {
   const opcoes = useOpcoesRentabilidade();
@@ -234,6 +235,7 @@ export default function RentabilidadePage() {
           <AreaDoResultado
             resultado={exibido}
             calculadas={calculadas.data}
+            onRelerCalculadas={() => void calculadas.refetch()}
             semCalculadas={calculadas.isError && !calculadas.data}
             opcoes={dados}
             apurando={apurando}
@@ -313,7 +315,7 @@ function Inicial({ motivo }: { motivo: React.ReactNode }) {
  *
  * - **A barra:** à esquerda o aviso quando os filtros já não são os que produziram o resultado, o do
  *   Exclusivo que não achou fornecedor e o que impede apurar; à direita, discretos, o que a apuração devolveu (`fatosDoResultado`:
- *   %Despesas, estoque, linhas e duração), as **Colunas** (só na comparação de períodos), a
+ *   %Despesas, estoque, linhas e duração), as **Colunas** (só na comparação de períodos), as **Colunas calculadas**, a
  *   **Tela cheia** (como a da DRE; `Esc` volta) e o Exportar (`BotaoExportar`). O que foi pedido não se repete aqui: está no cabeçalho de filtros.
  * - **O corpo** é a grade (tarefa 21), na altura que sobra, e abaixo o gráfico (tarefa 22).
  *   Enquanto apura ele fica esmaecido e `aria-busy` — e continua rolando e ordenando; a barra
@@ -327,6 +329,7 @@ function Inicial({ motivo }: { motivo: React.ReactNode }) {
 function AreaDoResultado({
   resultado,
   calculadas,
+  onRelerCalculadas,
   semCalculadas,
   opcoes,
   apurando,
@@ -337,6 +340,8 @@ function AreaDoResultado({
 }: {
   resultado: ResultadoRentabilidade;
   calculadas: ColunasCalculadas | undefined;
+  /** Ao abrir a janela: a pessoa pode ter mudado as colunas na 9815. */
+  onRelerCalculadas: () => void;
   /** A leitura das colunas calculadas falhou: a grade sai sem elas. */
   semCalculadas: boolean;
   opcoes: OpcoesRentabilidade;
@@ -354,6 +359,9 @@ function AreaDoResultado({
   const [expandida, setExpandida] = useState(false);
   /** As métricas da comparação de períodos, lembradas por usuário. */
   const [escolha, mudarEscolha] = useColunasDoComparativo();
+  const [janelaAberta, setJanelaAberta] = useState(false);
+  const refCalculadas = useRef<HTMLButtonElement>(null);
+  const edicao = useEdicaoDasCalculadas();
   // A mesma tabela enquanto nada muda: a página se redesenha a cada segundo da apuração, e a grade é
   // `memo`. Num período só ela não depende da escolha.
   const marcadas = resultado.comparacao ? escolha : null;
@@ -418,6 +426,19 @@ function AreaDoResultado({
           {resultado.comparacao && (
             <MenuDeColunas metricas={metricasDe(completo.colunas)} escolha={escolha} onMudar={aoMudarColunas} />
           )}
+          {calculadas?.disponivel && (
+            <BotaoDaBarra
+              ref={refCalculadas}
+              title="Criar colunas com contagens e contas suas"
+              onClick={() => {
+                onRelerCalculadas();
+                setJanelaAberta(true);
+              }}
+            >
+              <IconeCalculadas />
+              Colunas calculadas
+            </BotaoDaBarra>
+          )}
           <BotaoExpandir expandida={expandida} onAlternar={() => setExpandida((e) => !e)} oQue="a grade" />
           <BotaoExportar
             resultado={completo}
@@ -437,10 +458,60 @@ function AreaDoResultado({
         <GradeVirtual tabela={tabela} ordem={ordem} aoMudarOrdem={setOrdem} />
         <GraficoDeColunas resultado={resultado} limite={limiteDoGrafico} />
       </div>
+
+      {calculadas?.disponivel && (
+        <JanelaDeColunasCalculadas
+          aberta={janelaAberta}
+          dados={calculadas}
+          resultado={resultado}
+          veCusto={opcoes.acessos.veCusto}
+          edicao={edicao}
+          aoReusarCodigo={(chave) => {
+            const nova = esquecerCalculada(escolha, chave);
+            if (nova !== escolha) mudarEscolha(nova);
+          }}
+          onFechar={() => setJanelaAberta(false)}
+          devolverFocoA={refCalculadas}
+        />
+      )}
     </section>
   );
 }
 
+/** O botão da barra do resultado, no desenho da Tela cheia. */
+function BotaoDaBarra(props: React.ComponentProps<"button">) {
+  return (
+    <button
+      type="button"
+      {...props}
+      className={cn(
+        "flex shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5",
+        "text-[length:var(--fs-apoio)] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
+        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
+      )}
+    />
+  );
+}
+
+/** Uma coluna e os sinais de mais e igual ao lado, em traço. */
+function IconeCalculadas() {
+  return (
+    <svg
+      aria-hidden
+      viewBox="0 0 24 24"
+      fill="none"
+      stroke="currentColor"
+      strokeWidth="2"
+      strokeLinecap="round"
+      strokeLinejoin="round"
+      className="size-4 shrink-0"
+    >
+      <rect x="3" y="4" width="7" height="16" rx="2" />
+      <path d="M17.5 5v6M14.5 8h6M14.5 15.5h6M14.5 19h6" />
+    </svg>
+  );
+}
+
 /**
  * Resolve depois de o navegador pintar o que está pendente. O temporizador cobre a aba em segundo
  * plano, onde o `requestAnimationFrame` não roda.
```

- [ ] **Passo 4: conferir.** O `tsc` e o `eslint` da tarefa 5, passo 2, e os testes do front:

```bash
ls docs/rotinas/9815-rentabilidade/validacao/rt{19,20,21,22,23,26,26b,29}_*.mjs | xargs -P 3 -I{} node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs {}
```

Esperado: `tsc` e `eslint` sem saída; os oito testes passam.

- [ ] **Passo 5: conferir na tela, sem banco.** A montagem da tarefa 6, com a API de mentira gravando em memória.
  Nos **dois temas**, com a **leitura ampliada** ligada e desligada, em 1366 × 768 e em 375 × 812:

| O que fazer | O que tem de aparecer |
|---|---|
| Colunas calculadas | as quatro da pessoa; a que a web não lê, com o texto original e só a lixeira |
| Digitar `receita l`, Enter, `/`, `cli`, Enter | "Receita Líq. ÷ Clientes", com o valor de cada parte na linha 1 e o resultado ao lado |
| As setas da linha | os números da linha 2, 3… |
| Adicionar coluna | ela entra na lista e na grade na hora, "só na web", sem nova apuração |
| Ligar Mix, que a apuração não contou | "Apure de novo para ver …" na barra; na janela, o número só depois de apurar |
| Clicar numa parte do meio e escolher outra | a nova entra no lugar da que saiu |
| `Receita Líq. Clientes`, sem operador | "Falta um operador entre "Receita Líq." e "Clientes"." e o botão parado |
| Trocar o nome por um emoji | a recusa da API ao lado do nome, que volta ao que era |
| Desligar com a API fora do ar | a caixa volta a marcada, com o erro na linha |
| Excluir | a confirmação na linha, que avisa que a coluna também sai da 9815 |
| Esc com texto no campo | limpa o campo; o segundo Esc fecha a janela, e o foco volta ao botão |
| Só pelo teclado | tudo acima, com o foco sempre à vista |
| Entrar sem o acesso 15 | CMV, Lucro Bruto e as outras de custo não são oferecidas; a conta que as usa diz "Usa …, que o seu acesso não mostra" |

- [ ] **Passo 6: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): a janela das colunas calculadas`.

### Tarefa 10: a gravação de verdade, a 9815 e a entrega

**Arquivos:**
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt31_gravar_coluna.mjs`
- Modificar: `AGENTS.md`, `docs/plataforma/AUTENTICACAO.md`, `docs/plataforma/SCHEMA_BANCO.md`; da rotina,
  `DIVERGENCIAS.md`, `ESPECIFICACAO_COLUNAS_CALCULADAS.md` e `README.md`

**Interfaces:**
- Consome: as rotas das tarefas 3 e 7, e `entrar` de `_apurar.mjs`.

- [ ] **Passo 1: o script.**

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt31_gravar_coluna.mjs`:

```js
/**
 * rt31 — cria, renomeia, desliga, muda e exclui uma coluna calculada pela API (ESPECIFICACAO_COLUNAS_CALCULADAS §4.5 e §8).
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node docs/rotinas/9815-rentabilidade/validacao/rt31_gravar_coluna.mjs             só lê e diz o que faria
 *   node docs/rotinas/9815-rentabilidade/validacao/rt31_gravar_coluna.mjs --gravar    faz
 *
 * COM `--gravar`, ESTE SCRIPT ESCREVE NA `TAB_GER_FORMULA` DE PRODUÇÃO, na matrícula de quem entrou, e apaga o que criou, mesmo que uma
 * conferência falhe. As outras colunas da pessoa são comparadas antes e depois. Quem o roda é o Gabriel. Leva segundos.
 */
import { entrar } from "./_apurar.mjs";

const gravar = process.argv.includes("--gravar");
const col = (valor) => ({ tipo: "coluna", valor }), op = (valor) => ({ tipo: "operador", valor });
const DIVISAO = [col("RECEITA_LIQUIDA"), op("/"), col("pesobruto")];
const COM_CONTAGEM = [col("RECEITA_LIQUIDA"), op("/"), { tipo: "contagem", valor: "CODCLI" }];

let falhas = 0;
function conferir(ok, oque) {
  console.log(`  ${ok ? "✓" : "✗"} ${oque}`);
  if (!ok) falhas++;
}

async function chamar(metodo, codigo, corpo) {
  // O endereço é o do `_apurar.mjs`; o cabeçalho com a sessão, o `_autenticar.mjs` põe.
  const r = await fetch(`${process.env.API}/api/rentabilidade/colunas-calculadas${codigo ? `/${codigo}` : ""}`, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => null);
  return { status: r.status, dados: j?.dados ?? null, mensagem: j?.mensagem ?? "sem mensagem" };
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

await entrar();
const antes = await chamar("GET");
if (antes.status !== 200) { console.error(`✗ a leitura falhou (${antes.status}): ${antes.mensagem}`); process.exit(1); }
if (!antes.dados.disponivel) { console.error("✗ esta base está com ColunasCalculadas desligada: ligue a chave na API de teste e rode de novo"); process.exit(1); }
console.log(`rt31 — você tem ${antes.dados.calculadas.length} coluna(s) calculada(s)`);
for (const c of antes.dados.calculadas) console.log(`     ${c.codigo}  ${c.ativa ? "ligada   " : "desligada"}  ${c.nome || "(sem nome)"}${c.itens ? "" : `  — a web não lê: ${c.textoOriginal}`}`);
if (!gravar) {
  console.log("\nSem --gravar, nada foi escrito. Com ele: cria \"KPI rt31\", renomeia, desliga, troca a conta, exclui e confere que o resto não mudou.");
  process.exit(0);
}

let codigo = null;
try {
  const criada = await chamar("POST", null, { nome: "KPI rt31", itens: DIVISAO });
  if (criada.status !== 200) throw new Error(`criar: ${criada.status}, ${criada.mensagem}`);
  codigo = criada.dados.codigo;
  console.log(`\nCriada com o código ${codigo}`);
  conferir(criada.dados.ativa && !criada.dados.soNaWeb && igual(criada.dados.itens, DIVISAO), "nasce ligada, com a conta pedida, para as duas telas");
  conferir(antes.dados.calculadas.every((c) => c.codigo !== codigo), "com um código que não era de outra coluna sua");

  const lida = async () => (await chamar("GET")).dados.calculadas.find((c) => c.codigo === codigo);
  conferir(igual(await lida(), criada.dados), "o banco devolve o mesmo que a criação respondeu");

  await chamar("PUT", codigo, { nome: "KPI rt31 ÷ não" });
  conferir((await lida())?.nome === "KPI rt31 ÷ não", "o nome novo, com ÷ e acento");
  await chamar("PUT", codigo, { ativa: false });
  conferir((await lida())?.ativa === false, "desligada");
  await chamar("PUT", codigo, { itens: COM_CONTAGEM });
  const mudada = await lida();
  conferir(mudada?.soNaWeb === true && igual(mudada.itens, COM_CONTAGEM) && mudada.nome === "KPI rt31 ÷ não" && !mudada.ativa, "com contagem na conta passa a ser só da web, e o resto fica");
  const semNome = await chamar("PUT", codigo, { nome: "nome 🙂" });
  conferir(semNome.status === 400, `nome que o banco não guarda é recusado: ${semNome.mensagem}`);
} catch (e) {
  falhas++;
  console.log(`  ✗ parou: ${e.message}`);
} finally {
  if (codigo !== null) {
    const saida = await chamar("DELETE", codigo).catch((e) => ({ status: 0, mensagem: e.message }));
    conferir(saida.status === 200, "excluída");
    if (saida.status !== 200)
      console.log(`\n    A COLUNA ${codigo} FICOU NO BANCO (${saida.status}: ${saida.mensagem}). Exclua pela janela, ou no banco, com a sua matrícula:\n    DELETE FROM tab_ger_formula WHERE codformula = ${codigo} AND matricula = <a sua matrícula>;`);
    else conferir((await chamar("PUT", codigo, { ativa: true })).status === 404, "mudar uma excluída responde 404");
  }
}
const depois = await chamar("GET");
conferir(igual(depois.dados?.calculadas, antes.dados.calculadas), "as suas outras colunas estão como antes");
console.log(falhas ? `\n✗ rt31: ${falhas} falha(s)` : "\n✓ rt31: tudo certo");
process.exit(falhas ? 1 : 0);
```

- [ ] **Passo 2: rodar contra a API de mentira**, a da conferência na tela, com `API_URL` apontando para ela e
  credencial inventada; com `--gravar` e também com a gravação falhando.

Esperado: `✓ rt31: tudo certo` no primeiro; no segundo, `✗ rt31: 1 falha(s)` e "as suas outras colunas estão
como antes".

- [ ] **Passo 3: os documentos.**

**Modificar** `AGENTS.md`:

```diff
@@ -9,6 +9,9 @@ Leia [CLAUDE.md](CLAUDE.md) para o contexto. Aqui estão as regras. São imperat
   trabalhe com o resultado que ele colar de volta.
 - **Alterar tabela legada do Winthor** (`PC*`). Nada de `INSERT`, `UPDATE`, `DELETE`, DDL ou
   migration. Migration só em tabela nova com prefixo próprio.
+- **Gravar em tabela que não seja uma destas duas:** `TAB_WEB_PREFERENCIA_TELA`, que é nossa, e
+  `TAB_GER_FORMULA`, da 9815 (as colunas calculadas da Rentabilidade; decisão do Gabriel em
+  28/12/2026). Uma terceira pede decisão dele.
 - **Commitar credencial.** `appsettings.json` vai com valores vazios; segredo mora em
   `appsettings.{Ambiente}.json` (ignorado) ou variável de ambiente.
 - **Logar** senha, token, string de conexão ou dado sensível — inclusive dentro de mensagem
```

**Modificar** `docs/plataforma/AUTENTICACAO.md`:

```diff
@@ -29,6 +29,12 @@ Levantado nas dc29 a dc31, com o Gabriel executando as consultas. Nunca conectam
 estar no código — consultas só de leitura, valores do usuário por bind ou validados antes de
 virar literal — e na revisão de cada mudança.
 
+**A API grava em duas tabelas, e nenhuma é do Winthor:** a `TAB_WEB_PREFERENCIA_TELA` e, desde
+28/12/2026, a `TAB_GER_FORMULA` (as colunas calculadas da Rentabilidade, que a 9815 também usa). Nas
+duas a matrícula vem do token, nunca do pedido: ninguém lê nem muda a linha de outra pessoa. As
+rotas `api/rentabilidade/colunas-calculadas` exigem a mesma política da tela,
+`rotina-9815-rentabilidade`.
+
 **A regra que este levantamento cobrou três vezes:** `ALL_OBJECTS` vazio aqui **nunca é
 resposta, é pergunta**. Foi falta de privilégio nas três, e cada uma custou um ciclo de ida e
 volta. Antes de concluir que um objeto não existe, confirme com quem enxerga o schema.
```

**Modificar** `docs/plataforma/SCHEMA_BANCO.md`:

```diff
@@ -29,6 +29,12 @@ não é o dicionário completo das tabelas.
 > próprio; nenhuma tabela do Winthor nem da 9815 ganhou escrita. Ver
 > [PREFERENCIAS.md](PREFERENCIAS.md).
 >
+> **Segunda exceção, desde 28/12/2026: `TAB_GER_FORMULA`** (`SELECT, INSERT, UPDATE, DELETE`), as colunas
+> calculadas da Rentabilidade. É a primeira tabela em que a aplicação grava e que **não é nossa**: é do
+> `EPCTI`, e a 9815 a usa ao mesmo tempo. Decisão do Gabriel, para quem já tem coluna na 9815 continuar
+> com ela na web. O texto gravado é sempre gerado pela API, nunca o que a tela mandou, porque a 9815 o
+> cola no SQL dela.
+>
 > **Desde 22/12/2026 o usuário da API não é mais somente-leitura**: é o `EPCTI`, que pode gravar. O que
 > garante que a API só lê o Winthor é o código, não o banco. Ver [AUTENTICACAO.md](AUTENTICACAO.md).
 
@@ -171,7 +177,8 @@ grupo `8501` sem linha correspondente.
 
 ### `TAB_GER_FORMULA` — as colunas calculadas da Rentabilidade, por usuário
 
-Do `EPCTI`, criada para o "Col Calculada" da 9815. Chave: `PK_TAB_GER_FORMULA`, em `CODFORMULA`.
+Do `EPCTI`, criada para o "Col Calculada" da 9815. Chave: `PK_TAB_GER_FORMULA`, em `CODFORMULA`. A web
+grava nela, sempre por `CODFORMULA` e `MATRICULA`.
 
 | Coluna | Conteúdo |
 |---|---|
```

**Modificar** `docs/rotinas/9815-rentabilidade/DIVERGENCIAS.md`:

```diff
@@ -17,7 +17,7 @@ inclusive nos pontos que parecem defeito.
 | [6](#6-comparativa-por-ano-com-o-ano-final-inteiro) | Na COMPARATIVA por ANO, o 2º período vai de 01/01 a 31/12 do ano final, e não de 01/12 a 31/12 | filial 7, 2025 × 2026: a banda "2026" da 9815 tem RB 27.472.774,32, só dezembro; na web, o ano inteiro | **decidida** em 21/12/2026 |
 | [7](#7-pedidos-que-a-9815-não-apura-são-recusados-antes-de-consultar) | Pedidos que a 9815 não apura são recusados antes de consultar, com a razão em português | nenhum número: na rotina o pedido termina em erro do Oracle | **aprovada** com a especificação em 21/12/2026; o caso do SÓ DEVOLUÇÃO, confirmado em 23/12/2026 |
 | [8](#8-comparativa-com-datas-livres-variação-e-total) | A COMPARATIVA compara dois períodos de datas livres, com variação, total e gráfico, e cada período tem o seu %Despesas | nas métricas, nenhum além do nº 5; no %Despesas, a 9815 mostrou o de novembro (33,516) para outubro e novembro juntos | **decidida** em 23/12/2026 |
-| [9](#9-colunas-calculadas-com-total-e-sem-erro-na-divisão-por-zero) | As colunas calculadas ("Col Calculada") têm total no rodapé e mostram "—" na divisão por zero; a conta com custo não aparece sem o acesso 15 | nenhum nas contagens e nas contas que a 9815 consegue apurar | **decidida** em 28/12/2026 |
+| [9](#9-colunas-calculadas-com-total-e-sem-erro-na-divisão-por-zero) | As colunas calculadas ("Col Calculada") aceitam contagem dentro da conta, têm total no rodapé e mostram "—" na divisão por zero; a conta com custo não aparece sem o acesso 15 | nenhum nas contagens e nas contas que a 9815 consegue apurar | **decidida** em 28/12/2026 |
 
 ---
 
@@ -191,10 +191,12 @@ produto que só tem estoque.
 
 | O que muda | Na 9815 | Na web | Tipo |
 |---|---|---|---|
+| Contagem dentro de uma conta (Receita Líq. ÷ Clientes) | não consegue apurar | apura. A fórmula é gravada com `CODROTINA = -9815`, que a 9815 não lê, e a janela a marca "só na web" | acréscimo |
 | Divisão por zero numa linha | derruba a apuração inteira (`ORA-01476`) | "—" na linha; célula vazia no Excel | número |
 | Total das contas no rodapé | vazio | a conta refeita com os totais das colunas. A contagem, e a conta que a usa, continuam sem total: distintos não se somam | acréscimo |
 | Conta com CMV ou Lucro Bruto, para quem não tem o acesso 15 | aparece, e revela o custo | não aparece; a janela diz qual coluna falta | restrição |
 | Coluna que ficou com o nome "NOVOCAMPO" | mostra "NOVOCAMPO" | mostra a própria conta; o nome gravado não muda | forma |
+| Excluir | só grava no próximo Adicionar | grava na hora, com confirmação na linha | forma |
 
 **Decisão do Gabriel, em 28/12/2026**, com a
 [ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md).
```

**Modificar** `docs/rotinas/9815-rentabilidade/ESPECIFICACAO_COLUNAS_CALCULADAS.md`:

```diff
@@ -1,8 +1,8 @@
 # 9815 — Rentabilidade · Especificação das colunas calculadas
 
-> **Estado:** aprovada pelo Gabriel em 28/12/2026. A primeira entrega do §10 (mostrar as colunas que já
-> existem) está implementada pelo [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), que diz o
-> que ele decidiu onde esta especificação não fixou. Falta a janela e a conferência com o banco (§8, `rt30`).
+> **Estado:** aprovada pelo Gabriel em 28/12/2026 e implementada pelo
+> [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), que diz o que ele decidiu onde esta
+> especificação não fixou. Falta a conferência com o banco e com a 9815 (§8: `rt30`, `rt31` e a própria 9815).
 > Completa a [ESPECIFICACAO.md](ESPECIFICACAO.md) (a apuração linear) e a
 > [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md): o que não está dito aqui segue o que
 > está lá. O "Col Calculada" da 9815 foi medido no R00d e no R56 ([MEDICOES.md](MEDICOES.md)).
```

**Modificar** `docs/rotinas/9815-rentabilidade/README.md`:

```diff
@@ -34,4 +34,4 @@ defeito, salvo divergência aprovada.
 | Plano da fatia 1 | ✅ [PLANO_FATIA_1.md](PLANO_FATIA_1.md) executado; os ganhos de tempo foram ligados em 23/12/2026. A consulta enxuta foi retirada em 22/12/2026 |
 | Implementação da fatia 1 | ✅ API e tela. Rodada final na Época em 23/12/2026: 41 cenários batem e 10 divergem, os já conhecidos ([TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md) §4). No Minas Rural os quatro cenários batem (R59 a R62). Falta reexportar R28, R29 e R40c |
 | Comparativo de períodos | implementado na API e na tela, pelo [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md). **Falta a conferência com o banco**: o [rt27](validacao/rt27_comparativo_contra_linear_e_9815.mjs) |
-| Colunas calculadas | [especificação](ESPECIFICACAO_COLUNAS_CALCULADAS.md) aprovada em 28/12/2026; a web já mostra as que existem na 9815, pelo [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), **desligadas nas duas bases** (`Bases:<Id>:ColunasCalculadas`). Falta a janela e o [rt30](validacao/rt30_contagem_contra_9815.mjs), que confere os números e mede o tempo |
+| Colunas calculadas | [especificação](ESPECIFICACAO_COLUNAS_CALCULADAS.md) aprovada em 28/12/2026; implementadas na API e na tela, pelo [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), e **desligadas nas duas bases** (`Bases:<Id>:ColunasCalculadas`). **Falta a conferência com o banco**: o [rt30](validacao/rt30_contagem_contra_9815.mjs) (números e tempo), o [rt31](validacao/rt31_gravar_coluna.mjs) (gravação) e uma coluna criada na web apurando na 9815 |
```

- [ ] **Passo 4: a suíte inteira.** O `rt28` sozinho; depois, dois de cada vez, `rt01` a `rt13`, `rt16` e `rt25`;
  em paralelo, os testes do front da tarefa 9, passo 4, o `rt14_autoteste` e o `rt27_autoteste`.

Esperado: todos com saída 0.

- [ ] **Passo 5: entregar o `rt31` ao Gabriel.** Ele precisa da chave ligada. A API de teste sobe com ela só na
  sessão, sem mexer no `appsettings.json`:

```powershell
$env:Bases__Epoca__ColunasCalculadas = "true"
```

  Primeiro o que só lê. Depois o que **grava na produção**, na matrícula de quem entrou, e apaga o que criou:

```powershell
node docs/rotinas/9815-rentabilidade/validacao/rt31_gravar_coluna.mjs
```

```powershell
node docs/rotinas/9815-rentabilidade/validacao/rt31_gravar_coluna.mjs --gravar
```

  Esperado: `✓ rt31: tudo certo`.

- [ ] **Passo 6: entregar o cenário da 9815 ao Gabriel**, com alguém que use as duas telas. Na janela da web,
  criar três colunas: **Clientes**; **Receita Líq. ÷ Peso Br.**; e **Receita Líq. ÷ Clientes** (a "só na web").
  Ligar também o **Mix**. Na 9815, aba 2-Vendas › 2.3-Rentabilidade, com o monitor ligado:

| Campo | Valor |
|---|---|
| Filial | 7 — EPC-MAT |
| 1 - Tipo análise | FATURAMENTO |
| 2 - Situação da venda | `< TODOS >` (desabilitado no Faturamento) |
| 3 - Tipo pesquisa | LINEAR |
| 5 - Período | 01/11/2026 a 30/11/2026 |
| 6 - Mostra cli. esp. | NÃO |
| FCont | desmarcado |
| 7 - Deduzir devolução | SIM |
| CKT | desmarcado |
| 8 - Tipo cliente | `< TODOS >` |
| 9 - Mostra curva ABC | NÃO |
| 33 - Tipo de venda | 1, 3, 5, 6 e 8 |
| Tempo Real | LIGADO |
| Agrupar por | só 17 - RCA |
| Filtros de agrupamento | todos vazios |
| Col Calculada | só conferir a lista: não adicionar nem excluir nada por ela |

| O que conferir | Esperado |
|---|---|
| a apuração | termina sem erro |
| as colunas no fim da grade | Clientes, Mix e Receita Líq. ÷ Peso Br.; **não** a "só na web" |
| a janela Col Calculada | anotar se ela lista a "só na web": não temos no fonte a consulta da janela |
| a exportação e o log do monitor | guardar em `referencia-oficial/R63/`: são a referência do Mix |

- [ ] **Passo 7: quando as saídas chegarem, registrar.** No `README.md` da rotina, na linha "Colunas calculadas",
  o que bateu e a data; na spec, a última frase do Estado; no `DIVERGENCIAS.md` nº 9, a homologação do Mix. Uma
  diferença nas contagens é defeito nosso até prova em contrário: superpowers:systematic-debugging.

- [ ] **Passo 8: checkpoint e entrega.** `git log --oneline HEAD..origin/main` vazio, `git status --short` e a
  saída dos testes. Mensagem, se houver commit:
  `test(rentabilidade): rt31 e as regras da gravação das colunas calculadas`.
