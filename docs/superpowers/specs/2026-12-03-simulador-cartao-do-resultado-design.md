# Simulador de preço: o cartão do resultado, como o do DRE

**Data:** 03/12/2026. **Pedido de:** Gabriel ("como você sugere que a interface fique mais
organizada, como o DRE na imagem"). **Tamanho:** mudança pequena-média (só tela; nenhuma conta,
consulta ou SQL muda; os nomes dos botões ficam). **Branch:** `feat/calculadora-preco-rtc`.
**Situação:** aprovada e implementada em 03/12/2026.

## O pedido e o porquê
O cartão de cima do simulador junta três assuntos: o que consultar (filtros), o que fazer com a
grade (busca, Só simulados, Desfazer, ⋯, Filtros, Tela cheia, Salvar) e o resumo da consulta com a
paginação. O DRE separa: um cartão **só com os filtros e o Apurar**, e um cartão **do resultado**,
com título, resumo à esquerda, as ferramentas da tabela à direita e a tabela dentro dele
(`app/dre-gerencial/page.tsx`). O simulador passa a ter a mesma divisão.

## Como fica

```
┌ Cartão 1: o que consultar ──────────────────────────────────────────────────┐
│ FILIAL    REGIÃO      FORNECEDOR   CENÁRIO DA REFORMA [selo curto]           │
│ [7, 12 ▾] [Vínculo ▾] [1       ▾]  [2026 Oficial ▾] [⚙ Parâmetros]           │
│                                         [+ Novo produto]  [▶ Consultar]      │
└──────────────────────────────────────────────────────────────────────────────┘
┌ Cartão 2: o resultado ──────────────────────────────────────────────────────┐
│ SIMULAÇÃO [selo inteiro]      [🔍 Buscar produto] [☆ Só simulados 0]          │
│ Época Distribuição · 208 produtos [Filtros] [⛶ Tela cheia] [⋯] [Salvar]      │
│ · 428 linhas · consultado 08:54 · F7 região 1…        ‹ Anterior 1 de 3 ›  │
├──────────────────────────────────────────────────────────────────────────────┤
│ ▤ ▾ PRODUTO │ CURVA ABC │ … grade …                                          │
└──────────────────────────────────────────────────────────────────────────────┘
```

1. **Cartão 1 (o que consultar):** Filial, Região, Fornecedor, Cenário da Reforma com o selo curto
   e Parâmetros, e à direita "Novo produto" e "Consultar". Nada mais: a busca e as ações saem dele.
2. **Cartão 2 (o resultado):** um só cartão com a barra e a grade dentro (a grade perde a borda e o
   arredondado próprios, que passam a ser do cartão, como no DRE).
   - **Esquerda:** o título "Simulação" e, logo embaixo, o resumo da consulta (a atual
     `LinhaDeInformacoes`: base, produtos, linhas, momento, regiões).
   - **Direita, nesta ordem:** Buscar produto · Só simulados · Filtros · Tela cheia · ⋯ · aviso de
     alterações não salvas · **Salvar simulação** (azul, a ação principal, sempre a última).
   - **Paginação:** no canto direito, na linha do resumo, como hoje.
   - Em tela estreita a barra quebra em mais linhas (sem rolagem horizontal), como hoje.
3. **Desfazer vai para dentro do "⋯"**, junto do "Limpar": as duas apagam e são raras. Mesmo nome,
   mesma dica, mesma confirmação; desligado com o mesmo motivo de hoje.
4. **O selo do cenário (D17) não se repete na mesma linha.** O curto fica no campo do cenário
   (cartão 1); o **inteiro** vai ao lado do título "Simulação", junto da grade — o D17 pede o selo
   inteiro perto dos preços, e é ali que eles estão. Sai o selo da linha de ações.
5. **Tela cheia como no DRE de verdade:** expande o **cartão 2 inteiro** (barra + grade). Em tela
   cheia continuam à mão a busca, o Só simulados, os Filtros, o Salvar e a paginação. O botão vira
   "Voltar ao normal" (cantos para dentro), no mesmo lugar, como o `BotaoExpandir` do DRE; o botão
   azul de voltar no canto da grade **sai**. Esc continua voltando (com as mesmas guardas).
   *Isto troca a forma A aprovada hoje ("só a grade") — o cartão 1, com os filtros da consulta,
   continua atrás, que era o propósito da A.*
6. **Sem consulta, com produto novo ou alteração não salva:** o cartão 2 aparece com a barra (sem
   busca, Só simulados, Filtros e Tela cheia, que dependem da consulta) e, se houver, os produtos
   novos na grade — o Salvar continua ao alcance, como hoje. Sem nada disso, o cartão 2 não aparece
   e fica o aviso "Escolha a filial e clique em Consultar".
7. **Os avisos** (calculadora indisponível, nenhum produto, códigos sem resultado, erro) ficam
   entre os dois cartões, como hoje. A tela de espera do primeiro carregamento também.

## Abordagens
- **A. Cartão do resultado como o do DRE (proposta).** Barra e grade num cartão; o de cima só pergunta.
- B. Só enxugar o cartão de cima (tirar o selo repetido, Desfazer no ⋯), mantendo tudo nele.
  Menos mudança, mas a tela continua com dois assuntos num cartão e a tela cheia continua sem a
  barra.

## Como se faz
- `FiltrosSimulador.tsx`: saem os encaixes `busca` e `acoes`.
- `BarraDeAcoes.tsx`: `AcoesDaSimulacao` sem o selo e sem o Desfazer (que vai para o `MenuMais`, com
  o motivo e o `onDesfazerTodas`); o botão Tela cheia alterna (`expandida`), como o do DRE. Um
  componente novo do cabeçalho do cartão 2 (título + selo + resumo à esquerda, busca + ações à
  direita, paginação na linha do resumo).
- `page.tsx`: o cartão 2 envolve o cabeçalho e a `TabelaSimulador`; a classe `tabela-expandida`
  vai para ele. Sai o `onVoltarAoNormal` da tabela.
- `TabelaSimulador.tsx`: sai o `BotaoVoltarAoNormal`; a `.tabela-rolagem` perde borda e arredondado
  quando está dentro do cartão (fica com a linha de cima, divisória entre a barra e a grade).
- `globals.css`: a regra da tela cheia do simulador passa a valer para o cartão.
- Nos dois temas e na leitura ampliada; `<ControlesDeExibicao />` continua no cabeçalho do sistema.

## Validação
- tsc e eslint limpos; sp28–sp32 passando.
- Gabriel, na tela: antes e depois de consultar; só com produto novo; tela cheia com busca, Salvar
  e paginação; Desfazer pelo ⋯; tela estreita; os dois temas.
