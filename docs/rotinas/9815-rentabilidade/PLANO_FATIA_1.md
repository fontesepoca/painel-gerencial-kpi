# Rentabilidade — fatia 1 (linear) · Plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development
> (recomendada) ou superpowers:executing-plans, tarefa a tarefa. Os passos usam caixas
> (`- [ ]`) para acompanhar.

**Objetivo:** apurar na web a aba 2.3-Rentabilidade da 9815 no modo linear, com os mesmos
números da rotina Delphi, numa tela com filtros recolhíveis, grade de 27 colunas, gráfico e
exportação `.xlsx`.

**Arquitetura:** um módulo novo `Rentabilidade` no molde da DRE. Um **montador puro** gera o
SQL que a 9815 gera, e é provado por **golden test** contra o SQL capturado no monitor de cada
cenário. Acessos do `PCCONTROI` e do `PCLIB` são lidos a cada apuração e aplicados na API. A
apuração sai em fluxo NDJSON com batimento de 15 s.

**Três etapas, nesta ordem:**

1. **A versão fiel** (tarefas 0 a 14): o SQL da 9815, copiado, provado contra o monitor e
   homologado nos números.
2. **A consulta enxuta** (tarefas 15 a 18): o tempo é medido bloco a bloco e ganha-se onde os
   números mostrarem. São três frentes:
   - o %Desp em paralelo com a consulta principal;
   - o hint de paralelismo;
   - um montador estruturado, que só junta as tabelas e projeta as colunas que o agrupamento
     usa.

   A fiel fica como referência, e uma chave no appsettings volta para ela.
3. **A tela** (tarefas 19 a 23), sobre um contrato de API que a etapa 2 não muda.

**Stack:** .NET 10 + Dapper + ODP.NET; Next.js 16 + React Query 5 + ExcelJS. **Nenhuma
dependência nova.**

**Spec:** [ESPECIFICACAO.md](ESPECIFICACAO.md). Ela é a autoridade, e este plano argumenta a
partir dela. O [LEVANTAMENTO_FONTE.md](LEVANTAMENTO_FONTE.md) tem cada regra com a linha do
fonte, e o [MEDICOES.md](MEDICOES.md) tem o cenário que a prova.

## Restrições globais

- **Nunca conectar no Oracle.** A consulta de apoio é escrita em bloco ```bash, uma por bloco,
  e o Gabriel a executa.
- **Nunca digitar a senha do Winthor.** Os scripts leem `KPI_LOGIN` e `KPI_SENHA` do ambiente
  e não os imprimem.
- **Commit só com pedido do Gabriel.** Cada tarefa termina num **checkpoint**: o resultado de
  `git status --short` e da validação vão para o ledger, e o diff fica no working tree para
  revisão. Se o Gabriel autorizar commits no início da execução, o checkpoint vira um
  commit com o rodapé `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Antes da tarefa 1 e antes de entregar:** `git log --oneline HEAD..main` tem de vir vazio.
- **Nenhuma biblioteca nova**, nem no back nem no front.
- **Regra de base é configuração** (`appsettings.json` → `Bases:<Id>:Regras`), nunca `if` no
  código.
- **Os números são os da 9815, inclusive os defeitos.** O que diverge está no
  [DIVERGENCIAS.md](DIVERGENCIAS.md) (nº 1 a 4 valem nesta fatia).
- **Toda tela fica dentro do `AppShell`** (o `<ControlesDeExibicao />` vem dele), e as cores
  vêm dos tokens do `globals.css`, nos dois temas.
- **Testes seguem o padrão do projeto:** programas de arquivo único `.cs` (`dotnet run`) e
  scripts `.mjs` (`node`), na pasta `docs/rotinas/9815-rentabilidade/validacao/`, com o prefixo
  `rt`. Não há projeto de testes nem test runner no front. Para importar TS no `.mjs`:
  `node --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs <script>`.
- **Os `.cs` rodam da raiz do repositório** com `-p:BaseOutputPath="$TEMP/<nome>/"`, para não
  esbarrar no `apphost.exe` da API que o Gabriel deixa rodando.
- **Não parar** os processos do Gabriel (API na 5207, front na 3001).

## Decisões deste plano sobre a spec

A spec é a autoridade. Estes três pontos ela não fixou, ou fixou de forma que não fecha com o
código. O plano decide, e a tarefa 24 atualiza a spec:

1. **Sem bind no SQL da apuração.** Nenhum filtro da tela é texto livre: todos são códigos,
   %ICMS, datas ou listas fixas. Tudo é validado no servidor (código só com dígitos, %ICMS
   decimal, data `DateOnly`) e entra como literal, formatado pelo servidor, como já faz o
   `RegrasDaBase.Aplicar`. **Por quê:** o golden test compara o texto do SQL com o do monitor,
   e o ODP.NET não aceita lista em bind de `IN`.
2. **A claim é a `rotina` que já existe, com o valor `9815-rentabilidade`.** Não se cria uma
   claim `tela` nova: o front (`podeAbrir`) e as políticas já leem a `rotina`.
3. **As referências do monitor viram arquivos.** O SQL de cada cenário é extraído para
   `referencia-oficial/<R>/consulta.sql` e `percentual.sql`, e o golden test lê esses arquivos,
   não o `monitor.txt` cru.
4. **A versão fiel fica no código como referência, e a enxuta é a que roda.** O golden test
   prova a fiel contra o monitor. A enxuta é provada contra a fiel por uma regra de poda
   testada (nenhum predicado de linha some; só sai junção externa com chave provada única) e
   contra as exportações pelos números. A spec não previa a etapa; o Gabriel a aprovou em
   21/12/2026.

## Foco da revisão

Seis entradas que a spec implica e que os testes das tarefas não cobririam por conta própria.
Cada uma ganhou um teste na tarefa que é dona do código:

1. **Um período que cruza o ano ou um mês aberto (R18) não pode virar data errada.** O servidor
   formata as datas como `dd/mm/yyyy` com `CultureInfo.InvariantCulture`, não com a cultura da
   máquina. Teste na tarefa 5 (`rt05`, caso "cultura en-US").
2. **Filtro com espaços, vírgula sobrando ou código repetido** ("197, 197,,") tem de virar
   `IN (197)`, e não um 400 nem SQL inválido. Teste na tarefa 8.
3. **Apuração cancelada no meio** tem de cancelar o comando no Oracle e não deixar a tela
   presa em "apurando". Teste na tarefa 12 (serviço com repositório falso que espera o token), na
   tarefa 16 (as duas consultas em paralelo canceladas juntas) e na tarefa 19 (estado da tela).
4. **Resultado vazio** (filial sem venda no período) mostra a grade vazia com o rodapé zerado,
   e não erro nem `NaN` no rodapé. Teste na tarefa 11 (rodapé de zero linhas) e na tarefa 21
   (formato de `null`).
5. **Sessão sem o acesso 15** não pode receber CMV nem LB em nenhum caminho: nem nas colunas,
   nem no rodapé, nem na exportação. Teste na tarefa 9 (colunas) e na tarefa 11 (rodapé
   alinhado às colunas permitidas).
6. **Agrupamento que a homologação não cobre na enxuta.** Por exemplo, Motorista com filtro de
   NF nunca foi medido, e a poda pode tirar uma junção que muda as linhas. Por isso a enxuta
   não depende só dos números. O teste da tarefa 17 confere, em **todos** os cenários e
   **por regra**, que nenhum predicado de junção interna ou de filtro some, e que toda junção
   externa podada tem a chave provada única.

---

## Mapa de arquivos

```
api-new-kpi/
├── Domain/Entities/RegrasDaBase.cs                       (mod) 2 regras + 2 marcadores
├── Domain/Entities/CredenciaisWinthor.cs                 (mod) TemVendas, TemRentabilidade
├── Domain/Entities/AcessoRentabilidade.cs                (novo) linha do PCCONTROI/PCLIB
├── Domain/Entities/LinhaRentabilidade.cs                 (novo) linha crua da apuração
├── Domain/Interfaces/IRentabilidadeRepository.cs         (novo)
├── Application/Features/Autenticacao/
│   ├── RotinasDoWinthor.cs                               (mod) + Rentabilidade
│   ├── Politicas.cs                                      (mod) + Rentabilidade
│   ├── TelasDaSessao.cs                                  (novo) quem abre o quê
│   └── AutenticacaoService.cs                            (mod) usa TelasDaSessao
├── Application/Features/Rentabilidade/
│   ├── RentabilidadeModule.cs
│   ├── Dtos/RentabilidadeDtos.cs                         pedido, resultado, opções, pacotes
│   ├── PedidoRentabilidade.cs                            pedido normalizado e validado
│   ├── CatalogoDeDimensoes.cs                            as 37 dimensões
│   ├── CatalogoDeColunas.cs                              as 27 colunas, rótulos, casas, acesso
│   ├── AcessosDaRentabilidade.cs                         o que a sessão pode
│   ├── MontadorRentabilidade.cs                          pedido → SQL fiel (puro, referência)
│   ├── BlocosDaRentabilidade.cs                          o texto dos blocos, copiado do monitor
│   ├── OpcoesDaRentabilidade.cs                          chave fiel/enxuta, %Desp em paralelo
│   ├── LbMenosDespesas.cs                                %LB−%DE fora do SQL (tarefa 16)
│   ├── PecasDaConsulta.cs                                tabelas e projeções de cada ramo
│   ├── MontadorEnxuto.cs                                 pedido → SQL enxuto (o que roda)
│   ├── PercentualDeDespesas.cs                           pedido → SQL do %Desp (puro)
│   ├── RodapeDaRentabilidade.cs                          totais com as contas da 9815
│   └── RentabilidadeService.cs                           orquestra e emite o fluxo
├── Infrastructure/Persistence/Queries/RentabilidadeQueries.cs   acessos, busca, opções
├── Infrastructure/Persistence/Repositories/RentabilidadeRepository.cs
├── Infrastructure/Persistence/Queries/AutenticacaoQueries.cs    (mod) controles 2 e 19
├── Configurations/AutenticacaoConfiguration.cs           (mod) política nova
├── Controllers/RentabilidadeController.cs
└── appsettings.json                                      (mod) regras de base + seção Rentabilidade

client-new-kpi/
├── lib/rotinas.ts · lib/navegacao.ts                     (mod) módulo Vendas
├── lib/loteDeDetalhe.ts                                  (mod) lerNdjson genérico
├── lib/rentabilidade/{pedido,resumo,formato,ordenacao,janela,grafico,exportar,fluxo}.ts
├── types/rentabilidade.ts
├── hooks/useRentabilidade.ts
├── app/rentabilidade/{layout,page}.tsx
└── app/rentabilidade/{PainelDeFiltros,GradeVirtual,GraficoDeColunas,AvisoDeApuracao}.tsx

docs/rotinas/9815-rentabilidade/
├── validacao/rt00…rt23 (testes) · validacao/_golden.cs (comparador) · validacao/cenarios.json
├── validacao/rt15_tempo_de_cada_bloco.sql · rt17a_chaves_unicas.sql   (o Gabriel roda)
├── validacao/tempos/<rotulo>.tsv                         tempos de cada homologação
├── TEMPO_DE_RESPOSTA.md                                  antes e depois, e como reverter
└── referencia-oficial/<R>/consulta.sql · percentual.sql · export.tsv  (extraídos)
```

---

### Tarefa 0: preparar o terreno

