# Simulador — Relatório Pré-Compra mais rápido, sem expor mais dados

**Data:** 23/12/2026 · **Pedido:** Gabriel, 22 e 23/12/2026 · **Situação:** aprovada em 23/12/2026 com o escopo
menor: buscar no clique, limpar a memória e ler os produtos de uma vez. As consultas ao mesmo tempo ficam para depois.

## O problema

Ao clicar em Exportar ▸ Imprimir, o comprador espera cerca de 3 segundos pelo número de folhas. A contagem leva menos de
0,1 s: o tempo é da busca dos dados na API. Com vários fornecedores a espera passa de 5 segundos.

## Os três pontos

1. **Continuar buscando só no clique em Imprimir.** Só quem vai imprimir recebe os dados.
2. **Apagar os dados da memória** logo depois de imprimir ou cancelar.
3. **Acelerar a busca na API**, sem mudar nenhum SELECT: uma leitura de produtos em vez de uma a cada 100.

**Fica para depois:** rodar as outras consultas ao mesmo tempo. Com um fornecedor economizaria só cerca de 0,3 s, e pede
limite, cancelamento e mais conexões no banco. Vale a pena se os compradores imprimirem vários fornecedores juntos.

## Como está hoje (referência)

Tudo abaixo vale para o commit `99d8dad`. Para ver um arquivo como estava:
`git show 99d8dad:api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs`.

**A busca na API** (`GerarRelatorioAsync`, linha 74): uma consulta por vez, cada uma esperando a anterior.

```
produtos 1–100 ─► produtos 101–200 ─► … ─► campos da 9815 ─► fornecedores ─► resumo do 1º forn. ─► resumo do 2º ─► …
```

**Os tempos**, na homologação, em 23/12/2026 (mediana de 3 ou 4 buscas, sem contar as alíquotas da calculadora):

| Caso | Filiais | Produtos | Linhas | Resposta | Tempo | Gabarito |
|---|---|---|---|---|---|---|
| Fornecedor 234 | 7, 12, 24 e 27 | 138 | 513 | 829 KB | 2,6 s | `201509b62cbe` |
| Fornecedor 234 | 7 | 132 | 132 | 217 KB | 2,1 s | `4da82e56cd8e` |
| Fornecedor 234, só classe A | 7, 12, 24 e 27 | 28 | 109 | 184 KB | 1,6 s | `0417cab026a2` |
| Fornecedores 110, 111, 113, 130 e 139 | 7 | 208 | 208 | 351 KB | 4,4 a 5,3 s | `9658da71546e` |
| Fornecedor 234, com os fora de linha | 7 | 365 | 365 | não medida | 4,0 s | `fbf73823f318` |

O gabarito é um resumo da resposta inteira (SHA-256, como um `STANDARD_HASH`): se um único campo mudar, ele muda. Buscas
repetidas deram sempre o mesmo. Ele só vale para o dia, porque as vendas vão "até ontem", então será tirado de novo logo
antes da mudança.

**Onde o tempo vai**, no 234 em 4 filiais:

| Etapa | Tempo |
|---|---|
| Produtos 1 a 100 | 0,87 s |
| Produtos 101 a 138 | 0,82 s |
| Campos da 9815, fornecedor e resumo | cerca de 0,9 s |

Ler 38 produtos custa quase o mesmo que ler 100: o peso é rodar o SELECT, não a quantidade de linhas. Cada fornecedor a
mais acrescenta cerca de 0,5 s, do resumo dele.

**A memória do navegador**

| Situação | O que acontece hoje |
|---|---|
| Cancelar | A tela limpa, mas o React Query guarda a resposta por mais 5 minutos (o padrão dele) |
| Imprimir | Ninguém pede a limpeza: a resposta fica até abrir o quadro de novo ou sair da tela, e mais 5 minutos |

Nada vai ao Local Storage nem ao Session Storage, hoje e depois da mudança.

## Como fica

### A API

```
todos os produtos (1 SELECT) ─► campos da 9815 ─► fornecedores ─► resumo do 1º forn. ─► resumo do 2º ─► …
```

- **Uma leitura de produtos** em vez de uma a cada 100. O tamanho da página já é um parâmetro do SELECT: a impressão passa
  a pedir 1.000, que é o teto do relatório. Acima disso continua a mesma recusa, antes das outras consultas.
- **O resto continua igual**, uma consulta por vez.

**A grade não muda.** Continua de 100 em 100, uma consulta por página. Ela e a impressão usam o mesmo SELECT, mas cada uma
passa o seu tamanho de página.

### O navegador

- Depois de imprimir, a tela descarta a resposta, como já faz ao cancelar.
- O React Query deixa de guardar a resposta por 5 minutos: descarta na hora.
- O navegador recebe a mesma resposta de hoje, do mesmo tamanho. O quadro, os três pontos e o relógio não mudam.

