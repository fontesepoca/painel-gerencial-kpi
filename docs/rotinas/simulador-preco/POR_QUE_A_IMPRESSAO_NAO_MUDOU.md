# Por que a tela de impressão não mudou

**Relatório Pré-Compra, no Simulador de Preço** · 23/12/2026 · Decisão do Gabriel

## Em resumo

A tela de impressão continua como estava: o comprador escolhe Exportar ▸ Imprimir, espera a contagem das folhas e imprime.
Avaliamos tirar essa espera trazendo os dados antes do clique. Não fizemos por três motivos:

1. **Exposição.** Dados que hoje só chegam a quem pede a impressão passariam a chegar a todos que consultam.
2. **Memória da aba.** Para o número de folhas já estar pronto no clique, os dados teriam que ficar esperando na memória da
   aba, mesmo que ninguém imprimisse.
3. **A contagem não é o que demora.** Ela leva menos de 0,1 segundo. O tempo é da busca dos dados.

Em vez de mudar a tela, aceleramos a busca por trás dela. No nosso caso de referência, ela caiu de 2,6 para 1,8 segundo.

## O pedido

Em 22/12/2026, a pergunta foi se dava para tirar a contagem de folhas ao imprimir e já trazer tudo no Consultar da grade.

## Onde o tempo era gasto

Fornecedor 234 em 4 filiais, 138 produtos e 62 folhas, na homologação, em 22/12/2026:

| Etapa | Tempo |
|---|---|
| Buscar os dados do relatório | 2,5 a 2,7 s |
| Buscar as alíquotas na calculadora | 0,1 s |
| Montar e contar as folhas | menos de 0,1 s |

Sem a contagem, a espera seria a mesma, só que sem aviso na tela. O número também voltaria a ser estimado: antes de
21/12/2026 o quadro chegou a mostrar 76 folhas para um papel que saiu com 69.

## O que avaliamos

| Caminho | O que melhoraria | Por que não |
|---|---|---|
| Trazer tudo no Consultar | O número de folhas já estaria pronto | A grade iria de 0,9 s para pelo menos 1,8 s (estimativa), para todos, mesmo sem imprimir |
| Buscar em segundo plano, depois da grade | A espera sumiria na maioria das vezes | Os dados iriam a todos que consultam um fornecedor e ficariam até 30 minutos na memória da aba |
| Buscar ao abrir o menu Exportar | Parte da espera sumiria | Inclui quem abre o menu e desiste. Pode voltar, se a espera ainda incomodar |
| Preparar na API e guardar no servidor | O papel sairia mais rápido | Exige guardar um relatório por usuário e por base, e gera relatório que ninguém imprime |

A busca em segundo plano chegou a ser a recomendação técnica. Ela caiu quando o Gabriel levantou a exposição dos dados.

## O que pesou: quem recebe os dados

O papel leva mais do que a grade mostra:

- todos os produtos do filtro, com custo e margem, e não 100 por vez;
- o faturamento e os impostos do fornecedor, por filial;
- os contatos do fornecedor.

| | Buscar no clique (como é) | Buscar em segundo plano |
|---|---|---|
| Quem recebe | Só quem pede a impressão | Todos que consultam um fornecedor |
| Por quanto tempo fica na memória da aba | Até imprimir ou cancelar | Até 30 minutos, mesmo sem imprimir |

### Por que os dados teriam que ficar na memória da aba

O número de folhas sai dos dados do relatório: sem eles, não há o que contar. Para o número já estar pronto no clique, os
dados precisam ter chegado antes e ficar guardados em algum lugar até lá. No navegador, esse lugar é a memória da aba. É a
resposta inteira, cerca de 830 KB no caso de referência, e não só o número.

- **Memória da aba não é gravação.** Nada iria para o Local Storage nem para o Session Storage, e fechar ou recarregar a aba
  apaga tudo.
- **Mesmo assim, é exposição.** Enquanto está ali, quem usa aquele computador com a aba aberta consegue ver os dados pelas
  ferramentas do navegador (F12).
- **Hoje isso também acontece, mas por pouco tempo.** Os dados ficam na memória só com o quadro de impressão aberto, e saem ao
  imprimir ou cancelar.

A única forma de não deixar os dados na aba seria guardá-los no servidor, o quarto caminho da tabela acima.

## O que mudou por trás, com a tela igual

- **A busca ficou mais rápida.** A impressão lê os produtos de uma vez, em vez de 100 em 100.
- **A memória é limpa na hora.** Antes, os dados ficavam 5 minutos ou mais na memória da aba depois de imprimir ou cancelar.
- **A grade não mudou.** Continua de 100 em 100.

| Caso, na homologação | Antes | Depois |
|---|---|---|
| Fornecedor 234 em 4 filiais | 2,6 a 2,8 s | 1,8 s |
| Fornecedor 234 em 1 filial, com os fora de linha | 4,0 s | 1,7 s |
| 5 fornecedores em 1 filial | 4,4 a 5,3 s | 3,0 a 3,5 s |

Os números do relatório bateram com os de antes. Ficou uma ressalva, no caso dos 5 fornecedores: as 3 primeiras buscas depois
de reiniciar a API vieram diferentes, sem causa provada, e as mais de 40 seguintes vieram iguais.

## Quando rever

- **Se imprimir vários fornecedores juntos for comum:** dá para rodar as consultas ao mesmo tempo, sem mudar a tela nem expor
  mais dados. Com 5 fornecedores, a estimativa é de cerca de 1,9 s.
- **Em produção:** os tempos ainda não foram medidos lá.

Os detalhes técnicos, as medições e como o código era antes estão na
[spec de 23/12/2026](../../superpowers/specs/2026-12-23-simulador-relatorio-mais-rapido-design.md).
