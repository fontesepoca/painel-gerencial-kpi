# Rentabilidade — comparativo de períodos · Plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development
> (recomendada) ou superpowers:executing-plans, tarefa a tarefa. Os passos usam caixas
> (`- [ ]`) para acompanhar.
>
> **Para quem revisa:** a leitura é até a [Ordem das tarefas](#ordem-das-tarefas). Dali em diante é o
> código, inteiro, para quem executa.

**Objetivo:** comparar dois períodos na tela da Rentabilidade, lado a lado e com a variação, na grade,
no gráfico e no Excel. Cada período sai igual, célula a célula, à apuração linear dele.

**Arquitetura:** a API roda a consulta da linear **duas vezes, uma por período**, e junta as linhas pela
chave de agrupamento. Nenhum SQL novo. No front, o resultado vira uma **tabela de colunas planas** (cada
métrica dá três: principal, comparado e variação), e por isso a grade virtual, a ordenação, as larguras e
o Excel continuam os mesmos: só o cabeçalho ganha um andar. O filtro, que liga o modo, é a penúltima
tarefa: até ela, quem usa a tela não vê diferença nenhuma.

**Stack:** .NET 10 + Dapper + ODP.NET; Next.js 16 + React Query 5 + ExcelJS. **Nenhuma dependência
nova.**

**Spec:** [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md), aprovada em 23/12/2026. Ela é a
autoridade, e este plano argumenta a partir dela.

## De onde vem o código

O código abaixo já foi escrito, compilado e testado numa **cópia descartável** do repositório, fora do
projeto, tarefa a tarefa. Cada fronteira passou nos testes, no `tsc` e no `eslint`, e a tela foi conferida
no navegador com os números do R51 servidos por uma API de mentira. **O projeto não tem nada dele.**

O que ainda não foi provado, porque precisa do banco: o ganho de tempo das duas consultas juntas (`rt24`)
e os números reais (`rt27`). Um fato já medido, com os arquivos que temos: a banda de novembro da
comparativa da 9815 (R51) é igual à linear homologada (R01) em 14 métricas, nos 275 RCAs. As quatro que
diferem são as da [DIVERGENCIAS nº 5](DIVERGENCIAS.md#5-comparativa-com-as-mesmas-contas-da-linear).

## Restrições globais

- **Nunca conectar no Oracle.** `rt24` e `rt27` falam com a API real, e quem os roda é o Gabriel.
- **Nunca digitar nem repetir a senha do Winthor.** Os scripts leem `KPI_LOGIN` e `KPI_SENHA` do
  ambiente e não os imprimem.
- **Commit só com pedido do Gabriel.** Cada tarefa termina num **checkpoint**: `git status --short` e o
  resultado da validação. Se ele autorizar commits locais no início, o checkpoint vira um commit com a
  mensagem que está nele e o rodapé `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Push, só
  quando ele pedir.
- **Onde:** a pasta `Projeto Novo KPI - comparativo`, branch `feat/rentabilidade-comparativo`. A pasta
  principal é a do Gabriel, com a API (5207) e o front (3000) dele rodando: **não editar nada nela e não
  parar esses processos**.
- **Antes da tarefa 1 e antes de entregar:** `git fetch origin` e `git log --oneline HEAD..origin/main`,
  que tem de vir vazio.
- **Nenhuma biblioteca nova**, nem no back nem no front.
- **Regra de base é configuração**, nunca `if` no código. O comparativo não cria nenhuma.
- **Os números são os da 9815**, salvo o que está no [DIVERGENCIAS.md](DIVERGENCIAS.md).
- **Toda tela fica dentro do `AppShell`**, e as cores vêm dos tokens do `globals.css`, nos dois temas.
- **Testes** seguem o padrão do projeto: programas de arquivo único `.cs` e scripts `.mjs`, em
  `docs/rotinas/9815-rentabilidade/validacao/`, com o prefixo `rt`. Todos os comandos rodam **da raiz do
  repositório**, no Git Bash. Os `.cs` levam `--no-cache` e `-p:BaseOutputPath="$TEMP/<nome>/"`.
- **Dois `.cs` ao mesmo tempo logo depois de mudar a API** disputam a pasta `obj` e um deles pode falhar
  com `CS2012`. Rode o primeiro sozinho; se um falhar assim, repita-o sozinho.
- **O `rt21`, o `rt22` e o `rt23` leem `referencia-oficial/R01/export.tsv` e `R58/export.tsv`**, que são gerados e
  ficam fora do git. A pasta do comparativo já os tem. Num clone novo, copie-os da pasta principal: o `rt00`
  também os gera, mas reescreve os `consulta.sql` com outro fim de linha, e o `git status` passa a mostrar
  dezenas de arquivos mudados sem mudança nenhuma.
- **Não rodar `next build` nem o prettier** em arquivo inteiro.

## Como aplicar os blocos

Todo código deste plano está num bloco depois de uma linha **Criar** ou **Modificar** com o caminho do
arquivo. *Criar* traz o arquivo inteiro; *Modificar* traz os trechos em formato `diff`. Para não redigitar
(e não errar), salve o programa abaixo como `aplicar.mjs` na pasta de trabalho do plano (a que o
`sdd-workspace` imprime, fora do git) e aplique um passo por vez, da raiz do repositório:

```bash
node .superpowers/sdd/PLANO_COMPARATIVO/aplicar.mjs docs/rotinas/9815-rentabilidade/PLANO_COMPARATIVO.md 2 1
```

O exemplo aplica a tarefa 2, passo 1. Ele para com erro se um arquivo a criar já existir ou se um trecho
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
sed 's/^### Tarefa /### Task /' docs/rotinas/9815-rentabilidade/PLANO_COMPARATIVO.md > .superpowers/sdd/PLANO_COMPARATIVO/PLANO_COMPARATIVO.md
```

## Decisões deste plano sobre a spec

O que a spec não fixou, ou fixou de um jeito que o código precisou completar:

1. **O `rt24` não segura as outras tarefas.** A spec pede a medição antes da implementação, para decidir
   a chave `PeriodosEmParalelo`. Como ela nasce desligada, o Gabriel roda o script (tarefa 1) quando
   puder, e o resultado só decide se ela é ligada depois.
2. **A origem do segundo período fica só na tela.** O pedido em memória guarda uma `regra`
   (`"mes-anterior"`, `"anterior"`, `"ano-anterior"` ou `"fixo"`), que diz se ele acompanha o primeiro. À
   API vão só as duas datas.
3. **"Mês anterior" é também a sugestão.** Quando o período principal passa de um mês, vale o "Período
   anterior"; se ele volta a caber num mês, vale de novo o "Mês anterior".
4. **A unidade da variação fica no cabeçalho** ("Var. %" ou "Var. p.p."), e a célula traz só o número com
   sinal: `+14,1`, `-14,0`. Repetir "%" em 286 linhas alarga a coluna e não informa.
5. **Zero contra zero** é "—" nas colunas de valor e `0,0` nas de percentual: é a regra da §5.3 aplicada ao
   caso que ela não cita.
6. **A tela reordena as linhas pela Receita Líq. do principal.** A API manda primeiro as linhas do
   principal e depois as que só existem no comparado; um RCA só com devolução no principal ficaria acima
   dos zeros delas.
7. **Métrica marcada que não existe na apuração da vez continua guardada.** O estoque só sai em alguns
   agrupamentos: marcado por Produto, ele não some da escolha porque a pessoa mexeu noutra coluna por RCA.
8. **O botão Colunas leva o balão azul** com quantas métricas estão fora do padrão, como os botões
   Exibição (DRE) e Opções.
9. **%Despesas e estoque saem num fato só na barra:** "33,516 vs 31,200". Um lado sem valor é "—".
10. **Um atalho fixo igual ao período principal continua na lista**, e o Apurar explica que os dois são
    iguais. A spec só esconde o que repete outro atalho.
11. **Data, Pedido e NF só ficam desabilitados desmarcados.** Um deles já marcado continua clicável, para
    poder ser desmarcado.
12. **No Excel, a linha "Ordem:" sai mesmo com a Receita Líq. desmarcada**, porque a ordem das linhas ainda
    é a dela.
13. **Os pisos de altura da grade e do gráfico sobem na comparação.** O segundo andar do cabeçalho e a
    legenda ocupam espaço: sem isso sobrava uma linha à vista em 1366 × 768 com a leitura ampliada.
14. **Abaixo de 1024 px o menu Colunas abre no canto de baixo da tela.** Ali a barra quebra em linhas, e
    preso ao botão ele abria para fora.
15. **`resumo()` e `fatosDoResumo()` não mudam.** Nenhuma tela os usa hoje.
16. **Mais arquivos de teste do que a spec lista:** o `rt26` virou dois (o segundo período e a tabela), e o
    `rt27` ganhou um autoteste, que prova sem banco que a comparação pega uma diferença.

## Foco da revisão

Cinco situações que a spec não cita e que mais provavelmente pegariam quem usa a tela. Cada uma tem um
teste na tarefa dona do código:

1. **Um dos períodos sem venda nenhuma** (filial nova, ou datas de antes do sistema): saem as linhas do
   outro, com zero e "—", sem falha. Testes: `rt25` D, na tarefa 2, e `rt26b`, na tarefa 5.
2. **O ano digitado tecla a tecla no período principal** (o campo passa por 0002, 0020 e 0202): o segundo
   período acompanha sem data inválida nem 1902, e acerta no fim. Teste: `rt26`, na tarefa 4.
3. **Estoque marcado numa apuração por Produto, seguida de outra por RCA:** a escolha não se perde. Teste:
   `rt26b`, na tarefa 5.
4. **Grade ordenada pela variação quando a pessoa volta ao período único:** vale a ordem inicial, sem
   coluna fantasma. Teste: `rt26b`, na tarefa 5.
5. **Clique no botão Colunas antes de as preferências chegarem do banco:** o clique vence e é gravado.
   Teste: `rt26b`, na tarefa 5.

## Mapa de arquivos

**API**

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `api-new-kpi/Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs` | 2 | `comparacao` no pedido e no resultado |
| `api-new-kpi/Application/Features/Rentabilidade/CatalogoDeDimensoes.cs` | 2 | as três dimensões que não agrupam na comparação |
| `api-new-kpi/Application/Features/Rentabilidade/PedidoRentabilidade.cs` | 2 | as recusas e o pedido de um período só |
| `api-new-kpi/Application/Common/AoMesmoTempo.cs` **(novo)** | 2 | duas consultas juntas; a que falha cancela a outra. Saiu do serviço |
| `api-new-kpi/Application/Features/Rentabilidade/JuncaoDosPeriodos.cs` **(novo)** | 2 | as linhas dos dois períodos lado a lado, pela chave de agrupamento |
| `api-new-kpi/Application/Features/Rentabilidade/OpcoesDaRentabilidade.cs` | 2 | a chave `PeriodosEmParalelo` |
| `api-new-kpi/Application/Features/Rentabilidade/RentabilidadeService.cs` | 2 | a apuração de um período, rodada uma ou duas vezes, e a junção |
| `api-new-kpi/appsettings.json` | 2 | a chave, desligada |
| `docker-compose.yml` | 2 | a variável da chave |
| `.env.docker.example` | 2 | a variável da chave, com a explicação |
| `api-new-kpi/Application/Features/Preferencias/PreferenciasService.cs` | 3 | `rentabilidade` na lista de telas |

**Front**

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `client-new-kpi/types/rentabilidade.ts` | 4 | o espelho dos campos novos da API |
| `client-new-kpi/lib/periodoComparado.ts` **(novo)** | 4 | as regras de data: relativos, sugestão, atalhos e aviso de durações |
| `client-new-kpi/lib/rentabilidade/pedidoComparado.ts` **(novo)** | 4 | o segundo período dentro do pedido, e as recusas |
| `client-new-kpi/lib/rentabilidade/pedido.ts` | 4 | o padrão e o aviso de pedido pesado |
| `client-new-kpi/lib/rentabilidade/painel.ts` | 4 | o que impede apurar, o que vai à API e o que conta como filtro mudado |
| `client-new-kpi/lib/rentabilidade/resumo.ts` | 5 | o nome curto do período |
| `client-new-kpi/lib/rentabilidade/formato.ts` | 5 | o texto da variação e os fatos da barra |
| `client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts` **(novo)** | 5 | a tabela de colunas planas, a variação e a escolha das métricas |
| `client-new-kpi/lib/rentabilidade/colunasDoComparativo.ts` **(novo)** | 5 | a escolha lembrada: leitura defensiva e loja |
| `client-new-kpi/hooks/useColunasDoComparativo.ts` **(novo)** | 6 | a loja ligada à rede |
| `client-new-kpi/app/rentabilidade/MenuDeColunas.tsx` **(novo)** | 6 | o botão Colunas |
| `client-new-kpi/app/rentabilidade/GradeVirtual.tsx` | 6 | o cabeçalho em dois andares; recebe a tabela |
| `client-new-kpi/app/rentabilidade/page.tsx` | 6, 7, 8 | liga a tabela, as colunas, o Excel e a recusa com o nome da dimensão |
| `client-new-kpi/app/globals.css` | 6, 7 | as divisórias dos grupos, a cor do comparado e os pisos de altura |
| `client-new-kpi/lib/rentabilidade/grafico.ts` | 7 | a barra com o valor do comparado |
| `client-new-kpi/app/rentabilidade/GraficoDeColunas.tsx` | 7 | duas colunas por item, com legenda |
| `client-new-kpi/lib/rentabilidade/exportar.ts` | 7 | a planilha a partir da tabela, com os dois períodos |
| `client-new-kpi/lib/rentabilidade/periodo.ts` | 8 | "Comparar períodos" sem o "em breve" |
| `client-new-kpi/components/ui/MenusDoPeriodo.tsx` | 8 | o atalho informa o seu `id` (compartilhado com a DRE) |
| `client-new-kpi/app/rentabilidade/FiltrosRentabilidade.tsx` | 8 | a segunda linha de datas |
| `client-new-kpi/app/rentabilidade/ModaisDeFiltros.tsx` | 8 | Data, Pedido e NF desabilitados, com a razão |

**Testes e scripts**

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `docs/rotinas/9815-rentabilidade/validacao/_apurar.mjs` **(novo)** | 1 | login e apuração para os scripts com banco |
| `docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs` **(novo)** | 1 | **com banco:** sequência contra as duas juntas |
| `docs/rotinas/9815-rentabilidade/validacao/rt25_comparativo.cs` **(novo)** | 2 | a API inteira, com repositório falso |
| `docs/plataforma/validacao/pr2_preferencias_na_api.cs` | 3 | os casos da tela nova |
| `docs/rotinas/9815-rentabilidade/validacao/rt19_pedido_e_fluxo.mjs` | 4 | o padrão e o pedido pesado |
| `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs` | 4, 5, 8 | recusas, envio, filtros mudados, nomes, fatos e o menu |
| `docs/rotinas/9815-rentabilidade/validacao/rt26_periodo_comparado.mjs` **(novo)** | 4 | o segundo período |
| `docs/rotinas/9815-rentabilidade/validacao/rt26b_tabela_da_comparacao.mjs` **(novo)** | 5 | a tabela, a variação e a escolha das colunas |
| `docs/rotinas/9815-rentabilidade/validacao/rt21_grade.mjs` | 5 | o texto da variação |
| `docs/rotinas/9815-rentabilidade/validacao/rt22_grafico.mjs` | 7 | as barras com os dois períodos |
| `docs/rotinas/9815-rentabilidade/validacao/rt23_exportacao.mjs` | 7 | a planilha de dois períodos |
| `docs/rotinas/9815-rentabilidade/validacao/_rt27_comparar.mjs` **(novo)** | 9 | a comparação do `rt27`, sem API |
| `docs/rotinas/9815-rentabilidade/validacao/rt27_autoteste.mjs` **(novo)** | 9 | prova que a comparação pega cada diferença |
| `docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs` **(novo)** | 9 | **com banco:** contra a linear, o R51 e o R53 |

**Documentação**

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `docs/plataforma/PARALELISMO.md` | 2 | a terceira chave |
| `docs/plataforma/DEPLOY_DOCKER.md` | 2 | a variável |
| `docs/plataforma/PREFERENCIAS.md` | 3, 6 | a seção `comparativo` e a tela da Rentabilidade |
| `docs/rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md` | 2 | como reverter a chave |
| `docs/rotinas/9815-rentabilidade/ESPECIFICACAO.md` | 8 | a fatia 1 deixa de dizer "em breve" |
| `docs/rotinas/9815-rentabilidade/DIVERGENCIAS.md` | 9 | a nº 8 |
| `docs/rotinas/9815-rentabilidade/ESPECIFICACAO_COMPARATIVO.md` | 9 | o estado |
| `docs/rotinas/9815-rentabilidade/README.md` | 9 | o estado da rotina |

## Ordem das tarefas

| Tarefa | O que entrega | Depende de |
|---|---|---|
| 1 | o `rt24`, que mede se vale rodar as duas consultas juntas | — (o Gabriel roda quando puder) |
| 2 | a API apura e junta os dois períodos | — |
| 3 | a API guarda as colunas escolhidas | — |
| 4 | o pedido com dois períodos no front: regras, atalhos e recusas | 2 (o teste confere as dimensões com a API) |
| 5 | a tabela da comparação: variação, colunas planas e a escolha delas | 4 |
| 6 | a grade em dois andares e o botão Colunas | 3 e 5 |
| 7 | o gráfico e o Excel com os dois períodos | 5 e 6 |
| 8 | o filtro: "Comparar períodos" deixa de ser "em breve" | 4, 6 e 7 |
| 9 | o `rt27`, a documentação e a conferência na tela | todas |

---

### Tarefa 1: medir a sequência contra as duas juntas (`rt24`)

Mede, com a API de hoje, o que a chave `PeriodosEmParalelo` ganharia (spec §4.4). Não toca em código do
produto.

**Arquivos:**
- Criar: `docs/rotinas/9815-rentabilidade/validacao/_apurar.mjs`
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs`

**Interfaces:**
- Produz (`_apurar.mjs`, usado também pelo `rt27` da tarefa 9):
  - `entrar(): Promise<void>` — login uma vez; sem credencial ou sem API, mensagem curta e saída 2.
  - `apurar(corpo): Promise<{ resultado, segundos }>` — a apuração em fluxo, com o tempo até o resultado.
  - `PEDIDO_BASE` — o pedido do R01 sem as datas. `s1(n)` — um número com uma casa e vírgula.

- [ ] **Passo 1: criar o apoio que fala com a API.** A chamada vai em `node:http` porque o `fetch` do Node
  desiste sozinho em 300 s.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/_apurar.mjs`:

```js
/**
 * O login e a chamada da apuração para os scripts que falam com a API real (rt24 e rt27).
 *
 * A credencial vem de KPI_LOGIN e KPI_SENHA, nunca de argumento, e nunca é impressa. A chamada vai em `node:http`: o `fetch` do
 * Node desiste sozinho em 300 s. O tempo é o do envio do POST ao pacote `resultado`.
 */
import http from "node:http";

const API = (process.env.API_URL ?? process.env.API ?? "http://localhost:5207").replace(/\/+$/, "");
const LIMITE_MS = 20 * 60 * 1000;

/** Entra uma vez, já: credencial faltando, login recusado ou API fora do ar saem como mensagem curta. */
export async function entrar() {
  if (!process.env.KPI_LOGIN || !process.env.KPI_SENHA) {
    console.error('Faltam KPI_LOGIN e KPI_SENHA no ambiente:\n  $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"');
    process.exit(2);
  }
  process.env.API = API; // é a variável que o _autenticar.mjs lê
  await import("../../9815-dre-gerencial/validacao/_autenticar.mjs");
  try {
    await globalThis.__kpiObterToken();
  } catch (e) {
    console.error(`Login falhou em ${API}: ${e.message}${e.cause?.code ? ` (${e.cause.code})` : ""}`);
    process.exit(2);
  }
}

/**
 * Apura e devolve `{ resultado, segundos }`. Recusa, falha, conexão caída ou 20 minutos sem resultado viram exceção com a razão.
 * Se a sessão venceu no meio da rodada, entra de novo uma vez.
 */
export async function apurar(corpo) {
  try {
    return await pedir(corpo, await globalThis.__kpiObterToken());
  } catch (e) {
    if (e.status !== 401) throw e;
    return pedir(corpo, await globalThis.__kpiRenovarToken());
  }
}

function pedir(corpo, token) {
  const dados = JSON.stringify({ fornecedorExclusivo: false, ...corpo });
  const url = new URL(`${API}/api/rentabilidade/apuracao`);
  const t0 = performance.now();

  return new Promise((resolver, recusar) => {
    const falhar = (razao, status) => { clearTimeout(relogio); recusar(Object.assign(new Error(razao), { status })); };
    const relogio = setTimeout(() => { falhar("20 minutos sem resultado"); req.destroy(); }, LIMITE_MS);

    const req = http.request(
      {
        hostname: url.hostname, port: url.port, path: url.pathname, method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(dados), Authorization: `Bearer ${token}` },
      },
      (res) => {
        res.setEncoding("utf8");
        let resto = "";
        const pacote = (linha) => {
          if (!linha.trim()) return;
          const p = JSON.parse(linha);
          if (p.tipo === "resultado") {
            clearTimeout(relogio);
            resolver({ resultado: p.dados, segundos: (performance.now() - t0) / 1000 });
          } else if (p.tipo === "falha") falhar(p.dados?.mensagem ?? "falha sem mensagem");
        };
        res.on("data", (parte) => {
          resto += parte;
          if (res.statusCode !== 200) return;
          const linhas = resto.split("\n");
          resto = linhas.pop();
          linhas.forEach(pacote);
        });
        res.on("end", () => {
          if (res.statusCode === 200) {
            pacote(resto);
            return falhar("o fluxo terminou sem resultado"); // sem efeito se o resultado já chegou
          }
          let msg = resto.slice(0, 200);
          try { msg = JSON.parse(resto).mensagem ?? msg; } catch { /* fica o texto cru */ }
          falhar(`HTTP ${res.statusCode}: ${msg}`, res.statusCode);
        });
      },
    );
    req.on("error", (e) => falhar(e.code ?? e.message));
    req.end(dados);
  });
}

/** O pedido do R01 (filial 7, faturamento, por RCA) sem as datas: a base dos dois scripts. */
export const PEDIDO_BASE = {
  filiais: ["7"], tipoAnalise: "faturamento", situacaoVenda: [], clienteEspecial: "nao", fCont: false, deduzirDevolucao: true,
  ckt: false, tiposCliente: [], tiposVenda: [1, 3, 5, 6, 8], agrupamentos: ["rca"], filtros: {}, limiteGrafico: 10,
};

export const s1 = (n) => n.toFixed(1).replace(".", ",");
```

- [ ] **Passo 2: criar o `rt24`.** A ordem é espelhada (sequência, junto, junto, sequência) depois de um
  aquecimento, para o cache não favorecer um lado. Ele só recomenda ligar se o **pior** tempo junto ganhar
  do **melhor** em sequência por 20% ou mais.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs`:

```js
/**
 * rt24 — duas apurações uma depois da outra, contra as mesmas duas ao mesmo tempo (ESPECIFICACAO_COMPARATIVO §4.4).
 *
 * Mede, com a API de HOJE, o que a comparação de períodos ganharia com `PeriodosEmParalelo`. Roda ANTES da implementação.
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs
 *   node docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs --por rca
 *
 * ESTE SCRIPT FALA COM A API REAL, e a API fala com o Oracle da base escolhida. Quem o roda é o Gabriel.
 *
 * Novembro e outubro/2026, filial 7, por Fornecedor principal (uns 4 minutos; por RCA, uns 8). Uma passada de aquecimento, que não
 * conta, e depois sequência, junto, junto, sequência: a ordem espelhada impede que o cache ou a hora favoreçam um lado.
 *
 * Só recomenda ligar se o PIOR tempo junto ganhar do MELHOR em sequência por 20% ou mais. Confere também que as quatro passadas
 * deram o mesmo total: medir duas apurações diferentes não mediria nada.
 */
import { PEDIDO_BASE, apurar, entrar, s1 } from "./_apurar.mjs";

const por = process.argv.includes("--por") ? process.argv[process.argv.indexOf("--por") + 1] : "fornecprinc";
const novembro = { ...PEDIDO_BASE, agrupamentos: [por], inicio: "2026-11-01", fim: "2026-11-30" };
const outubro = { ...novembro, inicio: "2026-10-01", fim: "2026-10-31" };

const cronometrar = async (tarefa) => {
  const t0 = performance.now();
  const [a, b] = await tarefa();
  return { total: (performance.now() - t0) / 1000, partes: [a.segundos, b.segundos], rodapes: JSON.stringify([a, b].map((r) => soReceita(r.resultado))) };
};
const soReceita = (r) => r.rodape[r.colunas.findIndex((c) => c.chave === "RECEITA_LIQUIDA")]?.toFixed(2);
const sequencia = () => cronometrar(async () => [await apurar(novembro), await apurar(outubro)]);
const junto = () => cronometrar(() => Promise.all([apurar(novembro), apurar(outubro)]));

await entrar();
console.log(`rt24 — novembro e outubro/2026, filial 7, por ${por}\n`);
const passadas = { sequência: [], junto: [] };
try {
  for (const [nome, medir] of [["aquecimento", sequencia], ["sequência", sequencia], ["junto", junto], ["junto", junto], ["sequência", sequencia]]) {
    const p = await medir();
    passadas[nome]?.push(p);
    console.log(`${nome.padEnd(12)} ${s1(p.total).padStart(7)} s   (novembro ${s1(p.partes[0])} · outubro ${s1(p.partes[1])})`);
  }
} catch (e) {
  console.error(`\n✗ parou: ${e.message}`);
  process.exit(1);
}

const todas = [...passadas.sequência, ...passadas.junto];
if (new Set(todas.map((p) => p.rodapes)).size !== 1) {
  console.error("\n✗ as passadas deram totais diferentes: os dados mudaram no meio da medição. Rode de novo.");
  process.exit(1);
}
const media = (l) => l.reduce((s, p) => s + p.total, 0) / l.length;
const ganho = 100 * (1 - media(passadas.junto) / media(passadas.sequência));
const seguro = Math.max(...passadas.junto.map((p) => p.total)) <= 0.8 * Math.min(...passadas.sequência.map((p) => p.total));
console.log(`\nMédia: ${s1(media(passadas.sequência))} s em sequência, ${s1(media(passadas.junto))} s junto: ${s1(ganho)}% ${ganho >= 0 ? "a menos" : "a mais"}.`);
console.log(seguro
  ? "O pior tempo junto ganhou do melhor em sequência por 20% ou mais: vale ligar o PeriodosEmParalelo."
  : "O ganho não é claro: o PeriodosEmParalelo continua desligado.");
```

- [ ] **Passo 3: conferir sem banco que ele falha direito.** No Git Bash, sem `KPI_LOGIN` e `KPI_SENHA`:

```bash
node docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs; echo "saída $?"
KPI_LOGIN=x KPI_SENHA=y API_URL=http://localhost:1 node docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs; echo "saída $?"
```

Esperado: `Faltam KPI_LOGIN e KPI_SENHA no ambiente:` com `saída 2`; e
`Login falhou em http://localhost:1: fetch failed` com `saída 2`.

- [ ] **Passo 4: entregar ao Gabriel.** Ele roda no PowerShell, com a API dele no ar, da pasta do
  comparativo (uns 4 minutos). O login e a senha são os do Winthor; nenhum dos dois aparece na saída.

```powershell
cd "C:\Users\user\Desktop\PROJETOS\Projetos EPCNEW\Projeto Novo KPI - comparativo"
```

```powershell
$env:KPI_LOGIN = Read-Host "Login"
```

```powershell
$env:KPI_SENHA = [Net.NetworkCredential]::new("", (Read-Host "Senha" -AsSecureString)).Password
```

```powershell
node docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs
```

  Se a saída disser que o ganho não é claro, a segunda opinião é por RCA, que leva uns 8 minutos:

```powershell
node docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs --por rca
```

- [ ] **Passo 5: quando a saída chegar, registrar.** No [TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md), uma
  seção `### Os dois períodos da comparação, em sequência e juntos`, logo antes de
  `### O que não foi medido ou ficou sem explicação`, com a data, uma tabela das quatro passadas (total,
  novembro e outubro, em segundos, copiados da saída) e a frase final do script. **Ligar a chave é um pedido
  à parte ao Gabriel**, mesmo que o script recomende: a carga no banco dobra durante a apuração.

  Este passo não segura a tarefa 2.

- [ ] **Passo 6: checkpoint.** `git status --short` mostra os dois arquivos novos. Mensagem, se houver
  commit: `test(rentabilidade): rt24 mede dois períodos em sequência e juntos`.

---

### Tarefa 2: a API apura e junta os dois períodos

**Arquivos:**
- Modificar: `api-new-kpi/Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs`
- Modificar: `api-new-kpi/Application/Features/Rentabilidade/CatalogoDeDimensoes.cs`
- Modificar: `api-new-kpi/Application/Features/Rentabilidade/PedidoRentabilidade.cs`
- Criar: `api-new-kpi/Application/Common/AoMesmoTempo.cs`
- Criar: `api-new-kpi/Application/Features/Rentabilidade/JuncaoDosPeriodos.cs`
- Modificar: `api-new-kpi/Application/Features/Rentabilidade/OpcoesDaRentabilidade.cs`
- Modificar: `api-new-kpi/Application/Features/Rentabilidade/RentabilidadeService.cs`
- Modificar: `api-new-kpi/appsettings.json`
- Modificar: `docker-compose.yml`
- Modificar: `.env.docker.example`
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt25_comparativo.cs`
- Modificar: `docs/plataforma/PARALELISMO.md`
- Modificar: `docs/plataforma/DEPLOY_DOCKER.md`
- Modificar: `docs/rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md`

**Interfaces:**
- Consome (já existem): `MontadorRentabilidade.Montar`, `PercentualDeDespesas.Montar`,
  `RodapeDaRentabilidade.Calcular`, `LimiteDeLinhasException`, `Cenarios.Carregar()` (o apoio dos testes).
- Produz, para o front:
  - `PeriodoDto(DateOnly? Inicio, DateOnly? Fim)` e `ApuracaoRentabilidadeDto.Comparacao` (`null` = a
    apuração normal).
  - `ComparacaoDto(Linhas, Rodape, PercentualDespesas, EstoqueApuradoEm)` e
    `ResultadoRentabilidadeDto.Comparacao`. As linhas e o rodapé dele têm **só as métricas**, na ordem das
    colunas; a linha `i` é a do mesmo agrupamento da linha `i` de cima.
  - `CatalogoDeDimensoes.SemComparacao`: `data`, `pedido` e `nf`.
- Produz, dentro da API: `Periodo`, `PedidoRentabilidade.Comparacao`, `PedidoRentabilidade.SoDoPeriodo`,
  `AoMesmoTempo.ExecutarAsync`, `JuncaoDosPeriodos.Juntar`, `OpcoesDaRentabilidade.PeriodosEmParalelo`.

- [ ] **Passo 1: escrever o teste que falha.** O repositório é falso e sabe de qual período é cada SQL.
  As partes: A, as recusas; B, o SQL de cada lado igual ao da linear, nos cenários do roteiro; C, a junção;
  D, o resultado pelo serviço, com o período vazio (**foco da revisão nº 1**); E, as consultas ao mesmo
  tempo e os cancelamentos; F, a chave desligada.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt25_comparativo.cs`:

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt25 — o comparativo de períodos na API (ESPECIFICACAO_COMPARATIVO §4 e §7). Sem banco: o repositório é falso, sabe de qual período é
// cada SQL pela data de início e anota o que recebeu. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt25/".
using System.Text.Json;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

var sessao = new SessaoDaRentabilidade(9316, ["7", "12"]);
static DateOnly Dia(string iso) => DateOnly.ParseExact(iso, "yyyy-MM-dd");
static PeriodoDto Periodo(string? inicio, string? fim) => new(inicio is null ? null : Dia(inicio), fim is null ? null : Dia(fim));
var outubro = Periodo("2026-10-01", "2026-10-31");

static ApuracaoRentabilidadeDto Pedido(PeriodoDto? comparacao, params string[] agrupamentos) => new(
    ["7"], new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 30), "faturamento", [], "nao",
    FCont: false, DeduzirDevolucao: true, Ckt: false, [], [1, 3, 5, 6, 8],
    agrupamentos.Length == 0 ? ["rca"] : agrupamentos, new Dictionary<string, string>(), 10, Comparacao: comparacao);

(RentabilidadeService Servico, RepositorioFalso Repo, LogFalso Log) Montar(
    RepositorioFalso? repo = null, bool percentualJunto = false, bool periodosJuntos = false, int limite = 100_000, int meses = 0)
{
    repo ??= new RepositorioFalso();
    var log = new LogFalso();
    return (new RentabilidadeService(repo, new BaseFalsa(), new RelogioFalso(), log,
        new OpcoesDaRentabilidade
        {
            PercentualEmParalelo = percentualJunto, PeriodosEmParalelo = periodosJuntos, LimiteDeLinhas = limite, MesesParaParalelizar = meses,
        },
        new OpcoesDeParalelismo { GrauDeParalelismo = 4 }) { Intervalo = TimeSpan.FromSeconds(30) }, repo, log);
}

async Task<PacoteDaApuracao> Apurar(RentabilidadeService s, ApuracaoRentabilidadeDto dto, CancellationToken ct = default)
{
    PacoteDaApuracao? ultimo = null;
    await foreach (var p in s.ApurarAsync(dto, sessao, ct)) ultimo = p;
    return ultimo!;
}
static ResultadoRentabilidadeDto Resultado(PacoteDaApuracao p) => (ResultadoRentabilidadeDto)p.Dados!;
static string Mensagem(PacoteDaApuracao p) => (p.Dados as FalhaDaApuracao)?.Mensagem ?? "";
static bool MesmasLinhas(IEnumerable<object?[]> a, IEnumerable<object?[]> b) =>
    a.Select(l => string.Join("|", l.Select(v => v ?? "null"))).SequenceEqual(b.Select(l => string.Join("|", l.Select(v => v ?? "null"))));

// ── A. As recusas do pedido ────────────────────────────────────────────────────────────────
Console.WriteLine("A — o que o pedido recusa, sem banco");
{
    string? Erro(ApuracaoRentabilidadeDto dto) => PedidoRentabilidade.De(dto) is { Falha: true } r ? r.Erro : null;
    foreach (var p in new[] { Periodo("2026-10-01", null), Periodo(null, "2026-10-31"), Periodo(null, null) })
        Afirmar(Erro(Pedido(p)) == "Informe as duas datas do período de comparação.", $"data faltando ({p.Inicio}..{p.Fim})");
    Afirmar(Erro(Pedido(Periodo("2026-10-31", "2026-10-01"))) == "O fim do período de comparação não pode ser anterior ao início.", "fim antes do início");
    Afirmar(Erro(Pedido(Periodo("2026-11-01", "2026-11-30"))) == "Os dois períodos são iguais: escolha outro período para comparar.", "períodos iguais");
    foreach (var (chave, rotulo) in new[] { ("data", "Data"), ("pedido", "Número do pedido"), ("nf", "Número da NF") })
    {
        Afirmar(Erro(Pedido(outubro, "rca", chave))?.Contains($"não há agrupamento por {rotulo}:") == true, $"agrupar por {rotulo}: recusado", Erro(Pedido(outubro, "rca", chave)) ?? "");
        Afirmar(Erro(Pedido(null, "rca", chave)) is null, $"e sem comparação, {rotulo} continua valendo");
    }
    Afirmar(Erro(Pedido(Periodo("2026-11-15", "2026-12-14"))) is null, "dias em comum: aceito");
    Afirmar(Erro(Pedido(Periodo("2025-01-01", "2025-12-31"))) is null, "durações diferentes: aceito");
    var comFiltro = Pedido(outubro) with { Filtros = new Dictionary<string, string> { ["pedido"] = "123", ["nf"] = "9" } };
    Afirmar(PedidoRentabilidade.De(comFiltro) is { Falha: false, Valor.Filtros.Count: 2 }, "o filtro de pedido e de NF continua valendo");
    Afirmar(PedidoRentabilidade.De(Pedido(null)).Valor!.Comparacao is null, "sem o campo, o pedido não tem comparação");
    // O JSON da tela: sem o campo, com null e com as datas.
    var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
    var texto = JsonSerializer.Serialize(Pedido(outubro), json);
    Afirmar(texto.Contains("\"comparacao\":{\"inicio\":\"2026-10-01\",\"fim\":\"2026-10-31\"}"), "em JSON: comparacao {inicio, fim}");
    Afirmar(JsonSerializer.Deserialize<ApuracaoRentabilidadeDto>(texto.Replace("{\"inicio\":\"2026-10-01\",\"fim\":\"2026-10-31\"}", "null"), json)!.Comparacao is null, "null vale sem comparação");
}

// ── B. O SQL de cada período é o da apuração normal dele ───────────────────────────────────
Console.WriteLine("B — cada lado manda ao banco o SQL da linear daquele período, nos cenários do roteiro");
foreach (var (percentualJunto, meses) in new[] { (false, 0), (true, 1) })
{
    int conferidos = 0, comEstoque = 0;
    List<string> errados = [];
    foreach (var (nome, dto) in Cenarios.Carregar())
    {
        // Fora os que o comparativo recusa e os que a própria linear recusa (R43: VENDA por CFOP).
        if (dto.Agrupamentos.Any(CatalogoDeDimensoes.SemComparacao.Contains) || PedidoRentabilidade.De(dto).Falha) continue;
        var outro = Periodo("2026-07-01", "2026-09-30");
        var (s1, r1, _) = Montar(percentualJunto: percentualJunto, meses: meses);
        var p1 = Resultado(await Apurar(s1, dto));
        var (s2, r2, _) = Montar(percentualJunto: percentualJunto, meses: meses);
        var p2 = Resultado(await Apurar(s2, dto with { Inicio = outro.Inicio, Fim = outro.Fim }));
        var (s, r, _) = Montar(percentualJunto: percentualJunto, meses: meses);
        var c = Resultado(await Apurar(s, dto with { Comparacao = outro }));
        conferidos++;
        if (p2.EstoqueApuradoEm is not null) comEstoque++;
        if (!r.Sqls.SequenceEqual([.. r1.Sqls, .. r2.Sqls]) || c.EstoqueApuradoEm != p1.EstoqueApuradoEm || c.Comparacao!.EstoqueApuradoEm != p2.EstoqueApuradoEm)
            errados.Add(nome);
    }
    Afirmar(errados.Count == 0 && conferidos > 40 && comEstoque > 5,
        $"%Desp {(percentualJunto ? "junto" : "antes")}, hint {(meses == 0 ? "desligado" : "ligado")}: {conferidos} cenários iguais, {comEstoque} com estoque", string.Join(",", errados));
}

// ── C. A junção ────────────────────────────────────────────────────────────────────────────
Console.WriteLine("C — a junção das linhas");
{
    static Coluna Texto(string n) => new(n, n, TipoDeColuna.Texto, 0, null);
    static Coluna Valor(string n) => new(n, n, TipoDeColuna.Valor, 2, null);
    Coluna[] colunas = [Texto("COD"), Texto("NOME"), Valor("RB"), Valor("RL")];
    object?[][] principal = [[1m, "ANA", 10m, 9m], [2m, "BIA ", 20m, 18m], [null, null, 5m, 4m], [4m, "SÓ AQUI", 1m, null]];
    object?[][] comparado = [[7m, "SÓ LÁ", 70m, 60m], [2m, "BIA", 99m, 98m], [null, null, 50m, 40m], [1.00m, "ANA", 11m, 8m], [2m, "BIA ", 21m, 17m]];
    var j = JuncaoDosPeriodos.Juntar(colunas, principal, comparado, 0);
    Afirmar(MesmasLinhas(j.Principal.Take(4), principal), "as linhas do principal vêm primeiro, na ordem dele e sem mudança");
    Afirmar(MesmasLinhas(j.Principal.Skip(4), [[7m, "SÓ LÁ", 0m, 0m], [2m, "BIA", 0m, 0m]]), "as que só o comparado tem vêm depois, na ordem dele, com zero",
        string.Join(" / ", j.Principal.Skip(4).Select(l => string.Join("|", l))));
    Afirmar(MesmasLinhas(j.Comparado, [[11m, 8m], [21m, 17m], [50m, 40m], [0m, 0m], [70m, 60m], [99m, 98m]]),
        "as métricas do comparado, na mesma ordem das linhas", string.Join(" / ", j.Comparado.Select(l => string.Join("|", l))));
    Afirmar(j.Principal[1][1] is "BIA " && j.Principal[5][1] is "BIA", "\"BIA \" e \"BIA\" são linhas diferentes: a chave não é aparada");
    Afirmar(j.Principal[3][3] is null, "métrica nula do principal continua nula");

    var vazia = JuncaoDosPeriodos.Juntar(colunas, [], comparado, 0);
    Afirmar(vazia.Principal.Count == 5 && vazia.Principal.All(l => l[2] is 0m && l[3] is 0m), "principal sem linha nenhuma: saem as do comparado, com zero");
    var semPar = JuncaoDosPeriodos.Juntar(colunas, principal, [], 0);
    Afirmar(semPar.Comparado.Count == 4 && semPar.Comparado.All(l => l is [0m, 0m]), "comparado sem linha nenhuma: zeros");
    Afirmar(JuncaoDosPeriodos.Juntar(colunas, [], [], 0) is { Principal.Count: 0, Comparado.Count: 0 }, "os dois vazios: nada");

    foreach (var (nome, a, b) in new (string, object?[][], object?[][])[]
             { ("principal", [[1m, "ANA", 1m, 1m], [1m, "ANA", 2m, 2m]], []), ("comparado", [], [[null, null, 1m, 1m], [null, null, 2m, 2m]]) })
    {
        Exception? erro = null;
        try { JuncaoDosPeriodos.Juntar(colunas, a, b, 0); } catch (Exception e) { erro = e; }
        Afirmar(erro is InvalidOperationException && erro.Message.Contains($"no período {nome}"), $"chave repetida no {nome}: exceção", erro?.Message ?? "não lançou");
    }
    Afirmar(JuncaoDosPeriodos.Juntar(colunas, principal, comparado, 6).Principal.Count == 6, "no limite exato: passa");
    LimiteDeLinhasException? passou = null;
    try { JuncaoDosPeriodos.Juntar(colunas, principal, comparado, 5); } catch (LimiteDeLinhasException e) { passou = e; }
    Afirmar(passou?.Limite == 5, "uma a mais: LimiteDeLinhasException");
}

// ── D. O resultado ─────────────────────────────────────────────────────────────────────────
Console.WriteLine("D — o resultado do comparativo, pelo serviço");
{
    var (s, repo, _) = Montar();
    var r = Resultado(await Apurar(s, Pedido(outubro)));
    var (sn, _, _) = Montar();
    var novembro = Resultado(await Apurar(sn, Pedido(null)));
    var (so, _, _) = Montar();
    var so10 = Resultado(await Apurar(so, Pedido(null) with { Inicio = outubro.Inicio, Fim = outubro.Fim }));
    var metricas = r.Colunas.Count(c => c.Tipo != "texto");
    var c = r.Comparacao!;

    Afirmar(novembro.Comparacao is null && novembro.FiltroAplicado.Comparacao is null, "a apuração normal não tem comparação");
    Afirmar(r.Colunas.SequenceEqual(novembro.Colunas), "as colunas são as da apuração normal");
    Afirmar(MesmasLinhas(r.Linhas.Take(2), novembro.Linhas) && r.Linhas.Count == 3, "as linhas de novembro, e a que só outubro tem no fim", $"({r.Linhas.Count})");
    Afirmar(r.Rodape.SequenceEqual(novembro.Rodape), "o rodapé de novembro é o da linear de novembro");
    Afirmar(c.Rodape.SequenceEqual(so10.Rodape.TakeLast(metricas)), "o rodapé de outubro é o da linear de outubro (só as métricas)");
    var pz = r.Colunas.ToList().FindIndex(x => x.Chave == "PzMedio");
    Afirmar(r.Rodape[pz] is 15m && c.Rodape[pz - (r.Colunas.Count - metricas)] is 150m,
        "o Pz. Médio é o de antes dos zeros (15 = média de 10 e 20; 150 = média de 100 e 200)", $"({r.Rodape[pz]} e {c.Rodape[pz - (r.Colunas.Count - metricas)]})");
    Afirmar(c.Linhas.Count == r.Linhas.Count && c.Linhas.All(l => l.Length == metricas), "uma linha do comparado por linha, só com as métricas");
    Afirmar(r.PercentualDespesas == 33.516m && c.PercentualDespesas == 31.2m, "cada período com o seu %Despesas", $"({r.PercentualDespesas} e {c.PercentualDespesas})");
    Afirmar(r.FiltroAplicado.Comparacao == outubro, "o filtroAplicado traz o segundo período");
    Afirmar(repo.Chamadas.Count(x => x == "pccontroi") == 1, "os acessos são lidos uma vez só");

    var (sx, rx, _) = Montar();
    await Apurar(sx, Pedido(outubro, "fornecprinc") with { FornecedorExclusivo = true });
    var comExclusivo = rx.Sqls.Where(q => q.Contains("RECEITA_LIQUIDA")).ToList();
    Afirmar(rx.Chamadas.Count(x => x == "exclusivo") == 1 && comExclusivo.Count == 2 && comExclusivo.All(q => q.Contains("197")),
        "o Exclusivo é lido uma vez e vale nos dois períodos");

    var (sr, _, logR) = Montar(new RepositorioFalso { RepetirChave = true });
    var repetida = await Apurar(sr, Pedido(outubro));
    Afirmar(repetida.Tipo == PacoteDaApuracao.TipoFalha && Mensagem(repetida) == "Não foi possível apurar. Tente de novo; se o erro continuar, avise o suporte.",
        "chave repetida: falha, sem o detalhe na tela", Mensagem(repetida));
    Afirmar(logR.Entradas is [{ Nivel: LogLevel.Error, Excecao: InvalidOperationException } e] && e.Texto.Contains("período 2026-11-01 a 2026-11-30 comparado com 2026-10-01 a 2026-10-31"),
        "e o detalhe no log, com os dois períodos", logR.Entradas.FirstOrDefault().Texto ?? "");

    // Um período sem movimento nenhum: a filial ainda não existia, ou as datas são de antes do sistema.
    foreach (var (vazio, comLinhas) in new[] { ("10", "11"), ("11", "10") })
    {
        var (sv, _, _) = Montar(new RepositorioFalso { SemLinhasEm = vazio });
        var v = Resultado(await Apurar(sv, Pedido(outubro)));
        var rb = v.Colunas.ToList().FindIndex(x => x.Chave == "RECEITA_BRUTA");
        var rbNaMetrica = rb - (v.Colunas.Count - metricas);
        var (total, totalComparado) = (v.Rodape[rb], v.Comparacao!.Rodape[rbNaMetrica]);
        var (zerado, cheio) = vazio == "11" ? (total, totalComparado) : (totalComparado, total);
        Afirmar(v.Linhas.Count == 2 && v.Comparacao.Linhas.Count == 2 && zerado is 0m && cheio is decimal and > 0m,
            $"nenhuma venda em {vazio}/2026: saem as linhas de {comLinhas}/2026, e o total do outro é zero", $"({total} e {totalComparado})");
    }

    var (sl, _, _) = Montar(limite: 2);
    var limite = await Apurar(sl, Pedido(outubro));
    Afirmar(Mensagem(limite).Contains("passa de 2 linhas"), "o limite vale para o total depois da junção", Mensagem(limite));
}

// ── E. Os dois períodos ao mesmo tempo ─────────────────────────────────────────────────────
Console.WriteLine("E — PeriodosEmParalelo");
{
    var (s0, r0, _) = Montar();
    var emFila = Resultado(await Apurar(s0, Pedido(outubro)));
    Afirmar(string.Join(",", r0.Eventos) == "inicio %11,fim %11,inicio 11,fim 11,inicio %10,fim %10,inicio 10,fim 10",
        "desligada: o principal inteiro e depois o comparado", string.Join(",", r0.Eventos));

    foreach (var percentualJunto in new[] { false, true })
    {
        // Ninguém termina antes de todos os que devem estar juntos começarem: se não for ao mesmo tempo, o teste estoura o prazo.
        var juntas = percentualJunto ? 4 : 2;
        var (s, repo, _) = Montar(new RepositorioFalso { EsperarTodas = juntas }, percentualJunto, periodosJuntos: true);
        var tarefa = Apurar(s, Pedido(outubro));
        var acabou = await Task.WhenAny(tarefa, Task.Delay(5000)) == tarefa;
        Afirmar(acabou && repo.MaximoJuntas == juntas, $"ligada{(percentualJunto ? ", com o %Desp junto" : "")}: {juntas} consultas ao mesmo tempo", $"({repo.MaximoJuntas})");
        if (!acabou) continue;
        var r = Resultado(await tarefa);
        // Com o %Desp junto, o %LB−%DE vem da API e não do falso: fica fora da igualdade célula a célula.
        var de = r.Colunas.ToList().FindIndex(c => c.Chave == "LB_DE");
        var deNaMetrica = de - r.Colunas.Count(c => c.Tipo == "texto");
        static IEnumerable<object?[]> Sem(IEnumerable<object?[]> linhas, int i) => linhas.Select(l => l.Where((_, j) => j != i).ToArray());
        Afirmar(MesmasLinhas(Sem(r.Linhas, de), Sem(emFila.Linhas, de)) && MesmasLinhas(Sem(r.Comparacao!.Linhas, deNaMetrica), Sem(emFila.Comparacao!.Linhas, deNaMetrica)),
            "e o resultado é o mesmo da fila");
    }

    foreach (var (qual, outra) in new[] { ("11", "10"), ("10", "11") })
    {
        var (s, repo, log) = Montar(new RepositorioFalso { FalharEm = qual, EsperarTodas = 2 }, periodosJuntos: true);
        var tarefa = Apurar(s, Pedido(outubro));
        var acabou = await Task.WhenAny(tarefa, Task.Delay(5000)) == tarefa;
        Afirmar(acabou && Mensagem(await tarefa).Contains("se o erro continuar") && repo.Eventos.Contains($"cancelado {outra}"),
            $"a consulta de {qual}/2026 falha: a de {outra}/2026 é cancelada", string.Join(",", repo.Eventos));
        Afirmar(log.Entradas is [{ Excecao: { } e }] && e.Message.Contains($"ORA-00942 em {qual}"), "e o log tem só o erro original");
    }

    using var cts = new CancellationTokenSource();
    var (sc, rc, logC) = Montar(new RepositorioFalso { EsperarTodas = 99, AoComecarAs = (4, cts.Cancel) }, percentualJunto: true, periodosJuntos: true);
    Exception? erro = null;
    try { await Apurar(sc, Pedido(outubro), cts.Token); } catch (Exception e) { erro = e; }
    for (var i = 0; i < 100 && rc.Eventos.Count(e => e.StartsWith("cancelado", StringComparison.Ordinal)) < 4; i++) await Task.Delay(20);
    Afirmar(erro is OperationCanceledException && rc.Eventos.Count(e => e.StartsWith("cancelado", StringComparison.Ordinal)) == 4 && logC.Entradas.Count == 0,
        "a pessoa cancela: as quatro param, sem falha nem log", string.Join(",", rc.Eventos));

    // Um mês contra três: só a consulta de três meses leva o hint.
    var (sh, rh, _) = Montar(meses: 3);
    await Apurar(sh, Pedido(Periodo("2026-08-01", "2026-10-31")));
    var apuracoes = rh.Sqls.Where(q => q.Contains("RECEITA_LIQUIDA")).ToList();
    Afirmar(apuracoes.Count == 2 && !apuracoes[0].Contains("PARALLEL(") && apuracoes[1].Contains("PARALLEL("), "o hint é decidido por período");
}

// ── F. Configuração ────────────────────────────────────────────────────────────────────────
Console.WriteLine("F — a chave nasce desligada");
{
    var arquivo = new ConfigurationBuilder().AddJsonFile(Path.GetFullPath("api-new-kpi/appsettings.json")).Build();
    Afirmar(!new OpcoesDaRentabilidade().PeriodosEmParalelo && arquivo["Rentabilidade:PeriodosEmParalelo"] == "False", "no C# e no appsettings.json");
    Afirmar(File.ReadAllText("docker-compose.yml").Contains("Rentabilidade__PeriodosEmParalelo: ${RENTABILIDADE_PERIODOS_EM_PARALELO:-false}")
        && File.ReadAllText(".env.docker.example").Contains("RENTABILIDADE_PERIODOS_EM_PARALELO=false"), "e no Docker");
}

Console.WriteLine(falhas == 0 ? "\nrt25: tudo ok" : $"\nrt25: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

// ── Falsos ─────────────────────────────────────────────────────────────────────────────────

/// <summary>
/// Novembro: X (10) e Y (20). Outros períodos: X (100) e Z (200). O período de cada SQL é o mês da data de início que ele cita.
/// </summary>
sealed class RepositorioFalso : IRentabilidadeRepository
{
    public bool RepetirChave { get; init; }
    public string? FalharEm { get; init; }
    public string? SemLinhasEm { get; init; }
    /// <summary>Cada consulta espera até este número delas ter começado; 0 = não espera.</summary>
    public int EsperarTodas { get; init; }
    public (int Quantas, Action Fazer)? AoComecarAs { get; init; }

    public List<string> Chamadas { get; } = [];
    public List<string> Sqls { get; } = [];
    public List<string> Eventos { get; } = [];
    public int MaximoJuntas { get; private set; }
    private readonly TaskCompletionSource _todas = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private int _abertas, _comecadas;

    private static string PeriodoDe(string sql) => sql.Contains("'01/11/2026'") ? "11" : "10";

    private async Task<T> Rodar<T>(string nome, string sql, Func<T> resposta, CancellationToken ct)
    {
        lock (Eventos)
        {
            Sqls.Add(sql);
            Eventos.Add($"inicio {nome}");
            MaximoJuntas = Math.Max(MaximoJuntas, ++_abertas);
            _comecadas++;
            if (EsperarTodas > 0 && _comecadas == EsperarTodas) _todas.TrySetResult();
            if (AoComecarAs is { } a && _comecadas == a.Quantas) _ = Task.Run(a.Fazer);
        }
        try
        {
            // Com uma falha programada, só o %Desp e a que falha seguem; a outra espera o cancelamento.
            if (FalharEm is not null && !nome.StartsWith('%'))
            {
                if (nome == FalharEm) { await Task.Delay(50, ct); throw new InvalidOperationException($"ORA-00942 em {nome}"); }
                await Task.Delay(Timeout.Infinite, ct);
            }
            else if (EsperarTodas > 0 && FalharEm is null) await _todas.Task.WaitAsync(ct);
            lock (Eventos) Eventos.Add($"fim {nome}");
            return resposta();
        }
        catch (OperationCanceledException)
        {
            lock (Eventos) Eventos.Add($"cancelado {nome}");
            throw;
        }
        finally { lock (Eventos) _abertas--; }
    }

    public Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken ct) =>
        Rodar<decimal?>("%" + PeriodoDe(sql), sql, () => PeriodoDe(sql) == "11" ? 33.516m : 31.2m, ct);

    public Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct) =>
        Rodar<IReadOnlyList<object?[]>>(PeriodoDe(sql), sql, () =>
        {
            if (PeriodoDe(sql) == SemLinhasEm) return [];
            (string Chave, decimal Valor)[] linhas = PeriodoDe(sql) == "11" ? [("X", 10m), (RepetirChave ? "X" : "Y", 20m)] : [("X", 100m), ("Z", 200m)];
            return [.. linhas.Select(l => colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)l.Chave : l.Valor).ToArray())];
        }, ct);

    public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct)
    {
        Chamadas.Add("pccontroi");
        return Task.FromResult<IReadOnlyList<AcessoRentabilidade>>(
            [.. new[] { 10, 15, 17, 20, 21, 22, 48 }.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })]);
    }

    public Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<string>>(codTabela == 3 ? [] : ["9999"]);
    public Task<int?> ObterCodUsurAsync(int matricula, CancellationToken ct) => Task.FromResult<int?>(3381);
    public Task<IReadOnlyList<string>> ObterFornecedoresExclusivosAsync(IReadOnlyList<string> filiais, CancellationToken ct)
    {
        Chamadas.Add("exclusivo");
        return Task.FromResult<IReadOnlyList<string>>(["197"]);
    }
    public Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken ct) =>
        throw new NotSupportedException();
}

