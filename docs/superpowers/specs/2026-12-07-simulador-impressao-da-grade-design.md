# Impressão da grade do simulador — design

**Status:** rascunho para aprovação do Gabriel (07/12/2026). Nada implementado.
**Rotina:** Simulador de Preço (`client-new-kpi/app/simulador-preco`).

## Por quê

Hoje só o Termo de Negociação (a pré-compra) imprime. O comprador quer levar **a grade** para o papel
ou para um PDF: a página que está vendo, ou um recorte de produtos que ele escolhe.

## O que o Gabriel decidiu

- **A e B juntas:**
  - **A:** sem nenhuma linha marcada, imprime a página da grade como está na tela;
  - **B:** com linhas marcadas, imprime só as marcadas.
- **No modo Simulação, um checkbox de impressão** na mesma coluna onde o modo Compra tem o checkbox
  do carrinho (depois de "Verba (R$/un)").

## Abordagens consideradas

| Abordagem | Como | Por que sim / não |
|---|---|---|
| **1. Imprimir na própria aba (escolhida)** | Uma tabela só para o papel, montada na mesma página, e `window.print()` | Leva as **edições não salvas** da tela. Não guarda nada no navegador (regra do Dev). É o caminho do DRE: mesmo menu e mesma escala de fonte |
| 2. Página de impressão em nova aba (como o termo) | Abre `/simulador-preco/impressao` | A aba nova não tem as edições não salvas; para levá-las, teria de passar pelo Local Storage. Descartada |
| 3. Gerar PDF no navegador (biblioteca) | jsPDF ou similar | Biblioteca nova, que precisa de aprovação, e seria uma segunda implementação da impressão. O DRE já decidiu contra (`MenuExportar`). Descartada |

## Como fica

### O checkbox no modo Simulação

- **Mesma coluna, mesmo lugar e mesmo jeito do modo Compra:** checkbox na linha, "marcar todos" da
  página no título (com o meio-marcado), e o Tab ignora o checkbox.
- **Toda linha pode ser marcada.** No modo Compra só marca a linha que pode entrar no carrinho; para
  imprimir, não há essa regra.
- **A seleção vale entre páginas,** como a do carrinho: marca na página 1, vai à 2, marca mais.
- **Cada modo tem a sua seleção.** A do Simulação é para imprimir; a do Compra, para o carrinho.
  Trocar de modo zera a seleção, como hoje.
- **O rodapé da seleção** (o mesmo `RodapeDaSelecao` do modo Compra), no modo Simulação:
  "N linhas marcadas" · [Desmarcar] · **[🖨 Imprimir marcadas]**. Ele não tem total a pagar, que é
  coisa do carrinho.

### O botão de imprimir

- **O menu "Exportar" na barra de ações**, o mesmo do DRE (`MenuExportar`), nos dois modos:
  - **Imprimir:** as marcadas, se houver; senão, a página;
  - **PDF:** o mesmo caminho, com o aviso de escolher "Salvar como PDF" no diálogo.
  - O texto de apoio diz o que vai sair: "Imprime as 12 linhas marcadas" ou "Imprime esta página
    (50 linhas)".
- **No modo Compra,** as marcadas são as do carrinho. Imprimir as marcadas serve de conferência antes
  de adicionar.

### A folha

- **Cabeçalho da folha:** o nome da rotina, a filial, o cenário da Reforma, os filtros aplicados,
  "Página X da consulta" ou "N linhas marcadas", a data e a hora, e o usuário.
- **As mesmas colunas da tela:** as escolhidas em "Colunas", com os grupos encolhidos encolhidos. O
  cabeçalho das colunas se repete a cada folha.
- **A folha e a fonte** são escolhidas pela largura real da tabela (`useEscalaDeImpressao`, o mesmo
  do DRE): A4 ou A3, deitada.
- **Saem do papel:** checkboxes, 🛒, ⋯, botões, campos de edição (sai só o valor), a rolagem e as
  colunas fixas.
- **A coluna GROSS depois reforma:** o navegador não imprime fundo por padrão, e o texto branco
  sumiria. No papel ela fica com texto preto em negrito e borda verde nos lados.
- **A linha "Total" do produto nas várias filiais** e os produtos novos simulados entram como na tela.

## Calls minhas (Claude), para conferir

- **A linha marcada guarda o produto em memória** (estado da tela, não Local Storage). Uma linha de
  outra página sai com os números da última vez que foi vista, como no carrinho.
- **Ordem das marcadas na folha:** a da consulta (a mesma da grade), não a ordem em que foram
  marcadas.
- **Excel fica fora desta spec.** Toda a consulta (~9.800 produtos) no Excel é outro trabalho, com
  ida ao back-end; o item aparece no menu só quando existir.
- **Sem limite de linhas:** marcar 500 linhas imprime 500 (são umas 15 folhas). O texto de apoio do
  menu mostra o número antes de imprimir.

## O que fica para o construtor

- Reaproveitar o `MenuExportar`, o `useEscalaDeImpressao` e as regras `@media print` do DRE. Onde a
  regra for do DRE (`TabelaDre`), generalizar em vez de copiar.
- Os testes da regra pura em `docs/rotinas/simulador-preco/validacao/`:
  - **o que imprimir:** marcadas ou página;
  - **a seleção do Simulação:** toda linha pode ser marcada; trocar de modo zera.
