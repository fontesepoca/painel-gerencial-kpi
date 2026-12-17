# Simulador de preço — sai o "Salvar simulação"

**Data:** 17/12/2026 · **Revê:** `2026-11-23-simulador-salvar-limpar-design.md` (o Salvar e o
Limpar) e a D22 da spec mãe ("a tela se guarda sozinha").

**Status:** aprovada pelo Gabriel em 17/12/2026 e implementada no mesmo dia (sem commit). Conferida na tela nos dois temas.

**Para guardar uma simulação:** o comprador passa para o modo Compra e põe os itens no
carrinho (Gabriel, 17/12/2026).

## Por quê

O pré-pedido agora grava no banco, e o carrinho guarda o próprio preço, verba e custo de cada
item. Por isso o "Salvar simulação" não guarda mais nada que vire compra (Gabriel, 17/12/2026:
"a opção de salvar simulação fica inutilizada").

Ele também é o último dado da tela de simulação guardado no navegador (localStorage). Tirar o
botão atende a regra do Dev: não guardar dados no navegador.

## O que muda (decidido pelo Gabriel em 17/12/2026)

1. **Sai o botão "Salvar simulação" e a gravação no localStorage.** Isso vale para as edições
   da tabela, os totais da negociação e os produtos novos.
   - Tudo fica num rascunho, só na memória da aba.
   - Um F5 ou fechar a aba perde o rascunho.
   - Em PL/SQL: é uma tabela temporária que nunca recebe o MERGE.
2. **Os produtos novos também somem no F5.** Eles não entram no carrinho (não têm código), e
   ficam na aba como o resto.
3. **O que já está salvo no navegador é apagado ao abrir a tela.** Na primeira vez que a tela
   abrir, ela remove as chaves antigas da simulação. Não sobra lixo.

## Minhas decisões (corrigíveis)

- **O aviso ao sair continua.** O texto "N alterações não salvas" muda para "N edições na
  simulação", porque não existe mais "salvar".
  - Ele aparece ao lado do Desfazer, no lugar do botão.
  - O aviso do navegador ao recarregar ou fechar (`beforeunload`) continua.
  - O aviso ao trocar de tela pela barra lateral também continua.
  - O contador passa a comparar o rascunho com o vazio, não com o salvo.
- **"Limpar simulações" vira "Descartar edições".**
  - Ele continua no "⋯" e com a confirmação de sempre.
  - Os dois quadradinhos (edições, produtos novos) continuam. Ele descarta o rascunho de todas
    as consultas da aba.
- **A limpeza do dado antigo apaga todas as chaves `epoca:simulador-preco:v1:*`.** Isso inclui
  as duas bases e qualquer matrícula que tenha usado aquele navegador: sem o botão, esse dado
  não serve mais a ninguém.
  - O carrinho (`useCarrinho`) e a ordem do DRE (`useOrdemSalva`) **não** são tocados. Eles
    ficam para a conversa de armazenamento com o Dev.
- **Modo alteração do pré-pedido:** sem mudança de comportamento. O texto do motivo "nada é
  salvo no navegador" sai junto com o botão.
- **Código que sai:** `hooks/useSimulacaoGuardada.ts`, `salvarRascunhos`, `juntarChavesAntigas`
  e a leitura do salvo em `ajustesNaTela`. O rascunho passa a ser a única fonte.
- **Testes:**
  - O `sp13` é reescrito para o rascunho sem o salvo, com o contador e o descartar.
  - Os `sp18`, `sp23` e `sp28`, que importam as funções que saem, são ajustados.
  - Uma guarda nova confere que a tela do simulador não grava no localStorage. O carrinho fica
    de fora da guarda.

## Fora do escopo

- O carrinho no navegador: ele continua lá até ir ao banco.
- Guardar a simulação no banco (rascunho por usuário). Se fizer falta depois, é outra spec.

## Ordem de trabalho

O prazo por filial ainda não foi commitado e mexe na mesma `page.tsx`. Esta mudança começa
**depois** do commit dele, para os dois não se misturarem no mesmo diff.
