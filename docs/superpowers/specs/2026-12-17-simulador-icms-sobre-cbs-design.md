# Simulador de preço — ICMS sobre a CBS (flag da lei) — design

**Status:** aprovada, implementada e conferida na tela (17/12/2026): o 64595 dá 28,0071, igual à planilha do memorial.

## Por quê

A diretoria decidiu (17/12/2026) que o preço novo da Reforma segue **a lei**. Em MG, a partir de
2027, a CBS entra na base do ICMS e do ICMS-ST (Consulta SEF/MG nº 020/2026). Pode ser que no
futuro isso caia: se o PLP nº 16/2025 for aprovado, ou se uma decisão judicial afastar o ICMS de
cima da CBS. Nesse caso volta a valer a conta de hoje. Por isso a conta de hoje fica guardada
atrás de uma flag.

Base: o memorial *Fundamentação matemática e legal da formação de preço — Reforma Tributária MG*,
seções 5.2, 6, 7.4 e 8.

## O que já se sabe

- A conta de hoje (`calcularReforma`, em `lib/precoReforma.ts`) é igual à conta da lei com o
  ICMS sobre a CBS desligado:
  - hoje, AK = AJ × (1 − T) e AJ = AD ÷ (1 − M − T);
  - na lei, AK = AD ÷ (1 − M ÷ (1 − T));
  - as duas dão o mesmo AK. A flag é a chave Flag_CBS do memorial.
- A conta da Reforma é feita só no front. A API não calcula o preço novo, e o pré-pedido não
  grava esse preço. A flag não mexe no banco.

## Decisões

| # | Decisão | Quem |
|---|---|---|
| D1 | Uma flag nos filtros, para a tela toda: **"ICMS sobre a CBS (lei MG)"** | Gabriel, 17/12 |
| D2 | A flag vem **ligada** (a lei) toda vez que a tela abre. Não fica guardada em lugar nenhum: nem no navegador, nem nas preferências | Gabriel (padrão = lei); guardar ou não foi minha escolha |
| D3 | Com a flag ligada, a margem é a do **modo 2**: % exata sobre o `vProd` | Gabriel, 17/12 |
| D4 | A flag só vale onde a lei vale: cenários **2027, 2029 e Personalizado**, e só quando o fator ICMS/ST > 0. Por isso o 2026 e o 2033 ficam iguais | Minha escolha (vigência do memorial) |
| D5 | Flag_IBS = 0: o IBS não entra na base do ICMS (o memorial diz "1/0 em MG") | Memorial |
| D6 | Com a flag desligada, o preço novo sai **idêntico** ao de hoje, centavo por centavo | Requisito |

## A conta com a flag ligada (só a saída muda)

A entrada, até o custo líquido AD, não muda. Na saída:

- T = ICMS saída × fator + (PIS + COFINS) × ativo, como o índice de hoje. M = margem.
- Φ = CBS efetiva (o IBS fica fora, D5). Se o CST não tributa a saída (400, 410…), Φ = 0: sem CBS
  cobrada, nada a somar à base do ICMS e do ST (decisão do Gabriel, 17/12/2026; explicada no hover).
- D = 1 − (M ÷ (1 − T)) × (1 + T × Φ). Com D ≤ 0, não há preço, pelo motivo "indice", como hoje.
- AK = AD ÷ D.
- CBS = AK × CBS efetiva e IBS = AK × IBS efetivo, em 4 casas, se o CST tributa a saída (como hoje).
- vBC do ICMS = AK × (1 + Φ) ÷ (1 − T).
- vProd = AK + T × vBC do ICMS.
- ST = ST da linha × fator ICMS/ST × (1 + Φ).
- **Preço novo = vProd + ST + CBS + IBS**, em 6 casas, como hoje.

Com Φ = 0 (flag desligada, ou fora da vigência), essa conta vira a de hoje: vProd = AJ. A
implementação pode manter um caminho só (Φ = 0 quando a flag não vale), contanto que o teste de
D6 passe.

**Teste de referência:** o caso do item 64595 (memorial, seção 8), a partir de AD = 13,548751,
M = 21,50%, T = 12%, CBS = 10,40%, IBS = 0,10% e ST = 4,895854. O resultado esperado é:
- AK = 18,0018;
- vProd = 20,7119;
- ST = 5,4050;
- preço = 28,0071;
- margem sobre o vProd = 21,50%.

## Tela

- **Filtros:** uma caixinha ao lado do cenário, marcada ao abrir.
  - Rótulo: "ICMS sobre a CBS (lei MG)".
  - Dica, em `title`: "Lei MG a partir de 2027: a CBS entra na base do ICMS e do ST. Desmarque
    para calcular sem o ICMS sobre a CBS (como se o PLP 16/2025 fosse aprovado)."
  - Nos cenários em que a flag não vale (2026 e 2033), a caixinha fica desabilitada, com a dica
    dizendo por quê.
- **A flag vale para tudo que a tela calcula:** a grade, o quadro do produto, o carrinho, a
  alteração do pré-pedido, o termo e o relatório. Ela mora no mesmo lugar do cenário escolhido
  (o estado em memória do `useCenariosReforma`), mas sem ir para as preferências salvas.
- **Memória de cálculo do produto** (quadro): com a flag valendo, mostra os subitens do modo 2,
  como no memorial:
  - margem base;
  - ajuste SEF/MG;
  - base do ICMS;
  - ICMS;
  - vProd;
  - ST ajustado.
- **Termo e relatório impressos:** uma linha junto do cenário, com um destes dois textos:
  - "Com ICMS sobre a CBS (lei MG)";
  - "Sem ICMS sobre a CBS".
- Tudo funciona nos dois temas.

## Fora do escopo

- Os modos 1 e 3. A planilha do memorial tem os três, mas aqui só entra o modo 2.
- Bonificação (tópico 6): fica para depois, como já decidido.
- Mudar o arredondamento: CBS e IBS continuam em 4 casas e o preço em 6.
- Vigência por UF: a base é MG. Outra UF é outro trabalho.

## Documentação

- `CALCULADORA_RTC.md`: a seção da flag, com a conta acima e as decisões.
- `DIVERGENCIAS.md`: não entra. O preço novo não existe na 9815, então não há número da 9815
  para divergir.

## Testes

- Novo teste da conta, com o caso 64595 (valores acima).
- Teste de D6: com a flag desligada, os casos de hoje dos testes da Reforma dão o mesmo
  resultado.
- Teste de D4: no 2026 e no 2033, a flag ligada não muda nada.
- Teste de D com valor ≤ 0: sem preço, motivo "indice".
- tsc e eslint zerados.
