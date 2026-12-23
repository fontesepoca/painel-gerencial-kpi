# Exportar PDF pela API, com download direto

**Data:** 23/12/2026 · **Pedido:** Gabriel · **Situação:** BACKLOG. É só o registro da ideia: nada foi desenhado em
detalhe, aprovado nem implementado.

## A ideia

Voltar a ter dois botões, agora com comportamentos diferentes:

- **Imprimir:** abre o diálogo do navegador, como hoje.
- **Salvar PDF:** o PDF é salvo no banco, buscado pela API e baixado pelo navegador do usuário, sem passar pelo diálogo.

Resolve o que motivou o item único: hoje os dois caminhos abrem o mesmo diálogo, no último destino usado.

## O que precisa ser decidido

**1. Quem gera o PDF.** O diálogo do navegador não entrega o arquivo ao sistema, então a API teria de gerá-lo. As duas formas
pedem aprovação de componente novo:

| Forma | A favor | Contra |
|---|---|---|
| Um navegador sem tela no servidor | Usa o mesmo desenho das telas | O container cresce, e gerar gasta memória e CPU do servidor |
| Uma biblioteca de PDF na API | Mais leve | É um segundo desenho de cada papel, a manter igual ao da tela |

**2. Se o PDF precisa mesmo ir ao banco.** Para baixar, não precisa: a API pode gerar e entregar na mesma resposta, sem
guardar. Gravar só se justifica se alguém for buscar o mesmo PDF depois (histórico, auditoria, reenvio). Se gravar:

- **Tabela nova, criada pelo DBA.** Nenhuma tabela `PC*` é tocada.
- **Prazo de validade e limpeza.** O PDF da 9815 usado como referência tem 1,5 MB: 1.000 deles seriam cerca de 1,5 GB.
- **Quem pode baixar.** O PDF leva custo, margem, clientes e notas. Precisa ficar preso à base e à matrícula de quem gerou.

**3. Quais telas.** DRE, detalhamento do DRE, Relatório Pré-Compra, pré-pedido, termo e gabarito têm desenhos diferentes.

## O que a ideia não resolve

O PDF baixado continua ocupando espaço na máquina do usuário, na pasta de downloads. O sistema não consegue apagá-lo.

## Relação com esta branch

A `feat/botao-unico-de-impressao` tem duas mudanças independentes: o item único no menu e a limpeza do detalhamento guardado
no navegador. Se esta ideia for adiante, o item único volta a ser dois, e a limpeza continua valendo.

A branch espera o Dev. **Merge na `main` publica em produção sozinho** (`.github/workflows/deploy.yml`).

## Como retomar

1. Decidir com o Dev os três pontos acima. Isso revê a escolha de 09/09/2026, de não gerar PDF no back-end
   ([PADROES_DE_TELA.md, seção 6](../../plataforma/PADROES_DE_TELA.md)).
2. Fazer um teste com um papel só, o do Relatório Pré-Compra, comparando o arquivo com o impresso.
3. Escrever a spec completa a partir desse teste.