**Arquivos:**
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt00_extrair_referencias.mjs`
- Criar: `referencia-oficial/<R>/consulta.sql`, `percentual.sql` e `export.tsv`, para cada
  cenário linear com monitor
- Criar: `docs/rotinas/9815-rentabilidade/validacao/cenarios.json`

**Interfaces:**
- Produz: `referencia-oficial/<R>/consulta.sql`, a **última** consulta principal do monitor
  (começa em `select` seguido de `'' as Rank`, vai até a linha anterior a `Elapsed time`).
- Produz: `percentual.sql`, a última consulta que começa em
  `SELECT decode(Sum(NVL(VLVENDA,0)`.
- Produz: `export.tsv`, a primeira planilha do `.xlsx`, com uma linha por linha da grade.
- Produz: `cenarios.json`, com `{ "R01": { pedido }, … }` no formato do
  `ApuracaoRentabilidadeDto` da tarefa 4.

- [ ] **Passo 1: trazer a `main`.** Pedir ao Gabriel a autorização para `git merge main` na
  `feat/rotina-9815-rentabilidade` (hoje a branch está 2 commits atrás). Sem o OK, **parar**.
  Com o OK:

```bash
git fetch origin && git merge --no-edit origin/main && git log --oneline HEAD..origin/main
```

Esperado: a última linha vem vazia.

- [ ] **Passo 2: escrever o extrator.** Os monitores estão em Latin-1 e os nomes variam
  (`R01/R01_monitor.txt` ou `R55/monitor.txt`):

```js
/**
 * rt00 — extrai do monitor da 9815 o SQL de cada cenário, e do .xlsx a grade.
 *
 *   node docs/rotinas/9815-rentabilidade/validacao/rt00_extrair_referencias.mjs
 *
 * Os golden tests leem os .sql gerados aqui. O monitor fica intacto.
 */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import * as XLSX from "../../../../client-new-kpi/node_modules/xlsx/xlsx.mjs";

const RAIZ = "docs/rotinas/9815-rentabilidade/referencia-oficial";
const LINEARES = [
  ...range(1, 16), ...range(18, 46), 55, 58,
].map((n) => `R${String(n).padStart(2, "0")}`);

function range(a, b) { return Array.from({ length: b - a + 1 }, (_, i) => a + i); }
function achar(pasta, sufixo) {
  const nomes = fs.readdirSync(pasta);
  return nomes.find((n) => n === sufixo) ?? nomes.find((n) => n.endsWith(`_${sufixo}`));
}
/** Blocos entre separadores "-----" do monitor; devolve o texto SQL de cada um. */
function blocos(texto) {
  return texto.replace(/\r/g, "").split(/^-{20,}$/m).map((b) =>
    b.replace(/^Timestamp:.*$/m, "").split(/^Elapsed time:/m)[0].trim());
}
const ultimo = (lista, teste) => [...lista].reverse().find(teste);

let extraidos = 0;
for (const r of LINEARES) {
  const pasta = path.join(RAIZ, r);
  if (!fs.existsSync(pasta)) continue;
  const monitor = achar(pasta, "monitor.txt");
  if (!monitor) continue;
  const texto = fs.readFileSync(path.join(pasta, monitor), "latin1");
  const todos = blocos(texto);
  const principal = ultimo(todos, (b) => /^select\s+''\s+as\s+Rank/i.test(b));
  const percentual = ultimo(todos, (b) => /^SELECT decode\(Sum\(NVL\(VLVENDA,0\)/.test(b));
  if (principal) fs.writeFileSync(path.join(pasta, "consulta.sql"), principal + "\n", "utf8");
  if (percentual) fs.writeFileSync(path.join(pasta, "percentual.sql"), percentual + "\n", "utf8");
  const planilha = achar(pasta, "export.xlsx");
  if (planilha) {
    const livro = XLSX.read(fs.readFileSync(path.join(pasta, planilha)));
    const folha = livro.Sheets[livro.SheetNames[0]];
    fs.writeFileSync(path.join(pasta, "export.tsv"), XLSX.utils.sheet_to_csv(folha, { FS: "\t", rawNumbers: true }), "utf8");
  }
  console.log(`${r}: consulta ${principal ? "ok" : "—"} · percentual ${percentual ? "ok" : "—"} · planilha ${planilha ? "ok" : "—"}`);
  if (principal) extraidos++;
}
assert.ok(extraidos >= 40, `esperava 40+ consultas, extraí ${extraidos}`);
console.log(`\n${extraidos} consultas extraídas`);
```

- [ ] **Passo 3: rodar.**

Comando: `node docs/rotinas/9815-rentabilidade/validacao/rt00_extrair_referencias.mjs`

Esperado: uma linha por cenário e `4x consultas extraídas`. O R43 sai sem consulta válida (deu
erro na 9815), e o R17 está fora da lista. Conferir à mão que `R01/consulta.sql` é igual às
linhas 554–773 do `R01_monitor.txt`. Se o separador ou o `Timestamp` mudarem de formato em
algum monitor, ajustar o `blocos()` e registrar como Ruling.

- [ ] **Passo 4: escrever o `cenarios.json`.** Um pedido por cenário, com **todos os campos**
  preenchidos a partir da tabela do ROTEIRO_DE_CENARIOS.md e do print de filtros
  (`print_filtros.png`) de cada pasta. Nunca escrever "igual ao R01". O R01, por exemplo:

```json
{
  "R01": {
    "filiais": ["7"], "inicio": "2026-11-01", "fim": "2026-11-30",
    "tipoAnalise": "faturamento", "situacaoVenda": [],
    "clienteEspecial": "nao", "fCont": false, "deduzirDevolucao": true, "ckt": false,
    "tiposCliente": [], "tiposVenda": [1, 3, 5, 6, 8],
    "agrupamentos": ["rca"], "filtros": {}, "limiteGrafico": 10
  }
}
```

- [ ] **Passo 5: checkpoint.** Rodar `git status --short` e registrar no ledger.

---

### Tarefa 1: regras de base do estoque

**Arquivos:**
- Modificar: `api-new-kpi/Domain/Entities/RegrasDaBase.cs`
- Modificar: `api-new-kpi/appsettings.json` (`Bases:Epoca:Regras` e `Bases:MinasRural:Regras`)
- Testar: `docs/rotinas/9815-rentabilidade/validacao/rt01_regras_do_estoque.cs`

**Interfaces:**
- Produz: `RegrasDaBase.MarcadorDeptoForaDoEstoque = "@@DEPTO_FORA_DO_ESTOQUE@@"` e
  `MarcadorFornecedoresForaDoEstoque = "@@FORNECEDORES_FORA_DO_ESTOQUE@@"`.
- Produz: as propriedades `int DepartamentoForaDoEstoque` (padrão 16) e
  `List<int> FornecedoresForaDoEstoque` (padrão vazio).
- `Aplicar` expande o primeiro no número, e o segundo em `AND <coluna> NOT IN (3478)` ou em
  nada. **A coluna vem dentro do marcador:** o montador escreve
  `@@FORNECEDORES_FORA_DO_ESTOQUE@@PROD.codfornec@@`, porque o bloco de estoque usa aliases
  diferentes nos dois ramos (`UBase.pas:16306`, `:16424`).

- [ ] **Passo 1: escrever o teste que falha.**

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// rt01 — as regras de base do bloco de estoque (UBase.pas:16306-16311, :16424-16428).
// Rode da RAIZ:  dotnet run docs/rotinas/9815-rentabilidade/validacao/rt01_regras_do_estoque.cs -p:BaseOutputPath="$TEMP/rt01/"

using Epoca.Kpi.Api.Domain.Entities;

var falhas = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}

var epoca = new RegrasDaBase { DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };
var minas = new RegrasDaBase { SecaoSemCusto = 1401, DepartamentoForaDoEstoque = 14, FornecedoresForaDoEstoque = [] };

const string Sql = "and PROD.codepto <> @@DEPTO_FORA_DO_ESTOQUE@@ @@FORNECEDORES_FORA_DO_ESTOQUE@@PROD.codfornec@@ x";
Afirmar(epoca.Aplicar(Sql) == "and PROD.codepto <> 16 AND PROD.codfornec NOT IN (3478) x", "Época", epoca.Aplicar(Sql));
Afirmar(minas.Aplicar(Sql) == "and PROD.codepto <> 14  x", "Minas Rural sem fornecedor", minas.Aplicar(Sql));

try { new RegrasDaBase { DepartamentoForaDoEstoque = 0 }.Validar("X"); Afirmar(false, "depto 0 recusado"); }
catch (InvalidOperationException) { Afirmar(true, "depto 0 recusado"); }

Console.WriteLine(falhas == 0 ? "\nrt01: tudo certo" : $"\nrt01: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
```

- [ ] **Passo 2: rodar e ver falhar.**

Comando: `dotnet run docs/rotinas/9815-rentabilidade/validacao/rt01_regras_do_estoque.cs -p:BaseOutputPath="$TEMP/rt01/"`

Esperado: erro de compilação, porque `DepartamentoForaDoEstoque` não existe.

- [ ] **Passo 3: implementar** em `RegrasDaBase.cs`:
  - as duas constantes, acrescentadas à lista `Marcadores`;
  - as propriedades:

```csharp
/// <summary>Departamento que o estoque da Rentabilidade deixa de fora (Época 16, Minas Rural 14;
/// UBase.pas:16311, :16428). Não vale com o FCont.</summary>
public int DepartamentoForaDoEstoque { get; set; } = 16;

/// <summary>Fornecedores que o estoque da Rentabilidade deixa de fora (Época: 3478; Minas
/// Rural: nenhum; UBase.pas:16306, :16424).</summary>
public List<int> FornecedoresForaDoEstoque { get; set; } = [];
```

  - em `Validar`, `DepartamentoForaDoEstoque <= 0` ou um fornecedor `<= 0` lançam
    `InvalidOperationException`, com a mesma redação das outras regras;
  - em `Aplicar`, **antes** da checagem final de `@@`:

```csharp
pronto = pronto.Replace(MarcadorDeptoForaDoEstoque,
    DepartamentoForaDoEstoque.ToString(CultureInfo.InvariantCulture), StringComparison.Ordinal);
pronto = Regex.Replace(pronto, @"@@FORNECEDORES_FORA_DO_ESTOQUE@@([A-Za-z_.]+)@@", m =>
    FornecedoresForaDoEstoque.Count == 0
        ? string.Empty
        : $"AND {m.Groups[1].Value} NOT IN ({string.Join(",", FornecedoresForaDoEstoque)})");
```

  - no `appsettings.json`: na Época, `"DepartamentoForaDoEstoque": 16,
    "FornecedoresForaDoEstoque": [3478]`; no Minas Rural, `14` e `[]`.

- [ ] **Passo 4: rodar e ver passar.** Mesmo comando. Esperado: `rt01: tudo certo`. Rodar
  também `dotnet run docs/plataforma/validacao/verificar_regras.cs -p:BaseOutputPath="$TEMP/vr/"`
  e conferir que não quebrou.

- [ ] **Passo 5: checkpoint.**

---

### Tarefa 2: login por tela

**Arquivos:**
- Modificar: `Infrastructure/Persistence/Queries/AutenticacaoQueries.cs`, com as colunas
  `TemVendas` (controle 2) e `TemRentabilidade` (controle 19), escritas como a `TemControle`
- Modificar: `Domain/Entities/CredenciaisWinthor.cs`, com
  `TemVendas`/`TemRentabilidade` (`"N"`) e `PodeVerRentabilidade => Sim(TemVendas) && Sim(TemRentabilidade)`
- Criar: `Application/Features/Autenticacao/TelasDaSessao.cs`
- Modificar: `AutenticacaoService.cs`, cujo `RotinasDe` passa a chamar `TelasDaSessao.De`
- Modificar: `RotinasDoWinthor.cs`, `Politicas.cs` e `Configurations/AutenticacaoConfiguration.cs`
- Modificar: `client-new-kpi/lib/rotinas.ts` e `client-new-kpi/lib/navegacao.ts`
- Testar: `validacao/rt02_telas_da_sessao.cs`

**Interfaces:**
- Produz: `RotinasDoWinthor.Rentabilidade = "9815-rentabilidade"`,
  `Politicas.Rentabilidade = "rotina-9815-rentabilidade"`,
  `TelasDaSessao.De(CredenciaisWinthor, IReadOnlyList<string> filiais) → IReadOnlyList<string>`.
- Produz no front: `ROTINA_RENTABILIDADE = "9815-rentabilidade"`, o módulo `vendas` com a tela
  `/rentabilidade` e o ícone de tela `"rentabilidade"`.

- [ ] **Passo 1: escrever o teste que falha.**

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt02 — quem abre o quê (UBase.pas:26391-26394). Rode da RAIZ com -p:BaseOutputPath="$TEMP/rt02/".
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Domain.Entities;

var falhas = 0;
void Afirmar(bool ok, string oque) { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}"); if (!ok) falhas++; }
CredenciaisWinthor C(string rotina, string dre, string vendas, string rent) => new()
{ TemRotina = rotina, TemControle = dre, TemVendas = vendas, TemRentabilidade = rent };
string[] filial = ["7"];

Afirmar(TelasDaSessao.De(C("S","S","N","N"), filial).SequenceEqual([RotinasDoWinthor.DreGerencial]), "só DRE");
Afirmar(TelasDaSessao.De(C("S","N","S","S"), filial).SequenceEqual([RotinasDoWinthor.Rentabilidade]), "só Rentabilidade");
Afirmar(TelasDaSessao.De(C("S","S","S","S"), filial).Count == 2, "as duas");
Afirmar(TelasDaSessao.De(C("S","N","S","N"), filial).Count == 0, "aba 2 sem a 2.3: nada");
Afirmar(TelasDaSessao.De(C("S","N","N","S"), filial).Count == 0, "2.3 sem a aba 2: nada");
Afirmar(TelasDaSessao.De(C("N","S","S","S"), filial).Count == 0, "sem a 9815: nada");
Afirmar(TelasDaSessao.De(C("S","S","S","S"), []).Count == 0, "sem filial: nada");

Console.WriteLine(falhas == 0 ? "\nrt02: tudo certo" : $"\nrt02: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
```

- [ ] **Passo 2: rodar e ver falhar.** Esperado: erro de compilação (`TelasDaSessao`).

- [ ] **Passo 3: implementar.**

```csharp
namespace Epoca.Kpi.Api.Application.Features.Autenticacao;

/// <summary>
/// As telas que a pessoa abre. Todas exigem a 9815 no PCCONTRO e ao menos uma filial no PCLIB.
/// DRE: guia 4-DRE (controle 3). Rentabilidade: aba 2-Vendas (controle 2) E sub-aba
/// 2.3-Rentabilidade (controle 19) — UBase.pas:26391-26394.
/// </summary>
public static class TelasDaSessao
{
    public static IReadOnlyList<string> De(CredenciaisWinthor credenciais, IReadOnlyList<string> filiais)
    {
        if (!credenciais.PodeAbrirRotina || filiais.Count == 0) return [];
        var telas = new List<string>();
        if (credenciais.PodeVerDre) telas.Add(RotinasDoWinthor.DreGerencial);
        if (credenciais.PodeVerRentabilidade) telas.Add(RotinasDoWinthor.Rentabilidade);
        return telas;
    }
}
```

  O resto do passo:
  - **Política nova:** em `AutenticacaoConfiguration.cs`, ao lado da existente:
    `options.AddPolicy(Politicas.Rentabilidade, p => p.RequireAuthenticatedUser().RequireClaim(GeradorDeToken.ClaimRotina, RotinasDoWinthor.Rentabilidade));`.
    Copiar exatamente o encadeamento da linha 108.
  - **Consulta do login:** em `AutenticacaoQueries`, as constantes `ControleAbaVendas = 2` e
    `ControleRentabilidade = 19`, e duas colunas `CASE WHEN EXISTS (... I.CODCONTROLE = {…} ...)`
    iguais à `TemControle`.
  - **Front:**
    - Em `rotinas.ts`: `export const ROTINA_RENTABILIDADE = "9815-rentabilidade";` e a
      entrada `[ROTINA_RENTABILIDADE]: "/rentabilidade"` em `CAMINHO_DA_ROTINA`.
    - Em `navegacao.ts`: `IconeDeModulo = "gerencial" | "vendas"`,
      `IconeDeTela = "dre" | "rentabilidade"` e um segundo módulo,
      `{ id: "vendas", nome: "Vendas", icone: "vendas", telas: [{ codigo: ROTINA_RENTABILIDADE, nome: "Rentabilidade", icone: "rentabilidade", descricao: "Receita, margem e custo por agrupamento", href: "/rentabilidade" }] }`.
    - Em `components/layout/Icones.tsx`: um ícone para cada valor novo, no mesmo estilo de
      traço dos existentes.

- [ ] **Passo 4: rodar e ver passar.** Esperado: `rt02: tudo certo`. Depois:
  - `cd client-new-kpi && npx tsc --noEmit`: esperado, sem erro.
  - `dotnet build api-new-kpi -o "$TEMP/rt02b"`: esperado, 0 erros.

- [ ] **Passo 5: atualizar o `docs/plataforma/AUTENTICACAO.md`** com as telas, os controles 2,
  3 e 19 e a claim `9815-rentabilidade`. Depois, checkpoint.

---

### Tarefa 3: catálogos de dimensões e de colunas

**Arquivos:**
- Criar: `Application/Features/Rentabilidade/CatalogoDeDimensoes.cs`, `CatalogoDeColunas.cs`
- Testar: `validacao/rt03_catalogos.cs`

**Interfaces:**
- Produz:

```csharp
public enum TipoDeFiltro { Nenhum, Codigos, Decimal }
public enum Ramo { Faturamento, Venda, Devolucao, Estoque }

public sealed record Dimensao(
    string Chave,                      // "rca"
    int Codigo,                        // 17, o número da tela da 9815
    string Rotulo,                     // "RCA"
    int Posicao,                       // ordem fixa na grade (levantamento §4)
    IReadOnlyList<string> Colunas,     // ["CODRCA", "RCA"], como saem no SELECT
    TipoDeFiltro Filtro,
    IReadOnlyDictionary<Ramo, string> ExpressaoDoFiltro, // Ramo → "RCA.codusur"
    bool EscondeEstoque,
    string? Pai = null);               // subopção: "cliente" para "cnpj"

public static class CatalogoDeDimensoes
{
    public static IReadOnlyList<Dimensao> Todas { get; }
    public static Dimensao? Por(string chave);
}

public enum TipoDeColuna { Texto, Valor, Percentual, Quantidade, Dias }
public sealed record Coluna(string Chave, string Rotulo, TipoDeColuna Tipo, int Casas, int? Acesso);
public static class CatalogoDeColunas
{
    public static IReadOnlyList<Coluna> Metricas { get; }   // depois das colunas de agrupamento
    public static IReadOnlyList<Coluna> Estoque { get; }    // só quando o estoque entra
}
```

- [ ] **Passo 1: completar a numeração.** São 37 códigos. Destes, 32 estão confirmados nos
  documentos, e faltam **2, 8, 23, 26 e 29**, a distribuir entre Segmento, Ramo, Classe,
  Emitente, Carregamento e Motorista. Ler a numeração no print
  `referencia-oficial/R00/` da tela e conferir nos `Caption` do `UBase.pas` (`grep -n "Caption"`).
  Atenção:
  - **Classe e Dia semana aparecem ambos como "25" nos documentos.** O print decide.
  - **CNPJ, Categoria do cliente, CPF e Exclusivo são subopções**, não códigos.

  Se o print não resolver algum código, **parar e perguntar** ao Gabriel.

- [ ] **Passo 2: escrever o teste que falha.**

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt03 — os catálogos. Rode da RAIZ com -p:BaseOutputPath="$TEMP/rt03/".
using Epoca.Kpi.Api.Application.Features.Rentabilidade;

var falhas = 0;
void Afirmar(bool ok, string oque) { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}"); if (!ok) falhas++; }

var principais = CatalogoDeDimensoes.Todas.Where(d => d.Pai is null).ToList();
Afirmar(principais.Count == 37, $"37 dimensões (achou {principais.Count})");
Afirmar(principais.Select(d => d.Codigo).Distinct().Count() == 37, "códigos únicos");
Afirmar(CatalogoDeDimensoes.Todas.Select(d => d.Posicao).Distinct().Count() == CatalogoDeDimensoes.Todas.Count, "posições únicas");
Afirmar(CatalogoDeDimensoes.Todas.All(d => d.Colunas.Count > 0), "toda dimensão tem coluna");
Afirmar(CatalogoDeDimensoes.Por("rca")!.Colunas.SequenceEqual(["CODRCA", "RCA"]), "RCA = CODRCA, RCA (R01)");
// R41: Filial antes de RCA, mesmo clicando RCA primeiro.
Afirmar(CatalogoDeDimensoes.Por("filial")!.Posicao < CatalogoDeDimensoes.Por("rca")!.Posicao, "Filial antes de RCA");
Afirmar(new[] { "uf", "praca", "regiao", "rota", "cidade", "bairro", "data", "rca", "cliente" }
    .All(k => CatalogoDeDimensoes.Por(k)!.EscondeEstoque), "cliente, geografia, data e RCA escondem o estoque");
Afirmar(!CatalogoDeDimensoes.Por("produto")!.EscondeEstoque, "produto mostra estoque (R22)");
Afirmar(CatalogoDeDimensoes.Por("cnpj")!.Pai == "cliente" && CatalogoDeDimensoes.Por("cpf")!.Pai == "rca", "subopções");
Afirmar(CatalogoDeColunas.Metricas.Count(c => c.Acesso == 15) == 6, "acesso 15: CMV, CMV dev., CMV líq., LB, %LB, %MKP");
Afirmar(CatalogoDeColunas.Metricas.Single(c => c.Chave == "LB_DE").Acesso == 17, "%LB−%DE é do acesso 17");
Afirmar(CatalogoDeColunas.Metricas.Single(c => c.Chave == "PUNIT_MED_CX").Rotulo == "Preço caixa", "Pr.CX mantém \"Preço caixa\"");

Console.WriteLine(falhas == 0 ? "\nrt03: tudo certo" : $"\nrt03: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
```

- [ ] **Passo 3: rodar e ver falhar.** Esperado: erro de compilação.

- [ ] **Passo 4: implementar os catálogos.**

  **Dimensões:**
  - As colunas de cada dimensão são as do SELECT interno do R01 (linhas 600–639 do
    `R01_monitor.txt`). Exemplos: `CODFILIAL`; `COD_COMPRADOR, COMPRADOR`;
    `COD_FORN_PRINC, FORNEC_PRINC`; `CODCLI, CLIENTE` com as subopções `CGCENT` e
    `CODCATCLI, CATEGCLI`; `CODMOTIVO, MOTIVO, CULPARCA`.
  - **O nome que vai no GROUP BY é o que está no `consulta.sql` do cenário** que agrupa por
    ela (R19–R42). Por exemplo, para Cliente o R21 diz se o nome é `CategCli` ou `CATEGCLI`.
    Em divergência entre o catálogo e o monitor, o monitor vence.
  - **A expressão do filtro por ramo** vem do levantamento §4 (`:12970-13012` venda,
    `:13828-13870` faturamento, `:14917-14963` devolução). R44, R45 e R46 confirmam RCA,
    fornecedor e produto.

  **Colunas:**
  - A ordem e as chaves são as do SELECT externo do R01 (linhas 554–559).
  - **Rótulos:** os da grade no print `R01_print_resultado.webp`.
  - **Casas decimais:**

| Tipo de coluna | Casas |
|---|---|
| Valores | 2 |
| Percentuais | 3 |
| Prazo médio | 0 |
| Quantidades e preço médio | 2 |
| Peso | 3 |

    Confirmar as casas contra o print do R01 e do R22. Divergência entre a tabela e o print é
    Ruling, e o print vence.
  - **As colunas do estoque** vêm do `R22/consulta.sql`.

- [ ] **Passo 5: rodar e ver passar.** Esperado: `rt03: tudo certo`. Depois, checkpoint.

---

### Tarefa 4: pedido, normalização e validação

**Arquivos:**
- Criar: `Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs`, `PedidoRentabilidade.cs`
- Testar: `validacao/rt04_pedido.cs`

**Interfaces:**
- Produz:

```csharp
public sealed record ApuracaoRentabilidadeDto(
    IReadOnlyList<string> Filiais, DateOnly? Inicio, DateOnly? Fim,
    string TipoAnalise,                    // faturamento | venda | so-devolucao | resultado
    IReadOnlyList<string> SituacaoVenda,   // [] | ["faturado"] | ["nao-faturado"] | os dois
    string ClienteEspecial,                // sim | nao | apenas
    bool FCont, bool DeduzirDevolucao, bool Ckt,
    IReadOnlyList<string> TiposCliente,    // [] | ["F"] | ["J"] | ["F","J"]
    IReadOnlyList<int> TiposVenda,         // 1..15; [] = todos
    IReadOnlyList<string> Agrupamentos,    // chaves do catálogo, em qualquer ordem
    IReadOnlyDictionary<string, string> Filtros, // chave da dimensão → "197, 198"
    int LimiteGrafico) : IPedidoComFiliais;

public enum TipoAnalise { Faturamento, Venda, SoDevolucao, Resultado }
public enum ClienteEspecial { Sim, Nao, Apenas }

public sealed record PedidoRentabilidade(
    IReadOnlyList<string> Filiais, DateOnly Inicio, DateOnly Fim, TipoAnalise Tipo,
    bool SoFaturado, bool SoNaoFaturado, ClienteEspecial ClienteEspecial,
    bool FCont, bool DeduzirDevolucao, bool Ckt, string? TipoCliente,
    IReadOnlyList<int> TiposVenda,
    IReadOnlyList<Dimensao> Agrupamentos,                   // já na ordem fixa
    IReadOnlyDictionary<string, IReadOnlyList<string>> Filtros,
    int LimiteGrafico)
{
    public static Result<PedidoRentabilidade> De(ApuracaoRentabilidadeDto dto);
}
```

- [ ] **Passo 1: escrever o teste que falha.** O teste cobre:
  - o R01 normaliza sem erro;
  - período ausente → falha "Informe o período";
  - fim < início → falha;
  - nenhum agrupamento → falha;
  - chave fora do catálogo → falha;
  - filtro `"197, 197,,"` vira `["197"]` (**Foco da revisão nº 2**);
  - filtro `"19a"` → falha "só dígitos";
  - %ICMS `"12,5"` vira `"12.5"`;
  - agrupamentos `["rca","filial"]` saem na ordem `filial, rca`;
  - **as duas combinações da spec §3.6** são recusadas com a razão em português:
    - `resultado` + `deduzirDevolucao=false` + agrupamento que mostra estoque;
    - `venda` + `cfop`, `icms` ou `tributacao`.

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt04 — pedido normalizado e validado. Rode da RAIZ com -p:BaseOutputPath="$TEMP/rt04/".
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }
ApuracaoRentabilidadeDto Base() => new(["7"], new(2026,11,1), new(2026,11,30), "faturamento", [], "nao",
    false, true, false, [], [1,3,5,6,8], ["rca"], new Dictionary<string,string>(), 10);

Afirmar(PedidoRentabilidade.De(Base()).Sucesso, "R01 válido");
Afirmar(PedidoRentabilidade.De(Base() with { Inicio = null }).Falha, "sem início");
Afirmar(PedidoRentabilidade.De(Base() with { Fim = new(2026,10,1) }).Falha, "fim antes do início");
Afirmar(PedidoRentabilidade.De(Base() with { Agrupamentos = [] }).Falha, "sem agrupamento");
Afirmar(PedidoRentabilidade.De(Base() with { Agrupamentos = ["xyz"] }).Falha, "fora do catálogo");
var f = PedidoRentabilidade.De(Base() with { Filtros = new Dictionary<string,string> { ["fornecedor"] = "197, 197,," } });
Afirmar(f.Sucesso && f.Valor!.Filtros["fornecedor"].SequenceEqual(["197"]), "filtro limpo e sem repetição");
Afirmar(PedidoRentabilidade.De(Base() with { Filtros = new Dictionary<string,string> { ["fornecedor"] = "19a" } }).Falha, "código com letra");
var icms = PedidoRentabilidade.De(Base() with { Filtros = new Dictionary<string,string> { ["icms"] = "12,5" } });
Afirmar(icms.Sucesso && icms.Valor!.Filtros["icms"].SequenceEqual(["12.5"]), "%ICMS decimal");
var ordem = PedidoRentabilidade.De(Base() with { Agrupamentos = ["rca", "filial"] });
Afirmar(ordem.Valor!.Agrupamentos.Select(d => d.Chave).SequenceEqual(["filial", "rca"]), "ordem fixa (R41)");
var r43 = PedidoRentabilidade.De(Base() with { TipoAnalise = "venda", Agrupamentos = ["cfop"] });
Afirmar(r43.Falha && r43.Erro!.Contains("CFOP"), "VENDA + CFOP recusado (R43)", r43.Erro ?? "");
var r06 = PedidoRentabilidade.De(Base() with { TipoAnalise = "resultado", DeduzirDevolucao = false, Agrupamentos = ["produto"] });
Afirmar(r06.Falha, "RESULTADO + deduzir NÃO + estoque recusado (§10 nº 3)");

Console.WriteLine(falhas == 0 ? "\nrt04: tudo certo" : $"\nrt04: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
```

- [ ] **Passo 2: rodar e ver falhar.** Esperado: erro de compilação.

- [ ] **Passo 3: implementar `PedidoRentabilidade.De`.** Usar `Result<T>.Falha(...)` do
  projeto (conferir o nome exato em `Application/Common/Result.cs`).
  - **Filtros:** `Split(',')` → `Trim` → descartar os vazios → `Distinct` → validar
    `All(char.IsAsciiDigit)`. Para `TipoDeFiltro.Decimal`, trocar `,` por `.`, validar com
    `decimal.TryParse(..., NumberStyles.Number, CultureInfo.InvariantCulture)` e reescrever com
    `ToString(CultureInfo.InvariantCulture)`.
  - **Estoque:** "mostra estoque" quer dizer que **nenhum** agrupamento tem
    `EscondeEstoque == true`.
  - **Mensagens de recusa:**
    - "Com Tipo análise VENDA não há agrupamento por CFOP, %ICMS ou Tributação: a venda não
      tem esses dados (na 9815 este pedido termina em erro do Oracle)."
    - "Com RESULTADO e sem deduzir a devolução não é possível mostrar o estoque: marque um
      agrupamento de cliente, geografia, data ou RCA, ou deduza a devolução."

- [ ] **Passo 4: rodar e ver passar.** Esperado: `rt04: tudo certo`. Depois, checkpoint.

---

### Tarefa 5: o montador no cenário-base (R01) e o comparador golden

**Arquivos:**
- Criar: `Application/Features/Rentabilidade/MontadorRentabilidade.cs`, `BlocosDaRentabilidade.cs`,
  `AcessosDaRentabilidade.cs` (só o record nesta tarefa)
- Criar: `validacao/_golden.cs`, com o comparador incluído pelos testes golden
- Testar: `validacao/rt05_golden_base.cs`

**Interfaces:**
- Produz:

```csharp
public sealed record AcessosDaRentabilidade(
    bool TodosFornecedores, bool VeCusto, bool VeDespesas, bool VeEstoque,
    bool TodosCompradores, bool TodosRcas, bool VeCkt,
    IReadOnlyList<string> FornecedoresLiberados,  // PCLIB 3
    IReadOnlyList<string> SupervisoresLiberados,  // PCLIB 7; ["9999"] = todos
    int Matricula, int? CodUsur)
{
    public static readonly AcessosDaRentabilidade Total = new(true, true, true, true, true, true, true, [], ["9999"], 0, null);
}

public sealed record ConsultaMontada(string Sql, IReadOnlyList<Coluna> Colunas, bool TemEstoque);

public static class MontadorRentabilidade
{
    /// <summary>O SQL com os marcadores @@…@@ ainda por expandir (RegrasDaBase.Aplicar).</summary>
    public static ConsultaMontada Montar(PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, decimal? percentualDespesas);
}
```

- Produz no `_golden.cs`:
  `static (bool Igual, string Relato) Comparar(string esperado, string obtido)`. Ele normaliza
  os dois lados (espaços em branco colapsados, comparação sem diferença de caixa) e, na
  primeira diferença, mostra ±80 caracteres de cada lado.

- [ ] **Passo 1: escrever o comparador e o teste que falha.**

```csharp
// _golden.cs — incluído com:  #:include _golden.cs  (ou copiado no topo do teste, se a
// diretiva não existir no SDK; registrar a escolha como Ruling)
using System.Text.RegularExpressions;
static class Golden
{
    static string Normalizar(string s) => Regex.Replace(s, @"\s+", " ").Trim();
    public static (bool Igual, string Relato) Comparar(string esperado, string obtido)
    {
        var a = Normalizar(esperado); var b = Normalizar(obtido);
        if (string.Equals(a, b, StringComparison.OrdinalIgnoreCase)) return (true, "");
        var i = 0; while (i < a.Length && i < b.Length && char.ToLowerInvariant(a[i]) == char.ToLowerInvariant(b[i])) i++;
        string Janela(string s) => s.Substring(Math.Max(0, i - 80), Math.Min(160, s.Length - Math.Max(0, i - 80)));
        return (false, $"difere na posição {i}\n    monitor: …{Janela(a)}…\n    web:     …{Janela(b)}…");
    }
}
```

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt05 — o SQL do cenário-base é o da 9815. Rode da RAIZ com -p:BaseOutputPath="$TEMP/rt05/".
using System.Globalization;
using System.Text.Json;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Entities;

var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
var cenarios = JsonSerializer.Deserialize<Dictionary<string, ApuracaoRentabilidadeDto>>(
    File.ReadAllText("docs/rotinas/9815-rentabilidade/validacao/cenarios.json"), json)!;
var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };

var falhas = 0;
foreach (var cultura in new[] { "pt-BR", "en-US" })   // Foco da revisão nº 1
{
    CultureInfo.CurrentCulture = new CultureInfo(cultura);
    var pedido = PedidoRentabilidade.De(cenarios["R01"]).Valor!;
    var sql = epoca.Aplicar(MontadorRentabilidade.Montar(pedido, AcessosDaRentabilidade.Total, 33.516m).Sql);
    var esperado = File.ReadAllText("docs/rotinas/9815-rentabilidade/referencia-oficial/R01/consulta.sql");
    var (igual, relato) = Golden.Comparar(esperado, sql);
    Console.WriteLine($"  {(igual ? "ok   " : "FALHA")} R01 ({cultura}) {relato}");
    if (!igual) falhas++;
}
return falhas == 0 ? 0 : 1;
```

- [ ] **Passo 2: rodar e ver falhar.** Esperado: erro de compilação.

- [ ] **Passo 3: implementar o montador para o caminho do R01.**

  **Os textos fixos.** O `BlocosDaRentabilidade.cs` guarda em raw string literals (`"""`) os
  trechos **copiados do `R01/consulta.sql`**, sem reformatar. Cada constante corresponde a uma
  faixa de linhas do monitor:

| Constante | Linhas do `R01_monitor.txt` |
|---|---|
| `SelectExterno` | 554–559 |
| `SelectMedio` | 560–598 |
| `Agregador` | 588–599 |
| `ProjecaoDevolucao` | 601–622 |
| `FromWhereDevolucao` | 623–673 |
| `ProjecaoFaturamento` | 681–702 |
| `FromWhereFaturamento` | 703–767 |
| `Fechamento` | 768–773 |

  **O que varia** é montado no C#:
  - as colunas de agrupamento, em quatro lugares: o select externo, o `A.<col>` do médio, o
    agregador e o `group by`;
  - `IN ('7')` das filiais;
  - as datas `To_Date('01/11/2026','dd/mm/yyyy')`, com
    `d.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture)`;
  - `IN ('1','3','5','6','8')` do tipo de venda;
  - o literal do %Desp, `percentualDespesas.Value.ToString("0.000", CultureInfo.InvariantCulture)`,
    que no R01 dá `33.516`. **Conferir no `R55/consulta.sql` se a 9815 tira o zero à direita**
    e copiar o formato que ela usa.

  **A seção 1601** entra como `@@SECAO_SEM_CUSTO@@` (3 lugares no R01). O literal `1601`
  **não pode** aparecer no C#.

- [ ] **Passo 4: rodar e ver passar.** Esperado: `ok R01 (pt-BR)` e `ok R01 (en-US)`. Depois,
  checkpoint.

---

### Tarefa 6: agrupamentos e estoque (R19–R42, R55, R58)

**Arquivos:**
- Modificar: `MontadorRentabilidade.cs`, `BlocosDaRentabilidade.cs` (blocos de estoque, do
  `R22/consulta.sql`)
- Testar: `validacao/rt06_golden_agrupamentos.cs`

**Interfaces:**
- Consome: `MontadorRentabilidade.Montar`, `Golden.Comparar` e o `cenarios.json`, da tarefa 5.

- [ ] **Passo 1: escrever o teste que falha.** O código é o do `rt05`, num laço sobre a lista
  `["R19","R20","R21","R22","R23","R24","R25","R26","R28","R29","R30","R31","R32","R33","R34","R35","R36","R37","R38","R39","R40","R41","R42","R55","R58"]`,
  só com `pt-BR`.
  - **%Desp:** cada cenário usa o valor do seu próprio `consulta.sql`. O teste o lê com
    `Regex.Match(esperado, @"PERC_LB - ([\d.]+)")`.
  - **Apurações em série:** onde o cenário teve duas apurações (R36, R37, R39), o `cenarios.json`
    tem uma entrada por apuração (`R36a`, `R36b`…). O `rt00` só extrai a última consulta, então
    as anteriores são extraídas à mão do monitor para `consulta_a.sql`. Registrar como Ruling.

- [ ] **Passo 2: rodar e ver falhar.** Esperado: o R19 já passa ou falha em colunas, e o R22
  falha no bloco de estoque.

- [ ] **Passo 3: implementar.**
  - **O bloco de estoque** é copiado do `R22/consulta.sql`, com o `union all` antes dele. Entra
    quando `acessos.VeEstoque` e nenhum agrupamento `EscondeEstoque`.
  - **Marcadores no estoque:** onde aparece `16`, `@@DEPTO_FORA_DO_ESTOQUE@@`; onde aparece
    `3478`, `@@FORNECEDORES_FORA_DO_ESTOQUE@@<coluna>@@`; a seção sem custo continua
    `@@SECAO_SEM_CUSTO@@`.
  - **A data do estoque** é a data final do pedido.
  - **Trabalhar cenário por cenário**, e a cada falha ler o `Relato`. Diferenças conhecidas,
    que **não se corrigem** (reproduzir):
    - sub-categoria nula (§10 nº 28);
    - bairro sem `TRIM` (§10 nº 29);
    - `TO_CHAR(data,'D')` (§4).

- [ ] **Passo 4: rodar e ver passar.** Esperado: todas as linhas `ok`. Depois, checkpoint.

---

### Tarefa 7: opções da tela (R02–R16, R18)

**Arquivos:**
- Modificar: `MontadorRentabilidade.cs`, `BlocosDaRentabilidade.cs` (bloco de venda, do
  `R02/consulta.sql`)
- Criar: `referencia-oficial/R06/esperado.sql` e `referencia-oficial/R11/esperado.sql`, com
  as divergências nº 3 e nº 4 aplicadas à mão sobre o `consulta.sql`
- Testar: `validacao/rt07_golden_opcoes.cs`

**Interfaces:**
- Consome: os mesmos da tarefa 6.

- [ ] **Passo 1: escrever os dois `esperado.sql`.**
  - **R06 (nº 3):** o RESULTADO usa `RCA.CODFILIAL`. Acrescentar a restrição às filiais do
    pedido conforme o texto aprovado na DIVERGENCIAS nº 3. Fazer `diff consulta.sql esperado.sql`
    e conferir que só o trecho da divergência mudou.
  - **R11 (nº 4):** o APENAS passa a filtrar também a devolução, conforme a DIVERGENCIAS nº 4.

- [ ] **Passo 2: escrever o teste que falha.** O teste segue o padrão do `rt06`, com a lista
  `R02…R16` (sem R06 e R11) e `R18`. O R06 e o R11 são comparados com os `esperado.sql`.

- [ ] **Passo 3: rodar e ver falhar.**

- [ ] **Passo 4: implementar**, uma opção de cada vez, na ordem R02 → R18. A regra de cada
  uma está no levantamento §1 e §2:

| Cenários | Opção | O que muda no SQL |
|---|---|---|
| R02–R04 | Venda e situação | o bloco de venda (`PCPEDC/PCPEDI`), com `NUMNOTA IS [NOT] NULL` e `POSICAO <> 'F'` |
| R05 | Só devolução | sem o bloco de faturamento ou venda |
| R06 | Resultado | `RCA.CODFILIAL` e a nº 3 |
| R07 | Deduzir NÃO | sem o bloco de devolução |
| R08 | FCont | custo contábil; sem seção, sem a lista de CFOP e sem cliente especial; o CFOP de saída também na devolução (§10 nº 4, reproduzido) |
| R09 | CKT | idêntico ao R01 |
| R10, R11 | Cliente especial | cliente especial SIM e APENAS |
| R12, R13 | Tipo cliente | `NVL(TIPOFJ,'') = 'F'` ou `'J'` |
| R14–R16 | Tipo de venda | lista de `CONDVENDA`; vazia = sem filtro |
| R18 | Período | as datas do mês aberto |

- [ ] **Passo 5: rodar e ver passar.** Rodar também o `rt05` e o `rt06`, que não podem
  quebrar. Depois, checkpoint.

---

### Tarefa 8: filtros por dimensão (R44–R46)

**Arquivos:**
- Modificar: `MontadorRentabilidade.cs`
- Testar: `validacao/rt08_golden_filtros.cs`

- [ ] **Passo 1: escrever o teste que falha.**
  - **Golden:** R44, R45 e R46.
  - **Asserções unitárias:**
    - `fornecedor = "197, 197,,"` gera **exatamente uma** ocorrência de
      `PROD.codfornec IN (197)` em cada ramo (**Foco da revisão nº 2**);
    - um filtro sem o agrupamento marcado aparece no SQL (levantamento §4);
    - CFOP e %ICMS entram só nos ramos de faturamento e devolução.

- [ ] **Passo 2: rodar e ver falhar.**

- [ ] **Passo 3: implementar.** Para cada filtro do pedido, acrescentar
  `AND <ExpressaoDoFiltro[ramo]> IN (<códigos>)` ao WHERE de cada ramo em que a expressão
  existe, na posição em que o R44, o R45 e o R46 mostram.

- [ ] **Passo 4: rodar e ver passar** (com `rt05`–`rt07`). Depois, checkpoint.

---

### Tarefa 9: acessos

**Arquivos:**
- Modificar: `AcessosDaRentabilidade.cs` (regras), `MontadorRentabilidade.cs`
- Testar: `validacao/rt09_acessos.cs`

**Interfaces:**
- Produz: `AcessosDaRentabilidade.De(IReadOnlyList<AcessoRentabilidade> linhas, int matricula, int? codUsur)`.
- `AcessoRentabilidade` é `class { int CodControle; string Acesso; }` (PCCONTROI) mais as listas do PCLIB.
- Produz: `ConsultaMontada.Colunas` sem as colunas que o acesso não permite.

- [ ] **Passo 1: escrever o teste que falha**, um caso por linha da tabela da spec §3.4:

| Sem o acesso | Asserção |
|---|---|
| 15 | `Colunas` sem CMV, CMV_DEV, CMV_LIQ, LB, PERC_LB, MKP (**Foco da revisão nº 5**); `PedidoRentabilidade` com `FCont` recusado |
| 17 | sem `LB_DE`, e `Montar(..., percentualDespesas: null)` não escreve `PERC_LB -` |
| 20 | sem bloco de estoque com agrupamento por produto |
| 10 | `CODFORNEC IN (<PCLIB 3>)` nos ramos; lista vazia → `Result` com falha |
| 21 | `COD_COMPRADOR = <matrícula>` |
| 22 | `CODRCA = <codusur>`; o filtro de RCA do pedido é ignorado |
| 48 | `Ckt = true` recusado |
| PCLIB 7 sem 9999 | `CODGA IN (…)` **só** quando o filtro de RCA está vazio (§10 nº 16, reproduzido) |

  **A forma do SQL de cada restrição** está nas linhas do levantamento §8 (`:15045`,
  `:15726-15730`, `:15773-15807`). O teste confere a presença do trecho, não o SQL inteiro:
  nenhum cenário do roteiro foi rodado sem acesso.

- [ ] **Passo 2: rodar e ver falhar.**

- [ ] **Passo 3: implementar.**

- [ ] **Passo 4: rodar e ver passar** (com `rt05`–`rt08`). Depois, checkpoint.

---

### Tarefa 10: percentual de despesas

**Arquivos:**
- Criar: `Application/Features/Rentabilidade/PercentualDeDespesas.cs`
- Testar: `validacao/rt10_golden_percentual.cs`

**Interfaces:**
- Produz: `PercentualDeDespesas.Montar(PedidoRentabilidade pedido) → string`, com os
  marcadores de base.

- [ ] **Passo 1: escrever o teste que falha.** Faz o golden contra o `percentual.sql` de todos
  os cenários que o têm, e a asserção de que **muda** só com filiais e período: mudar tipo de
  análise, deduzir, filtros ou agrupamento não muda o texto (§10 nº 18 e nº 25).

- [ ] **Passo 2: rodar e ver falhar.**

- [ ] **Passo 3: implementar**, copiando do `R01/percentual.sql` (linhas 458–498 do monitor).
  - **Uma filial:** a 9815 escreve `codfil = '7'`.
  - **Várias filiais:** o R19 tem 7, 12 e 27, e o R58 tem 8. A 9815 monta **um bloco por
    filial** (§10 nº 27), e a ordem dos blocos sai do `R19/percentual.sql`.

- [ ] **Passo 4: rodar e ver passar.** Depois, checkpoint.

---

### Tarefa 11: rodapé

**Arquivos:**
- Criar: `Application/Features/Rentabilidade/RodapeDaRentabilidade.cs`
- Testar: `validacao/rt11_rodape.cs`

**Interfaces:**
- Produz: `RodapeDaRentabilidade.Calcular(IReadOnlyList<Coluna> colunas, IReadOnlyList<object?[]> linhas) → object?[]`,
  alinhado às `colunas` (inclusive às de agrupamento, que saem `null`).

- [ ] **Passo 1: escrever o teste que falha.**
  - **Lê o `referencia-oficial/R01/export.tsv`**, que tem as linhas da grade e o rodapé da
    9815, e monta `linhas` a partir dele.
  - **Confere:** %MKP = `1109.508` (±0,0005), Pz. Médio = `25.4182` (±0,00005), %P.RL = 100,
    e Pr.Unit, Preço caixa e %LB−%DE `null`.
  - **Sem devolução:** com o CMV Dev. zerado em todas as linhas, %MKP = 0 (R07: a 9815 mostra
    `0,000`).
  - **Zero linhas:** todos os campos 0 ou `null`, nunca `NaN` (**Foco da revisão nº 4**).
  - **Sem o acesso 15:** `colunas` sem as seis e o rodapé com o mesmo tamanho de `colunas`
    (**Foco da revisão nº 5**).

- [ ] **Passo 2: rodar e ver falhar.**

- [ ] **Passo 3: implementar** as contas da spec §3.5 (`LIB.pas:385-429`). Somar em `decimal`.
  O Pz. Médio é `linhas.Average(PzMedio)`, a média simples.

- [ ] **Passo 4: rodar e ver passar.** Depois, checkpoint.

---

### Tarefa 12: repositório, serviço e fluxo

**Arquivos:**
- Criar: `Domain/Interfaces/IRentabilidadeRepository.cs`, `Infrastructure/Persistence/Queries/RentabilidadeQueries.cs`,
  `Infrastructure/Persistence/Repositories/RentabilidadeRepository.cs`, `RentabilidadeService.cs`,
  `RentabilidadeModule.cs`
- Testar: `validacao/rt12_servico_em_fluxo.cs` (repositório falso, sem banco)

**Interfaces:**
- Produz:

```csharp
public interface IRentabilidadeRepository
{
    Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct);
    Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken ct); // PCLIB 3 e 7
    Task<decimal> ObterPercentualDespesasAsync(string sql, CancellationToken ct);
    Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct);
    Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken ct);
}
public sealed record ItemDeBusca(string Codigo, string Nome);
public sealed record PacoteDaApuracao(string Tipo, object? Dados = null); // inicio|aguarde|resultado|falha
```

- `RentabilidadeService.ApurarAsync(ApuracaoRentabilidadeDto, CancellationToken) → IAsyncEnumerable<PacoteDaApuracao>`.
  - **Ordem dos passos:** valida → lê os acessos → (com o 17) %Desp → montar → `Aplicar` da
    base → apurar → rodapé → `resultado`.
  - **Batimento:** enquanto o %Desp ou a apuração rodam, usa `LoteDeDetalhe.Esperar` para
    emitir `aguarde` a cada 15 s.

- [ ] **Passo 1: escrever o teste que falha**, com um `RepositorioFalso`:
  - **Com atraso de 35 s (simulado):** o serviço emite `inicio`, **2** `aguarde` e
    `resultado`. Usar um intervalo injetável, `RentabilidadeService.Intervalo`, de 100 ms no
    teste, com 350 ms de atraso.
  - **Erro de validação:** `falha` com a razão, sem chamar `ApurarAsync`.
  - **Exceção do Oracle:** `falha` com "Não foi possível apurar" e o detalhe só no log.
  - **Cancelamento:**
    - cancelar o token no meio, e o `ApurarAsync` falso recebe o cancelamento;
    - o enumerador termina sem `resultado` (**Foco da revisão nº 3**).
  - **Sem o acesso 17:** `ObterPercentualDespesasAsync` não é chamado e
    `percentualDespesas` sai `null`.

- [ ] **Passo 2: rodar e ver falhar.**

- [ ] **Passo 3: implementar.**
  - **Repositório:** Dapper sobre a mesma fábrica de conexão da DRE (conferir o nome em
    `DreGerencialRepository`). `ApurarAsync` usa `ExecuteReaderAsync` com
    `CommandDefinition(sql, cancellationToken: ct)` e lê cada linha para um `object?[]` na ordem
    das `colunas`, com `decimal` para número.
  - **Consultas** em `RentabilidadeQueries`, todas com bind posicional (`:matricula`, `:termo`),
    porque aqui há texto do usuário:
    - acessos: `SELECT codcontrole AS CodControle, NVL(acesso,'N') AS Acesso FROM pccontroi WHERE codrotina = 9815 AND codusuario = :matricula`;
    - PCLIB: `SELECT TO_CHAR(codigon) FROM pclib WHERE codfunc = :matricula AND codtabela = :tabela`.
      Conferir as colunas na consulta de filiais do `AutenticacaoQueries`, que já lê o PCLIB.
    - busca: uma consulta por dimensão com lupa, limitada a 50 linhas, filtrando por código
      exato ou `UPPER(nome) LIKE '%'||UPPER(:termo)||'%'`.
  - **Módulo:** registra o repositório e o serviço, como o `DreGerencialModule`.

- [ ] **Passo 4: rodar e ver passar.** Depois, checkpoint.

---

### Tarefa 13: controller

**Arquivos:**
- Criar: `Controllers/RentabilidadeController.cs`
- Testar: `validacao/rt13_rotas.mjs`, no molde do `bf2_login_por_base.mjs`: compila a API
  numa pasta temporária, sobe com a base apontando para uma porta morta e forja tokens com a
  chave de teste.

**Interfaces:**
- Produz:
  - `GET api/rentabilidade/opcoes` → `ApiResponse<OpcoesRentabilidadeDto>`;
  - `GET api/rentabilidade/busca/{dimensao}?q=` → `ApiResponse<IReadOnlyList<ItemDeBusca>>`;
  - `POST api/rentabilidade/apuracao` → `application/x-ndjson`.
- O controller leva `[Authorize(Policy = Politicas.Rentabilidade)]` e `[FiliaisDaSessao]`, e o
  `ApuracaoRentabilidadeDto` implementa `IPedidoComFiliais`.

- [ ] **Passo 1: escrever o teste que falha.** Asserções:
  - token sem `9815-rentabilidade` → 403;
  - token com a rotina, mas filial fora da sessão → 403 com a mensagem do `[FiliaisDaSessao]`;
  - pedido inválido (sem período) → fluxo com `inicio` e `falha` contendo "período";
  - a resposta da apuração tem `Content-Type: application/x-ndjson` e
    `Cache-Control` com `no-transform`;
  - **o `dc118` continua passando:** todo DTO com filiais declara `IPedidoComFiliais`.

- [ ] **Passo 2: rodar e ver falhar.**

- [ ] **Passo 3: implementar.** A escrita do fluxo é copiada do endpoint do lote no
  `DreGerencialController` (serialização com as mesmas `JsonSerializerOptions`, `FlushAsync`
  por pacote, cabeçalhos `no-transform` e `IHttpResponseBodyFeature.DisableBuffering`). O
  `/opcoes` devolve:
  - as filiais da sessão;
  - os 15 tipos de venda (rótulos do print R00c);
  - o catálogo de dimensões;
  - os acessos traduzidos em `{ veCusto, veDespesas, veEstoque, veCkt, filtrosTravados: { rca: "123" } }`;
  - os padrões da tela (spec §4).

- [ ] **Passo 4: rodar e ver passar.** Rodar também o `dc118` (`docs/plataforma/validacao/dc118_trava_da_9815_na_api.cs`).
  Depois, checkpoint.

---

## Etapa da homologação e da consulta enxuta (tarefas 14 a 18)

A versão fiel das tarefas 5 a 13 é a **referência**. Ela fica no código, e o golden test
continua a prová-la contra o monitor. A etapa abaixo produz uma consulta mais rápida e um
montador mais limpo, que só passam a valer depois de baterem com as exportações da 9815 em
todos os cenários. **Uma chave no appsettings volta à fiel sem deploy.** A tela não muda: o
contrato da API é o mesmo.

---

### Tarefa 14: homologar os números da versão fiel e medir o tempo dela

**Arquivos:**
- Criar: `validacao/rt14_numeros_contra_9815.mjs`
- Criar: `validacao/tempos/` (os TSVs de tempo que o script grava)

**Interfaces:**
- Consome: o `cenarios.json` e os `export.tsv` da tarefa 0, o `POST /api/rentabilidade/apuracao`
  da tarefa 13 e o `docs/rotinas/9815-dre-gerencial/validacao/_autenticar.mjs`.
- Produz: `rt14 [--rotulo <nome>] [--so R01,R22]`.
  - Sai com código 0 só quando todos os cenários batem.
  - Grava `validacao/tempos/<rotulo>.tsv`, com as colunas `cenario  segundos  linhas`. Os
    segundos vão do envio do pedido ao pacote `resultado`.

- [ ] **Passo 1: escrever o script.**
  - **Login:** usa `KPI_LOGIN` e `KPI_SENHA` do ambiente, sem imprimir, e `API_URL`, que por
    padrão é `http://localhost:5207`.
  - **Para cada cenário** de `cenarios.json` que tem `export.tsv`:
    - chama a apuração;
    - lê o fluxo até `resultado`;
    - casa as linhas pela chave do agrupamento, as colunas de código;
    - compara cada coluna numérica com a planilha, com **tolerância de meio centavo**,
      formatando com `toFixed(2)` e nunca `%s` (armadilha do awk na skill conferir-dre);
    - compara o rodapé.
  - **Saída:** imprime as linhas a mais, as a menos e as divergentes. No fim, um resumo
    `BATE`/`DIVERGE` por cenário e a tabela de tempos.

- [ ] **Passo 2: pedir ao Gabriel** para subir a API desta branch. **Não** subir nem derrubar
  os processos dele.

```powershell
$env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"; node docs/rotinas/9815-rentabilidade/validacao/rt14_numeros_contra_9815.mjs --rotulo fiel
```

  Esperado: `BATE` em R01–R16, R18–R42 e R44–R46, R55 e R58.
  - **A base é produção viva:** como as exportações são de meses fechados (novembro/2026), uma
    diferença é erro.
  - **A exceção é o R18** (dezembro aberto): ele se registra como esperado e não se força.
  - **Divergência que não for explicada não segue:** vira pendência em MEDICOES.md, e a etapa
    enxuta **não começa** enquanto houver uma.

- [ ] **Passo 3: abrir o `TEMPO_DE_RESPOSTA.md`** da rotina com uma tabela de três colunas,
  cenário a cenário:
  - **9815:** o `Elapsed time` da consulta principal e do %Desp, tirado do monitor;
  - **web fiel:** o `tempos/fiel.tsv`;
  - **web enxuta:** fica em branco até a tarefa 18.

  Depois, checkpoint.

---

### Tarefa 15: medir onde vai o tempo

**Arquivos:**
- Criar: `validacao/rt15_tempo_de_cada_bloco.sql`
- Modificar: `TEMPO_DE_RESPOSTA.md`

Não há código de produção nesta tarefa. O produto dela é a **decisão**, com números, de quais
das tarefas 16 e 17 valem o esforço.

- [ ] **Passo 1: escrever o script** no molde do `dc45_tempo_de_cada_bloco.sql` da DRE: um
  bloco PL/SQL com `DBMS_UTILITY.GET_TIME` antes e depois de cada consulta. Cada uma
  **soma todas as colunas** que produz, e não faz `COUNT(*)`, para o Oracle não eliminar joins
  e o plano medido ser o real. Mede, para o **R01** (uma filial, um mês, por RCA) e para o
  **R58** (8 filiais, três meses, por produto):

| # | Consulta | De onde vem |
|---|---|---|
| 1 | só o bloco de devolução | `consulta.sql`, o primeiro ramo do `union all` |
| 2 | só o bloco de faturamento | o segundo ramo |
| 3 | só o bloco de estoque (R58) | o terceiro ramo |
| 4 | o %Desp | `percentual.sql` |
| 5 | o bloco de faturamento **enxuto à mão**: só as colunas do agrupamento e as medidas, sem os joins externos cujas colunas não são usadas | escrito na tarefa, a partir do 2 |
| 6 | o 2 com `/*+ PARALLEL(4) */` | a mesma do 2 |

  O cabeçalho do script explica como rodar (`SET SERVEROUTPUT ON`), pede **duas passadas**
  (a segunda mostra o que o cache não resolve) e diz o que devolver: as duas saídas inteiras.

- [ ] **Passo 2: entregar ao Gabriel** num bloco ```bash e esperar o resultado. **Não
  conectar no Oracle.**

- [ ] **Passo 3: registrar** os tempos no `TEMPO_DE_RESPOSTA.md` e decidir, com os números:

| Se | Então |
|---|---|
| o %Desp (4) passa de 10% do total | a tarefa 16 roda o %Desp em paralelo com a principal |
| o paralelo (6) ganha mais de 30% sobre o 2 | a tarefa 16 liga o hint no bloco dominante |
| o enxuto (5) ganha mais de 20% sobre o 2 | a tarefa 17 segue |
| nenhum ganha | **parar e mostrar os números ao Gabriel** antes de seguir para a tela |

  Os limiares são o ponto de partida. Se o Gabriel preferir outro corte, ele vale, e entra no
  ledger como Ruling. Depois, checkpoint.

---

### Tarefa 16: ganhos que não mexem no resultado

**Arquivos:**
- Criar: `Application/Features/Rentabilidade/OpcoesDaRentabilidade.cs`
- Criar: `Application/Features/Rentabilidade/LbMenosDespesas.cs`
- Modificar: `MontadorRentabilidade.cs`, `RentabilidadeService.cs`, `RentabilidadeRepository.cs`,
  `RentabilidadeModule.cs`, `appsettings.json`
- Testar: `validacao/rt16_ganhos_sem_mudar_numero.cs`

**Interfaces:**
- Produz:

```csharp
/// <summary>Seção "Rentabilidade" do appsettings. Ver TEMPO_DE_RESPOSTA.md, "Como reverter".</summary>
public sealed class OpcoesDaRentabilidade
{
    public const string Secao = "Rentabilidade";
    /// <summary>"fiel" = o SQL da 9815 (referência); "enxuta" = a tarefa 17. Começa "fiel".</summary>
    public string Consulta { get; set; } = "fiel";
    /// <summary>%Desp em paralelo com a consulta principal; o %LB−%DE é calculado na API.</summary>
    public bool PercentualEmParalelo { get; set; } = false;
}

public sealed record OpcoesDaMontagem(decimal? PercentualNoSql, bool LbDeNaApi, string Hint);

// a sobrecarga da tarefa 5 continua valendo e equivale a
// Montar(pedido, acessos, new OpcoesDaMontagem(percentual, LbDeNaApi: false, Hint: ""))
public static ConsultaMontada Montar(PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, OpcoesDaMontagem opcoes);

public static class LbMenosDespesas
{
    /// <summary>A conta da 9815 (:15874-15877) fora do SQL: RL ≤ 0 → 0; senão PERC_LB − %Desp,
    /// com o %Desp arredondado como a 9815 o escreve no literal (tarefa 5).</summary>
    public static decimal Calcular(decimal receitaLiquida, decimal percLb, decimal percentualDespesas);
}
```

- O hint vem de `OpcoesDeParalelismo.HintPara(meses)` (seção `Oracle`, a mesma da DRE), e
  `meses` é o número de meses do período. O hint entra no SELECT do **bloco dominante** medido
  na tarefa 15.

- [ ] **Passo 1: escrever o teste que falha.**
  - **`LbMenosDespesas` contra o R55:** para as 5.508 linhas do `R55/export.tsv`, `Calcular(RL,
    %LB, 33,516)` é igual à coluna %LB−%DE da planilha (±0,0005). As linhas com RL ≤ 0 dão 0.
  - **A sobrecarga antiga não muda:** `Montar(..., 33.516m)` continua igual ao golden do R01.
  - **`LbDeNaApi: true`:** a coluna `LB_DE` não aparece no SQL, mas continua nas `Colunas`; o
    resto do SQL é igual ao golden do R01.
  - **Hint:**
    - com `GrauDeParalelismo = 1`, nenhum `PARALLEL` no SQL;
    - com 4 e o período de três meses do R58, exatamente **um** `/*+ PARALLEL(4) */`.
  - **Serviço com `PercentualEmParalelo`:**
    - com o repositório falso, %Desp e principal demoram 300 ms cada, e o `resultado` chega em
      **menos de 500 ms**;
    - as duas chamadas começam antes de qualquer uma terminar;
    - o `LB_DE` das linhas é o do `LbMenosDespesas`;
    - **se o %Desp falhar,** a apuração inteira vira `falha`, como na 9815, em que o %Desp vem
      antes e um erro nele impede a grade;
    - **cancelar** cancela as duas.

- [ ] **Passo 2: rodar e ver falhar.**

- [ ] **Passo 3: implementar.**
  - **Repositório:** cada consulta abre a própria conexão do pool, e as duas nunca dividem uma.
  - **Serviço:** usa `Task.WhenAll` e o batimento espera a tarefa combinada
    (`LoteDeDetalhe.Esperar`).
  - **`appsettings.json`:** a seção `"Rentabilidade": { "Consulta": "fiel", "PercentualEmParalelo": false }`.
    **Nada se liga ainda.** Ligar é a tarefa 18, depois da homologação.

- [ ] **Passo 4: rodar e ver passar.** Rodar também o `rt05`–`rt13`.

- [ ] **Passo 5: homologar com a chave ligada.** Pedir ao Gabriel para ligar, no
  `appsettings.Development.json` dele, `PercentualEmParalelo: true` e, se a tarefa 15 indicou,
  `Oracle:GrauDeParalelismo: 4`. Depois, reiniciar a API e rodar
  `rt14 --rotulo paralelo`.

  Esperado: `BATE` nos mesmos cenários da tarefa 14, e os tempos em `tempos/paralelo.tsv`.
  Depois, checkpoint.

---

### Tarefa 17: a consulta enxuta e o montador estruturado

**Arquivos:**
- Criar: `validacao/rt17a_chaves_unicas.sql` (a prova, que o Gabriel roda)
- Criar: `Application/Features/Rentabilidade/PecasDaConsulta.cs`, `MontadorEnxuto.cs`
- Modificar: `CatalogoDeDimensoes.cs` (cada dimensão declara as tabelas de que precisa)
- Testar: `validacao/rt17_consulta_enxuta.cs`

**Interfaces:**
- Produz:

```csharp
public enum Juncao { Interna, Externa }

/// <summary>Uma tabela de um ramo: o alias, o FROM, o predicado de junção e de quem ela depende.</summary>
public sealed record Peca(
    string Alias,                      // "GA"
    string From,                       // "PCSUPERV  GA"
    string Predicado,                  // "RCA.CODSUPERVISOR = GA.CODSUPERVISOR"
    Juncao Juncao,
    IReadOnlyList<string> DependeDe,   // ["RCA"]
    bool ChaveUnicaProvada);           // da rt17a; só Externa com true pode sair

/// <summary>Uma coluna projetada por um ramo, com as peças que ela usa.</summary>
public sealed record Projecao(string Coluna, string Expressao, IReadOnlyList<string> Usa);

public static class PecasDaConsulta
{
    public static IReadOnlyList<Peca> Do(Ramo ramo);
    public static IReadOnlyList<Projecao> ProjecoesDo(Ramo ramo);   // dimensões + medidas
}

public static class MontadorEnxuto
{
    public static ConsultaMontada Montar(PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, OpcoesDaMontagem opcoes);
}
```

**As regras da poda** são o coração da tarefa. Valem para todo ramo:

| Peça | Sai quando |
|---|---|
| **Junção interna** | **nunca**. Ela decide quais linhas entram (§10 nº 9, o cliente principal; o RCA 5227 do R13). Fica mesmo sem nenhuma coluna usada |
| **Junção externa** | nenhuma projeção usada, nenhum filtro e nenhuma outra peça mantida dependem dela, **e** a chave dela foi provada única na rt17a. Chave não provada fica |
| **Subconsulta `esp`** | nunca: é usada no filtro do cliente especial |
| **Projeção** | não é medida, nem coluna de agrupamento, nem usada por filtro. `DIASEM` só fica com o agrupamento Dia semana; `REF` e `ANO`, nunca nesta fatia (são da comparativa) |

  As **medidas** e as **fórmulas** saem do mesmo texto da versão fiel, sem nenhuma reescrita
  aritmética: os defeitos (CMV da devolução sem `vlfecp`, a seção 1601 na devolução) continuam
  lá.

- [ ] **Passo 1: escrever a prova das chaves únicas.** O `rt17a_chaves_unicas.sql` traz uma
  linha por junção externa dos ramos. Cada linha conta as chaves repetidas na tabela inteira:

```sql
SELECT 'PCPEDC.numped' AS chave, COUNT(*) AS repetidas FROM (SELECT numped FROM pcpedc GROUP BY numped HAVING COUNT(*) > 1)
UNION ALL
SELECT 'PCCATEGORIA.codcategoria', COUNT(*) FROM (SELECT codcategoria FROM pccategoria GROUP BY codcategoria HAVING COUNT(*) > 1)
-- … uma linha por junção externa: PCCARREG.numcar, PCEMPR.matricula, PCCOB.codcob,
-- PCPLPAG.codplpag, PCDISTRIB.coddistrib, PCGERENTE.codgerente, PCTABDEV.coddevol,
-- PCDEPTO.codepto, PCSECAO.codsec, PCSUBCATEGORIA(codsubcategoria, codcategoria),
-- PCFORNEC.codfornec, TAB_CATEGORIA_CLI.sigla — conferir a lista contra os (+) do R01/R02/R22
```

  Atenção ao `PCCATEGORIA`. No Winthor a categoria costuma ser única **por seção**, e a 9815
  junta só por `codcategoria`. Se houver repetição:
  - a junção **multiplica linhas** na fiel e na 9815 do mesmo jeito;
  - por isso **não pode sair** da enxuta, senão os números mudam;
  - registrar no LEVANTAMENTO §10 como defeito novo.

  Entregar ao Gabriel em bloco ```bash. O resultado vira o `ChaveUnicaProvada` de cada peça,
  com a data da prova num comentário.

- [ ] **Passo 2: escrever o teste que falha.** Para **cada** cenário do `cenarios.json`,
  comparar o SQL da enxuta com o da fiel (`MontadorRentabilidade`), com as mesmas opções:
  - **Nenhuma linha some do conjunto:** extrair dos dois lados os predicados de cada WHERE
    (dividir por `AND` no nível de cada ramo). Os da enxuta são **todos** os da fiel, menos os
    das junções externas podadas, e cada uma dessas tem `ChaveUnicaProvada`. Os filtros e as
    junções internas estão todos lá.
  - **O mesmo SELECT externo:** a parte até o primeiro `FROM (` é idêntica, com as mesmas
    colunas na mesma ordem, e as `Colunas` da `ConsultaMontada` são iguais.
  - **As mesmas medidas:** cada expressão de medida do agregador é idêntica.
  - **É de fato menor:** no R01, a enxuta tem menos peças no FROM do faturamento que a fiel. O
    teste imprime as contagens dos dois lados.

  Um cenário que falha imprime o predicado que faltou e o ramo.

- [ ] **Passo 3: rodar e ver falhar.** Esperado: erro de compilação.

- [ ] **Passo 4: implementar.**
  - **`PecasDaConsulta`:** transcrever as peças e as projeções dos três ramos e do estoque a
    partir dos textos de `BlocosDaRentabilidade`. Os textos não se duplicam à mão: as
    constantes de lá continuam sendo a fonte, e o teste do passo 2 é que prova que a
    transcrição bate.
  - **Dimensões:** cada uma ganha `IReadOnlyDictionary<Ramo, IReadOnlyList<string>> Usa`, os
    aliases de que precisa em cada ramo.
  - **`MontadorEnxuto`:**
    1. resolve as peças necessárias (as internas, mais o fecho das dependências das projeções e
       dos filtros usados);
    2. monta cada ramo em ordem estável (a da fiel);
    3. reaproveita o SELECT externo, o médio e o agregador da fiel.

  O código deve ser lido como regra, não como texto: um ramo é uma lista de peças, uma dimensão
  declara o que usa, e o SQL sai disso.

- [ ] **Passo 5: rodar e ver passar.** Rodar também o `rt05`–`rt16`, porque a fiel não pode
  ter mudado.

- [ ] **Passo 6: homologar a enxuta.** Pedir ao Gabriel para pôr
  `"Rentabilidade": { "Consulta": "enxuta" }` no `appsettings.Development.json` dele, mantendo
  o `PercentualEmParalelo` da tarefa 16, e reiniciar a API. Depois, rodar
  `rt14 --rotulo enxuta`.

  Esperado: `BATE` em todos os cenários da tarefa 14. **Uma divergência aqui é defeito da
  enxuta, nunca da 9815:** a fiel já bateu. Achar a peça podada que muda o número, corrigir a
  regra da poda e acrescentar ao teste do passo 2 o caso que deixou passar. Depois,
  checkpoint.

---

### Tarefa 18: ligar e registrar

**Arquivos:**
- Modificar: `appsettings.json` (`Consulta: "enxuta"` e `PercentualEmParalelo: true`, só se
  as tarefas 16 e 17 homologaram)
- Modificar: `TEMPO_DE_RESPOSTA.md`, `docs/plataforma/PARALELISMO.md` (se o hint foi ligado
  aqui)

- [ ] **Passo 1: completar a tabela** do `TEMPO_DE_RESPOSTA.md` com os tempos de
  `tempos/paralelo.tsv` e `tempos/enxuta.tsv`: o antes e depois de cada cenário, com o ganho em
  segundos e em %. Acrescentar duas seções:
  - **"Como reverter":** `Consulta: "fiel"`, `PercentualEmParalelo: false` e
    `Oracle:GrauDeParalelismo: 1`, cada um com o que volta a acontecer;
  - **"O que a poda tira":** a lista das junções externas podadas, com a data da prova
    (rt17a).

- [ ] **Passo 2: ligar no `appsettings.json`** só o que homologou. O que não homologou fica
  desligado e é registrado no documento com o motivo.

- [ ] **Passo 3: rodar `rt14 --rotulo final`** com o appsettings commitável, sem as
  substituições do Development. Esperado: `BATE`. Depois, checkpoint.

## Etapa da tela (tarefas 19 a 23)

---

### Tarefa 19: front — tipos, fluxo e hook

**Arquivos:**
- Modificar: `client-new-kpi/lib/loteDeDetalhe.ts`
  (`lerNdjson<T = PacoteDoLote>(corpo, silencioMaximoMs): AsyncGenerator<T>`)
- Criar: `client-new-kpi/types/rentabilidade.ts`, `lib/rentabilidade/fluxo.ts`,
  `lib/rentabilidade/pedido.ts`, `hooks/useRentabilidade.ts`
- Testar: `validacao/rt19_pedido_e_fluxo.mjs`

**Interfaces:**
- Produz:
  - Em `types/rentabilidade.ts`: espelhos dos DTOs (`ApuracaoRentabilidade`,
    `ResultadoRentabilidade { colunas; linhas: (string|number|null)[][]; rodape; percentualDespesas; estoqueApuradoEm; filtroAplicado; base }`,
    `OpcoesRentabilidade`, `PacoteDaApuracao`).
  - Em `pedido.ts`: `pedidoPadrao(opcoes)`, `pedidoPesado(pedido): string | null` (o texto do
    aviso, ou `null`).
  - Em `fluxo.ts`: `apurar(pedido, signal): AsyncGenerator<PacoteDaApuracao>`.
  - Em `useRentabilidade.ts`:
    - `useOpcoesRentabilidade()` e `useBuscaRentabilidade(dimensao, termo)`, com React Query;
    - `useApuracaoRentabilidade()` → `{ apurar, cancelar, estado: "parado"|"apurando"|"pronto"|"falhou", segundos, resultado, anterior, erro }`.

- [ ] **Passo 1: escrever o teste que falha.**
  - `pedidoPadrao` dá os padrões da spec §4.
  - `pedidoPesado`:
    - duas filiais em 01/09–30/11 → aviso;
    - uma filial em novembro → `null`;
    - agrupamento por `nf` → aviso.
  - `lerNdjson` com um `ReadableStream` de três pacotes sai na ordem, também quando um pacote
    vem partido em dois chunks.

- [ ] **Passo 2: rodar e ver falhar.**

  Comando: `node --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt19_pedido_e_fluxo.mjs`

- [ ] **Passo 3: implementar.**
  - **`lerNdjson` genérico:** só o parâmetro de tipo muda, e os chamadores do lote continuam
    compilando sem alteração.
  - **`apurar`** usa o mesmo `apiClient` do lote (POST com `signal`).
  - **No hook:**
    - `cancelar()` chama `abort()` e volta o estado para `"pronto"`, se havia resultado
      anterior, ou para `"parado"` (**Foco da revisão nº 3**);
    - `anterior` guarda o último resultado enquanto apura;
    - `segundos` conta a partir do `inicio`.

- [ ] **Passo 4: rodar e ver passar.** Depois, `npx tsc --noEmit` e o
  `node … dc106_fluxo_do_lote.mjs` da DRE, que não pode quebrar. Por fim, checkpoint.

---

### Tarefa 20: front — página e painel de filtros

**Arquivos:**
- Criar: `client-new-kpi/app/rentabilidade/layout.tsx` (igual ao de `dre-gerencial`),
  `page.tsx`, `PainelDeFiltros.tsx`, `AvisoDeApuracao.tsx`
- Criar: `client-new-kpi/lib/rentabilidade/resumo.ts`
- Testar: `validacao/rt20_resumo.mjs` e a verificação no navegador

**Interfaces:**
- Produz: `resumo(filtroAplicado, opcoes, percentualDespesas, estoqueApuradoEm): string`. Por
  exemplo: `"Filial 7 · 01/11 a 30/11/2026 · Faturamento · por RCA · %Despesas 33,516 · estoque de 30/11/2026"`.

- [ ] **Passo 1: escrever o teste do `resumo`, que falha.** Casos:
  - o R01;
  - várias filiais, que sai "3 filiais";
  - sem %Desp (sem o acesso 17), em que o trecho some;
  - sem estoque, em que o trecho some.

- [ ] **Passo 2: rodar e ver falhar.** Depois, **implementar** o `resumo` e ver passar.

- [ ] **Passo 3: montar a página (spec §6.1, §6.2).**
  - **Painel com três blocos:**
    - Opções;
    - Filiais;
    - Agrupar por, em grupos com título (Cliente, Produto, Geografia, Equipe, Documento,
      Fiscal), na ordem do catálogo.
  - **Subopções** só aparecem com o pai marcado.
  - **Acessos:**
    - o FCont só aparece com `veCusto`, e o CKT com `veCkt`;
    - um filtro travado vem preenchido e `disabled`, com um `title` que dá a razão.
  - **Situação da venda** só fica habilitada em VENDA.
  - **Botões Apurar, Limpar filtros e Exportar:**
    - com `pedidoPesado`, o Apurar pede confirmação num diálogo próprio, não no `confirm()`;
    - o Limpar volta aos padrões;
    - o Exportar só se habilita com resultado.
  - **Ao apurar,** o painel recolhe para o `resumo`, e um clique o reabre.
  - **Durante a apuração,** `AvisoDeApuracao` mostra os segundos e o **Cancelar**, e a grade
    anterior fica com `opacity` reduzida e `aria-busy`.
  - **Cores** só pelos tokens do `globals.css`. As regras de tela estreita vão **no fim** do
    arquivo (PADROES_DE_TELA §2).

- [ ] **Passo 4: verificar no navegador** (preview do front), com a API do Gabriel. Pedir a
  ele o login na tela; **não digitar a senha**. Conferir:
  - painel aberto e recolhido;
  - subopções;
  - Cancelar no meio de uma apuração longa (R58), com a tela voltando ao estado anterior;
  - os dois temas e a leitura ampliada.

  Sem erros no console. Depois, checkpoint.

---

### Tarefa 21: front — grade virtual, formato, ordenação e rodapé

**Arquivos:**
- Criar: `lib/rentabilidade/formato.ts`, `lib/rentabilidade/ordenacao.ts`,
  `lib/rentabilidade/janela.ts`, `app/rentabilidade/GradeVirtual.tsx`
- Testar: `validacao/rt21_grade.mjs`

**Interfaces:**
- Produz:
  - `formatar(valor: number|string|null, coluna: Coluna): string`. Usa `pt-BR`, as `casas`
    da coluna, negativos entre parênteses e `null` como `""`.
  - `ordenar(linhas, indice, direcao): linhas`. É estável, com `null` no fim e números
    comparados como número. Não altera a entrada.
  - `janela(scrollTop, alturaVisivel, alturaLinha, total, folga = 10): { inicio, fim }`.

- [ ] **Passo 1: escrever o teste que falha.**
  - `formatar`:
    - `-1234.5` com 2 casas → `"(1.234,50)"`;
    - `1109.508` com 3 → `"1.109,508"`;
    - `25.4182` com 0 → `"25"`;
    - `null` → `""`.
  - `ordenar` mantém a ordem dos empates e põe `null` no fim nas duas direções.
  - `janela`:
    - `(0, 600, 24, 7289)` → `{ inicio: 0, fim: 35 }`;
    - `(24*7000, 600, 24, 7289)` → `{ inicio: 6990, fim: 7035 }`;
    - `total = 0` → `{ inicio: 0, fim: 0 }`.

- [ ] **Passo 2: rodar e ver falhar.** Depois, **implementar** e ver passar.

- [ ] **Passo 3: montar a `GradeVirtual`** (spec §6.3).
  - **Rolagem:** um contêiner com `overflow: auto`, um espaçador com altura
    `total × alturaLinha` e só as linhas de `janela()` posicionadas com `transform`.
  - **Cabeçalho e rodapé** com `position: sticky`; as colunas de agrupamento com
    `position: sticky; left`.
  - **Números** com `tabular-nums`.
  - **Rank** = índice na ordem atual + 1.
  - **Ordenação:** o clique no cabeçalho alterna a direção, começando pela RL decrescente.
  - **Largura das colunas:** pela maior entre o rótulo e o rodapé formatado. No R58 o total de
    15.113.796,59 tem de caber.

- [ ] **Passo 4: verificar no navegador com o R58** (7.289 linhas):
  - a rolagem não trava;
  - o rodapé aparece inteiro;
  - medir com `javascript_tool` que o DOM tem menos de 100 linhas `<tr>` no corpo.

  Depois, checkpoint.

---

### Tarefa 22: front — gráfico

**Arquivos:**
- Criar: `lib/rentabilidade/grafico.ts`, `app/rentabilidade/GraficoDeColunas.tsx`
- Testar: `validacao/rt22_grafico.mjs`

**Interfaces:**
- Produz:
  `barras(resultado, limite): { rotulo: string; valor: number }[] | null`. Devolve `null` com
  dois ou mais agrupamentos (`:16521-16529`). Pega os N primeiros pela RL decrescente e rotula
  pela descrição da dimensão.

- [ ] **Passo 1: escrever o teste que falha.**
  - um agrupamento com 275 linhas e limite 10 → 10 barras em ordem decrescente;
  - dois agrupamentos → `null`;
  - zero linhas → `[]`.

- [ ] **Passo 2: rodar e ver falhar.** Depois, **implementar** e ver passar.

- [ ] **Passo 3: montar o `GraficoDeColunas`.**
  - SVG próprio, num painel recolhível abaixo da grade.
  - Eixo e grade horizontal suaves, com valores em `pt-BR` abreviados (mil, mi).
  - `fill` e `stroke` só com `var(--…)`, para os dois temas.
  - `<title>` em cada barra, com o valor completo.

- [ ] **Passo 4: verificar** nos dois temas, e com dois agrupamentos o painel some. Depois,
  checkpoint.

---

### Tarefa 23: front — exportação `.xlsx`

**Arquivos:**
- Criar: `lib/rentabilidade/exportar.ts`
- Testar: `validacao/rt23_exportacao.mjs`, que gera a planilha e a relê com o próprio ExcelJS

**Interfaces:**
- Produz:
  - `gerarPlanilha(resultado, colunasVisiveis, emitidoEm: Date): Promise<ArrayBuffer>`;
  - `nomeDoArquivo(resultado): string`, no formato
    `rentabilidade_<agrupamento>_<aaaammdd>-<aaaammdd>.xlsx`.

- [ ] **Passo 1: escrever o teste que falha.** Com um resultado de 3 linhas, a planilha relida
  deve ter:
  - o cabeçalho com base, filiais, período, tipo, agrupamentos, filtros, %Despesas e emissão;
  - uma linha de títulos;
  - as 3 linhas, com números como **número** (não texto) e o `numFmt` com as casas da coluna;
  - o rodapé na última linha, em negrito.

  E `nomeDoArquivo` do R01 = `rentabilidade_rca_20261101-20261130.xlsx`.

- [ ] **Passo 2: rodar e ver falhar.** Depois, **implementar**, reutilizando o que servir de
  `lib/excel.ts` da DRE, e ver passar.

- [ ] **Passo 3: ligar o botão Exportar** e verificar o download no navegador. Depois,
  checkpoint.

---

### Tarefa 24: documentação e entrega

**Arquivos:**
- Modificar:
  - `ESPECIFICACAO.md`: as decisões do topo deste plano e a etapa enxuta;
  - `DIVERGENCIAS.md`: as recusas da §3.6, como diferença de forma;
  - `README.md`: o estado da rotina;
  - `docs/plataforma/BIFURCACAO_DE_BASES.md`: as regras do estoque, marcadas como "ligadas".

- [ ] **Passo 1: atualizar os documentos.**
  - **ESPECIFICACAO:**
    - §3.2: "sem bind: valores validados e formatados pelo servidor";
    - §3: uma subseção "Versão fiel e versão enxuta", que diz:
      - a fiel é a referência, provada contra o monitor;
      - a enxuta é a que roda, provada contra a fiel pela regra da poda e contra as
        exportações pelos números;
      - a chave `Rentabilidade:Consulta`;
    - §5: claim `rotina` = `9815-rentabilidade`;
    - o estado no topo.
  - **DIVERGENCIAS:** um item novo, "Pedidos que a 9815 não apura são recusados antes de
    consultar", com o R43 e o §10 nº 3 como medida.
  - **README:** "Especificação ✅ · Implementação da fatia 1 ✅ (homologada em <data>) ·
    [TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md)".

- [ ] **Passo 2: checkpoint final.**
  - `git log --oneline HEAD..main` vazio;
  - todos os `rt*` passando;
  - `rt14 --rotulo entrega` com `BATE`;
  - `npx tsc --noEmit` e `npm run lint` limpos;
  - `dotnet build` sem avisos novos.

  Relatar ao Gabriel o que está no working tree e os tempos antes e depois, para ele revisar e
  pedir o commit.
