# Rentabilidade — sem limite de linhas · Plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development
> (recomendada) ou superpowers:executing-plans, tarefa a tarefa. Os passos usam caixas
> (`- [ ]`) para acompanhar.
>
> **Para quem revisa:** a leitura é até a [Ordem das tarefas](#ordem-das-tarefas). Dali em diante é o
> código, inteiro, para quem executa.

**Objetivo:** nenhuma apuração da Rentabilidade termina em erro por ter linhas demais. A tela mostra as primeiras
linhas e o andamento enquanto o resto chega, e a planilha sai de qualquer tamanho.

**Arquitetura:** a API deixa de guardar o resultado. Ela lê do Oracle, soma o total linha a linha e manda blocos de
2.000 linhas, com no máximo 4 na fila. O navegador guarda cada coluna num vetor compacto, e a grade, o gráfico e a
planilha pedem a célula pela linha e pela coluna, sempre sobre a lista das **linhas em exibição**. A planilha passa a ser
escrita em blocos, por um gravador próprio.

**Stack:** .NET 10 + Dapper + ODP.NET; Next.js 16 + React Query 5. **Nenhuma dependência nova.**

**Spec:** [ESPECIFICACAO_MUITAS_LINHAS.md](ESPECIFICACAO_MUITAS_LINHAS.md), aprovada em 29/12/2026. Este plano é a **entrega 1**
(§4). A consulta em partes (§5) é a entrega 2, com plano próprio, e o filtro pelo título da coluna vem entre as duas. A spec é a
autoridade, e este plano argumenta a partir dela.

## De onde vem o código

O código abaixo já foi escrito, compilado e testado numa **cópia descartável** do repositório, fora do projeto. Em cada
tarefa o teste falhou antes do código e passou depois, com o `tsc` e o `eslint` limpos. **O projeto não tem nada dele.**

A tela foi conferida no navegador com uma API de mentira:

| O quê | O que se viu |
|---|---|
| 300 mil linhas chegando | a prévia, a contagem e o Cancelar respondem; a página nunca parou por mais de 0,1 s |
| exportar 300 mil linhas, 33 colunas | 9,4 s, arquivo de 64 MB, com o progresso andando e a tela livre |
| 600 mil linhas | a última linha se alcança, na leitura normal e na ampliada |
| 1.500 linhas | igual a hoje: só o cartão da espera e a grade |
| um arquivo de três abas no Excel de verdade | abriu sem aviso, com formatos, painel congelado e total |

O que ainda não foi provado, porque precisa do banco:

| O quê | Quem prova |
|---|---|
| os números iguais aos de hoje, na apuração e na comparação | `rt14` e `rt27`, tarefa 11 |
| o caso que batia no limite | o Gabriel, na tela, tarefa 11 |
| a memória do servidor | `free -h` nele, **antes de publicar** |

## Restrições globais

- **Nunca conectar no Oracle.** `rt14` e `rt27` falam com a API real, e quem os roda é o Gabriel.
- **Nunca digitar nem repetir a senha do Winthor.** Os scripts leem `KPI_LOGIN` e `KPI_SENHA` do ambiente e não os
  imprimem.
- **Commit só com pedido do Gabriel.** Cada tarefa termina num **checkpoint**: `git status --short` e o resultado da
  validação. Se ele autorizar commits locais no início, o checkpoint vira um commit com a mensagem que está nele e o rodapé
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Push, só quando ele pedir.
- **Onde:** a pasta `Projeto Novo KPI - comparativo`, numa branch nova, `feat/rentabilidade-muitas-linhas`, a partir da
  `feat/rotina-9815-rentabilidade`. A pasta principal é a do Gabriel, com a API (5207) e o front (3000) dele rodando:
  **não editar nada nela e não parar esses processos**.
- **Os documentos primeiro.** A spec, este plano, os três `.sql` (`rt34` a `rt36`) e as mudanças do README e do TEMPO_DE_RESPOSTA
  estão na pasta principal, sem commit. Eles entram na `feat/rotina-9815-rentabilidade`, num commit só de documentos
  (`docs(rentabilidade): especificação e plano das muitas linhas`), antes de criar a branch.
- **Antes da tarefa 1 e antes de entregar:** `git fetch origin` e `git log --oneline HEAD..origin/main`, que tem de vir
  vazio.
- **Nenhum número muda**, e o DIVERGENCIAS também não. Nunca sai resultado cortado.
- **Da tarefa 3 à 7 a tela não apura:** a API já manda os pacotes novos, e a tela só passa a lê-los na 7. Não parar nem juntar
  nesse intervalo.
- **Nenhuma biblioteca nova**, nem no back nem no front. **Regra de base é configuração**, nunca `if` no código.
- **Toda tela fica dentro do `AppShell`**, as cores vêm dos tokens do `globals.css`, nos dois temas, e o tamanho do texto, dos
  tokens `--fs-*`.
- **Não rodar `next build` nem o prettier** em arquivo inteiro.

## Como rodar os testes

Os testes seguem o padrão do projeto: programas de arquivo único `.cs` e scripts `.mjs`, em
`docs/rotinas/9815-rentabilidade/validacao/`, sem banco. Para não repetir os comandos, salve isto como `testar.sh` na pasta de
trabalho do plano (a que o `sdd-workspace` imprime, fora do git):

```bash
#!/bin/bash
# bash testar.sh rt37 rt21 rt14_autoteste …   — da raiz do repositório; a saída inteira de cada um fica em $TEMP/<teste>.txt
export V=docs/rotinas/9815-rentabilidade/validacao
um() {
  local arq saida=$TEMP/$1.txt codigo
  arq=$(ls $V/$1_*.cs $V/$1_*.mjs $V/$1.mjs 2>/dev/null | head -1)
  for vez in 1 2 3; do
    case $arq in
      *.cs) dotnet run --no-cache "$arq" -p:BaseOutputPath="$TEMP/$1/" ;;
      *) node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs "$arq" ;;
    esac > "$saida" 2>&1
    codigo=$?
    grep -q CS2012 "$saida" || break # outro teste estava gravando a mesma DLL: de novo
  done
  echo "$1 saída $codigo · $(grep . "$saida" | tail -1 | cut -c1-140)"
  return $codigo
}
export -f um
cs=(); mjs=(); falhou=0
for t in "$@"; do if ls $V/${t}_*.cs > /dev/null 2>&1; then cs+=("$t"); else mjs+=("$t"); fi; done
if [ ${#mjs[@]} -gt 0 ]; then printf '%s\n' "${mjs[@]}" | xargs -P 4 -I{} bash -c 'um {}' || falhou=1; fi
if [ ${#cs[@]} -gt 0 ]; then um "${cs[0]}" || falhou=1; fi # sozinho: é ele que compila a API
if [ ${#cs[@]} -gt 1 ]; then printf '%s\n' "${cs[@]:1}" | xargs -P 2 -I{} bash -c 'um {}' || falhou=1; fi
exit $falhou
```

- Um teste que passou diz `saída 0`.
- **`rt11`, `rt12`, `rt14_autoteste`, `rt16`, `rt21`, `rt22` e `rt23` leem os `export*.tsv`** da `referencia-oficial/`, que são gerados e
  ficam fora do git. A pasta do comparativo já os tem; se faltar algum, copie-o da pasta principal.
- O `tsc` e o `eslint` rodam de `client-new-kpi/`:

```bash
npx tsc --noEmit -p . && npx eslint app/rentabilidade lib hooks
```

## Como aplicar os blocos

Todo código deste plano está num bloco depois de uma linha **Criar** ou **Modificar** com o caminho do arquivo. *Criar* traz o
arquivo inteiro; *Modificar* traz os trechos em formato `diff`; *Apagar* é só a linha. Para não redigitar (e não errar), salve o
programa abaixo como `aplicar.mjs`, também na pasta de trabalho, e aplique um passo por vez, da raiz do repositório:

```bash
node .superpowers/sdd/PLANO_MUITAS_LINHAS/aplicar.mjs docs/rotinas/9815-rentabilidade/PLANO_MUITAS_LINHAS.md 1 1
```

O exemplo aplica a tarefa 1, passo 1. Ele para com erro se um arquivo a criar já existir ou se um trecho não encaixar.

```js
// node aplicar.mjs <plano.md> <tarefa> [passo] — aplica os blocos "Criar", "Modificar" e "Apagar" do plano, da raiz do repositório.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [plano, tarefa, passo] = process.argv.slice(2);
const linhas = fs.readFileSync(plano, "utf8").split(/\r?\n/);
const fimDeLinha = process.platform === "win32" ? "\r\n" : "\n"; // os arquivos do projeto são CRLF no Windows
let t = "", p = "", alvo = null, feitos = 0;
const daVez = () => t === tarefa && (!passo || p === passo);

for (let i = 0; i < linhas.length; i++) {
  const cerca = /^`{3,}/.exec(linhas[i])?.[0];
  if (cerca) {
    const fim = linhas.indexOf(cerca, i + 1);
    if (alvo && daVez()) aplicar(alvo, linhas.slice(i + 1, fim));
    alvo = null;
    i = fim;
    continue;
  }
  const novaTarefa = /^### Tarefa (\d+):/.exec(linhas[i])?.[1];
  if (novaTarefa) [t, p] = [novaTarefa, ""];
  p = /^- \[.\] \*\*Passo (\d+):/.exec(linhas[i])?.[1] ?? p;
  const m = /^\*\*(Criar|Modificar|Apagar)\*\* `([^`]+)`/.exec(linhas[i]);
  if (m) alvo = { acao: m[1], arquivo: m[2] };
  if (m?.[1] === "Apagar") {
    if (daVez()) aplicar(alvo, []);
    alvo = null;
  }
}

function aplicar({ acao, arquivo }, corpo) {
  if (acao === "Criar") {
    if (fs.existsSync(arquivo)) throw new Error(`${arquivo} já existe`);
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.writeFileSync(arquivo, corpo.join(fimDeLinha) + fimDeLinha);
  } else if (acao === "Apagar") {
    fs.unlinkSync(arquivo);
  } else {
    const trechos = `--- a/${arquivo}\n+++ b/${arquivo}\n${corpo.join("\n")}\n`;
    execFileSync("git", ["apply", "--whitespace=nowarn", "-"], { input: trechos, stdio: ["pipe", "inherit", "inherit"] });
  }
  feitos++;
  console.log(`${acao} ${arquivo}`);
}

if (feitos === 0) throw new Error(`nenhum bloco na tarefa ${tarefa}${passo ? `, passo ${passo}` : ""}`);
```

Os scripts das skills de execução (`task-brief` e `task-start`) procuram títulos "Task N", em inglês. Dê a eles uma cópia do plano
com os títulos trocados, na mesma pasta de trabalho e com o mesmo nome:

```bash
sed 's/^### Tarefa /### Task /' docs/rotinas/9815-rentabilidade/PLANO_MUITAS_LINHAS.md > .superpowers/sdd/PLANO_MUITAS_LINHAS/PLANO_MUITAS_LINHAS.md
```

## Decisões deste plano sobre a spec

O que a spec não fixou, ou fixou de um jeito que o código precisou completar:

**Na API**

1. **Na comparação, o período comparado é lido primeiro.** Hoje, em sequência, é o principal. A ordem não muda número, e só assim o
   principal pode sair em blocos já com os pares. As métricas do comparado saem da memória à medida que vão para a tela; as chaves do
   principal que não têm par ficam, para recusar chave repetida como hoje.
2. **O `aguarde` sai quando 15 s passam sem outro pacote**, e não a cada 15 s contados do início. Com as linhas chegando, ele não é
   preciso.
3. **O tempo limite de 2.400 s vale para a apuração inteira**, envio incluído. A fila cheia não o suspende.
4. **Quem para de ler sem cancelar é tratado como quem cancela:** a leitura para, e o fluxo só acaba com a conexão do Oracle
   fechada. Cancelar entre duas leituras não deixa nada pendurado na conexão, que volta ao pool: conferido no ODP.NET do projeto.
5. **A apuração que termina bem também vai para o log**, em `Information`: quantas linhas, em quanto tempo a primeira e a última.
   Hoje só a que falha deixa registro.
6. **Uma chave `LimiteDeLinhas` que sobre no appsettings é ignorada**, mesmo com valor inválido. O `rt16` confere.

**No navegador**

7. **Se a quantidade não bater, a mensagem diz quanto faltou:** "A apuração chegou incompleta: vieram 3.001 de 5.001 linhas. Tente de
   novo."
8. **A prévia também aparece se a pessoa escolheu Receita Líq. da maior para a menor**, que é a mesma ordem do banco. Pelas outras
   ordens e por Data, não.
9. **A contagem anda pelo relógio**, quatro vezes por segundo, e não a cada bloco. Os primeiros 0,5 s não mostram nada.
10. **Quando a carga termina, a linha do alto continua no alto.** A largura das colunas pode se ajustar uma vez, porque o total e as
    outras linhas chegam. Depois de Cancelar, a grade anterior volta com a rolagem no começo.
11. **Barras empatadas no gráfico seguem a ordem da API**, e não a que a pessoa escolheu na grade.
12. **O gráfico escreve "10 primeiras de 300.000"**, com o ponto dos milhares.
13. **Acima de umas 566 mil linhas (380 mil na leitura ampliada) a rolagem é proporcional.** A roda e as setas não pulam linha até
    2 milhões; a tecla PageDown pode pular algumas acima de 1,1 milhão.

**Na planilha**

14. **O gravador são dois arquivos novos**, `lib/planilha.ts` e `lib/zipAosPoucos.ts`. O `lib/zip.ts`, da DRE, só passa a exportar a
    soma de verificação que já tinha.
15. **O texto vai escrito em cada célula**, sem a lista de textos repetidos que o ExcelJS monta. O Excel lê do mesmo jeito, e a
    lista não precisa ficar na memória.
16. **Se as linhas enchem a aba exatamente, o total vai para a seguinte**, com os títulos.
17. **O progresso só aparece depois de 0,4 s**, e a geração continua com a aba em segundo plano.
18. **O botão Exportar sai do `page.tsx` para um arquivo dele**, porque ganhou estado: progresso, aviso e Cancelar.

**Nos testes**

19. **A soma do total de uma lista (`RodapeDaRentabilidade.Calcular`) fica**, usada só pelos testes que conferem o rodapé.
20. **Os scripts que falam com a API param na hora se a conexão cair no meio.** Hoje o `rt14` esperaria os 20 minutos: é um defeito
    antigo, que os blocos tornariam comum.

## Foco da revisão

Cinco situações que a spec não cita, ou cita de passagem, e que mais provavelmente pegariam quem usa a tela. Cada uma tem um teste
na tarefa dona do código:

1. **A conexão cai com metade das linhas na tela:** a prévia sai, a grade anterior volta, e a mensagem diz o que houve. Testes: `rt38`,
   "a conexão caiu no meio" e "um bloco se perdeu", na tarefa 7, e "falhar: a prévia sai da tela", na tarefa 9.
2. **A pessoa fecha a aba, ou a rede dela trava, com o banco ainda mandando:** a consulta no Oracle fecha, e a leitura não corre na
   frente. Testes: `rt37` E e F, na tarefa 3.
3. **Nenhuma linha, ou exatamente 2.000:** sai o cabeçalho e o fim, sem bloco vazio, e a grade diz que não houve movimento. Testes: `rt37` C,
   na tarefa 3, e `rt38`, "nenhuma linha", na tarefa 7.
4. **Um nome com caractere que o Excel recusa** (cadastro com lixo): sai do texto, em vez de o Excel dizer que o arquivo está
   corrompido. Teste: `rt23`, "caractere que o XML proíbe", na tarefa 10.
5. **Exportar e trocar de aba do navegador:** a planilha continua no mesmo ritmo. Teste: `rt23`, "7.289 linhas: um aviso a cada mil", que
   roda sem temporizador nenhum, na tarefa 10.

## Mapa de arquivos

**API** (caminhos a partir de `api-new-kpi/`)

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `Application/Features/Rentabilidade/RodapeDaRentabilidade.cs` | 1 | o total somado linha a linha |
| `Application/Features/Rentabilidade/PeriodoComparado.cs` **(novo)** | 2 | o outro período, guardado compacto, e o par de cada linha |
| `Application/Features/Rentabilidade/LeituraDoPeriodo.cs` **(novo)** | 3 | abre as consultas de um período (o %Desp e as linhas) e as entrega uma a uma |
| `Application/Features/Rentabilidade/RentabilidadeService.cs` | 3 | os blocos, a fila, o batimento, o tempo limite e o log |
| `Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs` | 3 | os pacotes `cabecalho`, `linhas` e `fim` |
| `Domain/Interfaces/IRentabilidadeRepository.cs`, `Infrastructure/Persistence/Repositories/RentabilidadeRepository.cs` | 3 | a leitura entrega cada linha assim que a recebe |
| `Application/Features/Rentabilidade/OpcoesDaRentabilidade.cs`, `RentabilidadeModule.cs`, `Controllers/RentabilidadeController.cs` | 3 | sem o limite; um comentário no controller |
| `JuncaoDosPeriodos.cs`, `LimiteDeLinhasException.cs` **(apagados)** | 3 | a junção de duas listas e a recusa por linhas demais |
| `appsettings.json`, `appsettings.example.json` e, na raiz, `docker-compose.yml`, `.env.docker.example` | 3 | sem a chave do limite |

**Front** (caminhos a partir de `client-new-kpi/`)

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `lib/rentabilidade/linhas.ts` **(novo)** | 5 | as linhas guardadas por coluna, enchidas bloco a bloco |
| `lib/rentabilidade/ordenacao.ts` | 5, 6 | ordena devolvendo só as posições |
| `types/rentabilidade.ts` | 6, 7 | as `linhas` do resultado; depois, os pacotes |
| `lib/rentabilidade/tabelaDaGrade.ts` | 6, 9 | a tabela por coluna e as linhas em exibição; depois, de que apuração ela saiu |
| `lib/rentabilidade/formato.ts`, `grafico.ts`, `colunasCalculadas.ts`, `editorDaConta.ts`, `painel.ts` | 6 | pedem a célula em vez de receber a linha |
| `lib/rentabilidade/exportar.ts` | 6, 10 | as linhas em exibição; depois, as abas e o progresso |
| `lib/rentabilidade/fluxo.ts` | 7 | junta os pacotes num resultado, com a prévia |
| `lib/rentabilidade/janela.ts` | 8, 9 | a rolagem proporcional; depois, manter a linha do alto |
| `lib/rentabilidade/carga.ts` **(novo)** | 9 | o ritmo da contagem, o texto dela e quando há prévia |
| `lib/rentabilidade/estado.ts`, `hooks/useRentabilidade.ts` | 9 | a carga no estado da apuração |
| `app/rentabilidade/BarraDaCarga.tsx` **(novo)** | 9 | a barra com a contagem e o Cancelar |
| `app/rentabilidade/GradeVirtual.tsx` | 6, 8, 9 | as posições; a rolagem; a grade durante a carga |
| `app/rentabilidade/GraficoDeColunas.tsx`, `JanelaDeColunasCalculadas.tsx` | 6, 9 | as posições; o gráfico durante a carga |
| `app/rentabilidade/AvisoDeApuracao.tsx`, `MenuDeColunas.tsx` | 9 | a contagem no cartão; o motivo do botão desligado |
| `app/rentabilidade/page.tsx` | 6, 9, 10 | liga tudo |
| `lib/zipAosPoucos.ts`, `lib/planilha.ts` **(novos)**, `lib/zip.ts` | 10 | o gravador da planilha |
| `app/rentabilidade/BotaoExportar.tsx` **(novo)** | 10 | o Exportar, com o progresso, o aviso e o Cancelar |

**Testes e documentos** (os testes ficam em `validacao/`)

| Arquivo | Tarefa | O que é, ou o que muda |
|---|---|---|
| `rt37_linhas_em_blocos.cs` **(novo)** | 1, 2, 3 | o total, a comparação e o serviço inteiro, com um banco de mentira |
| `_apoio/ResultadoInteiro.cs` **(novo)** | 3 | junta os pacotes para os testes em C# |
| `rt12`, `rt16`, `rt25`, `rt32` | 3 | os pacotes novos, sem o limite |
| `_apurar.mjs`, `rt14_numeros_contra_9815.mjs`, `rt14_autoteste.mjs` | 4 | a junção dos pacotes para os scripts que falam com a API |
| `rt38_linhas_na_tela.mjs`, `_linhas.mjs` **(novos)** | 5, 6, 7, 9 | as linhas guardadas, a ordem, o fluxo, a carga e a memória |
| `rt19`, `rt20`, `rt21`, `rt22`, `rt23`, `rt26b`, `rt29`, `rt30` | 6 a 10 | os que já existem, sobre as linhas guardadas por coluna |
| a ESPECIFICACAO, a do comparativo, a das colunas calculadas e a desta entrega, o TEMPO_DE_RESPOSTA e o README | 11 | o que deixou de ser verdade |
| `DEPLOY_DOCKER.md`, `PARALELISMO.md`, `PADROES_DE_TELA.md` e o `CLAUDE.md` | 11 | a variável que saiu, a ordem dos períodos e o gravador novo |

## Ordem das tarefas

**A API.** 1. o total linha a linha · 2. a comparação compacta · 3. os blocos, sem o limite · 4. os scripts que falam com a API.

**As linhas no navegador.** 5. guardar por coluna · 6. a grade, o gráfico e a planilha pela posição · 7. o fluxo novo.

**A tela.** 8. a rolagem de listas muito altas · 9. a prévia e a barra · 10. a planilha em blocos.

**Fechar.** 11. os documentos e a conferência com o banco.

### Tarefa 1: o total somado linha a linha

O total de hoje percorre a lista inteira de linhas. Ele passa a ser um acumulador, com as mesmas contas e na mesma ordem.

**Arquivos:**
- Criar: `docs/rotinas/9815-rentabilidade/validacao/rt37_linhas_em_blocos.cs`
- Modificar: `api-new-kpi/Application/Features/Rentabilidade/RodapeDaRentabilidade.cs`

**Interfaces:**
- Produz: `new RodapeDaRentabilidade(IReadOnlyList<Coluna> colunas)`, `void Somar(object?[] linha)`, `object?[] Fechar()`. O
  `static object?[] Calcular(colunas, linhas)` continua, e passa a usar os três.

- [ ] **Passo 1: escrever o teste que falha.** O acumulador contra a conta sobre a lista inteira.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt37_linhas_em_blocos.cs`:

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
#:property JsonSerializerIsReflectionEnabledByDefault=true
// rt37 — as linhas em blocos, na API (ESPECIFICACAO_MUITAS_LINHAS §4.1 a §4.3).
// Rode da RAIZ: dotnet run --no-cache docs/rotinas/9815-rentabilidade/validacao/rt37_linhas_em_blocos.cs -p:BaseOutputPath="$TEMP/rt37/"
//
// Sem banco: as linhas são inventadas.
using System.Text.Json;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

var codigo = new Coluna("CODCLI", "CODCLI", TipoDeColuna.Texto, 0, null);
var nome = new Coluna("CLIENTE", "CLIENTE", TipoDeColuna.Texto, 0, null);

Console.WriteLine("A — o total somado linha a linha é o da lista inteira");
{
    // A conta como era: cada coluna somada de uma vez, com todas as linhas na mão.
    object?[] ComALista(IReadOnlyList<Coluna> colunas, IReadOnlyList<object?[]> linhas)
    {
        int I(string chave) => colunas.ToList().FindIndex(c => c.Chave == chave);
        decimal? Soma(string chave) => I(chave) < 0 ? null : linhas.Aggregate(0m, (s, l) => s + ((decimal?)l[I(chave)] ?? 0m));
        decimal? Razao(string n, string d) => Soma(n) is not { } a || Soma(d) is not { } b ? null : b > 0 ? a / b * 100m : 0m;
        decimal Media(string chave)
        {
            var preenchidas = linhas.Where(l => l[I(chave)] is not null).ToList();
            return preenchidas.Count == 0 ? 0m : preenchidas.Aggregate(0m, (s, l) => s + (decimal)l[I(chave)]!) / preenchidas.Count;
        }
        return [.. colunas.Select(c => (object?)(c.Chave switch
        {
            "Perc_Desc" => Razao("ABAT_DESC", "RECEITA_BRUTA"),
            "Perc_Dev" => Razao("DEVOLUCAO", "RECEITA_BRUTA"),
            "PERC_LB" => Razao("LB", "RECEITA_LIQUIDA"),
            "MKP" => Razao("LB", "CMV_DEV"),
            "PzMedio" => Media(c.Chave),
            "PUNIT_MED" or "PUNIT_MED_CX" or "LB_DE" => null,
            _ when c.Tipo == TipoDeColuna.Texto || c.Chave.StartsWith("CONT_") => null,
            _ => Soma(c.Chave),
        }))];
    }

    var todas = new List<Coluna> { codigo, nome };
    todas.AddRange(CatalogoDeColunas.Metricas);
    todas.AddRange(CatalogoDeColunas.Estoque);
    todas.Add(new Coluna("CONT_CODCLI", "Clientes", TipoDeColuna.Quantidade, 0, null));
    var sorte = new Random(37);
    object?[] Inventada(IReadOnlyList<Coluna> colunas, int i) =>
        [.. colunas.Select(c => c == codigo ? (object?)(decimal)i : c == nome ? $"CLIENTE {i}"
            : sorte.Next(9) == 0 ? null : new decimal(sorte.Next(-400_000, 9_000_000), 0, 0, false, (byte)sorte.Next(5)))];

    foreach (var (qual, colunas) in new (string, List<Coluna>)[] { ("todas as colunas", todas), ("sem o acesso 15", [.. todas.Where(c => c.Acesso != 15)]) })
        foreach (var quantas in new[] { 0, 1, 2, 2_001 })
        {
            var linhas = Enumerable.Range(0, quantas).Select(i => Inventada(colunas, i)).ToList();
            var total = new RodapeDaRentabilidade(colunas);
            foreach (var linha in linhas) total.Somar(linha);
            // Pelo JSON, que é o que a tela recebe: 1,50 e 1,5 são o mesmo número e textos diferentes.
            var (veio, esperado) = (JsonSerializer.Serialize(total.Fechar()), JsonSerializer.Serialize(ComALista(colunas, linhas)));
            Afirmar(veio == esperado, $"{qual}, {quantas} linhas", veio == esperado ? "" : $"\n         {veio}\n         {esperado}");
        }
}

Console.WriteLine(falhas == 0 ? "\nrt37: tudo ok" : $"\nrt37: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt37; grep -o "error CS[0-9]*" "$TEMP/rt37.txt" | sort | uniq -c
```

Esperado: não compila, com `CS1061` em `Somar` e `Fechar`, e `CS0712` (a classe ainda é estática).

- [ ] **Passo 3: o acumulador.**

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/RodapeDaRentabilidade.cs`:

```diff
@@ -7,23 +7,51 @@ namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;
 /// Reproduz o rodapé da 9815: somas do cxGrid nas colunas de valor e quantidade, e os percentuais recalculados
 /// sobre as somas por <c>TAOwner.GetTextVendFat</c> (LIB.pas:381-432). Trabalha só pelas chaves presentes em
 /// <c>colunas</c>: sem o acesso 15 não há CMV/LB/%LB/%MKP no rodapé, nem conta que os use.
+///
+/// <para>As linhas entram uma a uma (<see cref="Somar"/>), conforme saem do banco, e o total sai no fim (<see cref="Fechar"/>): a API
+/// não guarda as linhas (ESPECIFICACAO_MUITAS_LINHAS §4.1).</para>
 /// </summary>
-public static class RodapeDaRentabilidade
+public sealed class RodapeDaRentabilidade
 {
-    /// <summary>Devolve um valor por coluna, alinhado a <paramref name="colunas"/>; as de agrupamento (Texto) saem <c>null</c>.</summary>
+    private readonly IReadOnlyList<Coluna> _colunas;
+    private readonly Dictionary<string, int> _indice = [];
+    private readonly decimal[] _somas;
+
+    /// <summary>Quantas linhas têm valor em cada coluna: o divisor do Pz. Médio.</summary>
+    private readonly int[] _preenchidas;
+
+    public RodapeDaRentabilidade(IReadOnlyList<Coluna> colunas)
+    {
+        _colunas = colunas;
+        for (var i = 0; i < colunas.Count; i++) _indice[colunas[i].Chave] = i;
+        _somas = new decimal[colunas.Count];
+        _preenchidas = new int[colunas.Count];
+    }
+
+    /// <summary>O total de uma lista de linhas inteira.</summary>
     public static object?[] Calcular(IReadOnlyList<Coluna> colunas, IReadOnlyList<object?[]> linhas)
     {
-        var indice = new Dictionary<string, int>();
-        for (var i = 0; i < colunas.Count; i++) indice[colunas[i].Chave] = i;
+        var rodape = new RodapeDaRentabilidade(colunas);
+        foreach (var linha in linhas) rodape.Somar(linha);
+        return rodape.Fechar();
+    }
 
-        // Soma de uma coluna (decimal; null conta como 0, como o skSum do cxGrid); null se a coluna não está na grade.
-        decimal? Soma(string chave)
+    /// <summary>Soma mais uma linha, alinhada às colunas; <c>null</c> conta como 0, como o skSum do cxGrid.</summary>
+    public void Somar(object?[] linha)
+    {
+        for (var i = 0; i < _colunas.Count; i++)
         {
-            if (!indice.TryGetValue(chave, out var i)) return null;
-            var s = 0m;
-            foreach (var l in linhas) s += Decimal(l[i]) ?? 0m;
-            return s;
+            if (_colunas[i].Tipo == TipoDeColuna.Texto || Decimal(linha[i]) is not { } v) continue;
+            _somas[i] += v;
+            _preenchidas[i]++;
         }
+    }
+
+    /// <summary>Devolve um valor por coluna, alinhado às colunas; as de agrupamento (Texto) saem <c>null</c>.</summary>
+    public object?[] Fechar()
+    {
+        // null se a coluna não está na grade.
+        decimal? Soma(string chave) => _indice.TryGetValue(chave, out var i) ? _somas[i] : null;
         // numerador / denominador × 100; denominador não positivo → 0 (o "if ... > 0 ... else val := 0" do fonte);
         // coluna ausente (sem acesso) → null.
         decimal? Razao(string numerador, string denominador)
@@ -33,11 +61,12 @@ public static class RodapeDaRentabilidade
             if (n is null || d is null) return null;
             return d > 0 ? n / d * 100m : 0m;
         }
+        decimal Media(int i) => _preenchidas[i] == 0 ? 0m : _somas[i] / _preenchidas[i];
 
-        var r = new object?[colunas.Count];
-        for (var i = 0; i < colunas.Count; i++)
+        var r = new object?[_colunas.Count];
+        for (var i = 0; i < _colunas.Count; i++)
         {
-            var c = colunas[i];
+            var c = _colunas[i];
             r[i] = c.Chave switch
             {
                 "Perc_Desc" => Razao("ABAT_DESC", "RECEITA_BRUTA"),                 // LIB.pas:387-389 (item[1]/item[0])
@@ -47,7 +76,7 @@ public static class RodapeDaRentabilidade
                 // É o defeito da 9815 (§10 nº 7: 1.109,508 no R01), reproduzido de propósito.
                 "MKP" => Razao("LB", "CMV_DEV"),
                 // Pz. Médio = média simples das linhas (skAverage, UBase.pas:12179; §10 nº 14): null não conta, zero conta.
-                "PzMedio" => Media(c.Chave, indice, linhas),
+                "PzMedio" => Media(i),
                 // Preços médios e %LB−%DE não têm item de rodapé na 9815.
                 "PUNIT_MED" or "PUNIT_MED_CX" or "LB_DE" => null,
                 // %P. RL e %P. Est. são somas das linhas (100 ± arredondamento: no R22, 100,0003 na %P. RL e 100,0001 na %P. Est.).
@@ -60,18 +89,6 @@ public static class RodapeDaRentabilidade
         return r;
     }
 
-    private static decimal? Media(string chave, Dictionary<string, int> indice, IReadOnlyList<object?[]> linhas)
-    {
-        if (!indice.TryGetValue(chave, out var i)) return null;
-        decimal soma = 0m;
-        var n = 0;
-        foreach (var l in linhas)
-        {
-            if (Decimal(l[i]) is { } v) { soma += v; n++; }
-        }
-        return n == 0 ? 0m : soma / n;
-    }
-
     private static decimal? Decimal(object? v) => v switch
     {
         null or DBNull => null,
```

- [ ] **Passo 4: rodar e ver passar.** O `rt37` e os que conferem o total de hoje.

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt37 rt11 rt25 rt28
```

Esperado: `saída 0` nos quatro.

- [ ] **Passo 5: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): somar o total linha a linha`.

### Tarefa 2: a comparação com um período só na memória

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt37_linhas_em_blocos.cs`
- Criar: `api-new-kpi/Application/Features/Rentabilidade/PeriodoComparado.cs`

**Interfaces:**
- Produz: `new PeriodoComparado(IReadOnlyList<Coluna> colunas)`; `void Guardar(object?[] linha)`, uma por linha do outro período, que lança
  se a chave se repete; `LinhaPronta ParDe(object?[] linha)`, as métricas do par (ou zeros); e, no fim,
  `IEnumerable<(object?[] Linha, LinhaPronta Metricas)> SoDoComparado()`. `LinhaPronta(byte[] Json)` sai no JSON sem ser escrita de novo.

- [ ] **Passo 1: escrever o teste que falha.** O mesmo resultado da `JuncaoDosPeriodos`: nulo, espaço no fim, 1 e 1,0, chave repetida dos
  dois lados, linha de um lado só.

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt37_linhas_em_blocos.cs`:

```diff
@@ -61,5 +61,65 @@ Console.WriteLine("A — o total somado linha a linha é o da lista inteira");
         }
 }
 
+Console.WriteLine("B — a comparação, com o outro período guardado compacto, é a da junção das duas listas");
+{
+    List<Coluna> colunas = [codigo, nome, .. CatalogoDeColunas.Metricas.Take(3)];
+    static bool MesmaChave(object?[] a, object?[] b) => object.Equals(a[0], b[0]) && object.Equals(a[1], b[1]);
+    object?[] zeros = [0m, 0m, 0m];
+
+    // A junção como era, com os dois períodos inteiros na mão.
+    List<(object?[] Linha, object?[] Outro)> ComAsListas(List<object?[]> principal, List<object?[]> comparado) =>
+    [
+        .. principal.Select(p => (p, comparado.Find(c => MesmaChave(c, p))?[2..] ?? zeros)),
+        .. comparado.Where(c => !principal.Exists(p => MesmaChave(c, p))).Select(c => ((object?[])[c[0], c[1], .. zeros], c[2..])),
+    ];
+    List<(object?[] Linha, string Outro)> Compacta(IEnumerable<object?[]> principal, IEnumerable<object?[]> comparado)
+    {
+        var guardado = new PeriodoComparado(colunas);
+        foreach (var linha in comparado) guardado.Guardar(linha);
+        var juntas = principal.Select(p => (p, JsonSerializer.Serialize(guardado.ParDe(p)))).ToList();
+        juntas.AddRange(guardado.SoDoComparado().Select(s => (s.Linha, JsonSerializer.Serialize(s.Metricas))));
+        return juntas;
+    }
+    void Conferir(string oque, List<object?[]> principal, List<object?[]> comparado)
+    {
+        var (veio, esperado) = (Compacta(principal, comparado), ComAsListas(principal, comparado));
+        var diferentes = veio.Zip(esperado).Count(x =>
+            !x.First.Linha.SequenceEqual(x.Second.Linha) || x.First.Outro != JsonSerializer.Serialize(x.Second.Outro));
+        Afirmar(veio.Count == esperado.Count && diferentes == 0, $"{oque}: {esperado.Count} linhas, as mesmas e na mesma ordem",
+            diferentes == 0 ? "" : $"({diferentes} diferentes, de {veio.Count})");
+    }
+
+    var longo = 0.1234567890123456789012345678m;
+    List<object?[]> principal =
+    [
+        [1m, "ANA", 10.50m, null, 3m], [2m, "BIA", 1m, 1m, 1m], [2m, "BIA ", 2m, 2m, 2m], [null, "SEM CÓDIGO", 4m, 4m, 4m], [5m, null, 5m, 5m, 5m],
+    ];
+    List<object?[]> comparado =
+    [
+        [9m, "SÓ NELE \"2\" \\ <É>\t", longo, null, -7.10m], [1.00m, "ANA", 100.0m, null, 0.00m], [2m, "BIA ", 22m, null, 22m],
+        [null, "SEM CÓDIGO", 44m, 44m, 44m], [5m, null, 55m, 55m, 55m], ["1", "ANA", 7m, 7m, 7m], [0m, "2027-01-31", 8m, 8m, 8m],
+    ];
+    Conferir("1 e 1,00, nulo, espaço no fim, texto e número", principal, comparado);
+    Conferir("sem o principal", [], comparado);
+    Conferir("sem o comparado", principal, []);
+    Conferir("sem os dois", [], []);
+    var sorte = new Random(43);
+    List<object?[]> Sorteadas(int quantas) => [.. Enumerable.Range(0, 900).OrderBy(_ => sorte.Next()).Take(quantas).Select(i =>
+        (object?[])[new decimal(i * 100, 0, 0, false, 2) / (sorte.Next(2) == 0 ? 1m : 1.00m), $"NOME {i % 7}", (decimal)sorte.Next(999), sorte.Next(3) == 0 ? null : 1.5m, -0.25m])];
+    Conferir("sorteadas, umas de um lado só", Sorteadas(600), Sorteadas(500));
+
+    string Recusa(List<object?[]> principal, List<object?[]> comparado)
+    {
+        try { Compacta(principal, comparado); return "passou"; } catch (InvalidOperationException e) { return e.Message; }
+    }
+    Afirmar(Recusa([], [[1.0m, "ANA", 1m, 1m, 1m], [1m, "ANA", 2m, 2m, 2m]]) == "A chave (1 | ANA) se repete no período comparado: a junção perderia uma linha.",
+        "chave repetida no comparado: recusa, dizendo qual");
+    Afirmar(Recusa([[1m, null, 1m, 1m, 1m], [1m, null, 2m, 2m, 2m]], [[1m, null, 1m, 1m, 1m]]) == "A chave (1 | null) se repete no período principal: a junção perderia uma linha.",
+        "repetida no principal, com par");
+    Afirmar(Recusa([[1m, "ANA", 1m, 1m, 1m], [1m, "ANA", 2m, 2m, 2m]], []) == "A chave (1 | ANA) se repete no período principal: a junção perderia uma linha.",
+        "e sem par");
+}
+
 Console.WriteLine(falhas == 0 ? "\nrt37: tudo ok" : $"\nrt37: {falhas} falha(s)");
 return falhas == 0 ? 0 : 1;
```

- [ ] **Passo 2: rodar e ver falhar.** O comando do passo 2 da tarefa 1.

Esperado: `CS0246` em `PeriodoComparado`.

- [ ] **Passo 3: o período guardado.**

**Criar** `api-new-kpi/Application/Features/Rentabilidade/PeriodoComparado.cs`:

```csharp
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// O período comparado, à espera das linhas do principal (ESPECIFICACAO_MUITAS_LINHAS §4.3). Ele é lido inteiro antes, e guardado já no
/// texto que vai para a tela, um terço da memória das células soltas; o principal passa em blocos, e cada linha dele leva as métricas do
/// seu par.
///
/// <para>A chave é o conjunto das colunas de agrupamento — código e nome, como a consulta os devolveu, sem aparar espaços; nulo é igual a
/// nulo. Quem só existe num período tem zero em todas as métricas do outro, como na 9815 (R51).</para>
/// </summary>
public sealed class PeriodoComparado
{
    /// <summary>Dividir por ele tira os zeros do fim: 1 e 1,00 são a mesma chave, e têm de dar o mesmo texto.</summary>
    private const decimal Um = 1.0000000000000000000000000000m;

    /// <summary>A chave não sai da API: um acento ocupa dois bytes, e não os seis do <c>\u00C9</c>.</summary>
    private static readonly JsonSerializerOptions TextoCurto = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private readonly int _chaves;
    private readonly object?[] _zeros;
    private readonly LinhaPronta _zerosProntos;

    /// <summary>
    /// As métricas de cada linha do comparado, pela chave e na ordem em que chegaram; <c>null</c> = já foram para a tela. As chaves do
    /// principal que não têm par também entram, com <c>null</c>: é assim que uma repetida aparece.
    /// </summary>
    private readonly OrderedDictionary<byte[], byte[]?> _linhas = new(new MesmosBytes());

    /// <param name="colunas">as da consulta: as de agrupamento (<see cref="TipoDeColuna.Texto"/>) primeiro, depois as métricas.</param>
    public PeriodoComparado(IReadOnlyList<Coluna> colunas)
    {
        _chaves = colunas.TakeWhile(c => c.Tipo == TipoDeColuna.Texto).Count();
        _zeros = [.. Enumerable.Repeat((object?)0m, colunas.Count - _chaves)];
        _zerosProntos = LinhaPronta.De(_zeros);
    }

    /// <summary>Guarda uma linha do período comparado.</summary>
    /// <exception cref="InvalidOperationException">a chave se repetiu. O <c>GROUP BY</c> garante que não acontece; se acontecer, juntar daria
    /// uma linha somada ou perdida em silêncio.</exception>
    public void Guardar(object?[] linha)
    {
        if (!_linhas.TryAdd(Chave(linha), LinhaPronta.De(linha[_chaves..]).Json)) throw Repetida("comparado", linha);
    }

    /// <summary>As métricas do comparado para uma linha do principal, ou zeros, se ele não a tem.</summary>
    /// <exception cref="InvalidOperationException">a chave se repetiu no principal.</exception>
    public LinhaPronta ParDe(object?[] linha)
    {
        if (_linhas.TryAdd(Chave(linha), null, out var i)) return _zerosProntos;
        if (_linhas.GetAt(i).Value is not { } metricas) throw Repetida("principal", linha);
        _linhas.SetAt(i, null);
        return new LinhaPronta(metricas);
    }

    /// <summary>Depois do principal inteiro: as linhas que só o comparado tem, na ordem dele, com zero nas métricas do principal.</summary>
    public IEnumerable<(object?[] Linha, LinhaPronta Metricas)> SoDoComparado()
    {
        foreach (var (chave, metricas) in _linhas)
            if (metricas is not null) yield return ([.. Valores(chave), .. _zeros], new LinhaPronta(metricas));
    }

    private byte[] Chave(object?[] linha) =>
        JsonSerializer.SerializeToUtf8Bytes(linha.Take(_chaves).Select(v => v is decimal d ? d / Um : v), TextoCurto);

    private static IEnumerable<object?> Valores(byte[] chave) =>
        JsonSerializer.Deserialize<JsonElement[]>(chave)!.Select(v => v.ValueKind switch
        {
            JsonValueKind.Null => (object?)null,
            JsonValueKind.Number => v.GetDecimal(),
            _ => v.GetString(),
        });

    private InvalidOperationException Repetida(string periodo, object?[] linha) =>
        new($"A chave ({string.Join(" | ", linha.Take(_chaves).Select(v => v ?? "null"))}) se repete no período {periodo}: a junção perderia uma linha.");

    private sealed class MesmosBytes : IEqualityComparer<byte[]>
    {
        public bool Equals(byte[]? a, byte[]? b) => a.AsSpan().SequenceEqual(b);

        public int GetHashCode(byte[] bytes)
        {
            var hash = new HashCode();
            hash.AddBytes(bytes);
            return hash.ToHashCode();
        }
    }
}

/// <summary>Uma linha já no texto do JSON: vai para a tela como está.</summary>
[JsonConverter(typeof(Conversor))]
public readonly record struct LinhaPronta(byte[] Json)
{
    public static LinhaPronta De(object?[] celulas) => new(JsonSerializer.SerializeToUtf8Bytes(celulas));

    public sealed class Conversor : JsonConverter<LinhaPronta>
    {
        public override void Write(Utf8JsonWriter escritor, LinhaPronta linha, JsonSerializerOptions opcoes) =>
            escritor.WriteRawValue(linha.Json, skipInputValidation: true);

        public override LinhaPronta Read(ref Utf8JsonReader leitor, Type tipo, JsonSerializerOptions opcoes) => throw new NotSupportedException();
    }
}
```

- [ ] **Passo 4: rodar e ver passar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt37
```

Esperado: `saída 0`.

- [ ] **Passo 5: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): guardar compacto o período comparado`.

### Tarefa 3: os blocos, e o fim do limite

A troca inteira na API. Ela é uma tarefa só porque o contrato muda de uma vez: depois dela, a tela só volta a apurar na tarefa 7.

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/`: `rt37`, `rt12`, `rt16`, `rt25` e `rt32`
- Criar: `docs/rotinas/9815-rentabilidade/validacao/_apoio/ResultadoInteiro.cs`,
  `api-new-kpi/Application/Features/Rentabilidade/LeituraDoPeriodo.cs`
- Modificar: `api-new-kpi/Application/Features/Rentabilidade/`: `Dtos/RentabilidadeDtos.cs`, `RentabilidadeService.cs`,
  `OpcoesDaRentabilidade.cs`, `RentabilidadeModule.cs`; `api-new-kpi/Domain/Interfaces/IRentabilidadeRepository.cs`,
  `api-new-kpi/Infrastructure/Persistence/Repositories/RentabilidadeRepository.cs`, `api-new-kpi/Controllers/RentabilidadeController.cs`,
  `api-new-kpi/appsettings.json`, `api-new-kpi/appsettings.example.json`, `docker-compose.yml`, `.env.docker.example`
- Apagar: `JuncaoDosPeriodos.cs` e `LimiteDeLinhasException.cs`

**Interfaces:**
- Consome: `RodapeDaRentabilidade` (tarefa 1), `PeriodoComparado` e `LinhaPronta` (tarefa 2).
- Produz, em NDJSON, depois do `inicio` e com `aguarde` nos silêncios de 15 s:
  - `{"tipo":"cabecalho","dados":{"colunas":[…],"percentualDespesas":33.516,"estoqueApuradoEm":null,"filtroAplicado":{…},"base":{…},"total":null,"comparacao":null}}`;
    na comparação, `"comparacao":{"percentualDespesas":31.2,"estoqueApuradoEm":null}`;
  - `{"tipo":"linhas","dados":{"linhas":[[…]],"comparado":null}}`, até 2.000 por pacote; na comparação, `comparado` tem as métricas do outro
    período, uma por linha;
  - `{"tipo":"fim","dados":{"quantidade":7289,"rodape":[…],"rodapeDoComparado":null}}`, ou a `falha` de hoje.
  - `IRentabilidadeRepository.ApurarAsync(sql, colunas, cancellationToken) : IAsyncEnumerable<object?[]>`.
  - Nos testes, `ResultadoInteiro.De(pacotes)`: o resultado como era, ou `null` sem o `fim`.

- [ ] **Passo 1: escrever os testes que falham.** O serviço inteiro com um banco de mentira que entrega linha a linha: os pacotes e a
  ordem deles, a comparação, parar no meio, o ritmo e o log.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/_apoio/ResultadoInteiro.cs`:

```csharp
using System.Text.Json;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

namespace ApoioDaValidacao;

/// <summary>A apuração inteira, juntada dos pacotes como a tela a junta (ESPECIFICACAO_MUITAS_LINHAS §4.2).</summary>
public sealed record ResultadoInteiro(
    IReadOnlyList<ColunaDto> Colunas,
    IReadOnlyList<object?[]> Linhas,
    IReadOnlyList<object?> Rodape,
    decimal? PercentualDespesas,
    DateOnly? EstoqueApuradoEm,
    ApuracaoRentabilidadeDto FiltroAplicado,
    BaseDto Base,
    ComparadoInteiro? Comparacao)
{
    /// <summary><c>null</c> = o fluxo não chegou ao <c>fim</c>. Lança se a quantidade não é a que o <c>fim</c> diz.</summary>
    public static ResultadoInteiro? De(IReadOnlyList<PacoteDaApuracao> pacotes)
    {
        if (pacotes.LastOrDefault()?.Dados is not FimDaApuracao fim) return null;
        var cabecalho = pacotes.Select(p => p.Dados).OfType<CabecalhoDaApuracao>().Single();
        var blocos = pacotes.Select(p => p.Dados).OfType<LinhasDaApuracao>().ToList();
        List<object?[]> linhas = [.. blocos.SelectMany(b => b.Linhas)];
        if (linhas.Count != fim.Quantidade) throw new InvalidOperationException($"O fim diz {fim.Quantidade} linhas, e vieram {linhas.Count}.");

        return new ResultadoInteiro(
            cabecalho.Colunas, linhas, fim.Rodape, cabecalho.PercentualDespesas, cabecalho.EstoqueApuradoEm, cabecalho.FiltroAplicado, cabecalho.Base,
            cabecalho.Comparacao is not { } c ? null : new ComparadoInteiro(
                [.. blocos.SelectMany(b => b.Comparado!).Select(Celulas)], fim.RodapeDoComparado!, c.PercentualDespesas, c.EstoqueApuradoEm));
    }

    /// <summary>As métricas do comparado saem da API já em texto: aqui voltam a ser números.</summary>
    public static object?[] Celulas(LinhaPronta linha) =>
        [.. JsonSerializer.Deserialize<JsonElement[]>(linha.Json)!.Select(v => v.ValueKind == JsonValueKind.Null ? (object?)null : v.GetDecimal())];
}

/// <summary>O segundo período: a linha <c>i</c> é a do mesmo agrupamento da linha <c>i</c> do principal, só com as métricas.</summary>
public sealed record ComparadoInteiro(
    IReadOnlyList<object?[]> Linhas, IReadOnlyList<object?> Rodape, decimal? PercentualDespesas, DateOnly? EstoqueApuradoEm);
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt37_linhas_em_blocos.cs`:

```diff
@@ -1,12 +1,20 @@
 #:project ../../../../api-new-kpi/api-new-kpi.csproj
+#:project _apoio/ApoioDaValidacao.csproj
 #:property PublishAot=false
 #:property JsonSerializerIsReflectionEnabledByDefault=true
 // rt37 — as linhas em blocos, na API (ESPECIFICACAO_MUITAS_LINHAS §4.1 a §4.3).
 // Rode da RAIZ: dotnet run --no-cache docs/rotinas/9815-rentabilidade/validacao/rt37_linhas_em_blocos.cs -p:BaseOutputPath="$TEMP/rt37/"
 //
 // Sem banco: as linhas são inventadas.
+using System.Runtime.CompilerServices;
 using System.Text.Json;
+using ApoioDaValidacao;
+using Epoca.Kpi.Api.Application.Common.Bases;
 using Epoca.Kpi.Api.Application.Features.Rentabilidade;
+using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
+using Epoca.Kpi.Api.Domain.Entities;
+using Epoca.Kpi.Api.Domain.Interfaces;
+using Microsoft.Extensions.Logging;
 
 var falhas = 0;
 void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }
@@ -14,6 +22,18 @@ void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ?
 var codigo = new Coluna("CODCLI", "CODCLI", TipoDeColuna.Texto, 0, null);
 var nome = new Coluna("CLIENTE", "CLIENTE", TipoDeColuna.Texto, 0, null);
 
+// A junção como era, com os dois períodos inteiros na mão. A chave são as duas primeiras colunas.
+static List<(object?[] Linha, object?[] Outro)> ComAsListas(List<object?[]> principal, List<object?[]> comparado)
+{
+    static bool MesmaChave(object?[] a, object?[] b) => object.Equals(a[0], b[0]) && object.Equals(a[1], b[1]);
+    object?[] zeros = [.. Enumerable.Repeat((object?)0m, (principal.Concat(comparado).FirstOrDefault()?.Length ?? 2) - 2)];
+    return
+    [
+        .. principal.Select(p => (p, comparado.Find(c => MesmaChave(c, p))?[2..] ?? zeros)),
+        .. comparado.Where(c => !principal.Exists(p => MesmaChave(c, p))).Select(c => ((object?[])[c[0], c[1], .. zeros], c[2..])),
+    ];
+}
+
 Console.WriteLine("A — o total somado linha a linha é o da lista inteira");
 {
     // A conta como era: cada coluna somada de uma vez, com todas as linhas na mão.
@@ -64,15 +84,6 @@ Console.WriteLine("A — o total somado linha a linha é o da lista inteira");
 Console.WriteLine("B — a comparação, com o outro período guardado compacto, é a da junção das duas listas");
 {
     List<Coluna> colunas = [codigo, nome, .. CatalogoDeColunas.Metricas.Take(3)];
-    static bool MesmaChave(object?[] a, object?[] b) => object.Equals(a[0], b[0]) && object.Equals(a[1], b[1]);
-    object?[] zeros = [0m, 0m, 0m];
-
-    // A junção como era, com os dois períodos inteiros na mão.
-    List<(object?[] Linha, object?[] Outro)> ComAsListas(List<object?[]> principal, List<object?[]> comparado) =>
-    [
-        .. principal.Select(p => (p, comparado.Find(c => MesmaChave(c, p))?[2..] ?? zeros)),
-        .. comparado.Where(c => !principal.Exists(p => MesmaChave(c, p))).Select(c => ((object?[])[c[0], c[1], .. zeros], c[2..])),
-    ];
     List<(object?[] Linha, string Outro)> Compacta(IEnumerable<object?[]> principal, IEnumerable<object?[]> comparado)
     {
         var guardado = new PeriodoComparado(colunas);
@@ -121,5 +132,246 @@ Console.WriteLine("B — a comparação, com o outro período guardado compacto,
         "e sem par");
 }
 
+// ── O serviço inteiro, com um banco de mentira ─────────────────────────────────────────────
+static ApuracaoRentabilidadeDto Pedido(bool comparar = false) => new(
+    ["7"], new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 30), "faturamento", [], "nao",
+    FCont: false, DeduzirDevolucao: true, Ckt: false, [], [1, 3, 5, 6, 8], ["cliente"], new Dictionary<string, string>(), 10,
+    Comparacao: comparar ? new PeriodoDto(new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31)) : null);
+
+static IAsyncEnumerable<PacoteDaApuracao> Apurar(
+    BancoFalso banco, LogFalso? log = null, bool comparar = false, bool juntos = false, int aguardeMs = 30_000, int limiteMs = 30_000, CancellationToken ct = default) =>
+    new RentabilidadeService(banco, new BaseFalsa(), new RelogioFalso(), log ?? new LogFalso(), new OpcoesDaRentabilidade { PeriodosEmParalelo = juntos })
+    {
+        Intervalo = TimeSpan.FromMilliseconds(aguardeMs), TempoLimite = TimeSpan.FromMilliseconds(limiteMs),
+    }.ApurarAsync(Pedido(comparar), new SessaoDaRentabilidade(9316, ["7"]), ct);
+
+static async Task<(List<PacoteDaApuracao> Pacotes, Exception? Erro)> Ler(IAsyncEnumerable<PacoteDaApuracao> fluxo, Func<PacoteDaApuracao, Task>? aoReceber = null)
+{
+    var pacotes = new List<PacoteDaApuracao>();
+    try
+    {
+        await foreach (var p in fluxo)
+        {
+            pacotes.Add(p);
+            if (aoReceber is not null) await aoReceber(p);
+        }
+        return (pacotes, null);
+    }
+    catch (Exception e) { return (pacotes, e); }
+}
+static string Tipos(List<PacoteDaApuracao> pacotes) => string.Join(",", pacotes.Select(p => p.Tipo));
+static string Blocos(List<PacoteDaApuracao> pacotes) => string.Join(",", pacotes.Select(p => p.Dados).OfType<LinhasDaApuracao>().Select(b => b.Linhas.Count));
+static string Mensagem(List<PacoteDaApuracao> pacotes) => (pacotes.LastOrDefault()?.Dados as FalhaDaApuracao)?.Mensagem ?? "";
+static string Texto(object? valor) => JsonSerializer.Serialize(valor);
+
+Console.WriteLine("C — os pacotes, e a ordem deles");
+{
+    foreach (var (quantas, blocos) in new[] { (0, ""), (1, "1"), (2_000, "2000"), (2_001, "2000,1"), (6_500, "2000,2000,2000,500") })
+    {
+        var banco = new BancoFalso { Novembro = (0, quantas) };
+        var (pacotes, erro) = await Ler(Apurar(banco));
+        var esperados = "inicio,cabecalho," + string.Concat(Enumerable.Repeat("linhas,", blocos.Split(',', StringSplitOptions.RemoveEmptyEntries).Length)) + "fim";
+        Afirmar(erro is null && Tipos(pacotes) == esperados && Blocos(pacotes) == blocos, $"{quantas} linhas: blocos [{blocos}]", Tipos(pacotes) + Mensagem(pacotes));
+        var r = ResultadoInteiro.De(pacotes);
+        Afirmar(r is not null && Texto(r.Linhas) == Texto(banco.Todas("11")) && Texto(r.Rodape) == Texto(RodapeDaRentabilidade.Calcular(banco.Colunas, banco.Todas("11"))),
+            "  as linhas do banco, na ordem dele, e o total delas");
+        Afirmar(pacotes[1].Dados is CabecalhoDaApuracao { PercentualDespesas: 33.516m, Total: null, Comparacao: null, Base.Id: "Epoca" } c
+            && c.Colunas.Select(x => x.Chave).SequenceEqual(banco.Colunas.Select(x => x.Chave)) && c.FiltroAplicado.Agrupamentos is ["cliente"], "  e o cabeçalho completo");
+    }
+
+    // A segunda linha só sai do banco depois de o cabeçalho chegar aqui: se ele esperasse o resultado, ninguém andaria.
+    var chegou = new TaskCompletionSource();
+    using var prazo = new CancellationTokenSource(5_000);
+    var (p2, e2) = await Ler(Apurar(new BancoFalso { Novembro = (0, 2), AntesDaLinha = (_, i, ct) => i == 1 ? chegou.Task.WaitAsync(ct) : Task.CompletedTask }, ct: prazo.Token),
+        p => { if (p.Tipo == "cabecalho") chegou.TrySetResult(); return Task.CompletedTask; });
+    Afirmar(e2 is null && Tipos(p2) == "inicio,cabecalho,linhas,fim", "o cabeçalho sai com a primeira linha, sem esperar as outras", Tipos(p2));
+}
+
+Console.WriteLine("D — os pacotes da comparação");
+foreach (var juntos in new[] { false, true })
+{
+    // 1.500 clientes em comum; 3.500 só em novembro, 1.500 só em outubro.
+    var banco = new BancoFalso { Novembro = (0, 5_000), Outubro = (3_500, 3_000) };
+    var (pacotes, _) = await Ler(Apurar(banco, comparar: true, juntos: juntos));
+    var (novembro, outubro) = (banco.Todas("11"), banco.Todas("10"));
+    var esperado = ComAsListas(novembro, outubro);
+    var r = ResultadoInteiro.De(pacotes);
+    var modo = juntos ? "os dois períodos juntos" : "um período depois do outro";
+    Afirmar(Blocos(pacotes) == "2000,2000,2000,500" && pacotes.Select(p => p.Dados).OfType<LinhasDaApuracao>().All(b => b.Comparado?.Count == b.Linhas.Count),
+        $"{modo}: 6.500 linhas em 4 blocos, cada linha com o seu par", Tipos(pacotes) + Mensagem(pacotes));
+    Afirmar(r is not null && Texto(r.Linhas) == Texto(esperado.Select(l => l.Linha)) && Texto(r.Comparacao!.Linhas) == Texto(esperado.Select(l => l.Outro)),
+        "  as linhas e os pares da junção das duas listas");
+    Afirmar(r is not null && Texto(r.Rodape) == Texto(RodapeDaRentabilidade.Calcular(banco.Colunas, novembro))
+        && Texto(r.Comparacao!.Rodape) == Texto(RodapeDaRentabilidade.Calcular(banco.Colunas, outubro)[2..]), "  e o total de cada período, de antes da junção");
+    Afirmar(r is { PercentualDespesas: 33.516m, Comparacao.PercentualDespesas: 31.2m }, "  e o %Despesas de cada um, no cabeçalho");
+}
+
+Console.WriteLine("E — parar no meio");
+{
+    static Func<string, int, CancellationToken, Task> Quebra(string periodo, int linha, int espera = 0) => async (p, i, ct) =>
+    {
+        if (p != periodo || i != linha) return;
+        await Task.Delay(espera, ct);
+        throw new InvalidOperationException($"ORA-01555 em {p}");
+    };
+
+    var (banco, log) = (new BancoFalso { Novembro = (0, 9_000), AntesDaLinha = Quebra("11", 3_000) }, new LogFalso());
+    var (pacotes, erro) = await Ler(Apurar(banco, log));
+    Afirmar(erro is null && Tipos(pacotes) == "inicio,cabecalho,linhas,falha" && Mensagem(pacotes) == "Não foi possível apurar. Tente de novo; se o erro continuar, avise o suporte.",
+        "o banco falha na linha 3.000: a falha vem depois do primeiro bloco", Tipos(pacotes));
+    Afirmar(log.Entradas is [{ Nivel: LogLevel.Error, Excecao.Message: "ORA-01555 em 11" }] && banco.Fechadas is ["11"], "  o detalhe no log, e a consulta fechada");
+
+    using var cts = new CancellationTokenSource();
+    (banco, log) = (new BancoFalso { Novembro = (0, 100_000) }, new LogFalso());
+    (pacotes, erro) = await Ler(Apurar(banco, log, ct: cts.Token), p => { if (p.Tipo == "linhas") cts.Cancel(); return Task.CompletedTask; });
+    Afirmar(erro is OperationCanceledException && !pacotes.Any(p => p.Tipo is "fim" or "falha"), "a pessoa cancela com linhas chegando: nem fim, nem falha", erro?.GetType().Name ?? Tipos(pacotes));
+    Afirmar(banco.Fechadas is ["11"] && banco.Lidas < 100_000 && log.Entradas.Count == 0, "  a consulta já está fechada quando o fluxo acaba, e nada no log", $"({banco.Lidas} linhas lidas)");
+
+    // Sem cancelar nada: é o que acontece quando o envio falha.
+    (banco, log) = (new BancoFalso { Novembro = (0, 100_000) }, new LogFalso());
+    var desistiu = Task.Run(async () => { await foreach (var p in Apurar(banco, log)) if (p.Tipo == "linhas") break; });
+    var acabou = await Task.WhenAny(desistiu, Task.Delay(5_000)) == desistiu;
+    Afirmar(acabou && banco.Fechadas is ["11"] && log.Entradas.Count == 0, "quem lê desiste: a leitura para e a consulta fecha", $"({banco.Lidas} linhas lidas)");
+
+    // Com os dois juntos, novembro abre e fica esperando outubro inteiro.
+    (banco, log) = (new BancoFalso { Novembro = (0, 5_000), Outubro = (0, 5_000), AntesDaLinha = Quebra("10", 100, espera: 100) }, new LogFalso());
+    (pacotes, _) = await Ler(Apurar(banco, log, comparar: true, juntos: true));
+    Afirmar(Tipos(pacotes) == "inicio,falha" && banco.Fechadas.Order().SequenceEqual(["10", "11"]) && banco.LidasDe("11") <= 1
+        && log.Entradas is [{ Excecao.Message: "ORA-01555 em 10" }], "outubro falha com novembro já aberto: as duas consultas fecham, e o erro é o de outubro", Tipos(pacotes));
+
+    var quebra = Quebra("11", 0, espera: 100);
+    (banco, log) = (new BancoFalso
+    {
+        Novembro = (0, 5_000), Outubro = (0, 5_000), AntesDaLinha = async (p, i, ct) => { if (p == "10") await Task.Delay(10, ct); await quebra(p, i, ct); },
+    }, new LogFalso());
+    (pacotes, _) = await Ler(Apurar(banco, log, comparar: true, juntos: true));
+    Afirmar(Tipos(pacotes) == "inicio,falha" && banco.Fechadas.Order().SequenceEqual(["10", "11"]) && banco.LidasDe("10") < 1_000
+        && log.Entradas is [{ Excecao.Message: "ORA-01555 em 11" }], "novembro falha com outubro no meio: outubro não vai até o fim", $"({banco.LidasDe("10")} linhas de outubro)");
+}
+
+Console.WriteLine("F — o ritmo");
+{
+    // Quem lê para no primeiro bloco: 1 bloco na mão, 4 na fila e 1 esperando vaga.
+    var banco = new BancoFalso { Novembro = (0, 50_000) };
+    var parada = 0;
+    var (pacotes, _) = await Ler(Apurar(banco), async p =>
+    {
+        if (p.Tipo != "linhas" || parada > 0) return;
+        for (var i = 0; i < 200 && banco.Lidas < 12_000; i++) await Task.Delay(10);
+        await Task.Delay(100);
+        parada = banco.Lidas;
+    });
+    Afirmar(parada == 12_000, "o envio atrasa: a leitura para em 6 blocos", $"({parada} linhas)");
+    Afirmar(ResultadoInteiro.De(pacotes)?.Linhas.Count == 50_000, "  e, quando ele volta, chega tudo");
+
+    (pacotes, _) = await Ler(Apurar(new BancoFalso { Novembro = (0, 2_001), AntesDaLinha = (_, i, ct) => i == 2_000 ? Task.Delay(500, ct) : Task.CompletedTask }, aguardeMs: 200));
+    Afirmar(Tipos(pacotes) == "inicio,cabecalho,linhas,aguarde,aguarde,linhas,fim", "o aguarde sai também entre dois blocos", Tipos(pacotes));
+
+    foreach (var (onde, linha, tipos) in new[] { ("antes da primeira linha", 0, "inicio,falha"), ("no meio das linhas", 3_000, "inicio,cabecalho,linhas,falha") })
+    {
+        var log = new LogFalso();
+        banco = new BancoFalso { Novembro = (0, 9_000), AntesDaLinha = (_, i, ct) => i == linha ? Task.Delay(Timeout.Infinite, ct) : Task.CompletedTask };
+        (pacotes, var erro) = await Ler(Apurar(banco, log, limiteMs: 300));
+        Afirmar(erro is null && Tipos(pacotes) == tipos && Mensagem(pacotes).Contains("tempo limite"), $"o tempo limite, {onde}: falha", Tipos(pacotes) + " " + Mensagem(pacotes));
+        Afirmar(log.Entradas is [{ Nivel: LogLevel.Warning }] && banco.Fechadas is ["11"], "  um aviso no log, e a consulta fechada");
+    }
+
+    // Quem envia fica preso além do tempo limite, com a fila cheia: a falha espera a vez dela.
+    var demorou = false;
+    (pacotes, _) = await Ler(Apurar(new BancoFalso { Novembro = (0, 100_000) }, limiteMs: 300), async p => { if (p.Tipo == "linhas" && !demorou) { demorou = true; await Task.Delay(600); } });
+    Afirmar(pacotes[^1].Tipo == "falha" && Mensagem(pacotes).Contains("tempo limite"), "e com o envio parado: a falha chega depois do que estava na fila", $"[{Blocos(pacotes)}]");
+}
+
+Console.WriteLine("G — o registro no log");
+{
+    var log = new LogFalso();
+    await Ler(Apurar(new BancoFalso { Novembro = (0, 2_500), AntesDaLinha = (_, i, ct) => i == 0 ? Task.Delay(1_100, ct) : Task.CompletedTask }, log));
+    Afirmar(log.Entradas is [{ Nivel: LogLevel.Information }] && System.Text.RegularExpressions.Regex.IsMatch(log.Entradas[0].Texto,
+        @"^Rentabilidade: 2500 linhas, a primeira em 1[.,]\d s e a última em 1[.,]\d s\. Base Epoca, matrícula 9316, .*período 2026-11-01 a 2026-11-30.*agrupamentos cliente\.$"),
+        "quantas linhas, e em quanto tempo a primeira e a última", log.Entradas.FirstOrDefault().Texto ?? "");
+}
+
 Console.WriteLine(falhas == 0 ? "\nrt37: tudo ok" : $"\nrt37: {falhas} falha(s)");
 return falhas == 0 ? 0 : 1;
+
+// ── Falsos ─────────────────────────────────────────────────────────────────────────────────
+
+/// <summary>
+/// Cada período tem os clientes de um código em diante. As linhas saem uma a uma, e ele anota quantas saíram e que consulta já fechou. O
+/// período de cada SQL é o mês da data de início que ele cita.
+/// </summary>
+sealed class BancoFalso : IRentabilidadeRepository
+{
+    public (int De, int Quantas) Novembro { get; init; }
+    public (int De, int Quantas) Outubro { get; init; }
+    /// <summary>O que acontece antes de cada linha sair: uma pausa, um erro. Recebe o período e a posição da linha.</summary>
+    public Func<string, int, CancellationToken, Task>? AntesDaLinha { get; init; }
+
+    private readonly int[] _lidas = new int[2];
+    private readonly List<string> _fechadas = [];
+    public IReadOnlyList<Coluna> Colunas { get; private set; } = [];
+    public int Lidas => LidasDe("11") + LidasDe("10");
+    public int LidasDe(string periodo) => Volatile.Read(ref _lidas[periodo == "11" ? 0 : 1]);
+    public IReadOnlyList<string> Fechadas { get { lock (_fechadas) return [.. _fechadas]; } }
+
+    public List<object?[]> Todas(string periodo)
+    {
+        var (de, quantas) = periodo == "11" ? Novembro : Outubro;
+        return [.. Enumerable.Range(de, quantas).Select(i => Linha(periodo, i))];
+    }
+
+    // O valor depende do período, da linha e da coluna: uma troca aparece.
+    private object?[] Linha(string periodo, int i) =>
+        [.. Colunas.Select((c, j) => c.Tipo != TipoDeColuna.Texto ? (object?)(i * 10m + j + (periodo == "11" ? 0m : 0.5m)) : j == 0 ? (decimal)i : $"CLIENTE {i}")];
+
+    private static string PeriodoDe(string sql) => sql.Contains("'01/11/2026'") ? "11" : "10";
+
+    public async IAsyncEnumerable<object?[]> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, [EnumeratorCancellation] CancellationToken ct)
+    {
+        Colunas = colunas;
+        var periodo = PeriodoDe(sql);
+        var (de, quantas) = periodo == "11" ? Novembro : Outubro;
+        try
+        {
+            for (var i = 0; i < quantas; i++)
+            {
+                ct.ThrowIfCancellationRequested();
+                if (AntesDaLinha is not null) await AntesDaLinha(periodo, i, ct);
+                Interlocked.Increment(ref _lidas[periodo == "11" ? 0 : 1]);
+                yield return Linha(periodo, de + i);
+            }
+        }
+        finally { lock (_fechadas) _fechadas.Add(periodo); }
+    }
+
+    public Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken ct) => Task.FromResult<decimal?>(PeriodoDe(sql) == "11" ? 33.516m : 31.2m);
+    public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct) =>
+        Task.FromResult<IReadOnlyList<AcessoRentabilidade>>([.. new[] { 10, 15, 17, 20, 21, 22, 48 }.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })]);
+    public Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken ct) => Task.FromResult<IReadOnlyList<string>>(["9999"]);
+    public Task<int?> ObterCodUsurAsync(int matricula, CancellationToken ct) => Task.FromResult<int?>(3381);
+    public Task<IReadOnlyList<string>> ObterFornecedoresExclusivosAsync(IReadOnlyList<string> filiais, CancellationToken ct) => throw new NotSupportedException();
+    public Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken ct) => throw new NotSupportedException();
+}
+
+sealed class BaseFalsa : IBaseAtual
+{
+    public BaseConfigurada Base { get; } = new("Epoca", "Época Distribuição", "",
+        new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] });
+}
+
+/// <summary>21/12/2026, 15h em Brasília.</summary>
+sealed class RelogioFalso : TimeProvider
+{
+    public override DateTimeOffset GetUtcNow() => new(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);
+}
+
+sealed class LogFalso : ILogger<RentabilidadeService>
+{
+    public List<(LogLevel Nivel, string Texto, Exception? Excecao)> Entradas { get; } = [];
+    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
+    public bool IsEnabled(LogLevel logLevel) => true;
+    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
+    {
+        lock (Entradas) Entradas.Add((logLevel, formatter(state, exception), exception));
+    }
+}
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt12_servico_em_fluxo.cs`:

```diff
@@ -12,6 +12,7 @@ using System.Data;
 using System.Data.Common;
 using System.Diagnostics.CodeAnalysis;
 using System.Reflection;
+using System.Runtime.CompilerServices;
 using System.Security.Claims;
 using System.Text.Json;
 using ApoioDaValidacao;
@@ -73,20 +74,20 @@ static async Task<(List<PacoteDaApuracao> Pacotes, Exception? Erro)> Coletar(
 }
 
 static string Tipos(List<PacoteDaApuracao> pacotes) => string.Join(",", pacotes.Select(p => p.Tipo));
-static ResultadoRentabilidadeDto? Resultado(List<PacoteDaApuracao> pacotes) =>
-    pacotes.LastOrDefault(p => p.Tipo == PacoteDaApuracao.TipoResultado)?.Dados as ResultadoRentabilidadeDto;
+const string Apurou = "inicio,cabecalho,linhas,fim";
+static ResultadoInteiro? Resultado(List<PacoteDaApuracao> pacotes) => ResultadoInteiro.De(pacotes);
 static string? Mensagem(List<PacoteDaApuracao> pacotes) =>
     (pacotes.LastOrDefault(p => p.Tipo == PacoteDaApuracao.TipoFalha)?.Dados as FalhaDaApuracao)?.Mensagem;
 
 // ── A. Batimento ───────────────────────────────────────────────────────────────────────────
-Console.WriteLine("A — batimento: inicio, 2 aguarde e resultado");
+Console.WriteLine("A — batimento: inicio, 2 aguarde e os pacotes do resultado");
 {
     // Escala 1:100 dos 37,5 s com batimento de 15 s: 150 ms de intervalo e 375 ms de apuração — longe das bordas de
     // 300 ms (o 2º aguarde) e 450 ms (o 3º), para o teste não depender do relógio da máquina.
     var (s, repo, _) = Montar(new RepositorioFalso { Atraso = TimeSpan.FromMilliseconds(375) });
     var (pacotes, erro) = await Coletar(s.ApurarAsync(Pedido(), sessao));
     Afirmar(erro is null, "o fluxo termina sem exceção", erro?.Message ?? "");
-    Afirmar(Tipos(pacotes) == "inicio,aguarde,aguarde,resultado", "inicio, aguarde, aguarde, resultado", Tipos(pacotes));
+    Afirmar(Tipos(pacotes) == "inicio,aguarde,aguarde,cabecalho,linhas,fim", "inicio, aguarde, aguarde e os três do resultado", Tipos(pacotes));
     var inicio = pacotes[0].Dados as InicioDaApuracao;
     Afirmar(inicio is { Base.Id: "Epoca" }, "o inicio traz a base da sessão");
     Afirmar(inicio?.Inicio == dezembro && inicio.Inicio.Offset == TimeSpan.FromHours(-3) && inicio.Inicio.Hour == 15,
@@ -113,7 +114,7 @@ Console.WriteLine("B — pedido inválido: falha com a razão, sem tocar no banc
         "leu os acessos, não rodou %Desp nem apuração", string.Join(",", repo2.Chamadas));
     var (s3, repo3, _) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(10, 15, 17, 21, 22, 48) });
     var (p3, _) = await Coletar(s3.ApurarAsync(semDeduzir, sessao));
-    Afirmar(Tipos(p3) == "inicio,resultado", "sem o acesso 20 o mesmo pedido apura (sem estoque não há conflito)", Tipos(p3));
+    Afirmar(Tipos(p3) == Apurou, "sem o acesso 20 o mesmo pedido apura (sem estoque não há conflito)", Tipos(p3));
     Afirmar(repo3.SqlDaApuracao?.Contains("pchistest") == false && repo3.SqlDaApuracao?.Contains(" pcest ") == false, "e sem bloco de estoque");
 }
 
@@ -166,7 +167,7 @@ Console.WriteLine("E — cancelamento no meio: o repositório recebe o token e o
     var observou = await Task.WhenAny(repo.Cancelou.Task, Task.Delay(2000)) == repo.Cancelou.Task;
     Afirmar(observou && repo.CancelamentoRecebido, "o ApurarAsync falso recebeu o cancelamento pelo token");
     Afirmar(erro is OperationCanceledException, "o enumerador termina com OperationCanceledException, como o lote da DRE", erro?.GetType().Name ?? "sem exceção");
-    Afirmar(!pacotes.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha), "sem resultado e sem falha", Tipos(pacotes));
+    Afirmar(!pacotes.Any(p => p.Tipo is PacoteDaApuracao.TipoFim or PacoteDaApuracao.TipoFalha), "sem resultado e sem falha", Tipos(pacotes));
 
     // O ODP.NET pode avisar o cancelamento com ORA-01013 em vez de OperationCanceledException: continua sendo cancelamento.
     var repo2 = new RepositorioFalso { EsperarCancelamento = true, ErroAoCancelar = () => new InvalidOperationException("ORA-01013: user requested cancel of current operation") };
@@ -174,7 +175,7 @@ Console.WriteLine("E — cancelamento no meio: o repositório recebe o token e o
     using var cts2 = new CancellationTokenSource();
     var (p2, e2) = await Coletar(s2.ApurarAsync(Pedido(), sessao, cts2.Token), p => { if (p.Tipo == PacoteDaApuracao.TipoAguarde) cts2.Cancel(); });
     await Task.WhenAny(repo2.Cancelou.Task, Task.Delay(2000));
-    Afirmar(e2 is OperationCanceledException && !p2.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha),
+    Afirmar(e2 is OperationCanceledException && !p2.Any(p => p.Tipo is PacoteDaApuracao.TipoFim or PacoteDaApuracao.TipoFalha),
         "ORA-01013 com o token cancelado também termina sem resultado nem falha", e2?.GetType().Name ?? "sem exceção");
     Afirmar(!log2.Entradas.Any(e => e.Nivel >= LogLevel.Error), "e não vira erro no log");
 
@@ -183,7 +184,7 @@ Console.WriteLine("E — cancelamento no meio: o repositório recebe o token e o
     using var cts3 = new CancellationTokenSource();
     cts3.Cancel();
     var (p3, e3) = await Coletar(s3.ApurarAsync(Pedido(), sessao, cts3.Token));
-    Afirmar(e3 is OperationCanceledException && !p3.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha),
+    Afirmar(e3 is OperationCanceledException && !p3.Any(p => p.Tipo is PacoteDaApuracao.TipoFim or PacoteDaApuracao.TipoFalha),
         "token já cancelado: sem resultado nem falha", Tipos(p3));
     Afirmar(!repo3.Chamadas.Contains("apurar"), "e sem apuração");
 }
@@ -250,7 +251,7 @@ Console.WriteLine("G — sem o acesso 15 o resultado não leva custo (Foco da re
     };
     using (var leitor = tabela.CreateDataReader())
     {
-        var linhas = await RentabilidadeRepository.LerLinhasAsync(leitor, pedidas, CancellationToken.None);
+        var linhas = await RentabilidadeRepository.LerLinhasAsync(leitor, pedidas, CancellationToken.None).ToListAsync();
         var l0 = linhas[0];
         Afirmar(linhas.Count == 2 && l0.Length == pedidas.Count, "duas linhas, uma célula por coluna pedida");
         Afirmar(l0[0] is 6890m && l0[1] is "WAGNER" && l0[3] is 5341475.53m && l0[4] is 1.5m && l0[5] is 25m, "valores por nome (Perc_Desc ↔ PERC_DESC), número como decimal",
@@ -269,7 +270,7 @@ Console.WriteLine("G — sem o acesso 15 o resultado não leva custo (Foco da re
     using (var leitor = tabela.CreateDataReader())
     {
         Exception? faltou = null;
-        try { await RentabilidadeRepository.LerLinhasAsync(leitor, [.. pedidas, CatalogoDeColunas.Metricas.Single(c => c.Chave == "QDE")], CancellationToken.None); }
+        try { await RentabilidadeRepository.LerLinhasAsync(leitor, [.. pedidas, CatalogoDeColunas.Metricas.Single(c => c.Chave == "QDE")], CancellationToken.None).ToListAsync(); }
         catch (Exception e) { faltou = e; }
         Afirmar(faltou is InvalidOperationException && faltou.Message.Contains("QDE"), "coluna que o SQL não projeta: erro que diz qual", faltou?.Message ?? "");
     }
@@ -281,7 +282,7 @@ Console.WriteLine("H — o Exclusivo lê a tab_ger_fornec_exclusivo e vira o fil
     var exclusivo = Pedido("fornecprinc") with { FornecedorExclusivo = true, Filiais = ["7", "12"] };
     var (s, repo, _) = Montar(new RepositorioFalso { Exclusivos = ["12", "34", "12"] });
     var (pacotes, _) = await Coletar(s.ApurarAsync(exclusivo, sessao));
-    Afirmar(Tipos(pacotes) == "inicio,resultado", "apura", Tipos(pacotes));
+    Afirmar(Tipos(pacotes) == Apurou, "apura", Tipos(pacotes));
     Afirmar(repo.FiliaisDoExclusivo is ["7", "12"], "a consulta recebe as filiais do pedido");
     Afirmar(repo.SqlDaApuracao?.Contains("FORN.codfornecprinc IN (12,34)") == true, "FORN.codfornecprinc IN (12,34) no SQL");
     var r = Resultado(pacotes)!;
@@ -353,7 +354,7 @@ Console.WriteLine("J — com todos os acessos, o SQL que chega ao repositório 
 }
 
 // ── K. Rodapé, resultado e JSON ────────────────────────────────────────────────────────────
-Console.WriteLine("K — rodapé, filtroAplicado e o pacote em JSON");
+Console.WriteLine("K — rodapé, filtroAplicado e os pacotes em JSON");
 {
     var (s, _, _) = Montar();
     var pedido = Pedido("rca") with { Filtros = new Dictionary<string, string> { ["produto"] = "20180, 20180,, 57152", ["icms"] = "12,5; 7" } };
@@ -368,12 +369,16 @@ Console.WriteLine("K — rodapé, filtroAplicado e o pacote em JSON");
         && r.FiltroAplicado.Agrupamentos.SequenceEqual(["rca"]), "filtroAplicado é o pedido normalizado");
     Afirmar(r.Base.Id == "Epoca", "resultado com a base");
 
-    var json = JsonSerializer.Serialize(pacotes.Last(), new JsonSerializerOptions(JsonSerializerDefaults.Web));
-    Afirmar(json.StartsWith("{\"tipo\":\"resultado\",\"dados\":{\"colunas\":[{\"chave\":\"CODRCA\",\"rotulo\":\"C\\u00F3d.\",\"tipo\":\"texto\",\"casas\":0}", StringComparison.Ordinal),
-        "JSON: {tipo, dados: {colunas: [{chave, rotulo, tipo, casas}]…}}", json[..Math.Min(json.Length, 140)]);
-    Afirmar(json.Contains("\"linhas\":[[\"X\",\"X\",10,") && json.Contains("\"estoqueApuradoEm\":null") && json.Contains("\"percentualDespesas\":33.516"),
-        "linhas como arrays alinhados, números como número");
-    var aguarde = JsonSerializer.Serialize(PacoteDaApuracao.Aguarde(15), new JsonSerializerOptions(JsonSerializerDefaults.Web));
+    var web = new JsonSerializerOptions(JsonSerializerDefaults.Web);
+    var (cabecalho, linhas, fim) = (JsonSerializer.Serialize(pacotes[1], web), JsonSerializer.Serialize(pacotes[2], web), JsonSerializer.Serialize(pacotes[3], web));
+    Afirmar(cabecalho.StartsWith("{\"tipo\":\"cabecalho\",\"dados\":{\"colunas\":[{\"chave\":\"CODRCA\",\"rotulo\":\"C\\u00F3d.\",\"tipo\":\"texto\",\"casas\":0}", StringComparison.Ordinal)
+        && cabecalho.Contains("],\"percentualDespesas\":33.516,\"estoqueApuradoEm\":null,\"filtroAplicado\":{") && cabecalho.EndsWith("\"total\":null,\"comparacao\":null}}", StringComparison.Ordinal),
+        "cabecalho: {tipo, dados: {colunas: [{chave, rotulo, tipo, casas}]…}}", cabecalho[..Math.Min(cabecalho.Length, 140)]);
+    Afirmar(linhas.StartsWith("{\"tipo\":\"linhas\",\"dados\":{\"linhas\":[[\"X\",\"X\",10,", StringComparison.Ordinal) && linhas.EndsWith("]],\"comparado\":null}}", StringComparison.Ordinal),
+        "linhas: arrays alinhados, números como número", linhas[..Math.Min(linhas.Length, 80)]);
+    Afirmar(fim.StartsWith("{\"tipo\":\"fim\",\"dados\":{\"quantidade\":2,\"rodape\":[null,null,30,", StringComparison.Ordinal) && fim.EndsWith("],\"rodapeDoComparado\":null}}", StringComparison.Ordinal),
+        "fim: a quantidade e o rodapé", fim[..Math.Min(fim.Length, 80)]);
+    var aguarde = JsonSerializer.Serialize(PacoteDaApuracao.Aguarde(15), web);
     Afirmar(aguarde == "{\"tipo\":\"aguarde\",\"dados\":{\"segundos\":15}}", "aguarde em JSON", aguarde);
 }
 
@@ -394,7 +399,7 @@ Console.WriteLine("L — os acessos vêm do banco a cada apuração (PCCONTROI,
         && a2.FornecedoresLiberados.SequenceEqual(["197", "198"]) && a2.SupervisoresLiberados.SequenceEqual(["5"]), "sem 10/21/22, PCLIB 3 e 7 lidos; sem PCEMPR, codusur 0");
     var (p2, _) = await Coletar(s2.ApurarAsync(Pedido(), sessao));
     var sql = repo2.SqlDaApuracao ?? "";
-    Afirmar(Tipos(p2) == "inicio,resultado" && sql.Contains("PROD.codfornec IN (197,198)") && sql.Contains("COMPR.matricula = 144") && sql.Contains("NFS.CODUSUR = 0"),
+    Afirmar(Tipos(p2) == Apurou && sql.Contains("PROD.codfornec IN (197,198)") && sql.Contains("COMPR.matricula = 144") && sql.Contains("NFS.CODUSUR = 0"),
         "o SQL leva as restrições: fornecedores do PCLIB 3, a matrícula e o codusur", Tipos(p2));
 
     var (s3, _, log3) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(15, 17, 20, 21, 22, 48), PcLib3 = ["197", "1A"] });
@@ -533,57 +538,11 @@ Console.WriteLine("O — ORA-01013 que ninguém pediu é tempo limite, em série
         var (sc, _, logc) = Montar(new RepositorioFalso { DriverDaApuracao = Driver(AteCancelar) }, intervaloMs: 50, paralelo: paralelo);
         using var cts = new CancellationTokenSource();
         var (pc, ec) = await Coletar(sc.ApurarAsync(Pedido(), sessao, cts.Token), p => { if (p.Tipo == PacoteDaApuracao.TipoAguarde) cts.Cancel(); });
-        Afirmar(ec is OperationCanceledException && !pc.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha) && logc.Entradas.Count == 0,
+        Afirmar(ec is OperationCanceledException && !pc.Any(p => p.Tipo is PacoteDaApuracao.TipoFim or PacoteDaApuracao.TipoFalha) && logc.Entradas.Count == 0,
             $"{modo}, 1013 com o token da pessoa cancelado: cancelamento, sem falha e sem log", ec?.GetType().Name ?? Tipos(pc));
     }
 }
 
-// ── P. Limite de linhas ────────────────────────────────────────────────────────────────────
-Console.WriteLine("P — o limite de linhas: para de ler, cancela o comando e diz o que fazer");
-{
-    var tabela = new DataTable();
-    tabela.Columns.Add("CODRCA", typeof(decimal));
-    for (var i = 1; i <= 5; i++) tabela.Rows.Add((decimal)i);
-    List<Coluna> coluna = [new("CODRCA", "CODRCA", TipoDeColuna.Texto, 0, null)];
-
-    async Task<(int Linhas, Exception? Erro, int Cancelamentos, bool Sobrou)> Ler(int limite)
-    {
-        var cancelamentos = 0;
-        using var leitor = tabela.CreateDataReader();
-        try
-        {
-            var linhas = await RentabilidadeRepository.LerLinhasAsync(leitor, coluna, CancellationToken.None, limite, () => cancelamentos++);
-            return (linhas.Count, null, cancelamentos, leitor.Read());
-        }
-        catch (Exception e) { return (0, e, cancelamentos, leitor.Read()); }
-    }
-    var exato = await Ler(5);
-    Afirmar(exato is { Linhas: 5, Erro: null, Cancelamentos: 0 }, "exatamente o limite: passa inteiro");
-    var passou = await Ler(3);
-    Afirmar(passou.Erro is LimiteDeLinhasException { Limite: 3 }, "uma a mais: LimiteDeLinhasException com o limite", passou.Erro?.GetType().Name ?? $"{passou.Linhas} linhas");
-    Afirmar(passou is { Cancelamentos: 1, Sobrou: true }, "o comando é cancelado, e o que faltava nem é lido");
-    Afirmar(await Ler(0) is { Linhas: 5, Erro: null }, "0 desliga o limite");
-
-    foreach (var paralelo in new[] { false, true })
-    {
-        var (s, _, log) = Montar(new RepositorioFalso { ErroNaApuracao = () => new LimiteDeLinhasException(100_000) }, paralelo: paralelo);
-        var (p, e) = await Coletar(s.ApurarAsync(Pedido("nf"), sessao));
-        var m = Mensagem(p) ?? "";
-        Afirmar(e is null && Tipos(p) == "inicio,falha" && m.Contains("100.000 linhas") && m.Contains("menos campos") && m.Contains("período") && m.Contains("filiais"),
-            $"{(paralelo ? "em paralelo" : "em série")}: falha com o número e o que fazer", m);
-        Afirmar(log.Entradas is [{ Nivel: LogLevel.Warning }], "um aviso no log, não um erro");
-    }
-
-    Afirmar(new OpcoesDaRentabilidade().LimiteDeLinhas == 100_000, "o padrão do C# é 100.000");
-    static Exception? Validar(int limite)
-    {
-        try { new OpcoesDaRentabilidade { LimiteDeLinhas = limite }.Validar(); return null; } catch (Exception e) { return e; }
-    }
-    Afirmar(Validar(0) is null && Validar(100_000) is null, "0 e positivo: válidos");
-    Afirmar(Validar(-1) is InvalidOperationException negativo && negativo.Message.Contains("Rentabilidade:LimiteDeLinhas") && negativo.Message.Contains("Rentabilidade__LimiteDeLinhas"),
-        "negativo: recusado, dizendo a chave e a variável", Validar(-1)?.Message ?? "passou");
-}
-
 Console.WriteLine(falhas == 0 ? "rt12: tudo ok" : $"rt12: {falhas} falha(s)");
 return falhas == 0 ? 0 : 1;
 
@@ -667,12 +626,16 @@ sealed class RepositorioFalso : IRentabilidadeRepository
         return Task.FromResult(Percentual);
     }
 
-    public async Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct)
+    public async IAsyncEnumerable<object?[]> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, [EnumeratorCancellation] CancellationToken ct)
     {
         Chamadas.Add("apurar");
         SqlDaApuracao = sql;
         ColunasRecebidas = colunas;
-        if (DriverDaApuracao is not null) return await DriverDaApuracao.ApurarAsync(sql, colunas, ct);
+        if (DriverDaApuracao is not null)
+        {
+            await foreach (var linha in DriverDaApuracao.ApurarAsync(sql, colunas, ct)) yield return linha;
+            yield break;
+        }
         if (EsperarCancelamento)
         {
             try { await Task.Delay(Timeout.Infinite, ct); }
@@ -687,7 +650,7 @@ sealed class RepositorioFalso : IRentabilidadeRepository
         if (Atraso > TimeSpan.Zero) await Task.Delay(Atraso, ct);
         if (ErroNaApuracao is not null) throw ErroNaApuracao();
         // Duas linhas: texto nas colunas de agrupamento, 10 e 20 nas de número.
-        return [.. new[] { 10m, 20m }.Select(n => colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)"X" : n).ToArray())];
+        foreach (var n in new[] { 10m, 20m }) yield return [.. colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)"X" : n)];
     }
 
     public Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken ct)
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt16_ganhos_sem_mudar_numero.cs`:

```diff
@@ -7,6 +7,7 @@
 // Lê o referencia-oficial/R55/export.tsv (NÃO versionado; gerado pelo rt00): o %LB−%DE que a 9815 calculou, linha a linha.
 using System.Diagnostics;
 using System.Globalization;
+using System.Runtime.CompilerServices;
 using System.Text.RegularExpressions;
 using ApoioDaValidacao;
 using Epoca.Kpi.Api.Application.Common.Bases;
@@ -45,18 +46,18 @@ var r01 = PedidoRentabilidade.De(cenarios["R01"]).Valor!;
     return (servico, repo, log);
 }
 
-async Task<PacoteDaApuracao> Apurar(RentabilidadeService s, ApuracaoRentabilidadeDto dto)
+async Task<List<PacoteDaApuracao>> Apurar(RentabilidadeService s, ApuracaoRentabilidadeDto dto)
 {
-    PacoteDaApuracao? ultimo = null;
-    await foreach (var p in s.ApurarAsync(dto, sessao)) ultimo = p;
-    return ultimo!;
+    var pacotes = new List<PacoteDaApuracao>();
+    await foreach (var p in s.ApurarAsync(dto, sessao)) pacotes.Add(p);
+    return pacotes;
 }
 
-static ResultadoRentabilidadeDto? Resultado(PacoteDaApuracao p) => p.Dados as ResultadoRentabilidadeDto;
-static string Mensagem(PacoteDaApuracao p) => (p.Dados as FalhaDaApuracao)?.Mensagem ?? "";
-static int Coluna(ResultadoRentabilidadeDto r, string chave) => r.Colunas.ToList().FindIndex(c => c.Chave == chave);
+static ResultadoInteiro? Resultado(List<PacoteDaApuracao> pacotes) => ResultadoInteiro.De(pacotes);
+static string Mensagem(List<PacoteDaApuracao> pacotes) => (pacotes[^1].Dados as FalhaDaApuracao)?.Mensagem ?? "";
+static int Coluna(ResultadoInteiro r, string chave) => r.Colunas.ToList().FindIndex(c => c.Chave == chave);
 // Célula a célula, fora o LB_DE (que no sequencial vem do banco). Cada coluna do falso tem um valor próprio, então uma troca aparece.
-static bool MesmasCelulas(ResultadoRentabilidadeDto a, ResultadoRentabilidadeDto b)
+static bool MesmasCelulas(ResultadoInteiro a, ResultadoInteiro b)
 {
     var de = Coluna(a, "LB_DE");
     return a.Linhas.Count == b.Linhas.Count
@@ -122,7 +123,7 @@ Console.WriteLine("C — o hint no ramo de faturamento, com o limiar de meses da
     {
         var (s, repo, _) = Montar(limiar: limiar, grau: grau);
         var p = await Apurar(s, dto);
-        if (p.Tipo != PacoteDaApuracao.TipoResultado) Afirmar(false, "apurou", Mensagem(p));
+        if (Resultado(p) is null) Afirmar(false, "apurou", Mensagem(p));
         return repo.SqlDaApuracao;
     }
 
@@ -150,7 +151,7 @@ Console.WriteLine("C — o hint no ramo de faturamento, com o limiar de meses da
     {
         var (s, repo, _) = Montar(limiar: 1);
         var p = await Apurar(s, dto);
-        if (p.Tipo != PacoteDaApuracao.TipoResultado) { comProblema.Add($"{chave}: {Mensagem(p)}"); continue; }
+        if (Resultado(p) is null) { comProblema.Add($"{chave}: {Mensagem(p)}"); continue; }
         conferidos++;
         var sql = repo.SqlDaApuracao!;
         var from = Regex.Match(sql, @"\bFROM\s+(PCNFSAID\s.*?)\bWHERE\b", RegexOptions.Singleline | RegexOptions.IgnoreCase);
@@ -193,7 +194,7 @@ Console.WriteLine("D — PercentualEmParalelo: as duas ao mesmo tempo, o %LB−%
     var relogio = Stopwatch.StartNew();
     var p = await Apurar(s, dto);
     relogio.Stop();
-    Afirmar(p.Tipo == PacoteDaApuracao.TipoResultado, "resultado", Mensagem(p));
+    Afirmar(Resultado(p) is not null, "resultado", Mensagem(p));
     // Quem prova a simultaneidade é a ordem dos eventos, abaixo; o tempo é só uma rede, com folga para uma máquina carregada.
     Afirmar(relogio.ElapsedMilliseconds < 1900, "1 s + 1 s em menos de 1,9 s", $"({relogio.ElapsedMilliseconds} ms)");
     Afirmar(repo.Eventos.Take(2).All(e => e.StartsWith("inicio", StringComparison.Ordinal)), "as duas começam antes de qualquer uma terminar",
@@ -266,8 +267,8 @@ Console.WriteLine("E — a falha de uma cancela a outra, e a mensagem é a da fa
             var (s, _, log) = Montar(repo, paralelo: true);
             var apuracao = Apurar(s, cenarios["R01"]);
             var terminou = await Task.WhenAny(apuracao, Task.Delay(5000)) == apuracao;
-            var p = terminou ? await apuracao : PacoteDaApuracao.Falha("(não terminou)");
-            Afirmar(p.Tipo == PacoteDaApuracao.TipoFalha && Mensagem(p).Contains(trecho), $"{qualFalha} falha ({nome}): a mensagem dela", Mensagem(p));
+            var p = terminou ? await apuracao : [PacoteDaApuracao.Falha("(não terminou)")];
+            Afirmar(p[^1].Tipo == PacoteDaApuracao.TipoFalha && Mensagem(p).Contains(trecho), $"{qualFalha} falha ({nome}): a mensagem dela", Mensagem(p));
             Afirmar(repo.Eventos.Contains($"cancelado {outra}") && repo.Eventos.Contains($"fim {outra}"),
                 $"{qualFalha} falha ({nome}): a outra foi cancelada e já terminou", string.Join(" | ", repo.Eventos));
             Afirmar(log.Entradas.Count == 1 && !log.Entradas.Any(e => (e.Texto + e.Excecao).Contains("ORA-01013")),
@@ -294,7 +295,7 @@ Console.WriteLine("F — cancelar cancela as duas");
     catch (Exception e) { erro = e; }
     for (var i = 0; i < 100 && repo.Eventos.Count(e => e.StartsWith("fim", StringComparison.Ordinal)) < 2; i++) await Task.Delay(20);
     Afirmar(repo.Eventos.Contains("cancelado percentual") && repo.Eventos.Contains("cancelado apurar"), "as duas canceladas", string.Join(" | ", repo.Eventos));
-    Afirmar(erro is OperationCanceledException && !pacotes.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha),
+    Afirmar(erro is OperationCanceledException && !pacotes.Any(p => p.Tipo is PacoteDaApuracao.TipoFim or PacoteDaApuracao.TipoFalha),
         "OperationCanceledException, sem resultado nem falha", erro?.GetType().Name ?? "sem exceção");
     Afirmar(log.Entradas.Count == 0, "e nada no log");
 }
@@ -305,7 +306,6 @@ Console.WriteLine("G — a seção Rentabilidade do appsettings chega ao serviç
     var arquivo = new ConfigurationBuilder().AddJsonFile(Path.GetFullPath("api-new-kpi/appsettings.json")).Build();
     var secao = arquivo.GetSection("Rentabilidade");
     Afirmar(secao["PercentualEmParalelo"] == "True" && secao["MesesParaParalelizar"] == "3", "o appsettings.json liga o %Desp em paralelo e o hint a partir de 3 meses");
-    Afirmar(secao["LimiteDeLinhas"] == "100000", "e traz o limite de 100.000 linhas");
 
     async Task<string> SqlPelaDi(params (string Chave, string Valor)[] valores)
     {
@@ -330,19 +330,8 @@ Console.WriteLine("G — a seção Rentabilidade do appsettings chega ao serviç
     var ligado = await SqlPelaDi(("Rentabilidade:PercentualEmParalelo", "true"), ("Rentabilidade:MesesParaParalelizar", "2"), ("Oracle:GrauDeParalelismo", "4"));
     Afirmar(Hints(ligado) == 1 && !ligado.Contains("LB_DE"), "com a seção, o serviço da DI liga as duas coisas");
 
-    static OpcoesDaRentabilidade? OpcoesDoModulo(string? limite)
-    {
-        var config = new ConfigurationBuilder().AddInMemoryCollection(
-            limite is null ? [] : new Dictionary<string, string?> { ["Rentabilidade:LimiteDeLinhas"] = limite }).Build();
-        var services = new ServiceCollection();
-        new RentabilidadeModule().Instalar(services, config);
-        return services.Single(d => d.ServiceType == typeof(OpcoesDaRentabilidade)).ImplementationInstance as OpcoesDaRentabilidade;
-    }
-    Afirmar(OpcoesDoModulo(null)?.LimiteDeLinhas == 100_000 && OpcoesDoModulo("0")?.LimiteDeLinhas == 0 && OpcoesDoModulo("500")?.LimiteDeLinhas == 500,
-        "LimiteDeLinhas: 100.000 sem a chave; 0 e 500 como estão na configuração");
-    Exception? naSubida = null;
-    try { OpcoesDoModulo("-1"); } catch (Exception e) { naSubida = e; }
-    Afirmar(naSubida is InvalidOperationException && naSubida.Message.Contains("LimiteDeLinhas"), "negativo: a API não sobe", naSubida?.Message ?? "subiu");
+    var antiga = await SqlPelaDi(("Rentabilidade:LimiteDeLinhas", "-1"), ("Oracle:GrauDeParalelismo", "4"));
+    Afirmar(antiga == desligado, "o limite de linhas que sobrou numa configuração antiga não faz nada");
 }
 
 Console.WriteLine(falhas == 0 ? "\nrt16: tudo ok" : $"\nrt16: {falhas} falha(s)");
@@ -395,18 +384,19 @@ sealed class RepositorioFalso : IRentabilidadeRepository
         return Percentual;
     }
 
-    public async Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct)
+    public async IAsyncEnumerable<object?[]> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, [EnumeratorCancellation] CancellationToken ct)
     {
         SqlDaApuracao = sql;
         ColunasRecebidas = colunas;
         await Rodar("apurar", AtrasoDaApuracao, ErroNaApuracao, ct);
         // Duas linhas, a segunda com receita líquida negativa. Cada coluna tem um valor próprio, derivado da chave.
-        return LinhasLidas = [.. new[] { 100m, -5m }.Select((rl, linha) => colunas.Select(c => c.Chave switch
+        LinhasLidas = [.. new[] { 100m, -5m }.Select((rl, linha) => colunas.Select(c => c.Chave switch
         {
             "RECEITA_LIQUIDA" => (object?)rl,
             "PERC_LB" => 40m + linha,
             _ => c.Tipo == TipoDeColuna.Texto ? $"{c.Chave} {linha}" : ValorDe(c.Chave) + linha,
         }).ToArray())];
+        foreach (var linha in LinhasLidas) yield return linha;
     }
 
     public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct) =>
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt25_comparativo.cs`:

```diff
@@ -3,6 +3,7 @@
 #:property PublishAot=false
 // rt25 — o comparativo de períodos na API (ESPECIFICACAO_COMPARATIVO §4 e §7). Sem banco: o repositório é falso, sabe de qual período é
 // cada SQL pela data de início e anota o que recebeu. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt25/".
+using System.Runtime.CompilerServices;
 using System.Text.Json;
 using ApoioDaValidacao;
 using Epoca.Kpi.Api.Application.Common.Bases;
@@ -28,26 +29,23 @@ static ApuracaoRentabilidadeDto Pedido(PeriodoDto? comparacao, params string[] a
     agrupamentos.Length == 0 ? ["rca"] : agrupamentos, new Dictionary<string, string>(), 10, Comparacao: comparacao);
 
 (RentabilidadeService Servico, RepositorioFalso Repo, LogFalso Log) Montar(
-    RepositorioFalso? repo = null, bool percentualJunto = false, bool periodosJuntos = false, int limite = 100_000, int meses = 0)
+    RepositorioFalso? repo = null, bool percentualJunto = false, bool periodosJuntos = false, int meses = 0)
 {
     repo ??= new RepositorioFalso();
     var log = new LogFalso();
     return (new RentabilidadeService(repo, new BaseFalsa(), new RelogioFalso(), log,
-        new OpcoesDaRentabilidade
-        {
-            PercentualEmParalelo = percentualJunto, PeriodosEmParalelo = periodosJuntos, LimiteDeLinhas = limite, MesesParaParalelizar = meses,
-        },
+        new OpcoesDaRentabilidade { PercentualEmParalelo = percentualJunto, PeriodosEmParalelo = periodosJuntos, MesesParaParalelizar = meses },
         new OpcoesDeParalelismo { GrauDeParalelismo = 4 }) { Intervalo = TimeSpan.FromSeconds(30) }, repo, log);
 }
 
-async Task<PacoteDaApuracao> Apurar(RentabilidadeService s, ApuracaoRentabilidadeDto dto, CancellationToken ct = default)
+async Task<List<PacoteDaApuracao>> Apurar(RentabilidadeService s, ApuracaoRentabilidadeDto dto, CancellationToken ct = default)
 {
-    PacoteDaApuracao? ultimo = null;
-    await foreach (var p in s.ApurarAsync(dto, sessao, ct)) ultimo = p;
-    return ultimo!;
+    var pacotes = new List<PacoteDaApuracao>();
+    await foreach (var p in s.ApurarAsync(dto, sessao, ct)) pacotes.Add(p);
+    return pacotes;
 }
-static ResultadoRentabilidadeDto Resultado(PacoteDaApuracao p) => (ResultadoRentabilidadeDto)p.Dados!;
-static string Mensagem(PacoteDaApuracao p) => (p.Dados as FalhaDaApuracao)?.Mensagem ?? "";
+static ResultadoInteiro Resultado(List<PacoteDaApuracao> pacotes) => ResultadoInteiro.De(pacotes)!;
+static string Mensagem(List<PacoteDaApuracao> pacotes) => (pacotes[^1].Dados as FalhaDaApuracao)?.Mensagem ?? "";
 static bool MesmasLinhas(IEnumerable<object?[]> a, IEnumerable<object?[]> b) =>
     a.Select(l => string.Join("|", l.Select(v => v ?? "null"))).SequenceEqual(b.Select(l => string.Join("|", l.Select(v => v ?? "null"))));
 
@@ -95,7 +93,8 @@ foreach (var (percentualJunto, meses) in new[] { (false, 0), (true, 1) })
         var c = Resultado(await Apurar(s, dto with { Comparacao = outro }));
         conferidos++;
         if (p2.EstoqueApuradoEm is not null) comEstoque++;
-        if (!r.Sqls.SequenceEqual([.. r1.Sqls, .. r2.Sqls]) || c.EstoqueApuradoEm != p1.EstoqueApuradoEm || c.Comparacao!.EstoqueApuradoEm != p2.EstoqueApuradoEm)
+        if (!r.Sqls.SequenceEqual([.. r2.Sqls, .. r1.Sqls]) // o comparado é lido primeiro
+            || c.EstoqueApuradoEm != p1.EstoqueApuradoEm || c.Comparacao!.EstoqueApuradoEm != p2.EstoqueApuradoEm)
             errados.Add(nome);
     }
     Afirmar(errados.Count == 0 && conferidos > 40 && comEstoque > 5,
@@ -110,7 +109,16 @@ Console.WriteLine("C — a junção das linhas");
     Coluna[] colunas = [Texto("COD"), Texto("NOME"), Valor("RB"), Valor("RL")];
     object?[][] principal = [[1m, "ANA", 10m, 9m], [2m, "BIA ", 20m, 18m], [null, null, 5m, 4m], [4m, "SÓ AQUI", 1m, null]];
     object?[][] comparado = [[7m, "SÓ LÁ", 70m, 60m], [2m, "BIA", 99m, 98m], [null, null, 50m, 40m], [1.00m, "ANA", 11m, 8m], [2m, "BIA ", 21m, 17m]];
-    var j = JuncaoDosPeriodos.Juntar(colunas, principal, comparado, 0);
+    // Como o serviço faz: o comparado inteiro, cada linha do principal com o seu par, e no fim as que só o comparado tem.
+    (List<object?[]> Principal, List<object?[]> Comparado) Juntar(object?[][] doPrincipal, object?[][] doComparado)
+    {
+        var guardado = new PeriodoComparado(colunas);
+        foreach (var linha in doComparado) guardado.Guardar(linha);
+        List<(object?[] Linha, LinhaPronta Par)> juntas = [.. doPrincipal.Select(l => (l, guardado.ParDe(l)))];
+        juntas.AddRange(guardado.SoDoComparado());
+        return ([.. juntas.Select(l => l.Linha)], [.. juntas.Select(l => ResultadoInteiro.Celulas(l.Par))]);
+    }
+    var j = Juntar(principal, comparado);
     Afirmar(MesmasLinhas(j.Principal.Take(4), principal), "as linhas do principal vêm primeiro, na ordem dele e sem mudança");
     Afirmar(MesmasLinhas(j.Principal.Skip(4), [[7m, "SÓ LÁ", 0m, 0m], [2m, "BIA", 0m, 0m]]), "as que só o comparado tem vêm depois, na ordem dele, com zero",
         string.Join(" / ", j.Principal.Skip(4).Select(l => string.Join("|", l))));
@@ -119,23 +127,19 @@ Console.WriteLine("C — a junção das linhas");
     Afirmar(j.Principal[1][1] is "BIA " && j.Principal[5][1] is "BIA", "\"BIA \" e \"BIA\" são linhas diferentes: a chave não é aparada");
     Afirmar(j.Principal[3][3] is null, "métrica nula do principal continua nula");
 
-    var vazia = JuncaoDosPeriodos.Juntar(colunas, [], comparado, 0);
+    var vazia = Juntar([], comparado);
     Afirmar(vazia.Principal.Count == 5 && vazia.Principal.All(l => l[2] is 0m && l[3] is 0m), "principal sem linha nenhuma: saem as do comparado, com zero");
-    var semPar = JuncaoDosPeriodos.Juntar(colunas, principal, [], 0);
+    var semPar = Juntar(principal, []);
     Afirmar(semPar.Comparado.Count == 4 && semPar.Comparado.All(l => l is [0m, 0m]), "comparado sem linha nenhuma: zeros");
-    Afirmar(JuncaoDosPeriodos.Juntar(colunas, [], [], 0) is { Principal.Count: 0, Comparado.Count: 0 }, "os dois vazios: nada");
+    Afirmar(Juntar([], []) is { Principal.Count: 0, Comparado.Count: 0 }, "os dois vazios: nada");
 
     foreach (var (nome, a, b) in new (string, object?[][], object?[][])[]
              { ("principal", [[1m, "ANA", 1m, 1m], [1m, "ANA", 2m, 2m]], []), ("comparado", [], [[null, null, 1m, 1m], [null, null, 2m, 2m]]) })
     {
         Exception? erro = null;
-        try { JuncaoDosPeriodos.Juntar(colunas, a, b, 0); } catch (Exception e) { erro = e; }
+        try { Juntar(a, b); } catch (Exception e) { erro = e; }
         Afirmar(erro is InvalidOperationException && erro.Message.Contains($"no período {nome}"), $"chave repetida no {nome}: exceção", erro?.Message ?? "não lançou");
     }
-    Afirmar(JuncaoDosPeriodos.Juntar(colunas, principal, comparado, 6).Principal.Count == 6, "no limite exato: passa");
-    LimiteDeLinhasException? passou = null;
-    try { JuncaoDosPeriodos.Juntar(colunas, principal, comparado, 5); } catch (LimiteDeLinhasException e) { passou = e; }
-    Afirmar(passou?.Limite == 5, "uma a mais: LimiteDeLinhasException");
 }
 
 // ── D. O resultado ─────────────────────────────────────────────────────────────────────────
@@ -179,7 +183,7 @@ Console.WriteLine("D — o resultado do comparativo, pelo serviço");
 
     var (sr, _, logR) = Montar(new RepositorioFalso { RepetirChave = true });
     var repetida = await Apurar(sr, Pedido(outubro));
-    Afirmar(repetida.Tipo == PacoteDaApuracao.TipoFalha && Mensagem(repetida) == "Não foi possível apurar. Tente de novo; se o erro continuar, avise o suporte.",
+    Afirmar(repetida[^1].Tipo == PacoteDaApuracao.TipoFalha && Mensagem(repetida) == "Não foi possível apurar. Tente de novo; se o erro continuar, avise o suporte.",
         "chave repetida: falha, sem o detalhe na tela", Mensagem(repetida));
     Afirmar(logR.Entradas is [{ Nivel: LogLevel.Error, Excecao: InvalidOperationException } e] && e.Texto.Contains("período 2026-11-01 a 2026-11-30 comparado com 2026-10-01 a 2026-10-31"),
         "e o detalhe no log, com os dois períodos", logR.Entradas.FirstOrDefault().Texto ?? "");
@@ -196,10 +200,6 @@ Console.WriteLine("D — o resultado do comparativo, pelo serviço");
         Afirmar(v.Linhas.Count == 2 && v.Comparacao.Linhas.Count == 2 && zerado is 0m && cheio is decimal and > 0m,
             $"nenhuma venda em {vazio}/2026: saem as linhas de {comLinhas}/2026, e o total do outro é zero", $"({total} e {totalComparado})");
     }
-
-    var (sl, _, _) = Montar(limite: 2);
-    var limite = await Apurar(sl, Pedido(outubro));
-    Afirmar(Mensagem(limite).Contains("passa de 2 linhas"), "o limite vale para o total depois da junção", Mensagem(limite));
 }
 
 // ── E. Os dois períodos ao mesmo tempo ─────────────────────────────────────────────────────
@@ -207,8 +207,8 @@ Console.WriteLine("E — PeriodosEmParalelo");
 {
     var (s0, r0, _) = Montar();
     var emFila = Resultado(await Apurar(s0, Pedido(outubro)));
-    Afirmar(string.Join(",", r0.Eventos) == "inicio %11,fim %11,inicio 11,fim 11,inicio %10,fim %10,inicio 10,fim 10",
-        "desligada: o principal inteiro e depois o comparado", string.Join(",", r0.Eventos));
+    Afirmar(string.Join(",", r0.Eventos) == "inicio %10,fim %10,inicio 10,fim 10,inicio %11,fim %11,inicio 11,fim 11",
+        "desligada: o comparado inteiro e depois o principal", string.Join(",", r0.Eventos));
 
     foreach (var percentualJunto in new[] { false, true })
     {
@@ -250,7 +250,7 @@ Console.WriteLine("E — PeriodosEmParalelo");
     var (sh, rh, _) = Montar(meses: 3);
     await Apurar(sh, Pedido(Periodo("2026-08-01", "2026-10-31")));
     var apuracoes = rh.Sqls.Where(q => q.Contains("RECEITA_LIQUIDA")).ToList();
-    Afirmar(apuracoes.Count == 2 && !apuracoes[0].Contains("PARALLEL(") && apuracoes[1].Contains("PARALLEL("), "o hint é decidido por período");
+    Afirmar(apuracoes.Count == 2 && apuracoes[0].Contains("PARALLEL(") && !apuracoes[1].Contains("PARALLEL("), "o hint é decidido por período");
 }
 
 // ── F. Configuração ────────────────────────────────────────────────────────────────────────
@@ -322,13 +322,12 @@ sealed class RepositorioFalso : IRentabilidadeRepository
     public Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken ct) =>
         Rodar<decimal?>("%" + PeriodoDe(sql), sql, () => PeriodoDe(sql) == "11" ? 33.516m : 31.2m, ct);
 
-    public Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct) =>
-        Rodar<IReadOnlyList<object?[]>>(PeriodoDe(sql), sql, () =>
-        {
-            if (PeriodoDe(sql) == SemLinhasEm) return [];
-            (string Chave, decimal Valor)[] linhas = PeriodoDe(sql) == "11" ? [("X", 10m), (RepetirChave ? "X" : "Y", 20m)] : [("X", 100m), ("Z", 200m)];
-            return [.. linhas.Select(l => colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)l.Chave : l.Valor).ToArray())];
-        }, ct);
+    public async IAsyncEnumerable<object?[]> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, [EnumeratorCancellation] CancellationToken ct)
+    {
+        var linhas = await Rodar<(string Chave, decimal Valor)[]>(PeriodoDe(sql), sql, () =>
+            PeriodoDe(sql) == SemLinhasEm ? [] : PeriodoDe(sql) == "11" ? [("X", 10m), (RepetirChave ? "X" : "Y", 20m)] : [("X", 100m), ("Z", 200m)], ct);
+        foreach (var l in linhas) yield return [.. colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)l.Chave : l.Valor)];
+    }
 
     public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct)
     {
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt32_cbs_e_ibs.cs`:

```diff
@@ -123,14 +123,13 @@ Console.WriteLine("\nC — as colunas");
 // ── D. Na apuração inteira ─────────────────────────────────────────────────────────────────
 Console.WriteLine("\nD — o serviço");
 {
-    async Task<(ResultadoRentabilidadeDto R, RepositorioFalso Repo)> Apurar(bool regra, bool emParalelo, PeriodoDto? comparacao = null)
+    async Task<(ResultadoInteiro R, RepositorioFalso Repo)> Apurar(bool regra, bool emParalelo, PeriodoDto? comparacao = null)
     {
         var repo = new RepositorioFalso();
         var servico = new RentabilidadeService(repo, new BaseFalsa(regra), new RelogioFalso(), NullLogger<RentabilidadeService>.Instance,
-            new OpcoesDaRentabilidade { PercentualEmParalelo = emParalelo, LimiteDeLinhas = 1000 }, new OpcoesDeParalelismo());
-        PacoteDaApuracao? ultimo = null;
-        await foreach (var p in servico.ApurarAsync(r01 with { Comparacao = comparacao }, new SessaoDaRentabilidade(9316, ["7"]))) ultimo = p;
-        return ((ResultadoRentabilidadeDto)ultimo!.Dados!, repo);
+            new OpcoesDaRentabilidade { PercentualEmParalelo = emParalelo }, new OpcoesDeParalelismo());
+        var pacotes = await servico.ApurarAsync(r01 with { Comparacao = comparacao }, new SessaoDaRentabilidade(9316, ["7"])).ToListAsync();
+        return (ResultadoInteiro.De(pacotes)!, repo);
     }
     foreach (var emParalelo in new[] { false, true })
     {
@@ -242,11 +241,10 @@ sealed class RepositorioFalso : IRentabilidadeRepository
 {
     public List<string> Apuracoes { get; } = [];
     public Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken ct) => Task.FromResult<decimal?>(33.516m);
-    public Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct)
+    public IAsyncEnumerable<object?[]> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct)
     {
         lock (Apuracoes) Apuracoes.Add(sql);
-        return Task.FromResult<IReadOnlyList<object?[]>>(
-            [.. new[] { 10m, 20m }.Select(v => colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)$"L{v}" : v).ToArray())]);
+        return new[] { 10m, 20m }.Select(v => colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)$"L{v}" : v).ToArray()).ToAsyncEnumerable();
     }
     public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct) =>
         Task.FromResult<IReadOnlyList<AcessoRentabilidade>>([.. new[] { 10, 15, 17, 20, 21, 22, 48 }.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })]);
```

- [ ] **Passo 2: rodar e ver falhar.** O comando do passo 2 da tarefa 1.

Esperado: `CS0246` em `CabecalhoDaApuracao`, `LinhasDaApuracao` e `FimDaApuracao`.

- [ ] **Passo 3: os pacotes e o repositório.**

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs`:

```diff
@@ -44,37 +44,40 @@ public sealed record ColunaDto(string Chave, string Rotulo, string Tipo, int Cas
 }
 
 /// <summary>
-/// O pacote <c>resultado</c> da apuração (ESPECIFICACAO §4.2).
+/// O que vem no pacote <c>cabecalho</c>: tudo o que se sabe quando a primeira linha chega do banco (ESPECIFICACAO_MUITAS_LINHAS §4.2).
 /// </summary>
 /// <param name="Colunas">as de agrupamento (na ordem fixa da grade) e as métricas que a sessão pode ver. Sem o Rank: a tela o
 /// calcula pela ordem atual (tarefa 21).</param>
-/// <param name="Linhas">arrays alinhados a <paramref name="Colunas"/> — repetir os nomes em milhares de linhas dobraria o tráfego.
-/// Número como número, com a precisão do Oracle (até 28 dígitos); data como texto ISO; nulo como <c>null</c>.</param>
-/// <param name="Rodape">um valor por coluna (<see cref="RodapeDaRentabilidade"/>); <c>null</c> nas de agrupamento.</param>
 /// <param name="PercentualDespesas">o %Desp que entrou no %LB−%DE; <c>null</c> sem o acesso 17.</param>
 /// <param name="EstoqueApuradoEm">a data do estoque; <c>null</c> quando o estoque não entra.</param>
 /// <param name="FiltroAplicado">o pedido normalizado (filtros sem repetição, %ICMS com ponto, Exclusivo já resolvido).</param>
-/// <param name="Comparacao">o segundo período; <c>null</c> na apuração normal. Com ele, os outros campos são os do período principal,
-/// e <paramref name="Linhas"/> tem também as linhas que só existem no comparado, com zero nas métricas.</param>
-public sealed record ResultadoRentabilidadeDto(
+/// <param name="Total">quantas linhas virão; <c>null</c> = só se sabe no <c>fim</c>.</param>
+/// <param name="Comparacao">o segundo período; <c>null</c> na apuração normal. Com ele, os outros campos são os do período principal.</param>
+public sealed record CabecalhoDaApuracao(
     IReadOnlyList<ColunaDto> Colunas,
-    IReadOnlyList<object?[]> Linhas,
-    IReadOnlyList<object?> Rodape,
     decimal? PercentualDespesas,
     DateOnly? EstoqueApuradoEm,
     ApuracaoRentabilidadeDto FiltroAplicado,
     BaseDto Base,
-    ComparacaoDto? Comparacao = null);
-
-/// <summary>
-/// O segundo período do comparativo (ESPECIFICACAO_COMPARATIVO §4.3). Só as métricas, na ordem das colunas do resultado: a linha
-/// <c>i</c> daqui é a do mesmo agrupamento da linha <c>i</c> de lá.
-/// </summary>
-public sealed record ComparacaoDto(
-    IReadOnlyList<object?[]> Linhas,
-    IReadOnlyList<object?> Rodape,
-    decimal? PercentualDespesas,
-    DateOnly? EstoqueApuradoEm);
+    int? Total = null,
+    CabecalhoDoComparado? Comparacao = null);
+
+/// <summary>O segundo período do comparativo, no <c>cabecalho</c>: o %Desp e a data do estoque dele.</summary>
+public sealed record CabecalhoDoComparado(decimal? PercentualDespesas, DateOnly? EstoqueApuradoEm);
+
+/// <summary>O que vem no pacote <c>linhas</c>: um bloco delas, na ordem do banco.</summary>
+/// <param name="Linhas">arrays alinhados às colunas do <c>cabecalho</c> — repetir os nomes em milhares de linhas dobraria o tráfego.
+/// Número como número, com a precisão do Oracle (até 28 dígitos); data como texto ISO; nulo como <c>null</c>. No comparativo, as que só
+/// existem no outro período vêm no fim, com zero nas métricas.</param>
+/// <param name="Comparado">as métricas do segundo período, uma por linha e na mesma ordem (ESPECIFICACAO_COMPARATIVO §4.3); <c>null</c> na
+/// apuração normal.</param>
+public sealed record LinhasDaApuracao(IReadOnlyList<object?[]> Linhas, IReadOnlyList<LinhaPronta>? Comparado = null);
+
+/// <summary>O que vem no pacote <c>fim</c>: sem ele, ou com outra quantidade, a tela joga fora o que chegou.</summary>
+/// <param name="Quantidade">quantas linhas foram mandadas.</param>
+/// <param name="Rodape">um valor por coluna (<see cref="RodapeDaRentabilidade"/>); <c>null</c> nas de agrupamento.</param>
+/// <param name="RodapeDoComparado">o do segundo período, só com as métricas; <c>null</c> na apuração normal.</param>
+public sealed record FimDaApuracao(int Quantidade, IReadOnlyList<object?> Rodape, IReadOnlyList<object?>? RodapeDoComparado = null);
 
 /// <summary>O que vem no pacote <c>inicio</c>: a base da sessão e o momento, no horário de Brasília.</summary>
 public sealed record InicioDaApuracao(BaseDto Base, DateTimeOffset Inicio);
@@ -86,14 +89,17 @@ public sealed record AguardeDaApuracao(int Segundos);
 public sealed record FalhaDaApuracao(string Mensagem);
 
 /// <summary>
-/// Um pacote do fluxo NDJSON da apuração (ESPECIFICACAO §4.1): <c>inicio</c>, <c>aguarde</c> a cada 15 s, e <c>resultado</c> ou
-/// <c>falha</c> no fim. Em JSON: <c>{"tipo":"aguarde","dados":{"segundos":15}}</c>. Cancelado, o fluxo termina sem nenhum dos dois.
+/// Um pacote do fluxo NDJSON da apuração (ESPECIFICACAO_MUITAS_LINHAS §4.2): <c>inicio</c>; <c>cabecalho</c>; <c>linhas</c>, tantas vezes
+/// quantos forem os blocos; e <c>fim</c>. O <c>aguarde</c> sai quando 15 s passam sem outro pacote, e a <c>falha</c>, em qualquer ponto,
+/// encerra. Em JSON: <c>{"tipo":"aguarde","dados":{"segundos":15}}</c>. Cancelado, o fluxo termina sem <c>fim</c> nem <c>falha</c>.
 /// </summary>
 public sealed record PacoteDaApuracao(string Tipo, object? Dados = null)
 {
     public const string TipoInicio = "inicio";
     public const string TipoAguarde = "aguarde";
-    public const string TipoResultado = "resultado";
+    public const string TipoCabecalho = "cabecalho";
+    public const string TipoLinhas = "linhas";
+    public const string TipoFim = "fim";
     public const string TipoFalha = "falha";
 
     public static PacoteDaApuracao Inicio(BaseDto baseDaSessao, DateTimeOffset momento) =>
@@ -101,7 +107,11 @@ public sealed record PacoteDaApuracao(string Tipo, object? Dados = null)
 
     public static PacoteDaApuracao Aguarde(int segundos) => new(TipoAguarde, new AguardeDaApuracao(segundos));
 
-    public static PacoteDaApuracao Resultado(ResultadoRentabilidadeDto resultado) => new(TipoResultado, resultado);
+    public static PacoteDaApuracao Cabecalho(CabecalhoDaApuracao cabecalho) => new(TipoCabecalho, cabecalho);
+
+    public static PacoteDaApuracao Linhas(LinhasDaApuracao bloco) => new(TipoLinhas, bloco);
+
+    public static PacoteDaApuracao Fim(FimDaApuracao fim) => new(TipoFim, fim);
 
     public static PacoteDaApuracao Falha(string mensagem) => new(TipoFalha, new FalhaDaApuracao(mensagem));
 }
```

**Modificar** `api-new-kpi/Domain/Interfaces/IRentabilidadeRepository.cs`:

```diff
@@ -29,10 +29,11 @@ public interface IRentabilidadeRepository
     Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken cancellationToken);
 
     /// <summary>
-    /// Roda a apuração e devolve uma linha por registro, com uma célula por coluna de <paramref name="colunas"/>, lida pelo NOME
-    /// da coluna — o SQL projeta mais do que a sessão pode ver (o CMV sem o acesso 15), e o que não está nas colunas não sai.
+    /// Roda a apuração e entrega cada linha assim que o banco a manda, com uma célula por coluna de <paramref name="colunas"/>, lida pelo
+    /// NOME da coluna — o SQL projeta mais do que a sessão pode ver (o CMV sem o acesso 15), e o que não está nas colunas não sai. A
+    /// conexão fica aberta até a última linha, ou até quem lê parar.
     /// </summary>
-    Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken);
+    IAsyncEnumerable<object?[]> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken);
 
     /// <summary>
     /// A lupa de uma dimensão: até 50 itens com o código igual ao termo ou o nome contendo o termo, já restritos pelos acessos
```

**Modificar** `api-new-kpi/Infrastructure/Persistence/Repositories/RentabilidadeRepository.cs`:

```diff
@@ -1,6 +1,7 @@
 using System.Data;
 using System.Data.Common;
 using System.Globalization;
+using System.Runtime.CompilerServices;
 using Dapper;
 using Epoca.Kpi.Api.Application.Features.Rentabilidade;
 using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
@@ -29,13 +30,8 @@ public sealed class RentabilidadeRepository : IRentabilidadeRepository
     private const int CanceladoNoOracle = 1013;
 
     private readonly IOracleConnectionFactory _conexoes;
-    private readonly int _limiteDeLinhas;
 
-    public RentabilidadeRepository(IOracleConnectionFactory conexoes, OpcoesDaRentabilidade? opcoes = null)
-    {
-        _conexoes = conexoes;
-        _limiteDeLinhas = (opcoes ?? new OpcoesDaRentabilidade()).LimiteDeLinhas;
-    }
+    public RentabilidadeRepository(IOracleConnectionFactory conexoes) => _conexoes = conexoes;
 
     public async Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken cancellationToken)
     {
@@ -101,17 +97,17 @@ public sealed class RentabilidadeRepository : IRentabilidadeRepository
             return leitor.GetDecimal(0);
         }, cancellationToken);
 
-    public Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken) =>
-        ComTempoLimiteAsync(async () =>
-        {
-            using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
-            // Sem bind (decisão 1 do plano): o SQL chega montado, com os valores já validados como literais.
-            using var comando = CriarComandoDaApuracao(conexao, sql);
-            using var cancelamento = cancellationToken.Register(comando.Cancel);
-            using var leitor = await comando.ExecuteReaderAsync(cancellationToken);
-            ArredondarNumeroLongo(leitor);
-            return await LerLinhasAsync(leitor, colunas, cancellationToken, _limiteDeLinhas, comando.Cancel);
-        }, cancellationToken);
+    public async IAsyncEnumerable<object?[]> ApurarAsync(
+        string sql, IReadOnlyList<Coluna> colunas, [EnumeratorCancellation] CancellationToken cancellationToken)
+    {
+        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
+        // Sem bind (decisão 1 do plano): o SQL chega montado, com os valores já validados como literais.
+        using var comando = CriarComandoDaApuracao(conexao, sql);
+        using var cancelamento = cancellationToken.Register(comando.Cancel);
+        using var leitor = await ComTempoLimiteAsync(() => comando.ExecuteReaderAsync(cancellationToken), cancellationToken);
+        ArredondarNumeroLongo(leitor);
+        await foreach (var linha in LerLinhasAsync(leitor, colunas, cancellationToken)) yield return linha;
+    }
 
     /// <summary>
     /// O <c>commandTimeout</c> do ODP.NET chega como <see cref="OperationCanceledException"/> ou como ORA-01013, o mesmo código de um
@@ -187,7 +183,7 @@ public sealed class RentabilidadeRepository : IRentabilidadeRepository
     }
 
     /// <summary>
-    /// Lê as linhas da apuração: uma célula por coluna de <paramref name="colunas"/>, achada pelo NOME — o Oracle devolve o alias
+    /// As linhas da apuração, uma a uma: uma célula por coluna de <paramref name="colunas"/>, achada pelo NOME — o Oracle devolve o alias
     /// em maiúsculas (<c>Perc_Desc</c> vem <c>PERC_DESC</c>), por isso sem diferenciar caixa. Coluna do SQL fora da lista não sai
     /// (é assim que o custo some sem o acesso 15: o SQL da 9815 ainda projeta o CMV). Coluna da lista fora do SQL é erro de
     /// montagem, e lança dizendo qual.
@@ -195,10 +191,8 @@ public sealed class RentabilidadeRepository : IRentabilidadeRepository
     /// <para>Número sai <see cref="decimal"/> (o NUMBER do Oracle, sem passar por <c>double</c>); data, texto ISO — sem a hora
     /// quando é meia-noite; nulo, <c>null</c>. Pública e estática para o teste ler um <c>DataTable</c> sem banco.</para>
     /// </summary>
-    /// <param name="limite">quantas linhas cabem (<see cref="OpcoesDaRentabilidade.LimiteDeLinhas"/>); <c>0</c> = sem limite. Na primeira
-    /// a mais, chama <paramref name="aoPassarDoLimite"/> — o cancelamento do comando — e lança <see cref="LimiteDeLinhasException"/>.</param>
-    public static async Task<IReadOnlyList<object?[]>> LerLinhasAsync(
-        DbDataReader leitor, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken, int limite = 0, Action? aoPassarDoLimite = null)
+    public static async IAsyncEnumerable<object?[]> LerLinhasAsync(
+        DbDataReader leitor, IReadOnlyList<Coluna> colunas, [EnumeratorCancellation] CancellationToken cancellationToken)
     {
         var porNome = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
         for (var i = 0; i < leitor.FieldCount; i++) porNome.TryAdd(leitor.GetName(i), i);
@@ -208,19 +202,12 @@ public sealed class RentabilidadeRepository : IRentabilidadeRepository
                 : throw new InvalidOperationException($"A apuração não trouxe a coluna {c.Chave}."))
             .ToArray();
 
-        var linhas = new List<object?[]>();
         while (await leitor.ReadAsync(cancellationToken))
         {
-            if (limite > 0 && linhas.Count == limite)
-            {
-                aoPassarDoLimite?.Invoke();
-                throw new LimiteDeLinhasException(limite);
-            }
             var linha = new object?[indices.Length];
             for (var j = 0; j < indices.Length; j++) linha[j] = Valor(leitor, indices[j]);
-            linhas.Add(linha);
+            yield return linha;
         }
-        return linhas;
     }
 
     private static object? Valor(DbDataReader leitor, int i)
```

- [ ] **Passo 4: a leitura de um período e o serviço.**

**Criar** `api-new-kpi/Application/Features/Rentabilidade/LeituraDoPeriodo.cs`:

```csharp
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// A apuração de um período, lida conforme o banco a entrega (ESPECIFICACAO_MUITAS_LINHAS §4.1): os passos 6 a 9 do
/// <see cref="RentabilidadeService"/>. O <see cref="AbrirAsync"/> vai até a primeira linha, quando já se sabe tudo o que o cabeçalho leva; o
/// <see cref="LinhasAsync"/> entrega todas e soma o total. As linhas não ficam guardadas aqui.
/// </summary>
/// <param name="cancellationToken">vale para a leitura inteira.</param>
public sealed class LeituraDoPeriodo(
    IRentabilidadeRepository repositorio, RegrasDaBase regras, OpcoesDaRentabilidade opcoes, OpcoesDeParalelismo? paralelismo,
    PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, DateOnly hoje, CancellationToken cancellationToken) : IAsyncDisposable
{
    private readonly CancellationTokenSource _parada = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
    private IAsyncEnumerator<object?[]>? _linhas;
    private bool _temLinha;
    private Func<object?[], object?[]> _comoNaGrade = lida => lida;
    private RodapeDaRentabilidade _rodape = new([]);

    /// <summary>As de agrupamento e as métricas que a sessão vê; como o %Desp e a data do estoque, só depois do <see cref="AbrirAsync"/>.</summary>
    public IReadOnlyList<Coluna> Colunas { get; private set; } = [];

    /// <summary><c>null</c> sem o acesso 17.</summary>
    public decimal? PercentualDespesas { get; private set; }

    /// <summary><c>null</c> quando o estoque não entra.</summary>
    public DateOnly? EstoqueApuradoEm { get; private set; }

    /// <summary>Roda as consultas até a primeira linha chegar. Devolve se há alguma.</summary>
    /// <param name="enquantoAbre">vale só até a primeira linha: é o de quem roda outra consulta junto, para uma que falhe parar a outra.</param>
    public async Task<bool> AbrirAsync(CancellationToken enquantoAbre)
    {
        // 6. O %Desp, só com o acesso 17, antes da apuração (como na 9815). NULL segue null até o montador, que escreve
        //    "PERC_LB - 0" (sPercDesp := '0', UBase.pas:15284-15297); na tela, o percentual é 0. Em paralelo, ele não
        //    entra no SQL: fica para o passo 9, e o LB_DE é calculado aqui.
        var sqlDoPercentual = acessos.VeDespesas ? regras.Aplicar(PercentualDeDespesas.Montar(pedido)) : null;
        var emParalelo = sqlDoPercentual is not null && opcoes.PercentualEmParalelo;
        decimal? percentual = null;
        if (sqlDoPercentual is not null && !emParalelo)
            percentual = await repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, enquantoAbre);

        // 7 e 8. O SQL, com o "hoje" (decide entre pcest e pchistest) e as regras da base da sessão.
        var consulta = MontadorRentabilidade.Montar(pedido, acessos, hoje, new OpcoesDaMontagem(percentual, emParalelo, Hint(), regras.DescontaCbsIbs));
        var sql = regras.Aplicar(consulta.Sql);

        // 9. A apuração: as colunas de agrupamento (texto) e as métricas que a sessão vê, lidas por nome.
        Colunas =
        [
            .. pedido.Agrupamentos.SelectMany(d => d.Colunas.Select((nome, i) =>
                new Coluna(nome, CatalogoDeDimensoes.TituloDaColuna(d, i), TipoDeColuna.Texto, 0, null))),
            .. consulta.Colunas,
        ];
        EstoqueApuradoEm = consulta.EstoqueApuradoEm;
        _rodape = new RodapeDaRentabilidade(Colunas);
        if (emParalelo)
            percentual = await AbrirComOPercentualAsync(sqlDoPercentual!, sql, enquantoAbre);
        else
            await AbrirLinhasAsync(sql, Colunas, enquantoAbre);

        // Com as 3 casas que o SQL recebeu ("0.000"): a tela mostra o número que entrou no %LB−%DE, não a divisão inteira.
        PercentualDespesas = acessos.VeDespesas ? LbMenosDespesas.Arredondar(percentual ?? 0m) : null;
        return _temLinha;
    }

    /// <summary>As linhas, com uma célula por coluna, na ordem do banco. Cada uma entra no total ao passar.</summary>
    public async IAsyncEnumerable<object?[]> LinhasAsync()
    {
        for (; _temLinha; _temLinha = await _linhas!.MoveNextAsync())
        {
            var linha = _comoNaGrade(_linhas!.Current);
            _rodape.Somar(linha);
            yield return linha;
        }
    }

    /// <summary>O total das linhas que já passaram.</summary>
    public object?[] Total() => _rodape.Fechar();

    /// <summary>Fecha a consulta, onde ela estiver.</summary>
    public async ValueTask DisposeAsync()
    {
        if (_linhas is not null) await _linhas.DisposeAsync();
        _parada.Dispose();
    }

    private async Task<bool> AbrirLinhasAsync(string sql, IReadOnlyList<Coluna> lidas, CancellationToken enquantoAbre)
    {
        using var ligacao = enquantoAbre.Register(_parada.Cancel);
        _linhas = repositorio.ApurarAsync(sql, lidas, _parada.Token).GetAsyncEnumerator(_parada.Token);
        return _temLinha = await _linhas.MoveNextAsync();
    }

    /// <summary>
    /// O %Desp e a apuração ao mesmo tempo (<see cref="AoMesmoTempo"/>), cada um na própria conexão, e o LB_DE calculado aqui.
    /// </summary>
    private async Task<decimal?> AbrirComOPercentualAsync(string sqlDoPercentual, string sql, CancellationToken enquantoAbre)
    {
        // A conta precisa da RECEITA_LIQUIDA e do PERC_LB, que a sessão pode não ver (acesso 15): o que faltar é lido no fim
        // da linha e não vai ao resultado.
        List<Coluna> lidas = [.. Colunas.Where(c => c.Chave != "LB_DE")];
        lidas.AddRange(CatalogoDeColunas.Metricas.Where(m => m.Chave is "RECEITA_LIQUIDA" or "PERC_LB" && !lidas.Any(c => c.Chave == m.Chave)));

        var (desp, _) = await AoMesmoTempo.ExecutarAsync(
            ct => repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, ct),
            ct => AbrirLinhasAsync(sql, lidas, ct),
            enquantoAbre);

        int receita = lidas.FindIndex(c => c.Chave == "RECEITA_LIQUIDA"), lb = lidas.FindIndex(c => c.Chave == "PERC_LB");
        var origem = Colunas.Select(c => lidas.FindIndex(l => l.Chave == c.Chave)).ToArray(); // -1 = o LB_DE
        _comoNaGrade = lida =>
        {
            object? lbDe = lida[receita] is decimal rl && lida[lb] is decimal percLb ? LbMenosDespesas.Calcular(rl, percLb, desp ?? 0m) : null;
            return Array.ConvertAll(origem, i => i < 0 ? lbDe : lida[i]);
        };
        return desp;
    }

    /// <summary>
    /// O hint do faturamento: sai quando o período toca <see cref="OpcoesDaRentabilidade.MesesParaParalelizar"/> meses-calendário
    /// ou mais; vai preso às tabelas do faturamento, com o grau e o liga/desliga do <see cref="OpcoesDeParalelismo"/>.
    /// </summary>
    private string Hint()
    {
        var meses = (pedido.Fim.Year - pedido.Inicio.Year) * 12 + pedido.Fim.Month - pedido.Inicio.Month + 1;
        return paralelismo is not null && opcoes.MesesParaParalelizar > 0 && meses >= opcoes.MesesParaParalelizar
            ? paralelismo.HintPara(meses, BlocosDaRentabilidade.ApelidosDoFaturamento)
            : "";
    }
}
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/RentabilidadeService.cs`:

```diff
@@ -1,5 +1,5 @@
-using System.Globalization;
 using System.Runtime.CompilerServices;
+using System.Threading.Channels;
 using Epoca.Kpi.Api.Application.Common;
 using Epoca.Kpi.Api.Application.Common.Bases;
 using Epoca.Kpi.Api.Application.Features.DreGerencial;
@@ -12,7 +12,7 @@ namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;
 
 /// <summary>
 /// A apuração da Rentabilidade (rotina 9815, sub-aba 2.3), de ponta a ponta: liga as peças puras — o pedido, os acessos, o
-/// montador, o %Desp e o rodapé — ao banco, e entrega o fluxo de pacotes da ESPECIFICACAO §4.1.
+/// montador, o %Desp e o rodapé — ao banco, e entrega o fluxo de pacotes da ESPECIFICACAO_MUITAS_LINHAS §4.2.
 ///
 /// <para><b>A ordem dos passos</b> (a do brief da tarefa 12, com os acessos antes do pedido, porque o
 /// <see cref="PedidoRentabilidade.De"/> precisa saber do acesso 20):</para>
@@ -26,10 +26,11 @@ namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;
 /// no passo 9;</item>
 /// <item>o montador, com o "hoje" de Brasília;</item>
 /// <item>as regras da base da sessão (<see cref="Domain.Entities.RegrasDaBase.Aplicar"/>);</item>
-/// <item>a apuração, o rodapé e o resultado.</item>
+/// <item>a apuração: o cabeçalho sai com a primeira linha, as linhas em blocos, e o rodapé no fim.</item>
 /// </list>
-/// <para>No comparativo, os passos 6 a 9 rodam uma vez por período (<see cref="ApurarPeriodoAsync"/>), com os acessos, o Exclusivo e o
-/// "hoje" lidos uma vez só; depois a <see cref="JuncaoDosPeriodos"/> põe as linhas lado a lado.</para>
+/// <para>Os passos 6 a 9 são a <see cref="LeituraDoPeriodo"/>. No comparativo eles rodam uma vez por período, com os acessos, o Exclusivo e o
+/// "hoje" lidos uma vez só: o comparado é lido inteiro e fica no <see cref="PeriodoComparado"/>, e cada linha do principal sai com o seu
+/// par.</para>
 /// <para>Toda recusa vira um pacote <c>falha</c> com a razão, e nada toca o banco depois dela.</para>
 /// </summary>
 public sealed class RentabilidadeService
@@ -41,6 +42,12 @@ public sealed class RentabilidadeService
     /// <summary>O maior termo que a lupa aceita.</summary>
     public const int TamanhoMaximoDoTermo = 100;
 
+    /// <summary>Quantas linhas vão em cada pacote.</summary>
+    private const int LinhasPorBloco = 2_000;
+
+    /// <summary>Quantos pacotes a leitura adianta: se o envio atrasar, ela espera, e a memória de uma apuração não passa de 20 MB.</summary>
+    private const int PacotesNaFila = 4;
+
     private const string NaoFoiPossivel = "Não foi possível apurar";
 
     private readonly IRentabilidadeRepository _repositorio;
@@ -67,11 +74,17 @@ public sealed class RentabilidadeService
     }
 
     /// <summary>
-    /// De quanto em quanto tempo sai um <c>aguarde</c> enquanto a consulta roda: 15 s, o batimento do lote da DRE — abaixo do
+    /// Quanto tempo o fluxo pode ficar calado antes de sair um <c>aguarde</c>: 15 s, o batimento do lote da DRE — abaixo do
     /// que um proxy espera antes de derrubar uma conexão calada. O teste o encurta.
     /// </summary>
     public TimeSpan Intervalo { get; init; } = LoteDeDetalhe.IntervaloDoBatimento;
 
+    /// <summary>
+    /// Quanto uma apuração pode levar, da leitura dos acessos à última linha: os quarenta minutos que cada comando já tinha. O tempo do
+    /// comando não conta o envio das linhas, e uma tela parada seguraria a conexão. O teste o encurta.
+    /// </summary>
+    public TimeSpan TempoLimite { get; init; } = TimeSpan.FromSeconds(2_400);
+
     /// <summary>
     /// Os acessos da sessão à 9815, lidos do banco agora (ESPECIFICACAO §3.4: a cada apuração, para uma mudança valer sem novo
     /// login). É também o que o <c>/opcoes</c> da tela devolve. Lança <see cref="ArgumentException"/> se o PCLIB ou as filiais
@@ -112,13 +125,14 @@ public sealed class RentabilidadeService
     }
 
     /// <summary>
-    /// A apuração em fluxo (ESPECIFICACAO §4.1): <c>inicio</c>; <c>aguarde</c> a cada <see cref="Intervalo"/> enquanto a consulta
-    /// roda; e <c>resultado</c> ou <c>falha</c>. O detalhe técnico de uma falha vai só para o log.
+    /// A apuração em fluxo (ESPECIFICACAO_MUITAS_LINHAS §4.2): <c>inicio</c>; <c>cabecalho</c>, quando a primeira linha chega;
+    /// <c>linhas</c>, em blocos; e <c>fim</c>. O <c>aguarde</c> sai a cada <see cref="Intervalo"/> de silêncio, e a <c>falha</c> pode vir em
+    /// qualquer ponto. O detalhe técnico dela vai só para o log.
     ///
     /// <para><b>Cancelado</b> (o usuário fechou a aba, ou o controller desistiu), o token chega ao repositório — o ODP.NET
     /// cancela o comando no servidor — e o enumerador termina com <see cref="OperationCanceledException"/>, sem
-    /// <c>resultado</c> nem <c>falha</c>: é o que o lote da DRE faz, e o que o controller e o
-    /// <c>GlobalExceptionMiddleware</c> já sabem tratar.</para>
+    /// <c>fim</c> nem <c>falha</c>: é o que o lote da DRE faz, e o que o controller e o
+    /// <c>GlobalExceptionMiddleware</c> já sabem tratar. Largado no meio, também: a consulta já está fechada quando ele termina.</para>
     /// </summary>
     public async IAsyncEnumerable<PacoteDaApuracao> ApurarAsync(
         ApuracaoRentabilidadeDto dto,
@@ -130,21 +144,57 @@ public sealed class RentabilidadeService
         yield return PacoteDaApuracao.Inicio(baseDaSessao, HoraDeBrasilia.Em(_relogio.GetUtcNow()));
 
         cancellationToken.ThrowIfCancellationRequested();
-        var tarefa = ProcessarAsync(dto, sessao, baseDaSessao, cancellationToken);
-
-        await foreach (var _ in LoteDeDetalhe.Esperar(tarefa, Intervalo, cancellationToken))
-            yield return PacoteDaApuracao.Aguarde((int)_relogio.GetElapsedTime(comeco).TotalSeconds);
+        // A leitura e o envio andam cada um no seu passo, com a fila no meio. A parada leva à consulta a desistência de quem lê o fluxo.
+        var fila = Channel.CreateBounded<PacoteDaApuracao>(PacotesNaFila);
+        using var parada = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
+        var leitura = EncherAsync(fila.Writer, dto, sessao, baseDaSessao, comeco, parada.Token);
+        try
+        {
+            while (true)
+            {
+                var proximo = fila.Reader.WaitToReadAsync(cancellationToken).AsTask();
+                await foreach (var _ in LoteDeDetalhe.Esperar(proximo, Intervalo, cancellationToken))
+                    yield return PacoteDaApuracao.Aguarde((int)_relogio.GetElapsedTime(comeco).TotalSeconds);
+                if (!await proximo) break;
+                while (fila.Reader.TryRead(out var pacote)) yield return pacote;
+            }
+        }
+        finally
+        {
+            parada.Cancel();
+            await leitura;
+        }
+    }
 
-        yield return await tarefa;
+    /// <summary>Põe na fila tudo o que vem depois do <c>inicio</c>, e a fecha.</summary>
+    private async Task EncherAsync(
+        ChannelWriter<PacoteDaApuracao> fila, ApuracaoRentabilidadeDto dto, SessaoDaRentabilidade sessao, BaseDto baseDaSessao, long comeco,
+        CancellationToken cancellationToken)
+    {
+        try
+        {
+            await fila.WriteAsync(await ProcessarAsync(fila, dto, sessao, baseDaSessao, comeco, cancellationToken), cancellationToken);
+        }
+        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
+        {
+            // Quem lia o fluxo já foi embora.
+        }
+        finally
+        {
+            fila.Complete();
+        }
     }
 
     /// <summary>
-    /// Os passos da apuração, numa tarefa só, para o <see cref="ApurarAsync"/> poder bater o <c>aguarde</c> enquanto ela roda.
-    /// Devolve o pacote final; só lança se o token foi cancelado.
+    /// Os passos da apuração, numa tarefa só, para o <see cref="ApurarAsync"/> poder bater o <c>aguarde</c> enquanto ela roda. O cabeçalho e
+    /// as linhas vão para a fila; o pacote final, <c>fim</c> ou <c>falha</c>, é o que ele devolve. Só lança se o token foi cancelado.
     /// </summary>
     private async Task<PacoteDaApuracao> ProcessarAsync(
-        ApuracaoRentabilidadeDto dto, SessaoDaRentabilidade sessao, BaseDto baseDaSessao, CancellationToken cancellationToken)
+        ChannelWriter<PacoteDaApuracao> fila, ApuracaoRentabilidadeDto dto, SessaoDaRentabilidade sessao, BaseDto baseDaSessao, long comeco,
+        CancellationToken cancellationToken)
     {
+        using var limite = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
+        limite.CancelAfter(TempoLimite);
         try
         {
             // 1. O que o pedido recusa por si só não chega ao banco. Sem o acesso 20 o De não recusa o estoque — essa
@@ -156,7 +206,7 @@ public sealed class RentabilidadeService
             AcessosDaRentabilidade acessos;
             try
             {
-                acessos = await ObterAcessosAsync(sessao, cancellationToken);
+                acessos = await ObterAcessosAsync(sessao, limite.Token);
             }
             catch (ArgumentException e)
             {
@@ -177,7 +227,7 @@ public sealed class RentabilidadeService
             // 5. O Exclusivo: a tabela vira o filtro do fornecedor principal (UBase.pas:20264-20310).
             if (pedido.FornecedorExclusivo)
             {
-                var exclusivos = await _repositorio.ObterFornecedoresExclusivosAsync(pedido.Filiais, cancellationToken);
+                var exclusivos = await _repositorio.ObterFornecedoresExclusivosAsync(pedido.Filiais, limite.Token);
                 try
                 {
                     pedido = pedido.ComExclusivoResolvido(exclusivos);
@@ -191,40 +241,46 @@ public sealed class RentabilidadeService
                 }
             }
 
-            // 6 a 9. A apuração do período; no comparativo, dos dois, com o mesmo "hoje" de Brasília.
+            // 6 a 9. A leitura do período; no comparativo, dos dois, com o mesmo "hoje" de Brasília.
             var hoje = DateOnly.FromDateTime(HoraDeBrasilia.Em(_relogio.GetUtcNow()).DateTime);
-            var principal = pedido.SoDoPeriodo(new Periodo(pedido.Inicio, pedido.Fim));
-            if (pedido.Comparacao is not { } periodoComparado)
+            LeituraDoPeriodo Ler(Periodo periodo, CancellationToken ct) =>
+                new(_repositorio, _baseAtual.Base.Regras, _opcoes, _paralelismo, pedido.SoDoPeriodo(periodo), acessos, hoje, ct);
+
+            await using var principal = Ler(new Periodo(pedido.Inicio, pedido.Fim), limite.Token);
+            Comparado? comparado = null;
+            if (pedido.Comparacao is not { } outro)
             {
-                var unico = await ApurarPeriodoAsync(principal, acessos, hoje, cancellationToken);
-                return PacoteDaApuracao.Resultado(new ResultadoRentabilidadeDto(
-                    [.. unico.Colunas.Select(ColunaDto.De)], unico.Linhas, unico.Rodape, unico.PercentualDespesas, unico.EstoqueApuradoEm,
-                    FiltroAplicado(pedido, dto.FornecedorExclusivo), baseDaSessao));
+                await principal.AbrirAsync(limite.Token);
             }
-
-            var comparado = pedido.SoDoPeriodo(periodoComparado);
-            ApuracaoDoPeriodo a, b;
-            if (_opcoes.PeriodosEmParalelo)
+            else if (_opcoes.PeriodosEmParalelo)
             {
-                (a, b) = await AoMesmoTempo.ExecutarAsync(
-                    ct => ApurarPeriodoAsync(principal, acessos, hoje, ct),
-                    ct => ApurarPeriodoAsync(comparado, acessos, hoje, ct),
-                    cancellationToken);
+                (_, comparado) = await AoMesmoTempo.ExecutarAsync(principal.AbrirAsync, ct => GuardarAsync(Ler(outro, ct), ct), limite.Token);
             }
             else
             {
-                a = await ApurarPeriodoAsync(principal, acessos, hoje, cancellationToken);
-                b = await ApurarPeriodoAsync(comparado, acessos, hoje, cancellationToken);
+                comparado = await GuardarAsync(Ler(outro, limite.Token), limite.Token);
+                await principal.AbrirAsync(limite.Token);
+            }
+
+            // 10. O cabeçalho, as linhas e o fim. No comparativo, as colunas são as mesmas nos dois: dependem dos acessos, do agrupamento e do
+            //     tipo de análise, e não das datas. Cada total é o de antes dos zeros da junção: o Pz. Médio é a média simples das linhas.
+            var primeira = _relogio.GetElapsedTime(comeco);
+            await fila.WriteAsync(PacoteDaApuracao.Cabecalho(new CabecalhoDaApuracao(
+                [.. principal.Colunas.Select(ColunaDto.De)], principal.PercentualDespesas, principal.EstoqueApuradoEm,
+                FiltroAplicado(pedido, dto.FornecedorExclusivo), baseDaSessao, Total: null,
+                comparado is null ? null : new CabecalhoDoComparado(comparado.PercentualDespesas, comparado.EstoqueApuradoEm))), limite.Token);
+
+            var quantidade = 0;
+            await foreach (var bloco in LadoALado(principal, comparado?.Linhas).Chunk(LinhasPorBloco))
+            {
+                await fila.WriteAsync(PacoteDaApuracao.Linhas(new LinhasDaApuracao(
+                    [.. bloco.Select(l => l.Linha)], comparado is null ? null : [.. bloco.Select(l => l.Par)])), limite.Token);
+                quantidade += bloco.Length;
             }
 
-            // 10. Lado a lado. As colunas são as mesmas nos dois: dependem dos acessos, do agrupamento e do tipo de análise, e não das
-            //     datas. Os rodapés já vieram prontos, de antes dos zeros da junção: o Pz. Médio é a média simples das linhas.
-            var junto = JuncaoDosPeriodos.Juntar(a.Colunas, a.Linhas, b.Linhas, _opcoes.LimiteDeLinhas);
-            var metricas = a.Colunas.Count(c => c.Tipo != TipoDeColuna.Texto);
-            return PacoteDaApuracao.Resultado(new ResultadoRentabilidadeDto(
-                [.. a.Colunas.Select(ColunaDto.De)], junto.Principal, a.Rodape, a.PercentualDespesas, a.EstoqueApuradoEm,
-                FiltroAplicado(pedido, dto.FornecedorExclusivo), baseDaSessao,
-                new ComparacaoDto(junto.Comparado, [.. b.Rodape.TakeLast(metricas)], b.PercentualDespesas, b.EstoqueApuradoEm)));
+            _log.LogInformation("Rentabilidade: {Linhas} linhas, a primeira em {Primeira:0.0} s e a última em {Ultima:0.0} s. " + Contexto,
+                [quantidade, primeira.TotalSeconds, _relogio.GetElapsedTime(comeco).TotalSeconds, .. Argumentos(dto, sessao)]);
+            return PacoteDaApuracao.Fim(new FimDaApuracao(quantidade, principal.Total(), comparado?.Total));
         }
         catch (Exception) when (cancellationToken.IsCancellationRequested)
         {
@@ -237,20 +293,14 @@ public sealed class RentabilidadeService
             _log.LogWarning("Rentabilidade: base {Base} indisponível ({CodigoOra})", e.BaseId, e.CodigoOra ?? "sem código ORA");
             return PacoteDaApuracao.Falha($"{NaoFoiPossivel}: a base {e.Rotulo} não respondeu. Tente de novo em alguns minutos.");
         }
-        catch (OperationCanceledException e)
+        catch (Exception e) when (e is OperationCanceledException || limite.IsCancellationRequested)
         {
-            // Cancelamento que não veio do token: é o commandTimeout do ODP.NET (o repositório converte o ORA-01013 dele nisto).
+            // O tempo limite: o da apuração, que cancela a consulta (e o ODP.NET pode avisar com ORA-01013), ou o commandTimeout do ODP.NET
+            // (o repositório converte o ORA-01013 dele em OperationCanceledException).
             _log.LogWarning(e, "Rentabilidade: a apuração passou do tempo limite. " + Contexto, Argumentos(dto, sessao));
             return PacoteDaApuracao.Falha(
                 $"{NaoFoiPossivel}: a consulta passou do tempo limite. Reduza o período ou o número de filiais e tente de novo.");
         }
-        catch (LimiteDeLinhasException e)
-        {
-            _log.LogWarning("Rentabilidade: a apuração passou de {Limite} linhas. " + Contexto, [e.Limite, .. Argumentos(dto, sessao)]);
-            var limite = e.Limite.ToString("#,0", CultureInfo.InvariantCulture).Replace(',', '.');
-            return PacoteDaApuracao.Falha(
-                $"{NaoFoiPossivel}: o resultado passa de {limite} linhas, o limite da tela. Agrupe por menos campos, ou reduza o período ou as filiais, e tente de novo.");
-        }
         catch (Exception e)
         {
             _log.LogError(e, "Rentabilidade: erro na apuração. " + Contexto, Argumentos(dto, sessao));
@@ -258,86 +308,25 @@ public sealed class RentabilidadeService
         }
     }
 
-    /// <summary>O que uma apuração devolve de um período: as colunas lidas, as linhas, o rodapé, o %Desp e a data do estoque.</summary>
-    private sealed record ApuracaoDoPeriodo(
-        IReadOnlyList<Coluna> Colunas, IReadOnlyList<object?[]> Linhas, IReadOnlyList<object?> Rodape,
-        decimal? PercentualDespesas, DateOnly? EstoqueApuradoEm);
+    /// <summary>O período comparado, já lido inteiro: as linhas, o total das métricas, o %Desp e a data do estoque.</summary>
+    private sealed record Comparado(
+        PeriodoComparado Linhas, IReadOnlyList<object?> Total, decimal? PercentualDespesas, DateOnly? EstoqueApuradoEm);
 
-    /// <summary>Os passos 6 a 9, para um período: é a apuração normal, e o comparativo a roda duas vezes.</summary>
-    private async Task<ApuracaoDoPeriodo> ApurarPeriodoAsync(
-        PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, DateOnly hoje, CancellationToken cancellationToken)
+    private static async Task<Comparado> GuardarAsync(LeituraDoPeriodo leitura, CancellationToken cancellationToken)
     {
-        var regras = _baseAtual.Base.Regras;
-
-        // 6. O %Desp, só com o acesso 17, antes da apuração (como na 9815). NULL segue null até o montador, que escreve
-        //    "PERC_LB - 0" (sPercDesp := '0', UBase.pas:15284-15297); na tela, o percentual é 0. Em paralelo, ele não
-        //    entra no SQL: fica para o passo 9, e o LB_DE é calculado aqui.
-        var sqlDoPercentual = acessos.VeDespesas ? regras.Aplicar(PercentualDeDespesas.Montar(pedido)) : null;
-        var emParalelo = sqlDoPercentual is not null && _opcoes.PercentualEmParalelo;
-        decimal? percentual = null;
-        if (sqlDoPercentual is not null && !emParalelo)
-            percentual = await _repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, cancellationToken);
-
-        // 7 e 8. O SQL, com o "hoje" (decide entre pcest e pchistest) e as regras da base da sessão.
-        var consulta = MontadorRentabilidade.Montar(pedido, acessos, hoje, new OpcoesDaMontagem(percentual, emParalelo, Hint(pedido), regras.DescontaCbsIbs));
-        var sql = regras.Aplicar(consulta.Sql);
-
-        // 9. A apuração: as colunas de agrupamento (texto) e as métricas que a sessão vê, lidas por nome.
-        IReadOnlyList<Coluna> colunas =
-        [
-            .. pedido.Agrupamentos.SelectMany(d => d.Colunas.Select((nome, i) =>
-                new Coluna(nome, CatalogoDeDimensoes.TituloDaColuna(d, i), TipoDeColuna.Texto, 0, null))),
-            .. consulta.Colunas,
-        ];
-        IReadOnlyList<object?[]> linhas;
-        if (emParalelo)
-            (percentual, linhas) = await ApurarEmParaleloAsync(sqlDoPercentual!, sql, colunas, cancellationToken);
-        else
-            linhas = await _repositorio.ApurarAsync(sql, colunas, cancellationToken);
-
-        return new ApuracaoDoPeriodo(
-            colunas, linhas, RodapeDaRentabilidade.Calcular(colunas, linhas),
-            // Com as 3 casas que o SQL recebeu ("0.000"): a tela mostra o número que entrou no %LB−%DE, não a divisão inteira.
-            acessos.VeDespesas ? LbMenosDespesas.Arredondar(percentual ?? 0m) : null,
-            consulta.EstoqueApuradoEm);
+        await using var aberta = leitura;
+        await leitura.AbrirAsync(cancellationToken);
+        var linhas = new PeriodoComparado(leitura.Colunas);
+        await foreach (var linha in leitura.LinhasAsync()) linhas.Guardar(linha);
+        var metricas = leitura.Colunas.Count(c => c.Tipo != TipoDeColuna.Texto);
+        return new Comparado(linhas, [.. leitura.Total().TakeLast(metricas)], leitura.PercentualDespesas, leitura.EstoqueApuradoEm);
     }
 
-    /// <summary>
-    /// O hint do faturamento: sai quando o período toca <see cref="OpcoesDaRentabilidade.MesesParaParalelizar"/> meses-calendário
-    /// ou mais; vai preso às tabelas do faturamento, com o grau e o liga/desliga do <see cref="OpcoesDeParalelismo"/>.
-    /// </summary>
-    private string Hint(PedidoRentabilidade p)
+    /// <summary>As linhas do principal, cada uma com o seu par; no fim, as que só o comparado tem.</summary>
+    private static async IAsyncEnumerable<(object?[] Linha, LinhaPronta Par)> LadoALado(LeituraDoPeriodo principal, PeriodoComparado? comparado)
     {
-        var meses = (p.Fim.Year - p.Inicio.Year) * 12 + p.Fim.Month - p.Inicio.Month + 1;
-        return _paralelismo is not null && _opcoes.MesesParaParalelizar > 0 && meses >= _opcoes.MesesParaParalelizar
-            ? _paralelismo.HintPara(meses, BlocosDaRentabilidade.ApelidosDoFaturamento)
-            : "";
-    }
-
-    /// <summary>
-    /// O %Desp e a apuração ao mesmo tempo (<see cref="AoMesmoTempo"/>), cada um na própria conexão, e o LB_DE calculado aqui.
-    /// </summary>
-    private async Task<(decimal? Percentual, IReadOnlyList<object?[]> Linhas)> ApurarEmParaleloAsync(
-        string sqlDoPercentual, string sql, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken)
-    {
-        // A conta precisa da RECEITA_LIQUIDA e do PERC_LB, que a sessão pode não ver (acesso 15): o que faltar é lido no fim
-        // da linha e não vai ao resultado.
-        List<Coluna> lidas = [.. colunas.Where(c => c.Chave != "LB_DE")];
-        lidas.AddRange(CatalogoDeColunas.Metricas.Where(m => m.Chave is "RECEITA_LIQUIDA" or "PERC_LB" && !lidas.Any(c => c.Chave == m.Chave)));
-
-        var (desp, apuradas) = await AoMesmoTempo.ExecutarAsync(
-            ct => _repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, ct),
-            ct => _repositorio.ApurarAsync(sql, lidas, ct),
-            cancellationToken);
-
-        int receita = lidas.FindIndex(c => c.Chave == "RECEITA_LIQUIDA"), lb = lidas.FindIndex(c => c.Chave == "PERC_LB");
-        var origem = colunas.Select(c => lidas.FindIndex(l => l.Chave == c.Chave)).ToArray(); // -1 = o LB_DE
-        var linhas = apuradas.Select(lida =>
-        {
-            object? lbDe = lida[receita] is decimal rl && lida[lb] is decimal percLb ? LbMenosDespesas.Calcular(rl, percLb, desp ?? 0m) : null;
-            return origem.Select(i => i < 0 ? lbDe : lida[i]).ToArray();
-        }).ToList();
-        return (desp, linhas);
+        await foreach (var linha in principal.LinhasAsync()) yield return (linha, comparado?.ParDe(linha) ?? default);
+        foreach (var soDele in comparado?.SoDoComparado() ?? []) yield return soDele;
     }
 
     /// <summary>
```

**Modificar** `api-new-kpi/Controllers/RentabilidadeController.cs`:

```diff
@@ -106,8 +106,8 @@ public sealed class RentabilidadeController : ControllerBase
     }
 
     /// <summary>
-    /// A apuração, em fluxo NDJSON (ESPECIFICACAO §4.1): <c>inicio</c>, <c>aguarde</c> a cada 15 s, e <c>resultado</c> ou
-    /// <c>falha</c>. Pode levar minutos.
+    /// A apuração, em fluxo NDJSON (ESPECIFICACAO_MUITAS_LINHAS §4.2): <c>inicio</c>, <c>cabecalho</c>, <c>linhas</c> em blocos e <c>fim</c>,
+    /// com o <c>aguarde</c> a cada 15 s de silêncio; ou <c>falha</c>, em qualquer ponto. Pode levar minutos.
     ///
     /// <para><b>Pedido inválido por si só</b> (sem período, sem agrupamento, dimensão fora do catálogo…) é 400 com a razão,
     /// antes de abrir o fluxo (§4.3). O que só se sabe com os acessos da sessão — lidos do banco — e o que falha na consulta
```

**Apagar** `api-new-kpi/Application/Features/Rentabilidade/JuncaoDosPeriodos.cs`

- [ ] **Passo 5: tirar o limite do código e da configuração.** O `appsettings.Development.json` e os `.env` são do Gabriel: não abrir. Uma
  chave que sobre neles é ignorada.

**Apagar** `api-new-kpi/Application/Features/Rentabilidade/LimiteDeLinhasException.cs`

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/OpcoesDaRentabilidade.cs`:

```diff
@@ -1,9 +1,9 @@
 namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;
 
 /// <summary>
-/// Seção <c>Rentabilidade</c> do appsettings: os ganhos de tempo que não mudam número, que nos padrões ficam desligados, e o limite
-/// de linhas, que nos padrões vale. As medições estão em <c>docs/rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md</c>, "Onde vai o
-/// tempo"; como ligar e reverter os ganhos, em <c>docs/plataforma/PARALELISMO.md</c>.
+/// Seção <c>Rentabilidade</c> do appsettings: os ganhos de tempo que não mudam número, que nos padrões ficam desligados. As medições
+/// estão em <c>docs/rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md</c>, "Onde vai o tempo"; como ligar e reverter, em
+/// <c>docs/plataforma/PARALELISMO.md</c>.
 /// </summary>
 public sealed class OpcoesDaRentabilidade
 {
@@ -24,20 +24,4 @@ public sealed class OpcoesDaRentabilidade
     /// num mês o hint não compensa.
     /// </summary>
     public int MesesParaParalelizar { get; set; } = 0;
-
-    /// <summary>
-    /// Quantas linhas uma apuração pode ter; <c>0</c> desliga. O resultado inteiro fica na memória da API, que é a mesma da DRE, e
-    /// agrupar por NF ou pedido em período longo dá centenas de milhares de linhas. Passou do limite, a leitura para e a tela diz o que
-    /// fazer: nunca sai resultado cortado.
-    /// </summary>
-    public int LimiteDeLinhas { get; set; } = 100_000;
-
-    /// <summary>Falha no boot se a configuração não presta, como a do token (<see cref="Autenticacao.OpcoesDeToken.Validar"/>).</summary>
-    public void Validar()
-    {
-        if (LimiteDeLinhas < 0)
-            throw new InvalidOperationException(
-                $"Rentabilidade:LimiteDeLinhas está {LimiteDeLinhas}. Use 0 para desligar o limite, ou um número positivo de linhas " +
-                "(no appsettings ou na variável de ambiente Rentabilidade__LimiteDeLinhas).");
-    }
 }
```

**Modificar** `api-new-kpi/Application/Features/Rentabilidade/RentabilidadeModule.cs`:

```diff
@@ -18,9 +18,7 @@ public sealed class RentabilidadeModule : IModuleInstaller
         services.TryAddSingleton(TimeProvider.System);
 
         // Lida uma vez no boot, como a seção Oracle: mudar exige reiniciar.
-        var opcoes = configuration.GetSection(OpcoesDaRentabilidade.Secao).Get<OpcoesDaRentabilidade>() ?? new OpcoesDaRentabilidade();
-        opcoes.Validar();
-        services.AddSingleton(opcoes);
+        services.AddSingleton(configuration.GetSection(OpcoesDaRentabilidade.Secao).Get<OpcoesDaRentabilidade>() ?? new OpcoesDaRentabilidade());
 
         services.AddScoped<IRentabilidadeRepository, RentabilidadeRepository>();
         services.AddScoped<RentabilidadeService>();
```

**Modificar** `api-new-kpi/appsettings.json`:

```diff
@@ -227,7 +227,7 @@
   },
 
   // ─── RENTABILIDADE (9815 › 2.3) ─────────────────────────────────────────────────────────────
-  // Tempo e proteção da tela; nenhuma muda número. As medições estão em
+  // Ganhos de tempo; nenhum muda número. As medições estão em
   // docs/rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md.
   "Rentabilidade": {
     // Roda a consulta do %Desp ao mesmo tempo que a principal.
@@ -245,12 +245,7 @@
     // A partir de quantos meses no período o faturamento da Rentabilidade usa os processos de
     // Oracle:GrauDeParalelismo. 0 DESLIGA só na Rentabilidade. 3 é o valor medido: em um mês não compensa, e
     // dois não foi medido. No Docker: RENTABILIDADE_MESES_PARA_PARALELIZAR.
-    "MesesParaParalelizar": 3,
-
-    // O máximo de linhas de uma apuração. Passou disso, ela para, e a tela diz o que fazer; nunca sai
-    // resultado cortado. Protege a memória da API, que guarda o resultado inteiro e é a mesma da DRE.
-    // 0 DESLIGA o limite; negativo impede a API de subir. No Docker: RENTABILIDADE_LIMITE_DE_LINHAS.
-    "LimiteDeLinhas": 100000
+    "MesesParaParalelizar": 3
   }
 
   // ─── LOGIN (Jwt) ────────────────────────────────────────────────────────────────────────────
```

**Modificar** `api-new-kpi/appsettings.example.json`:

```diff
@@ -133,14 +133,11 @@
   //                       por apuração. false roda um depois do outro. Desligada até ser medida com o rt24.
   // MesesParaParalelizar  a partir de quantos meses o faturamento da Rentabilidade usa os processos de
   //                       Oracle:GrauDeParalelismo. 0 desliga só na Rentabilidade.
-  // LimiteDeLinhas        o máximo de linhas de uma apuração. Passou disso, ela para, e a tela diz o que fazer;
-  //                       nunca sai resultado cortado. 0 desliga o limite.
   //
   // "Rentabilidade": {
   //   "PercentualEmParalelo": true,
   //   "PeriodosEmParalelo": false,
-  //   "MesesParaParalelizar": 3,
-  //   "LimiteDeLinhas": 100000
+  //   "MesesParaParalelizar": 3
   // },
 
   // ─── LOG ────────────────────────────────────────────────────────────────────────────────────
```

**Modificar** `docker-compose.yml`:

```diff
@@ -21,8 +21,6 @@ services:
       Rentabilidade__PercentualEmParalelo: ${RENTABILIDADE_PERCENTUAL_EM_PARALELO:-true}
       Rentabilidade__PeriodosEmParalelo: ${RENTABILIDADE_PERIODOS_EM_PARALELO:-false}
       Rentabilidade__MesesParaParalelizar: ${RENTABILIDADE_MESES_PARA_PARALELIZAR:-3}
-      # O teto de linhas de uma apuração (docs/plataforma/DEPLOY_DOCKER.md).
-      Rentabilidade__LimiteDeLinhas: ${RENTABILIDADE_LIMITE_DE_LINHAS:-100000}
       # As colunas calculadas da Rentabilidade, por base. Ligadas, GRAVAM na TAB_GER_FORMULA, a
       # mesma tabela da 9815. O padrão daqui ganha do appsettings.json: mude os dois juntos.
       Bases__Epoca__ColunasCalculadas: ${COLUNAS_CALCULADAS_EPOCA:-false}
```

**Modificar** `.env.docker.example`:

```diff
@@ -49,10 +49,6 @@ RENTABILIDADE_PERIODOS_EM_PARALELO=false
 # GRAU_DE_PARALELISMO. 3 e o medido; 0 DESLIGA. Ver docs/plataforma/PARALELISMO.md.
 RENTABILIDADE_MESES_PARA_PARALELIZAR=3
 
-# Rentabilidade: quantas linhas uma apuracao pode ter. Acima disso ela para e a tela
-# diz o que fazer; nunca sai resultado cortado. 0 DESLIGA. Ver docs/plataforma/DEPLOY_DOCKER.md.
-RENTABILIDADE_LIMITE_DE_LINHAS=100000
-
 # Colunas calculadas da Rentabilidade (a "Col Calculada" da 9815), por base. true mostra
 # o botao; false esconde. CUIDADO: ligadas, gravam na TAB_GER_FORMULA, a MESMA tabela da
 # 9815 - no banco de producao, criar ou apagar na web muda la tambem. O usuario do Oracle
```

- [ ] **Passo 6: rodar e ver passar.** Todos os que passam pelo serviço, e os que provam que o SQL não mudou uma letra.

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt37 rt12 rt16 rt25 rt32 rt11 rt13 rt28
```

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt01 rt02 rt03 rt04 rt05 rt06 rt07 rt08 rt09 rt10
```

Esperado: `saída 0` em todos. O `rt25` já trazia um aviso de compilação `CS8602`, que não é desta entrega.

- [ ] **Passo 7: checkpoint.** `git status --short`, com os dois arquivos apagados. Mensagem, se houver commit:
  `feat(rentabilidade): mandar as linhas em blocos, sem limite`.

### Tarefa 4: os scripts que falam com a API

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/`: `rt14_autoteste.mjs`, `_apurar.mjs`, `rt14_numeros_contra_9815.mjs`

**Interfaces:**
- Consome: os pacotes da tarefa 3.
- Produz: `juntador()`, em `_apurar.mjs`: devolve quem recebe um pacote por vez e responde o resultado no `fim`, **na forma antiga**
  (`{ colunas, linhas, rodape, percentualDespesas, …, comparacao }`), ou `null` antes. É por isso que `rt14`, `rt24`, `rt27`, `rt30` e
  `rt33` comparam sem mudar nada.

- [ ] **Passo 1: escrever o teste que falha.** Os pacotes juntados, um bloco perdido e a conexão que cai no meio.

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt14_autoteste.mjs`:

```diff
@@ -10,11 +10,15 @@
  *      cada cabeçalho das planilhas casa com o catálogo de colunas e de dimensões da API (lidos do C#);
  *   3. perturbações no R01 que devem dar DIVERGE com a mensagem certa (linha a menos, linha a mais, valor 0,01 fora,
  *      rodapé errado, coluna-chave ausente) e as que NÃO devem (0,004 de ruído; rótulo Ven./Fat.; coluna só de um lado);
- *   4. os tempos do monitor (R01 tem duas apurações; R39 é um monitor para quatro).
+ *   4. os tempos do monitor (R01 tem duas apurações; R39 é um monitor para quatro);
+ *   5. os pacotes da apuração, que o `_apurar.mjs` junta para este script e para os outros que chamam a API.
  */
 import assert from "node:assert/strict";
+import { once } from "node:events";
 import fs from "node:fs";
+import http from "node:http";
 import path from "node:path";
+import { juntador } from "./_apurar.mjs";
 import {
   colunasChave, colunasDeAgrupamento, compararResultado, descontoQueA9815NaoFaz, lerCatalogoDeColunas, lerDimensoes, lerTsv,
   normalizarChave, normalizarRotulo, parseNumero, referenciaDe, serialParaIso, temposDoMonitor, textoDaDivergencia,
@@ -315,6 +319,43 @@ confere(descontoQueA9815NaoFaz([...catalogo, { chave: "VLCBS_LIQ" }])?.includes(
 }
 igual(descontoQueA9815NaoFaz(catalogo), null, "sem ela, compara");
 
+// ── 3c. os pacotes da apuração, juntados (ESPECIFICACAO_MUITAS_LINHAS §4.2) ──
+{
+  const { colunas, linhas, rodape } = novo();
+  const inteiro = { colunas, percentualDespesas: 33.516, linhas, rodape, comparacao: null };
+  const juntar = (quantidade, comparado) => {
+    const blocos = [0, 100, 200].map((de) => ({ linhas: linhas.slice(de, de + 100), comparado: comparado?.linhas.slice(de, de + 100) ?? null }));
+    const um = juntador();
+    return [
+      { tipo: "inicio", dados: {} },
+      { tipo: "cabecalho", dados: { colunas, percentualDespesas: 33.516, total: null, comparacao: comparado ? { percentualDespesas: 31.2 } : null } },
+      { tipo: "aguarde", dados: { segundos: 15 } },
+      ...blocos.map((dados) => ({ tipo: "linhas", dados })),
+      { tipo: "fim", dados: { quantidade, rodape, rodapeDoComparado: comparado?.rodape ?? null } },
+    ].map(um);
+  };
+  const respostas = juntar(275);
+  igual(respostas.slice(0, -1), [null, null, null, null, null, null], "antes do fim, nada");
+  igual(respostas.at(-1), inteiro, "275 linhas em três blocos: o resultado inteiro, na ordem");
+  const comparado = { linhas: linhas.map((l) => l.slice(2).reverse()), rodape: rodape.slice(2) };
+  igual(juntar(275, comparado).at(-1), { ...inteiro, comparacao: { percentualDespesas: 31.2, ...comparado } }, "e as métricas do comparado, na mesma ordem");
+  assert.throws(() => juntar(276), /o fim diz 276 linhas, e vieram 275/, "faltou um bloco: não passa por resultado");
+  conferencias++;
+
+  // Uma API de mentira que cai depois do primeiro bloco: o script para na hora, em vez de esperar os 20 minutos.
+  const servidor = http.createServer((pedido, resposta) => {
+    if (pedido.url === "/api/auth/login") return resposta.end(JSON.stringify({ dados: { token: "ensaio" } }));
+    resposta.write(`${JSON.stringify({ tipo: "linhas", dados: { linhas: [[1]], comparado: null } })}\n`, () => resposta.destroy());
+  }).listen(0, "127.0.0.1");
+  await once(servidor, "listening");
+  Object.assign(process.env, { API_URL: `http://127.0.0.1:${servidor.address().port}`, KPI_LOGIN: "ensaio", KPI_SENHA: "ensaio" });
+  const { apurar, entrar } = await import("./_apurar.mjs?caiu");
+  await entrar();
+  const erro = await Promise.race([apurar({}).catch((e) => e.message), new Promise((r) => { setTimeout(r, 5_000, "continuou esperando"); })]);
+  igual(erro, "a conexão caiu no meio da resposta", "a conexão cortada no meio");
+  servidor.close();
+}
+
 // ── 4. o monitor ──
 {
   const t = (r, indice) => temposDoMonitor(fs.readFileSync(r, "utf8"), indice);
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt14_autoteste; grep -m1 "SyntaxError" "$TEMP/rt14_autoteste.txt"
```

Esperado: `saída 1`, com `does not provide an export named 'juntador'`.

- [ ] **Passo 3: a junção num lugar só.**

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/_apurar.mjs`:

```diff
@@ -1,8 +1,8 @@
 /**
- * O login e a chamada da apuração para os scripts que falam com a API real (rt24 e rt27).
+ * O login, a chamada da apuração e a junção dos pacotes dela, para os scripts que falam com a API real.
  *
  * A credencial vem de KPI_LOGIN e KPI_SENHA, nunca de argumento, e nunca é impressa. A chamada vai em `node:http`: o `fetch` do
- * Node desiste sozinho em 300 s. O tempo é o do envio do POST ao pacote `resultado`.
+ * Node desiste sozinho em 300 s. O tempo é o do envio do POST ao pacote `fim`.
  */
 import http from "node:http";
 
@@ -25,6 +25,26 @@ export async function entrar() {
   }
 }
 
+/**
+ * Junta os pacotes da apuração (ESPECIFICACAO_MUITAS_LINHAS §4.2) num resultado só. Devolve quem recebe um pacote por vez: ele responde com
+ * o resultado no `fim`, e com `null` antes. Quantidade diferente da que o `fim` diz é exceção.
+ */
+export function juntador() {
+  let cabecalho;
+  const linhas = [], doComparado = [];
+  return ({ tipo, dados }) => {
+    if (tipo === "cabecalho") cabecalho = dados;
+    if (tipo === "linhas") {
+      for (const l of dados.linhas) linhas.push(l);
+      for (const l of dados.comparado ?? []) doComparado.push(l);
+    }
+    if (tipo !== "fim") return null;
+    if (linhas.length !== dados.quantidade) throw new Error(`o fim diz ${dados.quantidade} linhas, e vieram ${linhas.length}`);
+    const { total: _, comparacao, ...resto } = cabecalho;
+    return { ...resto, linhas, rodape: dados.rodape, comparacao: comparacao && { ...comparacao, linhas: doComparado, rodape: dados.rodapeDoComparado } };
+  };
+}
+
 /**
  * Apura e devolve `{ resultado, segundos }`. Recusa, falha, conexão caída ou 20 minutos sem resultado viram exceção com a razão.
  * Se a sessão venceu no meio da rodada, entra de novo uma vez.
@@ -55,13 +75,17 @@ function pedir(corpo, token) {
       (res) => {
         res.setEncoding("utf8");
         let resto = "";
+        const juntar = juntador();
         const pacote = (linha) => {
           if (!linha.trim()) return;
           const p = JSON.parse(linha);
-          if (p.tipo === "resultado") {
+          if (p.tipo === "falha") return falhar(p.dados?.mensagem ?? "falha sem mensagem");
+          try {
+            const resultado = juntar(p);
+            if (!resultado) return;
             clearTimeout(relogio);
-            resolver({ resultado: p.dados, segundos: (performance.now() - t0) / 1000 });
-          } else if (p.tipo === "falha") falhar(p.dados?.mensagem ?? "falha sem mensagem");
+            resolver({ resultado, segundos: (performance.now() - t0) / 1000 });
+          } catch (e) { falhar(e.message); }
         };
         res.on("data", (parte) => {
           resto += parte;
@@ -79,6 +103,7 @@ function pedir(corpo, token) {
           try { msg = JSON.parse(resto).mensagem ?? msg; } catch { /* fica o texto cru */ }
           falhar(`HTTP ${res.statusCode}: ${msg}`, res.statusCode);
         });
+        res.on("error", () => falhar("a conexão caiu no meio da resposta")); // cortada no meio, a resposta não emite `end`
       },
     );
     req.on("error", (e) => falhar(e.code ?? e.message));
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt14_numeros_contra_9815.mjs`:

```diff
@@ -5,7 +5,7 @@
  *   node docs/rotinas/9815-rentabilidade/validacao/rt14_numeros_contra_9815.mjs --rotulo fiel
  *
  * Para cada cenário do `cenarios.json`, o script manda o corpo da apuração para `POST /api/rentabilidade/apuracao`,
- * lê o fluxo NDJSON até o pacote `resultado` e compara com o `export.tsv` da 9815 (o que o rt00 gera a partir
+ * lê o fluxo NDJSON até o pacote `fim` e compara com o `export.tsv` da 9815 (o que o rt00 gera a partir
  * dos .xlsx de `referencia-oficial/`; sem ele, rode o rt00 antes).
  *
  * ESTE SCRIPT FALA COM A API REAL, e a API fala com o Oracle da base escolhida. Quem o roda é o Gabriel.
@@ -32,7 +32,7 @@
  *   ESPERADO (divergência aprovada nº 4)   o R11, enquanto a web devolver zero linhas (DIVERGENCIAS.md)
  *   SEM REFERÊNCIA           não há `export.tsv` (R43, R47+): não chama a API
  *   RECUSADO: <razão>        a API devolveu 400/401/403 ou o pacote `falha`; conta como falha
- *   TEMPO ESGOTADO           20 minutos sem `resultado`; conta como falha
+ *   TEMPO ESGOTADO           20 minutos sem o `fim`; conta como falha
  *   ERRO: <razão>            a conexão caiu; conta como falha
  *   (o `cenarios.json` não marca recusa esperada: se um cenário passar a ser recusado de propósito, ele sairá aqui
  *    como RECUSADO e é preciso decidir se entra na lista de exceções)
@@ -42,7 +42,7 @@
  *
  * Comparação (decisão do controlador): casa as linhas pela 1ª coluna de cada dimensão do cenário (o código; texto com trim,
  * número sem zeros à esquerda); meio centavo nos valores; nos percentuais e colunas de 3+ casas, meia unidade da última casa
- * exibida. O rodapé que a API calculou também é comparado. Tempo: do envio do POST ao pacote `resultado`.
+ * exibida. O rodapé que a API calculou também é comparado. Tempo: do envio do POST ao pacote `fim`.
  *
  * Saída: 0 só se nenhum cenário divergir, vier VAZIO (zero linhas nos dois lados), for recusado, estourar o tempo ou der erro.
  * Reprova também: coluna NUMÉRICA da planilha sem par na web, planilha sem linha de rodapé e célula não numérica.
@@ -50,6 +50,7 @@
 import fs from "node:fs";
 import http from "node:http";
 import path from "node:path";
+import { juntador } from "./_apurar.mjs";
 import {
   colunasChave, compararResultado, descontoQueA9815NaoFaz, lerDimensoes, lerTsv, referenciaDe, temposDoMonitor, textoDaDivergencia,
 } from "./_rt14_comparar.mjs";
@@ -146,7 +147,7 @@ O tempo que cada cenário leva na rotina Delphi e na web, lado a lado: a medida
 | **9815 · principal** | o \`Elapsed time\` da consulta principal (\`select '' as Rank …\`) no monitor de SQL da rotina |
 | **9815 · %Desp** | o \`Elapsed time\` da consulta do percentual de despesas (\`SELECT decode(Sum(NVL(VLVENDA,0) …\`), que a 9815 roda **antes**, em série |
 | **9815 · total** | principal + %Desp: o que o usuário esperou na tela, fora o desenho da grade |
-| **Web fiel** | \`validacao/tempos/fiel.tsv\`: do envio do POST ao pacote \`resultado\`, com a consulta fiel à 9815 (tarefa 14). Em branco até a rodada ser feita |
+| **Web fiel** | \`validacao/tempos/fiel.tsv\`: do envio do POST ao fim da resposta, com a consulta fiel à 9815 (tarefa 14). Em branco até a rodada ser feita |
 | **Web final** | \`validacao/tempos/final.tsv\`, a mesma medida com a configuração final (\`rt14 --rotulo final\`, tarefa 18). Em branco até a rodada ser feita. **Ela não exercita o hint:** com o limiar em 3, só o R58 tem três meses, e o login do Gabriel o recusa (403, filial 24); a coluna mede o efeito do %Desp em paralelo, mais o ruído, e a prova do hint em três meses é a rt16c |
 | **Ganho (s) · Ganho (%)** | Web fiel − Web final, em segundos e em % da Web fiel. Negativo é mais lento. Em branco se faltar um dos dois |
 
@@ -230,13 +231,19 @@ async function apurar(corpo) {
           return;
         }
         let resto = "";
+        const juntar = juntador();
         const pacote = (linha) => {
           if (!linha.trim()) return;
           let p;
           try { p = JSON.parse(linha); } catch { return fim({ tipo: "erro", razao: `linha do fluxo não é JSON: ${linha.slice(0, 120)}` }); }
           if (p.tipo === "aguarde") process.stdout.write(".");
-          else if (p.tipo === "resultado") { fim({ tipo: "resultado", resultado: p.dados, segundos: (performance.now() - t0) / 1000 }); req.destroy(); }
           else if (p.tipo === "falha") fim({ tipo: "recusado", razao: p.dados?.mensagem ?? "falha sem mensagem" });
+          else {
+            try {
+              const resultado = juntar(p);
+              if (resultado) { fim({ tipo: "resultado", resultado, segundos: (performance.now() - t0) / 1000 }); req.destroy(); }
+            } catch (e) { fim({ tipo: "erro", razao: e.message }); }
+          }
         };
         res.on("data", (parte) => {
           resto += parte;
@@ -244,7 +251,8 @@ async function apurar(corpo) {
           resto = partes.pop();
           partes.forEach(pacote);
         });
-        res.on("end", () => { pacote(resto); fim({ tipo: "erro", razao: "o fluxo terminou sem `resultado` nem `falha`" }); });
+        res.on("end", () => { pacote(resto); fim({ tipo: "erro", razao: "o fluxo terminou sem `fim` nem `falha`" }); });
+        res.on("error", () => fim({ tipo: "erro", razao: "a conexão caiu no meio da resposta" })); // cortada no meio, a resposta não emite `end`
       },
     );
     req.on("error", (e) => fim({ tipo: "erro", razao: e.code ?? e.message }));
```

- [ ] **Passo 4: rodar e ver passar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt14_autoteste rt27_autoteste
```

Esperado: `saída 0` nos dois.

- [ ] **Passo 5: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `test(rentabilidade): juntar os pacotes da apuração nos scripts`.

### Tarefa 5: as linhas guardadas por coluna

**Arquivos:**
- Criar: `docs/rotinas/9815-rentabilidade/validacao/_linhas.mjs`, `rt38_linhas_na_tela.mjs`
- Criar: `client-new-kpi/lib/rentabilidade/linhas.ts`
- Modificar: `client-new-kpi/lib/rentabilidade/ordenacao.ts`

**Interfaces:**
- Produz, em `linhas.ts`:
  - `interface Linhas { readonly total: number; readonly colunas: readonly ColunaGuardada[] }`;
  - `interface ColunaGuardada { valor(linha: number): CelulaRentabilidade; chaves(): Float64Array; amostra(): readonly CelulaRentabilidade[] }`: a
    célula; o número pelo qual a coluna ordena; e o que basta medir para saber a largura;
  - `colunaDeNumeros(valores: Float64Array): ColunaGuardada`, para uma coluna já calculada;
  - `class LinhasChegando(colunas)`, com `total`, `juntar(bloco)` e `fechar(): Linhas`;
  - `deListas(colunas, linhas): Linhas`, de uma lista pronta.
- Produz, em `ordenacao.ts`: `vazio(v)` e `comparar(a, b)`, que já existiam, exportados.
- Nos testes, `_linhas.mjs`: `guardado(resultado)` e `emListas(linhas, posicoes?)`.

- [ ] **Passo 1: escrever o teste que falha.** A célula volta como veio, em qualquer divisão de blocos; e a memória: 300 mil linhas e 41
  colunas em menos de 100 MB.

**Criar** `docs/rotinas/9815-rentabilidade/validacao/_linhas.mjs`:

```js
/** As linhas nos testes: escritas em listas, que se leem melhor, e guardadas como a tela as guarda (`lib/rentabilidade/linhas.ts`). */
import { deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";

/** O resultado com as linhas guardadas por coluna. As do período comparado só têm as métricas. */
export const guardado = (resultado) => ({
  ...resultado,
  linhas: deListas(resultado.colunas, resultado.linhas),
  ...(resultado.comparacao && {
    comparacao: { ...resultado.comparacao, linhas: deListas(resultado.colunas.filter((c) => c.tipo !== "texto"), resultado.comparacao.linhas) },
  }),
});

/** De volta em listas: todas as linhas, ou só as das `posicoes`, na ordem delas. */
export const emListas = (linhas, posicoes = Array.from({ length: linhas.total }, (_, l) => l)) =>
  Array.from(posicoes, (l) => linhas.colunas.map((c) => c.valor(l)));
```

**Criar** `docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs`:

```js
/**
 * rt38 — as linhas na tela, sem navegador e sem API (ESPECIFICACAO_MUITAS_LINHAS §4): como o navegador as guarda.
 *
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import v8 from "node:v8";
import vm from "node:vm";
import { LinhasChegando, colunaDeNumeros, deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";
import { emListas } from "./_linhas.mjs";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const col = (chave, tipo, casas = 2) => ({ chave, rotulo: chave, tipo, casas });
const NOME = col("RCA", "texto", 0);
const CODIGO = col("CODRCA", "texto", 0);
const VALOR = col("RECEITA_LIQUIDA", "valor");

// ── A célula volta como veio ───────────────────────────────────────────────────────────────
{
  const colunas = [CODIGO, NOME, VALOR];
  const linhas = [[7, "ANA", 1.5], ["7", "BIA", -2], [null, "ANA", null], [4.5, "", 0], ["2026-11-30", null, 1e12]];
  eq(emListas(deListas(colunas, linhas)), linhas, "número, texto, vazio, data e o 7 ao lado do \"7\"");
  eq(emListas(deListas(colunas, [])), [], "nenhuma linha");
  eq(deListas(colunas, []).colunas.length, 3, "… mas as colunas existem");
  eq(deListas(colunas, linhas).colunas[2].valor(99), null, "linha que não existe: vazio");
  eq(emListas(deListas(colunas, [[1, "ANA"]])), [[1, "ANA", null]], "linha mais curta que as colunas: vazio no que falta");
}

// ── Em blocos ──────────────────────────────────────────────────────────────────────────────
{
  const colunas = [CODIGO, NOME, VALOR];
  // O código é número até a linha 4.500 e só então aparece um com letra; o nome começa vazio.
  const linha = (i) => [i === 4500 ? "X-1" : i, i < 2100 ? null : `RCA ${i % 7}`, i % 11 === 0 ? null : (i - 3000) / 4];
  const todas = Array.from({ length: 5001 }, (_, i) => linha(i));
  const chegando = new LinhasChegando(colunas);
  chegando.juntar(todas.slice(0, 2000));
  const previa = chegando.fechar();
  for (let i = 2000; i < todas.length; i += 2000) chegando.juntar(todas.slice(i, i + 2000));
  eq(chegando.total, 5001, "conta as linhas que chegaram");
  eq(emListas(chegando.fechar()), todas, "5.001 linhas em três blocos, com a coluna virando texto no último");
  eq([previa.total, emListas(previa)], [2000, todas.slice(0, 2000)], "a prévia tirada no primeiro bloco não muda com os outros");
  eq(previa.colunas[0].amostra(), [1999, 0], "nem o que ela diz da largura");
}

// ── O que mede a coluna ────────────────────────────────────────────────────────────────────
{
  const amostra = (coluna, valores) => deListas([coluna], valores.map((v) => [v])).colunas[0].amostra();
  eq(amostra(VALOR, [5, -300, null, 40]), [40, -300], "número: o maior e o menor");
  eq(amostra(VALOR, [null, null]), [], "só vazios: nada");
  eq(amostra(NOME, ["BIA", "ANA", null, "BIA", ""]), ["BIA", "ANA"], "texto: cada um uma vez, sem os vazios");
  eq(amostra(CODIGO, [4.25, 12]), [4.25, 12], "decimal numa coluna de texto (%ICMS): cada um, porque 4,25 é mais comprido que 12");
}

// ── A ordem da coluna ──────────────────────────────────────────────────────────────────────
{
  const chaves = (coluna, valores) => Array.from(deListas([coluna], valores.map((v) => [v])).colunas[0].chaves());
  eq(chaves(VALOR, [5, null, -300]), [5, NaN, -300], "número: ele mesmo, e NaN no vazio");
  eq(chaves(NOME, ["Zebra", "abelha", null, "Ábaco", "abelha", ""]), [2, 1, NaN, 0, 1, NaN], "texto: o lugar em pt-BR, o mesmo para o mesmo texto");
  eq(chaves(CODIGO, ["10", "9", 100, "9"]), [1, 0, 2, 0], "códigos misturados: como número");
}

// ── Uma coluna já calculada ────────────────────────────────────────────────────────────────
{
  const calculada = colunaDeNumeros(Float64Array.of(3, NaN, -8));
  eq([0, 1, 2].map((l) => calculada.valor(l)), [3, null, -8], "o que não tem resultado é vazio");
  eq([calculada.amostra(), colunaDeNumeros(Float64Array.of(NaN)).amostra()], [[3, -8], []], "e mede como as outras");
}

// ── A memória ──────────────────────────────────────────────────────────────────────────────
{
  v8.setFlagsFromString("--expose_gc");
  const limpar = vm.runInNewContext("gc");
  const ocupada = () => {
    limpar();
    const m = process.memoryUsage();
    return (m.heapUsed + m.arrayBuffers) / 1e6;
  };
  const colunas = [CODIGO, NOME, CODIGO, NOME, ...Array.from({ length: 27 }, () => VALOR)];
  const antes = ocupada();
  const chegando = new LinhasChegando(colunas);
  const inicio = performance.now();
  for (let bloco = 0; bloco < 150; bloco++) {
    chegando.juntar(Array.from({ length: 2000 }, (_, i) => {
      const l = bloco * 2000 + i;
      return [l % 9000, `CLIENTE ${l % 9000}`, l % 4000, `PRODUTO ${l % 4000}`, ...Array.from({ length: 27 }, (_, c) => l / (c + 3))];
    }));
  }
  const linhas = chegando.fechar();
  const tempo = performance.now() - inicio;
  const megas = ocupada() - antes;
  eq([linhas.total, linhas.colunas[1].valor(299_999), linhas.colunas[4].valor(299_999)], [300_000, "CLIENTE 2999", 299_999 / 3], "300 mil linhas");
  console.log(`  (300 mil linhas de 31 colunas: ${megas.toFixed(0)} MB, guardadas em ${tempo.toFixed(0)} ms)`);
  ok(megas < 90, `300 mil linhas em menos de 90 MB: ${megas.toFixed(0)} MB`);
}

console.log(`✓ rt38 passou — ${n} conferências`);
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt38; grep -m1 "ERR_MODULE_NOT_FOUND\]" "$TEMP/rt38.txt"
```

Esperado: `saída 1`, sem o módulo `lib/rentabilidade/linhas.ts`.

- [ ] **Passo 3: as linhas guardadas.**

**Modificar** `client-new-kpi/lib/rentabilidade/ordenacao.ts`:

```diff
@@ -23,9 +23,9 @@ const CHAVE_PADRAO = "RECEITA_LIQUIDA";
 /** Uma instância só: `localeCompare` cria um colador a cada chamada, e são milhares. */
 const COLADOR = new Intl.Collator("pt-BR", { numeric: true });
 
-const vazio = (v: CelulaRentabilidade | undefined): boolean => v === null || v === undefined || v === "";
+export const vazio = (v: CelulaRentabilidade | undefined): boolean => v === null || v === undefined || v === "";
 
-function comparar(a: string | number, b: string | number): number {
+export function comparar(a: string | number, b: string | number): number {
   if (typeof a === "number" && typeof b === "number") return a - b;
   // Texto em pt-BR, com os números dentro dele comparados como número: `Á` fica junto de `A`, e
   // as datas ISO ("2026-11-05" < "2026-11-30") e os códigos que vierem como texto ordenam certo.
```

**Criar** `client-new-kpi/lib/rentabilidade/linhas.ts`:

```ts
import { comparar, vazio } from "@/lib/rentabilidade/ordenacao";
import type { CelulaRentabilidade, ColunaRentabilidade } from "@/types/rentabilidade";

/**
 * As linhas do resultado guardadas por coluna (ESPECIFICACAO_MUITAS_LINHAS §4.5): o número ocupa 8 bytes, e o texto é uma referência a
 * uma lista sem repetição. Quem quer uma célula a pede pela linha e pela coluna; quem quer outra ordem usa uma lista de posições, sem
 * copiar linha nenhuma. Puro, para o `rt38` provar sem navegador.
 */

export interface ColunaGuardada {
  /** A célula, como a API a mandou. */
  valor(linha: number): CelulaRentabilidade;
  /** Um número por linha, na ordem em que a coluna se ordena; `NaN` é o vazio. */
  chaves(): Float64Array;
  /** As células que bastam para medir a coluna, sem as vazias: cada texto diferente, ou o maior e o menor número. */
  amostra(): readonly CelulaRentabilidade[];
}

export interface Linhas {
  readonly total: number;
  readonly colunas: readonly ColunaGuardada[];
}

class Numeros implements ColunaGuardada {
  private readonly valores: Float64Array;
  private readonly maior: number;
  private readonly menor: number;

  constructor(valores: Float64Array, maior: number, menor: number) {
    this.valores = valores;
    this.maior = maior;
    this.menor = menor;
  }

  valor(linha: number): number | null {
    const v = this.valores[linha];
    return v === undefined || Number.isNaN(v) ? null : v;
  }

  chaves(): Float64Array {
    return this.valores;
  }

  amostra(): number[] {
    return this.maior === -Infinity ? [] : [this.maior, this.menor];
  }
}

class Textos implements ColunaGuardada {
  private readonly indices: Uint32Array;
  private readonly lista: readonly CelulaRentabilidade[];

  constructor(indices: Uint32Array, lista: readonly CelulaRentabilidade[]) {
    this.indices = indices;
    this.lista = lista;
  }

  valor(linha: number): CelulaRentabilidade {
    return this.lista[this.indices[linha]!] ?? null;
  }

  /** Só a lista sem repetição é comparada como texto, que é o que custa caro; as linhas levam o lugar dela. */
  chaves(): Float64Array {
    const texto = (i: number) => this.lista[i] as string | number;
    const emOrdem = this.lista.flatMap((v, i) => (vazio(v) ? [] : [i])).sort((a, b) => comparar(texto(a), texto(b)));
    const lugares = new Float64Array(this.lista.length).fill(NaN);
    let lugar = 0;
    emOrdem.forEach((i, k) => {
      if (k > 0 && comparar(texto(emOrdem[k - 1]!), texto(i)) !== 0) lugar++;
      lugares[i] = lugar;
    });
    const chaves = new Float64Array(this.indices.length);
    for (let l = 0; l < chaves.length; l++) chaves[l] = lugares[this.indices[l]!]!;
    return chaves;
  }

  amostra(): readonly CelulaRentabilidade[] {
    return this.lista.filter((v) => !vazio(v));
  }
}

/** Uma coluna já calculada, com `NaN` onde não há resultado. */
export function colunaDeNumeros(valores: Float64Array): ColunaGuardada {
  let maior = -Infinity;
  let menor = Infinity;
  for (const v of valores) {
    if (v > maior) maior = v;
    if (v < menor) menor = v;
  }
  return new Numeros(valores, maior, menor);
}

/** O espaço com que uma coluna começa: o primeiro bloco da API. */
const PRIMEIRO_BLOCO = 2_000;

/**
 * Uma coluna enquanto as linhas chegam. Toda coluna começa como número e vira texto no primeiro que aparecer: o código que só tem
 * algarismos continua ocupando 8 bytes. Um decimal numa coluna de agrupamento (%ICMS) também a vira: ali a largura depende de cada
 * valor (4,25 é mais comprido que 12).
 */
class ColunaChegando {
  private readonly deAgrupamento: boolean;
  private numeros = new Float64Array(PRIMEIRO_BLOCO);
  private maior = -Infinity;
  private menor = Infinity;
  private indices: Uint32Array | null = null;
  private readonly lista: CelulaRentabilidade[] = [];
  /** O `Map` já separa o número 7 do texto "7". */
  private readonly lugarDe = new Map<CelulaRentabilidade, number>();

  constructor(deAgrupamento: boolean) {
    this.deAgrupamento = deAgrupamento;
  }

  juntar(bloco: readonly (readonly CelulaRentabilidade[])[], coluna: number, inicio: number) {
    this.crescer(inicio + bloco.length);
    bloco.forEach((linha, i) => {
      const v = linha[coluna] ?? null;
      if (this.indices === null && typeof v !== "string" && !(this.deAgrupamento && v !== null && !Number.isInteger(v))) {
        this.numeros[inicio + i] = v ?? NaN;
        if (v !== null && v > this.maior) this.maior = v;
        if (v !== null && v < this.menor) this.menor = v;
        return;
      }
      this.indices ??= this.virarTexto(inicio + i);
      this.indices[inicio + i] = this.lugar(v);
    });
  }

  /** O vetor sem sobra passa a ser também o daqui: não há duas cópias, e o próximo bloco já escreve em outro, maior. */
  fechar(total: number): ColunaGuardada {
    if (this.indices === null) {
      this.numeros = this.numeros.slice(0, total);
      return new Numeros(this.numeros, this.maior, this.menor);
    }
    this.indices = this.indices.slice(0, total);
    return new Textos(this.indices, this.lista.slice());
  }

  private crescer(linhas: number) {
    const atual = this.indices ?? this.numeros;
    if (linhas <= atual.length) return;
    const espaco = Math.max(linhas, Math.ceil(atual.length * 1.5));
    if (this.indices === null) {
      const maior = new Float64Array(espaco);
      maior.set(this.numeros);
      this.numeros = maior;
    } else {
      const maior = new Uint32Array(espaco);
      maior.set(this.indices);
      this.indices = maior;
    }
  }

  private virarTexto(linhas: number): Uint32Array {
    const indices = new Uint32Array(this.numeros.length);
    for (let l = 0; l < linhas; l++) {
      const v = this.numeros[l]!;
      indices[l] = this.lugar(Number.isNaN(v) ? null : v);
    }
    this.numeros = new Float64Array(0);
    return indices;
  }

  private lugar(v: CelulaRentabilidade): number {
    let i = this.lugarDe.get(v);
    if (i === undefined) {
      i = this.lista.push(v) - 1;
      this.lugarDe.set(v, i);
    }
    return i;
  }
}

/** As linhas de uma apuração enquanto os blocos chegam. */
export class LinhasChegando {
  total = 0;
  private readonly colunas: ColunaChegando[];

  constructor(colunas: readonly Pick<ColunaRentabilidade, "tipo">[]) {
    this.colunas = colunas.map((c) => new ColunaChegando(c.tipo === "texto"));
  }

  juntar(bloco: readonly (readonly CelulaRentabilidade[])[]) {
    this.colunas.forEach((coluna, i) => coluna.juntar(bloco, i, this.total));
    this.total += bloco.length;
  }

  /** O que chegou até aqui. O que chegar depois não o altera: é assim que a prévia sai no meio da carga. */
  fechar(): Linhas {
    return { total: this.total, colunas: this.colunas.map((c) => c.fechar(this.total)) };
  }
}

/** Uma lista de linhas pronta, de uma vez. */
export function deListas(
  colunas: readonly Pick<ColunaRentabilidade, "tipo">[],
  linhas: readonly (readonly CelulaRentabilidade[])[],
): Linhas {
  const chegando = new LinhasChegando(colunas);
  chegando.juntar(linhas);
  return chegando.fechar();
}
```

- [ ] **Passo 4: rodar e ver passar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt38 rt21
```

Esperado: `saída 0` nos dois.

- [ ] **Passo 5: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): guardar as linhas por coluna no navegador`.

### Tarefa 6: a grade, o gráfico e a planilha pela posição

Quem recebia uma lista de linhas passa a pedir a célula. A regra que o filtro por coluna vai usar depois nasce aqui: a grade, o gráfico e a
planilha recebem as **linhas em exibição**, uma lista de posições.

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/`: `rt20`, `rt21`, `rt22`, `rt23`, `rt26b`, `rt29`, `rt30`, `rt38`
- Modificar: `client-new-kpi/types/rentabilidade.ts`; em `client-new-kpi/lib/rentabilidade/`: `ordenacao.ts`, `formato.ts`,
  `colunasCalculadas.ts`, `tabelaDaGrade.ts`, `grafico.ts`, `painel.ts`, `editorDaConta.ts`, `exportar.ts`; em
  `client-new-kpi/app/rentabilidade/`: `GradeVirtual.tsx`, `GraficoDeColunas.tsx`, `JanelaDeColunasCalculadas.tsx`, `page.tsx`

**Interfaces:**
- Consome: `Linhas`, `colunaDeNumeros`, `vazio` e `comparar` (tarefa 5).
- Produz:
  - `ResultadoRentabilidade.linhas : Linhas`, e o mesmo na `comparacao`;
  - `todasAsLinhas(total): Uint32Array` e `ordenar(linhas, indice, direcao, base: Uint32Array | null = null): Uint32Array`, que ordena só as
    posições de `base`;
  - `linhasEmExibicao(tabela: TabelaDaGrade, ordem: Ordem | null): Uint32Array`;
  - `barras(resultado, limite, emExibicao: Uint32Array): Barra[] | null`;
  - `ContextoDaExportacao.emExibicao : Uint32Array`, obrigatório.

- [ ] **Passo 1: escrever os testes que falham.**

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs`:

```diff
@@ -1,5 +1,5 @@
 /**
- * rt38 — as linhas na tela, sem navegador e sem API (ESPECIFICACAO_MUITAS_LINHAS §4): como o navegador as guarda.
+ * rt38 — as linhas na tela, sem navegador e sem API (ESPECIFICACAO_MUITAS_LINHAS §4): como o navegador as guarda e as ordena.
  *
  *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs
  *
@@ -8,7 +8,9 @@
 import assert from "node:assert/strict";
 import v8 from "node:v8";
 import vm from "node:vm";
+import { comColunasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
 import { LinhasChegando, colunaDeNumeros, deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";
+import { ordenar } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
 import { emListas } from "./_linhas.mjs";
 
 let n = 0;
@@ -77,6 +79,38 @@ const VALOR = col("RECEITA_LIQUIDA", "valor");
   eq([calculada.amostra(), colunaDeNumeros(Float64Array.of(NaN)).amostra()], [[3, -8], []], "e mede como as outras");
 }
 
+// ── A ordem é a de antes ───────────────────────────────────────────────────────────────────
+{
+  // A ordenação da lista de linhas, como era até aqui. É contra ela que a de agora se confere.
+  const COLADOR = new Intl.Collator("pt-BR", { numeric: true });
+  const vazio = (v) => v === null || v === "";
+  const comoEra = (linhas, indice, direcao, base) =>
+    [...base.keys()].sort((i, j) => {
+      const [a, b] = [linhas[base[i]][indice], linhas[base[j]][indice]];
+      if (vazio(a) || vazio(b)) return vazio(a) === vazio(b) ? i - j : vazio(a) ? 1 : -1;
+      const c = typeof a === "number" && typeof b === "number" ? a - b : COLADOR.compare(String(a), String(b));
+      return c !== 0 ? (direcao === "asc" ? c : -c) : i - j;
+    }).map((i) => base[i]);
+
+  // Sorteio repetível, com empate, vazio, acento, caixa, número negativo e código misturado.
+  let semente = 9815;
+  const sorteio = (ate) => (semente = (semente * 48271) % 2147483647) % ate;
+  const NOMES = ["ANA", "Ábaco", "abelha", "ana", "Zé 10", "ZÉ 9", "ZÉ 10", "", null, "ÇA", "ca", "2026-11-05", "2026-11-30"];
+  const CODIGOS = [10, 9, 100, "10", "9A", "100", null, -3];
+  const linhas = Array.from({ length: 3000 }, () => [
+    CODIGOS[sorteio(CODIGOS.length)], NOMES[sorteio(NOMES.length)], sorteio(9) === 0 ? null : (sorteio(400) - 200) / 8,
+  ]);
+  const guardadas = deListas([CODIGO, NOME, VALOR], linhas);
+  const daApi = Uint32Array.from(linhas.keys());
+  const outra = daApi.map((l) => (l * 1201) % 3000);
+  eq(new Set(outra).size, 3000, "a outra ordem tem todas as linhas");
+  for (const [indice, nome] of ["códigos misturados", "nomes", "valores"].entries())
+    for (const direcao of ["asc", "desc"]) {
+      eq([...ordenar(guardadas, indice, direcao)], comoEra(linhas, indice, direcao, daApi), `${nome}, ${direcao}: a mesma ordem de antes, com os empates`);
+      eq([...ordenar(guardadas, indice, direcao, outra)], comoEra(linhas, indice, direcao, outra), `… e partindo de outra ordem`);
+    }
+}
+
 // ── A memória ──────────────────────────────────────────────────────────────────────────────
 {
   v8.setFlagsFromString("--expose_gc");
@@ -102,6 +136,24 @@ const VALOR = col("RECEITA_LIQUIDA", "valor");
   eq([linhas.total, linhas.colunas[1].valor(299_999), linhas.colunas[4].valor(299_999)], [300_000, "CLIENTE 2999", 299_999 / 3], "300 mil linhas");
   console.log(`  (300 mil linhas de 31 colunas: ${megas.toFixed(0)} MB, guardadas em ${tempo.toFixed(0)} ms)`);
   ok(megas < 90, `300 mil linhas em menos de 90 MB: ${megas.toFixed(0)} MB`);
+
+  // O tempo só se registra: reprovar pelo relógio falharia à toa numa máquina ocupada.
+  const cronometro = (feito) => {
+    const t = performance.now();
+    feito();
+    return (performance.now() - t).toFixed(0);
+  };
+  const itens = (texto) => texto.split(" ").map((p) => (/^[-+*/()]$/.test(p) ? { tipo: "operador", valor: p } : { tipo: "coluna", valor: p }));
+  const catalogo = { colunas: ["V0", "V1", "V2"].map((chave) => ({ chave, rotulo: chave, precisaDeCusto: false })), contagens: [] };
+  const conta = (codigo, texto) => ({ codigo, nome: `C${codigo}`, ativa: true, soNaWeb: false, itens: itens(texto), textoOriginal: null });
+  const resultado = {
+    colunas: colunas.map((c, i) => ({ ...c, chave: i < 4 ? `T${i}` : `V${i - 4}` })), linhas, rodape: colunas.map(() => null), comparacao: null,
+  };
+  const calculadas = { disponivel: true, ...catalogo, calculadas: [conta(1, "V0 / V1"), conta(2, "( V0 - V1 - V2 ) / V1")] };
+  console.log(
+    `  (ordenar: ${cronometro(() => ordenar(linhas, 4, "asc"))} ms por um valor e ${cronometro(() => ordenar(linhas, 1, "asc"))} ms pelo nome; ` +
+      `duas colunas calculadas: ${cronometro(() => comColunasCalculadas(resultado, calculadas))} ms)`,
+  );
 }
 
 console.log(`✓ rt38 passou — ${n} conferências`);
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs`:

```diff
@@ -55,6 +55,7 @@ import { MODOS } from "../../../../client-new-kpi/lib/modosDePeriodo.ts";
 import { atalhosPeriodo } from "../../../../client-new-kpi/lib/periodos.ts";
 import { MODOS_DE_PERIODO, atalhosDaRentabilidade } from "../../../../client-new-kpi/lib/rentabilidade/periodo.ts";
 import { apurar, resultadoDoFluxo, ErroDaApuracao } from "../../../../client-new-kpi/lib/rentabilidade/fluxo.ts";
+import { guardado } from "./_linhas.mjs";
 
 let n = 0;
 const eq = (achou, esperado, oque) => {
@@ -640,8 +641,12 @@ eq(catalogo.filter((d) => rotuloCurto(d.rotulo) !== d.rotulo).map((d) => d.chave
 
   // O aviso da análise por Venda: os pedidos não têm a CBS nem o IBS (DIVERGENCIAS nº 10).
   const dePedidos = (cbs, ibs, mudancas = {}) => ({
+    ...guardado({
     colunas: ["CODRCA", "RECEITA_LIQUIDA", "VLCBS_LIQ", "VLIBS_LIQ"].map((chave, i) => ({ chave, rotulo: chave, tipo: i === 0 ? "texto" : "valor", casas: 2 })),
-    linhas: [[1, 100, cbs, ibs]], rodape: [null, 100, cbs, ibs], filtroAplicado: { ...r01, tipoAnalise: "venda" }, comparacao: null, ...mudancas,
+    linhas: mudancas.linhas ?? [[1, 100, cbs, ibs]], rodape: [null, 100, cbs, ibs], filtroAplicado: { ...r01, tipoAnalise: "venda" },
+    }),
+    comparacao: mudancas.comparacao ?? null,
+    ...(mudancas.filtroAplicado && { filtroAplicado: mudancas.filtroAplicado }),
   });
   const semImposto = "Os pedidos ainda não têm CBS nem IBS: só as notas os descontam.";
   eq(avisoDosPedidosSemImposto(dePedidos(0, 0)), semImposto, "por Venda, com os dois zerados: avisa");
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt21_grade.mjs`:

```diff
@@ -26,6 +26,7 @@ import {
 import { ordenar, ordemPadrao, proximaOrdem, resolverOrdem } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
 import { janela, colunasPresas, alturaDaLinha, passoDasLinhas, escalaDaCaixa } from "../../../../client-new-kpi/lib/rentabilidade/janela.ts";
 import { estadoInicial, reduzir } from "../../../../client-new-kpi/lib/rentabilidade/estado.ts";
+import { deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";
 
 let n = 0;
 const eq = (achou, esperado, oque) => {
@@ -42,6 +43,8 @@ const VALOR = col("RECEITA_BRUTA", "valor", 2, "Receita Bruta");
 const PERC = col("Perc_Desc", "percentual", 3, "% Desc.");
 const QDE = col("QDE", "quantidade", 0, "QDE Fat.");
 const TEXTO = col("PRODUTO", "texto", 0);
+/** Linhas de uma coluna só, guardadas como a tela as guarda. */
+const daColuna = (coluna, valores) => deListas([coluna], valores.map((v) => [v]));
 
 // ── formatar ───────────────────────────────────────────────────────────────────────────────
 eq(formatar(-1234.5, VALOR), "(1.234,50)", "negativo entre parênteses, 2 casas");
@@ -66,53 +69,48 @@ eq(formatar("WAGNER LUIZ PACHECO", TEXTO), "WAGNER LUIZ PACHECO", "texto como ve
   eq([formatar(0, VAR), formatar(-0.04, VAR), formatar(0.04, VAR)], ["0,0", "0,0", "0,0"], "o que arredonda a zero sai sem sinal");
   eq(formatar(41656.66, VAR), "+41.656,7", "variação enorme: milhar");
   eq([formatar(null, VAR), formatar("", VAR)], ["—", ""], "sem variação (comparado zero) é o traço; sem número, vazia");
-  const linhasVar = [[-14.04], [null], [1234.5], [""], [3]];
-  eq(larguraEmCaracteres(linhasVar, 0, VAR, 5), "+1.234,5".length, "a largura cabe o texto mais comprido, com o sinal");
+  eq(larguraEmCaracteres(daColuna(VAR, [-14.04, null, 1234.5, "", 3]), 0, VAR, 5), "+1.234,5".length, "a largura cabe o texto mais comprido, com o sinal");
 }
 eq(formatar("2026-11-30", col("DATA", "texto", 0)), "30/11/2026", "data ISO vira dd/mm/aaaa");
 eq(formatar("2026-11-30T14:05:09", col("DATA", "texto", 0)), "30/11/2026 14:05:09", "data com hora");
 
 // ── colunaDeCodigos ────────────────────────────────────────────────────────────────────────
-eq(colunaDeCodigos([[20180], ["65148"], [null]], 0), true, "números e dígitos: códigos");
-eq(colunaDeCodigos([[20180], ["CD COLGATE"]], 0), false, "um nome basta para não ser código");
-eq(colunaDeCodigos([[null], [null]], 0), false, "coluna toda vazia: texto");
+eq(colunaDeCodigos(daColuna(TEXTO, [20180, "65148", null]), 0), true, "números e dígitos: códigos");
+eq(colunaDeCodigos(daColuna(TEXTO, [20180, 65148]), 0), true, "só números: códigos");
+eq(colunaDeCodigos(daColuna(TEXTO, [20180, "CD COLGATE"]), 0), false, "um nome basta para não ser código");
+eq(colunaDeCodigos(daColuna(TEXTO, [null, null]), 0), false, "coluna toda vazia: texto");
 
 // ── larguraEmCaracteres ────────────────────────────────────────────────────────────────────
-eq(larguraEmCaracteres([[1000], [-2500.5]], 0, VALOR, -1500.5), 10, "(2.500,50) é o mais largo");
-eq(larguraEmCaracteres([[999.996]], 0, VALOR, null), 8, "arredonda antes de contar: 1.000,00");
-eq(larguraEmCaracteres([], 0, VALOR, 0), 4, "sem linhas: o rodapé 0,00");
-eq(larguraEmCaracteres([], 0, VALOR, null), 0, "sem linhas e sem rodapé: zero");
-eq(larguraEmCaracteres([["ISQUEIRO"], ["CD COLGATE TRIPLA"], [null]], 0, TEXTO, null), 17, "texto: o mais comprido");
+eq(larguraEmCaracteres(daColuna(VALOR, [1000, -2500.5]), 0, VALOR, -1500.5), 10, "(2.500,50) é o mais largo");
+eq(larguraEmCaracteres(daColuna(VALOR, [999.996]), 0, VALOR, null), 8, "arredonda antes de contar: 1.000,00");
+eq(larguraEmCaracteres(daColuna(VALOR, []), 0, VALOR, 0), 4, "sem linhas: o rodapé 0,00");
+eq(larguraEmCaracteres(daColuna(VALOR, []), 0, VALOR, null), 0, "sem linhas e sem rodapé: zero");
+eq(larguraEmCaracteres(daColuna(TEXTO, ["ISQUEIRO", "CD COLGATE TRIPLA", null]), 0, TEXTO, null), 17, "texto: o mais comprido");
+eq(larguraEmCaracteres(daColuna(TEXTO, [12, 4.25]), 0, TEXTO, null), 4, "%ICMS: 4,25 é mais comprido que 12");
 eq(
-  larguraEmCaracteres([["X".repeat(MAXIMO_DO_TEXTO + 30)]], 0, TEXTO, null),
+  larguraEmCaracteres(daColuna(TEXTO, ["X".repeat(MAXIMO_DO_TEXTO + 30)]), 0, TEXTO, null),
   MAXIMO_DO_TEXTO,
   "texto comprido para no teto (o resto vai no title)",
 );
 
 // ── ordenar ────────────────────────────────────────────────────────────────────────────────
 {
-  const linhas = [["a", 1], ["b", 2], ["c", 1], ["d", null], ["e", 2], ["f", ""]];
-  const copia = JSON.parse(JSON.stringify(linhas));
-  const asc = ordenar(linhas, 1, "asc");
-  const desc = ordenar(linhas, 1, "desc");
-  eq(asc.map((l) => l[0]), ["a", "c", "b", "e", "d", "f"], "crescente estável; vazios no fim");
-  eq(desc.map((l) => l[0]), ["b", "e", "a", "c", "d", "f"], "decrescente estável; vazios no fim também");
-  eq(linhas, copia, "não altera a entrada");
-  ok(asc !== linhas && desc !== linhas, "devolve outra lista");
-  ok(asc[0] === linhas[0], "as linhas são as mesmas (não copia as células)");
+  // As posições das linhas, e não as linhas: a 0 é a primeira que a API mandou.
+  const linhas = daColuna(VALOR, [1, 2, 1, null, 2, null]);
+  eq([...ordenar(linhas, 0, "asc")], [0, 2, 1, 4, 3, 5], "crescente estável; vazios no fim");
+  eq([...ordenar(linhas, 0, "desc")], [1, 4, 0, 2, 3, 5], "decrescente estável; vazios no fim também");
+  const antes = Uint32Array.of(5, 4, 3, 2, 1, 0);
+  eq([...ordenar(linhas, 0, "asc", antes)], [2, 0, 4, 1, 5, 3], "partindo de outra ordem, o empate segue a dela");
+  eq([...antes], [5, 4, 3, 2, 1, 0], "… que não é alterada");
+  eq([...ordenar(linhas, 9, "asc")], [0, 1, 2, 3, 4, 5], "coluna que não existe: como estavam");
+}
+{
+  const emOrdem = (coluna, valores, direcao) => [...ordenar(daColuna(coluna, valores), 0, direcao)].map((l) => valores[l]);
+  eq(emOrdem(TEXTO, [10, 9, 100], "asc"), [9, 10, 100], "número compara como número");
+  eq(emOrdem(TEXTO, ["Zebra", "abelha", "Ábaco"], "asc"), ["Ábaco", "abelha", "Zebra"], "texto em pt-BR: acento e caixa não mandam o nome para o fim");
+  eq(emOrdem(TEXTO, ["2026-11-05", "2026-11-30", "2025-12-31"], "desc"), ["2026-11-30", "2026-11-05", "2025-12-31"], "data ISO ordena como data");
+  eq(emOrdem(VALOR, [], "asc"), [], "lista vazia");
 }
-eq(ordenar([[10], [9], [100]], 0, "asc").map((l) => l[0]), [9, 10, 100], "número compara como número");
-eq(
-  ordenar([["Zebra"], ["abelha"], ["Ábaco"]], 0, "asc").map((l) => l[0]),
-  ["Ábaco", "abelha", "Zebra"],
-  "texto em pt-BR: acento e caixa não mandam o nome para o fim",
-);
-eq(
-  ordenar([["2026-11-05"], ["2026-11-30"], ["2025-12-31"]], 0, "desc").map((l) => l[0]),
-  ["2026-11-30", "2026-11-05", "2025-12-31"],
-  "data ISO ordena como data",
-);
-eq(ordenar([], 0, "asc"), [], "lista vazia");
 
 // ── ordem padrão e o clique no cabeçalho ───────────────────────────────────────────────────
 {
@@ -313,7 +311,8 @@ eq(complementoDaLegenda(5508, null), "5.508 linhas", "duração desconhecida: s
     if (c.chave === "PRODUTO") return bruto;
     return Number(bruto.replace(",", "."));
   };
-  const linhas = corpo.map((r) => r.slice(1).map((v, j) => celula(v, colunas[j])));
+  const emLista = corpo.map((r) => r.slice(1).map((v, j) => celula(v, colunas[j])));
+  const linhas = deListas(colunas, emLista);
   const rodape = rodapeCru.slice(1).map((v, j) => (colunas[j].tipo === "texto" ? null : celula(v, colunas[j])));
 
   const iRl = colunas.findIndex((c) => c.chave === "RECEITA_LIQUIDA");
@@ -326,8 +325,8 @@ eq(complementoDaLegenda(5508, null), "5.508 linhas", "duração desconhecida: s
   const ordenadas = ordenar(linhas, efetiva.indice, efetiva.direcao);
   const msRl = performance.now() - t0;
   eq(efetiva, { indice: iRl, direcao: "desc" }, "R58: a padrão é a RL");
-  ok(ordenadas.every((l, i) => l === linhas[i]), "R58: RL decrescente = a ordem da 9815, linha a linha (estável)");
-  eq(ordenadas.map((l, i) => i + 1).at(-1), 7289, "R58: o Rank vai de 1 a 7.289");
+  eq(ordenadas.length, 7289, "R58: o Rank vai de 1 a 7.289");
+  ok(ordenadas.every((l, i) => l === i), "R58: RL decrescente = a ordem da 9815, linha a linha (estável)");
 
   const t1 = performance.now();
   const porNome = ordenar(linhas, colunas.findIndex((c) => c.chave === "PRODUTO"), "asc");
@@ -346,7 +345,7 @@ eq(complementoDaLegenda(5508, null), "5.508 linhas", "duração desconhecida: s
     const c = colunas[j];
     if (c.tipo === "texto") continue;
     let maior = formatar(rodape[j], c).length;
-    for (const l of linhas) maior = Math.max(maior, formatar(l[j], c).length);
+    for (const l of emLista) maior = Math.max(maior, formatar(l[j], c).length);
     eq(larguraEmCaracteres(linhas, j, c, rodape[j]), maior, `R58: a largura de ${c.rotulo} é a do texto mais comprido`);
   }
   eq(colunaDeCodigos(linhas, iCod), true, "R58: CODPROD é coluna de códigos");
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt22_grafico.mjs`:

```diff
@@ -14,7 +14,8 @@ import assert from "node:assert/strict";
 import { readFileSync } from "node:fs";
 import path from "node:path";
 import { fileURLToPath } from "node:url";
-import { barras, escalaDoEixo, abreviar } from "../../../../client-new-kpi/lib/rentabilidade/grafico.ts";
+import { abreviar, barras as barrasDas, escalaDoEixo } from "../../../../client-new-kpi/lib/rentabilidade/grafico.ts";
+import { emListas, guardado } from "./_linhas.mjs";
 
 let n = 0;
 const eq = (achou, esperado, oque) => {
@@ -29,15 +30,19 @@ const ok = (cond, oque) => {
 const texto = (chave) => ({ chave, rotulo: chave, tipo: "texto", casas: 0 });
 const RL = { chave: "RECEITA_LIQUIDA", rotulo: "Receita Líq.", tipo: "valor", casas: 2 };
 const RB = { chave: "RECEITA_BRUTA", rotulo: "Receita Bruta", tipo: "valor", casas: 2 };
-const resultado = (agrupamentos, colunas, linhas) => ({
-  colunas,
-  linhas,
-  rodape: colunas.map(() => null),
-  percentualDespesas: null,
-  estoqueApuradoEm: null,
-  filtroAplicado: { agrupamentos, limiteGrafico: 10 },
-  base: { id: "epoca", rotulo: "Época" },
-});
+const resultado = (agrupamentos, colunas, linhas, comparacao = null) =>
+  guardado({
+    colunas,
+    linhas,
+    rodape: colunas.map(() => null),
+    percentualDespesas: null,
+    estoqueApuradoEm: null,
+    filtroAplicado: { agrupamentos, limiteGrafico: 10 },
+    base: { id: "epoca", rotulo: "Época" },
+    comparacao,
+  });
+/** As barras com todas as linhas em exibição; `posicoes` diz outras. */
+const barras = (r, limite, posicoes = Uint32Array.from({ length: r.linhas.total }, (_, l) => l)) => barrasDas(r, limite, posicoes);
 
 // ── um agrupamento: R01 real, 275 RCAs, limite 10 ──────────────────────────────────────────
 const aqui = path.dirname(fileURLToPath(import.meta.url));
@@ -65,14 +70,21 @@ const esperadas = dados
   .slice(0, 10);
 eq(dez.map((b) => b.valor), esperadas, "as 10 maiores RL das 275");
 eq(dez[0], { rotulo: "WAGNER LUIZ PACHECO- DIST.CAPITAL", valor: 3624679.879413 }, "rótulo é a descrição, não o código");
-eq(linhas[0][1], dados[274][iNome], "as linhas do resultado não foram reordenadas");
+eq(emListas(r01.linhas), linhas, "as linhas do resultado não foram reordenadas");
+{
+  // A ordem da grade não escolhe as barras; as linhas em exibição, sim (o filtro pelo título da coluna vem depois, e só as encurta).
+  const aoContrario = Uint32Array.from({ length: 275 }, (_, l) => 274 - l);
+  eq(barras(r01, 10, aoContrario), dez, "outra ordem na grade: as mesmas dez");
+  const semAsDez = aoContrario.filter((l) => !dez.some((b) => b.valor === r01.linhas.colunas[3].valor(l)));
+  eq(barras(r01, 1, semAsDez)[0].valor, dados.map((c) => Number(c[iRl])).sort((a, b) => b - a)[10], "sem as dez maiores à vista: a 11ª");
+  const empate = resultado(["rca"], [texto("RCA"), RL], [["A", 5], ["B", 7], ["C", 5], ["D", 5]]);
+  eq(barras(empate, 3, Uint32Array.of(3, 2, 1, 0)).map((b) => b.rotulo), ["B", "A", "C"], "no empate, a que a API mandou antes, seja qual for a ordem da grade");
+}
 
 // ── a comparação de períodos: duas colunas por item ─────────────────────────────────────────
 {
-  const comparada = {
-    ...resultado(["rca"], [texto("CODRCA"), texto("RCA"), RB, RL], [[1, "ANA", 9, 50], [2, "BIA", 9, 70], [3, "CAIO", 9, 0], [4, "DUDA", 9, -5]]),
-    comparacao: { linhas: [[8, 60], [8, 0], [8, 900], [8, 7]], rodape: [32, 967], percentualDespesas: null, estoqueApuradoEm: null },
-  };
+  const comparada = resultado(["rca"], [texto("CODRCA"), texto("RCA"), RB, RL], [[1, "ANA", 9, 50], [2, "BIA", 9, 70], [3, "CAIO", 9, 0], [4, "DUDA", 9, -5]],
+    { linhas: [[8, 60], [8, 0], [8, 900], [8, 7]], rodape: [32, 967], percentualDespesas: null, estoqueApuradoEm: null });
   eq(barras(comparada, 3), [
     { rotulo: "BIA", valor: 70, comparado: 0 },
     { rotulo: "ANA", valor: 50, comparado: 60 },
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt23_exportacao.mjs`:

```diff
@@ -14,7 +14,9 @@ import { readFileSync } from "node:fs";
 import { createRequire } from "node:module";
 import path from "node:path";
 import { fileURLToPath } from "node:url";
-import { gerarPlanilha, nomeDoArquivo } from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
+import { gerarPlanilha as planilhaDe, nomeDoArquivo } from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
+import { linhasEmExibicao, tabelaDaGrade } from "../../../../client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts";
+import { guardado } from "./_linhas.mjs";
 
 const aqui = path.dirname(fileURLToPath(import.meta.url));
 const ExcelJS = createRequire(path.join(aqui, "../../../../client-new-kpi/package.json"))("exceljs");
@@ -82,6 +84,13 @@ const contexto = {
 };
 const emitido = new Date(2026, 11, 22, 14, 5);
 
+/** A planilha como a tela a pede: as linhas guardadas por coluna, e as em exibição na ordem da grade (`posicoes` diz outras). */
+const gerarPlanilha = (r, colunasVisiveis, emitidoEm, ctx, posicoes = null) => {
+  const g = guardado(r);
+  const emExibicao = posicoes ?? linhasEmExibicao(tabelaDaGrade(g, colunasVisiveis), ctx.ordem);
+  return planilhaDe(g, colunasVisiveis, emitidoEm, { ...ctx, emExibicao });
+};
+
 async function abrir(bytes) {
   const livro = new ExcelJS.Workbook();
   await livro.xlsx.load(Buffer.from(bytes));
@@ -216,6 +225,12 @@ const t2 = linhaDe(porNome, "Rank");
 eq(valores(porNome, t2, 4), ["Rank", "RCA", "QDE Fat.", null], "só as visíveis, na ordem da tela");
 eq([1, 2, 3].map((i) => porNome.getCell(t2 + i, 2).value), ["=1+1", "ABEL", "WAGNER"], "na ordem escolhida na grade");
 ok(cabecalhoDe(porNome).includes("Ordem: RCA, crescente"), "diz a ordem");
+{
+  // Só as linhas em exibição: é o que o filtro pelo título da coluna vai mudar.
+  const so = await abrir(await gerarPlanilha(resultado, todas, emitido, contexto, Uint32Array.of(1, 0)));
+  const topo = linhaDe(so, "Rank");
+  eq([1, 2, 3].map((i) => valores(so, topo + i, 3)), [[1, 6796, "ABEL"], [2, 6890, "WAGNER"], ["Total", null, null]], "duas das três linhas, na ordem pedida, com o Rank refeito");
+}
 
 // ── sem acesso 17, sem estoque, sem filtro; %ICMS e data; zero linhas ─────────────────────
 const outro = {
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt26b_tabela_da_comparacao.mjs`:

```diff
@@ -14,12 +14,14 @@ import { criarLojaDasColunas, lerColunas } from "../../../../client-new-kpi/lib/
 import {
   METRICAS_INICIAIS,
   alternarMetrica,
+  linhasEmExibicao,
   metricasForaDoPadrao,
   metricasVisiveis,
   tabelaDaGrade,
   variacao,
 } from "../../../../client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts";
-import { ordenar, resolverOrdem } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
+import { resolverOrdem } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
+import { emListas, guardado } from "./_linhas.mjs";
 
 let n = 0;
 const eq = (achou, esperado, oque) => {
@@ -62,7 +64,7 @@ const colunas = [
   col("RECEITA_LIQUIDA", "Receita Líq.", "valor"),
   col("QDE", "QDE Fat.", "quantidade", 0),
 ];
-const resultado = {
+const resultado = guardado({
   colunas,
   linhas: [
     [1, "ANA", 200, 10, 100, 5],
@@ -81,7 +83,9 @@ const resultado = {
     percentualDespesas: null,
     estoqueApuradoEm: null,
   },
-};
+});
+/** As linhas como a grade as mostra: na ordem escolhida ou, sem escolha, na inicial. */
+const naTela = (t, ordem = null) => emListas(t.linhas, linhasEmExibicao(t, ordem));
 {
   const t = tabelaDaGrade(resultado, ["RECEITA_LIQUIDA", "Perc_Desc"]);
   eq(t.colunas.map((c) => c.chave), [
@@ -98,7 +102,7 @@ const resultado = {
   eq(t.colunas.map((c) => c.abreGrupo === true), [false, false, true, false, false, true, false, false], "só a primeira do grupo leva a divisória forte");
   eq(t.colunas[5].dica, "01/11 a 30/11/2026", "as datas completas, para o title");
   eq(t.grupos, [{ chave: "Perc_Desc", rotulo: "% Desc.", colunas: 3 }, { chave: "RECEITA_LIQUIDA", rotulo: "Receita Líq.", colunas: 3 }], "o andar de cima");
-  eq(t.linhas, [
+  eq(naTela(t), [
     [1, "ANA", 10, 12, -2, 100, 80, 25],
     [2, "BIA", 5, 0, 5, 80, 0, null],
     [4, "DUDA", 0, 2, -2, 0, 60, -100],
@@ -109,31 +113,36 @@ const resultado = {
   quase(t.rodape[7], -11.11, "rodapé: a conta sobre os dois totais, e não a soma das variações");
   eq(t.ordemInicial, "Receita Líq. nov/2026", "a coluna da ordem inicial");
   ok(t.origem === resultado, "a tabela sabe de que resultado saiu (a rolagem depende disso)");
-  eq(resultado.linhas[2][1], "CAIO", "o resultado não foi reordenado");
+  eq(resultado.linhas.colunas[1].valor(2), "CAIO", "o resultado não foi reordenado");
+  ok(t.linhas.colunas[5] === resultado.linhas.colunas[4], "as colunas são as do resultado, sem cópia");
 
   const semRl = tabelaDaGrade(resultado, ["QDE"]);
-  eq(semRl.linhas.map((l) => l[1]), ["ANA", "BIA", "DUDA", "CAIO"], "RL desmarcada: a ordem inicial continua a dela");
+  eq(naTela(semRl).map((l) => l[1]), ["ANA", "BIA", "DUDA", "CAIO"], "RL desmarcada: a ordem inicial continua a dela");
   eq(semRl.rodape.slice(2), [null, null, ""], "rodapé vazio nos dois períodos: a variação também");
   eq(resolverOrdem(null, semRl.colunas), null, "… e nenhuma coluna aparece como a ordenada");
 
-  const porVariacao = resolverOrdem({ chave: "RECEITA_LIQUIDA|variacao", direcao: "asc" }, t.colunas);
-  eq(ordenar(t.linhas, porVariacao.indice, "asc").map((l) => l[1]), ["CAIO", "DUDA", "ANA", "BIA"], "pela variação, crescente: a vazia no fim");
-  eq(ordenar(t.linhas, porVariacao.indice, "desc").map((l) => l[1]), ["ANA", "DUDA", "CAIO", "BIA"], "… e decrescente: também no fim");
+  const pela = (chave, direcao) => naTela(t, { chave, direcao }).map((l) => l[1]);
+  eq(pela("RECEITA_LIQUIDA|variacao", "asc"), ["CAIO", "DUDA", "ANA", "BIA"], "pela variação, crescente: a vazia no fim");
+  eq(pela("RECEITA_LIQUIDA|variacao", "desc"), ["ANA", "DUDA", "CAIO", "BIA"], "… e decrescente: também no fim");
+  eq(pela("Perc_Desc", "asc"), ["DUDA", "CAIO", "BIA", "ANA"], "no empate (DUDA e CAIO têm 0), a ordem inicial, e não a da API");
 }
 {
   // Um período sem movimento nenhum: a filial ainda não existia, ou as datas são de antes do sistema.
-  const so = { ...resultado, comparacao: { ...resultado.comparacao, linhas: resultado.linhas.map(() => [0, 0, 0, 0]), rodape: [0, 0, 0, 0] } };
+  const so = guardado({ ...resultado, linhas: emListas(resultado.linhas), comparacao: { ...resultado.comparacao, linhas: Array(4).fill([0, 0, 0, 0]), rodape: [0, 0, 0, 0] } });
   const t = tabelaDaGrade(so, ["RECEITA_LIQUIDA", "Perc_Desc"]);
-  eq(t.linhas[0], [1, "ANA", 10, 0, 10, 100, 0, null], "o comparado inteiro zerado: sem variação nos valores, e a diferença nos percentuais");
+  eq(naTela(t)[0], [1, "ANA", 10, 0, 10, 100, 0, null], "o comparado inteiro zerado: sem variação nos valores, e a diferença nos percentuais");
   eq(t.rodape.slice(2), [8.4, 0, 8.4, 160, 0, null], "… e o mesmo no total");
-  const nada = tabelaDaGrade({ ...so, linhas: [], comparacao: { ...so.comparacao, linhas: [] } }, null);
-  eq([nada.linhas.length, nada.colunas.length], [0, 2 + 3 * 3], "nenhuma linha nos dois: as colunas continuam");
+  const nada = tabelaDaGrade(guardado({ ...so, linhas: [], comparacao: { ...so.comparacao, linhas: [] } }), null);
+  eq([nada.linhas.total, linhasEmExibicao(nada, null).length, nada.colunas.length], [0, 0, 2 + 3 * 3], "nenhuma linha nos dois: as colunas continuam");
 }
 {
   const linear = { ...resultado, comparacao: null, filtroAplicado: pedido };
   const t = tabelaDaGrade(linear, ["QDE"]);
   ok(t.colunas === linear.colunas && t.linhas === linear.linhas && t.rodape === linear.rodape, "período único: a própria apuração, sem cópia e sem olhar a escolha");
   eq([t.grupos, t.ordemInicial], [null, null], "… com um andar de cabeçalho só");
+  eq(naTela(t).map((l) => l[1]), ["ANA", "BIA", "DUDA", "CAIO"], "… pela Receita Líq., da maior para a menor");
+  const semNenhuma = tabelaDaGrade(guardado({ ...linear, colunas: colunas.slice(0, 2), linhas: [[1, "ANA"], [2, "BIA"]], rodape: [null, null] }), null);
+  eq([...linhasEmExibicao(semNenhuma, null)], [0, 1], "sem a Receita Líq., a ordem da API");
   const { comparacao: _fora, ...antigo } = linear;
   eq(tabelaDaGrade(antigo, null).grupos, null, "resultado sem o campo: período único");
   eq(resolverOrdem({ chave: "RECEITA_LIQUIDA|variacao", direcao: "asc" }, t.colunas), { indice: 4, direcao: "desc" },
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt29_colunas_calculadas.mjs`:

```diff
@@ -57,12 +57,14 @@ import {
   sobraDoCampo,
 } from "../../../../client-new-kpi/lib/rentabilidade/editorDaConta.ts";
 import { gravacoesDasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/gravacoesDasCalculadas.ts";
+import { emListas, guardado } from "./_linhas.mjs";
 import { gerarPlanilha } from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
 import { formatar } from "../../../../client-new-kpi/lib/rentabilidade/formato.ts";
 import { ordenar } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
 import {
   alternarMetrica,
   esquecerCalculada,
+  linhasEmExibicao,
   metricasForaDoPadrao,
   metricasVisiveis,
   tabelaDaGrade,
@@ -164,7 +166,7 @@ const pedido = {
   deduzirDevolucao: true, ckt: false, tiposCliente: ["F", "J"], tiposVenda: [1], agrupamentos: ["rca"], filtros: {}, limiteGrafico: 10,
   fornecedorExclusivo: false, comparacao: null,
 };
-const resultado = {
+const emLista = {
   colunas: [
     col("RCA", "RCA", "texto", 0), col("RECEITA_LIQUIDA", "Receita Líq.", "valor"), col("LB", "Lucro Bruto", "valor"),
     col("pesobruto", "Peso Br.", "quantidade"), col("CONT_CODCLI", "Clientes", "quantidade", 0),
@@ -173,6 +175,7 @@ const resultado = {
   rodape: [null, 3624649.88, 106, 10, null],
   percentualDespesas: null, estoqueApuradoEm: null, filtroAplicado: pedido, base: { id: "Epoca", rotulo: "Época Distribuição" }, comparacao: null,
 };
+const resultado = guardado(emLista);
 {
   const r = comColunasCalculadas(resultado, dados(
     calculada(10, "Clientes ", "#CODCLI"),
@@ -186,23 +189,25 @@ const resultado = {
   eq(r.colunas.map((c) => c.chave), ["RCA", "RECEITA_LIQUIDA", "LB", "pesobruto", "CALC_10", "CALC_11", "CALC_12"], "no fim, na ordem do código, sem a CONT_");
   eq(r.colunas.slice(4).map((c) => [c.rotulo, c.tipo, c.casas]), [["Clientes", "quantidade", 0], ["Venda/cliente", "calculada", 2], ["Receita Líq. ÷ Peso Br.", "calculada", 2]],
     "contagem sem casas, conta com duas, e o NOVOCAMPO com a própria conta");
-  eq(r.linhas[0].slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["91", "39.831,65", "362.467,99"], "a primeira linha do R56: 39.831,65 por cliente");
-  eq(r.linhas[1].slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["0", "—", "—"], "divisão por zero");
+  const linhas = emListas(r.linhas);
+  eq(linhas[0].slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["91", "39.831,65", "362.467,99"], "a primeira linha do R56: 39.831,65 por cliente");
+  eq(linhas[1].slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["0", "—", "—"], "divisão por zero");
   eq(r.rodape.slice(4), ["", "", 362464.988], "o total refaz a conta; o que usa contagem fica vazio");
   eq(r.rodape.slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["", "", "362.464,99"], "e aparece vazio, não como traço");
   ok(r.colunas[4].dicaDoTotal.startsWith("Sem total") && r.colunas[5].dicaDoTotal && !r.colunas[6].dicaDoTotal, "a razão do total vazio");
   eq(r.colunas[5].dica, "Venda/cliente = Receita Líq. ÷ Clientes", "a conta no title");
-  eq(ordenar(r.linhas, 5, "asc").map((l) => l[0]), ["ANA", "BIA"], "o vazio fica no fim da ordenação");
-  eq(resultado.linhas[0].length, 5, "o resultado da API não é alterado");
+  eq([...ordenar(r.linhas, 5, "asc")], [0, 1], "o vazio fica no fim da ordenação");
+  eq(resultado.linhas.colunas.length, 5, "o resultado da API não é alterado");
+  ok(r.linhas.colunas[1] === resultado.linhas.colunas[1], "e as colunas dele não são copiadas");
 
-  const semCusto = { ...resultado, colunas: resultado.colunas.filter((c) => c.chave !== "LB"), linhas: resultado.linhas.map((l) => l.toSpliced(2, 1)), rodape: resultado.rodape.toSpliced(2, 1) };
+  const semCusto = guardado({ ...emLista, colunas: emLista.colunas.filter((c) => c.chave !== "LB"), linhas: emLista.linhas.map((l) => l.toSpliced(2, 1)), rodape: emLista.rodape.toSpliced(2, 1) });
   eq(comColunasCalculadas(semCusto, dados(calculada(1, "A", "LB * 2"), calculada(2, "B", "RECEITA_LIQUIDA * 2"))).colunas.map((c) => c.chave),
     ["RCA", "RECEITA_LIQUIDA", "pesobruto", "CALC_2"], "a conta com custo não aparece para quem não vê o custo");
 
-  const semContagem = { ...resultado, colunas: resultado.colunas.slice(0, 4), linhas: resultado.linhas.map((l) => l.slice(0, 4)), rodape: resultado.rodape.slice(0, 4) };
+  const semContagem = guardado({ ...emLista, colunas: emLista.colunas.slice(0, 4), linhas: emLista.linhas.map((l) => l.slice(0, 4)), rodape: emLista.rodape.slice(0, 4) });
   ok(comColunasCalculadas(semContagem, dados()) === semContagem && comColunasCalculadas(semContagem, undefined) === semContagem, "sem coluna calculada, o mesmo objeto");
   eq(comColunasCalculadas(resultado, undefined).colunas.length, 4, "a contagem não aparece crua se a lista falhar");
-  eq(comColunasCalculadas({ ...resultado, linhas: [], rodape: [null, 0, 0, 0, null] }, dados(calculada(1, "x", "LB / pesobruto"))).rodape.at(-1), null, "sem linhas");
+  eq(comColunasCalculadas(guardado({ ...emLista, linhas: [], rodape: [null, 0, 0, 0, null] }), dados(calculada(1, "x", "LB / pesobruto"))).rodape.at(-1), null, "sem linhas");
 
   eq(avisoDeContagem(resultado, dados(calculada(1, "Clientes", "#CODCLI"))), null, "tudo contado: sem aviso");
   eq(avisoDeContagem(resultado, dados(calculada(1, "Mix", "#CODPROD"), calculada(2, "NOVOCAMPO", "#NUMPED / #CODCLI"), calculada(3, "x", "#NUMPED", { ativa: false }))),
@@ -222,23 +227,23 @@ eq(nomeDaColuna(calculada(1, "novocampo", null), catalogo), "SUM(QT*PUNIT)", "a
 }
 
 // ── Na comparação de períodos ────────────────────────────────────────────────
-const comparado = {
-  ...resultado,
+const comparado = guardado({
+  ...emLista,
   filtroAplicado: { ...pedido, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } },
   // Só as métricas, como a API manda.
   comparacao: { linhas: [[1000, 50, 5, 10], [0, 0, 0, 0]], rodape: [1000, 50, 5, null], percentualDespesas: null, estoqueApuradoEm: null },
-};
+});
 const lista = dados(calculada(10, "Clientes", "#CODCLI"), calculada(11, "Venda/cliente", "RECEITA_LIQUIDA / #CODCLI"));
 {
   const r = comColunasCalculadas(comparado, lista);
-  eq(r.comparacao.linhas, [[1000, 50, 5, 10, 100], [0, 0, 0, 0, null]], "o outro período, sem a CONT_ e com as contas dele");
+  eq(emListas(r.comparacao.linhas), [[1000, 50, 5, 10, 100], [0, 0, 0, 0, null]], "o outro período, sem a CONT_ e com as contas dele");
   eq(r.comparacao.rodape, [1000, 50, 5, "", ""], "e o rodapé");
   const t = tabelaDaGrade(r, ["LB"]);
   eq(t.grupos.map((g) => [g.rotulo, g.dica]), [["Lucro Bruto", undefined], ["Clientes", "Contagem sem repetir: Clientes"], ["Venda/cliente", "Venda/cliente = Receita Líq. ÷ Clientes"]], "as calculadas entram mesmo com uma escolha guardada");
-  const ana = t.linhas[0].slice(4);
+  const [ana, bia] = emListas(t.linhas).map((l) => l.slice(4));
   eq(ana.map((v, i) => formatar(v, t.colunas[4 + i])), ["91", "10", "+810,0", "39.831,65", "100,00", "+39.731,6"], "os dois períodos e a variação em %");
   eq(t.rodape.slice(4), ["", "", "", "", "", ""], "sem total nos três");
-  eq(t.linhas[1].slice(7).map((v, i) => formatar(v, t.colunas[7 + i])), ["—", "—", ""], "sem número não há variação");
+  eq(bia.slice(3).map((v, i) => formatar(v, t.colunas[7 + i])), ["—", "—", ""], "sem número não há variação");
 }
 {
   const metricas = comColunasCalculadas(comparado, lista).colunas.slice(1);
@@ -267,7 +272,8 @@ const lista = dados(calculada(10, "Clientes", "#CODCLI"), calculada(11, "Venda/c
   };
   const abrir = async (r, metricas) => {
     const livro = new ExcelJS.Workbook();
-    await livro.xlsx.load(await gerarPlanilha(r, metricas, new Date(2026, 11, 28, 10, 0), { opcoes, ordem: null }));
+    const emExibicao = linhasEmExibicao(tabelaDaGrade(r, metricas), null);
+    await livro.xlsx.load(await gerarPlanilha(r, metricas, new Date(2026, 11, 28, 10, 0), { opcoes, ordem: null, emExibicao }));
     const linhas = [];
     livro.worksheets[0].eachRow({ includeEmpty: true }, (l) => linhas.push(l.values.slice(1)));
     const topo = linhas.findIndex((l) => l[0] === "Rank");
@@ -346,7 +352,7 @@ const lista = dados(calculada(10, "Clientes", "#CODCLI"), calculada(11, "Venda/c
   eq(partes("RECEITA_LIQUIDA / #CODPROD"), { linha: "ANA", partes: ["3.624.679,88", "", null], total: null }, "contagem não apurada");
   eq(partes("RECEITA_LIQUIDA /").total, null, "conta incompleta");
   eq(partes("#CODCLI").total, "91", "contagem sozinha sem casas");
-  eq(exemplo({ ...resultado, linhas: [] }, 0, itens("LB"), catalogo), null, "sem linhas");
+  eq(exemplo(guardado({ ...emLista, linhas: [] }), 0, itens("LB"), catalogo), null, "sem linhas");
 
   const lista = dados(calculada(5, "a", "LB"), calculada(9, "b", "QDE"));
   eq(comMudanca(lista, 5, { ativa: false }).calculadas.map((c) => c.ativa), [false, true], "ligar e desligar na hora");
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs`:

```diff
@@ -16,6 +16,7 @@ import path from "node:path";
 import * as XLSX from "../../../../client-new-kpi/node_modules/xlsx/xlsx.mjs";
 import { chaveDaCalculada, comColunasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
 import { PEDIDO_BASE, apurar, entrar, s1 } from "./_apurar.mjs";
+import { emListas, guardado } from "./_linhas.mjs";
 
 XLSX.set_fs(fs);
 const NOVEMBRO = { ...PEDIDO_BASE, inicio: "2026-11-01", fim: "2026-11-30" };
@@ -62,9 +63,9 @@ function conferir(resultado, esperados) {
   for (const codigo of esperados.keys()) if (!vistos.has(codigo)) difs.push(`RCA ${codigo}: falta na web`);
   if (resultado.rodape[clientes] !== null || resultado.rodape[mix] !== null) difs.push("a contagem veio com total");
 
-  const comConta = comColunasCalculadas(resultado, CONTA, true);
+  const comConta = comColunasCalculadas(guardado(resultado), CONTA);
   const [conta, lucro] = [indice(comConta, chaveDaCalculada(1)), indice(comConta, "LB")];
-  for (const l of [...comConta.linhas, comConta.rodape])
+  for (const l of [...emListas(comConta.linhas), comConta.rodape])
     if (Math.abs(Number(l[conta]) - Number(l[lucro])) > 0.005) difs.push(`Receita Líq. − CMV Liq. = ${l[conta]}, e o Lucro Bruto é ${l[lucro]} (${l[rca] ?? "total"})`);
   return difs;
 }
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt20 rt21 rt22 rt23 rt26b rt29 rt38
```

Esperado: `saída 1` nos sete: `linhas is not iterable` (`rt21`), `linhas.map is not a function` (`rt38`),
`linhas.flatMap is not a function` (`rt22`), "nenhuma linha: sem aviso" (`rt20`) e `does not provide an export named 'linhasEmExibicao'` (os
outros três).

- [ ] **Passo 3: as posições, a tabela e as contas.**

**Modificar** `client-new-kpi/types/rentabilidade.ts`:

```diff
@@ -1,3 +1,5 @@
+import type { Linhas } from "@/lib/rentabilidade/linhas";
+
 /**
  * Os tipos da Rentabilidade (9815): espelham os DTOs de
  * `api-new-kpi/Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs`. Se um mudar, o
@@ -73,12 +75,12 @@ export interface ColunaRentabilidade {
 export type CelulaRentabilidade = string | number | null;
 
 /**
- * O pacote `resultado`. `linhas` são arrays alinhados a `colunas`; `rodape` tem um valor por
+ * O resultado de uma apuração. As `linhas` ficam guardadas por coluna, na ordem de `colunas`; `rodape` tem um valor por
  * coluna (`null` nas de agrupamento).
  */
 export interface ResultadoRentabilidade {
   colunas: ColunaRentabilidade[];
-  linhas: CelulaRentabilidade[][];
+  linhas: Linhas;
   rodape: CelulaRentabilidade[];
   /** Já arredondado a 3 casas; `null` sem o acesso 17. */
   percentualDespesas: number | null;
@@ -91,11 +93,11 @@ export interface ResultadoRentabilidade {
 }
 
 /**
- * O segundo período do resultado (`ComparacaoDto`): só as métricas, na ordem delas em `colunas`. A
- * linha `i` é a mesma linha `i` de `linhas`, no outro período.
+ * O segundo período do resultado: só as métricas, na ordem delas em `colunas`. A linha `i` é a mesma linha `i` de `linhas`, no
+ * outro período.
  */
 export interface ComparacaoDoResultado {
-  linhas: CelulaRentabilidade[][];
+  linhas: Linhas;
   rodape: CelulaRentabilidade[];
   percentualDespesas: number | null;
   estoqueApuradoEm: string | null;
```

**Modificar** `client-new-kpi/lib/rentabilidade/ordenacao.ts`:

```diff
@@ -1,3 +1,4 @@
+import type { Linhas } from "@/lib/rentabilidade/linhas";
 import type { CelulaRentabilidade, ColunaRentabilidade } from "@/types/rentabilidade";
 
 /**
@@ -32,9 +33,16 @@ export function comparar(a: string | number, b: string | number): number {
   return COLADOR.compare(String(a), String(b));
 }
 
+/** As posições de todas as linhas, na ordem em que a API as mandou. */
+export function todasAsLinhas(total: number): Uint32Array {
+  const posicoes = new Uint32Array(total);
+  for (let l = 0; l < total; l++) posicoes[l] = l;
+  return posicoes;
+}
+
 /**
- * As linhas na ordem da coluna `indice`, sem alterar a entrada (devolve outra lista, com as
- * mesmas linhas).
+ * As posições das linhas na ordem da coluna `indice`: ordenar não copia nem move linha nenhuma. `base` é a ordem em que elas estavam
+ * (na comparação de períodos, a que a tela monta); sem ela, a da API.
  *
  * - **Estável:** empate mantém a ordem em que as linhas estavam — a da 9815. Sem isso, ordenar
  *   pela própria RL embaralharia os empates, e a grade discordaria da 9815 sem razão.
@@ -42,23 +50,21 @@ export function comparar(a: string | number, b: string | number): number {
  *   no topo de uma ordem crescente ela só esconderia os valores.
  * - Número compara como número; texto, em pt-BR.
  */
-export function ordenar<L extends readonly CelulaRentabilidade[]>(
-  linhas: readonly L[],
-  indice: number,
-  direcao: Direcao,
-): L[] {
+export function ordenar(linhas: Linhas, indice: number, direcao: Direcao, base: Uint32Array | null = null): Uint32Array {
+  const lugares = todasAsLinhas(linhas.total);
+  const daColuna = linhas.colunas[indice]?.chaves();
+  if (daColuna === undefined) return base ?? lugares;
+  const chaves = base === null ? daColuna : Float64Array.from(base, (l) => daColuna[l]!);
   const sinal = direcao === "asc" ? 1 : -1;
-  const posicoes = linhas.map((_, i) => i);
-  posicoes.sort((i, j) => {
-    const a = linhas[i]?.[indice];
-    const b = linhas[j]?.[indice];
-    const aVazio = vazio(a);
-    const bVazio = vazio(b);
+  lugares.sort((i, j) => {
+    const a = chaves[i]!;
+    const b = chaves[j]!;
+    const aVazio = Number.isNaN(a);
+    const bVazio = Number.isNaN(b);
     if (aVazio || bVazio) return aVazio === bVazio ? i - j : aVazio ? 1 : -1;
-    const c = comparar(a as string | number, b as string | number);
-    return c !== 0 ? sinal * c : i - j;
+    return a === b ? i - j : sinal * (a - b);
   });
-  return posicoes.map((i) => linhas[i] as L);
+  return base === null ? lugares : lugares.map((i) => base[i]!);
 }
 
 /** A ordem com que a grade abre: RL decrescente. Sem a coluna (não acontece hoje), a da API. */
```

**Modificar** `client-new-kpi/lib/rentabilidade/formato.ts`:

```diff
@@ -1,4 +1,5 @@
 import { formatarDuracao } from "@/lib/formato";
+import type { Linhas } from "@/lib/rentabilidade/linhas";
 import { dataBr } from "@/lib/rentabilidade/resumo";
 import type { CelulaRentabilidade, ColunaRentabilidade, ComparacaoDoResultado } from "@/types/rentabilidade";
 
@@ -90,60 +91,30 @@ export const MAXIMO_DO_TEXTO = 40;
  * largura tirada de TODAS as linhas a coluna mudaria de largura a cada rolagem. É também a que faz
  * o rodapé caber: a 9815 corta o 15.113.796,59 do R58 em "5.113.796,59".
  *
- * Nas colunas numéricas não formata as 7 mil linhas: o texto mais comprido é o do maior valor
+ * Nas colunas numéricas não formata todas as linhas: o texto mais comprido é o do maior valor
  * absoluto (mais dígitos, mais caracteres), e o dos negativos ganha os parênteses — então bastam
- * o maior positivo e o maior negativo. O `rt21` confere contra o texto de todas as linhas do R58.
- * Nas de texto, o comprimento de cada uma, até `MAXIMO_DO_TEXTO`.
+ * o maior e o menor, que a coluna guarda enquanto as linhas chegam (`amostra`). O `rt21` confere
+ * contra o texto de todas as linhas do R58. Nas de texto, o comprimento de cada texto diferente, até
+ * `MAXIMO_DO_TEXTO`.
  */
 export function larguraEmCaracteres(
-  linhas: readonly (readonly CelulaRentabilidade[])[],
+  linhas: Linhas,
   indice: number,
   coluna: ColunaRentabilidade,
   rodape: CelulaRentabilidade,
 ): number {
   let maior = formatar(rodape, coluna).length;
-
-  if (coluna.tipo === "texto") {
-    for (const linha of linhas) {
-      const v = linha[indice] ?? null;
-      if (v !== null) maior = Math.max(maior, formatar(v, coluna).length);
-      if (maior >= MAXIMO_DO_TEXTO) return MAXIMO_DO_TEXTO;
-    }
-    return Math.min(maior, MAXIMO_DO_TEXTO);
-  }
-
-  let positivo: number | null = null;
-  let negativo: number | null = null;
-  for (const linha of linhas) {
-    const v = linha[indice] ?? null;
-    if (v === null) continue;
-    const numero = typeof v === "number" ? v : Number(v);
-    if (!Number.isFinite(numero)) {
-      maior = Math.max(maior, String(v).length);
-    } else if (numero < 0) {
-      if (negativo === null || numero < negativo) negativo = numero;
-    } else if (positivo === null || numero > positivo) {
-      positivo = numero;
-    }
-  }
-  if (positivo !== null) maior = Math.max(maior, formatar(positivo, coluna).length);
-  if (negativo !== null) maior = Math.max(maior, formatar(negativo, coluna).length);
-  return maior;
+  for (const v of linhas.colunas[indice]?.amostra() ?? []) maior = Math.max(maior, formatar(v, coluna).length);
+  return coluna.tipo === "texto" ? Math.min(maior, MAXIMO_DO_TEXTO) : maior;
 }
 
 /**
  * A coluna de agrupamento é de códigos (só números ou dígitos): sai na fonte dos números,
  * alinhada à direita como na grade Delphi. Com um nome que seja, é coluna de nomes.
  */
-export function colunaDeCodigos(linhas: readonly (readonly CelulaRentabilidade[])[], indice: number): boolean {
-  let algum = false;
-  for (const linha of linhas) {
-    const v = linha[indice] ?? null;
-    if (v === null) continue;
-    if (typeof v === "string" && !/^\d+$/.test(v)) return false;
-    algum = true;
-  }
-  return algum;
+export function colunaDeCodigos(linhas: Linhas, indice: number): boolean {
+  const amostra = linhas.colunas[indice]?.amostra() ?? [];
+  return amostra.length > 0 && amostra.every((v) => typeof v === "number" || /^\d+$/.test(v ?? ""));
 }
 
 const INTEIRO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
```

**Modificar** `client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts`:

```diff
@@ -1,4 +1,5 @@
-import { ordenar } from "@/lib/rentabilidade/ordenacao";
+import { colunaDeNumeros, type ColunaGuardada, type Linhas } from "@/lib/rentabilidade/linhas";
+import { ordenar, resolverOrdem, todasAsLinhas, vazio, type Ordem } from "@/lib/rentabilidade/ordenacao";
 import { nomeCurtoDoPeriodo, periodo } from "@/lib/rentabilidade/resumo";
 import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";
 
@@ -9,7 +10,8 @@ import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade }
  *
  * **As colunas saem planas**, cada uma com a sua chave (`LB`, `LB|comparado`, `LB|variacao`): é o
  * que deixa a grade virtual, a ordenação, a largura das colunas e o Excel serem os mesmos dos dois
- * modos. Só o cabeçalho sabe dos grupos. Puro, para o `rt26b` provar sem navegador.
+ * modos. Só o cabeçalho sabe dos grupos. As colunas são as do resultado, sem cópia, e a variação é
+ * calculada quando alguém pede a célula. Puro, para o `rt26b` provar sem navegador.
  */
 
 /** Na comparação, a `dica` são as datas completas do período. */
@@ -33,11 +35,13 @@ export interface TabelaDaGrade {
   /** O resultado de onde ela saiu: outro resultado volta a rolagem ao começo; outra coluna, não. */
   origem: ResultadoRentabilidade;
   colunas: readonly ColunaDaTabela[];
-  linhas: readonly (readonly CelulaRentabilidade[])[];
+  linhas: Linhas;
+  /** A ordem das linhas antes de alguém ordenar; `null`: a da API. */
+  base: Uint32Array | null;
   rodape: readonly CelulaRentabilidade[];
   /** As métricas do andar de cima; `null` na apuração de um período. */
   grupos: readonly GrupoDaTabela[] | null;
-  /** A coluna que dá a ordem das linhas quando ninguém ordenou nada; `null`: a ordem da API. */
+  /** O nome da coluna que dá a `base`; `null`: a ordem da API. */
   ordemInicial: string | null;
 }
 
@@ -127,8 +131,6 @@ export function metricasForaDoPadrao(
   return metricas.filter((c) => agora.includes(c.chave) !== padrao.includes(c.chave)).length;
 }
 
-const vazio = (v: CelulaRentabilidade): boolean => v === null || v === "";
-
 /**
  * A variação do comparado para o principal — a única conta dela no sistema:
  *
@@ -148,6 +150,20 @@ export function variacao(principal: CelulaRentabilidade, comparado: CelulaRentab
   return c === 0 ? null : ((p - c) / Math.abs(c)) * 100;
 }
 
+/** A variação de dois períodos, calculada quando alguém pede a célula: guardada, seriam mais 8 bytes por linha e métrica. */
+function colunaDaVariacao(principal: ColunaGuardada, comparado: ColunaGuardada, tipo: string, total: number): ColunaGuardada {
+  const valor = (linha: number) => variacao(principal.valor(linha), comparado.valor(linha), tipo);
+  const chaves = () => {
+    const todas = new Float64Array(total);
+    for (let l = 0; l < total; l++) {
+      const v = valor(l);
+      todas[l] = typeof v === "number" ? v : NaN;
+    }
+    return todas;
+  };
+  return { valor, chaves, amostra: () => colunaDeNumeros(chaves()).amostra() };
+}
+
 /**
  * O resultado como tabela. `marcadas` são as métricas escolhidas no botão Colunas (`null` = as do
  * padrão), e só valem na comparação.
@@ -161,7 +177,7 @@ export function tabelaDaGrade(resultado: ResultadoRentabilidade, marcadas: reado
   const comparacao = resultado.comparacao ?? null;
   const pedida = filtroAplicado.comparacao ?? null;
   if (comparacao === null || pedida === null) {
-    return { origem: resultado, colunas, linhas, rodape, grupos: null, ordemInicial: null };
+    return { origem: resultado, colunas, linhas, base: null, rodape, grupos: null, ordemInicial: null };
   }
 
   const principal = { inicio: filtroAplicado.inicio ?? "", fim: filtroAplicado.fim ?? "" };
@@ -205,25 +221,24 @@ export function tabelaDaGrade(resultado: ResultadoRentabilidade, marcadas: reado
     ];
   });
 
-  const tripla = (a: readonly CelulaRentabilidade[], b: readonly CelulaRentabilidade[]) =>
-    mostradas.flatMap(({ coluna, indice, lado }): CelulaRentabilidade[] => {
-      const p = a[indice] ?? null;
-      const c = b[lado] ?? null;
-      return [p, c, variacao(p, c, coluna.tipo)];
-    });
+  const doisPeriodos = mostradas.flatMap(({ coluna, indice, lado }): ColunaGuardada[] => {
+    const p = linhas.colunas[indice]!;
+    const c = comparacao.linhas.colunas[lado]!;
+    return [p, c, colunaDaVariacao(p, c, coluna.tipo, linhas.total)];
+  });
+  const totais = mostradas.flatMap(({ coluna, indice, lado }): CelulaRentabilidade[] => {
+    const p = rodape[indice] ?? null;
+    const c = comparacao.rodape[lado] ?? null;
+    return [p, c, variacao(p, c, coluna.tipo)];
+  });
 
   const rl = colunas.findIndex((c) => c.chave === CHAVE_DA_RL);
-  const ordem = linhas.map((linha, i): CelulaRentabilidade[] => [linha[rl] ?? null, i]);
-  const emOrdem = (rl < 0 ? ordem : ordenar(ordem, 0, "desc")).map(([, i]) => i as number);
-
   return {
     origem: resultado,
     colunas: [...textos.map((t) => t.coluna), ...planas],
-    linhas: emOrdem.map((i) => {
-      const linha = linhas[i] ?? [];
-      return [...textos.map((t) => linha[t.indice] ?? null), ...tripla(linha, comparacao.linhas[i] ?? [])];
-    }),
-    rodape: [...textos.map((t) => rodape[t.indice] ?? null), ...tripla(rodape, comparacao.rodape)],
+    linhas: { total: linhas.total, colunas: [...textos.map((t) => linhas.colunas[t.indice]!), ...doisPeriodos] },
+    base: rl < 0 ? null : ordenar(linhas, rl, "desc"),
+    rodape: [...textos.map((t) => rodape[t.indice] ?? null), ...totais],
     grupos: mostradas.map(({ coluna }) => ({
       chave: coluna.chave,
       rotulo: coluna.rotulo,
@@ -233,3 +248,13 @@ export function tabelaDaGrade(resultado: ResultadoRentabilidade, marcadas: reado
     ordemInicial: rl < 0 ? null : `${colunas[rl]!.rotulo} ${nome.principal}`,
   };
 }
+
+/**
+ * As linhas em exibição: as posições delas, na ordem escolhida ou, sem escolha, na que a grade abre. **A grade, o gráfico e a planilha
+ * usam sempre esta lista**, e nunca "todas as linhas": é nela que o filtro pelo título da coluna vai entrar.
+ */
+export function linhasEmExibicao(tabela: TabelaDaGrade, ordem: Ordem | null): Uint32Array {
+  const efetiva = resolverOrdem(ordem, tabela.colunas);
+  if (efetiva) return ordenar(tabela.linhas, efetiva.indice, efetiva.direcao, tabela.base);
+  return tabela.base ?? todasAsLinhas(tabela.linhas.total);
+}
```

**Modificar** `client-new-kpi/lib/rentabilidade/colunasCalculadas.ts`:

```diff
@@ -1,4 +1,5 @@
 import { calcular, interpretar, textoDaConta, type Arvore, type CatalogoDaConta } from "@/lib/rentabilidade/conta";
+import { colunaDeNumeros, type ColunaGuardada, type Linhas } from "@/lib/rentabilidade/linhas";
 import type {
   CelulaRentabilidade,
   ColunaCalculada,
@@ -66,20 +67,20 @@ export function contagensDoPedido(dados: ColunasCalculadas | undefined, veCusto:
   return [...new Set(visiveis.flatMap((c) => camposContados(c.itens!)))];
 }
 
-/** Onde está, numa linha do resultado, o valor de cada parte de uma conta. */
+/** Em que coluna está o valor de cada parte de uma conta. */
 type Posicoes = (item: ItemDaConta) => number;
 
 const chaveDoItem = (item: ItemDaConta): string => (item.tipo === "contagem" ? CONTAGEM + item.valor : item.valor);
 
-function valorNaLinha(linha: readonly CelulaRentabilidade[], indice: number): number | null {
-  const v = linha[indice] ?? null;
-  if (v === null || v === "") return null;
+function comoNumero(v: CelulaRentabilidade | undefined): number | null {
+  if (v === null || v === undefined || v === "") return null;
   const numero = Number(v);
   return Number.isFinite(numero) ? numero : null;
 }
 
 interface Pronta {
   coluna: ColunaRentabilidade;
+  itens: readonly ItemDaConta[];
   arvore: Arvore;
   /** Usa contagem: não tem total, porque distintos não se somam. */
   semTotal: boolean;
@@ -116,6 +117,7 @@ function separar(resultado: ResultadoRentabilidade, dados: ColunasCalculadas): {
         dica: contagemSozinha ? `Contagem sem repetir: ${conta}` : `${rotulo} = ${conta}`,
         ...(contados.length > 0 ? { dicaDoTotal: SEM_TOTAL } : {}),
       },
+      itens: c.itens,
       arvore: lida.arvore,
       semTotal: contados.length > 0,
     });
@@ -123,6 +125,16 @@ function separar(resultado: ResultadoRentabilidade, dados: ColunasCalculadas): {
   return { prontas, esperando };
 }
 
+/** A conta feita em cada linha. A coluna de cada parte é achada uma vez só, e não a cada linha. */
+function colunaDaConta({ itens, arvore }: Pronta, linhas: Linhas, posicao: Posicoes): ColunaGuardada {
+  const colunaDe = new Map(itens.map((item) => [item, linhas.colunas[posicao(item)]]));
+  const resultados = new Float64Array(linhas.total);
+  for (let l = 0; l < linhas.total; l++) {
+    resultados[l] = calcular(arvore, (item) => comoNumero(colunaDe.get(item)?.valor(l))) ?? NaN;
+  }
+  return colunaDeNumeros(resultados);
+}
+
 /**
  * O resultado com as colunas calculadas no fim, na ordem do código, e sem as contagens que a API mandou só para elas. Sem nenhuma das
  * duas, **devolve o mesmo objeto**: quem não tem coluna calculada continua com a grade de antes.
@@ -145,30 +157,28 @@ export function comColunasCalculadas(
     const mapa = new Map(chaves.map((chave, i) => [chave, i]));
     return (item) => mapa.get(chaveDoItem(item)) ?? -1;
   };
-  const naLinha = (linha: readonly CelulaRentabilidade[], posicao: Posicoes): CelulaRentabilidade[] =>
-    prontas.map((p) => calcular(p.arvore, (item) => valorNaLinha(linha, posicao(item))));
-  // No rodapé, `""` é "não há total"; `null`, a divisão por zero.
-  const noRodape = (rodape: readonly CelulaRentabilidade[], posicao: Posicoes): CelulaRentabilidade[] =>
-    prontas.map((p) => (p.semTotal ? "" : calcular(p.arvore, (item) => valorNaLinha(rodape, posicao(item)))));
-
-  const principal = posicoesEm(todas);
-  const comparada = posicoesEm(metricas);
-  const semContagens = (linha: readonly CelulaRentabilidade[]) => ficam.map((i) => linha[i] ?? null);
-  const ficamNaComparada = metricas.flatMap((chave, i) => (chave.startsWith(CONTAGEM) ? [] : [i]));
-  const semContagensNaComparada = (linha: readonly CelulaRentabilidade[]) => ficamNaComparada.map((i) => linha[i] ?? null);
+  /** As colunas e o total de um período, sem as contagens e com as calculadas no fim. */
+  const comAsContas = ({ linhas, rodape }: { linhas: Linhas; rodape: readonly CelulaRentabilidade[] }, chaves: readonly string[]) => {
+    const posicao = posicoesEm(chaves);
+    const semContagens = chaves.flatMap((chave, i) => (chave.startsWith(CONTAGEM) ? [] : [i]));
+    return {
+      linhas: {
+        total: linhas.total,
+        colunas: [...semContagens.map((i) => linhas.colunas[i]!), ...prontas.map((p) => colunaDaConta(p, linhas, posicao))],
+      },
+      rodape: [
+        ...semContagens.map((i) => rodape[i] ?? null),
+        // No rodapé, `""` é "não há total"; `null`, a divisão por zero.
+        ...prontas.map((p) => (p.semTotal ? "" : calcular(p.arvore, (item) => comoNumero(rodape[posicao(item)])))),
+      ],
+    };
+  };
 
   return {
     ...resultado,
+    ...comAsContas(resultado, todas),
     colunas: [...ficam.map((i) => resultado.colunas[i]!), ...prontas.map((p) => p.coluna)],
-    linhas: resultado.linhas.map((linha) => [...semContagens(linha), ...naLinha(linha, principal)]),
-    rodape: [...semContagens(resultado.rodape), ...noRodape(resultado.rodape, principal)],
-    comparacao: resultado.comparacao
-      ? {
-          ...resultado.comparacao,
-          linhas: resultado.comparacao.linhas.map((linha) => [...semContagensNaComparada(linha), ...naLinha(linha, comparada)]),
-          rodape: [...semContagensNaComparada(resultado.comparacao.rodape), ...noRodape(resultado.comparacao.rodape, comparada)],
-        }
-      : resultado.comparacao,
+    comparacao: resultado.comparacao ? { ...resultado.comparacao, ...comAsContas(resultado.comparacao, metricas) } : resultado.comparacao,
   };
 }
 
```

**Modificar** `client-new-kpi/lib/rentabilidade/editorDaConta.ts`:

```diff
@@ -169,8 +169,8 @@ export function exemplo(
   itens: readonly ItemDaConta[],
   catalogo: CatalogoDaConta,
 ): Exemplo | null {
-  const linha = resultado.linhas[indice];
-  if (linha === undefined) return null;
+  if (indice >= resultado.linhas.total) return null;
+  const celula = (coluna: number) => resultado.linhas.colunas[coluna]?.valor(indice) ?? null;
   const posicaoDe = (item: ItemDaConta) =>
     resultado.colunas.findIndex((c) => c.chave === (item.tipo === "contagem" ? `CONT_${item.valor}` : item.valor));
   const naConta = (item: ItemDaConta) => item.tipo === "coluna" || item.tipo === "contagem";
@@ -178,7 +178,7 @@ export function exemplo(
   const partes = itens.map((item) => {
     if (!naConta(item)) return "";
     const i = posicaoDe(item);
-    return i < 0 ? null : formatar(linha[i] ?? null, resultado.colunas[i]!);
+    return i < 0 ? null : formatar(celula(i), resultado.colunas[i]!);
   });
   const lida = interpretar(itens, catalogo);
   const falta = itens.some((item) => naConta(item) && posicaoDe(item) < 0);
@@ -188,12 +188,12 @@ export function exemplo(
       ? null
       : formatar(
           calcular(lida.arvore, (item) => {
-            const v = linha[posicaoDe(item)] ?? null;
+            const v = celula(posicaoDe(item));
             return v === null ? null : Number(v);
           }),
           { chave: "", rotulo: "", tipo: "calculada", casas: soContagem ? 0 : 2 },
         );
-  const nome = resultado.colunas.flatMap((c, i) => (c.tipo === "texto" && linha[i] !== null ? [formatar(linha[i]!, c)] : []));
+  const nome = resultado.colunas.flatMap((c, i) => (c.tipo === "texto" && celula(i) !== null ? [formatar(celula(i), c)] : []));
   return { linha: nome.join(" · "), partes, total };
 }
 
```

**Modificar** `client-new-kpi/lib/rentabilidade/painel.ts`:

```diff
@@ -449,7 +449,7 @@ export function avisoDoExclusivo(filtro: ApuracaoRentabilidade): string | null {
  */
 export function avisoDosPedidosSemImposto({ colunas, linhas, rodape, filtroAplicado, comparacao }: ResultadoRentabilidade): string | null {
   const impostos = ["VLCBS_LIQ", "VLIBS_LIQ"].map((chave) => colunas.findIndex((c) => c.chave === chave));
-  if (filtroAplicado.tipoAnalise !== "venda" || linhas.length === 0 || impostos.includes(-1)) return null;
+  if (filtroAplicado.tipoAnalise !== "venda" || linhas.total === 0 || impostos.includes(-1)) return null;
   // O total do outro período não tem as colunas de texto.
   const textos = colunas.filter((c) => c.tipo === "texto").length;
   const semImposto =
```

- [ ] **Passo 4: o gráfico, a planilha e a tela.**

**Modificar** `client-new-kpi/lib/rentabilidade/grafico.ts`:

```diff
@@ -1,6 +1,6 @@
 import { formatar } from "@/lib/rentabilidade/formato";
-import { ordenar } from "@/lib/rentabilidade/ordenacao";
-import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";
+import type { ColunaGuardada, Linhas } from "@/lib/rentabilidade/linhas";
+import type { ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";
 
 /**
  * O gráfico de colunas da receita líquida (ESPECIFICACAO §6.4): quais barras saem, a escala do
@@ -18,8 +18,8 @@ export interface Barra {
 const CHAVE_DA_RL = "RECEITA_LIQUIDA";
 
 /**
- * As barras do gráfico: as `limite` linhas de **maior receita líquida**, em ordem decrescente —
- * seja qual for a ordem que a pessoa escolheu na grade.
+ * As barras do gráfico: as `limite` linhas de **maior receita líquida** entre as que estão em exibição
+ * (`linhasEmExibicao`), em ordem decrescente — seja qual for a ordem que a pessoa escolheu na grade.
  *
  * - `null` = **não há gráfico**: com dois ou mais agrupamentos a 9815 não o desenha
  *   (`:16521-16529`). Contam os agrupamentos do pedido, e não as colunas de texto: uma dimensão
@@ -29,39 +29,52 @@ const CHAVE_DA_RL = "RECEITA_LIQUIDA";
  * - **Na comparação de períodos** as barras são as mesmas, escolhidas pelo período principal, e cada
  *   uma leva a RL do comparado.
  */
-export function barras(resultado: ResultadoRentabilidade, limite: number): Barra[] | null {
+export function barras(resultado: ResultadoRentabilidade, limite: number, emExibicao: Uint32Array): Barra[] | null {
   const { colunas, linhas, filtroAplicado } = resultado;
   if (filtroAplicado.agrupamentos.length >= 2) return null;
 
   const rl = colunas.findIndex((c) => c.chave === CHAVE_DA_RL);
   if (rl < 0 || limite <= 0) return [];
 
-  const comValor = linhas.flatMap((l, i): CelulaRentabilidade[][] => {
-    const v = l[rl];
-    return v !== null && v !== undefined && Number.isFinite(Number(v)) ? [[Number(v), i]] : [];
-  });
   // As linhas do comparado só têm métricas: a RL está na posição dela entre elas.
-  const comparadas = resultado.comparacao?.linhas;
   const lado = colunas.slice(0, rl).filter((c) => c.tipo !== "texto").length;
-  return ordenar(comValor, 0, "desc")
-    .slice(0, limite)
-    .map(([valor, i]) => ({
-      rotulo: rotuloDa(linhas[i as number] ?? [], colunas),
-      valor: valor as number,
-      ...(comparadas ? { comparado: Number(comparadas[i as number]?.[lado] ?? 0) } : {}),
-    }));
+  const comparada = resultado.comparacao?.linhas.colunas[lado];
+  return asMaiores(linhas.colunas[rl]!, emExibicao, limite).map(({ linha, valor }) => ({
+    rotulo: rotuloDa(linhas, linha, colunas),
+    valor,
+    ...(resultado.comparacao ? { comparado: Number(comparada?.valor(linha) ?? 0) } : {}),
+  }));
+}
+
+/**
+ * As `limite` linhas de maior valor, numa passada só: ordenar meio milhão de linhas por causa de dez barras prenderia a tela. No empate
+ * vale a que a API mandou antes, e não a que está antes na grade.
+ */
+function asMaiores(coluna: ColunaGuardada, emExibicao: Uint32Array, limite: number): { linha: number; valor: number }[] {
+  const maiores: { linha: number; valor: number }[] = [];
+  for (const linha of emExibicao) {
+    const celula = coluna.valor(linha);
+    const valor = Number(celula);
+    if (celula === null || !Number.isFinite(valor)) continue;
+    let lugar = maiores.length;
+    for (let m = maiores[lugar - 1]; m && (m.valor < valor || (m.valor === valor && m.linha > linha)); m = maiores[lugar - 1]) lugar--;
+    if (lugar >= limite) continue;
+    maiores.splice(lugar, 0, { linha, valor });
+    if (maiores.length > limite) maiores.pop();
+  }
+  return maiores;
 }
 
 /**
  * A descrição da dimensão: numa dimensão com código e descrição (RCA = CODRCA + RCA), a segunda
  * coluna de texto; numa de uma coluna só (UF, Data, %ICMS), ela mesma. Sem descrição, o código.
  */
-function rotuloDa(linha: readonly CelulaRentabilidade[], colunas: readonly ColunaRentabilidade[]): string {
+function rotuloDa(linhas: Linhas, linha: number, colunas: readonly ColunaRentabilidade[]): string {
   // As colunas de agrupamento são as de texto, e a API as manda primeiro, código antes do nome.
   const [codigo, descricao] = colunas.flatMap((coluna, i) => (coluna.tipo === "texto" ? [{ coluna, i }] : []));
   for (const c of [descricao, codigo]) {
     if (!c) continue;
-    const texto = formatar(linha[c.i] ?? null, c.coluna).trim();
+    const texto = formatar(linhas.colunas[c.i]?.valor(linha) ?? null, c.coluna).trim();
     if (texto !== "") return texto;
   }
   // Sem coluna de agrupamento há uma linha só, a do total.
```

**Modificar** `client-new-kpi/lib/rentabilidade/exportar.ts`:

```diff
@@ -1,6 +1,6 @@
 import { baixar, gerarPlanilha as escreverXlsx, type Celula, type Estilo, type Planilha } from "@/lib/excel";
 import { formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
-import { ordenar, resolverOrdem, type Ordem } from "@/lib/rentabilidade/ordenacao";
+import { resolverOrdem, type Ordem } from "@/lib/rentabilidade/ordenacao";
 import {
   avisoDoExclusivo,
   avisoDosPedidosSemImposto,
@@ -36,8 +36,10 @@ import type {
 export interface ContextoDaExportacao {
   /** Os rótulos das dimensões, os filtros travados e o padrão das Opções (`/opcoes`). */
   opcoes: Pick<OpcoesRentabilidade, "dimensoes" | "filiais" | "acessos" | "padroes">;
-  /** A ordem escolhida na grade; `null` = a padrão (RL decrescente). */
+  /** A ordem escolhida na grade, para o cabeçalho a dizer; `null` = a padrão (RL decrescente). */
   ordem: Ordem | null;
+  /** As linhas em exibição, na ordem delas (`linhasEmExibicao`). */
+  emExibicao: Uint32Array;
   /** As métricas marcadas na comparação de períodos; `null` = as do padrão. */
   metricas?: readonly string[] | null;
 }
@@ -169,14 +171,11 @@ export async function gerarPlanilha(
     visiveis === null || visiveis.has(coluna.chave) ? [{ coluna, indice }] : [],
   );
 
-  // A mesma ordenação da grade, sobre as linhas inteiras (a coluna da ordem pode estar escondida).
-  const ordem = resolverOrdem(contexto.ordem, tabela.colunas);
-  const linhas = ordem ? ordenar(tabela.linhas, ordem.indice, ordem.direcao) : tabela.linhas;
-
+  const { emExibicao } = contexto;
   const titulos: Celula[] = [{ v: "Rank", s: TITULO }, ...colunas.map(({ coluna }) => ({ v: coluna.rotulo, s: TITULO }))];
-  const corpo = linhas.map((linha, posicao): Celula[] => [
+  const corpo = Array.from(emExibicao, (linha, posicao): Celula[] => [
     { v: posicao + 1, z: "0" },
-    ...colunas.map(({ coluna, indice }) => celula(linha[indice] ?? null, coluna)),
+    ...colunas.map(({ coluna, indice }) => celula(tabela.linhas.colunas[indice]!.valor(linha), coluna)),
   ]);
   const rodape: Celula[] = [
     { v: "Total", s: RODAPE },
@@ -192,7 +191,7 @@ export async function gerarPlanilha(
   // Larguras pelo texto mais comprido (o mesmo cálculo da grade) ou pelo título; a folga é do
   // Excel, que mede em dígitos da fonte padrão e corta o negrito do rodapé sem ela.
   const larguras = [
-    Math.max("Total".length, String(linhas.length).length) + 2,
+    Math.max("Total".length, String(emExibicao.length).length) + 2,
     // Piso de 10: o ExcelJS toma a largura 9 por "padrão" e não a grava.
     ...colunas.map(({ coluna, indice }) => {
       const texto = larguraEmCaracteres(tabela.linhas, indice, coluna, tabela.rodape[indice] ?? null);
```

**Modificar** `client-new-kpi/app/rentabilidade/GradeVirtual.tsx`:

```diff
@@ -4,9 +4,10 @@ import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useStat
 import { cn } from "@/lib/cn";
 import { SEM_VARIACAO, colunaDeCodigos, formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
 import { alturaDaLinha, colunasPresas, escalaDaCaixa, janela, passoDasLinhas } from "@/lib/rentabilidade/janela";
-import { ordenar, proximaOrdem, resolverOrdem, type Direcao, type Ordem } from "@/lib/rentabilidade/ordenacao";
+import type { Linhas } from "@/lib/rentabilidade/linhas";
+import { proximaOrdem, resolverOrdem, type Direcao, type Ordem } from "@/lib/rentabilidade/ordenacao";
 import type { ColunaDaTabela, TabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
-import type { CelulaRentabilidade, ColunaRentabilidade } from "@/types/rentabilidade";
+import type { ColunaRentabilidade } from "@/types/rentabilidade";
 
 /**
  * A grade da Rentabilidade (ESPECIFICACAO §6.3), no desenho da tabela da DRE (`TabelaDre`): as
@@ -30,8 +31,8 @@ import type { CelulaRentabilidade, ColunaRentabilidade } from "@/types/rentabili
  * - **Cabeçalho e rodapé** fixos (`sticky`); o Rank e as colunas de agrupamento presas na rolagem
  *   lateral até a metade da largura (`colunasPresas`).
  * - **Ordem:** a da 9815 (RL decrescente) ao abrir; o clique no cabeçalho alterna a direção. O
- *   Rank é a posição na ordem atual. A escolha mora em quem usa a grade (`ordem` / `aoMudarOrdem`),
- *   porque a exportação sai na mesma ordem.
+ *   Rank é a posição na ordem atual. A escolha e as linhas em exibição moram em quem usa a grade
+ *   (`ordem` / `emExibicao`), porque o gráfico e a planilha usam as mesmas.
  * - **Na comparação de períodos** (`tabelaDaGrade`) o cabeçalho tem dois andares: a métrica em cima,
  *   os dois períodos e a variação embaixo. O resto é igual: para o corpo, são só mais colunas.
  */
@@ -76,16 +77,19 @@ interface Presa {
  */
 export const GradeVirtual = memo(function GradeVirtual({
   tabela,
+  emExibicao,
   ordem,
   aoMudarOrdem,
 }: {
   tabela: TabelaDaGrade;
+  /** As posições das linhas, na ordem em que aparecem (`linhasEmExibicao`). */
+  emExibicao: Uint32Array;
   /** A ordem escolhida pelo clique; `null` = a padrão (RL decrescente). */
   ordem: Ordem | null;
   aoMudarOrdem: (ordem: Ordem) => void;
 }) {
   const { origem, colunas, linhas, rodape, grupos } = tabela;
-  const total = linhas.length;
+  const total = emExibicao.length;
   const andares = grupos === null ? 1 : 2;
 
   const rolagem = useRef<HTMLDivElement>(null);
@@ -95,11 +99,6 @@ export const GradeVirtual = memo(function GradeVirtual({
   const efetiva = resolverOrdem(ordem, colunas);
   const indiceDaOrdem = efetiva?.indice ?? -1;
   const direcao: Direcao = efetiva?.direcao ?? "desc";
-  // Ordenar 7 mil linhas só quando a ordem ou o resultado mudam — nunca na rolagem.
-  const ordenadas = useMemo(() => {
-    const e = resolverOrdem(ordem, colunas);
-    return e ? ordenar(linhas, e.indice, e.direcao) : linhas;
-  }, [ordem, colunas, linhas]);
 
   const grade = useMemo<ColunaDaGrade[]>(
     () =>
@@ -221,7 +220,7 @@ export const GradeVirtual = memo(function GradeVirtual({
 
   const inicio = Math.min(faixa.inicio, total);
   const fim = Math.min(Math.max(faixa.fim, inicio), total);
-  const visiveis = ordenadas.slice(inicio, fim);
+  const visiveis = Array.from(emExibicao.subarray(inicio, fim));
   const altura = alturaLinha ?? ALTURA_INICIAL;
   const totalDeColunas = grade.length + 1;
 
@@ -321,6 +320,7 @@ export const GradeVirtual = memo(function GradeVirtual({
               key={inicio + k}
               posicao={inicio + k}
               indiceAria={inicio + k + andares + 1}
+              linhas={linhas}
               linha={linha}
               grade={grade}
               presaDoRank={presaDoRank}
@@ -384,6 +384,7 @@ export const GradeVirtual = memo(function GradeVirtual({
 const LinhaDaGrade = memo(function LinhaDaGrade({
   posicao,
   indiceAria,
+  linhas,
   linha,
   grade,
   presaDoRank,
@@ -392,7 +393,9 @@ const LinhaDaGrade = memo(function LinhaDaGrade({
   posicao: number;
   /** A linha da tabela, contando o cabeçalho. */
   indiceAria: number;
-  linha: readonly CelulaRentabilidade[];
+  linhas: Linhas;
+  /** A linha, entre todas as do resultado. */
+  linha: number;
   grade: ColunaDaGrade[];
   presaDoRank: Presa | null;
   presas: (Presa | null)[];
@@ -416,7 +419,7 @@ const LinhaDaGrade = memo(function LinhaDaGrade({
       </td>
       {grade.map((c, j) => {
         const p = presas[j] ?? null;
-        const texto = formatar(linha[c.indice] ?? null, c.coluna);
+        const texto = formatar(linhas.colunas[c.indice]?.valor(linha) ?? null, c.coluna);
         if (c.forma === "nome") {
           return (
             <td key={c.coluna.chave} className={cn(CELULA, "text-[var(--text-primary)]", classeDaPresa(p))} style={estiloDaPresa(p)}>
```

**Modificar** `client-new-kpi/app/rentabilidade/GraficoDeColunas.tsx`:

```diff
@@ -1,6 +1,6 @@
 "use client";
 
-import { memo, useId, useLayoutEffect, useRef, useState } from "react";
+import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
 import { cn } from "@/lib/cn";
 import { formatar } from "@/lib/rentabilidade/formato";
 import { abreviar, barras, escalaDoEixo, type Barra } from "@/lib/rentabilidade/grafico";
@@ -9,7 +9,7 @@ import type { ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentab
 
 /**
  * O gráfico de colunas da receita líquida (ESPECIFICACAO §6.4): um painel recolhível abaixo da
- * grade, com as N primeiras pela RL decrescente. O N é o "Colunas no gráfico" de agora, e não o do
+ * grade, com as N primeiras das linhas em exibição pela RL decrescente. O N é o "Colunas no gráfico" de agora, e não o do
  * pedido que produziu o resultado: mudá-lo redesenha, sem apurar de novo. Com dois ou mais
  * agrupamentos o painel não existe, como na 9815.
  *
@@ -34,22 +34,26 @@ import type { ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentab
  */
 export const GraficoDeColunas = memo(function GraficoDeColunas({
   resultado,
+  emExibicao,
   limite,
 }: {
   resultado: ResultadoRentabilidade;
+  /** As posições das linhas à vista na grade (`linhasEmExibicao`). */
+  emExibicao: Uint32Array;
   limite: number;
 }) {
   const [aberto, setAberto] = useState(false);
   const idCorpo = useId();
 
-  const lista = barras(resultado, limite);
+  // Abrir e recolher o painel não percorre as linhas de novo.
+  const lista = useMemo(() => barras(resultado, limite, emExibicao), [resultado, limite, emExibicao]);
   const colunaDaRl = resultado.colunas.find((c) => c.chave === "RECEITA_LIQUIDA");
   if (lista === null) return null;
 
   // A coluna que dá o rótulo: a descrição da dimensão, ou a única (como em `barras`).
   const textos = resultado.colunas.filter((c) => c.tipo === "texto");
   const dimensao = (textos[1] ?? textos[0])?.rotulo;
-  const total = resultado.linhas.length;
+  const total = emExibicao.length;
   const quantas =
     lista.length === 0 ? "" : lista.length < total ? `${lista.length} primeiras de ${total}` : `${total} ${total === 1 ? "linha" : "linhas"}`;
 
```

**Modificar** `client-new-kpi/app/rentabilidade/JanelaDeColunasCalculadas.tsx`:

```diff
@@ -82,7 +82,7 @@ export function JanelaDeColunasCalculadas({
 
   // A que estava sendo mudada pode ter sido excluída na 9815: a conta montada vira uma nova.
   const emEdicao = dados.calculadas.find((c) => c.codigo === editando) ?? null;
-  const indice = resultado.linhas.length === 0 ? 0 : linha % resultado.linhas.length;
+  const indice = resultado.linhas.total === 0 ? 0 : linha % resultado.linhas.total;
   const naFormula = tela === "formula";
   const itens = naFormula ? itensDoRascunho(rascunho) : itensDosPassos(fita.passos);
   const lida = interpretar(itens, dados);
@@ -172,7 +172,7 @@ export function JanelaDeColunasCalculadas({
   const linhaDeExemplo = (
     <LinhaDeExemplo
       linha={exemplo(resultado, indice, [], dados)?.linha}
-      varias={resultado.linhas.length > 1}
+      varias={resultado.linhas.total > 1}
       onOutra={() => setLinha(indice + 1)}
     />
   );
```

**Modificar** `client-new-kpi/app/rentabilidade/page.tsx`:

```diff
@@ -30,7 +30,13 @@ import {
   reconciliarTravas,
 } from "@/lib/rentabilidade/painel";
 import { pedidoPadrao, pedidoPesado } from "@/lib/rentabilidade/pedido";
-import { esquecerCalculada, metricasDe, metricasVisiveis, tabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
+import {
+  esquecerCalculada,
+  linhasEmExibicao,
+  metricasDe,
+  metricasVisiveis,
+  tabelaDaGrade,
+} from "@/lib/rentabilidade/tabelaDaGrade";
 import type { Escolha } from "@/lib/rentabilidade/colunasDoComparativo";
 import type {
   ApuracaoRentabilidade,
@@ -180,7 +186,7 @@ export default function RentabilidadePage() {
   // resultado na tela (volta com ele ao cancelar ou falhar).
   const devolvido =
     !apurando && exibido
-      ? fatosDoResultado(exibido.linhas.length, apuracao.duracao, exibido.percentualDespesas, exibido.estoqueApuradoEm, exibido.comparacao)
+      ? fatosDoResultado(exibido.linhas.total, apuracao.duracao, exibido.percentualDespesas, exibido.estoqueApuradoEm, exibido.comparacao)
       : [];
   // O envio que a tela representa: o em curso, ou o que produziu o resultado na tela.
   const referencia = apurando ? enviado : envioDoExibido;
@@ -372,6 +378,8 @@ function AreaDoResultado({
     () => ({ ...tabelaDaGrade(completo, marcadas), origem: resultado }),
     [completo, resultado, marcadas],
   );
+  // As linhas que a grade, o gráfico e a planilha usam. Ordena só quando a ordem ou o resultado mudam, nunca na rolagem.
+  const emExibicao = useMemo(() => linhasEmExibicao(tabela, ordem), [tabela, ordem]);
 
   const aoMudarColunas = (nova: Escolha) => {
     mudarEscolha(nova);
@@ -447,7 +455,7 @@ function AreaDoResultado({
           <BotaoExpandir expandida={expandida} onAlternar={() => setExpandida((e) => !e)} oQue="a grade" />
           <BotaoExportar
             resultado={completo}
-            contexto={{ opcoes, ordem, metricas: escolha }}
+            contexto={{ opcoes, ordem, emExibicao, metricas: escolha }}
             apurando={apurando}
           />
         </div>
@@ -460,8 +468,8 @@ function AreaDoResultado({
           apurando && "resultado-anterior",
         )}
       >
-        <GradeVirtual tabela={tabela} ordem={ordem} aoMudarOrdem={setOrdem} />
-        <GraficoDeColunas resultado={resultado} limite={limiteDoGrafico} />
+        <GradeVirtual tabela={tabela} emExibicao={emExibicao} ordem={ordem} aoMudarOrdem={setOrdem} />
+        <GraficoDeColunas resultado={resultado} emExibicao={emExibicao} limite={limiteDoGrafico} />
       </div>
 
       {calculadas?.disponivel && (
@@ -551,7 +559,7 @@ function BotaoExportar({
   const emCurso = useRef(false);
   /** A falha, presa ao resultado em que aconteceu: com outro resultado ela não vale mais. */
   const [falha, setFalha] = useState<{ de: ResultadoRentabilidade; mensagem: string } | null>(null);
-  const semLinhas = resultado.linhas.length === 0;
+  const semLinhas = resultado.linhas.total === 0;
   const desabilitado = apurando || gerando || semLinhas;
 
   const exportar = async () => {
```

- [ ] **Passo 5: rodar e ver passar.** Os testes; o ensaio do `rt30`; e, de `client-new-kpi/`, o `tsc` e o `eslint`.

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt20 rt21 rt22 rt23 rt26b rt29 rt38
```

```bash
node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs --ensaio
```

Esperado: `saída 0` nos sete, o ensaio sem falha, e o `tsc` e o `eslint` sem nada.

- [ ] **Passo 6: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `refactor(rentabilidade): grade, gráfico e planilha pela posição da linha`.

### Tarefa 7: o fluxo novo na tela

A API e a tela voltam a se entender.

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/`: `_linhas.mjs`, `rt19_pedido_e_fluxo.mjs`, `rt20_resumo_e_painel.mjs`,
  `rt38_linhas_na_tela.mjs`
- Modificar: `client-new-kpi/types/rentabilidade.ts`, `client-new-kpi/lib/rentabilidade/fluxo.ts`

**Interfaces:**
- Consome: os pacotes (tarefa 3) e `LinhasChegando` (tarefa 5).
- Produz:
  - `PacoteDaApuracao` com `cabecalho`, `linhas` e `fim`; os tipos `CabecalhoDaApuracao`, `LinhasDaApuracao` e `FimDaApuracao`;
  - `class ApuracaoChegando { readonly cabecalho; get quantas(): number; juntar(bloco); resultado(rodape, rodapeDoComparado); previa(): ResultadoRentabilidade }`;
  - `resultadoDoFluxo(pacotes, signal, aoChegar?: (chegando: ApuracaoChegando) => void, aoPacote?)`, com o `aoChegar` a cada bloco. O `aoAguardar`
    de antes, que ninguém usava, sai.
- Nos testes, `_linhas.mjs`: `comListas(resultado)` e `pacotesDe(resultadoEmListas, porBloco = 2000)`.

- [ ] **Passo 1: escrever os testes que falham.** O resultado inteiro, a prévia, um bloco perdido, a conexão que cai, a falha no meio e um
  servidor que ainda é o de antes.

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/_linhas.mjs`:

```diff
@@ -13,3 +13,25 @@ export const guardado = (resultado) => ({
 /** De volta em listas: todas as linhas, ou só as das `posicoes`, na ordem delas. */
 export const emListas = (linhas, posicoes = Array.from({ length: linhas.total }, (_, l) => l)) =>
   Array.from(posicoes, (l) => linhas.colunas.map((c) => c.valor(l)));
+
+/** O resultado com as linhas de volta em listas, para comparar com o que se escreveu. */
+export const comListas = (resultado) => ({
+  ...resultado,
+  linhas: emListas(resultado.linhas),
+  ...(resultado.comparacao && { comparacao: { ...resultado.comparacao, linhas: emListas(resultado.comparacao.linhas) } }),
+});
+
+/** Os pacotes que a API manda por um resultado escrito em listas, de `porBloco` em `porBloco` linhas. */
+export function pacotesDe({ linhas, rodape, comparacao = null, ...cabecalho }, porBloco = 2000) {
+  const pacotes = [{
+    tipo: "cabecalho",
+    dados: {
+      ...cabecalho, total: null,
+      comparacao: comparacao && { percentualDespesas: comparacao.percentualDespesas, estoqueApuradoEm: comparacao.estoqueApuradoEm },
+    },
+  }];
+  for (let i = 0; i < linhas.length; i += porBloco)
+    pacotes.push({ tipo: "linhas", dados: { linhas: linhas.slice(i, i + porBloco), comparado: comparacao?.linhas.slice(i, i + porBloco) ?? null } });
+  pacotes.push({ tipo: "fim", dados: { quantidade: linhas.length, rodape, rodapeDoComparado: comparacao?.rodape ?? null } });
+  return pacotes;
+}
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs`:

```diff
@@ -1,5 +1,6 @@
 /**
- * rt38 — as linhas na tela, sem navegador e sem API (ESPECIFICACAO_MUITAS_LINHAS §4): como o navegador as guarda e as ordena.
+ * rt38 — as linhas na tela, sem navegador e sem API (ESPECIFICACAO_MUITAS_LINHAS §4): como o navegador as guarda, as ordena e
+ * as junta à medida que chegam.
  *
  *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs
  *
@@ -9,9 +10,10 @@ import assert from "node:assert/strict";
 import v8 from "node:v8";
 import vm from "node:vm";
 import { comColunasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
+import { ErroDaApuracao, resultadoDoFluxo } from "../../../../client-new-kpi/lib/rentabilidade/fluxo.ts";
 import { LinhasChegando, colunaDeNumeros, deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";
 import { ordenar } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
-import { emListas } from "./_linhas.mjs";
+import { comListas, emListas, pacotesDe } from "./_linhas.mjs";
 
 let n = 0;
 const eq = (achou, esperado, oque) => {
@@ -111,6 +113,54 @@ const VALOR = col("RECEITA_LIQUIDA", "valor");
     }
 }
 
+// ── Do fluxo ao resultado ──────────────────────────────────────────────────────────────────
+{
+  const escrito = {
+    colunas: [CODIGO, NOME, VALOR, col("LB", "valor")],
+    linhas: Array.from({ length: 5001 }, (_, i) => [i, `RCA ${i % 7}`, 5001 - i, i % 3 === 0 ? null : i / 4]),
+    rodape: [null, null, 12507501, 3125],
+    percentualDespesas: 33.516, estoqueApuradoEm: "2026-11-30", filtroAplicado: { agrupamentos: ["rca"] }, base: { id: "Epoca", rotulo: "Época" },
+    comparacao: { linhas: Array.from({ length: 5001 }, (_, i) => [i, 0]), rodape: [12502500, 0], percentualDespesas: 31.2, estoqueApuradoEm: "2026-10-31" },
+  };
+  const pacotes = pacotesDe(escrito);
+  async function* fluxo(lista, erro) {
+    yield* lista;
+    if (erro) throw erro;
+  }
+  const semFim = new AbortController().signal;
+  const rodar = (lista, erro) => resultadoDoFluxo(fluxo(lista, erro), semFim).then((r) => [r, null], (e) => [null, e]);
+
+  const chegadas = [];
+  let previa = null;
+  const r = await resultadoDoFluxo(fluxo(pacotes), semFim, (chegando) => {
+    chegadas.push([chegando.quantas, chegando.cabecalho.total]);
+    previa ??= chegando.previa();
+  });
+  eq(comListas(r), escrito, "5.001 linhas em três blocos, com o outro período: o resultado inteiro");
+  eq(chegadas, [[2000, null], [4000, null], [5001, null]], "a cada bloco, quantas já chegaram");
+  eq(
+    comListas(previa),
+    { ...escrito, linhas: escrito.linhas.slice(0, 2000), rodape: [null, null, null, null],
+      comparacao: { ...escrito.comparacao, linhas: escrito.comparacao.linhas.slice(0, 2000), rodape: [null, null] } },
+    "a prévia: as primeiras 2.000 linhas dos dois períodos, sem total",
+  );
+  ok(previa.filtroAplicado === r.filtroAplicado, "a prévia e o resultado são da mesma apuração: a rolagem não volta ao começo");
+
+  const [vazio] = await rodar(pacotesDe({ ...escrito, linhas: [], comparacao: null }));
+  eq([vazio.linhas.total, vazio.rodape, vazio.comparacao], [0, escrito.rodape, null], "nenhuma linha: o resultado existe, com o total");
+
+  const falhas = async (lista, texto, oque, erro) => {
+    const [saiu, e] = await rodar(lista, erro);
+    ok(saiu === null && e instanceof ErroDaApuracao && texto.test(e.message), `${oque}: ${e?.message}`);
+  };
+  const [cabecalho, b1, b2, b3, fim] = pacotes;
+  await falhas([cabecalho, b1, b3, fim], /incompleta: vieram 3\.001 de 5\.001 linhas/, "um bloco se perdeu");
+  await falhas([cabecalho, b1, b2], /encerrada antes do fim/, "a conexão acabou sem o fim");
+  await falhas([cabecalho, b1, b2], /interrompida antes do fim/, "a conexão caiu no meio", new TypeError("network error"));
+  await falhas([cabecalho, b1, { tipo: "falha", dados: { mensagem: "A base não respondeu." } }], /^A base não respondeu\.$/, "falha depois de um bloco");
+  await falhas([{ tipo: "resultado", dados: escrito }], /encerrada antes do fim/, "o servidor ainda é o de antes: não mostra nada pela metade");
+}
+
 // ── A memória ──────────────────────────────────────────────────────────────────────────────
 {
   v8.setFlagsFromString("--expose_gc");
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt19_pedido_e_fluxo.mjs`:

```diff
@@ -21,6 +21,7 @@ import {
   reduzir,
 } from "../../../../client-new-kpi/lib/rentabilidade/estado.ts";
 import { ApiError } from "../../../../client-new-kpi/services/apiClient.ts";
+import { comListas, pacotesDe } from "./_linhas.mjs";
 
 let n = 0;
 const eq = (achou, esperado, oque) => {
@@ -151,17 +152,17 @@ const resultado = {
   estoqueApuradoEm: null,
   filtroAplicado: pedido,
   base: { id: "Epoca", rotulo: "Época Distribuição" },
+  comparacao: null,
 };
+const [cabecalho, linhas, fim] = pacotesDe(resultado);
 const inicio = { tipo: "inicio", dados: { base: resultado.base, inicio: "2026-12-21T19:45:58-03:00" } };
 
 // Sucesso: POST no BFF, com corpo, sem cache, com o signal.
 {
-  const chamadas = falsoFetch(ndjson([inicio, { tipo: "aguarde", dados: { segundos: 15 } }, { tipo: "resultado", dados: resultado }]));
+  const chamadas = falsoFetch(ndjson([inicio, { tipo: "aguarde", dados: { segundos: 15 } }, cabecalho, linhas, fim]));
   const ctl = new AbortController();
-  const aguardes = [];
-  const r = await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal, (s) => aguardes.push(s));
-  eq(r, resultado, "o pacote resultado é devolvido");
-  eq(aguardes, [15], "o aguarde chega ao chamador");
+  const r = await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal);
+  eq(comListas(r), resultado, "os três pacotes viram o resultado");
   eq(chamadas[0].url, "/api/rentabilidade/apuracao", "POST no BFF");
   eq(chamadas[0].init.method, "POST", "método POST");
   eq(JSON.parse(chamadas[0].init.body), pedido, "o corpo é o pedido");
@@ -228,7 +229,7 @@ const inicio = { tipo: "inicio", dados: { base: resultado.base, inicio: "2026-12
   eq(erro.status, 200, "falha no fluxo: status 200");
 }
 // A base da resposta (daMesmaBase, a `exigirMesmaBase` da DRE): conferida no `inicio`, para parar
-// logo, e no `resultado`. Sem a base da sessão, ou sem a da resposta, também recusa.
+// logo, e no `cabecalho`. Sem a base da sessão, ou sem a da resposta, também recusa.
 {
   const minas = { id: "MinasRural", rotulo: "Minas Rural" };
   const rodar = async (pacotes, baseDaSessao) => {
@@ -248,31 +249,31 @@ const inicio = { tipo: "inicio", dados: { base: resultado.base, inicio: "2026-12
     }
   };
   const aguarde = { tipo: "aguarde", dados: { segundos: 15 } };
-  const pronto = { tipo: "resultado", dados: resultado };
 
-  const mesma = await rodar([inicio, aguarde, pronto], "Epoca");
-  eq([mesma.r, mesma.erro], [resultado, null], "mesma base: o resultado passa intacto");
-  eq(mesma.vistos, ["inicio", "aguarde", "resultado"], "… e todos os pacotes chegam a quem consome");
+  const mesma = await rodar([inicio, aguarde, cabecalho, linhas, fim], "Epoca");
+  eq([comListas(mesma.r), mesma.erro], [resultado, null], "mesma base: o resultado passa intacto");
+  eq(mesma.vistos, ["inicio", "aguarde", "cabecalho", "linhas", "fim"], "… e todos os pacotes chegam a quem consome");
 
-  const noInicio = await rodar([{ ...inicio, dados: { ...inicio.dados, base: minas } }, aguarde, pronto], "Epoca");
+  const noInicio = await rodar([{ ...inicio, dados: { ...inicio.dados, base: minas } }, aguarde, cabecalho], "Epoca");
   ok(noInicio.erro instanceof ErroDaApuracao, "outra base no inicio: ErroDaApuracao");
   ok(noInicio.erro.message.includes("veio de outra base (MinasRural)") && noInicio.erro.message.includes("não foram exibidos"),
     "… com a mensagem que a DRE usa");
   eq([noInicio.vistos, noInicio.cancelado], [[], true], "… sem ler mais nada, e com o fluxo solto (a API cancela a consulta)");
 
-  const noFim = await rodar([inicio, aguarde, { tipo: "resultado", dados: { ...resultado, base: minas } }], "Epoca");
-  ok(noFim.erro instanceof ErroDaApuracao && noFim.erro.message.includes("MinasRural") && noFim.r === null,
-    "outra base no resultado: os números não saem");
+  const noCabecalho = await rodar([inicio, aguarde, { tipo: "cabecalho", dados: { ...cabecalho.dados, base: minas } }, linhas, fim], "Epoca");
+  ok(noCabecalho.erro instanceof ErroDaApuracao && noCabecalho.erro.message.includes("MinasRural") && noCabecalho.r === null,
+    "outra base no cabeçalho: os números não saem");
+  eq([noCabecalho.vistos, noCabecalho.cancelado], [["inicio", "aguarde"], true], "… e nenhuma linha é lida");
 
-  const semBase = await rodar([{ tipo: "inicio", dados: { inicio: inicio.dados.inicio } }, pronto], "Epoca");
+  const semBase = await rodar([{ tipo: "inicio", dados: { inicio: inicio.dados.inicio } }, cabecalho], "Epoca");
   ok(semBase.erro instanceof ErroDaApuracao && semBase.erro.message.includes("(nenhuma)"), "resposta sem base: recusada");
-  const semSessao = await rodar([inicio, pronto], undefined);
+  const semSessao = await rodar([inicio, cabecalho], undefined);
   ok(semSessao.erro instanceof ErroDaApuracao && /base da sessão/.test(semSessao.erro.message), "sessão sem base: recusada");
 
   const recusa = await rodar([inicio, { tipo: "falha", dados: { mensagem: "Sem acesso." } }], "Epoca");
   eq(recusa.erro?.message, "Sem acesso.", "o pacote falha, que não traz base, segue com a razão dele");
 }
-// Fluxo que acaba sem resultado nem falha (e sem cancelamento): erro, não silêncio.
+// Fluxo que acaba sem `fim` nem `falha` (e sem cancelamento): erro, não silêncio.
 {
   falsoFetch(ndjson([inicio]));
   const ctl = new AbortController();
@@ -302,7 +303,7 @@ const inicio = { tipo: "inicio", dados: { base: resultado.base, inicio: "2026-12
   });
   globalThis.fetch = async () => new Response(corpo, { status: 200 });
   const ctl = new AbortController();
-  const andamento = resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal, () => {}, () => ctl.abort());
+  const andamento = resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal, undefined, () => ctl.abort());
   eq(await andamento, null, "cancelado no meio do fluxo: null, sem erro");
 }
 globalThis.fetch = fetchOriginal;
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs`:

```diff
@@ -55,7 +55,7 @@ import { MODOS } from "../../../../client-new-kpi/lib/modosDePeriodo.ts";
 import { atalhosPeriodo } from "../../../../client-new-kpi/lib/periodos.ts";
 import { MODOS_DE_PERIODO, atalhosDaRentabilidade } from "../../../../client-new-kpi/lib/rentabilidade/periodo.ts";
 import { apurar, resultadoDoFluxo, ErroDaApuracao } from "../../../../client-new-kpi/lib/rentabilidade/fluxo.ts";
-import { guardado } from "./_linhas.mjs";
+import { comListas, guardado, pacotesDe } from "./_linhas.mjs";
 
 let n = 0;
 const eq = (achou, esperado, oque) => {
@@ -805,13 +805,13 @@ const pedido = r01;
   // Depois do cabeçalho o limite do fetch não vale mais: um fluxo que dura mais que ele, com
   // batimentos dentro do prazo, chega ao fim. Se o relógio do fetch sobrevivesse ao cabeçalho,
   // o corpo cairia junto aos 60 ms.
-  const resultado = { colunas: [], linhas: [], rodape: [], percentualDespesas: null, estoqueApuradoEm: null, filtroAplicado: pedido, base: { id: "Epoca", rotulo: "Época" } };
+  const resultado = { colunas: [], linhas: [], rodape: [], percentualDespesas: null, estoqueApuradoEm: null, filtroAplicado: pedido, base: { id: "Epoca", rotulo: "Época" }, comparacao: null };
   const pacotes = [
     { tipo: "inicio", dados: { base: resultado.base, inicio: "2026-12-22T10:00:00-03:00" } },
     { tipo: "aguarde", dados: { segundos: 15 } },
     { tipo: "aguarde", dados: { segundos: 30 } },
     { tipo: "aguarde", dados: { segundos: 45 } },
-    { tipo: "resultado", dados: resultado },
+    ...pacotesDe(resultado),
   ];
   globalThis.fetch = async (url, init) => {
     const corpo = new ReadableStream({
@@ -828,7 +828,7 @@ const pedido = r01;
   };
   const ctl = new AbortController();
   const r = await resultadoDoFluxo(apurar(pedido, ctl.signal, 60), ctl.signal);
-  eq(r, resultado, "fluxo mais longo que o limite do cabeçalho, com batimentos: chega ao resultado");
+  eq(comListas(r), resultado, "fluxo mais longo que o limite do cabeçalho, com batimentos: chega ao resultado");
 }
 globalThis.fetch = fetchOriginal;
 
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt19 rt20 rt38
```

Esperado: `saída 1` nos três, com `A conexão foi encerrada antes do fim da apuração`: a tela ainda espera o `resultado`.

- [ ] **Passo 3: os pacotes e a junção.**

**Modificar** `client-new-kpi/types/rentabilidade.ts`:

```diff
@@ -198,12 +198,34 @@ export interface ItemDeBusca {
   nome: string;
 }
 
+/** O pacote `cabecalho`: o que se sabe quando a primeira linha chega do banco. */
+export interface CabecalhoDaApuracao extends Omit<ResultadoRentabilidade, "linhas" | "rodape" | "comparacao"> {
+  /** Quantas linhas vão chegar; `null` quando a API não sabe. */
+  total: number | null;
+  comparacao: Pick<ComparacaoDoResultado, "percentualDespesas" | "estoqueApuradoEm"> | null;
+}
+
+/** O pacote `linhas`: arrays alinhados às colunas e, na comparação, as métricas do outro período. */
+export interface LinhasDaApuracao {
+  linhas: CelulaRentabilidade[][];
+  comparado: CelulaRentabilidade[][] | null;
+}
+
+/** O pacote `fim`: os totais e quantas linhas a API mandou. */
+export interface FimDaApuracao {
+  quantidade: number;
+  rodape: CelulaRentabilidade[];
+  rodapeDoComparado: CelulaRentabilidade[] | null;
+}
+
 /**
- * Os pacotes do fluxo NDJSON da apuração. Cancelado, o fluxo termina sem `resultado` nem
+ * Os pacotes do fluxo NDJSON da apuração, na ordem. Cancelado, o fluxo termina sem `fim` nem
  * `falha`.
  */
 export type PacoteDaApuracao =
   | { tipo: "inicio"; dados: { base: BaseDaSessao; inicio: string } }
   | { tipo: "aguarde"; dados: { segundos: number } }
-  | { tipo: "resultado"; dados: ResultadoRentabilidade }
+  | { tipo: "cabecalho"; dados: CabecalhoDaApuracao }
+  | { tipo: "linhas"; dados: LinhasDaApuracao }
+  | { tipo: "fim"; dados: FimDaApuracao }
   | { tipo: "falha"; dados: { mensagem: string } };
```

**Modificar** `client-new-kpi/lib/rentabilidade/fluxo.ts`:

```diff
@@ -1,8 +1,12 @@
 import { ApiError } from "@/services/apiClient";
 import { exigirMesmaBase } from "@/lib/baseDaResposta";
 import { lerNdjson, SILENCIO_MAXIMO_MS, SilencioDoServidor } from "@/lib/loteDeDetalhe";
+import { LinhasChegando } from "@/lib/rentabilidade/linhas";
 import type {
   ApuracaoRentabilidade,
+  CabecalhoDaApuracao,
+  CelulaRentabilidade,
+  LinhasDaApuracao,
   PacoteDaApuracao,
   ResultadoRentabilidade,
 } from "@/types/rentabilidade";
@@ -103,7 +107,7 @@ export async function* apurar(
 /**
  * Os pacotes, conferidos contra a base da sessão: a segunda barreira da DRE (`exigirMesmaBase`).
  * No `inicio`, para parar logo — lançar aqui fecha o fluxo, e a API cancela a consulta — e de novo
- * no `resultado`, que é o que vai para a tela. O erro sai do `resultadoDoFluxo` como
+ * no `cabecalho`, antes de qualquer linha. O erro sai do `resultadoDoFluxo` como
  * `ErroDaApuracao`, com a mensagem que a DRE usa.
  */
 export async function* daMesmaBase(
@@ -111,32 +115,84 @@ export async function* daMesmaBase(
   baseDaSessao: string | undefined,
 ): AsyncGenerator<PacoteDaApuracao> {
   for await (const pacote of pacotes) {
-    if (pacote.tipo === "inicio" || pacote.tipo === "resultado") exigirMesmaBase(pacote.dados, baseDaSessao);
+    if (pacote.tipo === "inicio" || pacote.tipo === "cabecalho") exigirMesmaBase(pacote.dados, baseDaSessao);
     yield pacote;
   }
 }
 
+/** Uma apuração que ainda está chegando: o cabeçalho e as linhas guardadas até agora. */
+export class ApuracaoChegando {
+  readonly #principal: LinhasChegando;
+  readonly #comparado: LinhasChegando | null;
+
+  constructor(readonly cabecalho: CabecalhoDaApuracao) {
+    this.#principal = new LinhasChegando(cabecalho.colunas);
+    // As linhas do outro período só têm as métricas.
+    this.#comparado = cabecalho.comparacao && new LinhasChegando(cabecalho.colunas.filter((c) => c.tipo !== "texto"));
+  }
+
+  /** Quantas linhas já chegaram. */
+  get quantas(): number {
+    return this.#principal.total;
+  }
+
+  juntar({ linhas, comparado }: LinhasDaApuracao): void {
+    this.#principal.juntar(linhas);
+    this.#comparado?.juntar(comparado ?? []);
+  }
+
+  /** O resultado com as linhas que já chegaram e os totais dados. */
+  resultado(rodape: CelulaRentabilidade[], rodapeDoComparado: CelulaRentabilidade[]): ResultadoRentabilidade {
+    const { colunas, percentualDespesas, estoqueApuradoEm, filtroAplicado, base, comparacao } = this.cabecalho;
+    return {
+      colunas, percentualDespesas, estoqueApuradoEm, filtroAplicado, base, rodape,
+      linhas: this.#principal.fechar(),
+      comparacao: comparacao && this.#comparado && { ...comparacao, linhas: this.#comparado.fechar(), rodape: rodapeDoComparado },
+    };
+  }
+
+  /** O que já dá para mostrar: as linhas que chegaram, com o total vazio, que só vem no fim. */
+  previa(): ResultadoRentabilidade {
+    const { colunas } = this.cabecalho;
+    return this.resultado(colunas.map(() => null), colunas.flatMap((c) => (c.tipo === "texto" ? [] : [null])));
+  }
+}
+
 /**
- * Consome o fluxo até o fim. Devolve o `resultado`; **`null` se foi cancelado** (sem erro:
- * cancelar não é falha); lança `ErroDaApuracao` com a razão num pacote `falha`, num erro antes
- * do fluxo, ou num fluxo que acabou sem nada (conexão cortada).
+ * Consome o fluxo até o fim e junta as linhas. Devolve o resultado inteiro; **`null` se foi
+ * cancelado** (sem erro: cancelar não é falha); lança `ErroDaApuracao` com a razão num pacote
+ * `falha`, num erro antes do fluxo ou numa conexão cortada. **Resultado pela metade não sai
+ * daqui:** sem o `fim`, ou com uma quantidade de linhas diferente da que ele diz, é falha.
  *
- * @param aoAguardar chamado com os segundos de cada pacote `aguarde`.
+ * @param aoChegar chamado a cada bloco de linhas, com o que já chegou.
  * @param aoPacote chamado a cada pacote, antes de tratá-lo.
  */
 export async function resultadoDoFluxo(
   pacotes: AsyncGenerator<PacoteDaApuracao>,
   signal: AbortSignal,
-  aoAguardar?: (segundos: number) => void,
+  aoChegar?: (chegando: ApuracaoChegando) => void,
   aoPacote?: (pacote: PacoteDaApuracao) => void,
 ): Promise<ResultadoRentabilidade | null> {
+  let chegando: ApuracaoChegando | null = null;
   try {
     for await (const pacote of pacotes) {
       aoPacote?.(pacote);
       if (signal.aborted) return null;
-      if (pacote.tipo === "aguarde") aoAguardar?.(pacote.dados.segundos);
-      else if (pacote.tipo === "resultado") return pacote.dados;
-      else if (pacote.tipo === "falha") throw new ErroDaApuracao(pacote.dados.mensagem, 200);
+      if (pacote.tipo === "cabecalho") {
+        chegando = new ApuracaoChegando(pacote.dados);
+      } else if (pacote.tipo === "linhas" && chegando) {
+        chegando.juntar(pacote.dados);
+        aoChegar?.(chegando);
+      } else if (pacote.tipo === "fim" && chegando) {
+        const { quantidade, rodape, rodapeDoComparado } = pacote.dados;
+        if (chegando.quantas !== quantidade) {
+          const [vieram, eram] = [chegando.quantas, quantidade].map((q) => q.toLocaleString("pt-BR"));
+          throw new ErroDaApuracao(`A apuração chegou incompleta: vieram ${vieram} de ${eram} linhas. Tente de novo.`, 0);
+        }
+        return chegando.resultado(rodape, rodapeDoComparado ?? []);
+      } else if (pacote.tipo === "falha") {
+        throw new ErroDaApuracao(pacote.dados.mensagem, 200);
+      }
     }
   } catch (e) {
     if (signal.aborted) return null;
```

- [ ] **Passo 4: rodar e ver passar.** Os mesmos três, o `tsc` e o `eslint`.

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt19 rt20 rt38
```

Esperado: `saída 0` nos três.

- [ ] **Passo 5: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): a tela junta as linhas em blocos`.

### Tarefa 8: a rolagem das listas muito altas

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/rt21_grade.mjs`, `client-new-kpi/lib/rentabilidade/janela.ts`,
  `client-new-kpi/app/rentabilidade/GradeVirtual.tsx`

**Interfaces:**
- Produz: `ALTURA_MAXIMA = 15_000_000`; `interface Faixa { inicio; fim; acima; abaixo }`;
  `faixaDesenhada(scrollTop, alturaVisivel, alturaFixa, alturaLinha, total, folga = 10): Faixa`.

- [ ] **Passo 1: escrever o teste que falha.** Até 566.037 linhas, a conta de hoje; com 600 mil, 1,4 e 2 milhões, a primeira e a última
  alcançáveis, sem vão à vista e sem linha pulada num giro da roda.

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt21_grade.mjs`:

```diff
@@ -1,8 +1,9 @@
 /**
  * rt21 — a grade da Rentabilidade, sem navegador e sem API (tarefa 21): o formato das células
  * (`formatar`), a largura de cada coluna, a ordenação local (`ordenar` e o ciclo do clique no
- * cabeçalho), a janela de linhas desenhadas (`janela`), as colunas presas na rolagem lateral e a
- * duração da apuração guardada no estado e mostrada na legenda.
+ * cabeçalho), a janela de linhas desenhadas (`janela`), a rolagem proporcional das listas mais altas
+ * do que o navegador aceita (`faixaDesenhada`), as colunas presas na rolagem lateral e a duração da
+ * apuração guardada no estado e mostrada na legenda.
  *
  * Usa a exportação REAL do R58 (7.289 linhas, o maior cenário da homologação) como massa: a ordem
  * da 9815, o rodapé de 15.113.796,59 que a grade Delphi corta e a largura de cada coluna conferida
@@ -24,7 +25,15 @@ import {
   MAXIMO_DO_TEXTO,
 } from "../../../../client-new-kpi/lib/rentabilidade/formato.ts";
 import { ordenar, ordemPadrao, proximaOrdem, resolverOrdem } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
-import { janela, colunasPresas, alturaDaLinha, passoDasLinhas, escalaDaCaixa } from "../../../../client-new-kpi/lib/rentabilidade/janela.ts";
+import {
+  ALTURA_MAXIMA,
+  alturaDaLinha,
+  colunasPresas,
+  escalaDaCaixa,
+  faixaDesenhada,
+  janela,
+  passoDasLinhas,
+} from "../../../../client-new-kpi/lib/rentabilidade/janela.ts";
 import { estadoInicial, reduzir } from "../../../../client-new-kpi/lib/rentabilidade/estado.ts";
 import { deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";
 
@@ -146,6 +155,58 @@ eq(janela(0, 600, 0, 7289), { inicio: 0, fim: 10 }, "altura de linha ainda não
 eq(janela(10 ** 9, 600, 24, 50), { inicio: 50, fim: 50 }, "rolagem além do fim (lista encolheu): nada, sem índice inválido");
 eq(janela(24 * 100, 600, 24, 7289, 0), { inicio: 100, fim: 125 }, "folga zero");
 
+// ── a rolagem proporcional ─────────────────────────────────────────────────────────────────
+// O navegador não aceita uma tabela mais alta que 33,5 milhões de px. A altura para antes, em 15
+// milhões, e dali em diante cada px rolado anda mais de um px na lista.
+{
+  const [V, FIXA, H] = [492, 58, 26.5]; // a grade a 1366 × 768, com o cabeçalho e o total de 29 px cada
+  const area = V - FIXA;
+  const faixa = (s, total) => faixaDesenhada(s, V, FIXA, H, total);
+
+  // Até o teto, a conta é a de antes: a mesma janela, e os espaçadores do tamanho das linhas que faltam.
+  for (const total of [12, 7289, 100_000, 566_037]) {
+    const fundo = Math.max(0, total * H - area);
+    for (const s of [0, 40, fundo / 3, fundo - 100, fundo]) {
+      const { inicio, fim, acima, abaixo } = faixa(s, total);
+      eq({ inicio, fim }, janela(s, V, H, total), `${total} linhas, rolagem ${s.toFixed(0)}: a janela de sempre`);
+      ok(acima === inicio * H && Math.abs(abaixo - (total - fim) * H) < 1e-3, "… e os espaçadores também");
+    }
+  }
+
+  for (const total of [600_000, 1_400_000, 2_000_000]) {
+    const fundo = ALTURA_MAXIMA - area;
+    const nome = `${total.toLocaleString("pt-BR")} linhas`;
+    /** O que se vê: as linhas à vista, dada a posição de cada desenhada. */
+    const aVista = (s) => {
+      const f = faixa(s, total);
+      const primeira = f.inicio + Math.max(0, Math.floor((s - f.acima) / H));
+      const ultima = Math.min(total, f.inicio + Math.ceil((s + area - f.acima) / H));
+      return { ...f, primeira, ultima };
+    };
+    const topo = aVista(0);
+    eq([topo.inicio, topo.acima], [0, 0], `${nome}: no topo, a primeira linha`);
+    const fim = aVista(fundo);
+    eq([fim.fim, Math.round(fim.abaixo)], [total, 0], `${nome}: no fundo, a última linha`);
+    ok(Math.abs(fim.acima + (total - fim.inicio) * H - ALTURA_MAXIMA) < 0.01, "… encostada no total");
+
+    let [anterior, pior] = [topo, 0];
+    const passos = [];
+    // Um giro da roda (100 px) no começo, no meio e no fim; e a lista inteira, aos saltos.
+    for (const de of [0, fundo / 2, fundo - 30_000]) for (let s = de; s <= Math.min(fundo, de + 30_000); s += 100) passos.push([s, s > de]);
+    for (let s = 0; s <= fundo; s += 14_999.3) passos.push([s, false]);
+    for (const [s, seguido] of passos) {
+      const v = aVista(s);
+      const conteudo = v.acima + (v.fim - v.inicio) * H + v.abaixo;
+      assert.ok(Math.abs(conteudo - ALTURA_MAXIMA) < H, `${nome}, rolagem ${s}: a altura da tabela não muda (${conteudo})`);
+      assert.ok(v.acima >= 0 && v.abaixo >= 0 && v.fim - v.inicio < 100, `${nome}, rolagem ${s}: espaçadores e janela possíveis`);
+      assert.ok(v.acima <= s && v.acima + (v.fim - v.inicio) * H >= s + area - 0.01, `${nome}, rolagem ${s}: sem vão à vista`);
+      if (seguido) pior = Math.max(pior, v.primeira - anterior.ultima);
+      anterior = v;
+    }
+    ok(pior <= 0, `${nome}: um giro da roda não pula linha nenhuma`);
+  }
+}
+
 // ── a altura da linha e a janela não podem girar em ciclo ──────────────────────────────────
 // O defeito de 22/12/2026 ("Maximum update depth exceeded" ao rolar rápido, escala 125%): a
 // altura vinha do passo medido nas linhas desenhadas, e as linhas desenhadas vêm da altura. Em
@@ -159,48 +220,49 @@ eq(alturaDaLinha(26.390625, 26.40625), 26.390625, "fração de pixel (escala 125
 eq(alturaDaLinha(26.5, 39.5), 39.5, "leitura ampliada: muda de verdade");
 eq(alturaDaLinha(39.5, 26.5), 26.5, "e volta");
 {
-  const V = 492; // a área da grade medida a 1366 × 768
-  const total = 7300;
+  const [V, FIXA] = [492, 58]; // a grade medida a 1366 × 768, e o cabeçalho com o total
   // O passo medido oscila conforme o índice da última linha desenhada, como em 125%.
   const passoMedido = (f) => ((f.fim - 1) % 2 === 0 ? 26.390625 : 26.40625);
-  // A altura do conteúdo: os espaçadores com a altura do estado, as linhas com o passo real. O
+  // A altura do conteúdo: os espaçadores como a conta os deu, as linhas com o passo real. O
   // navegador limita o `scrollTop` a ela menos a área visível — e ela muda com a janela.
-  const conteudo = (f, h, p) => f.inicio * h + (f.fim - f.inicio) * p + (total - f.fim) * h;
+  const conteudo = (f, p) => FIXA + f.acima + (f.fim - f.inicio) * p + f.abaixo;
   /**
    * medir → janela → desenho → medir, como a grade faz: devolve quantas voltas MUDARAM algo antes
    * de uma volta não mudar nada (Infinity = ciclo).
    */
-  const voltas = (scrollPedido, alturaInicial) => {
+  const voltas = (total, scrollPedido, alturaInicial) => {
     let h = alturaInicial;
     let s = scrollPedido;
-    let faixa = janela(s, V, h ?? 26, total);
+    let faixa = faixaDesenhada(s, V, FIXA, h ?? 26, total);
     for (let mudancas = 0; mudancas < 50; mudancas++) {
       const p = passoMedido(faixa);
-      s = Math.min(s, Math.max(0, conteudo(faixa, h ?? 26, p) - V));
+      s = Math.min(s, Math.max(0, conteudo(faixa, p) - V));
       const nh = alturaDaLinha(h, p);
-      const nova = janela(s, V, nh ?? 26, total);
-      if (nh === h && nova.inicio === faixa.inicio && nova.fim === faixa.fim) return mudancas;
+      const nova = faixaDesenhada(s, V, FIXA, nh ?? 26, total);
+      if (nh === h && Object.keys(nova).every((k) => nova[k] === faixa[k])) return mudancas;
       h = nh;
       faixa = nova;
     }
     return Infinity;
   };
-  const fimDaLista = total * 26.4 - V;
-  const posicoes = [];
-  for (let s = 0; s <= fimDaLista + 200; s += 13.7) posicoes.push(s);
-  for (let k = 0; k < 64; k++) posicoes.push(fimDaLista - 30 + k);
-  let pior = 0;
-  let ondePior = 0;
-  for (const s of posicoes) {
-    for (const inicial of [null, 26.390625, 26.40625]) {
-      const v = voltas(s, inicial);
-      if (v > pior) {
-        pior = v;
-        ondePior = s;
+  for (const total of [7300, 1_400_000]) {
+    const fimDaLista = Math.min(total * 26.4, ALTURA_MAXIMA) + FIXA - V;
+    const posicoes = [];
+    for (let s = 0; s <= fimDaLista + 200; s += Math.max(13.7, fimDaLista / 14_000)) posicoes.push(s);
+    for (let k = 0; k < 64; k++) posicoes.push(fimDaLista - 30 + k);
+    let pior = 0;
+    let ondePior = 0;
+    for (const s of posicoes) {
+      for (const inicial of [null, 26.390625, 26.40625]) {
+        const v = voltas(total, s, inicial);
+        if (v > pior) {
+          pior = v;
+          ondePior = s;
+        }
       }
     }
+    ok(pior <= 2, `${total} linhas: medir → janela estabiliza em até 2 voltas em ${posicoes.length} posições (pior: ${pior}, em scrollTop ${ondePior.toFixed(1)})`);
   }
-  ok(pior <= 2, `medir → janela estabiliza em até 2 voltas em ${posicoes.length} posições (pior: ${pior}, em scrollTop ${ondePior.toFixed(1)})`);
 }
 
 // ── o passo medido nas linhas desenhadas ────────────────────────────────────────────────────
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt21; grep -m1 "SyntaxError" "$TEMP/rt21.txt"
```

Esperado: `saída 1`, com `does not provide an export named 'ALTURA_MAXIMA'`.

- [ ] **Passo 3: a faixa e a grade.**

**Modificar** `client-new-kpi/lib/rentabilidade/janela.ts`:

```diff
@@ -32,6 +32,57 @@ export function janela(
   return { inicio, fim };
 }
 
+/**
+ * Até que altura o corpo da tabela cresce, em px. O Chrome não aceita elemento mais alto que 33,5
+ * milhões de px **da tela**: com a escala do Windows em 200%, são 16,8 milhões de px de layout. As
+ * linhas depois disso ficariam inalcançáveis.
+ */
+export const ALTURA_MAXIMA = 15_000_000;
+
+/** As linhas desenhadas, `[inicio, fim)`, e a altura dos espaçadores que as põem no lugar. */
+export interface Faixa {
+  inicio: number;
+  fim: number;
+  acima: number;
+  abaixo: number;
+}
+
+/**
+ * O que a grade desenha com a rolagem em `scrollTop`. Até `ALTURA_MAXIMA` (umas 566 mil linhas, ou 380 mil na leitura
+ * ampliada), é a `janela` com um espaçador do tamanho exato das linhas que faltam de cada lado.
+ *
+ * **Acima dela a rolagem é proporcional.** A tabela para de crescer, e o que não coube (`sobra`) é
+ * pulado aos poucos, na mesma proporção em que a pessoa desce (`salto`): no topo está a primeira linha,
+ * no fundo a última, e cada giro da roda anda um pouco mais. Um milhão de linhas anda 1,8 vez.
+ *
+ * `alturaFixa` é a do cabeçalho mais a do total, que ficam por cima do corpo. A rolagem máxima sai
+ * dela, e não do `scrollHeight`: ele varia uma fração de pixel com as linhas desenhadas, e usá-lo
+ * poria a janela na conta dela mesma, no ciclo que a histerese de `alturaDaLinha` evita.
+ */
+export function faixaDesenhada(
+  scrollTop: number,
+  alturaVisivel: number,
+  alturaFixa: number,
+  alturaLinha: number,
+  total: number,
+  folga = 10,
+): Faixa {
+  const lista = total * alturaLinha;
+  const corpo = Math.min(lista, ALTURA_MAXIMA);
+  const sobra = lista - corpo;
+  const rolagemMaxima = corpo - (alturaVisivel - alturaFixa);
+  const salto = sobra > 0 ? sobra * Math.min(1, Math.max(0, scrollTop) / rolagemMaxima) : 0;
+
+  const vista = janela(scrollTop + salto, alturaVisivel, alturaLinha, total, folga);
+  if (sobra <= 0) return { ...vista, acima: vista.inicio * alturaLinha, abaixo: (total - vista.fim) * alturaLinha };
+
+  // A linha `i` fica em `i × altura − salto`: a folga que cairia fora da tabela não se desenha.
+  const inicio = Math.max(vista.inicio, Math.floor(salto / alturaLinha));
+  const fim = Math.min(vista.fim, Math.ceil((corpo + salto) / alturaLinha));
+  const acima = Math.max(0, inicio * alturaLinha - salto);
+  return { inicio, fim, acima, abaixo: Math.max(0, corpo - acima - (fim - inicio) * alturaLinha) };
+}
+
 /**
  * Quanto o passo medido tem de se afastar da altura em uso para valer como mudança. A mudança de
  * verdade é a da fonte: a leitura ampliada leva a linha de 26,5 a 39,5 px. A falsa é a fração de
```

**Modificar** `client-new-kpi/app/rentabilidade/GradeVirtual.tsx`:

```diff
@@ -3,7 +3,7 @@
 import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
 import { cn } from "@/lib/cn";
 import { SEM_VARIACAO, colunaDeCodigos, formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
-import { alturaDaLinha, colunasPresas, escalaDaCaixa, janela, passoDasLinhas } from "@/lib/rentabilidade/janela";
+import { alturaDaLinha, colunasPresas, escalaDaCaixa, faixaDesenhada, passoDasLinhas, type Faixa } from "@/lib/rentabilidade/janela";
 import type { Linhas } from "@/lib/rentabilidade/linhas";
 import { proximaOrdem, resolverOrdem, type Direcao, type Ordem } from "@/lib/rentabilidade/ordenacao";
 import type { ColunaDaTabela, TabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
@@ -15,12 +15,14 @@ import type { ColunaRentabilidade } from "@/types/rentabilidade";
  * ponteiro, os números em `tabular-nums`. A rolagem é a `.tabela-rolagem` da DRE.
  *
  * **Desenha só as linhas visíveis**, sem biblioteca: o R58 tem 7.289 linhas, e todas no DOM são
- * mais de 200 mil células. Com as linhas de altura fixa, o corpo é um espaçador em cima
- * (`inicio × altura`), as linhas da `janela()` e um espaçador embaixo (`(total − fim) × altura`):
- * a tabela tem a altura de todas as linhas, a barra de rolagem é a de verdade, e só ~50 `<tr>`
- * existem. Espaçadores, e não `transform` nas linhas: numa `<table>`, a linha deslocada continua
- * ocupando o lugar antigo no fluxo, e o cabeçalho, o rodapé e as colunas presas (todos `sticky`)
- * precisam da tabela inteira no fluxo para grudar.
+ * mais de 200 mil células. Com as linhas de altura fixa, o corpo é um espaçador em cima, as linhas
+ * da `faixaDesenhada()` e um espaçador embaixo: a tabela tem a altura de todas as linhas, a barra de
+ * rolagem é a de verdade, e só ~50 `<tr>` existem. Acima de umas 566 mil linhas (380 mil na leitura
+ * ampliada) a altura para de crescer, e a rolagem passa a ser proporcional.
+ *
+ * Espaçadores, e não `transform` nas linhas: numa `<table>`, a linha deslocada continua ocupando o
+ * lugar antigo no fluxo, e o cabeçalho, o rodapé e as colunas presas (todos `sticky`) precisam da
+ * tabela inteira no fluxo para grudar.
  *
  * **A largura de cada coluna vem de TODAS as linhas**, não das desenhadas — senão a coluna mudaria
  * a cada rolagem. Uma medida invisível no rodapé (`.medida-da-coluna`) segura a largura do texto
@@ -95,6 +97,7 @@ export const GradeVirtual = memo(function GradeVirtual({
   const rolagem = useRef<HTMLDivElement>(null);
   const cabecalho = useRef<HTMLTableRowElement>(null);
   const corpo = useRef<HTMLTableSectionElement>(null);
+  const rodapeFixo = useRef<HTMLTableSectionElement>(null);
 
   const efetiva = resolverOrdem(ordem, colunas);
   const indiceDaOrdem = efetiva?.indice ?? -1;
@@ -119,13 +122,8 @@ export const GradeVirtual = memo(function GradeVirtual({
   const candidatas = 1 + grade.filter((c) => c.coluna.tipo === "texto").length;
   const larguraDoRank = `${Math.max(1, String(total).length)}ch`;
 
-  const [faixa, setFaixa] = useState(() => janela(0, 0, ALTURA_INICIAL, total, FOLGA));
+  const [faixa, setFaixa] = useState<Faixa>(() => faixaDesenhada(0, 0, 0, ALTURA_INICIAL, total, FOLGA));
   /** A altura da linha em uso (`null` até a primeira medida). Muda só pela regra `alturaDaLinha`. */
-  const [alturaLinha, setAlturaLinha] = useState<number | null>(null);
-  /**
-   * A mesma altura, para `medir` usá-la na mesma volta em que a decide (o estado só chega no
-   * próximo desenho). Só `medir` a escreve; o desenho lê o estado.
-   */
   const alturaEmUso = useRef<number | null>(null);
   const [lefts, setLefts] = useState<number[]>([]);
 
@@ -164,10 +162,11 @@ export const GradeVirtual = memo(function GradeVirtual({
           .map((th) => th.getBoundingClientRect().width / escala)
       : [];
     const presas = colunasPresas(larguras, candidatas, caixa.clientWidth / 2);
-    const nova = janela(caixa.scrollTop, caixa.clientHeight, altura ?? ALTURA_INICIAL, total, FOLGA);
+    // O cabeçalho (os dois andares) e o total, que ficam por cima do corpo.
+    const fixa = (cabecalho.current?.parentElement?.offsetHeight ?? 0) + (rodapeFixo.current?.offsetHeight ?? 0);
+    const nova = faixaDesenhada(caixa.scrollTop, caixa.clientHeight, fixa, altura ?? ALTURA_INICIAL, total, FOLGA);
 
-    setAlturaLinha(altura);
-    setFaixa((f) => (f.inicio === nova.inicio && f.fim === nova.fim ? f : nova));
+    setFaixa((f) => (f.inicio === nova.inicio && f.fim === nova.fim && f.acima === nova.acima && f.abaixo === nova.abaixo ? f : nova));
     setLefts((l) => (l.length === presas.length && l.every((x, i) => Math.abs(x - (presas[i] ?? 0)) < 0.01) ? l : presas));
   }, [candidatas, total]);
 
@@ -221,7 +220,6 @@ export const GradeVirtual = memo(function GradeVirtual({
   const inicio = Math.min(faixa.inicio, total);
   const fim = Math.min(Math.max(faixa.fim, inicio), total);
   const visiveis = Array.from(emExibicao.subarray(inicio, fim));
-  const altura = alturaLinha ?? ALTURA_INICIAL;
   const totalDeColunas = grade.length + 1;
 
   /** O título de uma coluna, que a ordena. Embaixo de um grupo, o nome é o curto. */
@@ -314,7 +312,7 @@ export const GradeVirtual = memo(function GradeVirtual({
         </thead>
 
         <tbody ref={corpo}>
-          {inicio > 0 && <Espacador altura={inicio * altura} colunas={totalDeColunas} />}
+          {inicio > 0 && <Espacador altura={faixa.acima} colunas={totalDeColunas} />}
           {visiveis.map((linha, k) => (
             <LinhaDaGrade
               key={inicio + k}
@@ -327,7 +325,7 @@ export const GradeVirtual = memo(function GradeVirtual({
               presas={presasDaGrade}
             />
           ))}
-          {fim < total && <Espacador altura={(total - fim) * altura} colunas={totalDeColunas} />}
+          {fim < total && <Espacador altura={faixa.abaixo} colunas={totalDeColunas} />}
           {total === 0 && (
             <tr>
               <td
@@ -340,7 +338,7 @@ export const GradeVirtual = memo(function GradeVirtual({
           )}
         </tbody>
 
-        <tfoot>
+        <tfoot ref={rodapeFixo}>
           <tr aria-rowindex={total + andares + 1}>
             <td
               className={cn(CELULA, "text-left font-semibold text-[var(--text-primary)]", classeDaPresa(presaDoRank))}
```

- [ ] **Passo 4: rodar e ver passar.** O mesmo comando, o `tsc` e o `eslint`.

Esperado: `saída 0`.

- [ ] **Passo 5: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): rolar listas mais altas do que o navegador aceita`.

### Tarefa 9: a prévia e a barra da carga

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/`: `rt20`, `rt21`, `rt26b`, `rt38`
- Criar: `client-new-kpi/lib/rentabilidade/carga.ts`, `client-new-kpi/app/rentabilidade/BarraDaCarga.tsx`
- Modificar: em `client-new-kpi/lib/rentabilidade/`: `estado.ts`, `janela.ts`, `tabelaDaGrade.ts`;
  `client-new-kpi/hooks/useRentabilidade.ts`; em `client-new-kpi/app/rentabilidade/`: `GradeVirtual.tsx`, `GraficoDeColunas.tsx`,
  `AvisoDeApuracao.tsx`, `MenuDeColunas.tsx`, `page.tsx`

**Interfaces:**
- Consome: `ApuracaoChegando` e o `aoChegar` (tarefa 7); `faixaDesenhada` (tarefa 8).
- Produz:
  - `interface Carga { linhas: number; total: number | null; previa: ResultadoRentabilidade }`;
    `acompanhar(chegando, aoMudar): () => void`; `temPrevia(colunas, ordem): boolean`; `textoDaCarga({ linhas, total }): string`;
  - `EstadoRentabilidade.carga : Carga | null` e a ação `{ tipo: "carregar"; carga }`; `useApuracaoRentabilidade()` devolve `carga`;
  - `rolagemPara(naLista, alturaVisivel, alturaFixa, alturaLinha, total): number`;
  - `<BarraDaCarga carga onCancelar />`; `carregando` na `GradeVirtual` e no `GraficoDeColunas`; `espera` no `MenuDeColunas`; `carga` no
    `AvisoDeApuracao`.
- A `ordem` da grade sobe para o `page.tsx`: é ela que diz se há prévia.

- [ ] **Passo 1: escrever os testes que falham.** O texto e o ritmo da contagem, quando há prévia, o estado e a rolagem que se mantém.

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs`:

```diff
@@ -1,15 +1,18 @@
 /**
  * rt38 — as linhas na tela, sem navegador e sem API (ESPECIFICACAO_MUITAS_LINHAS §4): como o navegador as guarda, as ordena e
- * as junta à medida que chegam.
+ * as junta à medida que chegam, e o que ele mostra enquanto isso.
  *
  *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs
  *
  * Nunca chama a API nem o Oracle.
  */
 import assert from "node:assert/strict";
+import { mock } from "node:test";
 import v8 from "node:v8";
 import vm from "node:vm";
+import { acompanhar, temPrevia, textoDaCarga } from "../../../../client-new-kpi/lib/rentabilidade/carga.ts";
 import { comColunasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
+import { estadoInicial, reduzir } from "../../../../client-new-kpi/lib/rentabilidade/estado.ts";
 import { ErroDaApuracao, resultadoDoFluxo } from "../../../../client-new-kpi/lib/rentabilidade/fluxo.ts";
 import { LinhasChegando, colunaDeNumeros, deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";
 import { ordenar } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
@@ -161,6 +164,58 @@ const VALOR = col("RECEITA_LIQUIDA", "valor");
   await falhas([{ tipo: "resultado", dados: escrito }], /encerrada antes do fim/, "o servidor ainda é o de antes: não mostra nada pela metade");
 }
 
+// ── O que a tela diz durante a carga ───────────────────────────────────────────────────────
+{
+  eq(textoDaCarga({ linhas: 120_000, total: null }), "120.000 linhas carregadas", "sem o total: só a quantidade");
+  eq(textoDaCarga({ linhas: 120_000, total: 480_000 }), "120.000 de 480.000 linhas (25%)", "com o total: a porcentagem");
+  eq(textoDaCarga({ linhas: 479_999, total: 480_000 }), "479.999 de 480.000 linhas (99%)", "100% só no fim");
+  eq(textoDaCarga({ linhas: 490_000, total: 480_000 }), "490.000 linhas carregadas", "vieram mais do que se contou: sem porcentagem");
+}
+{
+  const colunas = [CODIGO, NOME, VALOR];
+  const ordem = (chave, direcao) => ({ chave, direcao });
+  eq(temPrevia(colunas, null), true, "a ordem com que a grade abre: há prévia");
+  eq(temPrevia(colunas, ordem("RECEITA_LIQUIDA", "desc")), true, "… também quando a pessoa a escolheu");
+  eq(temPrevia(colunas, ordem("RECEITA_LIQUIDA", "asc")), false, "do menor para o maior: as primeiras a chegar seriam as últimas da grade");
+  eq(temPrevia(colunas, ordem("RCA", "asc")), false, "por outra coluna: não há");
+  eq(temPrevia(colunas, ordem("CALC_41", "desc")), false, "por uma coluna calculada: não há");
+  eq(temPrevia([col("DATA", "texto", 0), ...colunas], null), false, "agrupado por Data, o banco manda pela data: não há");
+}
+{
+  // A contagem anda quatro vezes por segundo, seja qual for o ritmo dos blocos, e só depois de meio segundo.
+  mock.timers.enable({ apis: ["setInterval"] });
+  const chegando = { quantas: 2000, cabecalho: { total: null }, previa: () => ({ linhas: "as primeiras" }) };
+  const vistas = [];
+  const parar = acompanhar(chegando, (carga) => vistas.push(carga));
+  mock.timers.tick(499);
+  eq(vistas, [], "a carga que dura menos de meio segundo não mostra nada");
+  chegando.quantas = 90_000;
+  mock.timers.tick(1);
+  eq(vistas.map((c) => c.linhas), [90_000], "passou de meio segundo: a contagem de agora");
+  for (let i = 0; i < 100; i++) {
+    chegando.quantas += 2000;
+    mock.timers.tick(10);
+  }
+  eq(vistas.length, 5, "cem blocos em um segundo: quatro mudanças");
+  ok(vistas.every((c) => c.previa === vistas[0].previa), "a prévia é a mesma: a grade não se redesenha");
+  parar();
+  mock.timers.tick(5000);
+  eq(vistas.length, 5, "terminou: parou");
+  mock.timers.reset();
+}
+{
+  const previa = { linhas: "as primeiras" };
+  const carga = { linhas: 90_000, total: null, previa };
+  let s = reduzir(estadoInicial, { tipo: "carregar", carga });
+  eq(s, estadoInicial, "carga fora de apuração não muda nada");
+  s = reduzir(reduzir(estadoInicial, { tipo: "iniciar" }), { tipo: "carregar", carga });
+  eq([s.estado, s.resultado, s.carga], ["apurando", null, carga], "a carga aparece com a apuração em curso, e não é o resultado");
+  ok(reduzir(s, { tipo: "carregar", carga: { ...carga } }) === s, "a mesma contagem não redesenha a página");
+  eq(reduzir(s, { tipo: "carregar", carga: { ...carga, linhas: 92_000 } }).carga.linhas, 92_000, "a contagem anda");
+  for (const acao of [{ tipo: "concluir", resultado: {}, duracao: 1 }, { tipo: "falhar", erro: "x" }, { tipo: "cancelar" }, { tipo: "iniciar" }])
+    eq(reduzir(s, acao).carga, null, `${acao.tipo}: a prévia sai da tela`);
+}
+
 // ── A memória ──────────────────────────────────────────────────────────────────────────────
 {
   v8.setFlagsFromString("--expose_gc");
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs`:

```diff
@@ -724,7 +724,8 @@ eq(catalogo.filter((d) => rotuloCurto(d.rotulo) !== d.rotulo).map((d) => d.chave
   const espera = /^\.tabela-expandida ~ \.espera-da-apuracao \{([^}]*)\}/m.exec(css)?.[1];
   ok(espera !== undefined && /position:\s*fixed/.test(espera), "na tela cheia, a espera é fixa na janela");
   ok(z(espera) > z(cheia), "… e fica por cima da grade");
-  ok(/<AreaDoResultado[\s\S]*?\/>\s*\{apurando && \(\s*<div className="espera-da-apuracao /.test(pagina), "a espera é irmã da área do resultado, depois dela");
+  ok(/<AreaDoResultado[\s\S]*?\/>\s*\{apurando && !previa && \(\s*<div className="espera-da-apuracao /.test(pagina),
+    "a espera é irmã da área do resultado, depois dela, e sai quando a prévia entra");
 }
 
 // ── 20c: a lista da lupa dentro do modal ─────────────────────────────────────────────────
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt21_grade.mjs`:

```diff
@@ -33,6 +33,7 @@ import {
   faixaDesenhada,
   janela,
   passoDasLinhas,
+  rolagemPara,
 } from "../../../../client-new-kpi/lib/rentabilidade/janela.ts";
 import { estadoInicial, reduzir } from "../../../../client-new-kpi/lib/rentabilidade/estado.ts";
 import { deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";
@@ -204,7 +205,14 @@ eq(janela(24 * 100, 600, 24, 7289, 0), { inicio: 100, fim: 125 }, "folga zero");
       anterior = v;
     }
     ok(pior <= 0, `${nome}: um giro da roda não pula linha nenhuma`);
+
+    // A prévia tem 2.000 linhas e rola px a px. Quando as outras chegam, a linha do alto continua no alto.
+    for (const s of [0, 1000, 2000 * H - area]) {
+      const v = aVista(rolagemPara(s, V, FIXA, H, total));
+      ok(Math.abs(v.primeira - Math.floor(s / H)) <= 1, `${nome}: a linha do alto fica onde estava (rolagem ${s} da prévia)`);
+    }
   }
+  eq(rolagemPara(1000, V, FIXA, H, 300_000), 1000, "até o teto, a rolagem não muda");
 }
 
 // ── a altura da linha e a janela não podem girar em ciclo ──────────────────────────────────
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt26b_tabela_da_comparacao.mjs`:

```diff
@@ -112,7 +112,7 @@ const naTela = (t, ordem = null) => emListas(t.linhas, linhasEmExibicao(t, ordem
   quase(t.rodape[4], 2.4, "rodapé: a diferença dos dois percentuais");
   quase(t.rodape[7], -11.11, "rodapé: a conta sobre os dois totais, e não a soma das variações");
   eq(t.ordemInicial, "Receita Líq. nov/2026", "a coluna da ordem inicial");
-  ok(t.origem === resultado, "a tabela sabe de que resultado saiu (a rolagem depende disso)");
+  ok(t.origem === resultado.filtroAplicado, "a tabela sabe de que apuração saiu (a rolagem depende disso)");
   eq(resultado.linhas.colunas[1].valor(2), "CAIO", "o resultado não foi reordenado");
   ok(t.linhas.colunas[5] === resultado.linhas.colunas[4], "as colunas são as do resultado, sem cópia");
 
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt20 rt21 rt26b rt38
```

Esperado: `saída 1` nos quatro: sem o módulo `carga.ts`, sem o `rolagemPara`, e as conferências "sai quando a prévia entra" e "de que
apuração saiu".

- [ ] **Passo 3: a carga e o estado.**

**Criar** `client-new-kpi/lib/rentabilidade/carga.ts`:

```ts
import type { ApuracaoChegando } from "@/lib/rentabilidade/fluxo";
import type { Ordem } from "@/lib/rentabilidade/ordenacao";
import type { ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * O que a tela mostra enquanto as linhas chegam (ESPECIFICACAO_MUITAS_LINHAS §4.4): as primeiras linhas na grade e quantas já
 * vieram. Puro, para o `rt38` provar sem navegador.
 */
export interface Carga {
  /** Quantas linhas já chegaram. */
  linhas: number;
  /** Quantas vão chegar; `null` quando a API não sabe. */
  total: number | null;
  /** O primeiro bloco, com o total vazio. É o mesmo objeto do começo ao fim da carga. */
  previa: ResultadoRentabilidade;
}

/** De quanto em quanto tempo a contagem anda na tela, em ms. */
const PASSO_MS = 250;
/** Antes disso nada aparece: numa carga curta, a prévia só piscaria antes do resultado. */
const PASSOS_DE_ESPERA = 2;

/**
 * Avisa como vai a carga, do primeiro bloco em diante, até alguém chamar a função devolvida. Pelo relógio, e não a cada bloco: a
 * contagem anda no mesmo ritmo com a rede rápida ou lenta, e a página não se redesenha centenas de vezes.
 */
export function acompanhar(chegando: ApuracaoChegando, aoMudar: (carga: Carga) => void): () => void {
  const previa = chegando.previa();
  let passos = 0;
  const relogio = setInterval(() => {
    if (++passos >= PASSOS_DE_ESPERA) aoMudar({ linhas: chegando.quantas, total: chegando.cabecalho.total, previa });
  }, PASSO_MS);
  return () => clearInterval(relogio);
}

/**
 * As primeiras linhas a chegar são as primeiras da grade? O banco manda pela Receita Líquida, da maior para a menor, que é a ordem em
 * que a grade abre. Com outra ordem escolhida, ou no agrupamento por Data (o banco manda pela data), mostrá-las seria mostrar as
 * linhas erradas.
 */
export function temPrevia(colunas: readonly ColunaRentabilidade[], ordem: Ordem | null): boolean {
  if (colunas.some((c) => c.chave === "DATA")) return false;
  return ordem === null || (ordem.chave === "RECEITA_LIQUIDA" && ordem.direcao === "desc");
}

/** "120.000 linhas carregadas" ou, com o total conhecido, "120.000 de 480.000 linhas (25%)". */
export function textoDaCarga({ linhas, total }: Pick<Carga, "linhas" | "total">): string {
  const n = (v: number) => v.toLocaleString("pt-BR");
  if (total === null || linhas > total) return `${n(linhas)} linhas carregadas`;
  return `${n(linhas)} de ${n(total)} linhas (${Math.floor((100 * linhas) / total)}%)`;
}
```

**Modificar** `client-new-kpi/lib/rentabilidade/estado.ts`:

```diff
@@ -1,3 +1,4 @@
+import type { Carga } from "@/lib/rentabilidade/carga";
 import type { ResultadoRentabilidade } from "@/types/rentabilidade";
 
 /**
@@ -12,6 +13,8 @@ import type { ResultadoRentabilidade } from "@/types/rentabilidade";
  *   (a legenda mostra "apurado em 1 min 39 s"; tarefa 21). O relógio `segundos` zera ao concluir;
  *   a duração fica. Segue o resultado como a `anterior` o segue: guardada em `duracaoAnterior`
  *   enquanto apura, devolvida ao cancelar ou falhar.
+ * - **`carga`** são as linhas que já chegaram, com a apuração ainda em curso. Não é resultado: se ela
+ *   acabar mal, some, e volta a grade anterior.
  */
 export type EstadoDaApuracao = "parado" | "apurando" | "pronto" | "falhou";
 
@@ -26,11 +29,14 @@ export interface EstadoRentabilidade {
   duracao: number | null;
   /** A `duracao` da `anterior`, enquanto apura. */
   duracaoAnterior: number | null;
+  /** `null` até as linhas começarem a chegar, e fora da apuração. */
+  carga: Carga | null;
 }
 
 export type AcaoDaApuracao =
   | { tipo: "iniciar" }
   | { tipo: "segundos"; segundos: number }
+  | { tipo: "carregar"; carga: Carga }
   | { tipo: "concluir"; resultado: ResultadoRentabilidade; duracao: number }
   | { tipo: "falhar"; erro: string }
   | { tipo: "cancelar" };
@@ -43,39 +49,31 @@ export const estadoInicial: EstadoRentabilidade = {
   erro: null,
   duracao: null,
   duracaoAnterior: null,
+  carga: null,
 };
 
 /** Quando a apuração acaba sem resultado novo, volta o que havia. */
 function restaurar(s: EstadoRentabilidade, estado: "pronto" | "parado" | "falhou", erro: string | null): EstadoRentabilidade {
-  return { estado, segundos: 0, resultado: s.anterior, anterior: null, erro, duracao: s.duracaoAnterior, duracaoAnterior: null };
+  return { ...estadoInicial, estado, resultado: s.anterior, erro, duracao: s.duracaoAnterior };
 }
 
 export function reduzir(s: EstadoRentabilidade, acao: AcaoDaApuracao): EstadoRentabilidade {
   switch (acao.tipo) {
     case "iniciar":
       return {
+        ...estadoInicial,
         estado: "apurando",
-        segundos: 0,
-        resultado: null,
         // Apurar de novo no meio de uma apuração não perde a grade que já estava guardada.
         anterior: s.estado === "apurando" ? s.anterior : s.resultado,
-        erro: null,
-        duracao: null,
         duracaoAnterior: s.estado === "apurando" ? s.duracaoAnterior : s.duracao,
       };
     case "segundos":
       return s.estado === "apurando" ? { ...s, segundos: acao.segundos } : s;
+    case "carregar":
+      return s.estado === "apurando" && s.carga?.linhas !== acao.carga.linhas ? { ...s, carga: acao.carga } : s;
     case "concluir":
       return s.estado === "apurando"
-        ? {
-            estado: "pronto",
-            segundos: 0,
-            resultado: acao.resultado,
-            anterior: null,
-            erro: null,
-            duracao: acao.duracao,
-            duracaoAnterior: null,
-          }
+        ? { ...estadoInicial, estado: "pronto", resultado: acao.resultado, duracao: acao.duracao }
         : s;
     case "falhar":
       return s.estado === "apurando" ? restaurar(s, "falhou", acao.erro) : s;
```

**Modificar** `client-new-kpi/lib/rentabilidade/janela.ts`:

```diff
@@ -47,6 +47,13 @@ export interface Faixa {
   abaixo: number;
 }
 
+/** O que não cabe na tabela (`sobra`) e até onde ela rola. */
+function limites(alturaVisivel: number, alturaFixa: number, alturaLinha: number, total: number) {
+  const lista = total * alturaLinha;
+  const corpo = Math.min(lista, ALTURA_MAXIMA);
+  return { corpo, sobra: lista - corpo, rolagemMaxima: corpo - (alturaVisivel - alturaFixa) };
+}
+
 /**
  * O que a grade desenha com a rolagem em `scrollTop`. Até `ALTURA_MAXIMA` (umas 566 mil linhas, ou 380 mil na leitura
  * ampliada), é a `janela` com um espaçador do tamanho exato das linhas que faltam de cada lado.
@@ -67,10 +74,7 @@ export function faixaDesenhada(
   total: number,
   folga = 10,
 ): Faixa {
-  const lista = total * alturaLinha;
-  const corpo = Math.min(lista, ALTURA_MAXIMA);
-  const sobra = lista - corpo;
-  const rolagemMaxima = corpo - (alturaVisivel - alturaFixa);
+  const { corpo, sobra, rolagemMaxima } = limites(alturaVisivel, alturaFixa, alturaLinha, total);
   const salto = sobra > 0 ? sobra * Math.min(1, Math.max(0, scrollTop) / rolagemMaxima) : 0;
 
   const vista = janela(scrollTop + salto, alturaVisivel, alturaLinha, total, folga);
@@ -83,6 +87,21 @@ export function faixaDesenhada(
   return { inicio, fim, acima, abaixo: Math.max(0, corpo - acima - (fim - inicio) * alturaLinha) };
 }
 
+/**
+ * A rolagem que deixa no alto a linha que fica a `naLista` px do começo da lista. Até `ALTURA_MAXIMA` é o próprio número. É o que
+ * mantém a linha no lugar quando a prévia, que rola px a px, dá lugar ao resultado inteiro.
+ */
+export function rolagemPara(
+  naLista: number,
+  alturaVisivel: number,
+  alturaFixa: number,
+  alturaLinha: number,
+  total: number,
+): number {
+  const { sobra, rolagemMaxima } = limites(alturaVisivel, alturaFixa, alturaLinha, total);
+  return sobra > 0 ? (naLista * rolagemMaxima) / (rolagemMaxima + sobra) : naLista;
+}
+
 /**
  * Quanto o passo medido tem de se afastar da altura em uso para valer como mudança. A mudança de
  * verdade é a da fonte: a leitura ampliada leva a linha de 26,5 a 39,5 px. A falsa é a fração de
```

**Modificar** `client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts`:

```diff
@@ -32,8 +32,11 @@ export interface GrupoDaTabela {
 }
 
 export interface TabelaDaGrade {
-  /** O resultado de onde ela saiu: outro resultado volta a rolagem ao começo; outra coluna, não. */
-  origem: ResultadoRentabilidade;
+  /**
+   * A apuração de onde ela saiu, por identidade: outra apuração volta a rolagem ao começo; outra coluna, não, nem o resto das linhas
+   * chegando depois das primeiras.
+   */
+  origem: object;
   colunas: readonly ColunaDaTabela[];
   linhas: Linhas;
   /** A ordem das linhas antes de alguém ordenar; `null`: a da API. */
@@ -177,7 +180,7 @@ export function tabelaDaGrade(resultado: ResultadoRentabilidade, marcadas: reado
   const comparacao = resultado.comparacao ?? null;
   const pedida = filtroAplicado.comparacao ?? null;
   if (comparacao === null || pedida === null) {
-    return { origem: resultado, colunas, linhas, base: null, rodape, grupos: null, ordemInicial: null };
+    return { origem: resultado.filtroAplicado, colunas, linhas, base: null, rodape, grupos: null, ordemInicial: null };
   }
 
   const principal = { inicio: filtroAplicado.inicio ?? "", fim: filtroAplicado.fim ?? "" };
@@ -234,7 +237,7 @@ export function tabelaDaGrade(resultado: ResultadoRentabilidade, marcadas: reado
 
   const rl = colunas.findIndex((c) => c.chave === CHAVE_DA_RL);
   return {
-    origem: resultado,
+    origem: resultado.filtroAplicado,
     colunas: [...textos.map((t) => t.coluna), ...planas],
     linhas: { total: linhas.total, colunas: [...textos.map((t) => linhas.colunas[t.indice]!), ...doisPeriodos] },
     base: rl < 0 ? null : ordenar(linhas, rl, "desc"),
```

**Modificar** `client-new-kpi/hooks/useRentabilidade.ts`:

```diff
@@ -4,6 +4,7 @@ import { useCallback, useEffect, useReducer, useRef } from "react";
 import { useQuery } from "@tanstack/react-query";
 import { apiClient } from "@/services/apiClient";
 import { chaveDeBuscaRentabilidade, chaveDeOpcoesRentabilidade } from "@/lib/chavesPorBase";
+import { acompanhar } from "@/lib/rentabilidade/carga";
 import { apurar as abrirApuracao, daMesmaBase, ErroDaApuracao, resultadoDoFluxo } from "@/lib/rentabilidade/fluxo";
 import { estadoInicial, reduzir } from "@/lib/rentabilidade/estado";
 import { useSessao } from "@/hooks/useSessao";
@@ -68,7 +69,8 @@ export function useBuscaRentabilidade(dimensao: string | null, termo: string) {
  * volta a ser a grade anterior, se havia. Em `"apurando"`, `resultado` é `null` e `anterior`
  * guarda a grade que estava na tela, para a tela esmaecê-la. `segundos` conta a partir do
  * início da apuração (o clique), a cada segundo, e zera ao concluir; `duracao` (ms, do clique ao
- * resultado) é a do `resultado` — volta com ele ao cancelar ou falhar.
+ * resultado) é a do `resultado` — volta com ele ao cancelar ou falhar. `carga` são as linhas que já
+ * chegaram, com a apuração ainda em curso.
  *
  * Resposta de outra base que a da sessão é falha (`daMesmaBase`), como na DRE.
  *
@@ -81,10 +83,14 @@ export function useApuracaoRentabilidade() {
   /** A apuração em curso. Quem termina depois de trocada (ou cancelada) não mexe no estado. */
   const atual = useRef<AbortController | null>(null);
   const relogio = useRef<ReturnType<typeof setInterval> | null>(null);
+  /** Para de acompanhar as linhas chegando; `null` antes do primeiro bloco. */
+  const pararCarga = useRef<(() => void) | null>(null);
 
   const pararRelogio = useCallback(() => {
     if (relogio.current !== null) clearInterval(relogio.current);
     relogio.current = null;
+    pararCarga.current?.();
+    pararCarga.current = null;
   }, []);
 
   const apurar = useCallback(
@@ -103,7 +109,12 @@ export function useApuracaoRentabilidade() {
       }, 1000);
 
       try {
-        const resultado = await resultadoDoFluxo(daMesmaBase(abrirApuracao(pedido, controle.signal), baseId), controle.signal);
+        const pacotes = daMesmaBase(abrirApuracao(pedido, controle.signal), baseId);
+        const resultado = await resultadoDoFluxo(pacotes, controle.signal, (chegando) => {
+          pararCarga.current ??= acompanhar(chegando, (carga) => {
+            if (vigente()) despachar({ tipo: "carregar", carga });
+          });
+        });
         if (!vigente() || resultado === null) return;
         // Do mesmo clique que o relógio: a legenda diz quanto a pessoa esperou.
         despachar({ tipo: "concluir", resultado, duracao: Date.now() - inicio });
@@ -149,5 +160,6 @@ export function useApuracaoRentabilidade() {
     anterior: estado.anterior,
     erro: estado.erro,
     duracao: estado.duracao,
+    carga: estado.carga,
   };
 }
```

- [ ] **Passo 4: a tela.**

**Criar** `client-new-kpi/app/rentabilidade/BarraDaCarga.tsx`:

```tsx
"use client";

import { useEffect, useRef } from "react";
import { textoDaCarga, type Carga } from "@/lib/rentabilidade/carga";

/**
 * A barra em cima da grade enquanto as linhas chegam: quantas já vieram e o Cancelar. Entra no lugar do `AvisoDeApuracao`, quando as
 * primeiras linhas já dão para ler.
 *
 * `progressbar`, e não uma região viva: o leitor de tela diz a contagem a quem a procura, e não quatro vezes por segundo.
 */
export function BarraDaCarga({ carga, onCancelar }: { carga: Carga; onCancelar: () => void }) {
  const cancelar = useRef<HTMLButtonElement>(null);
  const texto = textoDaCarga(carga);

  // O Cancelar do aviso acabou de sair da tela: quem estava nele continua no Cancelar. Quem está em outro lugar fica onde está.
  useEffect(() => {
    const ativo = document.activeElement;
    if (ativo === null || ativo === document.body) cancelar.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="nao-imprime flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--border)] bg-[var(--surface-2)] px-4 py-2">
      <div
        role="progressbar"
        aria-label="Carregando as linhas"
        aria-valuetext={texto}
        className="flex items-center gap-2.5 text-[length:var(--fs-base)] text-[var(--text-primary)]"
      >
        <span aria-hidden className="pulsa size-2.5 shrink-0 rounded-full bg-[var(--primary)]" />
        <span className="tabular">{texto}</span>
      </div>
      <button
        ref={cancelar}
        type="button"
        onClick={onCancelar}
        className="cursor-pointer rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-3 py-1 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
      >
        Cancelar
      </button>
    </div>
  );
}
```

**Modificar** `client-new-kpi/app/rentabilidade/AvisoDeApuracao.tsx`:

```diff
@@ -15,15 +15,20 @@ import { cn } from "@/lib/cn";
  * `sobreAnterior`: o cartão flutua, centralizado, sobre a grade anterior esmaecida (que continua
  * montada, com a ordem e a rolagem de quem a usava). Sem grade anterior, ocupa o lugar do
  * resultado, como na DRE.
+ *
+ * `carga`: quantas linhas já chegaram, quando elas não dão uma prévia da grade (`temPrevia`). Entra no
+ * lugar da explicação, que é sobre a espera pelo banco.
  */
 export function AvisoDeApuracao({
   segundos,
   onCancelar,
   sobreAnterior,
+  carga,
 }: {
   segundos: number;
   onCancelar: () => void;
   sobreAnterior: boolean;
+  carga: string | null;
 }) {
   const mm = Math.floor(segundos / 60);
   const ss = `${segundos % 60}`.padStart(2, "0");
@@ -61,8 +66,11 @@ export function AvisoDeApuracao({
       </div>
 
       <p className="mx-auto mt-5 max-w-md text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-muted)]">
-        A consulta percorre o período inteiro no banco e não reporta progresso — por isso o relógio, e
-        não uma porcentagem.
+        {carga === null ? (
+          "A consulta percorre o período inteiro no banco e não reporta progresso — por isso o relógio, e não uma porcentagem."
+        ) : (
+          <span className="tabular text-[length:var(--fs-base)] text-[var(--text-primary)]">{carga}.</span>
+        )}
         {sobreAnterior ? " Cancelar interrompe a consulta e devolve a grade anterior." : " Cancelar interrompe a consulta."}
       </p>
 
```

**Modificar** `client-new-kpi/app/rentabilidade/MenuDeColunas.tsx`:

```diff
@@ -13,17 +13,20 @@ import type { ColunaRentabilidade } from "@/types/rentabilidade";
  * para trocar uma coluna costuma trocar duas, e a grade atrás já mostra o efeito.
  *
  * Lista todas as métricas que a API mandou. Marcar não consulta o banco. Ao menos uma fica: a
- * última marcada não se desmarca, e o `title` diz por quê.
+ * última marcada não se desmarca, e o `title` diz por quê. `espera` é o motivo de ele estar desligado,
+ * enquanto as linhas chegam.
  */
 export function MenuDeColunas({
   metricas,
   escolha,
   onMudar,
+  espera,
 }: {
   metricas: readonly ColunaRentabilidade[];
   /** As chaves marcadas; `null` = as do padrão. */
   escolha: Escolha;
   onMudar: (escolha: Escolha) => void;
+  espera: string | null;
 }) {
   const [aberto, setAberto] = useState(false);
   const caixa = useRef<HTMLDivElement>(null);
@@ -54,17 +57,20 @@ export function MenuDeColunas({
     <div ref={caixa} className="relative shrink-0">
       <button
         type="button"
-        onClick={() => setAberto((a) => !a)}
+        onClick={espera ? undefined : () => setAberto((a) => !a)}
         aria-expanded={aberto}
         aria-haspopup="true"
-        title="Escolher as colunas da comparação"
+        aria-disabled={espera !== null}
+        title={espera ?? "Escolher as colunas da comparação"}
         className={cn(
-          "flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5",
+          "flex items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5",
           "text-[length:var(--fs-apoio)] font-medium",
           "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
-          aberto
-            ? "border-[var(--primary)] text-[var(--text-primary)]"
-            : "border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
+          espera
+            ? "cursor-not-allowed border-[var(--border)] text-[var(--text-muted)]"
+            : aberto
+              ? "cursor-pointer border-[var(--primary)] text-[var(--text-primary)]"
+              : "cursor-pointer border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
         )}
       >
         <IconeColunas />
```

**Modificar** `client-new-kpi/app/rentabilidade/GraficoDeColunas.tsx`:

```diff
@@ -36,13 +36,17 @@ export const GraficoDeColunas = memo(function GraficoDeColunas({
   resultado,
   emExibicao,
   limite,
+  carregando,
 }: {
   resultado: ResultadoRentabilidade;
   /** As posições das linhas à vista na grade (`linhasEmExibicao`). */
   emExibicao: Uint32Array;
   limite: number;
+  /** As linhas ainda estão chegando: o painel fica recolhido até o fim, e volta como a pessoa o deixou. */
+  carregando: boolean;
 }) {
-  const [aberto, setAberto] = useState(false);
+  const [abertoPelaPessoa, setAberto] = useState(false);
+  const aberto = abertoPelaPessoa && !carregando;
   const idCorpo = useId();
 
   // Abrir e recolher o painel não percorre as linhas de novo.
@@ -54,8 +58,13 @@ export const GraficoDeColunas = memo(function GraficoDeColunas({
   const textos = resultado.colunas.filter((c) => c.tipo === "texto");
   const dimensao = (textos[1] ?? textos[0])?.rotulo;
   const total = emExibicao.length;
+  const porExtenso = total.toLocaleString("pt-BR");
   const quantas =
-    lista.length === 0 ? "" : lista.length < total ? `${lista.length} primeiras de ${total}` : `${total} ${total === 1 ? "linha" : "linhas"}`;
+    carregando || lista.length === 0
+      ? ""
+      : lista.length < total
+        ? `${lista.length} primeiras de ${porExtenso}`
+        : `${porExtenso} ${total === 1 ? "linha" : "linhas"}`;
 
   return (
     <div
@@ -72,13 +81,18 @@ export const GraficoDeColunas = memo(function GraficoDeColunas({
         type="button"
         aria-expanded={aberto}
         aria-controls={idCorpo}
-        onClick={() => setAberto(!aberto)}
-        className="flex w-full shrink-0 cursor-pointer flex-wrap items-baseline gap-x-2 px-4 py-2 text-left text-[length:var(--fs-apoio)] transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]"
+        onClick={carregando ? undefined : () => setAberto(!aberto)}
+        aria-disabled={carregando}
+        title={carregando ? "O gráfico aparece quando a carga terminar." : undefined}
+        className={cn(
+          "flex w-full shrink-0 flex-wrap items-baseline gap-x-2 px-4 py-2 text-left text-[length:var(--fs-apoio)] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]",
+          carregando ? "cursor-not-allowed text-[var(--text-muted)]" : "cursor-pointer hover:bg-[var(--surface-2)]",
+        )}
       >
         <span aria-hidden className="text-[var(--text-muted)]">
           {aberto ? "▼" : "▶"}
         </span>
-        <span className="font-medium text-[var(--text-primary)]">Gráfico da receita líquida</span>
+        <span className={cn("font-medium", !carregando && "text-[var(--text-primary)]")}>Gráfico da receita líquida</span>
         {quantas && (
           <span className="tabular text-[var(--text-muted)]">
             {quantas}
```

**Modificar** `client-new-kpi/app/rentabilidade/GradeVirtual.tsx`:

```diff
@@ -3,7 +3,15 @@
 import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
 import { cn } from "@/lib/cn";
 import { SEM_VARIACAO, colunaDeCodigos, formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
-import { alturaDaLinha, colunasPresas, escalaDaCaixa, faixaDesenhada, passoDasLinhas, type Faixa } from "@/lib/rentabilidade/janela";
+import {
+  alturaDaLinha,
+  colunasPresas,
+  escalaDaCaixa,
+  faixaDesenhada,
+  passoDasLinhas,
+  rolagemPara,
+  type Faixa,
+} from "@/lib/rentabilidade/janela";
 import type { Linhas } from "@/lib/rentabilidade/linhas";
 import { proximaOrdem, resolverOrdem, type Direcao, type Ordem } from "@/lib/rentabilidade/ordenacao";
 import type { ColunaDaTabela, TabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
@@ -37,6 +45,8 @@ import type { ColunaRentabilidade } from "@/types/rentabilidade";
  *   (`ordem` / `emExibicao`), porque o gráfico e a planilha usam as mesmas.
  * - **Na comparação de períodos** (`tabelaDaGrade`) o cabeçalho tem dois andares: a métrica em cima,
  *   os dois períodos e a variação embaixo. O resto é igual: para o corpo, são só mais colunas.
+ * - **Enquanto as linhas chegam** (`carregando`) ela mostra só as primeiras, sem total e sem ordenar: os dois
+ *   dependem de todas. No fim a rolagem fica onde estava.
  */
 
 const CELULA = "px-[var(--celula-x)] py-[var(--celula-y)] whitespace-nowrap";
@@ -82,6 +92,7 @@ export const GradeVirtual = memo(function GradeVirtual({
   emExibicao,
   ordem,
   aoMudarOrdem,
+  carregando,
 }: {
   tabela: TabelaDaGrade;
   /** As posições das linhas, na ordem em que aparecem (`linhasEmExibicao`). */
@@ -89,6 +100,8 @@ export const GradeVirtual = memo(function GradeVirtual({
   /** A ordem escolhida pelo clique; `null` = a padrão (RL decrescente). */
   ordem: Ordem | null;
   aoMudarOrdem: (ordem: Ordem) => void;
+  /** As linhas ainda estão chegando, e estas são as primeiras. */
+  carregando: boolean;
 }) {
   const { origem, colunas, linhas, rodape, grupos } = tabela;
   const total = emExibicao.length;
@@ -138,6 +151,9 @@ export const GradeVirtual = memo(function GradeVirtual({
    * Gabriel em escala 125% (ver `alturaDaLinha`). Com a altura estável, a janela é função só do
    * `scrollTop`, e a segunda chamada (a do efeito, depois do desenho) não muda nada.
    */
+  /** O cabeçalho (os dois andares) e o total, que ficam por cima do corpo. */
+  const alturaFixa = () => (cabecalho.current?.parentElement?.offsetHeight ?? 0) + (rodapeFixo.current?.offsetHeight ?? 0);
+
   const medir = useCallback(() => {
     const caixa = rolagem.current;
     if (!caixa) return;
@@ -162,9 +178,7 @@ export const GradeVirtual = memo(function GradeVirtual({
           .map((th) => th.getBoundingClientRect().width / escala)
       : [];
     const presas = colunasPresas(larguras, candidatas, caixa.clientWidth / 2);
-    // O cabeçalho (os dois andares) e o total, que ficam por cima do corpo.
-    const fixa = (cabecalho.current?.parentElement?.offsetHeight ?? 0) + (rodapeFixo.current?.offsetHeight ?? 0);
-    const nova = faixaDesenhada(caixa.scrollTop, caixa.clientHeight, fixa, altura ?? ALTURA_INICIAL, total, FOLGA);
+    const nova = faixaDesenhada(caixa.scrollTop, caixa.clientHeight, alturaFixa(), altura ?? ALTURA_INICIAL, total, FOLGA);
 
     setFaixa((f) => (f.inicio === nova.inicio && f.fim === nova.fim && f.acima === nova.acima && f.abaixo === nova.abaixo ? f : nova));
     setLefts((l) => (l.length === presas.length && l.every((x, i) => Math.abs(x - (presas[i] ?? 0)) < 0.01) ? l : presas));
@@ -179,6 +193,13 @@ export const GradeVirtual = memo(function GradeVirtual({
     caixa.scrollLeft = 0;
   }, [origem]);
 
+  // As outras linhas chegaram: a que estava no alto continua no alto. A prévia rola px a px; o resultado inteiro, talvez não.
+  useLayoutEffect(() => {
+    const caixa = rolagem.current;
+    if (!caixa || caixa.scrollTop === 0) return;
+    caixa.scrollTop = rolagemPara(caixa.scrollTop, caixa.clientHeight, alturaFixa(), alturaEmUso.current ?? ALTURA_INICIAL, total);
+  }, [total]);
+
   // Depois de cada desenho, antes da pintura: a linha medida e as colunas presas nunca aparecem
   // erradas, nem no primeiro quadro.
   useLayoutEffect(() => {
@@ -226,7 +247,9 @@ export const GradeVirtual = memo(function GradeVirtual({
   const titulo = (c: ColunaDaGrade, p: Presa | null, rowSpan?: number) => {
     const ativa = c.indice === indiceDaOrdem;
     const { coluna } = c;
-    const dica = ativa
+    const dica = carregando
+      ? "Espere a carga terminar para ordenar."
+      : ativa
       ? `Ordenado por ${coluna.rotulo}, ${direcao === "asc" ? "do menor para o maior" : "do maior para o menor"}. Clique para inverter.`
       : `Ordenar por ${coluna.rotulo}`;
     return (
@@ -247,10 +270,12 @@ export const GradeVirtual = memo(function GradeVirtual({
       >
         <button
           type="button"
-          onClick={() => aoOrdenar(coluna)}
+          onClick={carregando ? undefined : () => aoOrdenar(coluna)}
+          aria-disabled={carregando}
           title={coluna.dica ? `${coluna.dica}\n${dica}` : dica}
           className={cn(
-            "inline-flex w-full cursor-pointer items-center gap-1 rounded-[var(--radius-sm)] uppercase transition-colors hover:text-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
+            "inline-flex w-full items-center gap-1 rounded-[var(--radius-sm)] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
+            carregando ? "cursor-not-allowed" : "cursor-pointer hover:text-[var(--primary)]",
             c.forma === "nome" ? "justify-start" : "justify-center",
           )}
         >
@@ -275,7 +300,7 @@ export const GradeVirtual = memo(function GradeVirtual({
       aria-label="Grade da rentabilidade"
       className="tabela-rolagem grade-virtual focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]"
     >
-      <table aria-rowcount={total + andares + 1} className="w-full border-collapse text-[length:var(--fs-base)]">
+      <table aria-rowcount={carregando ? -1 : total + andares + 1} className="w-full border-collapse text-[length:var(--fs-base)]">
         <thead>
           <tr ref={cabecalho} aria-rowindex={1}>
             {/* Com dois andares, o Rank e os agrupamentos ocupam os dois; é esta linha que `medir` lê
@@ -326,6 +351,13 @@ export const GradeVirtual = memo(function GradeVirtual({
             />
           ))}
           {fim < total && <Espacador altura={faixa.abaixo} colunas={totalDeColunas} />}
+          {carregando && (
+            <tr>
+              <td colSpan={totalDeColunas} className="px-[var(--celula-x)] py-3 text-[length:var(--fs-base)] text-[var(--text-secondary)]">
+                <span className="sticky left-[var(--celula-x)]">As outras linhas aparecem quando a carga terminar.</span>
+              </td>
+            </tr>
+          )}
           {total === 0 && (
             <tr>
               <td
@@ -361,7 +393,7 @@ export const GradeVirtual = memo(function GradeVirtual({
                     classeDaPresa(p),
                   )}
                   style={estiloDaPresa(p)}
-                  title={c.coluna.dicaDoTotal}
+                  title={carregando ? "O total aparece quando a carga terminar." : c.coluna.dicaDoTotal}
                 >
                   {texto}
                   <Medida largura={c.largura} />
```

**Modificar** `client-new-kpi/app/rentabilidade/page.tsx`:

```diff
@@ -4,6 +4,7 @@ import { useEffect, useId, useMemo, useRef, useState } from "react";
 import { AppShell } from "@/components/layout/AppShell";
 import { IconeExportar } from "@/components/dre-gerencial/MenuExportar";
 import { AvisoDeApuracao } from "@/app/rentabilidade/AvisoDeApuracao";
+import { BarraDaCarga } from "@/app/rentabilidade/BarraDaCarga";
 import { FatosDaBarra } from "@/app/rentabilidade/FatosDaBarra";
 import { FiltrosRentabilidade, OPCOES_CARREGANDO } from "@/app/rentabilidade/FiltrosRentabilidade";
 import { GradeVirtual } from "@/app/rentabilidade/GradeVirtual";
@@ -15,6 +16,7 @@ import { useColunasCalculadas, useEdicaoDasCalculadas } from "@/hooks/useColunas
 import { useColunasDoComparativo } from "@/hooks/useColunasDoComparativo";
 import { useApuracaoRentabilidade, useOpcoesRentabilidade } from "@/hooks/useRentabilidade";
 import { cn } from "@/lib/cn";
+import { temPrevia, textoDaCarga, type Carga } from "@/lib/rentabilidade/carga";
 import { avisoDeContagem, comColunasCalculadas, contagensDoPedido } from "@/lib/rentabilidade/colunasCalculadas";
 import { fatosDoResultado } from "@/lib/rentabilidade/formato";
 import { exportarRentabilidade, type ContextoDaExportacao } from "@/lib/rentabilidade/exportar";
@@ -54,6 +56,8 @@ import type {
  *   com o aviso quando os filtros já não são os que o produziram; à direita o Exportar.
  * - **Durante a apuração:** `AvisoDeApuracao`, no desenho da espera da DRE, com o relógio e o
  *   Cancelar — centralizado sobre a grade anterior esmaecida (`aria-busy`), ou no lugar dela.
+ * - **Enquanto as linhas chegam:** as primeiras já na grade, com a `BarraDaCarga` em cima, se elas forem
+ *   mesmo as primeiras da ordem em uso (`temPrevia`). Senão o aviso continua, com a contagem.
  * - **Erro** (400/403 antes do fluxo ou `falha` dentro dele): a razão fica na tela até a próxima
  *   apuração, sem toast — e a grade anterior continua utilizável.
  * - **A grade** (tarefa 21, `GradeVirtual`) logo abaixo da barra, na altura que sobra da janela.
@@ -109,8 +113,15 @@ export default function RentabilidadePage() {
   /** O aviso de pedido pesado à espera de confirmação, com o pedido que sairá. */
   const [pesado, setPesado] = useState<{ aviso: string; pedido: ApuracaoRentabilidade } | null>(null);
 
+  /** A ordem escolhida na grade. Mora aqui porque decide se as primeiras linhas a chegar já podem aparecer. */
+  const [ordem, setOrdem] = useState<Ordem | null>(null);
+
   const apurando = apuracao.estado === "apurando";
-  const exibido: ResultadoRentabilidade | null = apuracao.resultado ?? apuracao.anterior;
+  /** As linhas chegando, quando são as primeiras da grade. */
+  const previa = apuracao.carga && temPrevia(apuracao.carga.previa.colunas, ordem) ? apuracao.carga : null;
+  const exibido: ResultadoRentabilidade | null = apuracao.resultado ?? previa?.previa ?? apuracao.anterior;
+  /** Sem prévia, a contagem vai no aviso. */
+  const contagem = apuracao.carga && textoDaCarga(apuracao.carga);
 
   /**
    * O ENVIO que produziu o resultado na tela, para o aviso "os filtros mudaram". Não o
@@ -246,19 +257,23 @@ export default function RentabilidadePage() {
             semCalculadas={calculadas.isError && !calculadas.data}
             opcoes={dados}
             apurando={apurando}
+            carga={previa}
+            onCancelar={apuracao.cancelar}
+            ordem={ordem}
+            onMudarOrdem={setOrdem}
             devolvido={devolvido}
             filtrosMudaram={filtrosMudaram}
             limiteDoGrafico={pedido.limiteGrafico}
             motivo={textoDoMotivo}
           />
-          {apurando && (
+          {apurando && !previa && (
             <div className="espera-da-apuracao pointer-events-none absolute inset-0 z-40 flex items-center-safe justify-center p-4 max-md:items-start max-md:pt-16">
-              <AvisoDeApuracao segundos={apuracao.segundos} onCancelar={apuracao.cancelar} sobreAnterior />
+              <AvisoDeApuracao segundos={apuracao.segundos} onCancelar={apuracao.cancelar} sobreAnterior carga={contagem} />
             </div>
           )}
         </div>
       ) : apurando ? (
-        <AvisoDeApuracao segundos={apuracao.segundos} onCancelar={apuracao.cancelar} sobreAnterior={false} />
+        <AvisoDeApuracao segundos={apuracao.segundos} onCancelar={apuracao.cancelar} sobreAnterior={false} carga={contagem} />
       ) : (
         <Inicial motivo={textoDoMotivo} />
       )}
@@ -327,6 +342,9 @@ function Inicial({ motivo }: { motivo: React.ReactNode }) {
  * - **O corpo** é a grade (tarefa 21), na altura que sobra, e abaixo o gráfico (tarefa 22).
  *   Enquanto apura ele fica esmaecido e `aria-busy` — e continua rolando e ordenando; a barra
  *   não, porque a legenda já descreve a apuração em curso.
+ * - **Com as linhas chegando** (`carga`) o corpo são as primeiras delas, sem esmaecer, e o que depende de todas
+ *   fica desligado, com o motivo no `title`: ordenar, o total, o gráfico, o Exportar, as Colunas e as
+ *   Colunas calculadas.
  *
  * A região viva de cada aviso existe sempre (`role="status"`), e só o texto entra e sai: um elemento
  * vivo que nasce junto com o texto nem sempre é anunciado. Vazia, ela é `sr-only` (fora do
@@ -340,6 +358,10 @@ function AreaDoResultado({
   semCalculadas,
   opcoes,
   apurando,
+  carga,
+  onCancelar,
+  ordem,
+  onMudarOrdem,
   devolvido,
   filtrosMudaram,
   limiteDoGrafico,
@@ -353,6 +375,11 @@ function AreaDoResultado({
   semCalculadas: boolean;
   opcoes: OpcoesRentabilidade;
   apurando: boolean;
+  /** As linhas chegando, quando o `resultado` é a prévia delas. */
+  carga: Carga | null;
+  onCancelar: () => void;
+  ordem: Ordem | null;
+  onMudarOrdem: (ordem: Ordem | null) => void;
   /** %Despesas, estoque, linhas e duração (`fatosDoResultado`); vazio enquanto apura. */
   devolvido: { rotulo: string; valor: string }[];
   filtrosMudaram: boolean;
@@ -360,8 +387,6 @@ function AreaDoResultado({
   limiteDoGrafico: number;
   motivo: React.ReactNode;
 }) {
-  /** A ordem escolhida na grade. Mora aqui porque a exportação sai na mesma ordem. */
-  const [ordem, setOrdem] = useState<Ordem | null>(null);
   /** A grade em tela cheia, como a tabela da DRE (`.tabela-expandida`). */
   const [expandida, setExpandida] = useState(false);
   /** As métricas da comparação de períodos, lembradas por usuário. */
@@ -373,11 +398,7 @@ function AreaDoResultado({
   // `memo`. Num período só ela não depende da escolha.
   const marcadas = resultado.comparacao ? escolha : null;
   const completo = useMemo(() => comColunasCalculadas(resultado, calculadas), [resultado, calculadas]);
-  // A origem é o resultado da API: ligar uma coluna calculada não devolve a rolagem ao começo.
-  const tabela = useMemo(
-    () => ({ ...tabelaDaGrade(completo, marcadas), origem: resultado }),
-    [completo, resultado, marcadas],
-  );
+  const tabela = useMemo(() => tabelaDaGrade(completo, marcadas), [completo, marcadas]);
   // As linhas que a grade, o gráfico e a planilha usam. Ordena só quando a ordem ou o resultado mudam, nunca na rolagem.
   const emExibicao = useMemo(() => linhasEmExibicao(tabela, ordem), [tabela, ordem]);
 
@@ -387,7 +408,7 @@ function AreaDoResultado({
     const metrica = ordem?.chave.split("|")[0];
     const metricas = metricasDe(completo.colunas);
     if (metricas.some((c) => c.chave === metrica) && !metricasVisiveis(metricas, nova).includes(metrica ?? "")) {
-      setOrdem(null);
+      onMudarOrdem(null);
     }
   };
 
@@ -437,12 +458,18 @@ function AreaDoResultado({
         <div className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-2">
           {devolvido.length > 0 && <FatosDaBarra titulo="O que a apuração devolveu" fatos={devolvido} discreto />}
           {resultado.comparacao && (
-            <MenuDeColunas metricas={metricasDe(completo.colunas)} escolha={escolha} onMudar={aoMudarColunas} />
+            <MenuDeColunas
+              metricas={metricasDe(completo.colunas)}
+              escolha={escolha}
+              onMudar={aoMudarColunas}
+              espera={carga && "Espere a carga terminar para escolher as colunas."}
+            />
           )}
           {calculadas?.disponivel && (
             <BotaoDaBarra
               ref={refCalculadas}
               title="Criar colunas com contagens e contas suas"
+              espera={carga && "Espere a carga terminar para criar ou mudar colunas."}
               onClick={() => {
                 onRelerCalculadas();
                 setJanelaAberta(true);
@@ -461,15 +488,17 @@ function AreaDoResultado({
         </div>
       </div>
 
+      {carga && <BarraDaCarga carga={carga} onCancelar={onCancelar} />}
+
       <div
         aria-busy={apurando}
         className={cn(
           "flex min-h-0 flex-1 flex-col transition-opacity duration-[var(--dur-normal)] max-md:flex-none",
-          apurando && "resultado-anterior",
+          apurando && !carga && "resultado-anterior",
         )}
       >
-        <GradeVirtual tabela={tabela} emExibicao={emExibicao} ordem={ordem} aoMudarOrdem={setOrdem} />
-        <GraficoDeColunas resultado={resultado} emExibicao={emExibicao} limite={limiteDoGrafico} />
+        <GradeVirtual tabela={tabela} emExibicao={emExibicao} ordem={ordem} aoMudarOrdem={onMudarOrdem} carregando={carga !== null} />
+        <GraficoDeColunas resultado={resultado} emExibicao={emExibicao} limite={limiteDoGrafico} carregando={carga !== null} />
       </div>
 
       {calculadas?.disponivel && (
@@ -491,15 +520,21 @@ function AreaDoResultado({
   );
 }
 
-/** O botão da barra do resultado, no desenho da Tela cheia. */
-function BotaoDaBarra(props: React.ComponentProps<"button">) {
+/** O botão da barra do resultado, no desenho da Tela cheia. `espera` é o motivo de ele estar desligado. */
+function BotaoDaBarra({ espera, title, onClick, ...props }: React.ComponentProps<"button"> & { espera: string | null }) {
   return (
     <button
       type="button"
       {...props}
+      title={espera ?? title}
+      onClick={espera ? undefined : onClick}
+      aria-disabled={espera !== null}
       className={cn(
-        "flex shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5",
-        "text-[length:var(--fs-apoio)] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
+        "flex shrink-0 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5",
+        "text-[length:var(--fs-apoio)] font-medium",
+        espera
+          ? "cursor-not-allowed text-[var(--text-muted)]"
+          : "cursor-pointer text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
         "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
       )}
     />
```

- [ ] **Passo 5: rodar e ver passar.** Os mesmos quatro, o `tsc` e o `eslint`.

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt20 rt21 rt26b rt38
```

Esperado: `saída 0` nos quatro.

- [ ] **Passo 6: conferir na tela, sem banco.** Quem coordena a execução sobe o front desta pasta na porta 3100
  (`API_URL_INTERNA=http://127.0.0.1:5391 npx next dev -p 3100`), com uma API de mentira em `node:http` na 5391 que responde o login, as opções e a
  apuração nos pacotes da tarefa 3, com quantas linhas se pedir e uma pausa entre os blocos. Conferir:
  - 300 mil linhas: o cartão, depois a prévia com a barra, com e sem o total; os botões desligados dizem por quê; a linha do alto continua no alto
    quando termina; Cancelar devolve a grade anterior;
  - ordenar por outra coluna e apurar de novo: não há prévia, e o cartão mostra a contagem;
  - 600 mil linhas: a última linha é alcançável, na leitura normal e na ampliada;
  - a comparação, a tela cheia, os dois temas, 1366 px e 375 px;
  - 1.500 linhas: nada muda nem pisca.

- [ ] **Passo 7: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): mostrar as primeiras linhas e o andamento da carga`.

### Tarefa 10: a planilha em blocos

**Arquivos:**
- Modificar: `docs/rotinas/9815-rentabilidade/validacao/`: `rt23_exportacao.mjs`, `rt29_colunas_calculadas.mjs`
- Criar: `client-new-kpi/lib/zipAosPoucos.ts`, `client-new-kpi/lib/planilha.ts`, `client-new-kpi/app/rentabilidade/BotaoExportar.tsx`
- Modificar: `client-new-kpi/lib/zip.ts`, `client-new-kpi/lib/rentabilidade/exportar.ts`, `client-new-kpi/app/rentabilidade/page.tsx`

**Interfaces:**
- Consome: `ContextoDaExportacao.emExibicao` e `tabelaDaGrade` (tarefa 6).
- Produz:
  - `crc32(dados: Uint8Array, desde = 0): number`, agora exportado do `lib/zip.ts`;
  - `class ZipAosPoucos { arquivo(caminho, pedacos): Promise<void>; fechar(tipo): Blob }`;
  - `escreverPlanilha(folhas: readonly Folha[], { signal, aoEscrever }): Promise<Blob>`, com
    `Folha { aba; larguras; congelar; linhas: Iterable<readonly CelulaSimples[]> }`;
  - `folhasDaRentabilidade(resultado, colunasVisiveis, emitidoEm, contexto, linhasPorAba = 1_048_576): Folha[]`;
    `gerarPlanilha(…, andamento = {}): Promise<Blob>`; `exportarRentabilidade(resultado, contexto, andamento)`, com
    `AndamentoDaPlanilha { signal?; aoAvancar?(parte) }`; `avisoDePlanilhaGrande(linhas): string | null`;
  - `<BotaoExportar resultado contexto apurando />`.

- [ ] **Passo 1: escrever os testes que falham.** A mesma planilha pelo ExcelJS e pelo gravador novo, célula a célula, em dois leitores; o zip
  por dentro; as abas; o progresso e o Cancelar.

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt23_exportacao.mjs`:

```diff
@@ -1,9 +1,9 @@
 /**
- * rt23 — a exportação .xlsx da Rentabilidade (tarefa 23): gera a planilha e a relê com o próprio
- * ExcelJS. Cobre o cabeçalho (base, filiais, período, tipo, agrupamentos, filtros, ordem,
+ * rt23 — a exportação .xlsx da Rentabilidade: gera a planilha com o gravador próprio e a relê com o ExcelJS. Cobre o cabeçalho (base, filiais, período, tipo, agrupamentos, filtros, ordem,
  * %Despesas, estoque, emissão), a linha de títulos, os números como número com as casas da
- * coluna, a ordem da tela, o rodapé em negrito na última linha e o nome do arquivo. No fim, o
- * R58 real (7.289 linhas) para ver o tamanho e o tempo.
+ * coluna, a ordem da tela, o rodapé em negrito na última linha e o nome do arquivo. Depois, o gravador
+ * (ESPECIFICACAO_MUITAS_LINHAS §4.7): a mesma planilha pelo ExcelJS, comparada célula a célula em dois leitores, a divisão em
+ * abas, o progresso e o Cancelar. No meio, o R58 real (7.289 linhas) para ver o tamanho e o tempo.
  *
  *   node --experimental-transform-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt23_exportacao.mjs
  *
@@ -13,13 +13,25 @@ import assert from "node:assert/strict";
 import { readFileSync } from "node:fs";
 import { createRequire } from "node:module";
 import path from "node:path";
+import { mock } from "node:test";
 import { fileURLToPath } from "node:url";
-import { gerarPlanilha as planilhaDe, nomeDoArquivo } from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
+import zlib from "node:zlib";
+import { gerarPlanilha as peloExcelJS } from "../../../../client-new-kpi/lib/excel.ts";
+import { escreverPlanilha } from "../../../../client-new-kpi/lib/planilha.ts";
+import { comColunasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
+import {
+  avisoDePlanilhaGrande,
+  folhasDaRentabilidade,
+  gerarPlanilha as planilhaDe,
+  nomeDoArquivo,
+} from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
 import { linhasEmExibicao, tabelaDaGrade } from "../../../../client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts";
 import { guardado } from "./_linhas.mjs";
 
 const aqui = path.dirname(fileURLToPath(import.meta.url));
-const ExcelJS = createRequire(path.join(aqui, "../../../../client-new-kpi/package.json"))("exceljs");
+const doFront = createRequire(path.join(aqui, "../../../../client-new-kpi/package.json"));
+const ExcelJS = doFront("exceljs");
+const SheetJS = doFront("xlsx");
 
 let n = 0;
 const eq = (achou, esperado, oque) => {
@@ -84,12 +96,13 @@ const contexto = {
 };
 const emitido = new Date(2026, 11, 22, 14, 5);
 
-/** A planilha como a tela a pede: as linhas guardadas por coluna, e as em exibição na ordem da grade (`posicoes` diz outras). */
-const gerarPlanilha = (r, colunasVisiveis, emitidoEm, ctx, posicoes = null) => {
+/** O que a tela passa à planilha: as linhas guardadas por coluna, e as em exibição na ordem da grade (`posicoes` diz outras). */
+const daTela = (r, colunasVisiveis, emitidoEm, ctx, posicoes = null) => {
   const g = guardado(r);
   const emExibicao = posicoes ?? linhasEmExibicao(tabelaDaGrade(g, colunasVisiveis), ctx.ordem);
-  return planilhaDe(g, colunasVisiveis, emitidoEm, { ...ctx, emExibicao });
+  return [g, colunasVisiveis, emitidoEm, { ...ctx, emExibicao }];
 };
+const gerarPlanilha = async (...args) => (await planilhaDe(...daTela(...args))).arrayBuffer();
 
 async function abrir(bytes) {
   const livro = new ExcelJS.Workbook();
@@ -113,7 +126,6 @@ eq(
 
 // ── a planilha, na ordem padrão (RL decrescente) ──────────────────────────────────────────
 const bytes = await gerarPlanilha(resultado, todas, emitido, contexto);
-ok(bytes instanceof ArrayBuffer, "devolve ArrayBuffer");
 const folha = await abrir(bytes);
 
 eq(
@@ -156,8 +168,7 @@ eq(folha.getCell(fim, 4).numFmt, "#,##0.00;(#,##0.00)", "rodapé com as casas");
 ok(!folha.getCell(titulos + 1, 4).font?.bold, "as linhas não são negrito");
 eq(folha.views[0].ySplit, titulos, "congela até os títulos");
 eq(folha.views[0].xSplit, 3, "congela Rank e agrupamentos");
-// A largura é o maior entre o título e o texto mais comprido, com folga de 3 e piso de 10
-// (o ExcelJS não grava a largura 9).
+// A largura é o maior entre o título e o texto mais comprido, com folga de 3 e piso de 10.
 eq(
   [1, 2, 3, 4, 5, 6].map((c) => folha.getColumn(c).width),
   [7, 10, 10, 15, 10, 11],
@@ -302,4 +313,145 @@ eq(f58.rowCount, linhaDe(f58, "Rank") + corpo.length + 1, "todas as linhas e o r
   eq(valores(semRl, linhaDe(semRl, "Rank") + 1, 6), [1, 12, "=1+1", null, null, null], "sem número nos dois períodos: vazias");
 }
 
+// ── o gravador: a mesma planilha pelo ExcelJS, célula a célula ──────────────────────────────
+/** Tudo o que um leitor vê de uma aba: valor, formato, fonte, alinhamento, borda, larguras e painel. */
+function noExcelJS(folha) {
+  const celulas = {};
+  folha.eachRow((linha, r) => linha.eachCell((c, i) => {
+    const fonte = c.font ?? {};
+    const borda = c.border ?? {};
+    celulas[`${r}:${i}`] = [
+      c.value, c.numFmt ?? "General", fonte.name, fonte.size, fonte.bold === true,
+      c.alignment?.horizontal ?? null, c.alignment?.vertical ?? null,
+      ["top", "bottom", "left", "right"].map((l) => (borda[l]?.style ? [borda[l].style, borda[l].color?.argb] : null)),
+    ];
+  }));
+  const larguras = Array.from({ length: folha.columnCount }, (_, i) => folha.getColumn(i + 1).width);
+  const { state, xSplit, ySplit } = folha.views[0];
+  return { nome: folha.name, linhas: folha.rowCount, celulas, larguras, painel: [state, xSplit, ySplit] };
+}
+const noSheetJS = (bytes) => {
+  const livro = SheetJS.read(Buffer.from(bytes), { cellNF: true, cellText: true });
+  return livro.SheetNames.map((nome) => {
+    const celulas = Object.entries(livro.Sheets[nome]).filter(([k]) => k[0] !== "!");
+    return [nome, Object.fromEntries(celulas.map(([k, c]) => [k, [c.t, c.v, c.z, c.w]]))];
+  });
+};
+const comoMatriz = (folhas) => folhas.map((f) => ({ ...f, matriz: [...f.linhas].map((l) => [...l]) }));
+async function iguais(args, oque) {
+  const antiga = await (await peloExcelJS(comoMatriz(folhasDaRentabilidade(...args)))).arrayBuffer();
+  const nova = await (await planilhaDe(...args)).arrayBuffer();
+  const [a, b] = [noExcelJS(await abrir(antiga)), noExcelJS(await abrir(nova))];
+  ok(Object.keys(a.celulas).length > 15, `${oque}: há o que comparar`);
+  eq(b, a, `${oque}: igual à do ExcelJS, lida por ele`);
+  eq(noSheetJS(nova), noSheetJS(antiga), `${oque}: igual, lida pelo SheetJS`);
+}
+const dificeis = {
+  ...resultado,
+  linhas: [
+    [1, "A & B <LTDA> \"X\" d'Água", 1e-7, 0.1 + 0.2, 1e15],
+    [2, "  espaços  nas pontas ", -0.005, 1 / 3, -1],
+    [3, "ação ç 日本 🚚", 1234567.891, 12.3456789, 7],
+    [4, "=SOMA(A1)", null, null, null],
+  ],
+};
+const comparada = {
+  ...resultado,
+  filtroAplicado: { ...filtroAplicado, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } },
+  comparacao: { linhas: [[1000, 40, 0], [0, 0, 4], [2000, 60, null]], rodape: [3000, 100, null], percentualDespesas: 31.2, estoqueApuradoEm: null },
+};
+await iguais(daTela(resultado, null, emitido, contexto), "um período");
+await iguais(daTela(dificeis, null, emitido, contexto), "nomes e números difíceis");
+await iguais(daTela(comparada, ["RECEITA_LIQUIDA", "Perc_Part"], emitido, contexto), "a comparação");
+await iguais(daTela(outro, null, emitido, contexto), "data e %ICMS");
+await iguais(daTela({ ...resultado, linhas: [] }, null, emitido, contexto), "sem linhas");
+{
+  const colunasDaConta = ["RECEITA_LIQUIDA", "QDE"].map((chave) => ({ chave, rotulo: chave, precisaDeCusto: false }));
+  const porCaixa = {
+    codigo: 41, nome: "Por caixa", ativa: true, soNaWeb: false, textoOriginal: null,
+    itens: [{ tipo: "coluna", valor: "RECEITA_LIQUIDA" }, { tipo: "operador", valor: "/" }, { tipo: "coluna", valor: "QDE" }],
+  };
+  const comConta = comColunasCalculadas(guardado(resultado), { disponivel: true, calculadas: [porCaixa], colunas: colunasDaConta, contagens: [] });
+  eq(comConta.colunas.at(-1).rotulo, "Por caixa", "a conta está na grade");
+  const emExibicao = linhasEmExibicao(tabelaDaGrade(comConta, null), null);
+  await iguais([comConta, null, emitido, { ...contexto, emExibicao }], "com uma coluna calculada");
+}
+{
+  // O que o XML não aceita faria o Excel acusar arquivo corrompido: sai do texto.
+  const f = await abrir(await gerarPlanilha({ ...resultado, linhas: [[1, "A\u0000B\u000bC\uffffD\ud800E", 1, 1, 1]] }, todas, emitido, contexto));
+  eq(f.getCell(linhaDe(f, "Rank") + 1, 3).value, "ABCD\ufffdE", "caractere que o XML proíbe não vai para o arquivo");
+}
+
+// ── o arquivo em si: o zip que o Excel lê ─────────────────────────────────────────────────
+{
+  const zip = Buffer.from(await (await planilhaDe(...daTela(r58, null, emitido, contexto))).arrayBuffer());
+  const fim = zip.length - 22;
+  eq(zip.readUInt32LE(fim), 0x06054b50, "termina com o índice do zip");
+  let p = zip.readUInt32LE(fim + 16);
+  const nomes = [];
+  for (let i = zip.readUInt16LE(fim + 10); i > 0; i--) {
+    eq(zip.readUInt32LE(p), 0x02014b50, "uma entrada do índice");
+    const [crc, comprimido, bruto] = [16, 20, 24].map((d) => zip.readUInt32LE(p + d));
+    const nome = zip.toString("utf8", p + 46, p + 46 + zip.readUInt16LE(p + 28));
+    const inicio = zip.readUInt32LE(p + 42) + 30 + Buffer.byteLength(nome);
+    const conteudo = zlib.inflateRawSync(zip.subarray(inicio, inicio + comprimido));
+    eq([conteudo.length, zlib.crc32(conteudo)], [bruto, crc], `${nome}: o tamanho e a soma de verificação conferem`);
+    nomes.push(nome);
+    p += 46 + Buffer.byteLength(nome);
+  }
+  eq(nomes[0], "[Content_Types].xml", "o primeiro arquivo é o que diz o que são os outros");
+}
+
+// ── mais linhas do que cabem numa aba ─────────────────────────────────────────────────────
+{
+  const muitas = { ...resultado, linhas: Array.from({ length: 50 }, (_, i) => [100 + i, `RCA ${i}`, 1000 - i, 1, i]) };
+  const abrirAbas = async (limite) => {
+    const folhas = folhasDaRentabilidade(...daTela(muitas, null, emitido, contexto), limite);
+    const livro = new ExcelJS.Workbook();
+    await livro.xlsx.load(await (await escreverPlanilha(folhas)).arrayBuffer());
+    return livro.worksheets;
+  };
+  eq((await abrirAbas(undefined)).map((f) => f.name), ["Rentabilidade"], "cabendo, uma aba só");
+  const topo = linhaDe((await abrirAbas(undefined))[0], "Rank");
+
+  const abas = await abrirAbas(30);
+  eq(abas.map((f) => f.name), ["Rentabilidade", "Rentabilidade 2", "Rentabilidade 3"], "não cabendo, o resto continua em outras");
+  ok(abas.every((f) => f.rowCount <= 30), "nenhuma passa do limite");
+  eq(abas.slice(1).map((f) => valores(f, 1, 3)), [["Rank", "CODRCA", "RCA"], ["Rank", "CODRCA", "RCA"]], "os títulos se repetem, sem o cabeçalho do pedido");
+  eq(abas.slice(1).map((f) => [f.views[0].ySplit, f.views[0].xSplit]), [[1, 3], [1, 3]], "… e ficam congelados");
+  eq(abas[1].getColumn(4).width, abas[0].getColumn(4).width, "com as mesmas larguras");
+  const ranks = abas.flatMap((f, i) => {
+    const de = i === 0 ? topo + 1 : 2;
+    return Array.from({ length: f.rowCount - de + 1 }, (_, k) => f.getCell(de + k, 1).value);
+  });
+  eq(ranks, [...Array.from({ length: 50 }, (_, i) => i + 1), "Total"], "o Rank segue de uma aba para a outra, e o total fica no fim da última");
+
+  const justas = await abrirAbas(topo + 50);
+  eq([justas.length, valores(justas[1], 2, 1)], [2, ["Total"]], "as linhas enchem a aba: o total vai para a seguinte");
+}
+
+// ── o progresso e o Cancelar ──────────────────────────────────────────────────────────────
+{
+  const partes = [];
+  // Sem temporizador nenhum: numa aba em segundo plano o navegador os atende uma vez por segundo.
+  mock.timers.enable({ apis: ["setTimeout", "setInterval", "setImmediate"] });
+  await planilhaDe(...daTela(r58, null, emitido, contexto), { aoAvancar: (parte) => partes.push(parte) });
+  mock.timers.reset();
+  eq(partes.length, 8, "7.289 linhas: um aviso a cada mil");
+  ok(partes.every((p, i) => p > (partes[i - 1] ?? 0) && p <= 1), "o progresso só sobe");
+  eq(partes.at(-1), 1, "… até o fim");
+
+  const controle = new AbortController();
+  let pedidas = 0;
+  const folha = {
+    aba: "X", larguras: [10], congelar: { colunas: 1, linhas: 1 },
+    linhas: (function* () { for (;;) { pedidas++; yield [{ v: pedidas }]; } })(),
+  };
+  const gerando = escreverPlanilha([folha], { signal: controle.signal, aoEscrever: (linhas) => linhas >= 3000 && controle.abort() });
+  await assert.rejects(gerando, { name: "AbortError" }, "cancelar interrompe a geração");
+  eq(pedidas, 3000, "… e nenhuma linha a mais é montada");
+}
+eq(avisoDePlanilhaGrande(100_000), null, "até 100 mil linhas, sem aviso");
+eq(avisoDePlanilhaGrande(480_000), "São 480.000 linhas: pode demorar, e o arquivo será grande.", "acima, o aviso");
+
 console.log(`✓ rt23 passou — ${n} conferências`);
```

**Modificar** `docs/rotinas/9815-rentabilidade/validacao/rt29_colunas_calculadas.mjs`:

```diff
@@ -273,7 +273,8 @@ const lista = dados(calculada(10, "Clientes", "#CODCLI"), calculada(11, "Venda/c
   const abrir = async (r, metricas) => {
     const livro = new ExcelJS.Workbook();
     const emExibicao = linhasEmExibicao(tabelaDaGrade(r, metricas), null);
-    await livro.xlsx.load(await gerarPlanilha(r, metricas, new Date(2026, 11, 28, 10, 0), { opcoes, ordem: null, emExibicao }));
+    const planilha = await gerarPlanilha(r, metricas, new Date(2026, 11, 28, 10, 0), { opcoes, ordem: null, emExibicao });
+    await livro.xlsx.load(await planilha.arrayBuffer());
     const linhas = [];
     livro.worksheets[0].eachRow({ includeEmpty: true }, (l) => linhas.push(l.values.slice(1)));
     const topo = linhas.findIndex((l) => l[0] === "Rank");
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt23 rt29
```

Esperado: `saída 1` nos dois: sem o módulo `lib/planilha.ts`, e `planilha.arrayBuffer is not a function`.

- [ ] **Passo 3: o gravador.**

**Modificar** `client-new-kpi/lib/zip.ts`:

```diff
@@ -25,8 +25,9 @@ const TABELA_CRC = (() => {
   return t;
 })();
 
-function crc32(dados: Uint8Array): number {
-  let c = 0xffffffff;
+/** O CRC-32 de `dados`; com `desde`, continua o de um pedaço anterior. */
+export function crc32(dados: Uint8Array, desde = 0): number {
+  let c = desde ^ 0xffffffff;
   for (let i = 0; i < dados.length; i++) c = TABELA_CRC[(c ^ dados[i]!) & 0xff]! ^ (c >>> 8);
   return (c ^ 0xffffffff) >>> 0;
 }
```

**Criar** `client-new-kpi/lib/zipAosPoucos.ts`:

```ts
import { crc32 } from "@/lib/zip";

/**
 * Um arquivo `.zip` escrito aos poucos, sem biblioteca: cada arquivo de dentro entra em pedaços de texto e sai comprimido pelo
 * `CompressionStream` do próprio navegador. Só o comprimido fica na memória. O `lib/zip.ts` é o outro caso: arquivos prontos, só
 * guardados.
 *
 * Serve ao `.xlsx`, que é um zip de arquivos XML. Sem zip64: nenhum arquivo de dentro passa de 4 GB (uma aba cheia, com 1 milhão de
 * linhas, tem perto de 1,5 GB).
 */
const LOCAL = 0x04034b50;
const DEPOIS = 0x08074b50;
const INDICE = 0x02014b50;
const FIM = 0x06054b50;
/** Os tamanhos e a soma vêm depois do conteúdo (bit 3), e os nomes são UTF-8 (bit 11). */
const OPCOES = 0x0808;
const DEFLATE = 8;
const VERSAO = 20;
/** 01/01/1980, a primeira data que o formato sabe escrever. */
const DATA = 0x0021;

/** Um cabeçalho do formato: os campos, em ordem, cada um com 2 ou 4 bytes. */
function campos(...valores: [bytes: 2 | 4, valor: number][]): Uint8Array<ArrayBuffer> {
  const saida = new DataView(new ArrayBuffer(valores.reduce((s, [bytes]) => s + bytes, 0)));
  let em = 0;
  for (const [bytes, valor] of valores) {
    if (bytes === 2) saida.setUint16(em, valor, true);
    else saida.setUint32(em, valor, true);
    em += bytes;
  }
  return new Uint8Array(saida.buffer);
}

export class ZipAosPoucos {
  private readonly partes: Uint8Array<ArrayBuffer>[] = [];
  private posicao = 0;
  private readonly indice: { nome: Uint8Array<ArrayBuffer>; crc: number; comprimido: number; bruto: number; inicio: number }[] = [];
  private readonly texto = new TextEncoder();

  /** Escreve um arquivo de dentro. O próximo pedaço só é pedido depois de o anterior ser comprimido. */
  async arquivo(caminho: string, pedacos: Iterable<string> | AsyncIterable<string>): Promise<void> {
    const nome = this.texto.encode(caminho);
    const inicio = this.posicao;
    this.por(
      campos([4, LOCAL], [2, VERSAO], [2, OPCOES], [2, DEFLATE], [2, 0], [2, DATA], [4, 0], [4, 0], [4, 0], [2, nome.length], [2, 0]),
    );
    this.por(nome);

    const compressor = new CompressionStream("deflate-raw");
    const escritor = compressor.writable.getWriter();
    const comecoDoConteudo = this.posicao;
    const recolhido = this.recolher(compressor.readable);
    // Se a escrita falhar no meio, a leitura falha junto; quem conta o erro é a escrita.
    recolhido.catch(() => {});

    let crc = 0;
    let bruto = 0;
    try {
      for await (const pedaco of pedacos) {
        const bytes = this.texto.encode(pedaco);
        crc = crc32(bytes, crc);
        bruto += bytes.length;
        await escritor.write(bytes);
      }
      await escritor.close();
      await recolhido;
    } catch (erro) {
      escritor.abort(erro).catch(() => {});
      throw erro;
    }
    const comprimido = this.posicao - comecoDoConteudo;
    this.por(campos([4, DEPOIS], [4, crc], [4, comprimido], [4, bruto]));
    this.indice.push({ nome, crc, comprimido, bruto, inicio });
  }

  /** O arquivo pronto. */
  fechar(tipo: string): Blob {
    const inicioDoIndice = this.posicao;
    for (const { nome, crc, comprimido, bruto, inicio } of this.indice) {
      this.por(
        campos(
          [4, INDICE], [2, VERSAO], [2, VERSAO], [2, OPCOES], [2, DEFLATE], [2, 0], [2, DATA], [4, crc], [4, comprimido], [4, bruto],
          [2, nome.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, inicio],
        ),
      );
      this.por(nome);
    }
    const quantos = this.indice.length;
    this.por(
      campos([4, FIM], [2, 0], [2, 0], [2, quantos], [2, quantos], [4, this.posicao - inicioDoIndice], [4, inicioDoIndice], [2, 0]),
    );
    return new Blob(this.partes, { type: tipo });
  }

  private por(bytes: Uint8Array<ArrayBuffer>): void {
    this.partes.push(bytes);
    this.posicao += bytes.length;
  }

  private async recolher(comprimido: ReadableStream<Uint8Array<ArrayBuffer>>): Promise<void> {
    const leitor = comprimido.getReader();
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) return;
      this.por(value);
    }
  }
}
```

**Criar** `client-new-kpi/lib/planilha.ts`:

```ts
import type { Celula, Estilo } from "@/lib/excel";
import { ZipAosPoucos } from "@/lib/zipAosPoucos";

/**
 * O gravador de `.xlsx` aos poucos (ESPECIFICACAO_MUITAS_LINHAS §4.7), para a planilha que não cabe inteira na memória: as linhas são pedidas
 * uma a uma, viram XML em blocos e saem comprimidas. O ExcelJS (`lib/excel.ts`), que monta tudo antes, continua na DRE; o `rt23`
 * compara os dois célula a célula.
 *
 * Só desenha o que a Rentabilidade usa (`EstiloSimples`): sem cor de texto, fundo, recuo nem junção de células.
 */
export type EstiloSimples = Pick<Estilo, "negrito" | "tamanho" | "alinhar" | "borda">;
export type CelulaSimples = Pick<Celula, "v" | "z"> & { s?: EstiloSimples };

export interface Folha {
  /** Nome da aba. */
  aba: string;
  /** Largura de cada coluna, em caracteres. */
  larguras: readonly number[];
  /** Quantas colunas e linhas ficam congeladas. */
  congelar: { colunas: number; linhas: number };
  /** Percorridas uma vez só, uma linha de cada vez. */
  linhas: Iterable<readonly CelulaSimples[]>;
}

/** De quantas em quantas linhas o gravador comprime, avisa e devolve a vez ao navegador. */
const LINHAS_POR_BLOCO = 1_000;

const TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const PRINCIPAL = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELACOES = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACOTE = "http://schemas.openxmlformats.org/package/2006";
const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml";

/** O arquivo, em memória. `aoEscrever` recebe quantas linhas já foram, somadas as abas. */
export async function escreverPlanilha(
  folhas: readonly Folha[],
  { signal, aoEscrever }: { signal?: AbortSignal; aoEscrever?: (linhas: number) => void } = {},
): Promise<Blob> {
  const zip = new ZipAosPoucos();
  const estilos = new Estilos();
  const numeradas = folhas.map((folha, i) => ({ folha, n: i + 1 }));

  await zip.arquivo("[Content_Types].xml", [
    `${XML}<Types xmlns="${PACOTE}/content-types">`,
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`,
    `<Default Extension="xml" ContentType="application/xml"/>`,
    `<Override PartName="/xl/workbook.xml" ContentType="${MIME}.sheet.main+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="${MIME}.styles+xml"/>`,
    ...numeradas.map(({ n }) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${MIME}.worksheet+xml"/>`),
    `</Types>`,
  ]);
  await zip.arquivo("_rels/.rels", [
    `${XML}<Relationships xmlns="${PACOTE}/relationships">`,
    `<Relationship Id="rId1" Type="${RELACOES}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  ]);
  await zip.arquivo("xl/workbook.xml", [
    `${XML}<workbook xmlns="${PRINCIPAL}" xmlns:r="${RELACOES}"><sheets>`,
    ...numeradas.map(({ folha, n }) => `<sheet name="${escapar(folha.aba)}" sheetId="${n}" r:id="rId${n}"/>`),
    `</sheets></workbook>`,
  ]);
  await zip.arquivo("xl/_rels/workbook.xml.rels", [
    `${XML}<Relationships xmlns="${PACOTE}/relationships">`,
    ...numeradas.map(({ n }) => `<Relationship Id="rId${n}" Type="${RELACOES}/worksheet" Target="worksheets/sheet${n}.xml"/>`),
    `<Relationship Id="rId${folhas.length + 1}" Type="${RELACOES}/styles" Target="styles.xml"/></Relationships>`,
  ]);

  let escritas = 0;
  for (const { folha, n } of numeradas) {
    await zip.arquivo(
      `xl/worksheets/sheet${n}.xml`,
      xmlDaFolha(folha, estilos, async (linhas) => {
        escritas += linhas;
        aoEscrever?.(escritas);
        await cederAVez();
        signal?.throwIfAborted();
      }),
    );
  }
  // Por último: os estilos são os que as células usaram.
  await zip.arquivo("xl/styles.xml", [estilos.xml()]);
  return zip.fechar(TIPO);
}

async function* xmlDaFolha(folha: Folha, estilos: Estilos, aoFecharBloco: (linhas: number) => Promise<void>): AsyncGenerator<string> {
  const { colunas, linhas: presas } = folha.congelar;
  yield `${XML}<worksheet xmlns="${PRINCIPAL}"><sheetViews><sheetView workbookViewId="0">` +
    `<pane xSplit="${colunas}" ySplit="${presas}" topLeftCell="${letras(colunas)}${presas + 1}" activePane="bottomRight" state="frozen"/>` +
    `</sheetView></sheetViews><cols>` +
    folha.larguras.map((l, i) => `<col min="${i + 1}" max="${i + 1}" width="${l}" customWidth="1"/>`).join("") +
    `</cols><sheetData>`;

  const nomes = folha.larguras.map((_, i) => letras(i));
  let bloco = "";
  let noBloco = 0;
  let r = 0;
  for (const linha of folha.linhas) {
    r++;
    bloco += `<row r="${r}">`;
    for (let c = 0; c < linha.length; c++) bloco += xmlDaCelula(linha[c]!, (nomes[c] ??= letras(c)) + r, estilos);
    bloco += "</row>";
    if (++noBloco === LINHAS_POR_BLOCO) {
      yield bloco;
      await aoFecharBloco(noBloco);
      bloco = "";
      noBloco = 0;
    }
  }
  yield `${bloco}</sheetData></worksheet>`;
  if (noBloco > 0) await aoFecharBloco(noBloco);
}

function xmlDaCelula(celula: CelulaSimples, onde: string, estilos: Estilos): string {
  const { v, s } = celula;
  const vazia = v === null || (typeof v === "number" && !Number.isFinite(v));
  // Vazia com estilo também é escrita: é a borda do rodapé onde não há número.
  if (vazia && s === undefined) return "";
  const estilo = estilos.numero(celula);
  const abre = `<c r="${onde}"${estilo === 0 ? "" : ` s="${estilo}"`}`;
  if (vazia) return `${abre}/>`;
  return typeof v === "number"
    ? `${abre}><v>${v}</v></c>`
    : `${abre} t="inlineStr"><is><t xml:space="preserve">${escapar(v!)}</t></is></c>`;
}

/** Os estilos que as células usaram: cada par de formato e aparência ganha um número, e o arquivo de estilos os lista. */
class Estilos {
  private readonly numeros = new Map<string, number>([["", 0]]);
  private readonly formatos = lista([]);
  private readonly fontes = lista([`<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>`]);
  private readonly bordas = lista([`<border><left/><right/><top/><bottom/><diagonal/></border>`]);
  private readonly combinacoes = [`<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>`];

  numero({ z, s }: CelulaSimples): number {
    const chave = s === undefined ? (z ?? "") : JSON.stringify([z, s]);
    let numero = this.numeros.get(chave);
    if (numero === undefined) {
      numero = this.combinacoes.push(this.combinacao(z, s)) - 1;
      this.numeros.set(chave, numero);
    }
    return numero;
  }

  xml(): string {
    // Os números de 0 a 163 são dos formatos do próprio Excel.
    const formatos = this.formatos.itens.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${escapar(f)}"/>`);
    return (
      `${XML}<styleSheet xmlns="${PRINCIPAL}">` +
      (formatos.length > 0 ? `<numFmts count="${formatos.length}">${formatos.join("")}</numFmts>` : "") +
      `<fonts count="${this.fontes.itens.length}">${this.fontes.itens.join("")}</fonts>` +
      `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
      `<borders count="${this.bordas.itens.length}">${this.bordas.itens.join("")}</borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="${this.combinacoes.length}">${this.combinacoes.join("")}</cellXfs>` +
      `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
    );
  }

  private combinacao(z: string | undefined, s: EstiloSimples | undefined): string {
    const formato = z === undefined ? 0 : 164 + this.formatos.de(z);
    const fonte = s
      ? this.fontes.de(`<font>${s.negrito ? "<b/>" : ""}<sz val="${s.tamanho ?? 10}"/><name val="Calibri"/><family val="2"/></font>`)
      : 0;
    const lado = (nome: string, b: { peso: "fina" | "grossa"; cor: string } | undefined) =>
      b ? `<${nome} style="${b.peso === "grossa" ? "medium" : "thin"}"><color rgb="FF${b.cor.slice(1).toUpperCase()}"/></${nome}>` : `<${nome}/>`;
    const borda = s?.borda
      ? this.bordas.de(
          `<border>${lado("left", s.borda.esquerda)}${lado("right", s.borda.direita)}${lado("top", s.borda.cima)}${lado("bottom", s.borda.baixo)}<diagonal/></border>`,
        )
      : 0;
    const horizontal = s?.alinhar && { esquerda: "left", centro: "center", direita: "right" }[s.alinhar];
    const usa = `${formato ? ' applyNumberFormat="1"' : ""}${fonte ? ' applyFont="1"' : ""}${borda ? ' applyBorder="1"' : ""}`;
    const xf = `<xf numFmtId="${formato}" fontId="${fonte}" fillId="0" borderId="${borda}" xfId="0"${usa}`;
    return horizontal ? `${xf} applyAlignment="1"><alignment horizontal="${horizontal}" vertical="center"/></xf>` : `${xf}/>`;
  }
}

/** Uma lista sem repetição: `de` devolve a posição do item, e o põe no fim se for novo. */
function lista(itens: string[]) {
  return {
    itens,
    de(item: string): number {
      const i = itens.indexOf(item);
      return i >= 0 ? i : itens.push(item) - 1;
    },
  };
}

/** A coluna, a partir de 0, como o Excel a chama: A, B, …, Z, AA. */
function letras(indice: number): string {
  let nome = "";
  for (let i = indice + 1; i > 0; i = Math.floor((i - 1) / 26)) nome = String.fromCharCode(65 + ((i - 1) % 26)) + nome;
  return nome;
}

const ENTIDADES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** O texto como o XML o aceita. O caractere que ele proíbe sai: com um deles o Excel diz que o arquivo está corrompido. */
function escapar(texto: string): string {
  return texto.replace(/[&<>"]/g, (c) => ENTIDADES[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");
}

/**
 * Deixa o navegador pintar e atender cliques entre dois blocos. Um canal, e não o `setTimeout`: numa aba em segundo plano o navegador
 * atende os temporizadores uma vez por segundo, e a planilha levaria minutos.
 */
function cederAVez(): Promise<void> {
  return new Promise((resolver) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolver();
    };
    port2.postMessage(null);
  });
}
```

- [ ] **Passo 4: a planilha da Rentabilidade e o botão.**

**Modificar** `client-new-kpi/lib/rentabilidade/exportar.ts`:

```diff
@@ -1,4 +1,5 @@
-import { baixar, gerarPlanilha as escreverXlsx, type Celula, type Estilo, type Planilha } from "@/lib/excel";
+import { baixar } from "@/lib/excel";
+import { escreverPlanilha, type CelulaSimples, type EstiloSimples, type Folha } from "@/lib/planilha";
 import { formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
 import { resolverOrdem, type Ordem } from "@/lib/rentabilidade/ordenacao";
 import {
@@ -25,8 +26,8 @@ import type {
  * A exportação `.xlsx` da Rentabilidade (ESPECIFICACAO §6.5): o que está NA TELA — o resultado
  * exibido, na ordem em que a grade está, com o Rank —, o rodapé na última linha e um cabeçalho
  * que descreve o pedido que produziu aquele resultado (o `filtroAplicado`, não o que a barra de
- * filtros tem agora). O mecanismo (ExcelJS, largura, congelamento, download) é o `lib/excel.ts`
- * da DRE.
+ * filtros tem agora). Quem grava é o `lib/planilha.ts`, aos poucos; o que passa do limite do Excel
+ * continua em outras abas.
  *
  * Na comparação de períodos saem as métricas marcadas, cada uma com as três colunas da grade e **um
  * andar só de títulos** ("Receita Líq. nov/2026"): título mesclado atrapalha filtro e tabela dinâmica.
@@ -44,6 +45,18 @@ export interface ContextoDaExportacao {
   metricas?: readonly string[] | null;
 }
 
+/** Quantas linhas o Excel aceita numa aba. */
+const LINHAS_POR_ABA = 1_048_576;
+
+/** Acima disto a planilha demora e o arquivo tem dezenas de MB: a tela avisa. */
+const PLANILHA_GRANDE = 100_000;
+
+/** O aviso ao lado do progresso; `null` quando a planilha não é grande. */
+export function avisoDePlanilhaGrande(linhas: number): string | null {
+  if (linhas <= PLANILHA_GRANDE) return null;
+  return `São ${linhas.toLocaleString("pt-BR")} linhas: pode demorar, e o arquivo será grande.`;
+}
+
 const DOIS = (n: number) => String(n).padStart(2, "0");
 
 /** O número do Excel com as casas da coluna e o negativo entre parênteses, como na grade. */
@@ -60,7 +73,7 @@ const FORMATO_DA_VARIACAO = "+#,##0.0;-#,##0.0;0.0";
  * numérico sai sem separador de milhar, o decimal (%ICMS) no formato geral, e data e nome como o
  * texto que a grade mostra.
  */
-function celula(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): Celula {
+function celula(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): CelulaSimples {
   if (valor === null || valor === "") return { v: null };
   // A variação que não existe ("—" na tela) vai vazia: um traço viraria texto numa coluna de números.
   if (coluna.tipo === "variacao") return { v: Number(valor), z: FORMATO_DA_VARIACAO };
@@ -147,23 +160,27 @@ function cabecalho(
 }
 
 const DIVISORIA = { peso: "fina", cor: "#808080" } as const;
-const TITULO: Estilo = { negrito: true, tamanho: 11, alinhar: "centro", borda: { baixo: DIVISORIA } };
-const RODAPE: Estilo = { negrito: true, tamanho: 11, borda: { cima: DIVISORIA } };
+const TITULO: EstiloSimples = { negrito: true, tamanho: 11, alinhar: "centro", borda: { baixo: DIVISORIA } };
+const RODAPE: EstiloSimples = { negrito: true, tamanho: 11, borda: { cima: DIVISORIA } };
 
 /** Até quantos caracteres de largura as colunas congeladas podem somar, para sobrar tela. */
 const LARGURA_CONGELADA = 90;
 
 /**
- * A planilha do resultado, em memória. `colunasVisiveis` são as chaves das colunas à vista: num
+ * A planilha do resultado, aba por aba, com as linhas montadas só quando o gravador as pede. `colunasVisiveis` são as chaves das colunas à vista: num
  * período só, todas (a tela não esconde nenhuma); na comparação, as métricas marcadas, com os
  * agrupamentos sempre. A ordem delas é a do resultado, como na grade.
+ *
+ * Passando de `linhasPorAba`, o resto continua em outras, com os títulos repetidos e o Rank em sequência; o total fica no fim da
+ * última.
  */
-export async function gerarPlanilha(
+export function folhasDaRentabilidade(
   resultado: ResultadoRentabilidade,
   colunasVisiveis: readonly string[] | null,
   emitidoEm: Date,
   contexto: ContextoDaExportacao,
-): Promise<ArrayBuffer> {
+  linhasPorAba = LINHAS_POR_ABA,
+): Folha[] {
   const tabela = tabelaDaGrade(resultado, colunasVisiveis);
   // Na comparação a tabela já saiu só com as marcadas.
   const visiveis = tabela.grupos === null && colunasVisiveis ? new Set(colunasVisiveis) : null;
@@ -172,17 +189,17 @@ export async function gerarPlanilha(
   );
 
   const { emExibicao } = contexto;
-  const titulos: Celula[] = [{ v: "Rank", s: TITULO }, ...colunas.map(({ coluna }) => ({ v: coluna.rotulo, s: TITULO }))];
-  const corpo = Array.from(emExibicao, (linha, posicao): Celula[] => [
+  const titulos: CelulaSimples[] = [{ v: "Rank", s: TITULO }, ...colunas.map(({ coluna }) => ({ v: coluna.rotulo, s: TITULO }))];
+  const linhaDoRank = (posicao: number): CelulaSimples[] => [
     { v: posicao + 1, z: "0" },
-    ...colunas.map(({ coluna, indice }) => celula(tabela.linhas.colunas[indice]!.valor(linha), coluna)),
-  ]);
-  const rodape: Celula[] = [
+    ...colunas.map(({ coluna, indice }) => celula(tabela.linhas.colunas[indice]!.valor(emExibicao[posicao]!), coluna)),
+  ];
+  const rodape: CelulaSimples[] = [
     { v: "Total", s: RODAPE },
     ...colunas.map(({ coluna, indice }) => ({ ...celula(tabela.rodape[indice] ?? null, coluna), s: RODAPE })),
   ];
-  const topo: Celula[][] = [
-    ...cabecalho(resultado, tabela, contexto, emitidoEm).map((v, i): Celula[] => [
+  const topo: CelulaSimples[][] = [
+    ...cabecalho(resultado, tabela, contexto, emitidoEm).map((v, i): CelulaSimples[] => [
       { v, ...(i === 0 ? { s: { negrito: true, tamanho: 14 } } : {}) },
     ]),
     [],
@@ -192,7 +209,7 @@ export async function gerarPlanilha(
   // Excel, que mede em dígitos da fonte padrão e corta o negrito do rodapé sem ela.
   const larguras = [
     Math.max("Total".length, String(emExibicao.length).length) + 2,
-    // Piso de 10: o ExcelJS toma a largura 9 por "padrão" e não a grava.
+    // Piso de 10: abaixo disso a seta do filtro do Excel cobre o título.
     ...colunas.map(({ coluna, indice }) => {
       const texto = larguraEmCaracteres(tabela.linhas, indice, coluna, tabela.rodape[indice] ?? null);
       return Math.max(10, coluna.rotulo.length + 3, texto + 3);
@@ -208,13 +225,49 @@ export async function gerarPlanilha(
     presas++;
   }
 
-  const planilha: Planilha = {
-    aba: "Rentabilidade",
-    matriz: [...topo, titulos, ...corpo, rodape],
-    larguras,
-    congelar: { colunas: presas, linhas: topo.length + 1 },
-  };
-  return (await escreverXlsx([planilha])).arrayBuffer();
+  // O total é a última linha da fila, depois das em exibição.
+  const quantas = emExibicao.length + 1;
+  function* linhasDaAba(acima: CelulaSimples[][], inicio: number, fim: number) {
+    yield* acima;
+    for (let i = inicio; i < fim; i++) yield i < emExibicao.length ? linhaDoRank(i) : rodape;
+  }
+
+  const folhas: Folha[] = [];
+  for (let inicio = 0; inicio < quantas; ) {
+    const acima = folhas.length === 0 ? [...topo, titulos] : [titulos];
+    const fim = Math.min(quantas, inicio + linhasPorAba - acima.length);
+    folhas.push({
+      aba: folhas.length === 0 ? "Rentabilidade" : `Rentabilidade ${folhas.length + 1}`,
+      larguras,
+      congelar: { colunas: presas, linhas: acima.length },
+      linhas: linhasDaAba(acima, inicio, fim),
+    });
+    inicio = fim;
+  }
+  return folhas;
+}
+
+/** Como a tela acompanha e interrompe a geração. */
+export interface AndamentoDaPlanilha {
+  signal?: AbortSignal;
+  /** Quanto da planilha já foi escrito, de 0 a 1. */
+  aoAvancar?: (parte: number) => void;
+}
+
+/** A planilha do resultado, em memória. Os quatro primeiros são os de `folhasDaRentabilidade`. */
+export function gerarPlanilha(
+  resultado: ResultadoRentabilidade,
+  colunasVisiveis: readonly string[] | null,
+  emitidoEm: Date,
+  contexto: ContextoDaExportacao,
+  { signal, aoAvancar }: AndamentoDaPlanilha = {},
+): Promise<Blob> {
+  const quantas = contexto.emExibicao.length + 1;
+  return escreverPlanilha(folhasDaRentabilidade(resultado, colunasVisiveis, emitidoEm, contexto), {
+    signal,
+    // As linhas de cima (o cabeçalho e os títulos) também contam: no fim passariam de 1.
+    aoEscrever: (linhas) => aoAvancar?.(Math.min(1, linhas / quantas)),
+  });
 }
 
 /**
@@ -228,16 +281,12 @@ export function nomeDoArquivo(resultado: ResultadoRentabilidade): string {
   return `rentabilidade_${agrupamentos.join("-")}_${dia(inicio)}-${dia(fim)}${outro}.xlsx`;
 }
 
-/** Gera o arquivo do que está na tela e o baixa. */
+/** Gera o arquivo do que está na tela e o baixa. Cancelado pelo `signal`, rejeita sem baixar nada. */
 export async function exportarRentabilidade(
   resultado: ResultadoRentabilidade,
   contexto: ContextoDaExportacao,
-  emitidoEm: Date = new Date(),
+  andamento: AndamentoDaPlanilha,
 ): Promise<void> {
   const visiveis = resultado.comparacao ? (contexto.metricas ?? null) : null;
-  const bytes = await gerarPlanilha(resultado, visiveis, emitidoEm, contexto);
-  baixar(
-    new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
-    nomeDoArquivo(resultado),
-  );
+  baixar(await gerarPlanilha(resultado, visiveis, new Date(), contexto, andamento), nomeDoArquivo(resultado));
 }
```

**Criar** `client-new-kpi/app/rentabilidade/BotaoExportar.tsx`:

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { IconeExportar } from "@/components/dre-gerencial/MenuExportar";
import { cn } from "@/lib/cn";
import { avisoDePlanilhaGrande, exportarRentabilidade, type ContextoDaExportacao } from "@/lib/rentabilidade/exportar";
import type { ResultadoRentabilidade } from "@/types/rentabilidade";

/** Antes disso o progresso não aparece: numa planilha pequena ele só piscaria. */
const ESPERA_DO_PROGRESSO_MS = 400;

/**
 * Resolve depois de o navegador pintar o que está pendente. O temporizador cobre a aba em segundo
 * plano, onde o `requestAnimationFrame` não roda.
 */
function proximaPintura(): Promise<void> {
  return new Promise((resolver) => {
    requestAnimationFrame(() => setTimeout(resolver, 0));
    setTimeout(resolver, 100);
  });
}

/**
 * O Exportar da barra, no desenho do da DRE, mas direto: aqui só há o Excel (a grade virtual não
 * se imprime), e um menu de um item só seria um clique a mais. Exporta o que está na tela — o
 * resultado exibido, na ordem da grade —, por isso fica desabilitado enquanto apura (a grade é a
 * anterior) e sem linhas. A falha ao gerar fica escrita ao lado, como na DRE.
 *
 * A planilha demorada troca o botão pelo progresso, com o Cancelar; a grande de verdade avisa o que
 * esperar.
 *
 * `aria-disabled`, e não `disabled`, como no Limpar: ele se desabilita logo após o clique, e um
 * botão `disabled` jogaria o foco para o `<body>`. Assim o foco fica, e o `title` diz o porquê.
 */
export function BotaoExportar({
  resultado,
  contexto,
  apurando,
}: {
  resultado: ResultadoRentabilidade;
  contexto: ContextoDaExportacao;
  apurando: boolean;
}) {
  const [gerando, setGerando] = useState(false);
  /** Quanto já foi escrito, em %; `null` enquanto ainda não vale a pena mostrar. */
  const [progresso, setProgresso] = useState<number | null>(null);
  /** A geração em curso, lida na hora: dois cliques antes do redesenho ainda veriam `gerando` falso. */
  const emCurso = useRef<AbortController | null>(null);
  /** O aviso da planilha em curso: a grade pode mudar no meio, e a planilha não. */
  const [aviso, setAviso] = useState<string | null>(null);
  /** A falha, presa ao resultado em que aconteceu: com outro resultado ela não vale mais. */
  const [falha, setFalha] = useState<{ de: ResultadoRentabilidade; mensagem: string } | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const semLinhas = contexto.emExibicao.length === 0;
  const desabilitado = apurando || gerando || semLinhas;

  // O progresso toma o lugar do botão e o devolve no fim: quem estava num deles continua no outro.
  const comProgresso = progresso !== null;
  const jaTeveProgresso = useRef(false);
  useEffect(() => {
    jaTeveProgresso.current ||= comProgresso;
    const ativo = document.activeElement;
    if (jaTeveProgresso.current && (ativo === null || ativo === document.body)) botao.current?.focus({ preventScroll: true });
  }, [comProgresso]);

  const exportar = async () => {
    if (emCurso.current) return;
    const controle = new AbortController();
    emCurso.current = controle;
    setGerando(true);
    setAviso(avisoDePlanilhaGrande(contexto.emExibicao.length));
    setFalha(null);
    const inicio = performance.now();
    try {
      // O "Gerando…" tem de ser pintado antes: as larguras e o primeiro bloco ocupam a linha principal.
      await proximaPintura();
      await exportarRentabilidade(resultado, contexto, {
        signal: controle.signal,
        aoAvancar: (parte) => {
          if (performance.now() - inicio >= ESPERA_DO_PROGRESSO_MS) setProgresso(Math.floor(100 * parte));
        },
      });
    } catch (e) {
      if (!controle.signal.aborted) setFalha({ de: resultado, mensagem: e instanceof Error ? e.message : "erro desconhecido" });
    } finally {
      emCurso.current = null;
      setGerando(false);
      setProgresso(null);
    }
  };

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      {comProgresso ? (
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[length:var(--fs-apoio)] text-[var(--text-primary)]">
          <span role="progressbar" aria-label="Gerando a planilha" aria-valuenow={progresso} className="tabular">
            Gerando a planilha… {progresso}%
          </span>
          <button
            ref={botao}
            type="button"
            onClick={() => emCurso.current?.abort()}
            className="cursor-pointer rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-2.5 py-1.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            Cancelar
          </button>
        </div>
      ) : (
        <button
          ref={botao}
          type="button"
          onClick={desabilitado ? undefined : () => void exportar()}
          aria-disabled={desabilitado}
          aria-busy={gerando}
          title={
            apurando
              ? "Espere a apuração terminar para exportar."
              : semLinhas
                ? "Não há linhas para exportar."
                : "Baixar em Excel (.xlsx) o que está na tela, na ordem da grade"
          }
          className={cn(
            "flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5",
            "text-[length:var(--fs-apoio)] font-medium",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
            desabilitado
              ? "cursor-not-allowed text-[var(--text-muted)]"
              : "cursor-pointer text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
          )}
        >
          <IconeExportar />
          {gerando ? "Gerando…" : "Exportar"}
        </button>
      )}
      {comProgresso && aviso && <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">{aviso}</p>}
      {falha?.de === resultado && (
        <p role="alert" className="text-[length:var(--fs-apoio)] text-[var(--negative)]">
          Não foi possível exportar: {falha.mensagem}
        </p>
      )}
    </div>
  );
}
```

**Modificar** `client-new-kpi/app/rentabilidade/page.tsx`:

```diff
@@ -2,9 +2,9 @@
 
 import { useEffect, useId, useMemo, useRef, useState } from "react";
 import { AppShell } from "@/components/layout/AppShell";
-import { IconeExportar } from "@/components/dre-gerencial/MenuExportar";
 import { AvisoDeApuracao } from "@/app/rentabilidade/AvisoDeApuracao";
 import { BarraDaCarga } from "@/app/rentabilidade/BarraDaCarga";
+import { BotaoExportar } from "@/app/rentabilidade/BotaoExportar";
 import { FatosDaBarra } from "@/app/rentabilidade/FatosDaBarra";
 import { FiltrosRentabilidade, OPCOES_CARREGANDO } from "@/app/rentabilidade/FiltrosRentabilidade";
 import { GradeVirtual } from "@/app/rentabilidade/GradeVirtual";
@@ -19,7 +19,7 @@ import { cn } from "@/lib/cn";
 import { temPrevia, textoDaCarga, type Carga } from "@/lib/rentabilidade/carga";
 import { avisoDeContagem, comColunasCalculadas, contagensDoPedido } from "@/lib/rentabilidade/colunasCalculadas";
 import { fatosDoResultado } from "@/lib/rentabilidade/formato";
-import { exportarRentabilidade, type ContextoDaExportacao } from "@/lib/rentabilidade/exportar";
+import type { ContextoDaExportacao } from "@/lib/rentabilidade/exportar";
 import type { Ordem } from "@/lib/rentabilidade/ordenacao";
 import {
   avisoDoExclusivo,
@@ -560,96 +560,6 @@ function IconeCalculadas() {
   );
 }
 
-/**
- * Resolve depois de o navegador pintar o que está pendente. O temporizador cobre a aba em segundo
- * plano, onde o `requestAnimationFrame` não roda.
- */
-function proximaPintura(): Promise<void> {
-  return new Promise((resolver) => {
-    requestAnimationFrame(() => setTimeout(resolver, 0));
-    setTimeout(resolver, 100);
-  });
-}
-
-/**
- * O Exportar da barra, no desenho do da DRE, mas direto: aqui só há o Excel (a grade virtual não
- * se imprime), e um menu de um item só seria um clique a mais. Exporta o que está na tela — o
- * resultado exibido, na ordem da grade —, por isso fica desabilitado enquanto apura (a grade é a
- * anterior) e sem linhas. A falha ao gerar fica escrita ao lado, como na DRE.
- *
- * `aria-disabled`, e não `disabled`, como no Limpar: ele se desabilita logo após o clique, e um
- * botão `disabled` jogaria o foco para o `<body>`. Assim o foco fica, e o `title` diz o porquê.
- */
-function BotaoExportar({
-  resultado,
-  contexto,
-  apurando,
-}: {
-  resultado: ResultadoRentabilidade;
-  contexto: ContextoDaExportacao;
-  apurando: boolean;
-}) {
-  const [gerando, setGerando] = useState(false);
-  /** A mesma marca, lida na hora: dois cliques antes do redesenho ainda veriam `gerando` falso. */
-  const emCurso = useRef(false);
-  /** A falha, presa ao resultado em que aconteceu: com outro resultado ela não vale mais. */
-  const [falha, setFalha] = useState<{ de: ResultadoRentabilidade; mensagem: string } | null>(null);
-  const semLinhas = resultado.linhas.total === 0;
-  const desabilitado = apurando || gerando || semLinhas;
-
-  const exportar = async () => {
-    if (emCurso.current) return;
-    emCurso.current = true;
-    setGerando(true);
-    setFalha(null);
-    try {
-      // O "Gerando…" tem de ser pintado antes: ordenar e montar a planilha ocupam a linha
-      // principal, e da segunda vez em diante não há `import()` no meio para ceder a vez.
-      await proximaPintura();
-      await exportarRentabilidade(resultado, contexto);
-    } catch (e) {
-      setFalha({ de: resultado, mensagem: e instanceof Error ? e.message : "erro desconhecido" });
-    } finally {
-      emCurso.current = false;
-      setGerando(false);
-    }
-  };
-
-  return (
-    <div className="flex shrink-0 flex-col items-end gap-1">
-      <button
-        type="button"
-        onClick={desabilitado ? undefined : () => void exportar()}
-        aria-disabled={desabilitado}
-        aria-busy={gerando}
-        title={
-          apurando
-            ? "Espere a apuração terminar para exportar."
-            : semLinhas
-              ? "Não há linhas para exportar."
-              : "Baixar em Excel (.xlsx) o que está na tela, na ordem da grade"
-        }
-        className={cn(
-          "flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5",
-          "text-[length:var(--fs-apoio)] font-medium",
-          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
-          desabilitado
-            ? "cursor-not-allowed text-[var(--text-muted)]"
-            : "cursor-pointer text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
-        )}
-      >
-        <IconeExportar />
-        {gerando ? "Gerando…" : "Exportar"}
-      </button>
-      {falha?.de === resultado && (
-        <p role="alert" className="text-[length:var(--fs-apoio)] text-[var(--negative)]">
-          Não foi possível exportar: {falha.mensagem}
-        </p>
-      )}
-    </div>
-  );
-}
-
 /**
  * A confirmação do pedido pesado, num diálogo próprio (não o `confirm()` do navegador, que não
  * segue o tema nem a leitura ampliada). `Esc` e clique no fundo cancelam.
```

- [ ] **Passo 5: rodar e ver passar.** Os dois, o teste do zip da DRE (que não pode mudar), o `tsc` e o `eslint`.

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt23 rt29
```

```bash
for f in docs/rotinas/9815-dre-gerencial/validacao/dc98_*.mjs; do node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs "$f"; done
```

Esperado: `saída 0` nos dois, e o `dc98` sem falha.

- [ ] **Passo 6: conferir na tela, sem banco.** A montagem da tarefa 9: exportar 300 mil linhas, com o progresso, o aviso e o Cancelar, e a tela
  respondendo; exportar 1.500, que sai direto; e abrir no Excel um arquivo de cada.

- [ ] **Passo 7: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `feat(rentabilidade): gravar a planilha em blocos, com progresso`.

### Tarefa 11: os documentos e a conferência com o banco

**Arquivos:**
- Modificar: em `docs/rotinas/9815-rentabilidade/`: `ESPECIFICACAO.md`, `ESPECIFICACAO_COMPARATIVO.md`,
  `ESPECIFICACAO_COLUNAS_CALCULADAS.md`, `ESPECIFICACAO_MUITAS_LINHAS.md`, `TEMPO_DE_RESPOSTA.md`, `README.md`; em `docs/plataforma/`:
  `DEPLOY_DOCKER.md`, `PARALELISMO.md`, `PADROES_DE_TELA.md`; e o `CLAUDE.md`

- [ ] **Passo 1: os documentos.**

**Modificar** `docs/rotinas/9815-rentabilidade/ESPECIFICACAO.md`:

```diff
@@ -174,10 +174,7 @@ número, por duas chaves da seção `Rentabilidade` do appsettings
 
 As medições estão no [TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md).
 
-A terceira chave da seção é uma proteção, não um ganho: **`LimiteDeLinhas`** (100.000; `0` desliga;
-negativo impede a subida). Passou do limite, a leitura para, o comando é cancelado e a apuração
-termina em `falha` com o número e o que fazer: agrupar por menos campos, ou reduzir o período ou as
-filiais. Nunca sai resultado cortado.
+Não há limite de linhas: a API entrega o resultado em blocos, sem guardá-lo inteiro (§4.1). Nunca sai resultado cortado.
 
 ## 4. API
 
@@ -198,29 +195,36 @@ Como o lote da DRE (`LoteDeDetalhe`): cada pacote sai com `FlushAsync`, cabeçal
 | Pacote | Quando | Conteúdo |
 |---|---|---|
 | `inicio` | na hora | base, momento de início |
-| `aguarde` | a cada 15 s | segundos decorridos |
-| `resultado` | no fim | ver 4.2 |
-| `falha` | erro | mensagem para a tela; detalhe técnico só no log |
+| `aguarde` | depois de 15 s sem outro pacote | segundos decorridos |
+| `cabecalho` | quando o banco começa a responder | ver 4.2 |
+| `linhas` | a cada 2.000 linhas | ver 4.2 |
+| `fim` | no fim | ver 4.2 |
+| `falha` | erro, também no meio das linhas | mensagem para a tela; detalhe técnico só no log |
 
 Cancelar no front aborta o fetch; o `CancellationToken` cancela o comando no Oracle. O tempo limite
 da consulta (também quando o Oracle o devolve como ORA-01013) é `falha`, com a orientação de reduzir
-o período. A tela confere a base do `inicio` e a do `resultado` contra a da sessão, como a DRE, e
+o período. A tela confere a base do `inicio` e a do `cabecalho` contra a da sessão, como a DRE, e
 recusa a que for outra.
 
-### 4.2 `resultado`
+### 4.2 O resultado, em blocos
 
 ```jsonc
-{
-  "colunas": [{ "chave": "RECEITA_BRUTA", "rotulo": "Receita Bruta", "tipo": "valor", "casas": 2 }],
-  "linhas": [["", 6890, "WAGNER LUIZ PACHECO- DIST.CAPITAL", 5341475.53, /* … */]],
-  "rodape": [null, null, null, 38903669.88, /* … */],
+// cabecalho
+{ "colunas": [{ "chave": "RECEITA_BRUTA", "rotulo": "Receita Bruta", "tipo": "valor", "casas": 2 }],
   "percentualDespesas": 33.516,        // null sem o acesso 17
   "estoqueApuradoEm": "2026-11-30",    // null quando o estoque não entra
   "filtroAplicado": { /* o pedido normalizado, para o resumo e a exportação */ },
-  "base": { /* BaseDto */ }
-}
+  "base": { /* BaseDto */ },
+  "total": null,                       // quantas linhas virão; null enquanto a API não souber antes
+  "comparacao": null }                 // ESPECIFICACAO_COMPARATIVO §4.3
+// linhas
+{ "linhas": [["", 6890, "WAGNER LUIZ PACHECO- DIST.CAPITAL", 5341475.53, /* … */]], "comparado": null }
+// fim
+{ "quantidade": 7289, "rodape": [null, null, null, 38903669.88, /* … */], "rodapeDoComparado": null }
 ```
 
+- A tela confere a `quantidade`: se vieram menos linhas, ou se o fluxo acaba sem o `fim`, é erro, e nenhum número aparece.
+
 - `linhas` são **arrays alinhados às `colunas`**, não objetos: com milhares de linhas, repetir
   os nomes dos campos dobra o tráfego.
 - Só as colunas permitidas vêm, já na ordem fixa.
@@ -357,7 +361,8 @@ primeira versão (tarefa 20).
 ### 6.2 Durante a apuração
 
 Aviso no desenho da espera da DRE (cartão centralizado: pontos, relógio, barra indeterminada e
-explicação), com **Cancelar**. A grade anterior fica esmaecida, com o aviso centralizado sobre ela, até a nova chegar; se
+explicação), com **Cancelar**. Quando as linhas começam a chegar, as 2.000 primeiras aparecem na grade, com a contagem e o
+Cancelar numa barra em cima dela ([ESPECIFICACAO_MUITAS_LINHAS.md](ESPECIFICACAO_MUITAS_LINHAS.md) §4.4). A grade anterior fica esmaecida, com o aviso centralizado sobre ela, até a nova chegar; se
 a apuração falhar, ela continua utilizável. Com a grade em tela cheia, o aviso fica por cima dela, com
 o Cancelar à mão.
 
@@ -365,7 +370,8 @@ o Cancelar à mão.
 
 - Ocupa a tela; cabeçalho e rodapé fixos; colunas de agrupamento presas na rolagem horizontal.
 - **Desenha só as linhas visíveis** (linhas de altura fixa), escrito no projeto, **sem
-  biblioteca nova**.
+  biblioteca nova**. Acima de 15 milhões de px de altura (umas 566 mil linhas, ou 380 mil na leitura ampliada) a rolagem é proporcional, porque o
+  navegador não aceita uma tabela muito mais alta.
 - Números com `tabular-nums`, negativos entre parênteses, as casas decimais da grade Delphi.
 - Rodapé com largura que caiba o total (a 9815 corta: R58, `5.113.796,59` no lugar de
   15.113.796,59).
@@ -380,7 +386,8 @@ agora: mudá-lo redesenha o gráfico, sem nova apuração.
 
 ### 6.5 Exportação
 
-ExcelJS (aprovado em 16/10/2026): o resultado exibido, com o Rank e as colunas no formato da tela,
+Gravador próprio, em blocos (`lib/planilha.ts`), com o progresso, o Cancelar e a continuação em outras abas acima do limite do Excel
+([ESPECIFICACAO_MUITAS_LINHAS.md](ESPECIFICACAO_MUITAS_LINHAS.md) §4.7): o resultado exibido, com o Rank e as colunas no formato da tela,
 **as linhas na ordem da tela** (a que o cabeçalho clicado deixou) e o rodapé na última linha. O
 cabeçalho descreve o pedido que produziu aquele resultado: base, filiais, período, tipo de análise (e o aviso da Venda sem CBS e IBS, §6.1),
 agrupamentos, filtros (e o aviso do Exclusivo sem fornecedor cadastrado, §6.1), **Opções** (só as que diferem do padrão, pela regra do balão da §6.1; sem
@@ -407,6 +414,6 @@ apoio são escritas e entregues a ele.
 | Risco | Mitigação |
 |---|---|
 | A base muda entre a exportação da 9815 e a chamada da web (produção viva) | comparar meses fechados (novembro/2026); registrar a hora das duas |
-| Agrupamento por NF ou pedido em período longo gera centenas de milhares de linhas | aviso antes de apurar (6.1) e limite de linhas com mensagem (3.7) |
+| Agrupamento por NF ou pedido em período longo gera centenas de milhares de linhas | aviso antes de apurar (6.1) e resultado em blocos, da API à planilha (4.1, 6.2 e 6.5) |
 | Golden test frágil a espaços e quebras | normalização única, testada; o `diff` mostra a primeira linha diferente |
 | Consulta de minutos atrás de proxy | batimento de 15 s (4.1), já provado no lote da DRE |
```

**Modificar** `docs/rotinas/9815-rentabilidade/ESPECIFICACAO_COMPARATIVO.md`:

```diff
@@ -44,7 +44,7 @@ A consulta da linear roda **duas vezes, uma por período**, e a API junta as lin
 | Alternativa | Por que não |
 |---|---|
 | Uma consulta com os dois períodos, como a 9815 (`(DATA BETWEEN …) OR (DATA BETWEEN …)`, com `REF`) | mexe no SQL já provado contra o monitor, e uma venda só pode cair num período: datas em comum (o ano inteiro contra um mês dele) sairiam erradas |
-| O navegador pede duas apurações e junta | a junção e os limites ficariam na tela, e uma troca de acesso entre as duas daria períodos com regras diferentes |
+| O navegador pede duas apurações e junta | a junção ficaria na tela, e uma troca de acesso entre as duas daria períodos com regras diferentes |
 
 Os acessos, o Exclusivo e o "hoje" são lidos **uma vez** e valem para os dois períodos.
 
@@ -70,20 +70,21 @@ não precisa de regra: ele não existe no catálogo da web.
 
 ### 4.3 O resultado
 
-O `resultado` da linear, com um campo a mais:
+Os pacotes da linear ([ESPECIFICACAO.md](ESPECIFICACAO.md) §4.2), cada um com o lado do comparado (`null` na apuração normal):
 
 ```jsonc
-{ "colunas": [ /* agrupamentos e métricas, como hoje */ ],
-  "linhas":  [ /* agrupamentos e métricas do período PRINCIPAL */ ],
-  "rodape":  [ /* do período principal */ ],
-  "percentualDespesas": 33.516, "estoqueApuradoEm": null,
-  "comparacao": {                       // null na apuração normal
-    "linhas": [ /* só as métricas, na ordem de "colunas"; linha i = linha i de cima */ ],
-    "rodape": [ /* só as métricas */ ],
-    "percentualDespesas": 31.2, "estoqueApuradoEm": null },
-  "filtroAplicado": { /* com a "comparacao" */ }, "base": { } }
+// cabecalho: "colunas" são as de hoje, e "filtroAplicado" traz a "comparacao" do pedido
+{ /* … */ "comparacao": { "percentualDespesas": 31.2, "estoqueApuradoEm": null } }
+// linhas
+{ "linhas":    [ /* agrupamentos e métricas do período PRINCIPAL */ ],
+  "comparado": [ /* só as métricas, na ordem de "colunas"; linha i = linha i de cima */ ] }
+// fim
+{ "quantidade": 288, "rodape": [ /* do período principal */ ], "rodapeDoComparado": [ /* só as métricas */ ] }
 ```
 
+A API lê o período comparado inteiro e o guarda compacto; depois lê o principal e entrega cada linha já com o par dela. As que só existem no
+comparado vão no fim.
+
 - **A chave da junção é o conjunto das colunas de agrupamento**, código e nome, comparadas como a
   consulta as devolveu, sem aparar espaços; nulo é igual a nulo. O `GROUP BY` garante que ela não se
   repete dentro de um período. Se um dia se repetir, a apuração termina em `falha`, com o detalhe no
@@ -96,7 +97,6 @@ O `resultado` da linear, com um campo a mais:
   ordem da consulta dele.
 - `%Despesas`, %LB−%DE, %P. RL e o estoque são os **de cada período**. O estoque é a posição no fim
   de cada um.
-- O `LimiteDeLinhas` vale para cada consulta, como hoje, e para o total depois da junção.
 
 A variação não vem da API: a tela a calcula numa função só (§5.3), usada pela grade, pela ordenação e
 pelo Excel. É como a DRE faz, e evita aumentar em metade o tráfego de números.
@@ -108,7 +108,7 @@ Chave nova na seção `Rentabilidade`: **`PeriodosEmParalelo`** (no Docker,
 
 - **Ligada:** as duas consultas rodam juntas. Com o %Desp também em paralelo são até **quatro
   conexões por apuração**, de um pool de 20 por processo. A que falhar cancela a outra.
-- **Desligada:** o período principal e depois o comparado.
+- **Desligada:** o período comparado e depois o principal, que já sai com os pares.
 - O hint de paralelismo é decidido por período, pela regra de hoje (três meses ou mais).
 
 **Nasce desligada.** Só se liga depois de medida: a carga no banco dobra, e o ganho é suposição. O
@@ -233,7 +233,7 @@ Uma entrada nova no [DIVERGENCIAS.md](DIVERGENCIAS.md), escrita junto com o cód
 
 | Script | Prova |
 |---|---|
-| `rt25` (.cs) | as recusas do pedido; o SQL de cada período **idêntico** ao da linear dele; a junção: chave com espaço no fim, nulo, linha de um lado só, chave repetida; o rodapé antes dos zeros; o limite depois da junção; uma consulta que falha cancela a outra; sem `comparacao`, o resultado é o de hoje |
+| `rt25` (.cs) | as recusas do pedido; o SQL de cada período **idêntico** ao da linear dele; a junção: chave com espaço no fim, nulo, linha de um lado só, chave repetida; o rodapé antes dos zeros; uma consulta que falha cancela a outra; sem `comparacao`, o resultado é o de hoje |
 | `rt26` (.mjs) | os atalhos e o acompanhamento do segundo período (com os casos do Dashboard), o aviso de durações, a variação (zero, negativo, percentual) e a escolha de colunas |
 | `rt19` a `rt23` | os que já existem, com os casos do comparativo no pedido, no resumo, na grade, no gráfico e na planilha |
 
```

**Modificar** `docs/rotinas/9815-rentabilidade/ESPECIFICACAO_COLUNAS_CALCULADAS.md`:

```diff
@@ -175,6 +175,8 @@ cada subtração para no 15º algarismo da maior parcela, o último em que o nav
 Uma função só monta as colunas calculadas a partir do resultado, antes da grade, da ordenação, do
 comparativo e do Excel, que não mudam.
 
+Enquanto as linhas chegam, as primeiras já mostram as colunas calculadas. Criar e mudar contas espera o fim da carga.
+
 | Situação | O que aparece |
 |---|---|
 | divisão por zero | "—" na tela e célula vazia no Excel |
```

**Modificar** `docs/rotinas/9815-rentabilidade/ESPECIFICACAO_MUITAS_LINHAS.md`:

```diff
@@ -1,6 +1,6 @@
 # 9815 — Rentabilidade · Especificação dos resultados com muitas linhas e da consulta em partes
 
-> **Estado:** aprovada pelo Gabriel em 29/12/2026. Nada foi implementado.
+> **Estado:** aprovada pelo Gabriel em 29/12/2026. A primeira entrega (§4) está implementada; a segunda (§5), não.
 > Completa a [ESPECIFICACAO.md](ESPECIFICACAO.md) (a apuração linear), a
 > [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md) e a
 > [ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md): o que não está dito aqui segue o que
```

**Modificar** `docs/rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md`:

```diff
@@ -15,7 +15,7 @@ O tempo que cada cenário leva na rotina Delphi e na web, lado a lado: a medida
 | **9815 · principal** | o `Elapsed time` da consulta principal (`select '' as Rank …`) no monitor de SQL da rotina |
 | **9815 · %Desp** | o `Elapsed time` da consulta do percentual de despesas (`SELECT decode(Sum(NVL(VLVENDA,0) …`), que a 9815 roda **antes**, em série |
 | **9815 · total** | principal + %Desp: o que o usuário esperou na tela, fora o desenho da grade |
-| **Web fiel** | `validacao/tempos/fiel.tsv`: do envio do POST ao pacote `resultado`, com a consulta fiel à 9815 (tarefa 14). Em branco até a rodada ser feita |
+| **Web fiel** | `validacao/tempos/fiel.tsv`: do envio do POST ao fim da resposta, com a consulta fiel à 9815 (tarefa 14). Em branco até a rodada ser feita |
 | **Web final** | `validacao/tempos/final.tsv`, a mesma medida com a configuração final (`rt14 --rotulo final`, tarefa 18). Em branco até a rodada ser feita. **Ela não exercita o hint:** com o limiar em 3, só o R58 tem três meses, e o login do Gabriel o recusa (403, filial 24); a coluna mede o efeito do %Desp em paralelo, mais o ruído, e a prova do hint em três meses é a rt16c |
 | **Ganho (s) · Ganho (%)** | Web fiel − Web final, em segundos e em % da Web fiel. Negativo é mais lento. Em branco se faltar um dos dois |
 
```

**Modificar** `docs/rotinas/9815-rentabilidade/README.md`:

```diff
@@ -37,5 +37,5 @@ defeito, salvo divergência aprovada.
 | Implementação da fatia 1 | ✅ API e tela. Rodada final na Época em 23/12/2026: 41 cenários batem e 10 divergem, os já conhecidos ([TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md) §4). No Minas Rural os quatro cenários batem (R59 a R62). Falta reexportar R28, R29 e R40c |
 | Comparativo de períodos | implementado na API e na tela, pelo [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md). **Conferido com o banco em 29/12/2026**, na Época, pelo [rt27](validacao/rt27_comparativo_contra_linear_e_9815.mjs): novembro × outubro por RCA e por Produto, cada período igual à linear dele; e, contra a 9815, os dois meses do R51 e o 3º trimestre do R53. **Falta** o [rt24](validacao/rt24_sequencia_ou_junto.mjs), que decide se os dois períodos rodam juntos: hoje a comparação leva [de 3 a 4 minutos](TEMPO_DE_RESPOSTA.md#a-comparação-de-dois-períodos-29122026) |
 | CBS e IBS | descontados da Receita Líquida e do Lucro Bruto, ao lado do ST, e **ligados nas duas bases** (`Bases:<Id>:Regras:DescontaCbsIbs`), a pedido do Gabriel em 28/12/2026 ([DIVERGENCIAS nº 10](DIVERGENCIAS.md#10-cbs-e-ibs-descontados-da-receita-líquida)). **Conferidos com o banco no mesmo dia** pelo [rt33](validacao/rt33_cbs_e_ibs_contra_9815.mjs): sem os dois, os 275 RCAs do R01 são os da 9815. No Minas Rural o rt33 também bateu, em 29/12/2026 (R59, 19 RCAs), e a regra foi ligada lá no mesmo dia. Na análise por Venda saem zerados, com aviso, porque os pedidos não os têm |
-| Resultados com muitas linhas | [especificação](ESPECIFICACAO_MUITAS_LINHAS.md) aprovada em 29/12/2026. São duas entregas: primeiro o fim do limite de linhas, depois a consulta em partes. Entre as duas entra o filtro pelo título da coluna, que é uma feature à parte. Medida, a consulta dividida em partes, com os itens lidos pela data, deu os mesmos valores: um mês a frio em 14,8 s, contra 122,8 s; um filtro por produto em 12,5 s, contra 98,0 s; e 478.886 linhas entregues pelo banco em 12,8 s ([rt34](validacao/rt34_consulta_em_partes.sql), [rt35](validacao/rt35_item_pela_data.sql) e [rt36](validacao/rt36_quando_ler_pela_data.sql), 29/12/2026, em [TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md)). O plano da primeira entrega é o [PLANO_MUITAS_LINHAS.md](PLANO_MUITAS_LINHAS.md). Nada foi implementado: até lá vale o limite de 100.000 linhas |
+| Resultados com muitas linhas | [especificação](ESPECIFICACAO_MUITAS_LINHAS.md) aprovada em 29/12/2026. São duas entregas: primeiro o fim do limite de linhas, depois a consulta em partes. Entre as duas entra o filtro pelo título da coluna, que é uma feature à parte. Medida, a consulta dividida em partes, com os itens lidos pela data, deu os mesmos valores: um mês a frio em 14,8 s, contra 122,8 s; um filtro por produto em 12,5 s, contra 98,0 s; e 478.886 linhas entregues pelo banco em 12,8 s ([rt34](validacao/rt34_consulta_em_partes.sql), [rt35](validacao/rt35_item_pela_data.sql) e [rt36](validacao/rt36_quando_ler_pela_data.sql), 29/12/2026, em [TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md)). **A primeira entrega está implementada** na API e na tela, pelo [PLANO_MUITAS_LINHAS.md](PLANO_MUITAS_LINHAS.md): o limite de linhas não existe mais. **Falta conferir com o banco**: o rt14 e o rt27 de novo, o caso que batia no limite e um arquivo aberto no Excel |
 | Colunas calculadas | [especificação](ESPECIFICACAO_COLUNAS_CALCULADAS.md) aprovada em 28/12/2026; implementadas na API e na tela, pelo [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), e **desligadas nas duas bases** (`Bases:<Id>:ColunasCalculadas`). **Conferidas com o banco em 28/12/2026**, na Época: os números ([rt30](validacao/rt30_contagem_contra_9815.mjs)), a gravação pela API ([rt31](validacao/rt31_gravar_coluna.mjs)) e as colunas criadas na web apurando na 9815, com Clientes e Mix iguais nos 275 RCAs ([R63](MEDICOES.md#r63--as-colunas-calculadas-criadas-na-web-lidas-pela-9815)). **Falta** repetir a medida de tempo das contagens, que [não ficou conclusiva](TEMPO_DE_RESPOSTA.md#as-contagens-das-colunas-calculadas-28122026) |
```

**Modificar** `docs/plataforma/DEPLOY_DOCKER.md`:

```diff
@@ -54,10 +54,6 @@ Opcionais, com padrão já definido — só mexa se precisar:
   da Rentabilidade usa o paralelismo do Oracle. `0` desliga. Ver [PARALELISMO.md](./PARALELISMO.md).
 - `RENTABILIDADE_PERIODOS_EM_PARALELO` (padrão `false`): na comparação de períodos, as consultas dos dois
   períodos rodam juntas. Só ligue depois de medir. Ver [PARALELISMO.md](./PARALELISMO.md).
-- `RENTABILIDADE_LIMITE_DE_LINHAS` (padrão `100000`): quantas linhas uma apuração da Rentabilidade
-  pode ter. Passou disso, ela para e a tela diz o que fazer (agrupar por menos campos, ou reduzir o
-  período ou as filiais); nunca sai resultado cortado. Protege a memória da API e do navegador. `0`
-  desliga; negativo impede a API de subir.
 - `COLUNAS_CALCULADAS_EPOCA` e `COLUNAS_CALCULADAS_MINAS_RURAL` (padrão `false`): mostram as colunas
   calculadas da Rentabilidade naquela base. **Ligadas, gravam na `TAB_GER_FORMULA`, a mesma tabela da
   9815**: num servidor de teste que use o banco de produção, o que se cria ou apaga na web muda na 9815
```

**Modificar** `docs/plataforma/PARALELISMO.md`:

```diff
@@ -223,12 +223,10 @@ Três chaves próprias. No `appsettings.json`, **as duas primeiras estão ligada
   %LB−%DE, que entrava no SQL como literal, passa a ser calculado na API (`LbMenosDespesas`). Se uma das consultas falha, a
   outra é cancelada. Sem o acesso 17 não há %Desp, e nada muda.
 - **`PeriodosEmParalelo`** — na comparação de períodos, as consultas dos dois períodos rodam juntas; desligada, primeiro a do
-  principal e depois a do comparado. Com o `PercentualEmParalelo`, são até quatro conexões por apuração, de um pool de 20 por
+  comparado e depois a do principal. Com o `PercentualEmParalelo`, são até quatro conexões por apuração, de um pool de 20 por
   processo. Se uma falha, as outras são canceladas. O hint é decidido por período. **Só se liga depois de medida** com o
   [rt24](../rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs), porque dobra a carga no banco durante a apuração.
 
-A mesma seção tem o `LimiteDeLinhas`, que não é de paralelismo: ver [DEPLOY_DOCKER.md](./DEPLOY_DOCKER.md).
-
 As medições estão em [TEMPO_DE_RESPOSTA.md](../rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md), "Onde vai o tempo".
 
 **Para reverter:** `false` e `0` no appsettings e reinicie a API; o SQL e a ordem das consultas voltam a ser os de antes. No
```

**Modificar** `docs/plataforma/PADROES_DE_TELA.md`:

```diff
@@ -183,6 +183,9 @@ aparece na próxima auditoria.
 
 Sem negrito: estilo de célula é recurso da versão paga do SheetJS.
 
+A planilha que pode ter centenas de milhares de linhas (a da Rentabilidade) usa o `lib/planilha.ts`, que grava em blocos, sem biblioteca, com
+progresso e Cancelar.
+
 **Gerar e baixar são funções separadas.** É o que permite validar a exportação de verdade sem
 abrir diálogo de salvar na máquina de ninguém — `URL.createObjectURL` e
 `HTMLAnchorElement.click` interceptados no navegador.
```

**Modificar** `CLAUDE.md`:

```diff
@@ -44,7 +44,7 @@ Para abrir a próxima, a skill é `new-rotina`, e o passo a passo está em
 | Estilo | Tailwind CSS 4 (tokens em `app/globals.css`) |
 | Dados do servidor | React Query v5 |
 | HTTP | `services/apiClient.ts` — fetch nativo, sem axios |
-| Excel | **ExcelJS** 4.4 para gerar (com estilo de célula, aprovado em 16/10/2026); SheetJS `xlsx` 0.20.3 — **da CDN oficial**, não do npm — para ler |
+| Excel | **ExcelJS** 4.4 para gerar (com estilo de célula, aprovado em 16/10/2026); SheetJS `xlsx` 0.20.3 — **da CDN oficial**, não do npm — para ler. A Rentabilidade grava com o `lib/planilha.ts`, em blocos e sem biblioteca |
 | Tipos | TypeScript strict, com `noUncheckedIndexedAccess` |
 
 Toda biblioteca nova passa por aprovação do Gabriel antes de ser instalada.
```

- [ ] **Passo 2: procurar o que sobrou do limite.**

```bash
grep -rniE "LimiteDeLinhas|LIMITE_DE_LINHAS|ResultadoRentabilidadeDto|JuncaoDosPeriodos" --include=* api-new-kpi client-new-kpi docs docker-compose.yml .env.docker.example --exclude-dir=node_modules --exclude-dir=bin --exclude-dir=obj --exclude-dir=.next --exclude="appsettings.*evelopment.json" -l
```

Esperado: só os planos, a `ESPECIFICACAO_MUITAS_LINHAS.md` e o `rt16`, que confere que a chave que sobra é ignorada.

- [ ] **Passo 3: a rodada inteira, sem banco.**

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt19 rt20 rt21 rt22 rt23 rt26 rt26b rt29 rt38 rt14_autoteste rt27_autoteste
```

```bash
bash .superpowers/sdd/PLANO_MUITAS_LINHAS/testar.sh rt37 rt12 rt16 rt25 rt32 rt11 rt13 rt28
```

Esperado: `saída 0` em todos, e o `tsc` e o `eslint` sem nada.

- [ ] **Passo 4: checkpoint.** `git status --short`. Mensagem, se houver commit:
  `docs(rentabilidade): o resultado sem limite de linhas`.

- [ ] **Passo 5: com o banco, o Gabriel.** Com a API desta branch no ar e `KPI_LOGIN` e `KPI_SENHA` no terminal dele:
  1. `node docs/rotinas/9815-rentabilidade/validacao/rt14_numeros_contra_9815.mjs --rotulo blocos`: os mesmos cenários que batem e que divergem na
     rodada de 23/12/2026;
  2. `node docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs`: tudo bate, como em 29/12/2026;
  3. na tela, o caso que dava "limite de linhas": aparece inteiro, e a planilha dele abre no Excel.

  O resultado vai para o README, no lugar do "Falta conferir com o banco". Antes de publicar, `free -h` no servidor (§10 da spec).