## O ganho esperado

É estimativa, calculada das medições acima. O número real entra na seção Resultado.

| Caso | Hoje | Leitura única (agora) | Com as consultas ao mesmo tempo (depois) |
|---|---|---|---|
| 234 em 4 filiais | 2,6 s | cerca de 1,8 s | cerca de 1,5 s |
| 5 fornecedores em 1 filial | 4,4 a 5,3 s | cerca de 3,8 s | cerca de 1,9 s |

## Resultado

Medido em 23/12/2026 na homologação, com a API reiniciada (mediana de 3 buscas; a grade, de 5):

| Caso | Antes | Depois | Números |
|---|---|---|---|
| 234 em 4 filiais | 2,6 a 2,8 s | 1,8 s | idênticos |
| 234 em 1 filial | 2,1 a 2,3 s | 1,4 s | idênticos |
| 234, classe A | 1,6 a 1,8 s | 1,5 s | idênticos (já era uma leitura só) |
| 234 com os fora de linha, 365 produtos | 4,0 s | 1,7 s | idênticos |
| 5 fornecedores em 1 filial | 4,4 a 5,3 s | 3,0 a 3,5 s | idênticos, com a ressalva abaixo |
| 50 fornecedores em 1 filial, 971 produtos | não medido | 5,0 s | linhas idênticas às 10 páginas da grade |
| Mais de 1.000 produtos | não medido | recusa em 1,3 s | a mesma mensagem |
| Grade, página 1 e página 2 | 0,87 e 0,82 s | 0,90 e 0,84 s | 100 produtos por página, como antes |

**A ressalva.** Logo depois de reiniciar a API, as 3 primeiras buscas dos cinco fornecedores deram outro hash
(`fc5b3503039c`). As mais de 40 seguintes, com o mesmo código, deram o esperado. A outra versão não foi capturada, então a
causa **não está provada**. O que se sabe:

- A leitura dos produtos, a única parte que mudou, deu linhas idênticas às da grade, na mesma ordem.
- O SELECT dos campos da 9815 não tem `ORDER BY`, então o Oracle pode devolver as mesmas linhas em outra ordem, e isso
  muda o hash. Não muda o papel: nenhum produto e filial se repete nos cinco casos, e a tela junta por essa chave.
- Um dado que tenha mudado no banco naquele minuto também explicaria.

## Caminhos avaliados

| Caminho | Resultado |
|---|---|
| **Buscar no clique, limpar a memória e ler os produtos de uma vez** | **Escolhido.** Expõe menos dados que hoje e espera menos |
| Rodar as outras consultas ao mesmo tempo | Fica para depois, se imprimir vários fornecedores for comum. Regras já pensadas: até 3 consultas por impressão (com 50 fornecedores seriam 52 conexões sem esse freio), uma falha cancela as outras, e os resumos saem na ordem dos fornecedores |
| Buscar em segundo plano, logo após a grade | Descartado: custo, margem, faturamento e contatos iriam para todos que consultam um fornecedor, e ficariam até 30 minutos na memória |
| Buscar ao abrir o menu Exportar | Fica para depois, se ainda estiver lento: inclui quem abre o menu e desiste |
| Preparar na API e guardar no servidor | Descartado: exige um cache por usuário e por base, e gera relatório que ninguém imprime |
| Trazer tudo no select do Consultar | Descartado: a grade passaria de 0,9 s para mais de 3 s |
| Rodar o resumo junto com os produtos | Descartado: calcularia o resumo de fornecedores que os filtros deixam fora do papel |

## O que não muda

Os SELECTs, as contas, a permissão, a validação de filial e fornecedor, o limite de 1.000 produtos, as folhas e a grade.
Nenhuma tabela é alterada. O DRE não é tocado.

## Limites

- **Quem está com o F12 aberto** na aba Rede continua vendo a resposta que chegou, até limpar ou fechar. Isso é do
  navegador e vale para qualquer tela.
- **Produção não foi medida.** Não impede a mudança, porque o banco faz as mesmas consultas, e menos leituras de produtos.

## Conferência

- **Os números:** o gabarito dos cinco casos, tirado logo antes e logo depois, no mesmo dia, tem de ser idêntico.
- **Os tempos:** os mesmos cinco casos, mais o Consultar e a troca de página da grade, que não podem piorar.
- `sp27`, mudada antes do código: a impressão lê os produtos numa vez só, de 1.000; a recusa acima do teto; e a grade
  continua pedindo 100.
- `sp67`, mudada antes do código: a limpeza depois de imprimir e o fim dos 5 minutos.
- Na tela: imprimir, cancelar no meio e cancelar depois, conferindo que a resposta saiu da memória.
- `RELATORIO_PRE_COMPRA.md` atualizado.