sealed class BaseFalsa : IBaseAtual
{
    public BaseConfigurada Base { get; } = new("Epoca", "Época Distribuição", "",
        new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] });
}

/// <summary>21/12/2026, 15h em Brasília.</summary>
sealed class RelogioFalso : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => new(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);
}

sealed class LogFalso : ILogger<RentabilidadeService>
{
    public List<(LogLevel Nivel, string Texto, Exception? Excecao)> Entradas { get; } = [];
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
    {
        lock (Entradas) Entradas.Add((logLevel, formatter(state, exception), exception));
    }
}
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
dotnet run --no-cache docs/rotinas/9815-rentabilidade/validacao/rt25_comparativo.cs -p:BaseOutputPath="$TEMP/rt25/"
```

Esperado: não compila, com `error CS0246` (não existe `PeriodoDto`) e
`error CS1739` (`ApuracaoRentabilidadeDto` não tem o parâmetro `Comparacao`).

- [ ] **Passo 3: o pedido.** O campo `comparacao`, as recusas e o `SoDoPeriodo`, que devolve o pedido de um
  período só. É ele que garante que o SQL de cada lado seja o da linear.

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs`:

```diff
@@ -12,6 +12,7 @@ namespace Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
 /// <param name="Filtros">chave da dimensão → texto digitado. Códigos separados por vírgula
 /// ("197, 198"); no %ICMS, itens separados por <c>;</c> e decimal com vírgula ou ponto ("12,5; 7").</param>
 /// <param name="FornecedorExclusivo">subopção do fornecedor principal; só vale com <c>fornecprinc</c> agrupado.</param>
+/// <param name="Comparacao">o segundo período do comparativo (ESPECIFICACAO_COMPARATIVO §4.2); <c>null</c> = a apuração normal.</param>
 public sealed record ApuracaoRentabilidadeDto(
     IReadOnlyList<string> Filiais, DateOnly? Inicio, DateOnly? Fim,
     string TipoAnalise,                    // faturamento | venda | so-devolucao | resultado
@@ -23,7 +24,11 @@ public sealed record ApuracaoRentabilidadeDto(
     IReadOnlyList<string> Agrupamentos,    // chaves do catálogo, em qualquer ordem
     IReadOnlyDictionary<string, string> Filtros,
     int LimiteGrafico,
-    bool FornecedorExclusivo = false) : IPedidoComFiliais;
+    bool FornecedorExclusivo = false,
+    PeriodoDto? Comparacao = null) : IPedidoComFiliais;
+
+/// <summary>Um intervalo de datas como chega da tela, ainda sem validar.</summary>
+public sealed record PeriodoDto(DateOnly? Inicio, DateOnly? Fim);
 
 /// <summary>
 /// Uma coluna do resultado como a tela a lê (ESPECIFICACAO §4.2). <c>Tipo</c> é <c>texto</c> (agrupamento), <c>valor</c>,
@@ -46,6 +51,8 @@ public sealed record ColunaDto(string Chave, string Rotulo, string Tipo, int Cas
 /// <param name="PercentualDespesas">o %Desp que entrou no %LB−%DE; <c>null</c> sem o acesso 17.</param>
 /// <param name="EstoqueApuradoEm">a data do estoque; <c>null</c> quando o estoque não entra.</param>
 /// <param name="FiltroAplicado">o pedido normalizado (filtros sem repetição, %ICMS com ponto, Exclusivo já resolvido).</param>
+/// <param name="Comparacao">o segundo período; <c>null</c> na apuração normal. Com ele, os outros campos são os do período principal,
+/// e <paramref name="Linhas"/> tem também as linhas que só existem no comparado, com zero nas métricas.</param>
 public sealed record ResultadoRentabilidadeDto(
     IReadOnlyList<ColunaDto> Colunas,
     IReadOnlyList<object?[]> Linhas,
@@ -53,7 +60,18 @@ public sealed record ResultadoRentabilidadeDto(
     decimal? PercentualDespesas,
     DateOnly? EstoqueApuradoEm,
     ApuracaoRentabilidadeDto FiltroAplicado,
-    BaseDto Base);
+    BaseDto Base,
+    ComparacaoDto? Comparacao = null);
+
+/// <summary>
+/// O segundo período do comparativo (ESPECIFICACAO_COMPARATIVO §4.3). Só as métricas, na ordem das colunas do resultado: a linha
+/// <c>i</c> daqui é a do mesmo agrupamento da linha <c>i</c> de lá.
+/// </summary>
+public sealed record ComparacaoDto(
+    IReadOnlyList<object?[]> Linhas,
+    IReadOnlyList<object?> Rodape,
+    decimal? PercentualDespesas,
+    DateOnly? EstoqueApuradoEm);
 
 /// <summary>O que vem no pacote <c>inicio</c>: a base da sessão e o momento, no horário de Brasília.</summary>
 public sealed record InicioDaApuracao(BaseDto Base, DateTimeOffset Inicio);
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/CatalogoDeDimensoes.cs`:

```diff
@@ -49,6 +49,15 @@ public static class CatalogoDeDimensoes
     public const string ChaveCfop = "cfop";
     public const string ChaveIcms = "icms";
     public const string ChaveTributacao = "tributacao";
+    public const string ChavePedido = "pedido";
+    public const string ChaveNf = "nf";
+
+    /// <summary>
+    /// As dimensões que o comparativo de períodos recusa: quase nunca se repetem de um período para o outro, e cada linha teria um lado
+    /// só (ESPECIFICACAO_COMPARATIVO §4.2). A tela repete a lista em <c>lib/rentabilidade/pedidoComparado.ts</c>.
+    /// </summary>
+    public static IReadOnlySet<string> SemComparacao { get; } =
+        new HashSet<string>(StringComparer.Ordinal) { ChaveData, ChavePedido, ChaveNf };
 
     private static readonly IReadOnlyDictionary<Ramo, string> SemFiltro = new Dictionary<Ramo, string>();
 
@@ -121,9 +130,9 @@ public static class CatalogoDeDimensoes
         Sem("classe", 8, "Classe", 29, ["CLASSE"], false),
         Sem("emitente", 26, "Emitente", 30, ["CODEMITENTE", "EMITENTE"], true),
         // Pedido e NF: o Delphi filtra com "=" (um número só), não com IN.
-        Cod("pedido", 27, "Número do pedido", 31, ["NUMPED"],
+        Cod(ChavePedido, 27, "Número do pedido", 31, ["NUMPED"],
             Em("NFS.numped", "PED.numped", "MV.numped"), true),
-        Cod("nf", 28, "Número da NF", 32, ["NUMNOTA"],
+        Cod(ChaveNf, 28, "Número da NF", 32, ["NUMNOTA"],
             Em("NFS.numnota", "PED.numnota", "NFE.numnota"), true),
         Sem("motorista", 29, "Motorista", 33, ["CODMOTORISTA", "MOTORISTA"], true),
         Sem("cobranca", 30, "Cobrança", 34, ["CODCOB", "COBRANCA"], true),
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/PedidoRentabilidade.cs`:

```diff
@@ -9,6 +9,9 @@ public enum TipoAnalise { Faturamento, Venda, SoDevolucao, Resultado }
 
 public enum ClienteEspecial { Sim, Nao, Apenas }
 
+/// <summary>Um intervalo de datas já validado.</summary>
+public sealed record Periodo(DateOnly Inicio, DateOnly Fim);
+
 /// <summary>
 /// O pedido já normalizado e validado: é o que o montador de SQL recebe. Nada aqui é texto livre —
 /// filtros são códigos só com dígitos ou decimais já reescritos com ponto, e as datas são
@@ -22,7 +25,8 @@ public sealed record PedidoRentabilidade(
     IReadOnlyList<Dimensao> Agrupamentos,                   // já na ordem fixa
     IReadOnlyDictionary<string, IReadOnlyList<string>> Filtros,
     int LimiteGrafico,
-    bool FornecedorExclusivo = false)
+    bool FornecedorExclusivo = false,
+    Periodo? Comparacao = null)
 {
     /// <summary>
     /// Quantos códigos cabem num <c>IN</c> do Oracle (acima, ORA-01795). É o limite de um filtro digitado; as listas que vêm do banco
@@ -50,6 +54,19 @@ public sealed record PedidoRentabilidade(
         if (dto.Inicio is not { } inicio || dto.Fim is not { } fim) return Recusa("Informe o período.");
         if (fim < inicio) return Recusa("O fim do período não pode ser anterior ao início.");
 
+        // O segundo período. Dias em comum e durações diferentes são aceitos: cada período é uma consulta própria.
+        Periodo? comparacao = null;
+        if (dto.Comparacao is { } outro)
+        {
+            if (outro.Inicio is not { } inicioComparado || outro.Fim is not { } fimComparado)
+                return Recusa("Informe as duas datas do período de comparação.");
+            if (fimComparado < inicioComparado)
+                return Recusa("O fim do período de comparação não pode ser anterior ao início.");
+            if (inicioComparado == inicio && fimComparado == fim)
+                return Recusa("Os dois períodos são iguais: escolha outro período para comparar.");
+            comparacao = new Periodo(inicioComparado, fimComparado);
+        }
+
         TipoAnalise tipo;
         switch (dto.TipoAnalise)
         {
@@ -97,6 +114,9 @@ public sealed record PedidoRentabilidade(
         }
         agrupamentos.Sort((a, b) => a.Posicao.CompareTo(b.Posicao));
 
+        if (comparacao is not null && agrupamentos.Find(d => CatalogoDeDimensoes.SemComparacao.Contains(d.Chave)) is { } semPar)
+            return Recusa($"Na comparação de períodos não há agrupamento por {semPar.Rotulo}: quase nada se repete nos dois períodos. Desmarque-o, ou apure um período só.");
+
         var filtros = new Dictionary<string, IReadOnlyList<string>>();
         foreach (var (chave, texto) in dto.Filtros ?? new Dictionary<string, string>())
         {
@@ -126,9 +146,16 @@ public sealed record PedidoRentabilidade(
             filiais, inicio, fim, tipo, faturado && !naoFaturado, naoFaturado && !faturado, especial,
             dto.FCont, dto.DeduzirDevolucao, dto.Ckt,
             tiposCliente.Count == 1 ? tiposCliente[0] : null,
-            tiposVenda, agrupamentos, filtros, dto.LimiteGrafico, dto.FornecedorExclusivo));
+            tiposVenda, agrupamentos, filtros, dto.LimiteGrafico, dto.FornecedorExclusivo, comparacao));
     }
 
+    /// <summary>
+    /// O pedido de um período só: o mesmo, com as datas trocadas e sem a comparação. É o que faz o SQL de cada lado do comparativo ser
+    /// o da apuração normal daquele período.
+    /// </summary>
+    public PedidoRentabilidade SoDoPeriodo(Periodo periodo) =>
+        this with { Inicio = periodo.Inicio, Fim = periodo.Fim, Comparacao = null };
+
     /// <summary>
     /// O botão <b>Exclusivo</b> da 9815 (<c>btFiltroRentExclusivoClick</c>, UBase.pas:20264-20310) não escreve SQL próprio: lê
     /// <c>select codfornecprinc from tab_ger_fornec_exclusivo where codfilial in (…)</c> e <b>substitui</b> o texto do filtro de
```

- [ ] **Passo 4: as duas peças novas.** `AoMesmoTempo` é o que o `RentabilidadeService` já fazia para o %Desp,
  tirado de lá para servir também aos períodos. `JuncaoDosPeriodos` é pura.

**Criar** `api-new-kpi/Application/Common/AoMesmoTempo.cs`:

```csharp
using System.Runtime.ExceptionServices;

namespace Epoca.Kpi.Api.Application.Common;

/// <summary>
/// Duas consultas ao mesmo tempo, cada uma na própria conexão. A que falhar cancela a outra; as duas terminam antes de o método sair,
/// e o erro que sobe é o da que falhou primeiro — nunca o do nosso cancelamento. Pode ser aninhado: o token de dentro é ligado ao de fora.
/// </summary>
public static class AoMesmoTempo
{
    public static async Task<(TA A, TB B)> ExecutarAsync<TA, TB>(
        Func<CancellationToken, Task<TA>> a, Func<CancellationToken, Task<TB>> b, CancellationToken cancellationToken)
    {
        using var cancelamento = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        ExceptionDispatchInfo? primeiraFalha = null;
        async Task<T> OuCancelarAOutra<T>(Func<CancellationToken, Task<T>> consulta)
        {
            try
            {
                return await consulta(cancelamento.Token);
            }
            catch (Exception e)
            {
                if (Interlocked.CompareExchange(ref primeiraFalha, ExceptionDispatchInfo.Capture(e), null) is null) cancelamento.Cancel();
                throw;
            }
        }

        var tarefaA = OuCancelarAOutra(a);
        var tarefaB = OuCancelarAOutra(b);
        try
        {
            await Task.WhenAll(tarefaA, tarefaB);
        }
        catch
        {
            primeiraFalha!.Throw();
        }
        return (await tarefaA, await tarefaB);
    }
}
```

**Criar** `api-new-kpi/Application/Features/Rentabilidade/JuncaoDosPeriodos.cs`:

```csharp
namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// As linhas dos dois períodos do comparativo, uma ao lado da outra (ESPECIFICACAO_COMPARATIVO §4.3). A chave é o conjunto das colunas
/// de agrupamento — código e nome, como a consulta as devolveu, sem aparar espaços; nulo é igual a nulo. Quem só existe num período
/// tem zero em todas as métricas do outro, como na 9815 (R51).
/// </summary>
public static class JuncaoDosPeriodos
{
    /// <summary>As linhas do principal, com as que só o comparado tem no fim; e, na mesma ordem, as métricas do comparado.</summary>
    public sealed record Resultado(IReadOnlyList<object?[]> Principal, IReadOnlyList<object?[]> Comparado);

    /// <param name="colunas">as da consulta: as de agrupamento (<see cref="TipoDeColuna.Texto"/>) primeiro, depois as métricas.</param>
    /// <param name="limite">quantas linhas a junção pode ter (<see cref="OpcoesDaRentabilidade.LimiteDeLinhas"/>); <c>0</c> = sem limite.</param>
    /// <exception cref="LimiteDeLinhasException">a junção passou do limite.</exception>
    /// <exception cref="InvalidOperationException">a chave se repetiu dentro de um período. O <c>GROUP BY</c> garante que não acontece; se
    /// acontecer, juntar daria uma linha somada ou perdida em silêncio.</exception>
    public static Resultado Juntar(
        IReadOnlyList<Coluna> colunas, IReadOnlyList<object?[]> principal, IReadOnlyList<object?[]> comparado, int limite)
    {
        var chaves = colunas.TakeWhile(c => c.Tipo == TipoDeColuna.Texto).Count();
        var metricas = colunas.Count - chaves;
        var igualdade = new MesmaChave(chaves);

        var doComparado = new Dictionary<object?[], object?[]>(comparado.Count, igualdade);
        foreach (var linha in comparado)
            if (!doComparado.TryAdd(linha, linha)) throw Repetida("comparado", linha, chaves);

        List<object?[]> linhas = new(principal.Count), lado = new(principal.Count);
        var vistas = new HashSet<object?[]>(principal.Count, igualdade);
        foreach (var linha in principal)
        {
            if (!vistas.Add(linha)) throw Repetida("principal", linha, chaves);
            linhas.Add(linha);
            lado.Add(doComparado.TryGetValue(linha, out var par) ? par[chaves..] : Zeros(metricas));
        }
        foreach (var linha in comparado)
        {
            if (vistas.Contains(linha)) continue;
            linhas.Add([.. linha[..chaves], .. Zeros(metricas)]);
            lado.Add(linha[chaves..]);
        }

        if (limite > 0 && linhas.Count > limite) throw new LimiteDeLinhasException(limite);
        return new Resultado(linhas, lado);
    }

    private static object?[] Zeros(int quantos)
    {
        var zeros = new object?[quantos];
        Array.Fill(zeros, 0m);
        return zeros;
    }

    private static InvalidOperationException Repetida(string periodo, object?[] linha, int chaves) =>
        new($"A chave ({string.Join(" | ", linha.Take(chaves).Select(v => v ?? "null"))}) se repete no período {periodo}: a junção perderia uma linha.");

    /// <summary>Compara só as colunas de agrupamento da linha.</summary>
    private sealed class MesmaChave(int chaves) : IEqualityComparer<object?[]>
    {
        public bool Equals(object?[]? a, object?[]? b)
        {
            if (a is null || b is null) return ReferenceEquals(a, b);
            for (var i = 0; i < chaves; i++)
                if (!object.Equals(a[i], b[i])) return false;
            return true;
        }

        public int GetHashCode(object?[] linha)
        {
            var hash = new HashCode();
            for (var i = 0; i < chaves; i++) hash.Add(linha[i]);
            return hash.ToHashCode();
        }
    }
}
```

- [ ] **Passo 5: a chave, desligada nos quatro lugares.**

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/OpcoesDaRentabilidade.cs`:

```diff
@@ -12,6 +12,12 @@ public sealed class OpcoesDaRentabilidade
     /// <summary>O %Desp roda ao mesmo tempo que a consulta principal, e o %LB−%DE é calculado na API.</summary>
     public bool PercentualEmParalelo { get; set; } = false;
 
+    /// <summary>
+    /// No comparativo, as consultas dos dois períodos rodam juntas; desligado, primeiro a do principal e depois a do comparado. Com o
+    /// <see cref="PercentualEmParalelo"/> são até quatro conexões por apuração. Só se liga depois de medido (<c>rt24</c>).
+    /// </summary>
+    public bool PeriodosEmParalelo { get; set; } = false;
+
     /// <summary>
     /// A partir de quantos meses-calendário o faturamento leva o hint <c>PARALLEL</c>, preso às tabelas dele; <c>0</c> desliga. O
     /// grau é o da seção <c>Oracle</c> (<see cref="Infrastructure.Persistence.OpcoesDeParalelismo"/>). O limiar é próprio porque
```

**Modificar** `api-new-kpi/appsettings.json`:

```diff
@@ -68,6 +68,7 @@
   "//_rentabilidade": "PercentualEmParalelo roda o %Desp junto da consulta principal. MesesParaParalelizar: a partir de quantos meses o faturamento leva o PARALLEL (grau da secao Oracle); 0 DESLIGA. LimiteDeLinhas: acima disso a apuracao para e a tela diz o que fazer; 0 DESLIGA. Leia docs/plataforma/PARALELISMO.md e docs/plataforma/DEPLOY_DOCKER.md.",
   "Rentabilidade": {
     "PercentualEmParalelo": true,
+    "PeriodosEmParalelo": false,
     "MesesParaParalelizar": 3,
     "LimiteDeLinhas": 100000
   }
```

**Modificar** `docker-compose.yml`:

```diff
@@ -19,6 +19,7 @@ services:
       Compressao__Habilitada: ${COMPRESSAO_HABILITADA:-true}
       # Os ganhos de tempo da Rentabilidade (docs/plataforma/PARALELISMO.md).
       Rentabilidade__PercentualEmParalelo: ${RENTABILIDADE_PERCENTUAL_EM_PARALELO:-true}
