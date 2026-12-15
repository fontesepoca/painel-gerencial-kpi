# Simulador: modo Simulação × modo Compra — design

**Status:** aprovada e implementada em 03/12/2026 (sem commit; conferência na tela pendente).
**Rotina:** Simulador de Preço (`client-new-kpi/app/simulador-preco`).

## Por quê

O simulador hoje faz duas coisas na mesma tela: **simular** (mexer em custo, verba, quantidades e
guardar a simulação) e **comprar** (montar o carrinho e emitir o Termo de Negociação). Os botões das
duas se misturam. Um interruptor separa os dois trabalhos: quem está simulando não vê o carrinho, e
quem está comprando não corre o risco de gravar por cima de uma simulação salva.

## O que o Gabriel decidiu

- Um interruptor **"Simulação ⟷ Compra"** à esquerda do interruptor de tema. Ícone de **olho** em
  Simulação e de **carrinho** em Compra.
- **O padrão é Simulação**, e **todo acesso começa em Simulação** (o modo não é lembrado).
  **Mudado em 14/12/2026 (Gabriel):** o padrão passou a ser **Compra**; todo acesso começa em Compra, e o
  modo continua não lembrado.
- **Modo Compra:** aparecem os botões de adicionar ao carrinho (o 🛒 da grade e o rodapé do quadro do
  produto) e o carrinho ("Ver carrinho"). Não aparece nada de salvar simulação.
- **Modo Simulação:** aparece o "Salvar simulação" (e o que é dele). Não aparece nada do carrinho.
- **No modo Compra a grade abre limpa**: vem do SQL, sem a simulação salva aplicada. O botão
  **"Importar simulação"** traz uma das simulações salvas para a grade.
- **As edições feitas no modo Compra valem só até o F5**: ficam na memória da aba e servem para montar
  o carrinho. Nunca gravam por cima da simulação salva. (O que importa guardar já fica congelado no
  carrinho.)
- As simulações salvas continuam no **navegador (Local Storage)** por enquanto; **depois vão para o
  banco**.

## Como fica cada modo

| | Simulação (👁, padrão) | Compra (🛒) |
|---|---|---|
| Grade ao consultar | com a simulação salva da filial + região, como hoje | do SQL, limpa |
| Editar grade e quadro | sim, como hoje | sim, só na memória da aba |
| "Salvar simulação", aviso de não salvo, contador | sim | não |
| "Limpar simulações" (menu ⋯) | sim | não |
| "Desfazer" (menu ⋯) | sim | sim (desfaz as edições da compra) |
| "Importar simulação" | não | sim |
| Coluna 🛒 da grade | escondida | à vista |
| Rodapé do quadro ("Continuar simulando" / "Adicionar ao carrinho") | não (o quadro tem só Cancelar/Confirmar) | sim |
| "Ver carrinho" e o resumo do carrinho | não | sim |
| Produtos novos simulados e "Novo produto" | sim | não (não têm fornecedor nem cadastro: não entram no termo) |

O carrinho **não se apaga** ao voltar para Simulação: só some da vista, e volta com o modo Compra.

## Trocar de modo

- **Simulação → Compra:** as edições não salvas da simulação **ficam na memória** e voltam quando a
  pessoa retorna à Simulação (como hoje, até o F5). A grade passa a mostrar as edições da compra.
- **Compra → Simulação:** as edições da compra também ficam na memória e voltam com o modo Compra,
  até o F5.
- Trocar de modo não consulta o banco de novo: só troca o que se vê por cima dos mesmos produtos.

## Importar simulação

- Abre uma lista das simulações salvas **das filiais e regiões que estão na tela** — uma por filial +
  região, com o número de produtos editados. (A simulação salva não guarda data; a lista não mostra.)
- Escolher uma copia as edições e os totais da negociação dela para as edições da compra daquela
  filial + região. Se a compra já tinha edições ali, pergunta antes: "Substituir as N edições desta
  compra pela simulação salva?".
- Sem nenhuma salva na tela: o botão aparece desabilitado com a dica "Nenhuma simulação salva para as
  filiais e regiões consultadas".
- Importar **não** liga a compra à simulação: editar depois não grava na salva.

## Calls minhas (Claude), para conferir

- O interruptor aparece **só na tela do Simulador**. A casca (`AppShell`) ganha um encaixe para
  controles da rotina, à esquerda dos controles de exibição; as outras telas não mudam.
- Desenho igual ao do tema (botão com trilho e bolinha), com o rótulo do modo atual ao lado do ícone
  ("Simulação" / "Compra").
- Os produtos novos somem no modo Compra (tabela acima).
- A coluna 🛒 é escondida no modo Simulação pelo mesmo mecanismo do painel de colunas.

## Fora do escopo

- Simulações e carrinho no banco de dados (registrado como pendência).
- Várias simulações salvas com nome para a mesma filial + região.