+      Rentabilidade__PeriodosEmParalelo: ${RENTABILIDADE_PERIODOS_EM_PARALELO:-false}
       Rentabilidade__MesesParaParalelizar: ${RENTABILIDADE_MESES_PARA_PARALELIZAR:-3}
       # O teto de linhas de uma apuração (docs/plataforma/DEPLOY_DOCKER.md).
       Rentabilidade__LimiteDeLinhas: ${RENTABILIDADE_LIMITE_DE_LINHAS:-100000}
```

**Modificar** `.env.docker.example`:

```diff
@@ -41,6 +41,10 @@ COMPRESSAO_HABILITADA=true
 # por apuracao). false volta a rodar um depois do outro. Ver docs/plataforma/PARALELISMO.md.
 RENTABILIDADE_PERCENTUAL_EM_PARALELO=true
 
+# Rentabilidade, comparativo: roda as consultas dos dois periodos juntas (ate quatro
+# conexoes por apuracao). false: uma depois da outra. Ver docs/plataforma/PARALELISMO.md.
+RENTABILIDADE_PERIODOS_EM_PARALELO=false
+
 # Rentabilidade: a partir de quantos meses o faturamento usa os processos de
 # GRAU_DE_PARALELISMO. 3 e o medido; 0 DESLIGA. Ver docs/plataforma/PARALELISMO.md.
 RENTABILIDADE_MESES_PARA_PARALELIZAR=3
```

- [ ] **Passo 6: o serviço.** Os passos 6 a 9 da apuração saem para `ApurarPeriodoAsync`, sem mudar de conta,
  e o comparativo os roda uma vez por período. Os acessos, o Exclusivo e o "hoje" são lidos antes, uma vez.

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/RentabilidadeService.cs`:

```diff
@@ -1,6 +1,5 @@
 using System.Globalization;
 using System.Runtime.CompilerServices;
-using System.Runtime.ExceptionServices;
 using Epoca.Kpi.Api.Application.Common;
 using Epoca.Kpi.Api.Application.Common.Bases;
 using Epoca.Kpi.Api.Application.Features.DreGerencial;
@@ -29,6 +28,8 @@ namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;
 /// <item>as regras da base da sessão (<see cref="Domain.Entities.RegrasDaBase.Aplicar"/>);</item>
 /// <item>a apuração, o rodapé e o resultado.</item>
 /// </list>
+/// <para>No comparativo, os passos 6 a 9 rodam uma vez por período (<see cref="ApurarPeriodoAsync"/>), com os acessos, o Exclusivo e o
+/// "hoje" lidos uma vez só; depois a <see cref="JuncaoDosPeriodos"/> põe as linhas lado a lado.</para>
 /// <para>Toda recusa vira um pacote <c>falha</c> com a razão, e nada toca o banco depois dela.</para>
 /// </summary>
 public sealed class RentabilidadeService
@@ -190,46 +191,40 @@ public sealed class RentabilidadeService
                 }
             }
 
-            var regras = _baseAtual.Base.Regras;
-
-            // 6. O %Desp, só com o acesso 17, antes da apuração (como na 9815). NULL segue null até o montador, que escreve
-            //    "PERC_LB - 0" (sPercDesp := '0', UBase.pas:15284-15297); na tela, o percentual é 0. Em paralelo, ele não
-            //    entra no SQL: fica para o passo 9, e o LB_DE é calculado aqui.
-            var sqlDoPercentual = acessos.VeDespesas ? regras.Aplicar(PercentualDeDespesas.Montar(pedido)) : null;
-            var emParalelo = sqlDoPercentual is not null && _opcoes.PercentualEmParalelo;
-            decimal? percentual = null;
-            if (sqlDoPercentual is not null && !emParalelo)
-                percentual = await _repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, cancellationToken);
-
-            // 7 e 8. O SQL, com o "hoje" de Brasília (decide entre pcest e pchistest) e as regras da base da sessão.
+            // 6 a 9. A apuração do período; no comparativo, dos dois, com o mesmo "hoje" de Brasília.
             var hoje = DateOnly.FromDateTime(HoraDeBrasilia.Em(_relogio.GetUtcNow()).DateTime);
-            var consulta = MontadorRentabilidade.Montar(pedido, acessos, hoje, new OpcoesDaMontagem(percentual, emParalelo, Hint(pedido)));
-            var sql = regras.Aplicar(consulta.Sql);
-
-            // 9. A apuração: as colunas de agrupamento (texto) e as métricas que a sessão vê, lidas por nome.
-            IReadOnlyList<Coluna> colunas =
-            [
-                .. pedido.Agrupamentos.SelectMany(d => d.Colunas.Select((nome, i) =>
-                    new Coluna(nome, CatalogoDeDimensoes.TituloDaColuna(d, i), TipoDeColuna.Texto, 0, null))),
-                .. consulta.Colunas,
-            ];
-            IReadOnlyList<object?[]> linhas;
-            if (emParalelo)
-                (percentual, linhas) = await ApurarEmParaleloAsync(sqlDoPercentual!, sql, colunas, cancellationToken);
+            var principal = pedido.SoDoPeriodo(new Periodo(pedido.Inicio, pedido.Fim));
+            if (pedido.Comparacao is not { } periodoComparado)
+            {
+                var unico = await ApurarPeriodoAsync(principal, acessos, hoje, cancellationToken);
+                return PacoteDaApuracao.Resultado(new ResultadoRentabilidadeDto(
+                    [.. unico.Colunas.Select(ColunaDto.De)], unico.Linhas, unico.Rodape, unico.PercentualDespesas, unico.EstoqueApuradoEm,
+                    FiltroAplicado(pedido, dto.FornecedorExclusivo), baseDaSessao));
+            }
+
+            var comparado = pedido.SoDoPeriodo(periodoComparado);
+            ApuracaoDoPeriodo a, b;
+            if (_opcoes.PeriodosEmParalelo)
+            {
+                (a, b) = await AoMesmoTempo.ExecutarAsync(
+                    ct => ApurarPeriodoAsync(principal, acessos, hoje, ct),
+                    ct => ApurarPeriodoAsync(comparado, acessos, hoje, ct),
+                    cancellationToken);
+            }
             else
-                linhas = await _repositorio.ApurarAsync(sql, colunas, cancellationToken);
+            {
+                a = await ApurarPeriodoAsync(principal, acessos, hoje, cancellationToken);
+                b = await ApurarPeriodoAsync(comparado, acessos, hoje, cancellationToken);
+            }
 
-            // 10. O rodapé e o resultado.
-            var rodape = RodapeDaRentabilidade.Calcular(colunas, linhas);
+            // 10. Lado a lado. As colunas são as mesmas nos dois: dependem dos acessos, do agrupamento e do tipo de análise, e não das
+            //     datas. Os rodapés já vieram prontos, de antes dos zeros da junção: o Pz. Médio é a média simples das linhas.
+            var junto = JuncaoDosPeriodos.Juntar(a.Colunas, a.Linhas, b.Linhas, _opcoes.LimiteDeLinhas);
+            var metricas = a.Colunas.Count(c => c.Tipo != TipoDeColuna.Texto);
             return PacoteDaApuracao.Resultado(new ResultadoRentabilidadeDto(
-                [.. colunas.Select(ColunaDto.De)],
-                linhas,
-                rodape,
-                // Com as 3 casas que o SQL recebeu ("0.000"): a tela mostra o número que entrou no %LB−%DE, não a divisão inteira.
-                acessos.VeDespesas ? LbMenosDespesas.Arredondar(percentual ?? 0m) : null,
-                consulta.EstoqueApuradoEm,
-                FiltroAplicado(pedido, dto.FornecedorExclusivo),
-                baseDaSessao));
+                [.. a.Colunas.Select(ColunaDto.De)], junto.Principal, a.Rodape, a.PercentualDespesas, a.EstoqueApuradoEm,
+                FiltroAplicado(pedido, dto.FornecedorExclusivo), baseDaSessao,
+                new ComparacaoDto(junto.Comparado, [.. b.Rodape.TakeLast(metricas)], b.PercentualDespesas, b.EstoqueApuradoEm)));
         }
         catch (Exception) when (cancellationToken.IsCancellationRequested)
         {
@@ -263,6 +258,50 @@ public sealed class RentabilidadeService
         }
     }
 
+    /// <summary>O que uma apuração devolve de um período: as colunas lidas, as linhas, o rodapé, o %Desp e a data do estoque.</summary>
+    private sealed record ApuracaoDoPeriodo(
+        IReadOnlyList<Coluna> Colunas, IReadOnlyList<object?[]> Linhas, IReadOnlyList<object?> Rodape,
+        decimal? PercentualDespesas, DateOnly? EstoqueApuradoEm);
+
+    /// <summary>Os passos 6 a 9, para um período: é a apuração normal, e o comparativo a roda duas vezes.</summary>
+    private async Task<ApuracaoDoPeriodo> ApurarPeriodoAsync(
+        PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, DateOnly hoje, CancellationToken cancellationToken)
+    {
+        var regras = _baseAtual.Base.Regras;
+
+        // 6. O %Desp, só com o acesso 17, antes da apuração (como na 9815). NULL segue null até o montador, que escreve
+        //    "PERC_LB - 0" (sPercDesp := '0', UBase.pas:15284-15297); na tela, o percentual é 0. Em paralelo, ele não
+        //    entra no SQL: fica para o passo 9, e o LB_DE é calculado aqui.
+        var sqlDoPercentual = acessos.VeDespesas ? regras.Aplicar(PercentualDeDespesas.Montar(pedido)) : null;
+        var emParalelo = sqlDoPercentual is not null && _opcoes.PercentualEmParalelo;
+        decimal? percentual = null;
+        if (sqlDoPercentual is not null && !emParalelo)
+            percentual = await _repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, cancellationToken);
+
+        // 7 e 8. O SQL, com o "hoje" (decide entre pcest e pchistest) e as regras da base da sessão.
+        var consulta = MontadorRentabilidade.Montar(pedido, acessos, hoje, new OpcoesDaMontagem(percentual, emParalelo, Hint(pedido)));
+        var sql = regras.Aplicar(consulta.Sql);
+
+        // 9. A apuração: as colunas de agrupamento (texto) e as métricas que a sessão vê, lidas por nome.
+        IReadOnlyList<Coluna> colunas =
+        [
+            .. pedido.Agrupamentos.SelectMany(d => d.Colunas.Select((nome, i) =>
+                new Coluna(nome, CatalogoDeDimensoes.TituloDaColuna(d, i), TipoDeColuna.Texto, 0, null))),
+            .. consulta.Colunas,
+        ];
+        IReadOnlyList<object?[]> linhas;
+        if (emParalelo)
+            (percentual, linhas) = await ApurarEmParaleloAsync(sqlDoPercentual!, sql, colunas, cancellationToken);
+        else
+            linhas = await _repositorio.ApurarAsync(sql, colunas, cancellationToken);
+
+        return new ApuracaoDoPeriodo(
+            colunas, linhas, RodapeDaRentabilidade.Calcular(colunas, linhas),
+            // Com as 3 casas que o SQL recebeu ("0.000"): a tela mostra o número que entrou no %LB−%DE, não a divisão inteira.
+            acessos.VeDespesas ? LbMenosDespesas.Arredondar(percentual ?? 0m) : null,
+            consulta.EstoqueApuradoEm);
+    }
+
     /// <summary>
     /// O hint do faturamento: sai quando o período toca <see cref="OpcoesDaRentabilidade.MesesParaParalelizar"/> meses-calendário
     /// ou mais; vai preso às tabelas do faturamento, com o grau e o liga/desliga do <see cref="OpcoesDeParalelismo"/>.
@@ -276,8 +315,7 @@ public sealed class RentabilidadeService
     }
 
     /// <summary>
-    /// O %Desp e a apuração ao mesmo tempo, cada um na própria conexão, e o LB_DE calculado aqui. A que falhar cancela a outra;
-    /// as duas terminam antes de o método sair, e o erro que sobe é o da que falhou primeiro — nunca o do nosso cancelamento.
+    /// O %Desp e a apuração ao mesmo tempo (<see cref="AoMesmoTempo"/>), cada um na própria conexão, e o LB_DE calculado aqui.
     /// </summary>
     private async Task<(decimal? Percentual, IReadOnlyList<object?[]> Linhas)> ApurarEmParaleloAsync(
         string sqlDoPercentual, string sql, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken)
@@ -287,36 +325,14 @@ public sealed class RentabilidadeService
         List<Coluna> lidas = [.. colunas.Where(c => c.Chave != "LB_DE")];
         lidas.AddRange(CatalogoDeColunas.Metricas.Where(m => m.Chave is "RECEITA_LIQUIDA" or "PERC_LB" && !lidas.Any(c => c.Chave == m.Chave)));
 
-        using var cancelamento = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
-        ExceptionDispatchInfo? primeiraFalha = null;
-        async Task<T> OuCancelarAOutra<T>(Func<Task<T>> consulta)
-        {
-            try
-            {
-                return await consulta();
-            }
-            catch (Exception e)
-            {
-                if (Interlocked.CompareExchange(ref primeiraFalha, ExceptionDispatchInfo.Capture(e), null) is null) cancelamento.Cancel();
-                throw;
-            }
-        }
-
-        var percentual = OuCancelarAOutra(() => _repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, cancelamento.Token));
-        var apuracao = OuCancelarAOutra(() => _repositorio.ApurarAsync(sql, lidas, cancelamento.Token));
-        try
-        {
-            await Task.WhenAll(percentual, apuracao);
-        }
-        catch
-        {
-            primeiraFalha!.Throw();
-        }
+        var (desp, apuradas) = await AoMesmoTempo.ExecutarAsync(
+            ct => _repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, ct),
+            ct => _repositorio.ApurarAsync(sql, lidas, ct),
+            cancellationToken);
 
-        var desp = await percentual;
         int receita = lidas.FindIndex(c => c.Chave == "RECEITA_LIQUIDA"), lb = lidas.FindIndex(c => c.Chave == "PERC_LB");
         var origem = colunas.Select(c => lidas.FindIndex(l => l.Chave == c.Chave)).ToArray(); // -1 = o LB_DE
-        var linhas = (await apuracao).Select(lida =>
+        var linhas = apuradas.Select(lida =>
         {
             object? lbDe = lida[receita] is decimal rl && lida[lb] is decimal percLb ? LbMenosDespesas.Calcular(rl, percLb, desp ?? 0m) : null;
             return origem.Select(i => i < 0 ? lbDe : lida[i]).ToArray();
@@ -329,7 +345,7 @@ public sealed class RentabilidadeService
     /// tem milhares de linhas e não diz mais do que o pedido, que o remonta.
     /// </summary>
     private const string Contexto =
-        "Base {Base}, matrícula {Matricula}, filiais {Filiais}, período {Inicio} a {Fim}, tipo {Tipo}, agrupamentos {Agrupamentos}.";
+        "Base {Base}, matrícula {Matricula}, filiais {Filiais}, período {Inicio:yyyy-MM-dd} a {Fim:yyyy-MM-dd}{Comparacao}, tipo {Tipo}, agrupamentos {Agrupamentos}.";
 
     private object?[] Argumentos(ApuracaoRentabilidadeDto dto, SessaoDaRentabilidade sessao) =>
     [
@@ -338,6 +354,7 @@ public sealed class RentabilidadeService
         string.Join(",", dto.Filiais ?? []),
         dto.Inicio,
         dto.Fim,
+        dto.Comparacao is { } c ? $" comparado com {c.Inicio:yyyy-MM-dd} a {c.Fim:yyyy-MM-dd}" : "",
         dto.TipoAnalise,
         string.Join(",", dto.Agrupamentos ?? []),
     ];
@@ -374,5 +391,6 @@ public sealed class RentabilidadeService
             f => f.Key,
             f => string.Join(CatalogoDeDimensoes.Por(f.Key)?.Filtro == TipoDeFiltro.Decimal ? ";" : ",", f.Value)),
         p.LimiteGrafico,
-        fornecedorExclusivo);
+        fornecedorExclusivo,
+        p.Comparacao is { } c ? new PeriodoDto(c.Inicio, c.Fim) : null);
 }
```

- [ ] **Passo 7: rodar e ver passar**, e depois os outros testes da API, porque o serviço mudou de forma.

```bash
dotnet run --no-cache docs/rotinas/9815-rentabilidade/validacao/rt25_comparativo.cs -p:BaseOutputPath="$TEMP/rt25/" | tail -1
```

Esperado: `rt25: tudo ok`.

```bash
V=docs/rotinas/9815-rentabilidade/validacao
um() { for t in "$@"; do f=$(ls $V/${t}_*.cs); dotnet run --no-cache "$f" -p:BaseOutputPath="$TEMP/$t/" | grep -E "^(rt[0-9]+:|✓)"; done; }
um rt04 rt05 rt06 rt07 rt08 rt09 & um rt10 rt11 rt12 rt13 rt16 & wait
```

Esperado: onze linhas, em uns 3 minutos: `rtNN: tudo ok`, menos o `rt04` (`rt04: tudo certo`) e o `rt13_opcoes`
(`✓ rt13b passou`).

- [ ] **Passo 8: a documentação da chave.**

**Modificar** `docs/plataforma/PARALELISMO.md`:

````diff
@@ -200,13 +200,14 @@ mesmas listas. A dc34 (o `LUCRO LIQUIDO` igual nas três análises) e a dc35 con
 
 ## Na Rentabilidade (rotina 9815, sub-aba 2.3)
 
-Duas chaves próprias, **as duas ligadas no `appsettings.json`** (23/12/2026). Sem a seção, valem os padrões do C#, que não
-ligam nada.
+Três chaves próprias. No `appsettings.json`, **as duas primeiras estão ligadas** (23/12/2026) e a `PeriodosEmParalelo`,
+**desligada**. Sem a seção, valem os padrões do C#, que não ligam nada.
 
 ```json
 "Rentabilidade": {
   "PercentualEmParalelo": true,
-  "MesesParaParalelizar": 3
+  "MesesParaParalelizar": 3,
+  "PeriodosEmParalelo": false
 }
 ```
 
@@ -221,14 +222,18 @@ ligam nada.
 - **`PercentualEmParalelo`** — o %Desp roda ao mesmo tempo que a consulta principal (duas conexões por apuração), e o
   %LB−%DE, que entrava no SQL como literal, passa a ser calculado na API (`LbMenosDespesas`). Se uma das consultas falha, a
   outra é cancelada. Sem o acesso 17 não há %Desp, e nada muda.
+- **`PeriodosEmParalelo`** — na comparação de períodos, as consultas dos dois períodos rodam juntas; desligada, primeiro a do
+  principal e depois a do comparado. Com o `PercentualEmParalelo`, são até quatro conexões por apuração, de um pool de 20 por
+  processo. Se uma falha, as outras são canceladas. O hint é decidido por período. **Só se liga depois de medida** com o
+  [rt24](../rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs), porque dobra a carga no banco durante a apuração.
 
 A mesma seção tem o `LimiteDeLinhas`, que não é de paralelismo: ver [DEPLOY_DOCKER.md](./DEPLOY_DOCKER.md).
 
 As medições estão em [TEMPO_DE_RESPOSTA.md](../rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md), "Onde vai o tempo".
 
 **Para reverter:** `false` e `0` no appsettings e reinicie a API; o SQL e a ordem das consultas voltam a ser os de antes. No
-container, o `docker-compose.yml` repassa as duas chaves (`RENTABILIDADE_PERCENTUAL_EM_PARALELO` e
-`RENTABILIDADE_MESES_PARA_PARALELIZAR`, no `.env`), e elas valem por cima do appsettings; o passo a passo está no
+container, o `docker-compose.yml` repassa as três chaves (`RENTABILIDADE_PERCENTUAL_EM_PARALELO`,
+`RENTABILIDADE_MESES_PARA_PARALELIZAR` e `RENTABILIDADE_PERIODOS_EM_PARALELO`, no `.env`), e elas valem por cima do appsettings; o passo a passo está no
 [TEMPO_DE_RESPOSTA.md](../rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md), "Como reverter". Para arrancar o `OpcoesDeParalelismo` (abaixo), tire antes o
 uso dele no `RentabilidadeService`.
 
````

**Modificar** `docs/plataforma/DEPLOY_DOCKER.md`:

```diff
@@ -52,6 +52,8 @@ Opcionais, com padrão já definido — só mexa se precisar:
   da consulta principal. `false` desliga. Ver [PARALELISMO.md](./PARALELISMO.md).
 - `RENTABILIDADE_MESES_PARA_PARALELIZAR` (padrão `3`): a partir de quantos meses o faturamento
   da Rentabilidade usa o paralelismo do Oracle. `0` desliga. Ver [PARALELISMO.md](./PARALELISMO.md).
+- `RENTABILIDADE_PERIODOS_EM_PARALELO` (padrão `false`): na comparação de períodos, as consultas dos dois
+  períodos rodam juntas. Só ligue depois de medir. Ver [PARALELISMO.md](./PARALELISMO.md).
 - `RENTABILIDADE_LIMITE_DE_LINHAS` (padrão `100000`): quantas linhas uma apuração da Rentabilidade
   pode ter. Passou disso, ela para e a tela diz o que fazer (agrupar por menos campos, ou reduzir o
   período ou as filiais); nunca sai resultado cortado. Protege a memória da API e do navegador. `0`
```

**Modificar** `docs/rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md`:

```diff
@@ -215,4 +215,5 @@ lado do `docker-compose.yml` e `docker compose up -d api`. A variável vale por
 |---|---|---|
 | `Rentabilidade:PercentualEmParalelo: false` | `RENTABILIDADE_PERCENTUAL_EM_PARALELO=false` | o %Desp volta a rodar antes da principal, em série, e o %LB−%DE volta a entrar no SQL; uma conexão por vez |
 | `Rentabilidade:MesesParaParalelizar: 0` | `RENTABILIDADE_MESES_PARA_PARALELIZAR=0` | o faturamento da Rentabilidade vai sem hint em qualquer período |
+| `Rentabilidade:PeriodosEmParalelo: false` (o padrão) | `RENTABILIDADE_PERIODOS_EM_PARALELO=false` | na comparação de períodos, a consulta do principal e depois a do comparado |
 | `Oracle:GrauDeParalelismo: 1` | `GRAU_DE_PARALELISMO=1` | nenhum hint é gerado, **nem na Rentabilidade nem na DRE**; o %Desp em paralelo continua |
```

- [ ] **Passo 9: checkpoint.** `git status --short` e a saída do passo 7. Mensagem, se houver commit:
  `feat(rentabilidade): a API apura dois períodos e junta as linhas`.

---

### Tarefa 3: a API guarda as colunas escolhidas

A gravação por usuário já existe (`TAB_WEB_PREFERENCIA_TELA`); falta a tela na lista.

**Arquivos:**
- Modificar: `api-new-kpi/Application/Features/Preferencias/PreferenciasService.cs`
- Modificar: `docs/plataforma/validacao/pr2_preferencias_na_api.cs`
- Modificar: `docs/plataforma/PREFERENCIAS.md`

**Interfaces:**
- Produz: `GET` e `POST /api/preferencias/rentabilidade`, com o documento
  `{ "comparativo": { "colunas": ["RECEITA_BRUTA", …] } }`. Mandar `"colunas": null` apaga a chave
  (`JSON_MERGEPATCH`): volta a valer o padrão.

- [ ] **Passo 1: escrever os casos que falham**, no teste que a plataforma já tem.

**Modificar** `docs/plataforma/validacao/pr2_preferencias_na_api.cs`:

```diff
@@ -44,6 +44,13 @@ var a2 = await sa.SalvarAsync(144, "outra-tela", Json("""{"exibicao":{"av":false
 Conferir("GET recusado como validação", a1.Falha && a1.TipoErro == ResultErrorType.Validacao);
 Conferir("POST recusado como validação", a2.Falha && a2.TipoErro == ResultErrorType.Validacao);
 Conferir("o repositório não foi chamado", ra.Leituras == 0 && ra.Gravacoes.Count == 0);
+var (sr, rr) = Montar(ligada: true, guardado: """{"comparativo":{"colunas":["QDE"]}}""");
+var r1 = await sr.ObterAsync(144, "rentabilidade");
+var r2 = await sr.SalvarAsync(144, "rentabilidade", Json("""{"comparativo":{"colunas":null}}"""));
+Conferir("a Rentabilidade lê as colunas da comparação",
+    r1.Sucesso && r1.Valor.GetProperty("comparativo").GetProperty("colunas")[0].GetString() == "QDE");
+Conferir("… e grava na linha dela, com o null que restaura o padrão", r2.Sucesso && rr.Gravacoes.Count == 1
+    && rr.Gravacoes[0] == (144, "rentabilidade", """{"comparativo":{"colunas":null}}"""));
 
 Console.WriteLine("B — corpo que não é objeto JSON: recusado");
 foreach (var corpo in new[] { "[1,2]", "\"texto\"", "42", "null", "true" })
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
dotnet run --no-cache docs/plataforma/validacao/pr2_preferencias_na_api.cs -p:BaseOutputPath="$TEMP/pr2/"
```

Esperado: `✗ pr2: 3 falha(s)`. Duas são as novas (`a Rentabilidade lê as colunas da comparação` e
`… e grava na linha dela, com o null que restaura o padrão`). A terceira, `o Minas Rural não grava (a tabela não
existe lá)`, **já falha hoje** e não é deste plano: o commit `a95215f` ligou o `PreferenciasNoBanco` do Minas
Rural, e o teste ainda espera desligado. Fica como está até o Gabriel dizer se a tabela foi criada lá.

- [ ] **Passo 3: pôr a tela na lista.**

**Modificar** `api-new-kpi/Application/Features/Preferencias/PreferenciasService.cs`:

```diff
@@ -31,6 +31,7 @@ public sealed class PreferenciasService
     public static readonly IReadOnlySet<string> Telas = new HashSet<string>(StringComparer.Ordinal)
     {
         "dre-gerencial",
+        "rentabilidade",
     };
 
     private readonly IPreferenciasRepository _repositorio;
```

- [ ] **Passo 4: rodar e ver passar.** O mesmo comando do passo 2.

Esperado: `✗ pr2: 1 falha(s)`, só a do Minas Rural, que já existia. As duas novas saem com `ok`.

- [ ] **Passo 5: a documentação.**

**Modificar** `docs/plataforma/PREFERENCIAS.md`:

````diff
@@ -15,7 +15,7 @@ grant, sinônimo e conferência: [pr0](validacao/pr0_tab_web_preferencia_tela.sq
 | Coluna | |
 |---|---|
 | `MATRICULA` | `PCEMPR.MATRICULA`, vinda do token. Sem FK, de propósito (como a `TAB_WEB_CENTROC_FORNEC`) |
-| `TELA` | a rota da tela: `dre-gerencial` |
+| `TELA` | a rota da tela: `dre-gerencial` ou `rentabilidade` |
 | `PREFERENCIAS` | `CLOB` com check `IS JSON` |
 | `DTCADASTRO` · `DTALTERACAO` | a primeira gravação e a última |
 
@@ -42,6 +42,13 @@ Uma seção por assunto. Só o que a pessoa mexeu fica gravado; o resto segue o
 
 `ordem` e `filtros` estão **reservadas**: nenhum código as lê ou grava ainda.
 
+A Rentabilidade tem uma seção só: as métricas marcadas no botão Colunas da comparação de períodos, pelas chaves da API. Sem
+ela, ou com `null`, valem as seis iniciais.
+
+```json
+{ "comparativo": { "colunas": ["RECEITA_BRUTA", "RECEITA_LIQUIDA", "LB"] } }
+```
+
 ## A API
 
 | Rota | |
````

- [ ] **Passo 6: checkpoint.** Mensagem, se houver commit:
  `feat(preferencias): a Rentabilidade guarda as colunas da comparação`.

---

### Tarefa 4: o pedido com dois períodos, no front

Só lógica, sem tela: as regras dos atalhos, o segundo período que acompanha o primeiro, as recusas ditas
antes de pedir e o que vai à API.

**Arquivos:**
- Modificar: `client-new-kpi/types/rentabilidade.ts`
- Criar: `client-new-kpi/lib/periodoComparado.ts`
- Criar: `client-new-kpi/lib/rentabilidade/pedidoComparado.ts`
- Modificar: `client-new-kpi/lib/rentabilidade/pedido.ts`
- Modificar: `client-new-kpi/lib/rentabilidade/painel.ts`
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt19_pedido_e_fluxo.mjs`
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs`
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt26_periodo_comparado.mjs`

**Interfaces:**
- Consome: `AtalhoPeriodo` de `lib/periodos.ts` e `atalhosDaRentabilidade(hoje)` de
  `lib/rentabilidade/periodo.ts` (já existem); os nomes dos campos da tarefa 2.
- Produz (`lib/periodoComparado.ts`, sem nada da Rentabilidade, para o Dashboard poder usar):
  - `type RegraRelativa = "mes-anterior" | "anterior" | "ano-anterior"`
  - `periodoRelativo(inicio, fim, regra): Intervalo | null` · `periodoSugerido(inicio, fim): Intervalo | null`
  - `atalhosDoComparado(inicio, fim, fixos): AtalhoPeriodo[]` · `avisoDeDuracoes(principal, comparado): string | null`
- Produz (`lib/rentabilidade/pedidoComparado.ts`): `SEM_COMPARACAO`, `comparando(pedido)`,
  `ligarComparacao(pedido)`, `desligarComparacao(pedido)`, `mudarPeriodo(pedido, datas)`,
  `mudarComparado(pedido, datas)`, `escolherComparado(pedido, inicio, fim, id)`,
  `atalhosDaComparacao(pedido, hoje?)`, `impedimentoDaComparacao(pedido, dimensoes)`.
- Produz (tipos): `ApuracaoRentabilidade.comparacao: ComparacaoDoPedido | null` e
  `ResultadoRentabilidade.comparacao: ComparacaoDoResultado | null`.
- Muda: `impedimento(pedido, acessos, dimensoes = [])` — o terceiro argumento é para dizer a dimensão pelo
  nome.

- [ ] **Passo 1: escrever os testes que falham.** O `rt26` traz os casos do Dashboard DRE, os exemplos da
  spec §5.1 e o ano digitado tecla a tecla (**foco da revisão nº 2**), e confere que as dimensões recusadas
  são as da API.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt26_periodo_comparado.mjs`:

```js
/**
 * rt26 — o segundo período da comparação, sem navegador e sem API (ESPECIFICACAO_COMPARATIVO §5.1): os atalhos
 * relativos, o segundo período que acompanha o primeiro, o aviso de durações e o que a tela repete da API.
 *
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt26_periodo_comparado.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { atalhosDoComparado, avisoDeDuracoes, periodoRelativo, periodoSugerido } from "../../../../client-new-kpi/lib/periodoComparado.ts";
import {
  SEM_COMPARACAO,
  atalhosDaComparacao,
  comparando,
  desligarComparacao,
  escolherComparado,
  ligarComparacao,
  mudarComparado,
  mudarPeriodo,
} from "../../../../client-new-kpi/lib/rentabilidade/pedidoComparado.ts";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};
const datas = (p) => (p ? `${p.inicio}..${p.fim}` : null);

// ── As três regras relativas ─────────────────────────────────────────────────────────────
for (const [inicio, fim, regra, esperado, oque] of [
  // Os casos do Dashboard DRE (`dd1_filtros_do_dashboard.mjs`, na test/testes-ian).
  ["2026-07-01", "2026-07-31", "anterior", "2026-06-01..2026-06-30", "um mês inteiro"],
  ["2026-07-01", "2026-09-30", "anterior", "2026-04-01..2026-06-30", "um trimestre"],
  ["2026-01-01", "2026-02-28", "anterior", "2025-11-01..2025-12-31", "dois meses, cruzando o ano"],
  ["2025-12-01", "2026-11-30", "anterior", "2024-12-01..2025-11-30", "doze meses"],
  ["2026-01-10", "2026-02-05", "anterior", "2025-12-14..2026-01-09", "intervalo quebrado: a mesma duração"],
  ["2026-07-01", "2026-07-31", "ano-anterior", "2025-07-01..2025-07-31", "o mesmo mês"],
  ["2024-02-01", "2024-02-29", "ano-anterior", "2023-02-01..2023-02-28", "fevereiro bissexto → 28"],
  ["2025-02-01", "2025-02-28", "ano-anterior", "2024-02-01..2024-02-29", "28 → fevereiro bissexto inteiro"],
  ["2026-03-10", "2026-03-20", "ano-anterior", "2025-03-10..2025-03-20", "dias soltos"],
  // Os exemplos da especificação.
  ["2026-10-15", "2026-11-14", "anterior", "2026-09-14..2026-10-14", "15/10–14/11: 31 dias antes"],
  ["2026-11-01", "2026-11-30", "mes-anterior", "2026-10-01..2026-10-31", "mês inteiro → mês inteiro"],
  ["2026-12-01", "2026-12-22", "mes-anterior", "2026-11-01..2026-11-22", "mês incompleto → os mesmos dias"],
  ["2026-03-15", "2026-03-31", "mes-anterior", "2026-02-15..2026-02-28", "até o último dia que existir"],
  ["2026-03-30", "2026-03-31", "mes-anterior", "2026-02-28..2026-02-28", "os dois dias que não existem viram o último"],
  ["2026-01-05", "2026-01-05", "mes-anterior", "2025-12-05..2025-12-05", "um dia, cruzando o ano"],
  ["2026-10-15", "2026-11-14", "mes-anterior", null, "passa de um mês: o mês anterior não se aplica"],
]) {
  eq(datas(periodoRelativo(inicio, fim, regra)), esperado, `${regra} de ${inicio} a ${fim}: ${oque}`);
}
for (const [inicio, fim, oque] of [
  [null, "2026-11-30", "sem início"],
  ["2026-11-01", null, "sem fim"],
  ["", "", "vazios"],
  ["2026-11-30", "2026-11-01", "invertido"],
]) {
  for (const regra of ["mes-anterior", "anterior", "ano-anterior"]) eq(periodoRelativo(inicio, fim, regra), null, `${regra}: ${oque}`);
}
eq(datas(periodoSugerido("2026-11-01", "2026-11-30")), "2026-10-01..2026-10-31", "sugestão: o mês anterior");
eq(datas(periodoSugerido("2026-07-01", "2026-09-30")), "2026-04-01..2026-06-30", "sugestão com mais de um mês: o período anterior");

// ── O segundo período acompanha o primeiro ───────────────────────────────────────────────
const pedido = {
  filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30", tipoAnalise: "faturamento", situacaoVenda: [],
  clienteEspecial: "nao", fCont: false, deduzirDevolucao: true, ckt: false, tiposCliente: ["F", "J"], tiposVenda: [1],
  agrupamentos: ["rca"], filtros: {}, limiteGrafico: 10, fornecedorExclusivo: false, comparacao: null,
};
{
  ok(!comparando(pedido) && !comparando({ ...pedido, comparacao: undefined }), "sem comparação, ou sem o campo: período único");
  const ligado = ligarComparacao(pedido);
  eq(ligado.comparacao, { inicio: "2026-10-01", fim: "2026-10-31", regra: "mes-anterior" }, "ligar: o mês anterior");
  eq(pedido.comparacao, null, "o pedido original não muda");
  eq(ligarComparacao(ligado), ligado, "ligar de novo não refaz o segundo período");
  eq(desligarComparacao(ligado).comparacao, null, "desligar: o segundo sai do pedido");

  const trimestre = mudarPeriodo(ligado, { inicio: "2026-07-01", fim: "2026-09-30" });
  eq(datas(trimestre.comparacao), "2026-04-01..2026-06-30", "o primeiro passou de um mês: vale o período anterior");
  eq(datas(mudarPeriodo(trimestre, { inicio: "2026-09-01" }).comparacao), "2026-08-01..2026-08-31", "voltou a um mês: o mês anterior");

  const vazio = ligarComparacao({ ...pedido, inicio: null, fim: null });
  eq(vazio.comparacao, { inicio: null, fim: null, regra: "mes-anterior" }, "ligar sem datas: o segundo fica vazio");
  const meio = mudarPeriodo(vazio, { inicio: "2026-12-01" });
  eq(datas(meio.comparacao), "null..null", "com uma data só, continua vazio");
  eq(datas(mudarPeriodo(meio, { fim: "2026-12-22" }).comparacao), "2026-11-01..2026-11-22", "completou o primeiro: preenche");

  const apagado = mudarPeriodo(ligado, { fim: null });
  eq([apagado.fim, datas(apagado.comparacao)], [null, "2026-10-01..2026-10-31"], "apagar uma data do primeiro não mexe no segundo");
  eq(datas(mudarPeriodo(ligado, { inicio: "2026-12-01" }).comparacao), "2026-10-01..2026-10-31", "invertido no meio da digitação: idem");

  const digitado = mudarComparado(ligado, { inicio: "2026-10-10" });
  eq(digitado.comparacao, { inicio: "2026-10-10", fim: "2026-10-31", regra: "fixo" }, "digitar uma data no segundo o prende");
  eq(mudarPeriodo(digitado, { inicio: "2026-12-01", fim: "2026-12-22" }).comparacao, digitado.comparacao, "… e ele não acompanha mais");

  const ano = escolherComparado(digitado, "2025-11-01", "2025-11-30", "ano-anterior");
  eq(datas(mudarPeriodo(ano, { inicio: "2026-12-01", fim: "2026-12-31" }).comparacao), "2025-12-01..2025-12-31", "atalho relativo volta a acompanhar, pela regra dele");
  const fixo = escolherComparado(ligado, "2025-01-01", "2025-12-31", "ano-passado");
  eq(mudarPeriodo(fixo, { inicio: "2026-12-01", fim: "2026-12-31" }).comparacao, { inicio: "2025-01-01", fim: "2025-12-31", regra: "fixo" }, "atalho fixo não acompanha");
}
// O campo de data manda cada tecla do ano: "0002", "0020", "0202" e só então "2026".
for (const a of ["0001", "0002", "0020", "0202"]) {
  const meio = mudarPeriodo(ligarComparacao(pedido), { inicio: `${a}-11-01`, fim: `${a}-11-30` });
  ok(/^\d{4}-10-01\.\.\d{4}-10-31$/.test(datas(meio.comparacao)), `ano ${a} no meio da digitação: datas válidas (${datas(meio.comparacao)})`);
  eq(datas(mudarPeriodo(meio, { inicio: "2026-11-01", fim: "2026-11-30" }).comparacao), "2026-10-01..2026-10-31", `… e o fim da digitação acerta`);
}
eq(datas(periodoRelativo("0002-01-10", "0002-02-05", "anterior")), "0001-12-14..0002-01-09", "ano de um algarismo não vira 1902");

// ── Os atalhos do segundo período ────────────────────────────────────────────────────────
{
  const hoje = new Date(2026, 11, 22, 10, 0);
  const lista = (p) => atalhosDaComparacao(p, hoje).map((a) => `${a.rotulo}: ${a.dataInicio}..${a.dataFim}`);
  eq(lista({ ...pedido, inicio: "2026-12-01", fim: "2026-12-22" }), [
    "Mês anterior: 2026-11-01..2026-11-22",
    "Período anterior: 2026-11-09..2026-11-30",
    "Mesmo período do ano anterior: 2025-12-01..2025-12-22",
    "Ontem: 2026-12-21..2026-12-21",
    "Mês atual: 2026-12-01..2026-12-22",
    "Mês passado: 2026-11-01..2026-11-30",
    "Últimos 3 meses: 2026-09-01..2026-11-30",
    "Ano passado: 2025-01-01..2025-12-31",
  ], "mês incompleto: os três relativos, e depois os fixos");
  eq(lista(pedido).slice(0, 3), [
    "Mês anterior: 2026-10-01..2026-10-31",
    "Mesmo período do ano anterior: 2025-11-01..2025-11-30",
    "Ontem: 2026-12-21..2026-12-21",
  ], "mês inteiro: o período anterior seria o mesmo mês, e some");
  eq(lista({ ...pedido, inicio: "2026-01-01", fim: "2026-12-31" }).filter((a) => a.includes("2025-01-01..2025-12-31")),
    ["Período anterior: 2025-01-01..2025-12-31"], "ano inteiro: sem repetir o ano anterior nem o Ano passado");
  eq(lista({ ...pedido, inicio: null, fim: null })[0], "Ontem: 2026-12-21..2026-12-21", "sem o primeiro período: só os fixos");
  eq(atalhosDoComparado("2026-11-01", "2026-11-30", []).map((a) => a.id), ["mes-anterior", "ano-anterior"], "sem fixos: só os relativos");
}

// ── O aviso de durações ──────────────────────────────────────────────────────────────────
const p = (inicio, fim) => ({ inicio, fim });
eq(avisoDeDuracoes(p("2026-12-01", "2026-12-22"), p("2026-11-01", "2026-11-30")),
  "Os períodos têm durações diferentes: 22 dias contra 30.", "22 contra 30");
eq(avisoDeDuracoes(p("2026-12-01", "2026-12-01"), p("2026-11-01", "2026-11-30")),
  "Os períodos têm durações diferentes: 1 dia contra 30.", "um dia, no singular");
eq(avisoDeDuracoes(p("2026-11-01", "2026-11-30"), p("2026-10-01", "2026-10-31")), null, "meses inteiros em igual número: sem aviso");
eq(avisoDeDuracoes(p("2026-07-01", "2026-09-30"), p("2026-04-01", "2026-06-30")), null, "trimestre contra trimestre: idem");
ok(avisoDeDuracoes(p("2026-07-01", "2026-09-30"), p("2026-11-01", "2026-11-30")) !== null, "três meses contra um: avisa");
eq(avisoDeDuracoes(p("2026-12-01", "2026-12-22"), p("2026-11-09", "2026-11-30")), null, "a mesma duração: sem aviso");
eq(avisoDeDuracoes(p("2026-12-01", null), p("2026-11-09", "2026-11-30")), null, "falta uma data: sem aviso");
eq(avisoDeDuracoes(p("2026-12-22", "2026-12-01"), p("2026-11-09", "2026-11-30")), null, "invertido: sem aviso (a recusa é outra)");

// ── O que a tela repete da API ───────────────────────────────────────────────────────────
{
  const aqui = path.dirname(fileURLToPath(import.meta.url));
  const catalogo = path.resolve(aqui, "../../../../api-new-kpi/Application/Features/Rentabilidade/CatalogoDeDimensoes.cs");
  const dimensoes = readFileSync(catalogo, "utf8");
  const constantes = Object.fromEntries([...dimensoes.matchAll(/public const string (\w+) = "(\w+)";/g)].map((m) => [m[1], m[2]]));
  const corpo = /SemComparacao \{ get; \} =[^{]*\{([^}]*)\}/.exec(dimensoes)?.[1] ?? "";
  eq([...corpo.matchAll(/\w+/g)].map((m) => constantes[m[0]]).sort(), [...SEM_COMPARACAO].sort(), "as dimensões sem comparação são as da API");
}

console.log(`✓ rt26 passou — ${n} conferências`);
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt19_pedido_e_fluxo.mjs`:

```diff
@@ -75,6 +75,7 @@ eq([padrao.fCont, padrao.ckt, padrao.fornecedorExclusivo], [false, false, false]
 eq(padrao.situacaoVenda, [], "padrão: situação da venda sem filtro");
 eq(padrao.agrupamentos, [], "padrão: nenhum agrupamento (a pessoa escolhe)");
 eq([padrao.inicio, padrao.fim], [null, null], "padrão: sem período (é obrigatório e a pessoa informa)");
+eq(padrao.comparacao, null, "padrão: um período só");
 eq(padrao.filiais, ["7"], "uma filial só na sessão: já vem marcada");
 eq(padrao.filtros, { rca: "123" }, "o filtro travado já entra no pedido");
 // Os padrões da API, não constantes do front: mudar o /opcoes muda o pedido.
@@ -105,6 +106,15 @@ eq(pedidoPesado({ ...base, filiais: ["7", "8"], inicio: null, fim: null }), null
   ok(/filial/.test(dois) && /NF/.test(dois), "os dois motivos juntos aparecem no mesmo aviso");
 }
 
+{
+  // Na comparação os meses dos dois períodos se somam: são duas consultas.
+  const nov = { ...base, inicio: "2026-11-01", fim: "2026-11-30", comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } };
+  ok(/dois períodos/.test(pedidoPesado({ ...nov, filiais: ["7", "8"] })), "duas filiais, novembro contra outubro: aviso que cita os dois períodos");
+  eq(pedidoPesado({ ...nov, filiais: ["7"] }), null, "uma filial, novembro contra outubro: sem aviso");
+  eq(pedidoPesado({ ...nov, filiais: ["7", "8"], comparacao: { inicio: null, fim: null } }), null,
+    "o segundo período ainda vazio: sem aviso (a validação é outra)");
+}
+
 // ── lerNdjson genérico: ordem e pacote partido ──────────────────────────────────────────
 const tres = '{"tipo":"inicio","dados":{"base":{"id":"Epoca","rotulo":"Época Distribuição"}}}\n{"tipo":"aguarde","dados":{"segundos":15}}\n{"tipo":"falha","dados":{"mensagem":"x"}}\n';
 eq((await lerTudo(lerNdjson(fluxoDeBytes([tres])))).map((p) => p.tipo), ["inicio", "aguarde", "falha"], "três pacotes na ordem");
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs`:

```diff
@@ -206,6 +206,29 @@ eq(impedimento({ ...r01, inicio: null }, acessos), "Informe o período.", "sem i
 eq(impedimento({ ...r01, fim: "" }, acessos), "Informe o período.", "fim apagado no campo");
 eq(impedimento({ ...r01, inicio: "2026-12-01" }, acessos), "O fim do período não pode ser anterior ao início.", "fim antes do início");
 eq(impedimento({ ...r01, agrupamentos: [] }, acessos), "Marque ao menos um agrupamento.", "sem agrupamento");
+{
+  // A comparação de períodos: as recusas da API, ditas antes de pedir.
+  const vs = (comparacao, mais = {}) => impedimento({ ...r01, inicio: "2026-11-01", fim: "2026-11-30", comparacao, ...mais }, acessos, dimensoes);
+  const outubro = { inicio: "2026-10-01", fim: "2026-10-31" };
+  eq(vs(outubro), null, "novembro contra outubro: pode apurar");
+  eq(vs({ inicio: "2026-11-15", fim: "2026-12-31" }), null, "dias em comum e durações diferentes: pode");
+  eq(vs({ inicio: null, fim: null }), "Informe as duas datas do período de comparação.", "o segundo vazio");
+  eq(vs({ inicio: "2026-10-01", fim: "" }), "Informe as duas datas do período de comparação.", "uma data só");
+  eq(vs({ inicio: "2026-10-31", fim: "2026-10-01" }), "O fim do período de comparação não pode ser anterior ao início.", "invertido");
+  eq(vs({ inicio: "2026-11-01", fim: "2026-11-30" }), "Os dois períodos são iguais: escolha outro período para comparar.", "iguais");
+  for (const chave of ["data", "pedido", "nf"]) {
+    eq(vs(outubro, { agrupamentos: ["rca", chave] }),
+      `Na comparação de períodos não há agrupamento por ${porChave[chave].rotulo}: quase nada se repete nos dois períodos. Desmarque-o, ou apure um período só.`,
+      `agrupado por ${chave}`);
+    eq(vs(null, { agrupamentos: ["rca", chave] }), null, `num período só, por ${chave} apura`);
+  }
+  eq(vs(outubro, { inicio: null }), "Informe o período.", "falta o primeiro: ele vem antes");
+}
+{
+  const envio = pedidoParaEnvio({ ...r01, comparacao: { inicio: "2026-10-01", fim: "2026-10-31", regra: "mes-anterior" } }, acessos);
+  eq(envio.comparacao, { inicio: "2026-10-01", fim: "2026-10-31" }, "para a API vão só as datas do segundo período");
+  eq(pedidoParaEnvio(r01, acessos).comparacao, null, "sem comparação: null");
+}
 ok(/fornecedor/i.test(impedimento(r01, { ...acessos, filtrosTravados: { fornecedor: "" } }) ?? ""),
   "fornecedor travado vazio (sem o acesso 10 e PCLIB 3 vazio): impede, dizendo que não há fornecedor liberado");
 eq(impedimento(r01, { ...acessos, filtrosTravados: { fornecedor: "197,198" } }), null, "fornecedor travado com códigos: apura");
@@ -454,6 +477,11 @@ eq(catalogo.filter((d) => rotuloCurto(d.rotulo) !== d.rotulo).map((d) => d.chave
   for (const [campo, valor] of Object.entries(escalares)) ok(!mesmoPedido(base, { ...base, [campo]: valor }), `${campo} diferente: mudou`);
   // O gráfico é desenhado na tela, com o limite de agora: mudar o limite não pede nova apuração.
   ok(mesmoPedido(base, { ...base, limiteGrafico: 25 }), "colunas no gráfico: não é mudança de apuração");
+  const vs = { ...base, comparacao: { inicio: "2026-10-01", fim: "2026-10-31", regra: "mes-anterior" } };
+  ok(!mesmoPedido(base, vs) && !mesmoPedido(vs, base), "ligar ou desligar a comparação: mudou");
+  ok(mesmoPedido(vs, { ...vs, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } }), "as mesmas datas, vindas de outra regra: não mudou");
+  ok(!mesmoPedido(vs, { ...vs, comparacao: { ...vs.comparacao, fim: "2026-10-30" } }), "outra data no segundo período: mudou");
+  ok(mesmoPedido({ ...base, comparacao: null }, { ...base, comparacao: undefined }), "null e ausente são o mesmo");
 
   // Correção da 20c (M-3): o aviso compara o significado, como o balão das opções. Nos tipos de
   // cliente e na situação da venda, nenhum marcado e todos marcados são o mesmo filtro — desmarcar
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
for t in rt19_pedido_e_fluxo rt20_resumo_e_painel rt26_periodo_comparado; do
  node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/$t.mjs &
done; wait
```

Esperado: o `rt19` para em `padrão: um período só`; o `rt20`, em `o segundo vazio`; e o `rt26`, em
`Cannot find module` com `periodoComparado.ts`.

- [ ] **Passo 3: os tipos.**

**Modificar** `client-new-kpi/types/rentabilidade.ts`:

```diff
@@ -11,6 +11,19 @@ export interface BaseDaSessao {
   rotulo: string;
 }
 
+/**
+ * O período de comparação do pedido (`PeriodoDto`); as datas são `null` até a pessoa informar.
+ *
+ * `regra` é só da tela, e não vai à API: diz se o segundo período acompanha o primeiro (o atalho
+ * relativo de onde ele veio) ou ficou onde a pessoa o pôs (`"fixo"`). Ver
+ * `lib/rentabilidade/pedidoComparado.ts`.
+ */
+export interface ComparacaoDoPedido {
+  inicio: string | null;
+  fim: string | null;
+  regra?: "mes-anterior" | "anterior" | "ano-anterior" | "fixo";
+}
+
 /** O pedido de apuração (`ApuracaoRentabilidadeDto`). Período `null` até a pessoa informar. */
 export interface ApuracaoRentabilidade {
   filiais: string[];
@@ -35,6 +48,8 @@ export interface ApuracaoRentabilidade {
   filtros: Record<string, string>;
   limiteGrafico: number;
   fornecedorExclusivo: boolean;
+  /** O segundo período, na comparação; `null` na apuração de um período só. */
+  comparacao: ComparacaoDoPedido | null;
 }
 
 /** `tipo` da coluna: `texto` (agrupamento), `valor`, `percentual`, `quantidade` ou `dias`. */
@@ -62,6 +77,19 @@ export interface ResultadoRentabilidade {
   estoqueApuradoEm: string | null;
   filtroAplicado: ApuracaoRentabilidade;
   base: BaseDaSessao;
+  /** O segundo período; `null` na apuração de um período só. */
+  comparacao: ComparacaoDoResultado | null;
+}
+
+/**
+ * O segundo período do resultado (`ComparacaoDto`): só as métricas, na ordem delas em `colunas`. A
+ * linha `i` é a mesma linha `i` de `linhas`, no outro período.
+ */
+export interface ComparacaoDoResultado {
+  linhas: CelulaRentabilidade[][];
+  rodape: CelulaRentabilidade[];
+  percentualDespesas: number | null;
+  estoqueApuradoEm: string | null;
 }
 
 export interface FilialRentabilidade {
```

- [ ] **Passo 4: as regras de data.** Tudo em UTC, porque aqui só há dias de calendário, e com
  `setUTCFullYear`: o `Date.UTC` soma 1900 a um ano de 0 a 99, por onde o campo de data passa enquanto a
  pessoa digita.

**Criar** `client-new-kpi/lib/periodoComparado.ts`:

```ts
import type { AtalhoPeriodo } from "@/lib/periodos";

/**
 * O segundo período de uma comparação, tirado do primeiro: as três regras relativas e o aviso de
 * durações diferentes. Sem React e sem rede, para o `rt26` provar no Node.
 *
 * "Período anterior" e "Mesmo período do ano anterior" são as regras do Dashboard DRE (`baseDe`, na
 * `test/testes-ian`), com os mesmos casos de teste. A função mora em `lib/`, e não na pasta da
 * Rentabilidade, para o Dashboard poder importá-la quando as branches se encontrarem.
 */

export interface Intervalo {
  inicio: string;
  fim: string;
}

export type RegraRelativa = "mes-anterior" | "anterior" | "ano-anterior";

interface Dia {
  a: number;
  m: number;
  d: number;
}

const UM_DIA = 86_400_000;

function lerDia(iso: string | null | undefined): Dia | null {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return p ? { a: Number(p[1]), m: Number(p[2]), d: Number(p[3]) } : null;
}

/** Em UTC de ponta a ponta: aqui só há dias de calendário, e o fuso não pode mover nenhum. */
function instante({ a, m, d }: Dia): number {
  const t = new Date(0);
  // `setUTCFullYear`, e não `Date.UTC`: este soma 1900 a um ano de 0 a 99, e o campo de data passa
  // por anos assim enquanto a pessoa digita.
  t.setUTCFullYear(a, m - 1, d);
  return t.getTime();
}

function doInstante(ms: number): Dia {
  const t = new Date(ms);
  return { a: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

const iso = ({ a, m, d }: Dia): string =>
  `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const ultimoDiaDoMes = (a: number, m: number): number => doInstante(instante({ a, m: m + 1, d: 0 })).d;

const fimDoMes = ({ a, m }: Dia): Dia => ({ a, m, d: ultimoDiaDoMes(a, m) });

/** O mesmo dia `n` meses depois (negativo, antes), ou o último dia do mês se ele não existir lá. */
function somarMeses({ a, m, d }: Dia, n: number): Dia {
  const total = a * 12 + (m - 1) + n;
  const ano = Math.floor(total / 12);
  const mes = total - ano * 12 + 1;
  return { a: ano, m: mes, d: Math.min(d, ultimoDiaDoMes(ano, mes)) };
}

const somarDias = (x: Dia, n: number): Dia => doInstante(instante(x) + n * UM_DIA);

const dias = (i: Dia, f: Dia): number => Math.round((instante(f) - instante(i)) / UM_DIA) + 1;

/** Quantos meses inteiros o intervalo tem, ou `null` se ele quebra um mês. */
function mesesInteiros(i: Dia, f: Dia): number | null {
  if (i.d !== 1 || f.d !== ultimoDiaDoMes(f.a, f.m)) return null;
  return (f.a - i.a) * 12 + (f.m - i.m) + 1;
}

/**
 * O segundo período, pela regra. `null` quando ela não se aplica: faltam datas, o fim vem antes do
 * início, ou é o "Mês anterior" de um período que passa de um mês.
 *
 * - **Mês anterior:** mês inteiro → o anterior inteiro; mês incompleto → os mesmos dias do mês
 *   anterior, até o último dia que existir (15–31/03 → 15–28/02).
 * - **Período anterior:** meses inteiros → o mesmo número de meses antes; intervalo quebrado → a
 *   mesma duração, imediatamente antes.
 * - **Mesmo período do ano anterior:** as mesmas datas um ano antes; mês inteiro continua inteiro
 *   (fevereiro bissexto).
 */
export function periodoRelativo(
  inicio: string | null,
  fim: string | null,
  regra: RegraRelativa,
): Intervalo | null {
  const i = lerDia(inicio);
  const f = lerDia(fim);
  if (!i || !f || instante(f) < instante(i)) return null;
  const inteiros = mesesInteiros(i, f);

  if (regra === "ano-anterior") {
    const fimAntes = somarMeses(f, -12);
    return { inicio: iso(somarMeses(i, -12)), fim: iso(inteiros === null ? fimAntes : fimDoMes(fimAntes)) };
  }

  if (regra === "mes-anterior") {
    if (i.a !== f.a || i.m !== f.m) return null;
    const fimAntes = somarMeses(f, -1);
    return { inicio: iso(somarMeses(i, -1)), fim: iso(inteiros === null ? fimAntes : fimDoMes(fimAntes)) };
  }

  if (inteiros !== null) {
    return { inicio: iso(somarMeses(i, -inteiros)), fim: iso(fimDoMes(somarMeses(f, -inteiros))) };
  }
  const fimAntes = somarDias(i, -1);
  return { inicio: iso(somarDias(fimAntes, 1 - dias(i, f))), fim: iso(fimAntes) };
}

/** O que a tela sugere ao ligar a comparação: o mês anterior; passando de um mês, o período anterior. */
export function periodoSugerido(inicio: string | null, fim: string | null): Intervalo | null {
  return periodoRelativo(inicio, fim, "mes-anterior") ?? periodoRelativo(inicio, fim, "anterior");
}

const ROTULOS: readonly { id: RegraRelativa; rotulo: string }[] = [
  { id: "mes-anterior", rotulo: "Mês anterior" },
  { id: "anterior", rotulo: "Período anterior" },
  { id: "ano-anterior", rotulo: "Mesmo período do ano anterior" },
];

/**
 * Os atalhos do segundo período: os relativos que se aplicam ao primeiro e, depois, os `fixos` da
 * tela. O que daria as mesmas datas de outro acima não aparece (o período anterior de um mês
 * inteiro É o mês anterior).
 */
export function atalhosDoComparado(
  inicio: string | null,
  fim: string | null,
  fixos: readonly AtalhoPeriodo[],
): AtalhoPeriodo[] {
  const relativos = ROTULOS.flatMap(({ id, rotulo }) => {
    const p = periodoRelativo(inicio, fim, id);
    return p ? [{ id, rotulo, dataInicio: p.inicio, dataFim: p.fim }] : [];
  });
  const vistos = new Set<string>();
  return [...relativos, ...fixos].filter((a) => {
    const datas = `${a.dataInicio}|${a.dataFim}`;
    if (vistos.has(datas)) return false;
    vistos.add(datas);
    return true;
  });
}

const INTEIRO = new Intl.NumberFormat("pt-BR");

/**
 * "Os períodos têm durações diferentes: 22 dias contra 30.", ou `null`. Não avisa quando os dois
 * são meses inteiros em igual número: novembro contra outubro é a comparação de sempre, mesmo com
 * um dia de diferença. Nem enquanto falta uma data.
 */
export function avisoDeDuracoes(
  principal: { inicio: string | null; fim: string | null },
  comparado: { inicio: string | null; fim: string | null },
): string | null {
  const [pi, pf, ci, cf] = [principal.inicio, principal.fim, comparado.inicio, comparado.fim].map(lerDia);
  if (!pi || !pf || !ci || !cf) return null;
  const [a, b] = [dias(pi, pf), dias(ci, cf)];
  if (a < 1 || b < 1 || a === b) return null;
  const meses = mesesInteiros(pi, pf);
  if (meses !== null && meses === mesesInteiros(ci, cf)) return null;
  return `Os períodos têm durações diferentes: ${INTEIRO.format(a)} ${a === 1 ? "dia" : "dias"} contra ${INTEIRO.format(b)}.`;
}
```

- [ ] **Passo 5: o segundo período dentro do pedido.**

**Criar** `client-new-kpi/lib/rentabilidade/pedidoComparado.ts`:

```ts
import { atalhosDoComparado, periodoRelativo, periodoSugerido, type RegraRelativa } from "@/lib/periodoComparado";
import type { AtalhoPeriodo } from "@/lib/periodos";
import { atalhosDaRentabilidade } from "@/lib/rentabilidade/periodo";
import type { ApuracaoRentabilidade, DimensaoRentabilidade } from "@/types/rentabilidade";

/**
 * O período de comparação dentro do pedido (ESPECIFICACAO_COMPARATIVO §5.1): ligar e desligar o
 * modo, e o segundo período acompanhando o primeiro. Puro, para o `rt26` provar sem navegador.
 *
 * **Quem acompanha e quem não:** o segundo período guarda a `regra` de onde veio. Sugestão e
 * atalhos relativos são refeitos a cada mudança do primeiro; data digitada nele e atalho fixo viram
 * `"fixo"`, e ele fica onde a pessoa pôs.
 */

/** As datas que um campo mudou. */
type Datas = Partial<Pick<ApuracaoRentabilidade, "inicio" | "fim">>;

/**
 * As dimensões que não agrupam na comparação, espelho do `CatalogoDeDimensoes.SemComparacao` da
 * API: quase nada delas se repete nos dois períodos, e cada linha teria só um lado.
 */
export const SEM_COMPARACAO: readonly string[] = ["data", "pedido", "nf"];

export function comparando(pedido: ApuracaoRentabilidade): boolean {
  return (pedido.comparacao ?? null) !== null;
}

/** Liga o modo com a sugestão; sem as datas do primeiro, o segundo fica vazio até elas chegarem. */
export function ligarComparacao(pedido: ApuracaoRentabilidade): ApuracaoRentabilidade {
  if (comparando(pedido)) return pedido;
  const datas = periodoSugerido(pedido.inicio, pedido.fim) ?? { inicio: null, fim: null };
  return { ...pedido, comparacao: { ...datas, regra: "mes-anterior" } };
}

/** Volta ao período único: o segundo sai do pedido. */
export function desligarComparacao(pedido: ApuracaoRentabilidade): ApuracaoRentabilidade {
  return comparando(pedido) ? { ...pedido, comparacao: null } : pedido;
}

/**
 * O primeiro período mudou, e o segundo o acompanha se veio de uma regra. Com o primeiro incompleto
 * ou invertido (é o que acontece no meio da digitação), o segundo fica como estava.
 */
export function mudarPeriodo(pedido: ApuracaoRentabilidade, datas: Datas): ApuracaoRentabilidade {
  const novo = { ...pedido, ...datas };
  const atual = pedido.comparacao ?? null;
  if (atual === null || atual.regra === undefined || atual.regra === "fixo") return novo;
  // "Mês anterior" é também a sugestão: quando o primeiro passa de um mês, vale o período anterior.
  const refeito =
    atual.regra === "mes-anterior"
      ? periodoSugerido(novo.inicio, novo.fim)
      : periodoRelativo(novo.inicio, novo.fim, atual.regra);
  return refeito ? { ...novo, comparacao: { ...refeito, regra: atual.regra } } : novo;
}

/** Uma data digitada no segundo período: ele deixa de acompanhar o primeiro. */
export function mudarComparado(pedido: ApuracaoRentabilidade, datas: Datas): ApuracaoRentabilidade {
  const { inicio = null, fim = null } = pedido.comparacao ?? {};
  return { ...pedido, comparacao: { inicio, fim, ...datas, regra: "fixo" } };
}

const RELATIVAS: readonly string[] = ["mes-anterior", "anterior", "ano-anterior"] satisfies RegraRelativa[];

/** Um atalho do segundo período: o relativo volta a acompanhar o primeiro; o fixo, não. */
export function escolherComparado(
  pedido: ApuracaoRentabilidade,
  inicio: string,
  fim: string,
  id: string,
): ApuracaoRentabilidade {
  const regra = RELATIVAS.includes(id) ? (id as RegraRelativa) : "fixo";
  return { ...pedido, comparacao: { inicio, fim, regra } };
}

/** Os atalhos do relógio do segundo período: os relativos e, depois, os de sempre. */
export function atalhosDaComparacao(pedido: ApuracaoRentabilidade, hoje: Date = new Date()): AtalhoPeriodo[] {
  return atalhosDoComparado(pedido.inicio, pedido.fim, atalhosDaRentabilidade(hoje));
}

/**
 * O que, no período de comparação, impede apurar; `null` se nada (ou se a comparação está
 * desligada). As mesmas recusas da API, ditas antes de pedir. Supõe o primeiro período já conferido.
 */
export function impedimentoDaComparacao(
  pedido: ApuracaoRentabilidade,
  dimensoes: readonly Pick<DimensaoRentabilidade, "chave" | "rotulo">[],
): string | null {
  const c = pedido.comparacao ?? null;
  if (c === null) return null;
  if (!c.inicio || !c.fim) return "Informe as duas datas do período de comparação.";
  if (c.fim < c.inicio) return "O fim do período de comparação não pode ser anterior ao início.";
  if (c.inicio === pedido.inicio && c.fim === pedido.fim) {
    return "Os dois períodos são iguais: escolha outro período para comparar.";
  }
  const proibida = SEM_COMPARACAO.find((chave) => pedido.agrupamentos.includes(chave));
  if (proibida === undefined) return null;
  const rotulo = dimensoes.find((d) => d.chave === proibida)?.rotulo ?? proibida;
  return `Na comparação de períodos não há agrupamento por ${rotulo}: quase nada se repete nos dois períodos. Desmarque-o, ou apure um período só.`;
}
```

- [ ] **Passo 6: o pedido padrão, o aviso de pedido pesado, o que impede apurar e o que vai à API.**

**Modificar** `client-new-kpi/lib/rentabilidade/pedido.ts`:

```diff
@@ -10,7 +10,7 @@ import type { ApuracaoRentabilidade, OpcoesRentabilidade } from "@/types/rentabi
  * - **Filiais:** a única da sessão, se for uma só; senão `[]` — não se apura filial que a
  *   pessoa não marcou.
  * - **Filtros:** os travados pelos acessos, já preenchidos (a API os impõe de qualquer jeito).
- * - FCont, CKT, fornecedor exclusivo e situação da venda: desligados.
+ * - FCont, CKT, fornecedor exclusivo, situação da venda e comparação de períodos: desligados.
  */
 export function pedidoPadrao(
   opcoes: Pick<OpcoesRentabilidade, "padroes" | "acessos" | "filiais">,
@@ -32,6 +32,7 @@ export function pedidoPadrao(
     filtros: { ...acessos.filtrosTravados },
     limiteGrafico: padroes.limiteGrafico,
     fornecedorExclusivo: false,
+    comparacao: null,
   };
 }
 
@@ -49,12 +50,21 @@ function mesesTocados(inicio: string, fim: string): number {
  * que a pessoa faz de cabeça e a que erra para o lado seguro (avisa a mais, nunca a menos).
  * Sem período informado não há o que medir, e o aviso fica para depois (a API recusa o pedido
  * sem período).
+ *
+ * **Na comparação, os meses dos dois períodos se somam**: são duas consultas. Com mais de uma
+ * filial, ela sempre avisa.
  */
 export function pedidoPesado(pedido: ApuracaoRentabilidade): string | null {
   const motivos: string[] = [];
 
-  if (pedido.inicio && pedido.fim && pedido.filiais.length > 1 && mesesTocados(pedido.inicio, pedido.fim) > 1) {
-    motivos.push("Há mais de uma filial em um período de mais de um mês.");
+  const { inicio, fim, comparacao } = pedido;
+  const comparados = comparacao?.inicio && comparacao.fim ? mesesTocados(comparacao.inicio, comparacao.fim) : 0;
+  if (inicio && fim && pedido.filiais.length > 1 && mesesTocados(inicio, fim) + comparados > 1) {
+    motivos.push(
+      comparados > 0
+        ? "Há mais de uma filial em dois períodos."
+        : "Há mais de uma filial em um período de mais de um mês.",
+    );
   }
   if (pedido.agrupamentos.includes("nf")) {
     motivos.push("Agrupar por NF gera uma linha por nota.");
```

**Modificar** `client-new-kpi/lib/rentabilidade/painel.ts`:

```diff
@@ -1,3 +1,4 @@
+import { impedimentoDaComparacao } from "@/lib/rentabilidade/pedidoComparado";
 import type {
   AcessosDaTela,
   ApuracaoRentabilidade,
@@ -133,9 +134,14 @@ export function motivoDaTrava(chave: string, valor: string): string {
 
 /**
  * O que impede apurar, em texto; `null` se nada impede. Só o que a tela sabe sozinha — o resto
- * (combinações que a 9815 não apura) a API recusa com a razão, e a tela a mostra.
+ * (combinações que a 9815 não apura) a API recusa com a razão, e a tela a mostra. As `dimensoes` são
+ * para dizer pelo nome a que não agrupa na comparação de períodos.
  */
-export function impedimento(pedido: ApuracaoRentabilidade, acessos: AcessosDaTela): string | null {
+export function impedimento(
+  pedido: ApuracaoRentabilidade,
+  acessos: AcessosDaTela,
+  dimensoes: readonly DimensaoRentabilidade[] = [],
+): string | null {
   if (acessos.filtrosTravados.fornecedor?.trim() === "") {
     return "Nenhum fornecedor está liberado para você no Winthor (PCLIB 3), e sem o acesso 10 a apuração precisa dessa lista. Peça a liberação.";
   }
@@ -143,7 +149,7 @@ export function impedimento(pedido: ApuracaoRentabilidade, acessos: AcessosDaTel
   if (!pedido.inicio || !pedido.fim) return "Informe o período.";
   if (pedido.fim < pedido.inicio) return "O fim do período não pode ser anterior ao início.";
   if (pedido.agrupamentos.length === 0) return "Marque ao menos um agrupamento.";
-  return null;
+  return impedimentoDaComparacao(pedido, dimensoes);
 }
 
 /** Quantos códigos a API aceita num filtro (`PedidoRentabilidade.MaximoDeCodigos`). */
@@ -168,7 +174,8 @@ export function codigosDaTravaGrande(valor: string): number | null {
  * - **o GA travado só vai com o RCA vazio** — é quando a 9815 o impõe (§10 nº 16). Mandá-lo com
  *   RCA preenchido acrescentaria uma restrição que a 9815 não faz;
  * - filtro vazio não vai; o texto vai aparado;
- * - situação da venda só em VENDA; FCont só com o acesso 15; CKT só com o 48.
+ * - situação da venda só em VENDA; FCont só com o acesso 15; CKT só com o 48;
+ * - do período de comparação vão só as datas (a `regra` é da tela).
  */
 export function pedidoParaEnvio(pedido: ApuracaoRentabilidade, acessos: AcessosDaTela): ApuracaoRentabilidade {
   const filtros: Record<string, string> = {};
@@ -196,6 +203,7 @@ export function pedidoParaEnvio(pedido: ApuracaoRentabilidade, acessos: AcessosD
     situacaoVenda: pedido.tipoAnalise === "venda" ? pedido.situacaoVenda : [],
     fCont: acessos.veCusto && pedido.fCont,
     ckt: acessos.veCkt && pedido.ckt,
+    comparacao: pedido.comparacao ? { inicio: pedido.comparacao.inicio, fim: pedido.comparacao.fim } : null,
   };
 }
 
@@ -508,6 +516,7 @@ export function mesmoPedido(a: ApuracaoRentabilidade, b: ApuracaoRentabilidade):
   if (
     (a.inicio ?? "") !== (b.inicio ?? "") ||
     (a.fim ?? "") !== (b.fim ?? "") ||
+    !mesmaComparacao(a, b) ||
     a.tipoAnalise !== b.tipoAnalise ||
     a.clienteEspecial !== b.clienteEspecial ||
     a.fCont !== b.fCont ||
@@ -529,6 +538,13 @@ export function mesmoPedido(a: ApuracaoRentabilidade, b: ApuracaoRentabilidade):
   return mesmosFiltros(a.filtros, b.filtros);
 }
 
+/** O mesmo período de comparação, ou nenhum nos dois. De onde ele veio (`regra`) não muda o resultado. */
+function mesmaComparacao(a: ApuracaoRentabilidade, b: ApuracaoRentabilidade): boolean {
+  const [ca, cb] = [a.comparacao ?? null, b.comparacao ?? null];
+  if (ca === null || cb === null) return ca === cb;
+  return (ca.inicio ?? "") === (cb.inicio ?? "") && (ca.fim ?? "") === (cb.fim ?? "");
+}
+
 /** Os mesmos filtros efetivos (aparados; vazio é ausente), em qualquer ordem. */
 function mesmosFiltros(a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>): boolean {
   const fa = filtrosEfetivos(a);
@@ -551,6 +567,7 @@ export function foraDoPadrao(pedido: ApuracaoRentabilidade, padrao: ApuracaoRent
     pedido.tipoAnalise !== padrao.tipoAnalise ||
     (pedido.inicio || null) !== (padrao.inicio || null) ||
     (pedido.fim || null) !== (padrao.fim || null) ||
+    !mesmaComparacao(pedido, padrao) ||
     !mesmoConjunto(pedido.filiais, padrao.filiais) ||
     !mesmoConjunto(pedido.agrupamentos, padrao.agrupamentos) ||
     pedido.fornecedorExclusivo !== padrao.fornecedorExclusivo ||
```

- [ ] **Passo 7: rodar e ver passar.** O comando do passo 2 e, depois:

```bash
(cd client-new-kpi && npx tsc --noEmit -p . && npx eslint lib/rentabilidade lib/periodoComparado.ts types/rentabilidade.ts)
```

Esperado: `✓ rt19 passou — 78 conferências`, `✓ rt20 passou — 290 conferências`,
`✓ rt26 passou — 69 conferências`, e o `tsc` e o `eslint` sem saída.

- [ ] **Passo 8: checkpoint.** Mensagem, se houver commit:
  `feat(rentabilidade): o pedido aceita um segundo período`.

---

### Tarefa 5: a tabela da comparação e a variação

Ainda sem tela. É aqui que mora a única conta da variação do sistema, e a transformação que deixa a grade e
o Excel iguais aos de hoje.

**Arquivos:**
- Modificar: `client-new-kpi/lib/rentabilidade/resumo.ts`
- Modificar: `client-new-kpi/lib/rentabilidade/formato.ts`
- Criar: `client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts`
- Criar: `client-new-kpi/lib/rentabilidade/colunasDoComparativo.ts`
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs`
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt26b_tabela_da_comparacao.mjs`
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt21_grade.mjs`

**Interfaces:**
- Consome: `ComparacaoDoResultado` (tarefa 4); `ordenar` e `resolverOrdem` de
  `lib/rentabilidade/ordenacao.ts` e `periodo(inicio, fim)` de `lib/rentabilidade/resumo.ts` (já existem).
- Produz (`tabelaDaGrade.ts`):
  - `tabelaDaGrade(resultado, marcadas: readonly string[] | null): TabelaDaGrade`, com
    `{ origem, colunas, linhas, rodape, grupos, ordemInicial }`. Num período só, `grupos` é `null` e as
    colunas e linhas são **as do próprio resultado, sem cópia**.
  - `ColunaDaTabela` = a coluna de sempre mais `curto?`, `dica?` e `abreGrupo?`. As chaves do comparado e da
    variação são `CHAVE|comparado` e `CHAVE|variacao`.
  - `variacao(principal, comparado, tipo): number | null | ""` — `null` = não há variação (comparado zero);
    `""` = falta um dos números.
  - `METRICAS_INICIAIS`, `metricasDe(colunas)`, `metricasVisiveis(metricas, marcadas)`,
    `alternarMetrica(metricas, marcadas, chave, marcar)`, `metricasForaDoPadrao(metricas, marcadas)`.
- Produz (`colunasDoComparativo.ts`): `type Escolha = readonly string[] | null`, `lerColunas(documento)`,
  `criarLojaDasColunas(gravar): LojaDasColunas`.
- Produz (`resumo.ts`): `nomeCurtoDoPeriodo(inicio, fim)` — `nov/2026`, `2026` ou as datas.
- Muda (`formato.ts`): o tipo de coluna `variacao` em `formatar`; `SEM_VARIACAO` (`"—"`); e
  `fatosDoResultado(…, comparacao = null)`.

- [ ] **Passo 1: escrever os testes que falham.** O `rt26b` cobre os itens 1, 3, 4 e 5 do **foco da revisão**.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt26b_tabela_da_comparacao.mjs`:

```js
/**
 * rt26b — a tabela da comparação de períodos, sem navegador e sem API (ESPECIFICACAO_COMPARATIVO §5.2, §5.3 e §5.6):
 * a variação, as três colunas por métrica, a escolha das colunas e o que o banco guarda dela.
 *
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt26b_tabela_da_comparacao.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { criarLojaDasColunas, lerColunas } from "../../../../client-new-kpi/lib/rentabilidade/colunasDoComparativo.ts";
import {
  METRICAS_INICIAIS,
  alternarMetrica,
  metricasForaDoPadrao,
  metricasVisiveis,
  tabelaDaGrade,
  variacao,
} from "../../../../client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts";
import { ordenar, resolverOrdem } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const pedido = {
  filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30", tipoAnalise: "faturamento", situacaoVenda: [],
  clienteEspecial: "nao", fCont: false, deduzirDevolucao: true, ckt: false, tiposCliente: ["F", "J"], tiposVenda: [1],
  agrupamentos: ["rca"], filtros: {}, limiteGrafico: 10, fornecedorExclusivo: false, comparacao: null,
};

// ── A variação ───────────────────────────────────────────────────────────────────────────
const quase = (achou, esperado, oque) => ok(typeof achou === "number" && Math.abs(achou - esperado) < 0.05, `${oque}: ${achou}`);
quase(variacao(7414377, 8625695, "valor"), -14.0, "7.414.377 contra 8.625.695");
quase(variacao(23.6, 24.4, "percentual"), -0.8, "23,6 contra 24,4, em pontos");
eq(variacao(5000, -10000, "valor"), 150, "de −10 mil para +5 mil: +150%, e não −150%");
eq(variacao(-10000, 5000, "valor"), -300, "de +5 mil para −10 mil: −300%");
eq(variacao(-5000, -10000, "valor"), 50, "prejuízo que diminuiu: subiu 50%");
eq(variacao(0, 100, "quantidade"), -100, "sumiu: −100%");
eq(variacao(100, 0, "valor"), null, "comparado zero: não há variação");
eq(variacao(0, 0, "dias"), null, "zero contra zero: também não");
eq(variacao(12.5, 0, "percentual"), 12.5, "percentual contra zero: a diferença existe");
eq(variacao(0, 0, "percentual"), 0, "percentual zero contra zero: zero");
eq([variacao(null, 5, "valor"), variacao(5, null, "percentual"), variacao("", 1, "valor")], ["", "", ""], "um lado vazio: a variação é vazia");
eq(variacao("110", "100", "valor"), 10, "números que chegaram como texto");

// ── A tabela: três colunas por métrica ───────────────────────────────────────────────────
const col = (chave, rotulo, tipo, casas = 2) => ({ chave, rotulo, tipo, casas });
const colunas = [
  col("CODRCA", "CODRCA", "texto", 0),
  col("RCA", "RCA", "texto", 0),
  col("RECEITA_BRUTA", "Receita Bruta", "valor"),
  col("Perc_Desc", "% Desc.", "percentual", 3),
  col("RECEITA_LIQUIDA", "Receita Líq.", "valor"),
  col("QDE", "QDE Fat.", "quantidade", 0),
];
const resultado = {
  colunas,
  linhas: [
    [1, "ANA", 200, 10, 100, 5],
    [2, "BIA", 90, 5, 80, 4],
    [3, "CAIO", 0, 0, -20, 1], // só devolução no principal
    [4, "DUDA", 0, 0, 0, 0], // só existe no comparado
  ],
  rodape: [null, null, 290, 8.4, 160, null],
  percentualDespesas: null,
  estoqueApuradoEm: null,
  filtroAplicado: { ...pedido, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } },
  base: { id: "epoca", rotulo: "Época" },
  comparacao: {
    linhas: [[100, 12, 80, 5], [0, 0, 0, 0], [40, 1, 40, 2], [70, 2, 60, 3]],
    rodape: [210, 6, 180, null],
    percentualDespesas: null,
    estoqueApuradoEm: null,
  },
};
{
  const t = tabelaDaGrade(resultado, ["RECEITA_LIQUIDA", "Perc_Desc"]);
  eq(t.colunas.map((c) => c.chave), [
    "CODRCA", "RCA",
    "Perc_Desc", "Perc_Desc|comparado", "Perc_Desc|variacao",
    "RECEITA_LIQUIDA", "RECEITA_LIQUIDA|comparado", "RECEITA_LIQUIDA|variacao",
  ], "as marcadas, na ordem da API e não na do clique");
  eq(t.colunas.slice(5).map((c) => [c.rotulo, c.curto, c.tipo, c.casas]), [
    ["Receita Líq. nov/2026", "nov/2026", "valor", 2],
    ["Receita Líq. out/2026", "out/2026", "valor", 2],
    ["Receita Líq. var. %", "Var. %", "variacao", 1],
  ], "os títulos de um valor");
  eq(t.colunas[4].curto, "Var. p.p.", "a variação de um percentual é em pontos");
  eq(t.colunas.map((c) => c.abreGrupo === true), [false, false, true, false, false, true, false, false], "só a primeira do grupo leva a divisória forte");
  eq(t.colunas[5].dica, "01/11 a 30/11/2026", "as datas completas, para o title");
  eq(t.grupos, [{ chave: "Perc_Desc", rotulo: "% Desc.", colunas: 3 }, { chave: "RECEITA_LIQUIDA", rotulo: "Receita Líq.", colunas: 3 }], "o andar de cima");
  eq(t.linhas, [
    [1, "ANA", 10, 12, -2, 100, 80, 25],
    [2, "BIA", 5, 0, 5, 80, 0, null],
    [4, "DUDA", 0, 2, -2, 0, 60, -100],
    [3, "CAIO", 0, 1, -1, -20, 40, -150],
  ], "as linhas pela RL do principal: a que só existe no comparado (0) fica acima da negativa");
  eq(t.rodape.slice(0, 2), [null, null], "o rodapé dos agrupamentos continua vazio");
  quase(t.rodape[4], 2.4, "rodapé: a diferença dos dois percentuais");
  quase(t.rodape[7], -11.11, "rodapé: a conta sobre os dois totais, e não a soma das variações");
  eq(t.ordemInicial, "Receita Líq. nov/2026", "a coluna da ordem inicial");
  ok(t.origem === resultado, "a tabela sabe de que resultado saiu (a rolagem depende disso)");
  eq(resultado.linhas[2][1], "CAIO", "o resultado não foi reordenado");

  const semRl = tabelaDaGrade(resultado, ["QDE"]);
  eq(semRl.linhas.map((l) => l[1]), ["ANA", "BIA", "DUDA", "CAIO"], "RL desmarcada: a ordem inicial continua a dela");
  eq(semRl.rodape.slice(2), [null, null, ""], "rodapé vazio nos dois períodos: a variação também");
  eq(resolverOrdem(null, semRl.colunas), null, "… e nenhuma coluna aparece como a ordenada");

  const porVariacao = resolverOrdem({ chave: "RECEITA_LIQUIDA|variacao", direcao: "asc" }, t.colunas);
  eq(ordenar(t.linhas, porVariacao.indice, "asc").map((l) => l[1]), ["CAIO", "DUDA", "ANA", "BIA"], "pela variação, crescente: a vazia no fim");
  eq(ordenar(t.linhas, porVariacao.indice, "desc").map((l) => l[1]), ["ANA", "DUDA", "CAIO", "BIA"], "… e decrescente: também no fim");
}
{
  // Um período sem movimento nenhum: a filial ainda não existia, ou as datas são de antes do sistema.
  const so = { ...resultado, comparacao: { ...resultado.comparacao, linhas: resultado.linhas.map(() => [0, 0, 0, 0]), rodape: [0, 0, 0, 0] } };
  const t = tabelaDaGrade(so, ["RECEITA_LIQUIDA", "Perc_Desc"]);
  eq(t.linhas[0], [1, "ANA", 10, 0, 10, 100, 0, null], "o comparado inteiro zerado: sem variação nos valores, e a diferença nos percentuais");
  eq(t.rodape.slice(2), [8.4, 0, 8.4, 160, 0, null], "… e o mesmo no total");
  const nada = tabelaDaGrade({ ...so, linhas: [], comparacao: { ...so.comparacao, linhas: [] } }, null);
  eq([nada.linhas.length, nada.colunas.length], [0, 2 + 3 * 3], "nenhuma linha nos dois: as colunas continuam");
}
{
  const linear = { ...resultado, comparacao: null, filtroAplicado: pedido };
  const t = tabelaDaGrade(linear, ["QDE"]);
  ok(t.colunas === linear.colunas && t.linhas === linear.linhas && t.rodape === linear.rodape, "período único: a própria apuração, sem cópia e sem olhar a escolha");
  eq([t.grupos, t.ordemInicial], [null, null], "… com um andar de cabeçalho só");
  const { comparacao: _fora, ...antigo } = linear;
  eq(tabelaDaGrade(antigo, null).grupos, null, "resultado sem o campo: período único");
  eq(resolverOrdem({ chave: "RECEITA_LIQUIDA|variacao", direcao: "asc" }, t.colunas), { indice: 4, direcao: "desc" },
    "voltou ao período único com a ordem pela variação: vale a padrão");
}

// ── A escolha das colunas ────────────────────────────────────────────────────────────────
const metricas = [
  ...["RECEITA_BRUTA", "Perc_Desc", "Perc_Dev", "RECEITA_LIQUIDA", "LB", "PERC_LB", "QDE"].map((c) => col(c, c, "valor")),
];
const comEstoque = [...metricas, col("ESTOQUE", "Estoque", "quantidade")];
eq(metricasVisiveis(metricas, null), [...METRICAS_INICIAIS], "sem escolha: as seis");
const semCusto = metricas.filter((c) => !["LB", "PERC_LB"].includes(c.chave));
eq(metricasVisiveis(semCusto, null), ["RECEITA_BRUTA", "Perc_Desc", "Perc_Dev", "RECEITA_LIQUIDA"], "sem o acesso 15: quatro");
eq(metricasVisiveis(semCusto, ["LB", "QDE", "NAO_EXISTE"]), ["QDE"], "chave proibida ou desconhecida é ignorada");
eq(metricasVisiveis(semCusto, ["LB"]), metricasVisiveis(semCusto, null), "não sobrou nenhuma: o padrão");
eq(metricasVisiveis([col("QDE", "QDE", "quantidade")], null), ["QDE"], "nem o padrão existe: todas");
eq(alternarMetrica(metricas, null, "QDE", true), [...METRICAS_INICIAIS, "QDE"], "marcar parte do padrão");
eq(alternarMetrica(metricas, ["QDE", "LB"], "LB", false), ["QDE"], "desmarcar");
eq(alternarMetrica(metricas, ["QDE"], "QDE", false), ["QDE"], "a última não se desmarca");
{
  // O estoque só existe em alguns agrupamentos: escolhido por Produto, tem de sobreviver ao RCA.
  const porProduto = alternarMetrica(comEstoque, null, "ESTOQUE", true);
  const porRca = alternarMetrica(metricas, porProduto, "QDE", true);
  ok(porRca.includes("ESTOQUE"), "mexer noutra coluna por RCA guarda o estoque escolhido por Produto");
  ok(metricasVisiveis(comEstoque, porRca).includes("ESTOQUE") && metricasVisiveis(comEstoque, porRca).includes("QDE"), "… e ele volta por Produto");
  const soEstoque = alternarMetrica(metricas, ["ESTOQUE"], "QDE", true);
  eq(metricasVisiveis(metricas, soEstoque), [...METRICAS_INICIAIS, "QDE"], "só o estoque marcado, por RCA: parte do que está à vista");
}
eq(metricasForaDoPadrao(metricas, null), 0, "no padrão: nada no balão");
eq(metricasForaDoPadrao(metricas, ["RECEITA_BRUTA", "Perc_Desc", "Perc_Dev", "RECEITA_LIQUIDA", "LB", "QDE"]), 2, "uma a menos e uma a mais: 2");
eq(metricasForaDoPadrao(semCusto, ["LB"]), 0, "o que não se vê não conta");

// ── O que o banco guarda ─────────────────────────────────────────────────────────────────
eq(lerColunas({ comparativo: { colunas: ["QDE", "LB", "QDE"] } }), ["QDE", "LB"], "a lista guardada, sem repetição");
for (const doc of [null, undefined, "x", [], {}, { comparativo: null }, { comparativo: [] }, { comparativo: { colunas: "QDE" } }, { comparativo: { colunas: [] } }, { comparativo: { colunas: [1, null, ""] } }]) {
  eq(lerColunas(doc), null, `documento sem escolha válida: ${JSON.stringify(doc)}`);
}
{
  const gravados = [];
  const loja = criarLojaDasColunas((t) => gravados.push(t));
  let avisos = 0;
  const sair = loja.inscrever(() => avisos++);
  eq(loja.ler(), null, "abre no padrão");
  loja.carregar("Epoca:1", { comparativo: { colunas: ["QDE"] } });
  eq([loja.ler(), avisos, gravados.length], [["QDE"], 1, 0], "a carga aplica o que o banco tem e não grava nada");
  ok(loja.jaCarregou("Epoca:1") && !loja.jaCarregou("MinasRural:1"), "uma carga por base e matrícula");
  const antes = loja.ler();
  loja.mudar(["QDE"]);
  ok(loja.ler() === antes && gravados.length === 0, "a mesma escolha: nem desenho, nem gravação");
  loja.mudar(["QDE", "LB"]);
  loja.mudar(null);
  eq(gravados, [{ comparativo: { colunas: ["QDE", "LB"] } }, { comparativo: { colunas: null } }], "cada mudança grava; restaurar o padrão apaga a chave no banco");
  loja.carregar("MinasRural:1", {});
  eq(loja.ler(), null, "outra base: o que ela tem, e não o da anterior");
  sair();
  loja.mudar(["LB"]);
  eq(avisos, 3, "quem saiu não é mais avisado");
}
{
  const gravados = [];
  const loja = criarLojaDasColunas((t) => gravados.push(t));
  loja.mudar(["LB"]);
  eq(gravados.length, 0, "antes de o banco responder, nada é gravado");
  loja.carregar("Epoca:1", { comparativo: { colunas: ["QDE"] } });
  eq([loja.ler(), gravados], [["LB"], [{ comparativo: { colunas: ["LB"] } }]], "o clique dado antes da carga vence, e é gravado nela");
}

// ── O que a tela repete da API ───────────────────────────────────────────────────────────
{
  const aqui = path.dirname(fileURLToPath(import.meta.url));
  const catalogo = readFileSync(path.resolve(aqui, "../../../../api-new-kpi/Application/Features/Rentabilidade/CatalogoDeColunas.cs"), "utf8");
  for (const chave of METRICAS_INICIAIS) ok(catalogo.includes(`"${chave}"`), `a métrica inicial ${chave} existe na API`);
}

console.log(`✓ rt26b passou — ${n} conferências`);
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs`:

```diff
@@ -20,7 +20,7 @@ import assert from "node:assert/strict";
 import { readFileSync } from "node:fs";
 import path from "node:path";
 import { fileURLToPath } from "node:url";
-import { fatosDoResumo, resumo } from "../../../../client-new-kpi/lib/rentabilidade/resumo.ts";
+import { fatosDoResumo, nomeCurtoDoPeriodo, resumo } from "../../../../client-new-kpi/lib/rentabilidade/resumo.ts";
 import { fatosDoResultado } from "../../../../client-new-kpi/lib/rentabilidade/formato.ts";
 import {
   GRUPOS_DE_DIMENSOES,
@@ -171,6 +171,24 @@ eq(par(fatosDoResultado(275, 64_000, 33.516, "2026-11-30T00:00:00")),
   "%Despesas=33,516 | Estoque de=30/11/2026 | Linhas=275 | Apurado em=1 min 4 s",
   "com %Desp e estoque, eles vêm antes das linhas");
 eq(par(fatosDoResultado(275, null, 0, null)), "%Despesas=0,000 | Linhas=275", "%Desp zero aparece");
+eq(par(fatosDoResultado(286, null, 33.516, "2026-11-30", { percentualDespesas: 31.2, estoqueApuradoEm: "2026-10-31" })),
+  "%Despesas=33,516 vs 31,200 | Estoque de=30/11/2026 vs 31/10/2026 | Linhas=286", "comparação: os dois períodos, na ordem da grade");
+eq(par(fatosDoResultado(286, null, 33.516, null, { percentualDespesas: null, estoqueApuradoEm: null })),
+  "%Despesas=33,516 vs — | Linhas=286", "um lado sem valor: o traço");
+eq(par(fatosDoResultado(286, null, null, null, { percentualDespesas: null, estoqueApuradoEm: null })), "Linhas=286",
+  "sem o acesso 17 e sem estoque: nada, também na comparação");
+
+// ── O nome curto do período, no cabeçalho da comparação ──
+for (const [inicio, fim, esperado] of [
+  ["2026-11-01", "2026-11-30", "nov/2026"],
+  ["2024-02-01", "2024-02-29", "fev/2024"],
+  ["2024-02-01", "2024-02-28", "01/02 a 28/02/2024"],
+  ["2026-01-01", "2026-12-31", "2026"],
+  ["2026-12-01", "2026-12-22", "01/12 a 22/12/2026"],
+  ["2026-07-01", "2026-09-30", "01/07 a 30/09/2026"],
+  ["2025-12-15", "2026-01-14", "15/12/2025 a 14/01/2026"],
+  ["2026-11-30", "2026-11-30", "30/11/2026"],
+]) eq(nomeCurtoDoPeriodo(inicio, fim), esperado, `nome curto de ${inicio} a ${fim}`);
 eq(resumo({ ...r01, tipoAnalise: "venda", agrupamentos: ["xyz"] }, opcoes, null, null),
   "Filial 7 · 01/11 a 30/11/2026 · Venda · por xyz",
   "agrupamento fora do catálogo: a chave, em vez de sumir");
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt21_grade.mjs`:

```diff
@@ -58,6 +58,17 @@ eq(formatar("1234.5", VALOR), "1.234,50", "número que chegou como texto numa co
 eq(formatar(6890, col("CODRCA", "texto", 0)), "6890", "código no texto: sem separador de milhar");
 eq(formatar(4.5, col("PERCICM", "texto", 0)), "4,5", "decimal no texto: vírgula, sem casas forçadas");
 eq(formatar("WAGNER LUIZ PACHECO", TEXTO), "WAGNER LUIZ PACHECO", "texto como veio");
+{
+  // A variação da comparação de períodos: com sinal, e não entre parênteses.
+  const VAR = col("RB|variacao", "variacao", 1);
+  eq(formatar(-14.04, VAR), "-14,0", "variação negativa: o sinal, sem parênteses");
+  eq(formatar(14.05, VAR), "+14,1", "variação positiva: o sinal também");
+  eq([formatar(0, VAR), formatar(-0.04, VAR), formatar(0.04, VAR)], ["0,0", "0,0", "0,0"], "o que arredonda a zero sai sem sinal");
+  eq(formatar(41656.66, VAR), "+41.656,7", "variação enorme: milhar");
+  eq([formatar(null, VAR), formatar("", VAR)], ["—", ""], "sem variação (comparado zero) é o traço; sem número, vazia");
+  const linhasVar = [[-14.04], [null], [1234.5], [""], [3]];
+  eq(larguraEmCaracteres(linhasVar, 0, VAR, 5), "+1.234,5".length, "a largura cabe o texto mais comprido, com o sinal");
+}
 eq(formatar("2026-11-30", col("DATA", "texto", 0)), "30/11/2026", "data ISO vira dd/mm/aaaa");
 eq(formatar("2026-11-30T14:05:09", col("DATA", "texto", 0)), "30/11/2026 14:05:09", "data com hora");
 
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
for t in rt20_resumo_e_painel rt21_grade rt26b_tabela_da_comparacao; do
  node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/$t.mjs &
done; wait
```

Esperado: o `rt20` não carrega (`does not provide an export named 'nomeCurtoDoPeriodo'`); o `rt21` para em
`variação negativa: o sinal, sem parênteses`; e o `rt26b`, em `Cannot find module` com
`colunasDoComparativo.ts`.

- [ ] **Passo 3: o nome curto do período e o texto da variação.** O sinal vem do `Intl`, com
  `exceptZero`: o que arredonda a zero sai sem sinal.

**Modificar** `client-new-kpi/lib/rentabilidade/resumo.ts`:

```diff
@@ -20,6 +20,23 @@ export function periodo(inicio: string, fim: string): string {
   return ai === partes(fim)[2] ? `${di}/${mi} a ${dataBr(fim)}` : `${dataBr(inicio)} a ${dataBr(fim)}`;
 }
 
+const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
+
+/**
+ * O nome do período no cabeçalho da comparação: `nov/2026` para o mês inteiro, `2026` para o ano
+ * inteiro, e as datas (`periodo`) nos demais.
+ */
+export function nomeCurtoDoPeriodo(inicio: string, fim: string): string {
+  const [di, mi, ai] = partes(inicio);
+  const [df, mf, af] = partes(fim);
+  if (di === "01" && ai === af) {
+    if (mi === "01" && mf === "12" && df === "31") return af;
+    const ultimo = new Date(Date.UTC(Number(af), Number(mf), 0)).getUTCDate();
+    if (mi === mf && Number(df) === ultimo) return `${MESES[Number(mf) - 1] ?? mf}/${af}`;
+  }
+  return periodo(inicio, fim);
+}
+
 /** "a", "a e b", "a, b e c". */
 function lista(itens: string[]): string {
   if (itens.length <= 1) return itens.join("");
```

**Modificar** `client-new-kpi/lib/rentabilidade/formato.ts`:

```diff
@@ -1,5 +1,6 @@
 import { formatarDuracao } from "@/lib/formato";
-import type { CelulaRentabilidade, ColunaRentabilidade } from "@/types/rentabilidade";
+import { dataBr } from "@/lib/rentabilidade/resumo";
+import type { CelulaRentabilidade, ColunaRentabilidade, ComparacaoDoResultado } from "@/types/rentabilidade";
 
 /**
  * O texto de cada célula da grade da Rentabilidade (ESPECIFICACAO §6.3) e o que dele se deriva:
@@ -26,6 +27,16 @@ function formatoDe(casas: number): Intl.NumberFormat {
   return f;
 }
 
+/** A variação: uma casa, com o sinal dos dois lados; o que arredonda a zero, sem sinal. */
+const VARIACAO = new Intl.NumberFormat("pt-BR", {
+  minimumFractionDigits: 1,
+  maximumFractionDigits: 1,
+  signDisplay: "exceptZero",
+});
+
+/** O lugar de uma variação que não existe: o período comparado é zero. */
+export const SEM_VARIACAO = "—";
+
 /** `2026-11-30` ou `2026-11-30T14:05:09` — as datas que a API manda nas colunas de agrupamento. */
 const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}:\d{2}))?$/;
 
@@ -38,9 +49,15 @@ const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}:\d{2}))?$/;
  * - **coluna de agrupamento** (`texto`): o valor como veio. Código numérico **sem separador de
  *   milhar** (o RCA 6890 não é "6.890"), decimal com vírgula (%ICMS 4,5) e data ISO em
  *   `dd/mm/aaaa`;
- * - `null` é `""` — no rodapé, as colunas que a 9815 deixa em branco (§3.5).
+ * - `null` é `""` — no rodapé, as colunas que a 9815 deixa em branco (§3.5);
+ * - **variação** (só na comparação de períodos): com sinal, e não entre parênteses — "+14,1" e
+ *   "-14,0" dizem subiu e desceu. Nela `null` é "—" (ver `variacao`, em `tabelaDaGrade`).
  */
 export function formatar(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): string {
+  if (coluna.tipo === "variacao") {
+    if (valor === null) return SEM_VARIACAO;
+    return valor === "" ? "" : VARIACAO.format(Number(valor));
+  }
   if (valor === null) return "";
 
   if (coluna.tipo === "texto") {
@@ -145,19 +162,24 @@ const TRES_CASAS = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 3, ma
  * do estoque (quando vêm), quantas linhas e quanto levou. O que foi PEDIDO (filiais, período,
  * tipo, agrupamentos) não vai à barra — pedido do Gabriel em 22/12/2026: está à vista no
  * cabeçalho de filtros, e a grade abaixo já diz como foi agrupada.
+ *
+ * Na comparação, o %Despesas e o estoque saem dos dois períodos, na ordem da grade: "33,516 vs 31,200".
  */
 export function fatosDoResultado(
   linhas: number,
   duracaoMs: number | null,
   percentualDespesas: number | null = null,
   estoqueApuradoEm: string | null = null,
+  comparacao: Pick<ComparacaoDoResultado, "percentualDespesas" | "estoqueApuradoEm"> | null = null,
 ): { rotulo: string; valor: string }[] {
   const fatos: { rotulo: string; valor: string }[] = [];
-  if (percentualDespesas !== null) fatos.push({ rotulo: "%Despesas", valor: TRES_CASAS.format(percentualDespesas) });
-  if (estoqueApuradoEm) {
-    const [a = "", m = "", d = ""] = estoqueApuradoEm.slice(0, 10).split("-");
-    fatos.push({ rotulo: "Estoque de", valor: `${d}/${m}/${a}` });
-  }
+  const dosDois = <T,>(rotulo: string, principal: T | null, comparado: T | null, texto: (v: T) => string) => {
+    if (principal === null && comparado === null) return;
+    const lados = comparacao === null ? [principal] : [principal, comparado];
+    fatos.push({ rotulo, valor: lados.map((v) => (v === null ? "—" : texto(v))).join(" vs ") });
+  };
+  dosDois("%Despesas", percentualDespesas, comparacao?.percentualDespesas ?? null, (v) => TRES_CASAS.format(v));
+  dosDois("Estoque de", estoqueApuradoEm, comparacao?.estoqueApuradoEm ?? null, dataBr);
   fatos.push({ rotulo: "Linhas", valor: linhas === 0 ? "nenhuma" : INTEIRO.format(linhas) });
   if (duracaoMs !== null) fatos.push({ rotulo: "Apurado em", valor: formatarDuracao(duracaoMs) });
   return fatos;
```

- [ ] **Passo 4: a tabela.**

**Criar** `client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts`:

```ts
import { ordenar } from "@/lib/rentabilidade/ordenacao";
import { nomeCurtoDoPeriodo, periodo } from "@/lib/rentabilidade/resumo";
import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * A tabela que a grade e o Excel desenham. Na apuração de um período ela é o próprio resultado; na
 * comparação (ESPECIFICACAO_COMPARATIVO §5.2 e §5.3), cada métrica marcada vira três colunas — o
 * período principal, o comparado e a variação —, lado a lado.
 *
 * **As colunas saem planas**, cada uma com a sua chave (`LB`, `LB|comparado`, `LB|variacao`): é o
 * que deixa a grade virtual, a ordenação, a largura das colunas e o Excel serem os mesmos dos dois
 * modos. Só o cabeçalho sabe dos grupos. Puro, para o `rt26b` provar sem navegador.
 */

export interface ColunaDaTabela extends ColunaRentabilidade {
  /** O nome embaixo do grupo ("nov/2026", "Var. %"); o `rotulo` é o inteiro ("Lucro Bruto nov/2026"). */
  curto?: string;
  /** As datas completas, para o `title`. */
  dica?: string;
  /** A primeira das três colunas do grupo: leva a divisória mais forte. */
  abreGrupo?: boolean;
}

/** Uma métrica no andar de cima do cabeçalho. */
export interface GrupoDaTabela {
  chave: string;
  rotulo: string;
  colunas: number;
}

export interface TabelaDaGrade {
  /** O resultado de onde ela saiu: outro resultado volta a rolagem ao começo; outra coluna, não. */
  origem: ResultadoRentabilidade;
  colunas: readonly ColunaDaTabela[];
  linhas: readonly (readonly CelulaRentabilidade[])[];
  rodape: readonly CelulaRentabilidade[];
  /** As métricas do andar de cima; `null` na apuração de um período. */
  grupos: readonly GrupoDaTabela[] | null;
  /** A coluna que dá a ordem das linhas quando ninguém ordenou nada; `null`: a ordem da API. */
  ordemInicial: string | null;
}

/** As métricas com que a comparação abre (decisão do Gabriel, 23/12/2026). */
export const METRICAS_INICIAIS: readonly string[] = [
  "RECEITA_BRUTA",
  "Perc_Desc",
  "Perc_Dev",
  "RECEITA_LIQUIDA",
  "LB",
  "PERC_LB",
];

const CHAVE_DA_RL = "RECEITA_LIQUIDA";

/** As métricas do resultado (tudo que não é agrupamento), na ordem da API. */
export function metricasDe(colunas: readonly ColunaRentabilidade[]): ColunaRentabilidade[] {
  return colunas.filter((c) => c.tipo !== "texto");
}

/**
 * As métricas que a grade mostra: as `marcadas` que existem neste resultado, na ordem da API.
 * `null`, ou nenhuma delas aqui (o acesso mudou, ou eram as do estoque num agrupamento sem
 * estoque), é o padrão; e, se nem o padrão existe, são todas.
 */
export function metricasVisiveis(
  metricas: readonly ColunaRentabilidade[],
  marcadas: readonly string[] | null,
): string[] {
  const existentes = metricas.map((c) => c.chave);
  for (const lista of [marcadas ?? [], METRICAS_INICIAIS]) {
    const visiveis = existentes.filter((chave) => lista.includes(chave));
    if (visiveis.length > 0) return visiveis;
  }
  return existentes;
}

/**
 * A escolha depois de marcar ou desmarcar uma métrica. O que estava marcado e não existe neste
 * resultado continua guardado: o estoque só sai em alguns agrupamentos, e mexer noutra coluna por
 * RCA não pode apagar a escolha feita por Produto.
 */
export function alternarMetrica(
  metricas: readonly ColunaRentabilidade[],
  marcadas: readonly string[] | null,
  chave: string,
  marcar: boolean,
): string[] {
  const existentes = metricas.map((c) => c.chave);
  const visiveis = metricasVisiveis(metricas, marcadas);
  const novas = existentes.filter((c) => (c === chave ? marcar : visiveis.includes(c)));
  // Ao menos uma fica: desmarcar a última não faz nada.
  if (novas.length === 0) return [...(marcadas ?? visiveis)];
  return [...novas, ...(marcadas ?? []).filter((c) => !existentes.includes(c))];
}

/** Quantas métricas estão diferentes do padrão, para o balão do botão Colunas. */
export function metricasForaDoPadrao(
  metricas: readonly ColunaRentabilidade[],
  marcadas: readonly string[] | null,
): number {
  const agora = metricasVisiveis(metricas, marcadas);
  const padrao = metricasVisiveis(metricas, null);
  return metricas.filter((c) => agora.includes(c.chave) !== padrao.includes(c.chave)).length;
}

const vazio = (v: CelulaRentabilidade): boolean => v === null || v === "";

/**
 * A variação do comparado para o principal — a única conta dela no sistema:
 *
 * - **percentual:** a diferença, em pontos percentuais;
 * - **valor, quantidade e dias:** `(principal − comparado) ÷ |comparado|`, em %. Pelo valor absoluto,
 *   o sinal diz se o número subiu: de −10 mil para +5 mil é +150%.
 *
 * `null` = não há variação (o comparado é zero): a tela mostra "—". `""` = não há número de um dos
 * lados (o rodapé que a 9815 deixa vazio): fica vazia.
 */
export function variacao(principal: CelulaRentabilidade, comparado: CelulaRentabilidade, tipo: string): number | null | "" {
  if (vazio(principal) || vazio(comparado)) return "";
  const p = Number(principal);
  const c = Number(comparado);
  if (!Number.isFinite(p) || !Number.isFinite(c)) return "";
  if (tipo === "percentual") return p - c;
  return c === 0 ? null : ((p - c) / Math.abs(c)) * 100;
}

/**
 * O resultado como tabela. `marcadas` são as métricas escolhidas no botão Colunas (`null` = as do
 * padrão), e só valem na comparação.
 *
 * As linhas da comparação saem pela Receita Líq. do período principal, da maior para a menor: a API
 * manda primeiro as do principal e depois as que só existem no comparado, e uma receita negativa no
 * principal ficaria acima dos zeros delas.
 */
export function tabelaDaGrade(resultado: ResultadoRentabilidade, marcadas: readonly string[] | null): TabelaDaGrade {
  const { colunas, linhas, rodape, filtroAplicado } = resultado;
  const comparacao = resultado.comparacao ?? null;
  const pedida = filtroAplicado.comparacao ?? null;
  if (comparacao === null || pedida === null) {
    return { origem: resultado, colunas, linhas, rodape, grupos: null, ordemInicial: null };
  }

  const principal = { inicio: filtroAplicado.inicio ?? "", fim: filtroAplicado.fim ?? "" };
  const comparado = { inicio: pedida.inicio ?? "", fim: pedida.fim ?? "" };
  const nome = {
    principal: nomeCurtoDoPeriodo(principal.inicio, principal.fim),
    comparado: nomeCurtoDoPeriodo(comparado.inicio, comparado.fim),
  };
  const datas = {
    principal: periodo(principal.inicio, principal.fim),
    comparado: periodo(comparado.inicio, comparado.fim),
  };

  const textos = colunas.flatMap((coluna, indice) => (coluna.tipo === "texto" ? [{ coluna, indice }] : []));
  // `lado`: a posição da métrica nas linhas do comparado, que só têm métricas.
  const metricas = colunas
    .flatMap((coluna, indice) => (coluna.tipo === "texto" ? [] : [{ coluna, indice }]))
    .map((m, lado) => ({ ...m, lado }));
  const visiveis = new Set(metricasVisiveis(metricasDe(colunas), marcadas));
  const mostradas = metricas.filter((m) => visiveis.has(m.coluna.chave));

  const planas = mostradas.flatMap(({ coluna }): ColunaDaTabela[] => {
    const unidade = coluna.tipo === "percentual" ? "p.p." : "%";
    return [
      { ...coluna, rotulo: `${coluna.rotulo} ${nome.principal}`, curto: nome.principal, dica: datas.principal, abreGrupo: true },
      {
        ...coluna,
        chave: `${coluna.chave}|comparado`,
        rotulo: `${coluna.rotulo} ${nome.comparado}`,
        curto: nome.comparado,
        dica: datas.comparado,
      },
      {
        chave: `${coluna.chave}|variacao`,
        rotulo: `${coluna.rotulo} var. ${unidade}`,
        curto: `Var. ${unidade}`,
        dica: `${datas.principal} contra ${datas.comparado}`,
        tipo: "variacao",
        casas: 1,
      },
    ];
  });

  const tripla = (a: readonly CelulaRentabilidade[], b: readonly CelulaRentabilidade[]) =>
    mostradas.flatMap(({ coluna, indice, lado }): CelulaRentabilidade[] => {
      const p = a[indice] ?? null;
      const c = b[lado] ?? null;
      return [p, c, variacao(p, c, coluna.tipo)];
    });

  const rl = colunas.findIndex((c) => c.chave === CHAVE_DA_RL);
  const ordem = linhas.map((linha, i): CelulaRentabilidade[] => [linha[rl] ?? null, i]);
  const emOrdem = (rl < 0 ? ordem : ordenar(ordem, 0, "desc")).map(([, i]) => i as number);

  return {
    origem: resultado,
    colunas: [...textos.map((t) => t.coluna), ...planas],
    linhas: emOrdem.map((i) => {
      const linha = linhas[i] ?? [];
      return [...textos.map((t) => linha[t.indice] ?? null), ...tripla(linha, comparacao.linhas[i] ?? [])];
    }),
    rodape: [...textos.map((t) => rodape[t.indice] ?? null), ...tripla(rodape, comparacao.rodape)],
    grupos: mostradas.map(({ coluna }) => ({ chave: coluna.chave, rotulo: coluna.rotulo, colunas: 3 })),
    ordemInicial: rl < 0 ? null : `${colunas[rl]!.rotulo} ${nome.principal}`,
  };
}
```

- [ ] **Passo 5: a escolha das colunas**, no molde da loja da Exibição da DRE.

**Criar** `client-new-kpi/lib/rentabilidade/colunasDoComparativo.ts`:

```ts
/**
 * As métricas que a pessoa escolheu para a comparação de períodos, lembradas no banco por usuário
 * (ESPECIFICACAO_COMPARATIVO §5.6; docs/plataforma/PREFERENCIAS.md). Sem React e sem rede: a
 * instância, com o `GET` e o `POST` de verdade, mora em `hooks/useColunasDoComparativo.ts`.
 */

/** As chaves escolhidas; `null` = nunca escolheu, ou restaurou o padrão. */
export type Escolha = readonly string[] | null;

/** O corpo do `POST`. `null` apaga a chave no banco (`JSON_MERGEPATCH`): volta a valer o padrão. */
export interface TrechoDoComparativo {
  comparativo: { colunas: Escolha };
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * A escolha guardada no documento da tela, ou `null`. O documento é do banco e pode ser de outra
 * versão: o que não for uma lista de textos é ignorado. Chave que não existe mais não sai aqui —
 * quem sabe quais existem é a apuração (`metricasVisiveis`).
 */
export function lerColunas(documento: unknown): Escolha {
  if (!ehObjeto(documento) || !ehObjeto(documento.comparativo)) return null;
  const { colunas } = documento.comparativo;
  if (!Array.isArray(colunas)) return null;
  const chaves = [...new Set(colunas.filter((c): c is string => typeof c === "string" && c !== ""))];
  return chaves.length === 0 ? null : chaves;
}

const mesma = (a: Escolha, b: Escolha): boolean =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((c, i) => c === b[i]));

export interface LojaDasColunas {
  /** A escolha atual; o mesmo objeto enquanto nada muda (o `useSyncExternalStore` compara por identidade). */
  ler: () => Escolha;
  inscrever: (ouvinte: () => void) => () => void;
  /** O clique: vale na hora, e vai ao banco se difere do que ele tem. */
  mudar: (escolha: Escolha) => void;
  /** O que veio do banco, uma vez por `chave` (base:matrícula). */
  carregar: (chave: string, documento: unknown) => void;
  jaCarregou: (chave: string) => boolean;
}

/**
 * A escolha, fora do React, como a loja da Exibição da DRE. Antes de o banco responder nada é
 * gravado; o clique dado nesse meio-tempo vence a carga, e é gravado nela.
 */
export function criarLojaDasColunas(gravar: (trecho: TrechoDoComparativo) => void): LojaDasColunas {
  let atual: Escolha = null;
  let noBanco: Escolha = null;
  let carregadoPara: string | null = null;
  let clicou = false;
  const ouvintes = new Set<() => void>();

  const trocar = (escolha: Escolha) => {
    if (mesma(atual, escolha)) return;
    atual = escolha;
    for (const ouvinte of ouvintes) ouvinte();
  };
  const gravarSeMudou = () => {
    if (mesma(atual, noBanco)) return;
    noBanco = atual;
    gravar({ comparativo: { colunas: atual } });
  };

  return {
    ler: () => atual,
    inscrever: (ouvinte) => {
      ouvintes.add(ouvinte);
      return () => {
        ouvintes.delete(ouvinte);
      };
    },
    mudar: (escolha) => {
      trocar(escolha);
      if (carregadoPara === null) clicou = true;
      else gravarSeMudou();
    },
    carregar: (chave, documento) => {
      if (carregadoPara === chave) return;
      carregadoPara = chave;
      noBanco = lerColunas(documento);
      if (clicou) gravarSeMudou();
      else trocar(noBanco);
      clicou = false;
    },
    jaCarregou: (chave) => carregadoPara === chave,
  };
}
```

- [ ] **Passo 6: rodar e ver passar.** O comando do passo 2 e, depois:

```bash
(cd client-new-kpi && npx tsc --noEmit -p . && npx eslint lib/rentabilidade)
```

Esperado: `✓ rt20 passou — 301 conferências`, `✓ rt21 passou — 321 conferências`,
`✓ rt26b passou — 77 conferências`, e o `tsc` e o `eslint` sem saída.

- [ ] **Passo 7: checkpoint.** Mensagem, se houver commit:
  `feat(rentabilidade): a tabela de dois períodos, com a variação`.

---

### Tarefa 6: a grade em dois andares e o botão Colunas

**Arquivos:**
- Criar: `client-new-kpi/hooks/useColunasDoComparativo.ts`
- Criar: `client-new-kpi/app/rentabilidade/MenuDeColunas.tsx`
- Modificar: `client-new-kpi/app/rentabilidade/GradeVirtual.tsx`
- Modificar: `client-new-kpi/app/rentabilidade/page.tsx`
- Modificar: `client-new-kpi/app/globals.css`
- Modificar: `docs/plataforma/PREFERENCIAS.md`

**Interfaces:**
- Consome: `tabelaDaGrade`, `metricasDe`, `metricasVisiveis`, `alternarMetrica`, `metricasForaDoPadrao` e
  `criarLojaDasColunas` (tarefa 5); `/api/preferencias/rentabilidade` (tarefa 3); `ContagemDeAlteracoes`
  (já existe).
- Produz: `useColunasDoComparativo(): [Escolha, (escolha: Escolha) => void]`;
  `<MenuDeColunas metricas escolha onMudar />`.
- Muda: `<GradeVirtual tabela ordem aoMudarOrdem />` — recebe a **tabela**, e não mais o resultado.

Não há teste automático de componente no projeto. A lógica desta tela está provada na tarefa 5; aqui
valem o `tsc`, o `eslint`, os testes que já existem e a conferência na tela (tarefa 9). Até a tarefa 8 a
comparação não é alcançável, e a grade de um período tem de continuar idêntica.

- [ ] **Passo 1: a escolha ligada à rede**, no molde do `useExibicao`: um `GET` por base e matrícula, e os
  `POST` em fila.

**Criar** `client-new-kpi/hooks/useColunasDoComparativo.ts`:

```ts
"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSessao } from "@/hooks/useSessao";
import { criarLojaDasColunas, type Escolha } from "@/lib/rentabilidade/colunasDoComparativo";
import { apiClient } from "@/services/apiClient";

/**
 * As colunas escolhidas para a comparação de períodos, guardadas por usuário no banco. A regra mora
 * em `lib/rentabilidade/colunasDoComparativo.ts`; aqui é só a rede, no molde do `useExibicao`.
 */

const CAMINHO = "/api/preferencias/rentabilidade";

/** Uma gravação de cada vez, na ordem dos cliques. Falhou, segue: a escolha vale até fechar a aba. */
let fila: Promise<unknown> = Promise.resolve();

const loja = criarLojaDasColunas((trecho) => {
  fila = fila.then(() => apiClient.post(CAMINHO, trecho)).catch(() => undefined);
});

/** A escolha (`null` = o padrão) e como mudá-la. Lê o banco uma vez por base e matrícula. */
export function useColunasDoComparativo(): [Escolha, (escolha: Escolha) => void] {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;
  const matricula = usuario?.matricula;

  useEffect(() => {
    if (!baseId || matricula === undefined) return;
    const chave = `${baseId}:${matricula}`;
    if (loja.jaCarregou(chave)) return;

    let viva = true;
    apiClient
      .get<unknown>(CAMINHO)
      .catch(() => ({}))
      .then((salvo) => {
        if (viva) loja.carregar(chave, salvo);
      });
    return () => {
      viva = false;
    };
  }, [baseId, matricula]);

  // No servidor, o padrão: o HTML inicial e a hidratação concordam.
  return [useSyncExternalStore(loja.inscrever, loja.ler, () => null), loja.mudar];
}
```

- [ ] **Passo 2: o botão Colunas.** O `Esc` é ouvido na captura e para ali: com a grade em tela cheia, a mesma
  tecla sairia dela também.

**Criar** `client-new-kpi/app/rentabilidade/MenuDeColunas.tsx`:

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { Escolha } from "@/lib/rentabilidade/colunasDoComparativo";
import { alternarMetrica, metricasForaDoPadrao, metricasVisiveis } from "@/lib/rentabilidade/tabelaDaGrade";
import { ContagemDeAlteracoes } from "@/components/ui/ContagemDeAlteracoes";
import type { ColunaRentabilidade } from "@/types/rentabilidade";

/**
 * O botão Colunas da comparação de períodos (ESPECIFICACAO_COMPARATIVO §5.2), no desenho e no
 * comportamento do menu Exibição da DRE: clique fora e `Esc` fecham, e marcar não fecha — quem abre
 * para trocar uma coluna costuma trocar duas, e a grade atrás já mostra o efeito.
 *
 * Lista todas as métricas que a API mandou. Marcar não consulta o banco. Ao menos uma fica: a
 * última marcada não se desmarca, e o `title` diz por quê.
 */
export function MenuDeColunas({
  metricas,
  escolha,
  onMudar,
}: {
  metricas: readonly ColunaRentabilidade[];
  /** As chaves marcadas; `null` = as do padrão. */
  escolha: Escolha;
  onMudar: (escolha: Escolha) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    // Na captura, e parando ali: com a grade em tela cheia, o mesmo `Esc` sairia dela também.
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setAberto(false);
    };
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc, true);
    };
  }, [aberto]);

  const visiveis = metricasVisiveis(metricas, escolha);
  const fora = metricasForaDoPadrao(metricas, escolha);

  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="true"
        title="Escolher as colunas da comparação"
        className={cn(
          "flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5",
          "text-[length:var(--fs-apoio)] font-medium",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
          aberto
            ? "border-[var(--primary)] text-[var(--text-primary)]"
            : "border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
        )}
      >
        <IconeColunas />
        Colunas
        <ContagemDeAlteracoes numero={fora} singular="coluna alterada" plural="colunas alteradas" />
      </button>

      {aberto && (
        <div
          role="group"
          aria-label="Colunas da comparação"
          className={cn(
            "absolute top-full right-0 z-30 mt-1 flex max-h-[min(26rem,60vh)] w-max max-w-[90vw] min-w-[13rem] flex-col",
            "rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] shadow-[var(--shadow-float)]",
            // Na tela estreita a barra quebra em linhas e o botão vai para a esquerda: preso a ele, o
            // menu abriria para fora da tela. Ali ele fica no canto de baixo.
            "max-lg:fixed max-lg:top-auto max-lg:right-3 max-lg:bottom-3 max-lg:mt-0",
          )}
        >
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {metricas.map((m) => {
              const marcada = visiveis.includes(m.chave);
              const unica = marcada && visiveis.length === 1;
              return (
                <label
                  key={m.chave}
                  title={unica ? "Ao menos uma coluna fica na grade." : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-1 whitespace-nowrap",
                    unica ? "cursor-not-allowed" : "cursor-pointer hover:bg-[var(--surface-3)]",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={marcada}
                    disabled={unica}
                    onChange={(e) => onMudar(alternarMetrica(metricas, escolha, m.chave, e.target.checked))}
                    className="size-4 shrink-0 accent-[var(--primary)] disabled:opacity-50"
                  />
                  <span className="text-[length:var(--fs-apoio)] text-[var(--text-primary)]">{m.rotulo}</span>
                </label>
              );
            })}
          </div>
          <div className="shrink-0 border-t border-[var(--border)] p-1.5">
            {/* `aria-disabled`: ele se apaga no próprio clique, e um botão `disabled` perderia o foco. */}
            <button
              type="button"
              aria-disabled={fora === 0}
              onClick={fora === 0 ? undefined : () => onMudar(null)}
              className={cn(
                "w-full rounded-[var(--radius-sm)] px-2.5 py-1 text-left text-[length:var(--fs-apoio)] font-medium",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]",
                fora === 0
                  ? "cursor-not-allowed text-[var(--text-muted)]"
                  : "cursor-pointer text-[var(--primary)] hover:bg-[var(--surface-3)]",
              )}
            >
              Restaurar padrão
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Três colunas de uma tabela, em traço. */
function IconeColunas() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16M15 4v16" />
    </svg>
  );
}
```

- [ ] **Passo 3: a grade.** O cabeçalho ganha o segundo andar quando a tabela tem `grupos`; o Rank e os
  agrupamentos ocupam os dois. A rolagem volta ao começo quando muda a `origem`, e não quando se marca uma
  coluna.

**Modificar** `client-new-kpi/app/rentabilidade/GradeVirtual.tsx`:

```diff
@@ -2,10 +2,11 @@
 
 import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
 import { cn } from "@/lib/cn";
-import { colunaDeCodigos, formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
+import { SEM_VARIACAO, colunaDeCodigos, formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
 import { alturaDaLinha, colunasPresas, escalaDaCaixa, janela, passoDasLinhas } from "@/lib/rentabilidade/janela";
 import { ordenar, proximaOrdem, resolverOrdem, type Direcao, type Ordem } from "@/lib/rentabilidade/ordenacao";
-import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";
+import type { ColunaDaTabela, TabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
+import type { CelulaRentabilidade, ColunaRentabilidade } from "@/types/rentabilidade";
 
 /**
  * A grade da Rentabilidade (ESPECIFICACAO §6.3), no desenho da tabela da DRE (`TabelaDre`): as
@@ -31,6 +32,8 @@ import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade }
  * - **Ordem:** a da 9815 (RL decrescente) ao abrir; o clique no cabeçalho alterna a direção. O
  *   Rank é a posição na ordem atual. A escolha mora em quem usa a grade (`ordem` / `aoMudarOrdem`),
  *   porque a exportação sai na mesma ordem.
+ * - **Na comparação de períodos** (`tabelaDaGrade`) o cabeçalho tem dois andares: a métrica em cima,
+ *   os dois períodos e a variação embaixo. O resto é igual: para o corpo, são só mais colunas.
  */
 
 const CELULA = "px-[var(--celula-x)] py-[var(--celula-y)] whitespace-nowrap";
@@ -52,11 +55,13 @@ const EM_POR_LETRA = 0.62;
 type Forma = "numero" | "codigo" | "nome";
 
 interface ColunaDaGrade {
-  coluna: ColunaRentabilidade;
+  coluna: ColunaDaTabela;
   indice: number;
   forma: Forma;
   /** A largura do texto mais comprido da coluna, em CSS (`13ch` nos números, `em` nos nomes). */
   largura: string;
+  /** A divisória à esquerda: a forte abre o grupo da métrica, a fina separa as outras. */
+  divisoria: "col-bloco" | "col-interna" | undefined;
 }
 
 /** A coluna presa: a classe e o `left` medido. A última leva a divisória da direita. */
@@ -70,17 +75,18 @@ interface Presa {
  * na tela é o mesmo objeto — a grade não tem por que se desenhar de novo.
  */
 export const GradeVirtual = memo(function GradeVirtual({
-  resultado,
+  tabela,
   ordem,
   aoMudarOrdem,
 }: {
-  resultado: ResultadoRentabilidade;
+  tabela: TabelaDaGrade;
   /** A ordem escolhida pelo clique; `null` = a padrão (RL decrescente). */
   ordem: Ordem | null;
   aoMudarOrdem: (ordem: Ordem) => void;
 }) {
-  const { colunas, linhas, rodape } = resultado;
+  const { origem, colunas, linhas, rodape, grupos } = tabela;
   const total = linhas.length;
+  const andares = grupos === null ? 1 : 2;
 
   const rolagem = useRef<HTMLDivElement>(null);
   const cabecalho = useRef<HTMLTableRowElement>(null);
@@ -105,6 +111,7 @@ export const GradeVirtual = memo(function GradeVirtual({
           indice,
           forma,
           largura: forma === "nome" ? `${(caracteres * EM_POR_LETRA).toFixed(2)}em` : `${caracteres}ch`,
+          divisoria: forma !== "numero" ? undefined : coluna.abreGrupo ? "col-bloco" : "col-interna",
         };
       }),
     [colunas, linhas, rodape],
@@ -165,13 +172,14 @@ export const GradeVirtual = memo(function GradeVirtual({
     setLefts((l) => (l.length === presas.length && l.every((x, i) => Math.abs(x - (presas[i] ?? 0)) < 0.01) ? l : presas));
   }, [candidatas, total]);
 
-  // Resultado novo: volta ao topo e à esquerda. Antes da medida abaixo, que lê a posição.
+  // Resultado novo: volta ao topo e à esquerda. Antes da medida abaixo, que lê a posição. Marcar uma
+  // coluna faz outra tabela do MESMO resultado, e a rolagem fica onde estava.
   useLayoutEffect(() => {
     const caixa = rolagem.current;
     if (!caixa) return;
     caixa.scrollTop = 0;
     caixa.scrollLeft = 0;
-  }, [resultado]);
+  }, [origem]);
 
   // Depois de cada desenho, antes da pintura: a linha medida e as colunas presas nunca aparecem
   // erradas, nem no primeiro quadro.
@@ -217,6 +225,49 @@ export const GradeVirtual = memo(function GradeVirtual({
   const altura = alturaLinha ?? ALTURA_INICIAL;
   const totalDeColunas = grade.length + 1;
 
+  /** O título de uma coluna, que a ordena. Embaixo de um grupo, o nome é o curto. */
+  const titulo = (c: ColunaDaGrade, p: Presa | null, rowSpan?: number) => {
+    const ativa = c.indice === indiceDaOrdem;
+    const { coluna } = c;
+    const dica = ativa
+      ? `Ordenado por ${coluna.rotulo}, ${direcao === "asc" ? "do menor para o maior" : "do maior para o menor"}. Clique para inverter.`
+      : `Ordenar por ${coluna.rotulo}`;
+    return (
+      <th
+        key={coluna.chave}
+        scope="col"
+        rowSpan={rowSpan}
+        aria-sort={ativa ? (direcao === "asc" ? "ascending" : "descending") : undefined}
+        className={cn(
+          CABECALHO,
+          // Títulos centralizados, como na DRE; só os nomes à esquerda (a Descrição de lá).
+          c.forma === "nome" ? "text-left" : "text-center",
+          ativa ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]",
+          c.divisoria,
+          classeDaPresa(p),
+        )}
+        style={estiloDaPresa(p)}
+      >
+        <button
+          type="button"
+          onClick={() => aoOrdenar(coluna)}
+          title={coluna.dica ? `${coluna.dica}\n${dica}` : dica}
+          className={cn(
+            "inline-flex w-full cursor-pointer items-center gap-1 rounded-[var(--radius-sm)] uppercase transition-colors hover:text-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
+            c.forma === "nome" ? "justify-start" : "justify-center",
+          )}
+        >
+          {coluna.curto ?? coluna.rotulo}
+          {/* A seta só na coluna ordenada, mas o lugar dela em todas: ordenar não
+              alarga a coluna e não empurra as outras. */}
+          <span aria-hidden className={cn("text-[0.85em] leading-none", !ativa && "invisible")}>
+            {direcao === "asc" ? "▲" : "▼"}
+          </span>
+        </button>
+      </th>
+    );
+  };
+
   return (
     <div
       ref={rolagem}
@@ -227,59 +278,39 @@ export const GradeVirtual = memo(function GradeVirtual({
       aria-label="Grade da rentabilidade"
       className="tabela-rolagem grade-virtual focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]"
     >
-      <table aria-rowcount={total + 2} className="w-full border-collapse text-[length:var(--fs-base)]">
+      <table aria-rowcount={total + andares + 1} className="w-full border-collapse text-[length:var(--fs-base)]">
         <thead>
           <tr ref={cabecalho} aria-rowindex={1}>
+            {/* Com dois andares, o Rank e os agrupamentos ocupam os dois; é esta linha que `medir` lê
+                para prendê-los. */}
             <th
               scope="col"
+              rowSpan={grupos ? 2 : undefined}
               className={cn(CABECALHO, "text-center text-[var(--text-muted)]", classeDaPresa(presaDoRank))}
               style={estiloDaPresa(presaDoRank)}
               title="A posição na ordem atual da grade"
             >
               Rank
             </th>
-            {grade.map((c, j) => {
-              const ativa = c.indice === indiceDaOrdem;
-              const p = presasDaGrade[j] ?? null;
-              return (
-                <th
-                  key={c.coluna.chave}
-                  scope="col"
-                  aria-sort={ativa ? (direcao === "asc" ? "ascending" : "descending") : undefined}
-                  className={cn(
-                    CABECALHO,
-                    // Títulos centralizados, como na DRE; só os nomes à esquerda (a Descrição de lá).
-                    c.forma === "nome" ? "text-left" : "text-center",
-                    ativa ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]",
-                    c.forma === "numero" && "col-interna",
-                    classeDaPresa(p),
-                  )}
-                  style={estiloDaPresa(p)}
-                >
-                  <button
-                    type="button"
-                    onClick={() => aoOrdenar(c.coluna)}
-                    title={
-                      ativa
-                        ? `Ordenado por ${c.coluna.rotulo}, ${direcao === "asc" ? "do menor para o maior" : "do maior para o menor"}. Clique para inverter.`
-                        : `Ordenar por ${c.coluna.rotulo}`
-                    }
-                    className={cn(
-                      "inline-flex w-full cursor-pointer items-center gap-1 rounded-[var(--radius-sm)] uppercase transition-colors hover:text-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
-                      c.forma === "nome" ? "justify-start" : "justify-center",
-                    )}
-                  >
-                    {c.coluna.rotulo}
-                    {/* A seta só na coluna ordenada, mas o lugar dela em todas: ordenar não
-                        alarga a coluna e não empurra as outras. */}
-                    <span aria-hidden className={cn("text-[0.85em] leading-none", !ativa && "invisible")}>
-                      {direcao === "asc" ? "▲" : "▼"}
-                    </span>
-                  </button>
-                </th>
-              );
-            })}
+            {grade.map((c, j) =>
+              grupos === null
+                ? titulo(c, presasDaGrade[j] ?? null)
+                : c.coluna.tipo === "texto" && titulo(c, presasDaGrade[j] ?? null, 2),
+            )}
+            {grupos?.map((g) => (
+              <th
+                key={g.chave}
+                scope="colgroup"
+                colSpan={g.colunas}
+                className={cn(CABECALHO, "col-bloco text-center text-[var(--text-secondary)]")}
+              >
+                {g.rotulo}
+              </th>
+            ))}
           </tr>
+          {grupos && (
+            <tr aria-rowindex={2}>{grade.map((c) => c.coluna.tipo !== "texto" && titulo(c, null))}</tr>
+          )}
         </thead>
 
         <tbody ref={corpo}>
@@ -288,6 +319,7 @@ export const GradeVirtual = memo(function GradeVirtual({
             <LinhaDaGrade
               key={inicio + k}
               posicao={inicio + k}
+              indiceAria={inicio + k + andares + 1}
               linha={linha}
               grade={grade}
               presaDoRank={presaDoRank}
@@ -301,14 +333,14 @@ export const GradeVirtual = memo(function GradeVirtual({
                 colSpan={totalDeColunas}
                 className="px-[var(--celula-x)] py-12 text-center text-[length:var(--fs-base)] text-[var(--text-muted)]"
               >
-                Nenhuma linha: não houve movimento com estes filtros no período.
+                Nenhuma linha: não houve movimento com estes filtros {grupos ? "em nenhum dos dois períodos" : "no período"}.
               </td>
             </tr>
           )}
         </tbody>
 
         <tfoot>
-          <tr aria-rowindex={total + 2}>
+          <tr aria-rowindex={total + andares + 1}>
             <td
               className={cn(CELULA, "text-left font-semibold text-[var(--text-primary)]", classeDaPresa(presaDoRank))}
               style={estiloDaPresa(presaDoRank)}
@@ -325,7 +357,7 @@ export const GradeVirtual = memo(function GradeVirtual({
                   className={cn(
                     CELULA,
                     c.forma === "nome" ? "text-left" : "tabular text-right font-bold",
-                    c.forma === "numero" && "col-interna",
+                    c.divisoria,
                     corDoNumero(texto),
                     classeDaPresa(p),
                   )}
@@ -349,12 +381,15 @@ export const GradeVirtual = memo(function GradeVirtual({
  */
 const LinhaDaGrade = memo(function LinhaDaGrade({
   posicao,
+  indiceAria,
   linha,
   grade,
   presaDoRank,
   presas,
 }: {
   posicao: number;
+  /** A linha da tabela, contando o cabeçalho. */
+  indiceAria: number;
   linha: readonly CelulaRentabilidade[];
   grade: ColunaDaGrade[];
   presaDoRank: Presa | null;
@@ -363,7 +398,7 @@ const LinhaDaGrade = memo(function LinhaDaGrade({
   return (
     <tr
       data-posicao={posicao}
-      aria-rowindex={posicao + 2}
+      aria-rowindex={indiceAria}
       className={cn(
         "border-b border-[var(--border)] transition-colors duration-[var(--dur-instant)]",
         // A zebra da DRE, pela posição na lista inteira (e não `odd:`, que contaria o espaçador
@@ -398,7 +433,7 @@ const LinhaDaGrade = memo(function LinhaDaGrade({
               CELULA,
               "tabular text-right",
               c.forma === "numero" ? corDoNumero(texto) : "text-[var(--text-primary)]",
-              c.forma === "numero" && "col-interna",
+              c.divisoria,
               classeDaPresa(p),
             )}
             style={estiloDaPresa(p)}
@@ -432,11 +467,12 @@ function Medida({ largura }: { largura: string }) {
 /**
  * A cor do número, pelo texto que aparece: negativo (entre parênteses) na cor negativa, zero
  * apagado — como na DRE —, o resto na cor do texto. Sem o verde do positivo da DRE: numa grade de
- * 27 colunas de valores quase todos positivos, tudo verde não destaca nada.
+ * 27 colunas de valores quase todos positivos, tudo verde não destaca nada. A variação negativa
+ * ("-14,0") fica na cor do texto: devolução que cai é boa, receita que cai é ruim, e a grade não julga.
  */
 function corDoNumero(texto: string): string {
   if (texto.startsWith("(")) return "text-[var(--negative)]";
-  if (texto === "" || /^[0.,]+$/.test(texto)) return "text-[var(--text-muted)]";
+  if (texto === "" || texto === SEM_VARIACAO || /^[0.,]+$/.test(texto)) return "text-[var(--text-muted)]";
   return "text-[var(--text-primary)]";
 }
 
```

**Modificar** `client-new-kpi/app/globals.css`:

```diff
@@ -2485,6 +2485,22 @@ html[data-tema="claro"] .cartao-login {
   box-shadow: inset 1px 0 0 var(--divisor-coluna), inset 0 1px 0 var(--border-strong);
 }
 
+/* A comparação de períodos: a métrica abre com a divisória forte também no total. */
+.grade-virtual tfoot td.col-bloco {
+  box-shadow: inset 2px 0 0 var(--divisor-bloco), inset 0 1px 0 var(--border-strong);
+}
+
+/* Com o cabeçalho em dois andares, o Rank e os agrupamentos ocupam os dois a partir da primeira linha.
+   Quem termina no corpo são eles, e a linha de baixo deles é a do fim do cabeçalho, não a que separa
+   os andares. */
+.tabela-rolagem.grade-virtual thead tr > th[rowspan] {
+  box-shadow: inset 0 -1px 0 var(--border-strong);
+}
+
+.tabela-rolagem.grade-virtual thead tr > th[rowspan].ultima-presa {
+  box-shadow: inset -1px 0 0 var(--border), inset 0 -1px 0 var(--border-strong);
+}
+
 .grade-virtual tfoot td.ultima-presa {
   box-shadow: inset -1px 0 0 var(--border), inset 0 1px 0 var(--border-strong);
 }
```

- [ ] **Passo 4: a página.** A tabela é memorizada: a página se redesenha a cada segundo da apuração, e a grade
  é `memo`. Desmarcar a métrica que dava a ordem volta à ordem inicial.

**Modificar** `client-new-kpi/app/rentabilidade/page.tsx`:

```diff
@@ -1,6 +1,6 @@
 "use client";
 
-import { useEffect, useId, useRef, useState } from "react";
+import { useEffect, useId, useMemo, useRef, useState } from "react";
 import { AppShell } from "@/components/layout/AppShell";
 import { IconeExportar } from "@/components/dre-gerencial/MenuExportar";
 import { AvisoDeApuracao } from "@/app/rentabilidade/AvisoDeApuracao";
@@ -8,7 +8,9 @@ import { FatosDaBarra } from "@/app/rentabilidade/FatosDaBarra";
 import { FiltrosRentabilidade, OPCOES_CARREGANDO } from "@/app/rentabilidade/FiltrosRentabilidade";
 import { GradeVirtual } from "@/app/rentabilidade/GradeVirtual";
 import { GraficoDeColunas } from "@/app/rentabilidade/GraficoDeColunas";
+import { MenuDeColunas } from "@/app/rentabilidade/MenuDeColunas";
 import { BotaoExpandir } from "@/components/ui/BotaoExpandir";
+import { useColunasDoComparativo } from "@/hooks/useColunasDoComparativo";
 import { useApuracaoRentabilidade, useOpcoesRentabilidade } from "@/hooks/useRentabilidade";
 import { cn } from "@/lib/cn";
 import { fatosDoResultado } from "@/lib/rentabilidade/formato";
@@ -24,6 +26,8 @@ import {
   reconciliarTravas,
 } from "@/lib/rentabilidade/painel";
 import { pedidoPadrao, pedidoPesado } from "@/lib/rentabilidade/pedido";
+import { metricasDe, metricasVisiveis, tabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
+import type { Escolha } from "@/lib/rentabilidade/colunasDoComparativo";
 import type { ApuracaoRentabilidade, OpcoesRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";
 
 /**
@@ -163,7 +167,7 @@ export default function RentabilidadePage() {
   // resultado na tela (volta com ele ao cancelar ou falhar).
   const devolvido =
     !apurando && exibido
-      ? fatosDoResultado(exibido.linhas.length, apuracao.duracao, exibido.percentualDespesas, exibido.estoqueApuradoEm)
+      ? fatosDoResultado(exibido.linhas.length, apuracao.duracao, exibido.percentualDespesas, exibido.estoqueApuradoEm, exibido.comparacao)
       : [];
   // O envio que a tela representa: o em curso, ou o que produziu o resultado na tela.
   const referencia = apurando ? enviado : envioDoExibido;
@@ -296,8 +300,8 @@ function Inicial({ motivo }: { motivo: React.ReactNode }) {
  *
  * - **A barra:** à esquerda o aviso quando os filtros já não são os que produziram o resultado, o do
  *   Exclusivo que não achou fornecedor e o que impede apurar; à direita, discretos, o que a apuração devolveu (`fatosDoResultado`:
- *   %Despesas, estoque, linhas e duração), a **Tela cheia** (como a da DRE; `Esc` volta) e o
- *   Exportar (`BotaoExportar`). O que foi pedido não se repete aqui: está no cabeçalho de filtros.
+ *   %Despesas, estoque, linhas e duração), as **Colunas** (só na comparação de períodos), a
+ *   **Tela cheia** (como a da DRE; `Esc` volta) e o Exportar (`BotaoExportar`). O que foi pedido não se repete aqui: está no cabeçalho de filtros.
  * - **O corpo** é a grade (tarefa 21), na altura que sobra, e abaixo o gráfico (tarefa 22).
  *   Enquanto apura ele fica esmaecido e `aria-busy` — e continua rolando e ordenando; a barra
  *   não, porque a legenda já descreve a apuração em curso.
@@ -330,6 +334,22 @@ function AreaDoResultado({
   const [ordem, setOrdem] = useState<Ordem | null>(null);
   /** A grade em tela cheia, como a tabela da DRE (`.tabela-expandida`). */
   const [expandida, setExpandida] = useState(false);
+  /** As métricas da comparação de períodos, lembradas por usuário. */
+  const [escolha, mudarEscolha] = useColunasDoComparativo();
+  // A mesma tabela enquanto nada muda: a página se redesenha a cada segundo da apuração, e a grade é
+  // `memo`. Num período só ela não depende da escolha.
+  const marcadas = resultado.comparacao ? escolha : null;
+  const tabela = useMemo(() => tabelaDaGrade(resultado, marcadas), [resultado, marcadas]);
+
+  const aoMudarColunas = (nova: Escolha) => {
+    mudarEscolha(nova);
+    // Saiu a coluna que dava a ordem: volta a inicial, e marcá-la de novo não traz a ordem de volta.
+    const metrica = ordem?.chave.split("|")[0];
+    const metricas = metricasDe(resultado.colunas);
+    if (metricas.some((c) => c.chave === metrica) && !metricasVisiveis(metricas, nova).includes(metrica ?? "")) {
+      setOrdem(null);
+    }
+  };
 
   // `Esc` sai da tela cheia — só sem modal aberto, como na DRE: o `<dialog>` fecha no `Esc`
   // por conta própria, e um `Esc` não deve fechar os dois de uma vez.
@@ -367,6 +387,9 @@ function AreaDoResultado({
         {/* O que a apuração devolveu, ao lado da Tela cheia e do Exportar. */}
         <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
           {devolvido.length > 0 && <FatosDaBarra titulo="O que a apuração devolveu" fatos={devolvido} discreto />}
+          {resultado.comparacao && (
+            <MenuDeColunas metricas={metricasDe(resultado.colunas)} escolha={escolha} onMudar={aoMudarColunas} />
+          )}
           <BotaoExpandir expandida={expandida} onAlternar={() => setExpandida((e) => !e)} oQue="a grade" />
           <BotaoExportar
             resultado={resultado}
@@ -383,7 +406,7 @@ function AreaDoResultado({
           apurando && "resultado-anterior",
         )}
       >
-        <GradeVirtual resultado={resultado} ordem={ordem} aoMudarOrdem={setOrdem} />
+        <GradeVirtual tabela={tabela} ordem={ordem} aoMudarOrdem={setOrdem} />
         <GraficoDeColunas resultado={resultado} limite={limiteDoGrafico} />
       </div>
     </section>
```

- [ ] **Passo 5: conferir.**

```bash
for t in rt19_pedido_e_fluxo rt20_resumo_e_painel rt21_grade rt22_grafico rt23_exportacao rt26_periodo_comparado rt26b_tabela_da_comparacao; do
  node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/$t.mjs &
done; wait
```

```bash
(cd client-new-kpi && npx tsc --noEmit -p . && npx eslint app/rentabilidade lib/rentabilidade hooks/useColunasDoComparativo.ts)
```

Esperado: as sete linhas `✓` (78, 301, 321, 59, 47, 69 e 77 conferências), e o `tsc` e o `eslint` sem saída.

- [ ] **Passo 6: a documentação.**

**Modificar** `docs/plataforma/PREFERENCIAS.md`:

```diff
@@ -78,6 +78,15 @@ ela, ou com `null`, valem as seis iniciais.
 - Falhou a leitura: a tela fica no padrão. Falhou a gravação: a escolha vale até fechar a aba.
   Nenhuma das duas mostra erro.
 
+## A tela da Rentabilidade
+
+- `lib/rentabilidade/colunasDoComparativo.ts` — a leitura defensiva e a loja. Sem rede: o
+  [rt26b](../rotinas/9815-rentabilidade/validacao/rt26b_tabela_da_comparacao.mjs) roda este módulo.
+- `hooks/useColunasDoComparativo.ts` — a loja com o `POST` em fila e a carga, uma por base e matrícula.
+- **Métrica que a pessoa não pode mais ver, ou que não existe no agrupamento da vez, é ignorada na leitura e continua
+  guardada**: o estoque só sai em alguns agrupamentos, e não pode sumir da escolha por causa de uma apuração por RCA.
+- Falhas de leitura e de gravação: como no DRE.
+
 ## Para uma tela nova guardar as suas opções
 
 1. Acrescentar a rota da tela em `PreferenciasService.Telas` (e um caso no pr2).
```

- [ ] **Passo 7: checkpoint.** Mensagem, se houver commit:
  `feat(rentabilidade): a grade de dois períodos e o botão Colunas`.

---

### Tarefa 7: o gráfico e o Excel com os dois períodos

**Arquivos:**
- Modificar: `client-new-kpi/app/rentabilidade/page.tsx`
- Modificar: `client-new-kpi/app/globals.css`
- Modificar: `client-new-kpi/lib/rentabilidade/grafico.ts`
- Modificar: `client-new-kpi/app/rentabilidade/GraficoDeColunas.tsx`
- Modificar: `client-new-kpi/lib/rentabilidade/exportar.ts`
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt22_grafico.mjs`
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt23_exportacao.mjs`

**Interfaces:**
- Consome: `tabelaDaGrade` e `nomeCurtoDoPeriodo` (tarefa 5); `escolha`, já lida pela página (tarefa 6).
- Muda: `Barra` ganha `comparado?: number`; `ContextoDaExportacao` ganha `metricas?`, as colunas marcadas; e
  `gerarPlanilha(resultado, colunasVisiveis: readonly string[] | null, emitidoEm, contexto)` aceita `null`,
  que é o padrão.

- [ ] **Passo 1: escrever os testes que falham.**

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt22_grafico.mjs`:

```diff
@@ -67,6 +67,20 @@ eq(dez.map((b) => b.valor), esperadas, "as 10 maiores RL das 275");
 eq(dez[0], { rotulo: "WAGNER LUIZ PACHECO- DIST.CAPITAL", valor: 3624679.879413 }, "rótulo é a descrição, não o código");
 eq(linhas[0][1], dados[274][iNome], "as linhas do resultado não foram reordenadas");
 
+// ── a comparação de períodos: duas colunas por item ─────────────────────────────────────────
+{
+  const comparada = {
+    ...resultado(["rca"], [texto("CODRCA"), texto("RCA"), RB, RL], [[1, "ANA", 9, 50], [2, "BIA", 9, 70], [3, "CAIO", 9, 0], [4, "DUDA", 9, -5]]),
+    comparacao: { linhas: [[8, 60], [8, 0], [8, 900], [8, 7]], rodape: [32, 967], percentualDespesas: null, estoqueApuradoEm: null },
+  };
+  eq(barras(comparada, 3), [
+    { rotulo: "BIA", valor: 70, comparado: 0 },
+    { rotulo: "ANA", valor: 50, comparado: 60 },
+    { rotulo: "CAIO", valor: 0, comparado: 900 },
+  ], "as maiores do período principal, cada uma com a RL do comparado (a segunda métrica dele)");
+  ok(!("comparado" in dez[0]), "num período só, a barra não tem o segundo valor");
+}
+
 // ── dois ou mais agrupamentos ──────────────────────────────────────────────────────────────
 const dois = resultado(["filial", "rca"], [texto("CODFILIAL"), texto("CODRCA"), texto("RCA"), RL], [["7", 1, "A", 5]]);
 eq(barras(dois, 10), null, "dois agrupamentos → null");
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt23_exportacao.mjs`:

```diff
@@ -247,4 +247,39 @@ console.log(`  (R58: ${corpo.length} linhas × ${colR58.length} colunas, ${(gran
 const f58 = await abrir(grande);
 eq(f58.rowCount, linhaDe(f58, "Rank") + corpo.length + 1, "todas as linhas e o rodapé");
 
+// ── a comparação de períodos ──────────────────────────────────────────────────────────────
+{
+  const comparado = {
+    ...resultado,
+    filtroAplicado: { ...filtroAplicado, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } },
+    comparacao: {
+      linhas: [[1000, 40, 0], [0, 0, 4], [2000, 60, null]],
+      rodape: [3000, 100, null],
+      percentualDespesas: 31.2,
+      estoqueApuradoEm: "2026-10-31",
+    },
+  };
+  eq(nomeDoArquivo(comparado), "rentabilidade_rca_20261101-20261130_vs_20261001-20261031.xlsx", "o nome leva os dois períodos");
+
+  const f = await abrir(await gerarPlanilha(comparado, ["RECEITA_LIQUIDA", "Perc_Part"], emitido, contexto));
+  const cab = cabecalhoDe(f);
+  eq(cab.slice(3, 5), ["Período: 01/11 a 30/11/2026", "Comparado com: 01/10 a 31/10/2026"], "os dois períodos no cabeçalho");
+  ok(cab.includes("%Despesas: 33,516 em nov/2026 e 31,200 em out/2026"), "o %Despesas dos dois");
+  ok(cab.includes("Estoque de: 30/11/2026 em nov/2026 e 31/10/2026 em out/2026"), "o estoque dos dois");
+  ok(cab.includes("Ordem: Receita Líq. nov/2026, do maior para o menor"), "a ordem diz o período");
+  const r = linhaDe(f, "Rank");
+  eq(valores(f, r, 9), ["Rank", "CODRCA", "RCA", "Receita Líq. nov/2026", "Receita Líq. out/2026", "Receita Líq. var. %",
+    "% P. RL nov/2026", "% P. RL out/2026", "% P. RL var. p.p."], "um andar só de títulos, com as marcadas");
+  eq(valores(f, r + 1, 9), [1, 12, "=1+1", 3000, 2000, 50, 56.4875, 60, 56.4875 - 60], "a variação crua, com a precisão inteira");
+  eq(valores(f, r + 3, 6), [3, 6796, "ABEL", -200.25, 0, null], "comparado zero: a variação vai vazia, e não como traço");
+  eq(f.getCell(r + 1, 6).numFmt, "+#,##0.0;-#,##0.0;0.0", "a variação com o sinal e uma casa, como na tela");
+  eq(f.getCell(r + 4, 1).value, "Total", "o rodapé na última linha");
+  eq(f.getCell(r + 4, 6).value, ((4300.25 - 3000) / 3000) * 100, "a variação do total, sobre os dois totais");
+  eq(f.actualColumnCount, 9, "nenhuma coluna a mais");
+
+  const semRl = await abrir(await gerarPlanilha(comparado, ["QDE"], emitido, contexto));
+  ok(cabecalhoDe(semRl).includes("Ordem: Receita Líq. nov/2026, do maior para o menor"), "RL desmarcada: a ordem continua a dela, e o cabeçalho diz");
+  eq(valores(semRl, linhaDe(semRl, "Rank") + 1, 6), [1, 12, "=1+1", null, null, null], "sem número nos dois períodos: vazias");
+}
+
 console.log(`✓ rt23 passou — ${n} conferências`);
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
for t in rt22_grafico rt23_exportacao; do
  node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/$t.mjs &
done; wait
```

Esperado: o `rt22` para em `as maiores do período principal, cada uma com a RL do comparado (a segunda
métrica dele)`; e o `rt23`, em `o nome leva os dois períodos`.

- [ ] **Passo 3: o gráfico.** As barras são escolhidas pelo período principal, e a escala cobre os dois. O tom do
  comparado mede 3,9 de contraste no tema escuro e 3,2 no claro; o mínimo de um elemento gráfico é 3. Os
  pisos de altura do `globals.css` sobem com o segundo andar do cabeçalho e com a legenda.

**Modificar** `client-new-kpi/lib/rentabilidade/grafico.ts`:

```diff
@@ -11,6 +11,8 @@ import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade }
 export interface Barra {
   rotulo: string;
   valor: number;
+  /** A receita líquida do mesmo item no período comparado; só na comparação de períodos. */
+  comparado?: number;
 }
 
 const CHAVE_DA_RL = "RECEITA_LIQUIDA";
@@ -24,6 +26,8 @@ const CHAVE_DA_RL = "RECEITA_LIQUIDA";
  *   só tem até três (Motivo: código, motivo, culpa).
  * - **RL negativa** entra na mesma ordem (o `ORDER BY` da 9815): numa análise "só devolução" a
  *   primeira barra é a da menor devolução. Linha sem RL não vira barra.
+ * - **Na comparação de períodos** as barras são as mesmas, escolhidas pelo período principal, e cada
+ *   uma leva a RL do comparado.
  */
 export function barras(resultado: ResultadoRentabilidade, limite: number): Barra[] | null {
   const { colunas, linhas, filtroAplicado } = resultado;
@@ -32,13 +36,20 @@ export function barras(resultado: ResultadoRentabilidade, limite: number): Barra
   const rl = colunas.findIndex((c) => c.chave === CHAVE_DA_RL);
   if (rl < 0 || limite <= 0) return [];
 
-  const comValor = linhas.filter((l) => {
+  const comValor = linhas.flatMap((l, i): CelulaRentabilidade[][] => {
     const v = l[rl];
-    return v !== null && v !== undefined && Number.isFinite(Number(v));
+    return v !== null && v !== undefined && Number.isFinite(Number(v)) ? [[Number(v), i]] : [];
   });
-  return ordenar(comValor, rl, "desc")
+  // As linhas do comparado só têm métricas: a RL está na posição dela entre elas.
+  const comparadas = resultado.comparacao?.linhas;
+  const lado = colunas.slice(0, rl).filter((c) => c.tipo !== "texto").length;
+  return ordenar(comValor, 0, "desc")
     .slice(0, limite)
-    .map((l) => ({ rotulo: rotuloDa(l, colunas), valor: Number(l[rl]) }));
+    .map(([valor, i]) => ({
+      rotulo: rotuloDa(linhas[i as number] ?? [], colunas),
+      valor: valor as number,
+      ...(comparadas ? { comparado: Number(comparadas[i as number]?.[lado] ?? 0) } : {}),
+    }));
 }
 
 /**
```

**Modificar** `client-new-kpi/app/rentabilidade/GraficoDeColunas.tsx`:

```diff
@@ -4,6 +4,7 @@ import { memo, useId, useLayoutEffect, useRef, useState } from "react";
 import { cn } from "@/lib/cn";
 import { formatar } from "@/lib/rentabilidade/formato";
 import { abreviar, barras, escalaDoEixo, type Barra } from "@/lib/rentabilidade/grafico";
+import { nomeCurtoDoPeriodo } from "@/lib/rentabilidade/resumo";
 import type { ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";
 
 /**
@@ -25,6 +26,9 @@ import type { ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentab
  * Uma série só, então sem legenda (o título a nomeia). **RL negativa** (o "só devolução") desce
  * a partir do zero, na cor negativa: o sinal se lê pela direção, e não só pela cor.
  *
+ * **Na comparação de períodos** são duas colunas por item, lado a lado e na mesma escala: o período
+ * principal na cor de sempre e o comparado num tom apagado (`--serie-comparada`), com legenda.
+ *
  * `memo`: a página se redesenha a cada segundo da apuração, e o estado de aberto/recolhido mora
  * aqui — abrir o gráfico não redesenha a grade.
  */
@@ -55,7 +59,9 @@ export const GraficoDeColunas = memo(function GraficoDeColunas({
       className={cn(
         "painel-do-grafico flex shrink-0 flex-col border-t border-[var(--border)]",
         // No celular a grade já tem a altura mínima dela e a página rola: o painel não encolhe.
-        aberto && lista.length > 0 && "basis-[clamp(12rem,34vh,19rem)] md:min-h-[9.5rem] md:shrink",
+        aberto && lista.length > 0 && "basis-[clamp(12rem,34vh,19rem)] md:shrink",
+        // A legenda da comparação ocupa uma linha: o piso sobe com ela.
+        aberto && lista.length > 0 && (resultado.comparacao ? "md:min-h-[11.5rem]" : "md:min-h-[9.5rem]"),
       )}
     >
       <button
@@ -94,6 +100,9 @@ export const GraficoDeColunas = memo(function GraficoDeColunas({
 
 /** A largura da coluna desenhada e a mínima de cada posição (cabe um rótulo em duas linhas). */
 const LARGURA_DA_BARRA = 28;
+/** Na comparação, a de cada uma das duas, com um vão entre elas. */
+const LARGURA_DA_DUPLA = 20;
+const VAO_DA_DUPLA = 2;
 const LARGURA_MINIMA_EM = 8;
 /** A faixa dos rótulos, igual no eixo e no desenho para os dois terminarem na mesma altura. */
 const FAIXA_DOS_ROTULOS = "h-[3.25em] shrink-0";
@@ -112,7 +121,14 @@ function Colunas({
   useLayoutEffect(() => {
     if (rolagem.current) rolagem.current.scrollLeft = 0;
   }, [resultado]);
-  const { min, max, marcas } = escalaDoEixo(lista.map((b) => b.valor));
+  const { inicio, fim, comparacao } = resultado.filtroAplicado;
+  const nomes = comparacao && lista.some((b) => b.comparado !== undefined)
+    ? {
+        principal: nomeCurtoDoPeriodo(inicio ?? "", fim ?? ""),
+        comparado: nomeCurtoDoPeriodo(comparacao.inicio ?? "", comparacao.fim ?? ""),
+      }
+    : null;
+  const { min, max, marcas } = escalaDoEixo(lista.flatMap((b) => [b.valor, b.comparado ?? 0]));
   /** A posição vertical do valor, em % a partir do topo. */
   const y = (v: number) => ((max - v) / (max - min)) * 100;
   const fatia = 100 / lista.length;
@@ -120,6 +136,12 @@ function Colunas({
 
   return (
     <div className="flex min-h-0 flex-1 flex-col px-4 pb-1 text-[length:var(--fs-rotulo)]">
+      {nomes && (
+        <ul className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-[var(--text-secondary)]">
+          <Legenda cor="var(--primary)" nome={nomes.principal} />
+          <Legenda cor="var(--serie-comparada)" nome={nomes.comparado} />
+        </ul>
+      )}
       {/* A rolagem lateral (muitas colunas) leva o eixo junto, preso à esquerda: os dois têm a
           mesma altura mesmo quando a barra de rolagem come um pedaço dela. */}
       <div ref={rolagem} className="flex min-h-0 flex-1 overflow-x-auto overflow-y-hidden pt-2">
@@ -138,7 +160,11 @@ function Colunas({
           <div className="relative min-h-0 flex-1">
             <svg
               role="img"
-              aria-label="Colunas da receita líquida, da maior para a menor. Os valores estão na grade acima."
+              aria-label={
+                nomes
+                  ? `Colunas da receita líquida em ${nomes.principal} e em ${nomes.comparado}, da maior para a menor em ${nomes.principal}. Os valores estão na grade acima.`
+                  : "Colunas da receita líquida, da maior para a menor. Os valores estão na grade acima."
+              }
               width="100%"
               height="100%"
               className="absolute inset-0 block overflow-visible"
@@ -148,7 +174,11 @@ function Colunas({
               ))}
               {lista.map((b, i) => (
                 <g key={i} className="[&:hover>.barra]:opacity-75">
-                  <title>{`${b.rotulo}: ${formatar(b.valor, coluna)}`}</title>
+                  <title>
+                    {nomes
+                      ? `${b.rotulo}\n${nomes.principal}: ${formatar(b.valor, coluna)}\n${nomes.comparado}: ${formatar(b.comparado ?? 0, coluna)}`
+                      : `${b.rotulo}: ${formatar(b.valor, coluna)}`}
+                  </title>
                   {/* O alvo do ponteiro é a posição inteira, e não só a coluna: uma barra de
                       valor pequeno quase não tem altura. */}
                   <rect x={`${i * fatia}%`} y="0" width={`${fatia}%`} height="100%" fill="transparent" />
@@ -156,12 +186,24 @@ function Colunas({
                     className="barra"
                     x={`${(i + 0.5) * fatia}%`}
                     y={`${y(Math.max(b.valor, 0))}%`}
-                    width={LARGURA_DA_BARRA}
+                    width={nomes ? LARGURA_DA_DUPLA : LARGURA_DA_BARRA}
                     height={`${Math.abs(y(b.valor) - y(0))}%`}
-                    transform={`translate(${-LARGURA_DA_BARRA / 2} 0)`}
+                    transform={`translate(${nomes ? -LARGURA_DA_DUPLA - VAO_DA_DUPLA / 2 : -LARGURA_DA_BARRA / 2} 0)`}
                     rx={2}
                     fill={b.valor < 0 ? "var(--negative)" : "var(--primary)"}
                   />
+                  {b.comparado !== undefined && (
+                    <rect
+                      className="barra"
+                      x={`${(i + 0.5) * fatia}%`}
+                      y={`${y(Math.max(b.comparado, 0))}%`}
+                      width={LARGURA_DA_DUPLA}
+                      height={`${Math.abs(y(b.comparado) - y(0))}%`}
+                      transform={`translate(${VAO_DA_DUPLA / 2} 0)`}
+                      rx={2}
+                      fill="var(--serie-comparada)"
+                    />
+                  )}
                 </g>
               ))}
               {/* A linha do zero por cima das colunas: é dela que todas partem. */}
@@ -186,3 +228,12 @@ function Colunas({
     </div>
   );
 }
+
+function Legenda({ cor, nome }: { cor: string; nome: string }) {
+  return (
+    <li className="tabular flex items-center gap-1.5">
+      <span aria-hidden className="size-[0.8em] shrink-0 rounded-[2px]" style={{ background: cor }} />
+      {nome}
+    </li>
+  );
+}
```

**Modificar** `client-new-kpi/app/globals.css`:

```diff
@@ -34,6 +34,10 @@
   --primary-dim: rgb(59 130 246 / 0.08);
   --primary-glow: rgb(59 130 246 / 0.15);
   --primary-ring: rgb(59 130 246 / 0.25);
+  /* A segunda série de um gráfico de duas: o período comparado da Rentabilidade. Um tom apagado, que
+     recua diante do azul do principal e ainda se distingue do fundo (medido: 3,9 aqui e 3,2 no claro;
+     o mínimo de um elemento gráfico é 3). */
+  --serie-comparada: #64748b;
 
   /* ── Cores semânticas de dado ── */
   --positive: #10b981;
@@ -144,6 +148,7 @@ html[data-tema="claro"] {
      a cor de link do "Restaurar ordem do cadastro". #2563eb mede 5,17, e continua
      servindo de fundo com texto branco por cima. */
   --primary: #2563eb;
+  --serie-comparada: #8292aa;
 
   /* Verde, vermelho e âmbar do escuro no branco: 2,48, 3,50 e 2,15. Estes medem
      5,42, 5,93 e 4,84 — e são a cor dos números do DRE. */
@@ -2545,6 +2550,16 @@ html[data-tema="claro"] .cartao-login {
   .area-do-resultado:has(.painel-do-grafico[data-aberto]) {
     min-height: 24.5rem;
   }
+
+  /* Na comparação de períodos o cabeçalho tem um andar a mais e o gráfico, a legenda (piso de 11,5rem):
+     os pisos sobem com eles, para sobrarem as mesmas linhas à vista. */
+  .grade-virtual:has(thead tr + tr):has(+ .painel-do-grafico[data-aberto]) {
+    min-height: 12.5rem;
+  }
+
+  .area-do-resultado:has(thead tr + tr):has(.painel-do-grafico[data-aberto]) {
+    min-height: 29rem;
+  }
 }
 
 /* No celular a seção do resultado tem a altura do conteúdo (a página rola),
```

- [ ] **Passo 4: o Excel.** Sai a mesma tabela da grade, com um andar só de títulos e a variação como número. A
  que não existe vai como célula vazia: um traço viraria texto numa coluna de números.

**Modificar** `client-new-kpi/lib/rentabilidade/exportar.ts`:

```diff
@@ -11,7 +11,8 @@ import {
   textoDoFiltro,
 } from "@/lib/rentabilidade/painel";
 import { pedidoPadrao } from "@/lib/rentabilidade/pedido";
-import { dataBr, periodo } from "@/lib/rentabilidade/resumo";
+import { dataBr, nomeCurtoDoPeriodo, periodo } from "@/lib/rentabilidade/resumo";
+import { tabelaDaGrade, type TabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
 import type {
   CelulaRentabilidade,
   ColunaRentabilidade,
@@ -25,6 +26,9 @@ import type {
  * que descreve o pedido que produziu aquele resultado (o `filtroAplicado`, não o que a barra de
  * filtros tem agora). O mecanismo (ExcelJS, largura, congelamento, download) é o `lib/excel.ts`
  * da DRE.
+ *
+ * Na comparação de períodos saem as métricas marcadas, cada uma com as três colunas da grade e **um
+ * andar só de títulos** ("Receita Líq. nov/2026"): título mesclado atrapalha filtro e tabela dinâmica.
  */
 
 /** O que a planilha precisa da tela, além do resultado. */
@@ -33,6 +37,8 @@ export interface ContextoDaExportacao {
   opcoes: Pick<OpcoesRentabilidade, "dimensoes" | "filiais" | "acessos" | "padroes">;
   /** A ordem escolhida na grade; `null` = a padrão (RL decrescente). */
   ordem: Ordem | null;
+  /** As métricas marcadas na comparação de períodos; `null` = as do padrão. */
+  metricas?: readonly string[] | null;
 }
 
 const DOIS = (n: number) => String(n).padStart(2, "0");
@@ -43,6 +49,9 @@ function formatoNumerico(casas: number): string {
   return `${base};(${base})`;
 }
 
+/** A variação no Excel: uma casa e o sinal, como na tela; o valor vai inteiro. */
+const FORMATO_DA_VARIACAO = "+#,##0.0;-#,##0.0;0.0";
+
 /**
  * A célula de um valor da grade. Número vai cru, como número. Na coluna de agrupamento, o código
  * numérico sai sem separador de milhar, o decimal (%ICMS) no formato geral, e data e nome como o
@@ -50,6 +59,8 @@ function formatoNumerico(casas: number): string {
  */
 function celula(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): Celula {
   if (valor === null) return { v: null };
+  // A variação que não existe ("—" na tela) vai vazia: um traço viraria texto numa coluna de números.
+  if (coluna.tipo === "variacao") return valor === "" ? { v: null } : { v: Number(valor), z: FORMATO_DA_VARIACAO };
   if (coluna.tipo === "texto") {
     if (typeof valor === "number") return Number.isInteger(valor) ? { v: valor, z: "0" } : { v: valor };
     return { v: formatar(valor, coluna) };
@@ -61,10 +72,24 @@ function celula(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): Celula
 /** As linhas do cabeçalho: uma frase por linha, na coluna A (o texto passa por cima das vazias). */
 function cabecalho(
   resultado: ResultadoRentabilidade,
+  tabela: TabelaDaGrade,
   { opcoes, ordem }: ContextoDaExportacao,
   emitidoEm: Date,
 ): string[] {
   const filtro = resultado.filtroAplicado;
+  const comparado = filtro.comparacao?.inicio && filtro.comparacao.fim ? (filtro.comparacao as { inicio: string; fim: string }) : null;
+  /** "33,516" num período só; "33,516 em nov/2026 e 31,200 em out/2026" na comparação. */
+  const dosDois = <T,>(principal: T | null, outro: T | null | undefined, texto: (v: T) => string): string | null => {
+    const lados = [
+      { valor: principal, nome: nomeCurtoDoPeriodo(filtro.inicio ?? "", filtro.fim ?? "") },
+      ...(comparado ? [{ valor: outro ?? null, nome: nomeCurtoDoPeriodo(comparado.inicio, comparado.fim) }] : []),
+    ].flatMap(({ valor, nome }) => (valor === null ? [] : [comparado ? `${texto(valor)} em ${nome}` : texto(valor)]));
+    return lados.length === 0 ? null : lados.join(" e ");
+  };
+  const despesas = dosDois(resultado.percentualDespesas, resultado.comparacao?.percentualDespesas, (v) =>
+    formatar(v, { chave: "", rotulo: "", tipo: "percentual", casas: 3 }),
+  );
+  const estoque = dosDois(resultado.estoqueApuradoEm, resultado.comparacao?.estoqueApuradoEm, dataBr);
 
   // Os valores são os do pedido aplicado. Dos acessos vem só a marca "travado", e só para o
   // filtro que de fato foi (o GA travado não vai quando há RCA). A lista de fornecedores grande demais
@@ -88,8 +113,11 @@ function cabecalho(
   const alteradas = opcoesDiferentes(filtro, pedidoPadrao(opcoes));
   const agrupamentos = cadeiaDeAgrupamento(opcoes.dimensoes, filtro.agrupamentos, filtro.fornecedorExclusivo);
 
-  const efetiva = resolverOrdem(ordem, resultado.colunas);
-  const coluna = efetiva ? resultado.colunas[efetiva.indice] : undefined;
+  const efetiva = resolverOrdem(ordem, tabela.colunas);
+  // Sem a Receita Líq. entre as marcadas, a ordem ainda é a dela, que não está na planilha.
+  const coluna = efetiva
+    ? tabela.colunas[efetiva.indice]
+    : tabela.ordemInicial === null ? undefined : { rotulo: tabela.ordemInicial, tipo: "valor" };
   const sentido =
     coluna?.tipo === "texto"
       ? efetiva!.direcao === "asc" ? "crescente" : "decrescente"
@@ -100,15 +128,14 @@ function cabecalho(
     `Base: ${resultado.base.rotulo}`,
     `Filiais: ${filtro.filiais.join(", ")}`,
     ...(filtro.inicio && filtro.fim ? [`Período: ${periodo(filtro.inicio, filtro.fim)}`] : []),
+    ...(comparado ? [`Comparado com: ${periodo(comparado.inicio, comparado.fim)}`] : []),
     `Tipo de análise: ${rotuloDoTipo(filtro.tipoAnalise)}`,
     `Agrupado por: ${agrupamentos.map((a) => a.rotulo).join(" › ")}`,
     `Filtros: ${filtros.length === 0 ? "nenhum" : filtros.map(textoDoFiltro).join(" · ")}`,
     ...(avisoExclusivo ? [avisoExclusivo] : []),
     `Opções: ${alteradas.length === 0 ? "no padrão" : alteradas.join(" · ")}`,
-    ...(resultado.percentualDespesas === null
-      ? []
-      : [`%Despesas: ${formatar(resultado.percentualDespesas, { chave: "", rotulo: "", tipo: "percentual", casas: 3 })}`]),
-    ...(resultado.estoqueApuradoEm ? [`Estoque de: ${dataBr(resultado.estoqueApuradoEm)}`] : []),
+    ...(despesas ? [`%Despesas: ${despesas}`] : []),
+    ...(estoque ? [`Estoque de: ${estoque}`] : []),
     ...(coluna ? [`Ordem: ${coluna.rotulo}, ${sentido}`] : []),
     `Emitido em ${DOIS(emitidoEm.getDate())}/${DOIS(emitidoEm.getMonth() + 1)}/${emitidoEm.getFullYear()} às ${DOIS(emitidoEm.getHours())}:${DOIS(emitidoEm.getMinutes())}`,
   ];
@@ -122,21 +149,26 @@ const RODAPE: Estilo = { negrito: true, tamanho: 11, borda: { cima: DIVISORIA }
 const LARGURA_CONGELADA = 90;
 
 /**
- * A planilha do resultado, em memória. `colunasVisiveis` são as chaves das colunas à vista (hoje
- * a tela não esconde nenhuma: são todas); a ordem delas é a do resultado, como na grade.
+ * A planilha do resultado, em memória. `colunasVisiveis` são as chaves das colunas à vista: num
+ * período só, todas (a tela não esconde nenhuma); na comparação, as métricas marcadas, com os
+ * agrupamentos sempre. A ordem delas é a do resultado, como na grade.
  */
 export async function gerarPlanilha(
   resultado: ResultadoRentabilidade,
-  colunasVisiveis: readonly string[],
+  colunasVisiveis: readonly string[] | null,
   emitidoEm: Date,
   contexto: ContextoDaExportacao,
 ): Promise<ArrayBuffer> {
-  const visiveis = new Set(colunasVisiveis);
-  const colunas = resultado.colunas.flatMap((coluna, indice) => (visiveis.has(coluna.chave) ? [{ coluna, indice }] : []));
+  const tabela = tabelaDaGrade(resultado, colunasVisiveis);
+  // Na comparação a tabela já saiu só com as marcadas.
+  const visiveis = tabela.grupos === null && colunasVisiveis ? new Set(colunasVisiveis) : null;
+  const colunas = tabela.colunas.flatMap((coluna, indice) =>
+    visiveis === null || visiveis.has(coluna.chave) ? [{ coluna, indice }] : [],
+  );
 
   // A mesma ordenação da grade, sobre as linhas inteiras (a coluna da ordem pode estar escondida).
-  const ordem = resolverOrdem(contexto.ordem, resultado.colunas);
-  const linhas = ordem ? ordenar(resultado.linhas, ordem.indice, ordem.direcao) : resultado.linhas;
+  const ordem = resolverOrdem(contexto.ordem, tabela.colunas);
+  const linhas = ordem ? ordenar(tabela.linhas, ordem.indice, ordem.direcao) : tabela.linhas;
 
   const titulos: Celula[] = [{ v: "Rank", s: TITULO }, ...colunas.map(({ coluna }) => ({ v: coluna.rotulo, s: TITULO }))];
   const corpo = linhas.map((linha, posicao): Celula[] => [
@@ -145,10 +177,10 @@ export async function gerarPlanilha(
   ]);
   const rodape: Celula[] = [
     { v: "Total", s: RODAPE },
-    ...colunas.map(({ coluna, indice }) => ({ ...celula(resultado.rodape[indice] ?? null, coluna), s: RODAPE })),
+    ...colunas.map(({ coluna, indice }) => ({ ...celula(tabela.rodape[indice] ?? null, coluna), s: RODAPE })),
   ];
   const topo: Celula[][] = [
-    ...cabecalho(resultado, contexto, emitidoEm).map((v, i): Celula[] => [
+    ...cabecalho(resultado, tabela, contexto, emitidoEm).map((v, i): Celula[] => [
       { v, ...(i === 0 ? { s: { negrito: true, tamanho: 14 } } : {}) },
     ]),
     [],
@@ -160,7 +192,7 @@ export async function gerarPlanilha(
     Math.max("Total".length, String(linhas.length).length) + 2,
     // Piso de 10: o ExcelJS toma a largura 9 por "padrão" e não a grava.
     ...colunas.map(({ coluna, indice }) => {
-      const texto = larguraEmCaracteres(resultado.linhas, indice, coluna, resultado.rodape[indice] ?? null);
+      const texto = larguraEmCaracteres(tabela.linhas, indice, coluna, tabela.rodape[indice] ?? null);
       return Math.max(10, coluna.rotulo.length + 3, texto + 3);
     }),
   ];
@@ -183,11 +215,15 @@ export async function gerarPlanilha(
   return (await escreverXlsx([planilha])).arrayBuffer();
 }
 
-/** `rentabilidade_<agrupamento>_<aaaammdd>-<aaaammdd>.xlsx` (os agrupamentos, na ordem das colunas). */
+/**
+ * `rentabilidade_<agrupamento>_<aaaammdd>-<aaaammdd>.xlsx` (os agrupamentos, na ordem das colunas); na
+ * comparação, com `_vs_` e o outro período antes do `.xlsx`.
+ */
 export function nomeDoArquivo(resultado: ResultadoRentabilidade): string {
-  const { agrupamentos, inicio, fim } = resultado.filtroAplicado;
+  const { agrupamentos, inicio, fim, comparacao } = resultado.filtroAplicado;
   const dia = (iso: string | null) => (iso ?? "").slice(0, 10).replaceAll("-", "");
-  return `rentabilidade_${agrupamentos.join("-")}_${dia(inicio)}-${dia(fim)}.xlsx`;
+  const outro = comparacao ? `_vs_${dia(comparacao.inicio)}-${dia(comparacao.fim)}` : "";
+  return `rentabilidade_${agrupamentos.join("-")}_${dia(inicio)}-${dia(fim)}${outro}.xlsx`;
 }
 
 /** Gera o arquivo do que está na tela e o baixa. */
@@ -196,7 +232,8 @@ export async function exportarRentabilidade(
   contexto: ContextoDaExportacao,
   emitidoEm: Date = new Date(),
 ): Promise<void> {
-  const bytes = await gerarPlanilha(resultado, resultado.colunas.map((c) => c.chave), emitidoEm, contexto);
+  const visiveis = resultado.comparacao ? (contexto.metricas ?? null) : null;
+  const bytes = await gerarPlanilha(resultado, visiveis, emitidoEm, contexto);
   baixar(
     new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
     nomeDoArquivo(resultado),
```

**Modificar** `client-new-kpi/app/rentabilidade/page.tsx`:

```diff
@@ -393,7 +393,7 @@ function AreaDoResultado({
           <BotaoExpandir expandida={expandida} onAlternar={() => setExpandida((e) => !e)} oQue="a grade" />
           <BotaoExportar
             resultado={resultado}
-            contexto={{ opcoes, ordem }}
+            contexto={{ opcoes, ordem, metricas: escolha }}
             apurando={apurando}
           />
         </div>
```

- [ ] **Passo 5: rodar e ver passar.** O comando do passo 2 e, depois:

```bash
(cd client-new-kpi && npx tsc --noEmit -p . && npx eslint app/rentabilidade lib/rentabilidade)
```

Esperado: `✓ rt22 passou — 61 conferências`, `✓ rt23 passou — 61 conferências`, e o `tsc` e o `eslint` sem
saída.

- [ ] **Passo 6: checkpoint.** Mensagem, se houver commit:
  `feat(rentabilidade): gráfico e Excel com os dois períodos`.

---

### Tarefa 8: o filtro liga o modo

Só aqui a comparação aparece para quem usa a tela: a API, a grade, o gráfico e o Excel já a entendem.

**Arquivos:**
- Modificar: `client-new-kpi/app/rentabilidade/page.tsx`
- Modificar: `client-new-kpi/lib/rentabilidade/periodo.ts`
- Modificar: `client-new-kpi/components/ui/MenusDoPeriodo.tsx`
- Modificar: `client-new-kpi/app/rentabilidade/FiltrosRentabilidade.tsx`
- Modificar: `client-new-kpi/app/rentabilidade/ModaisDeFiltros.tsx`
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs`
- Modificar: `docs/rotinas/9815-rentabilidade/ESPECIFICACAO.md`

**Interfaces:**
- Consome: tudo de `pedidoComparado.ts` e o `avisoDeDuracoes` (tarefa 4); `MenuDePeriodo` e
  `AtalhosDePeriodo`, compartilhados com a DRE (já existem).
- Muda: `AtalhosDePeriodo` passa o `id` do atalho: `onEscolher(dataInicio, dataFim, id)`. A DRE ignora o
  terceiro argumento e não muda.

- [ ] **Passo 1: escrever o caso que falha:** o menu do Período sem o "em breve".

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs`:

```diff
@@ -9,7 +9,7 @@
  * aviso de filtros mudados, o resumo do seletor de filiais e o novo destino do foco.
  *
  * Tarefa 20c (o cabeçalho no padrão da DRE, com os filtros em modais): o menu de modo do Período
- * (compartilhado com a DRE, "Comparar períodos" em breve), os atalhos de período em datas de dia,
+ * (compartilhado com a DRE), os atalhos de período em datas de dia,
  * o texto do campo "Agrupar e filtrar" e a posição da lista da lupa dentro do modal.
  *
  *   node --experimental-transform-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs
@@ -559,20 +559,19 @@ eq(catalogo.filter((d) => rotuloCurto(d.rotulo) !== d.rotulo).map((d) => d.chave
 }
 
 // ── 20c: o menu de modo do Período na Rentabilidade ──────────────────────────────────────
-// Decisão do Gabriel (22/12/2026): a Comparativa fica para a fatia dela, e até lá o modo
-// aparece no menu como "em breve", com a explicação — o recurso das análises da DRE.
+// "Comparar períodos" esteve "em breve" até a fatia do comparativo (23/12/2026).
 {
   const itens = itensDoMenuDePeriodo(MODOS_DE_PERIODO, "periodo");
   eq(itens, [
     { valor: "periodo", rotulo: "Período", explicacao: "Um intervalo de datas, como na 9815.", marcado: true, desabilitado: false },
     {
       valor: "comparar",
-      rotulo: "Comparar períodos — em breve",
-      explicacao: "Dois períodos lado a lado, a comparativa da 9815.",
+      rotulo: "Comparar períodos",
+      explicacao: "Dois períodos lado a lado, com a variação entre eles.",
       marcado: false,
-      desabilitado: true,
+      desabilitado: false,
     },
-  ], "Período ativo e marcado; 'Comparar períodos — em breve', desabilitado, com a explicação");
+  ], "os dois modos, com o atual marcado");
 }
 
 // ── 20c: os atalhos de período, em datas de dia ──────────────────────────────────────────
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs
```

Esperado: para em `os dois modos, com o atual marcado`.

- [ ] **Passo 3: o modo e os atalhos.**

**Modificar** `client-new-kpi/lib/rentabilidade/periodo.ts`:

```diff
@@ -9,19 +9,13 @@ import { atalhosPeriodo, paraIso, type AtalhoPeriodo } from "@/lib/periodos";
 
 export type ModoDoPeriodo = "periodo" | "comparar";
 
-/**
- * Os modos do menu. **"Comparar períodos" fica "em breve"** até a fatia da Comparativa
- * (ESPECIFICACAO §2, "Fica para as próximas fatias"), por decisão do Gabriel em 22/12/2026: o
- * recurso aparece onde vai morar, desabilitado e explicado, como as análises da DRE que ainda
- * não estão prontas.
- */
+/** Os modos do menu. "Comparar períodos" abre a segunda linha de datas (ESPECIFICACAO_COMPARATIVO §5.1). */
 export const MODOS_DE_PERIODO = [
   { valor: "periodo", rotulo: "Período", explicacao: "Um intervalo de datas, como na 9815." },
   {
     valor: "comparar",
     rotulo: "Comparar períodos",
-    explicacao: "Dois períodos lado a lado, a comparativa da 9815.",
-    pronto: false,
+    explicacao: "Dois períodos lado a lado, com a variação entre eles.",
   },
 ] as const satisfies readonly ModoDoMenu<ModoDoPeriodo>[];
 
```

**Modificar** `client-new-kpi/components/ui/MenusDoPeriodo.tsx`:

```diff
@@ -159,7 +159,8 @@ export function AtalhosDePeriodo({
 }: {
   /** Os atalhos da tela, calculados a cada abertura (cada tela tem a sua regra de datas). */
   atalhos: () => AtalhoPeriodo[];
-  onEscolher: (dataInicio: string, dataFim: string) => void;
+  /** O `id` diz qual atalho foi escolhido: a comparação da Rentabilidade trata os relativos como regra. */
+  onEscolher: (dataInicio: string, dataFim: string, id: string) => void;
   /**
    * Como o botão se anuncia. No comparativo existem DOIS, um por intervalo, e o mesmo
    * rótulo nos dois deixaria quem navega por leitor de tela sem saber qual é qual —
@@ -217,7 +218,7 @@ export function AtalhosDePeriodo({
               type="button"
               role="menuitem"
               onClick={() => {
-                onEscolher(a.dataInicio, a.dataFim);
+                onEscolher(a.dataInicio, a.dataFim, a.id);
                 setAberto(false);
               }}
               className="flex w-full flex-col gap-0.5 rounded-[var(--radius-sm)] px-3 py-[var(--celula-y)] text-left hover:bg-[var(--surface-3)]"
```

- [ ] **Passo 4: a segunda linha de datas.** O aviso de durações fica numa região `role="status"` que existe
  desde que o modo liga: só o texto entra e sai, e o leitor de tela o anuncia.

**Modificar** `client-new-kpi/app/rentabilidade/FiltrosRentabilidade.tsx`:

```diff
@@ -4,7 +4,17 @@ import { useId, useRef, useState } from "react";
 import { cn } from "@/lib/cn";
 import { foraDoPadrao, opcoesAlteradas, reconciliarTravas, resumoDoAgrupamento, rotuloDoTipo } from "@/lib/rentabilidade/painel";
 import { pedidoPadrao } from "@/lib/rentabilidade/pedido";
+import {
+  atalhosDaComparacao,
+  comparando,
+  desligarComparacao,
+  escolherComparado,
+  ligarComparacao,
+  mudarComparado,
+  mudarPeriodo,
+} from "@/lib/rentabilidade/pedidoComparado";
 import { MODOS_DE_PERIODO, atalhosDaRentabilidade } from "@/lib/rentabilidade/periodo";
+import { avisoDeDuracoes } from "@/lib/periodoComparado";
 import { ModalAgruparEFiltrar, ModalOpcoes } from "@/app/rentabilidade/ModaisDeFiltros";
 import { BotaoApurar } from "@/components/ui/BotaoApurar";
 import { CAMPO, CAMPO_DATA, Campo, ROTULO } from "@/components/ui/CampoDoFiltro";
@@ -262,13 +272,16 @@ export function FiltrosRentabilidade({
 
 /**
  * O Período, no desenho do da DRE (`CampoPeriodo` de `FiltrosDre`): o botão de modo à esquerda,
- * as duas datas de dia, o relógio dos atalhos à direita. O modo é um só por ora — "Comparar
- * períodos" aparece no menu como "em breve" (`MODOS_DE_PERIODO`) —, e os atalhos terminam hoje
- * no "Mês atual", porque a Rentabilidade apura em Tempo Real (`atalhosDaRentabilidade`).
+ * as duas datas de dia, o relógio dos atalhos à direita. Os atalhos terminam hoje no "Mês atual",
+ * porque a Rentabilidade apura em Tempo Real (`atalhosDaRentabilidade`).
+ *
+ * **Comparar períodos** abre a segunda linha, com o "vs" no lugar do botão de modo, como o
+ * comparativo da DRE. O segundo período acompanha o primeiro até a pessoa digitar uma data nele
+ * (`lib/rentabilidade/pedidoComparado.ts`).
  *
  * Equivalente, e não o da DRE: o de lá edita o `FiltroApuracao` (modos por mês, por ano,
- * comparativo com segundo intervalo), que não tem par aqui. As peças, as classes e a ordem são
- * as mesmas.
+ * comparativo em que os intervalos são independentes), que não tem par aqui. As peças, as classes e
+ * a ordem são as mesmas.
  */
 function CampoPeriodo({
   pedido,
@@ -278,6 +291,8 @@ function CampoPeriodo({
   onMudar: (pedido: ApuracaoRentabilidade) => void;
 }) {
   const rotuloId = useId();
+  const ligada = comparando(pedido);
+  const comparado = pedido.comparacao ?? { inicio: null, fim: null };
   return (
     <div role="group" aria-labelledby={rotuloId} className="flex min-w-0 flex-col gap-2">
       <span id={rotuloId} className={ROTULO}>
@@ -288,18 +303,17 @@ function CampoPeriodo({
       <div className="linha-do-periodo flex items-center gap-1.5">
         <MenuDePeriodo
           modos={MODOS_DE_PERIODO}
-          modo="periodo"
-          padrao
-          rotulo="Período: um intervalo de datas"
-          // O único modo pronto é o atual: escolhê-lo não muda nada.
-          onModo={() => {}}
+          modo={ligada ? "comparar" : "periodo"}
+          padrao={!ligada}
+          rotulo={ligada ? "Período: dois períodos comparados" : "Período: um intervalo de datas"}
+          onModo={(modo) => onMudar(modo === "comparar" ? ligarComparacao(pedido) : desligarComparacao(pedido))}
         />
         <input
           type="date"
           aria-label="Data inicial"
           value={pedido.inicio ?? ""}
           max={pedido.fim ?? undefined}
-          onChange={(e) => onMudar({ ...pedido, inicio: e.target.value || null })}
+          onChange={(e) => onMudar(mudarPeriodo(pedido, { inicio: e.target.value || null }))}
           className={cn(CAMPO_DATA, "tabular")}
         />
         <span aria-hidden className="text-[var(--text-muted)]">
@@ -310,14 +324,54 @@ function CampoPeriodo({
           aria-label="Data final"
           value={pedido.fim ?? ""}
           min={pedido.inicio ?? undefined}
-          onChange={(e) => onMudar({ ...pedido, fim: e.target.value || null })}
+          onChange={(e) => onMudar(mudarPeriodo(pedido, { fim: e.target.value || null }))}
           className={cn(CAMPO_DATA, "tabular")}
         />
         <AtalhosDePeriodo
           atalhos={atalhosDaRentabilidade}
-          onEscolher={(inicio, fim) => onMudar({ ...pedido, inicio, fim })}
+          onEscolher={(inicio, fim) => onMudar(mudarPeriodo(pedido, { inicio, fim }))}
         />
       </div>
+      {ligada && (
+        <div className="linha-do-periodo flex items-center gap-1.5">
+          <span
+            aria-hidden
+            className="grid h-[var(--altura-controle)] w-[var(--altura-controle)] shrink-0 place-items-center text-[length:var(--fs-rotulo)] font-semibold tracking-[0.08em] text-[var(--text-muted)] uppercase"
+          >
+            vs
+          </span>
+          <input
+            type="date"
+            aria-label="Comparar com: data inicial"
+            value={comparado.inicio ?? ""}
+            max={comparado.fim ?? undefined}
+            onChange={(e) => onMudar(mudarComparado(pedido, { inicio: e.target.value || null }))}
+            className={cn(CAMPO_DATA, "tabular")}
+          />
+          <span aria-hidden className="text-[var(--text-muted)]">
+            →
+          </span>
+          <input
+            type="date"
+            aria-label="Comparar com: data final"
+            value={comparado.fim ?? ""}
+            min={comparado.inicio ?? undefined}
+            onChange={(e) => onMudar(mudarComparado(pedido, { fim: e.target.value || null }))}
+            className={cn(CAMPO_DATA, "tabular")}
+          />
+          <AtalhosDePeriodo
+            atalhos={() => atalhosDaComparacao(pedido)}
+            rotulo="Atalhos do período de comparação"
+            onEscolher={(inicio, fim, id) => onMudar(escolherComparado(pedido, inicio, fim, id))}
+          />
+        </div>
+      )}
+      {/* A região viva existe com o modo ligado, e só o texto entra e sai (ver `AreaDoResultado`). */}
+      {ligada && (
+        <p role="status" className="text-[length:var(--fs-apoio)] leading-snug text-[var(--warning)] empty:sr-only">
+          {avisoDeDuracoes(pedido, comparado)}
+        </p>
+      )}
     </div>
   );
 }
```

- [ ] **Passo 5: Data, Pedido e NF desabilitados, com a razão**, e o Apurar dizendo o nome da dimensão.

**Modificar** `client-new-kpi/app/rentabilidade/ModaisDeFiltros.tsx`:

```diff
@@ -12,6 +12,7 @@ import {
   motivoDaTrava,
   mudarTipoAnalise,
 } from "@/lib/rentabilidade/painel";
+import { SEM_COMPARACAO, comparando } from "@/lib/rentabilidade/pedidoComparado";
 import { LupaDaDimensao } from "@/app/rentabilidade/LupaDaDimensao";
 import { CAMPO, ROTULO } from "@/components/ui/CampoDoFiltro";
 import { ModalDeEdicao } from "@/components/ui/ModalDeEdicao";
@@ -152,16 +153,27 @@ interface PropsDaLinha {
 function LinhaDaDimensao({ dimensao: d, opcoes, pedido, onMudar }: PropsDaLinha & { dimensao: DimensaoRentabilidade }) {
   const marcado = pedido.agrupamentos.includes(d.chave);
   const subopcao = d.pai !== null;
+  // Já marcada quando a comparação foi ligada, ela continua marcada e se desmarca; desmarcada, não
+  // volta. Quem diz que assim não se apura é o Apurar.
+  const naoAgrupa = comparando(pedido) && SEM_COMPARACAO.includes(d.chave);
   const travado = d.filtro !== "nenhum" ? opcoes.acessos.filtrosTravados[d.chave] : undefined;
 
   return (
     <div className={cn("flex min-w-0 flex-col gap-1", subopcao && "pl-6")}>
       <div className="flex min-w-0 items-center gap-2">
-        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-0.5 text-[length:var(--fs-base)] text-[var(--text-primary)]">
+        <label
+          className={cn(
+            "flex min-w-0 flex-1 items-center gap-2 py-0.5 text-[length:var(--fs-base)]",
+            naoAgrupa && !marcado
+              ? "cursor-not-allowed text-[var(--text-muted)]"
+              : "cursor-pointer text-[var(--text-primary)]",
+          )}
+        >
           <input
             type="checkbox"
             className={CAIXA}
             checked={marcado}
+            disabled={naoAgrupa && !marcado}
             onChange={(e) => onMudar(marcarDimensao(pedido, opcoes.dimensoes, d.chave, e.target.checked))}
           />
           {!subopcao && (
@@ -178,6 +190,12 @@ function LinhaDaDimensao({ dimensao: d, opcoes, pedido, onMudar }: PropsDaLinha
         )}
       </div>
 
+      {naoAgrupa && (
+        <p className="pl-6 text-[length:var(--fs-apoio)] leading-snug text-[var(--text-muted)]">
+          Não agrupa na comparação de períodos: quase nada se repete nos dois.
+        </p>
+      )}
+
       {/* A razão da trava, em texto e na largura da linha (no campo estreito ela viraria cinco
           linhas). Fornecedor travado e vazio: em vermelho, porque impede a apuração. */}
       {travado !== undefined && (
```

**Modificar** `client-new-kpi/app/rentabilidade/page.tsx`:

```diff
@@ -146,7 +146,7 @@ export default function RentabilidadePage() {
   }
 
   const dados = opcoes.data;
-  const motivo = impedimento(pedido, dados.acessos);
+  const motivo = impedimento(pedido, dados.acessos, dados.dimensoes);
 
   const executar = (envio: ApuracaoRentabilidade) => {
     setPesado(null);
```

- [ ] **Passo 6: rodar e ver passar**, com todos os testes do front.

```bash
for t in rt19_pedido_e_fluxo rt20_resumo_e_painel rt21_grade rt22_grafico rt23_exportacao rt26_periodo_comparado rt26b_tabela_da_comparacao; do
  node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/$t.mjs &
done; wait
```

```bash
(cd client-new-kpi && npx tsc --noEmit -p . && npx eslint app/rentabilidade lib/rentabilidade components/ui/MenusDoPeriodo.tsx)
```

Esperado: as sete linhas `✓` (78, 301, 321, 61, 61, 69 e 77 conferências), e o `tsc` e o `eslint` sem saída.

- [ ] **Passo 7: a especificação da fatia 1**, que ainda descreve o "em breve".

**Modificar** `docs/rotinas/9815-rentabilidade/ESPECIFICACAO.md`:

```diff
@@ -35,9 +35,9 @@ rodapé.
 ### Fica para as próximas fatias
 
 Comparativa (com as divergências nº 5 e nº 6), curva ABC, impressão, colunas calculadas,
-preferências de coluna (o equivalente da `tab_grid_control`). Até a Comparativa chegar, o modo
-"Comparar períodos" aparece no menu do Período como "em breve", desabilitado e explicado
-(decisão do Gabriel em 22/12/2026; §6.1).
+preferências de coluna (o equivalente da `tab_grid_control`). A Comparativa veio depois, com a
+[ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md): até ela, o modo "Comparar períodos"
+aparecia no menu do Período como "em breve" (decisão do Gabriel em 22/12/2026; §6.1).
 
 ### Não entra (decidido)
 
@@ -276,9 +276,9 @@ primeira versão (tarefa 20).
     de cada filial.
   - **Período**, como o da DRE: o botão de modo à esquerda, duas datas de dia, o relógio dos
     atalhos à direita (`components/ui/MenusDoPeriodo`, compartilhado). O menu de modo tem
-    "Período" ("Um intervalo de datas, como na 9815.") e **"Comparar períodos — em breve"**,
-    desabilitado, com a explicação "Dois períodos lado a lado, a comparativa da 9815." — fica
-    assim até a fatia da Comparativa (§2). Os atalhos são a lista e os nomes da DRE em datas de
+    "Período" ("Um intervalo de datas, como na 9815.") e **"Comparar períodos"** ("Dois períodos
+    lado a lado, com a variação entre eles."), que abre a segunda linha de datas
+    ([ESPECIFICACAO_COMPARATIVO §5.1](ESPECIFICACAO_COMPARATIVO.md#51-o-filtro)). Os atalhos são a lista e os nomes da DRE em datas de
     dia, com uma diferença: o **"Mês atual" vai do dia 1 até hoje** (na DRE, até ontem), porque a
     Rentabilidade apura em Tempo Real (DIVERGENCIAS nº 1); no dia 1 ele é o próprio dia.
   - **Opções** — um campo-botão com o tipo de análise e o balão com **quantas opções** do modal
```

- [ ] **Passo 8: checkpoint.** Mensagem, se houver commit:
  `feat(rentabilidade): comparar períodos no filtro`.

---

### Tarefa 9: os números contra a linear e a 9815, a documentação e a tela

**Arquivos:**
- Criar: `docs/rotinas/9815-rentabilidade/validacao/_rt27_comparar.mjs`
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt27_autoteste.mjs`
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs`
- Modificar: `docs/rotinas/9815-rentabilidade/DIVERGENCIAS.md`
- Modificar: `docs/rotinas/9815-rentabilidade/ESPECIFICACAO_COMPARATIVO.md`
- Modificar: `docs/rotinas/9815-rentabilidade/README.md`

**Interfaces:**
- Consome: `_apurar.mjs` (tarefa 1); `normalizarChave` e `tolerancia` de `_rt14_comparar.mjs` (já existem);
  as exportações do R51 e do R53, em `referencia-oficial/`.

- [ ] **Passo 1: escrever o autoteste que falha.** Ele monta o comparativo com a própria exportação do R51 e
  depois o estraga célula a célula: a comparação tem de pegar cada estrago.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt27_autoteste.mjs`:

```js
/**
 * rt27_autoteste — a comparação do rt27 pega o que tem de pegar. Sem API e sem banco: o resultado da web é montado com a própria
 * exportação do R51, e depois estragado célula a célula.
 *
 *   node docs/rotinas/9815-rentabilidade/validacao/rt27_autoteste.mjs
 */
import assert from "node:assert/strict";
import path from "node:path";
import { METRICAS_DA_9815, contraABanda, contraALinear, lados, lerBanda } from "./_rt27_comparar.mjs";

const REF = path.resolve(import.meta.dirname, "../referencia-oficial");
let n = 0;
const eq = (a, b, oque) => { n++; assert.deepEqual(a, b, oque); };

const novembro = lerBanda(`${REF}/R51/R51_export.xlsx`, "Novembro/2026");
const outubro = lerBanda(`${REF}/R51/R51_export.xlsx`, "Outubro/2026");
const terceiro = lerBanda(`${REF}/R53/R53_export.xlsx`, "3º Trimestre/2026");
const soma = (banda, chave) => [...banda.values()].reduce((s, l) => s + l[chave], 0).toFixed(2);
eq([novembro.size, outubro.size, terceiro.size], [286, 286, 326], "RCAs do R51 e do R53");
eq([soma(novembro, "RECEITA_BRUTA"), soma(novembro, "RECEITA_LIQUIDA")], ["38903669.88", "31396556.40"], "novembro do R51, como no MEDICOES");
eq([soma(outubro, "RECEITA_BRUTA"), soma(outubro, "RECEITA_LIQUIDA")], ["44166501.58", "35369823.35"], "outubro do R51");
eq([soma(terceiro, "RECEITA_BRUTA"), soma(terceiro, "RECEITA_LIQUIDA")], ["114810739.57", "92414074.19"], "3º trimestre do R53");
assert.throws(() => lerBanda(`${REF}/R51/R51_export.xlsx`, "Dezembro/2026"), /Sem a banda/); n++;

// O comparativo como a API o devolveria, com os números do R51.
const chaves = Object.values(METRICAS_DA_9815);
const colunas = [
  { chave: "CODRCA", rotulo: "CODRCA", tipo: "texto", casas: 0 }, { chave: "RCA", rotulo: "RCA", tipo: "texto", casas: 0 },
  ...chaves.map((c) => ({ chave: c, rotulo: c, tipo: "valor", casas: 2 })),
];
const montar = () => ({
  colunas,
  linhas: [...novembro].map(([rca, l]) => [Number(rca), `RCA ${rca}`, ...chaves.map((c) => l[c])]),
  rodape: [null, null, ...chaves.map((c) => Number(soma(novembro, c)))],
  percentualDespesas: 33.516, estoqueApuradoEm: null,
  comparacao: {
    linhas: [...novembro.keys()].map((rca) => chaves.map((c) => outubro.get(rca)[c])),
    rodape: chaves.map((c) => Number(soma(outubro, c))), percentualDespesas: 31.2, estoqueApuradoEm: null,
  },
});
const linearDe = (r) => ({ ...r, linhas: r.linhas.filter((l) => l.slice(2).some((v) => v !== 0)), comparacao: null });

const bom = montar();
eq(contraABanda(lados(bom).principal, colunas, novembro), { difs: [], linhas: 286, celulas: 286 * 14 }, "novembro bate com o R51");
eq(contraABanda(lados(bom).comparado, colunas, outubro).difs, [], "outubro bate com o R51");
eq(contraALinear(lados(bom).principal, linearDe(bom)).difs, [], "bate com a linear, que não traz os RCAs zerados");

const estragar = (como) => { const r = montar(); como(r); return r; };
const pega = (como, padrao, oque) => {
  const { principal, comparado } = lados(estragar(como));
  const difs = [...contraABanda(principal, colunas, novembro).difs, ...contraABanda(comparado, colunas, outubro).difs, ...contraALinear(principal, linearDe(bom)).difs];
  n++;
  assert.ok(difs.some((d) => padrao.test(d)), `${oque}: não pegou (${difs.slice(0, 3).join(" | ")})`);
};
pega((r) => { r.linhas[0][2] += 0.01; }, /RECEITA_BRUTA/, "um centavo no principal");
pega((r) => { r.comparacao.linhas[3][7] -= 0.01; }, /RECEITA_LIQUIDA/, "um centavo no comparado");
pega((r) => { r.comparacao.linhas.reverse(); }, /RCA/, "comparado fora de ordem com o principal");
pega((r) => { r.linhas.splice(0, 1); r.comparacao.linhas.splice(0, 1); }, /falta/, "linha perdida");
pega((r) => { r.linhas.push([99999, "NOVO", ...chaves.map(() => 1)]); r.comparacao.linhas.push(chaves.map(() => 0)); }, /99999.*não está/, "linha a mais");
pega((r) => { r.rodape[5] += 1; }, /rodapé/, "rodapé do principal");
pega((r) => { r.percentualDespesas = 31.2; }, /%Despesas/, "%Despesas trocado entre os períodos");
pega((r) => { r.estoqueApuradoEm = "2026-10-31"; }, /estoque/, "data do estoque");
pega((r) => { r.linhas[0][2] = null; }, /RECEITA_BRUTA/, "célula vazia onde há número");

console.log(`✓ rt27_autoteste passou — ${n} conferências`);
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
node docs/rotinas/9815-rentabilidade/validacao/rt27_autoteste.mjs
```

Esperado: `Cannot find module` com `_rt27_comparar.mjs`.

- [ ] **Passo 3: a comparação e o script.**

**Criar** `docs/rotinas/9815-rentabilidade/validacao/_rt27_comparar.mjs`:

```js
/** A comparação do rt27, sem API e sem banco: o `rt27_autoteste.mjs` prova que ela pega uma diferença. */
import fs from "node:fs";
import * as XLSX from "../../../../client-new-kpi/node_modules/xlsx/xlsx.mjs";
import { normalizarChave, tolerancia } from "./_rt14_comparar.mjs";

XLSX.set_fs(fs);

/**
 * As 14 métricas da comparativa da 9815 que valem como referência: no R51, novembro é igual ao da linear homologada (R01) nos 275
 * RCAs. As outras quatro (LB, % LB, % MKP e % Part) têm outra conta lá, de propósito: DIVERGENCIAS nº 5.
 */
export const METRICAS_DA_9815 = {
  "Receita Bruta": "RECEITA_BRUTA", "Qde Ven/Fat": "QDE", "Abatimento/Desconto": "ABAT_DESC", "% Desconto": "Perc_Desc",
  "Devolução": "DEVOLUCAO", "Qde Devolução": "QDE_DEV", "% Devolução": "Perc_Dev", "Receita Líquida": "RECEITA_LIQUIDA",
  "CMV": "CMV", "CMV Dev.": "CMV_DEV", "CMV Liq.": "CMV_LIQ", "Prazo Médio": "PzMedio", "Bonificação": "liv_deb", "Peso Bruto": "pesobruto",
};

/** Uma banda da exportação da comparativa: `código do RCA → { chave da métrica: valor }`. */
export function lerBanda(arquivo, banda) {
  const livro = XLSX.readFile(arquivo);
  const linhas = XLSX.utils.sheet_to_json(livro.Sheets[livro.SheetNames[0]], { header: 1, raw: true, defval: null });
  const inicio = linhas[0].indexOf(banda);
  if (inicio < 0) throw new Error(`Sem a banda "${banda}" em ${arquivo}.`);
  const colunas = Object.entries(METRICAS_DA_9815).map(([titulo, chave]) => {
    const i = linhas[1].indexOf(titulo, inicio);
    if (i < 0 || i >= inicio + 18) throw new Error(`Sem a coluna "${titulo}" na banda "${banda}".`);
    return [chave, i];
  });
  const codigo = linhas[1].indexOf("CODRCA");
  return new Map(linhas.slice(2).filter((l) => l[codigo] !== null && String(l[codigo]).trim() !== "")
    .map((l) => [normalizarChave(l[codigo]), Object.fromEntries(colunas.map(([chave, i]) => [chave, Number(l[i] ?? 0)]))]));
}

const quantosTextos = (r) => r.colunas.filter((c) => c.tipo === "texto").length;
const zerada = (valores) => valores.every((v) => Number(v ?? 0) === 0);
const iguais = (a, b, coluna) => (a === null || b === null ? a === b : Math.abs(Number(a) - Number(b)) <= tolerancia(coluna));

/** Os dois períodos de um comparativo, cada um no formato da linear: `{ linhas: Map(chave → métricas), rodape, percentualDespesas }`. */
export function lados(comparativo) {
  const n = quantosTextos(comparativo);
  const chave = (l) => JSON.stringify(l.slice(0, n));
  const montar = (metricas, fonte, rodape) => ({
    linhas: new Map(comparativo.linhas.map((l, i) => [chave(l), metricas(l, i)])),
    rodape, percentualDespesas: fonte.percentualDespesas, estoqueApuradoEm: fonte.estoqueApuradoEm,
  });
  const c = comparativo.comparacao;
  return {
    principal: montar((l) => l.slice(n), comparativo, comparativo.rodape.slice(n)),
    comparado: montar((_, i) => c.linhas[i], c, c.rodape),
  };
}

/** Um lado do comparativo contra a apuração linear do mesmo período: linhas, células, rodapé, %Despesas e data do estoque. */
export function contraALinear(lado, linear) {
  const n = quantosTextos(linear);
  const metricas = linear.colunas.slice(n);
  const difs = [];
  const visto = new Set();
  for (const l of linear.linhas) {
    const chave = JSON.stringify(l.slice(0, n));
    visto.add(chave);
    const web = lado.linhas.get(chave);
    if (!web) { difs.push(`falta a linha ${chave}`); continue; }
    metricas.forEach((c, i) => { if (!iguais(web[i], l[n + i], c)) difs.push(`${chave} · ${c.rotulo}: ${web[i]} no comparativo, ${l[n + i]} na linear`); });
  }
  for (const [chave, valores] of lado.linhas) if (!visto.has(chave) && !zerada(valores)) difs.push(`${chave} não existe na linear e não está zerada`);
  metricas.forEach((c, i) => { if (!iguais(lado.rodape[i], linear.rodape[n + i], c)) difs.push(`rodapé · ${c.rotulo}: ${lado.rodape[i]} no comparativo, ${linear.rodape[n + i]} na linear`); });
  if (lado.percentualDespesas !== linear.percentualDespesas) difs.push(`%Despesas: ${lado.percentualDespesas} no comparativo, ${linear.percentualDespesas} na linear`);
  if (lado.estoqueApuradoEm !== linear.estoqueApuradoEm) difs.push(`estoque de: ${lado.estoqueApuradoEm} no comparativo, ${linear.estoqueApuradoEm} na linear`);
  return { difs, linhas: linear.linhas.length, celulas: linear.linhas.length * metricas.length };
}

/** Um lado do comparativo por RCA contra a banda da 9815. Quem está zerado de um lado só pode faltar no outro. */
export function contraABanda(lado, colunas, banda) {
  const metricas = colunas.filter((c) => c.tipo !== "texto");
  const porCodigo = new Map([...lado.linhas].map(([chave, valores]) => [normalizarChave(JSON.parse(chave)[0]), valores]));
  const difs = [];
  let celulas = 0;
  for (const [rca, ref] of banda) {
    const web = porCodigo.get(rca);
    if (!web) { if (!zerada(Object.values(ref))) difs.push(`falta o RCA ${rca}`); continue; }
    for (const [chave, valor] of Object.entries(ref)) {
      const i = metricas.findIndex((c) => c.chave === chave);
      if (i < 0) { difs.push(`a web não mandou ${chave}`); continue; }
      celulas++;
      if (!iguais(web[i], valor, metricas[i])) difs.push(`RCA ${rca} · ${metricas[i].rotulo}: web ${web[i]}, 9815 ${valor}`);
    }
  }
  for (const [rca, valores] of porCodigo) if (!banda.has(rca) && !zerada(valores)) difs.push(`o RCA ${rca} não está na 9815 e não está zerado`);
  return { difs, linhas: banda.size, celulas };
}
```

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs`:

```js
/**
 * rt27 — os números da comparação de períodos (ESPECIFICACAO_COMPARATIVO §7): cada período igual à apuração linear dele, e contra
 * as exportações da comparativa da 9815 (R51 e R53).
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs
 *   node docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs --so "rca,produto"
 *
 * ESTE SCRIPT FALA COM A API REAL, e a API fala com o Oracle da base escolhida. Quem o roda é o Gabriel.
 *
 *   rca        novembro × outubro/2026, filial 7, por RCA: contra as duas lineares e contra o R51
 *   produto    os mesmos meses, por Produto: contra as duas lineares, com o estoque dos dois períodos
 *   trimestre  3º × 2º trimestre/2026, por RCA: o 3º contra o R53 (o 4º de lá não serve: dezembro estava aberto)
 *
 * Uma apuração por vez, para não pesar no banco. Saída: 0 só se nada divergir.
 */
import path from "node:path";
import { PEDIDO_BASE, apurar, entrar, s1 } from "./_apurar.mjs";
import { contraABanda, contraALinear, lados, lerBanda } from "./_rt27_comparar.mjs";

const REF = path.resolve(import.meta.dirname, "../referencia-oficial");
const NOVEMBRO = { inicio: "2026-11-01", fim: "2026-11-30" }, OUTUBRO = { inicio: "2026-10-01", fim: "2026-10-31" };
const CASOS = {
  rca: { por: "rca", principal: NOVEMBRO, comparado: OUTUBRO, linear: true, bandas: { principal: ["R51", "Novembro/2026"], comparado: ["R51", "Outubro/2026"] } },
  produto: { por: "produto", principal: NOVEMBRO, comparado: OUTUBRO, linear: true, bandas: {} },
  trimestre: {
    por: "rca", principal: { inicio: "2026-07-01", fim: "2026-09-30" }, comparado: { inicio: "2026-04-01", fim: "2026-06-30" },
    linear: false, bandas: { principal: ["R53", "3º Trimestre/2026"] },
  },
};

const pedidos = process.argv.includes("--so") ? process.argv[process.argv.indexOf("--so") + 1].split(",").map((s) => s.trim()) : Object.keys(CASOS);
const estranhos = pedidos.filter((c) => !CASOS[c]);
if (estranhos.length) { console.error(`Caso desconhecido: ${estranhos.join(", ")}. Há: ${Object.keys(CASOS).join(", ")}.`); process.exit(2); }

let falhas = 0;
function relatar(titulo, { difs, linhas, celulas }) {
  console.log(`  ${difs.length ? "✗" : "✓"} ${titulo}: ${linhas} linhas, ${celulas} células, ${difs.length ? `${difs.length} diferença(s)` : "tudo igual"}`);
  difs.slice(0, 10).forEach((d) => console.log(`      ${d}`));
  if (difs.length > 10) console.log(`      … e mais ${difs.length - 10}`);
  falhas += difs.length;
}

await entrar();
for (const nome of pedidos) {
  const caso = CASOS[nome];
  const pedido = { ...PEDIDO_BASE, agrupamentos: [caso.por], ...caso.principal };
  console.log(`\n${nome}: ${caso.principal.inicio} a ${caso.principal.fim} contra ${caso.comparado.inicio} a ${caso.comparado.fim}, por ${caso.por}`);
  try {
    const { resultado, segundos } = await apurar({ ...pedido, comparacao: caso.comparado });
    if (!resultado.comparacao) throw new Error("a API não devolveu a comparação: ela já tem o código do comparativo?");
    console.log(`  comparativo em ${s1(segundos)} s, ${resultado.linhas.length} linhas`);
    const lado = lados(resultado);
    for (const qual of ["principal", "comparado"]) {
      if (caso.linear) {
        const linear = await apurar({ ...pedido, ...caso[qual] });
        relatar(`${qual} contra a linear dele (${s1(linear.segundos)} s)`, contraALinear(lado[qual], linear.resultado));
      }
      const banda = caso.bandas[qual];
      if (banda) relatar(`${qual} contra a 9815 (${banda[0]}, ${banda[1]})`, contraABanda(lado[qual], resultado.colunas, lerBanda(`${REF}/${banda[0]}/${banda[0]}_export.xlsx`, banda[1])));
    }
  } catch (e) {
    falhas++;
    console.log(`  ✗ ${e.message}`);
  }
}
console.log(falhas ? `\n✗ rt27: ${falhas} diferença(s) ou erro(s)` : "\n✓ rt27: tudo igual");
process.exit(falhas ? 1 : 0);
```

- [ ] **Passo 4: rodar e ver passar.** O comando do passo 2.

Esperado: `✓ rt27_autoteste passou — 17 conferências`.

- [ ] **Passo 5: a documentação.** A divergência nº 8 e o estado da rotina.

**Modificar** `docs/rotinas/9815-rentabilidade/DIVERGENCIAS.md`:

```diff
@@ -16,6 +16,7 @@ inclusive nos pontos que parecem defeito.
 | [5](#5-comparativa-com-as-mesmas-contas-da-linear) | Na COMPARATIVA, Lucro Bruto, %LB e %MKP descontam o ST como na LINEAR, e a % Part Receita Liq. é dentro de cada período | filial 7, novembro: LB 7.414.377,11 na web contra 11.191.131,11 na 9815 (−3.776.754,00, o ST líquido); % Part de cada mês soma 100% na web, contra 52,98% + 47,02% na 9815 | **decidida** em 21/12/2026 |
 | [6](#6-comparativa-por-ano-com-o-ano-final-inteiro) | Na COMPARATIVA por ANO, o 2º período vai de 01/01 a 31/12 do ano final, e não de 01/12 a 31/12 | filial 7, 2025 × 2026: a banda "2026" da 9815 tem RB 27.472.774,32, só dezembro; na web, o ano inteiro | **decidida** em 21/12/2026 |
 | [7](#7-pedidos-que-a-9815-não-apura-são-recusados-antes-de-consultar) | Pedidos que a 9815 não apura são recusados antes de consultar, com a razão em português | nenhum número: na rotina o pedido termina em erro do Oracle | **aprovada** com a especificação em 21/12/2026; o caso do SÓ DEVOLUÇÃO, confirmado em 23/12/2026 |
+| [8](#8-comparativa-com-datas-livres-variação-e-total) | A COMPARATIVA compara dois períodos de datas livres, com variação, total e gráfico, e cada período tem o seu %Despesas | nas métricas, nenhum além do nº 5; no %Despesas, a 9815 mostrou o de novembro (33,516) para outubro e novembro juntos | **decidida** em 23/12/2026 |
 
 ---
 
@@ -154,6 +155,32 @@ consulta e diz a razão em português.
 aprovada em 21/12/2026. O terceiro foi decidido na implementação, pelo mesmo critério, e o Gabriel
 confirmou a recusa em 23/12/2026.
 
+## 8. Comparativa com datas livres, variação e total
+
+A 9815 compara dois meses, bimestres, trimestres, semestres ou anos, escolhidos em combos
+([R51](MEDICOES.md#r51--comparativa-por-mês-outubro-e-novembro2026-agrupado-por-rca) a
+[R54](MEDICOES.md#r54--comparativa-por-ano-2025-e-2026)). A web compara dois períodos quaisquer, que
+podem ter dias em comum e durações diferentes.
+
+| O que muda | Na 9815 | Na web | Tipo |
+|---|---|---|---|
+| Período | combos de mês a ano | duas datas livres por período, com atalhos | a pedido |
+| Variação | não tem | uma coluna por métrica: em %, ou em pontos percentuais nas colunas de percentual | a pedido |
+| %Despesas | o das datas que sobraram da apuração linear anterior (R51: 33,516, o de novembro, para os dois meses) | o de cada período | número |
+| Linha de total | não tem | tem, com as contas da linear em cada período | acréscimo |
+| Gráfico | não tem | duas colunas por item, com um agrupamento só | acréscimo |
+| Agrupar por Data, Número do pedido ou Número da NF | aceita | recusa: quase nada se repete nos dois períodos, e cada linha teria um lado só | restrição |
+| Colunas | uma banda por período, com as métricas escolhidas numa janela antes de apurar | um grupo por métrica, com os dois períodos lado a lado; as métricas se escolhem depois, sem nova consulta | forma |
+| Ordem das linhas | código | Receita Líq. do período principal, da maior para a menor | forma |
+
+**Decisão do Gabriel, em 23/12/2026**, com a [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md).
+As métricas seguem o nº 5, e a comparação de anos do nº 6 sai certa por construção: o período é o que a
+pessoa informou.
+
+**Homologação:** cada período da web é conferido, célula a célula e no total, contra a apuração LINEAR
+dele. Contra a comparativa da 9815 conferem 14 das 18 métricas; LB, %LB, %MKP e % Part divergem pelo
+nº 5. O script é o [rt27](validacao/rt27_comparativo_contra_linear_e_9815.mjs).
+
 ---
 
 ## Em aberto no Minas Rural
```

**Modificar** `docs/rotinas/9815-rentabilidade/ESPECIFICACAO_COMPARATIVO.md`:

```diff
@@ -1,7 +1,8 @@
 # 9815 — Rentabilidade · Especificação do comparativo de períodos
 
-> **Estado:** aprovada pelo Gabriel em 23/12/2026. Nada implementado: o plano é o
-> [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md).
+> **Estado:** aprovada pelo Gabriel em 23/12/2026 e implementada pelo
+> [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md), que diz o que ele decidiu onde esta especificação não
+> fixou. Falta a conferência com o banco (§7, `rt27`).
 > Completa a [ESPECIFICACAO.md](ESPECIFICACAO.md) (fatia 1, a apuração linear): o que não está dito
 > aqui segue o que está lá. As medições da comparativa da 9815 são R51 a R54
 > ([MEDICOES.md](MEDICOES.md)).
```

**Modificar** `docs/rotinas/9815-rentabilidade/README.md`:

```diff
@@ -31,4 +31,4 @@ defeito, salvo divergência aprovada.
 | Especificação da fatia 1 (linear) | ✅ [ESPECIFICACAO.md](ESPECIFICACAO.md) — 21/12/2026 |
 | Plano da fatia 1 | ✅ [PLANO_FATIA_1.md](PLANO_FATIA_1.md) executado; os ganhos de tempo foram ligados em 23/12/2026. A consulta enxuta foi retirada em 22/12/2026 |
 | Implementação da fatia 1 | ✅ API e tela. Rodada final na Época em 23/12/2026: 41 cenários batem e 10 divergem, os já conhecidos ([TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md) §4). No Minas Rural os quatro cenários batem (R59 a R62). Falta reexportar R28, R29 e R40c |
-| Comparativo de períodos | especificação aprovada em 23/12/2026; [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md) escrito, aguarda a revisão do Gabriel. Nada implementado |
+| Comparativo de períodos | implementado na API e na tela, pelo [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md). **Falta a conferência com o banco**: o [rt27](validacao/rt27_comparativo_contra_linear_e_9815.mjs) |
```

- [ ] **Passo 6: conferir na tela, sem banco.** Quem coordena a execução sobe o front do comparativo na porta
  3100 com uma API de mentira que devolve o R51, e confere cada linha, nos **dois temas**, com a **leitura
  ampliada** ligada e desligada, em 1366 × 768, 768 × 900 e 375 × 812:

| O que fazer | O que tem de aparecer |
|---|---|
| Período › Comparar períodos, com 01/11 a 30/11/2026 | a linha `vs` com 01/10 a 31/10/2026 |
| Mudar o principal para 01/12 a 22/12/2026 | a linha `vs` em 01/11 a 22/11/2026 |
| Digitar 30/11/2026 na data final do `vs` | o segundo período para de acompanhar o primeiro, e sai o aviso "Os períodos têm durações diferentes: 22 dias contra 30." |
| O mesmo período nos dois, e Apurar | "Os dois períodos são iguais: escolha outro período para comparar." |
| Agrupar e filtrar | Data, Número do pedido e Número da NF desabilitados, com a razão |
| Apurar por RCA, novembro contra outubro | seis métricas em dois andares; no total, RB 38.903.669,88 e 44.166.501,58, e RL 31.396.556,40 e 35.369.823,35 |
| Clicar no título de uma "Var. %" | ordena por ela; os "—" ficam no fim nos dois sentidos |
| Colunas: marcar QDE Fat. e desmarcar % Desc. | a grade muda sem nova apuração; o balão mostra 2; ao recarregar a página, a escolha volta |
| Desmarcar a métrica que ordena a grade | volta a ordem pela Receita Líq. |
| Abrir o gráfico | duas colunas por RCA, com a legenda `nov/2026` e `out/2026`, e tantas linhas da grade à vista quantas num período só |
| Exportar | as colunas marcadas, com "Comparado com:" no cabeçalho e `_vs_` no nome |
| Voltar a Período | a grade de um período, com todas as colunas e sem o botão Colunas |

- [ ] **Passo 7: entregar o `rt27` ao Gabriel.** Com a API **desta branch** no ar e `KPI_LOGIN` e `KPI_SENHA` na
  sessão (tarefa 1, passo 4), da pasta do comparativo. O primeiro leva uns 5 minutos.

```powershell
node docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs --so "rca"
```

```powershell
node docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs --so "produto,trimestre"
```

  Esperado: `✓ rt27: tudo igual` nos dois. Uma diferença contra a linear é defeito nosso, e vai para
  superpowers:systematic-debugging. Contra o R51 ou o R53, antes de chamar de defeito, confira se a linear de
  hoje também difere: aí foi a base que mudou desde a exportação.

- [ ] **Passo 8: quando a saída chegar, registrar.** No `README.md` da rotina, a linha "Comparativo de períodos"
  troca "**Falta a conferência com o banco**: o rt27" por "Conferido com o banco pelo rt27", com a data e os
  casos que bateram; no `ESPECIFICACAO_COMPARATIVO.md`, a última frase do Estado diz o mesmo.

- [ ] **Passo 9: checkpoint e entrega.** `git log --oneline HEAD..origin/main` vazio, `git status --short` e a
  saída dos testes. Mensagem, se houver commit:
  `test(rentabilidade): rt27 e a divergência nº 8 do comparativo`.
