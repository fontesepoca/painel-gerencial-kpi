# Autenticação e permissões

> **Estado em 16/09/2026:** levantamento fechado, **login funcionando ponta a ponta** — API,
> BFF, tela de entrada e tela inicial. Falta ligar o `[Authorize]` nas rotas do DRE e exigir as
> filiais do token na apuração.
>
> O código só começou depois do levantamento inteiro, de propósito: ele mudou o desenho três
> vezes — a tabela de permissão inacessível, a 9995 virando 9815, o controle 46 —, e cada
> mudança teria virado reescrita.

A versão web reaproveita **o cadastro de acesso do Winthor**: as mesmas pessoas, as mesmas
senhas, as mesmas filiais. Ninguém cria conta, ninguém escolhe senha nova, e quem sai da
empresa some dos dois lugares ao mesmo tempo. O preço é herdar as decisões do Winthor, e
algumas delas nós escolhemos **não** herdar — cada uma está registrada abaixo com o motivo.

## O que o banco disse

Levantado nas dc29 a dc31, com o Gabriel executando as consultas. Nunca conectamos no Oracle.

| | |
|---|---|
| Usuário da API | **`EPCTI` desde 22/12/2026** (decisão do Gabriel), dono de schema: `SELECT`, `INSERT`, `UPDATE` e `DELETE` em ~1.212 objetos, `ALTER SYSTEM`, `CREATE`/`DROP PUBLIC SYNONYM`, `SELECT ANY DICTIONARY`. Até 21/12/2026 era o `EDI`, com **58 privilégios, todos `SELECT`** (mais `EXECUTE` no `DECRYPT`), trocado porque não enxergava tabelas da consulta principal da Rentabilidade (ORA-00942) |
| Tabelas de permissão | `PCCONTRO` (rotina), `PCCONTROI` (controle), `PCLIB` (filiais) |
| Como elas chegavam ao `EDI` | sinônimo no `EDI` sobre a tabela em `EPOCA` — liberadas em 15/09/2026 |
| Verificação de senha | `EPCTI.DECRYPT(SENHABD, USUARIOBD)`, idêntica à `EPOCA.DECRYPT` nas 5.583 senhas |
| Tamanho | `PCCONTRO` 184.739 · `PCCONTROI` 377.190 · **`PCLIB` 8.478.079** |

**Com o `EPCTI`, o banco não impede mais a escrita.** A garantia de que a API só lê passa a
estar no código — consultas só de leitura, valores do usuário por bind ou validados antes de
virar literal — e na revisão de cada mudança.

**A regra que este levantamento cobrou três vezes:** `ALL_OBJECTS` vazio aqui **nunca é
resposta, é pergunta**. Foi falta de privilégio nas três, e cada uma custou um ciclo de ida e
volta. Antes de concluir que um objeto não existe, confirme com quem enxerga o schema.

**A rotina 9995 não é uma tela Delphi.** Ela e as vizinhas (9996–9999) têm `ROTINAWEB = 'S'` e
existem para pendurar permissão dos painéis web da casa — `PAINEL WEB GERENCIAL`,
`VENDAS WEB`, `PAINEL WEB LOGISTICA`, `PAINEL WEB E-COMMERCE`, `PAINEL WEB GRUPO`. Não há
executável que "defina" controles nelas, então o número livre é livre de verdade.

**Descrição de `CODCONTROLE` não existe no banco.** A `PCROTINA` tem 28 colunas e nenhuma
sobre controle; o único registro de que um controle existe é a linha de permissão de alguém em
`PCCONTROI`. O significado de cada número vive na **rotina 530**, na tela — é de lá que tem de
vir o número da guia DRE, e é por isso que este documento registra qual escolhemos e por quê.

## A permissão: a da própria 9815

**Decisão do Gabriel em 16/09/2026.** A web lê a permissão que já existe na rotina **9815,
guia DRE** — a mesma que o Winthor consulta para abrir a tela Delphi. Quem usa a rotina hoje
entra na web sem cadastro nenhum.

O ganho maior não é evitar o cadastro: é que **quem perde o acesso na 9815 perde na web no
mesmo instante**. Acesso que mora em dois lugares é acesso que alguém esquece de revogar em
um deles, e o esquecido é sempre o que ninguém olha.

A regra, inteira:

```
PCEMPR    NOME_GUERRA preenchido, SENHABD preenchida, SITUACAO = 'A'   →  ENTRA

PCCONTRO  (9815, ACESSO = 'S')           ┐
PCCONTROI (9815, controle 3, ACESSO='S') ├─ as três juntas  →  ABRE O DRE
PCLIB     (CODTABELA = 1), ao menos uma  ┘
```

### Login por tela — 21/12/2026

A claim `rotina` passou a carregar o nome da **tela**, e a 9815 tem duas, cada uma com os seus
controles em `PCCONTROI` (todas exigem também a 9815 em `PCCONTRO` e ao menos uma filial no
`PCLIB`):

| Tela | Valor da claim `rotina` | Política | Controles (`PCCONTROI`, 9815) |
|---|---|---|---|
| DRE Gerencial | `9815` | `rotina-9815` | **3** — GUIA 4-DRE |
| Rentabilidade | `9815-rentabilidade` | `rotina-9815-rentabilidade` | **2** — aba 2-Vendas **E 19** — sub-aba 2.3-Rentabilidade |

A Rentabilidade exige os **dois** controles, como a tela Delphi (UBase.pas:26391-26394): só a
aba 2 sem a 2.3, ou o contrário, não abre. O 2 e o 19 vêm da tela da rotina 530, como o 3. Quem
decide é `TelasDaSessao.De` (testado na `rt02`); o log do login diz qual condição faltou.
No front, `ROTINA_RENTABILIDADE` e o módulo **Vendas** do menu (`lib/navegacao.ts`).

### Permissão não barra o login — 18/09/2026

As duas metades acima eram uma só até 18/09: quem não tinha a 9815 era **recusado no login**
e lia *"Você não tem acesso ao DRE Gerencial"*.

**O problema era o lugar da mensagem, não o texto.** A pessoa digitava usuário e senha
corretos, o sistema a reconhecia, e ela recebia de volta a mesma tela de login com uma frase
em vermelho — onde a única ação possível era fechar a aba. Quem lê uma recusa numa tela de
login entende "errei a senha", e tenta de novo.

Agora **autenticar e poder abrir são coisas separadas**:

| | |
|---|---|
| Autenticar | senha certa e `SITUACAO = 'A'`. Só isso |
| Abrir o DRE | as três condições de permissão, juntas |

Quem entra sem nenhuma rotina vê a tela inicial dizendo que não há nada ali, e a quem pedir.
Sem detalhe técnico na tela: `guia 4-DRE` e `PCLIB` não são acionáveis por quem lê, e quem
precisa desses nomes é o setor de TI — que os encontra no **log da API**, gravados no momento
do login com qual das três condições faltou.

**A filial entrou no mesmo balaio.** Ter permissão e nenhuma filial dá no mesmo resultado
prático — o filtro abre vazio e a primeira apuração falha com uma mensagem que não explica
nada. Do lado de quem usa, os três casos são "não dá para abrir"; a distinção fica no log.

A sessão passou a carregar `rotinas`, uma lista de códigos do Winthor — `9815` é o DRE. É
lista, e não um `podeVerDre`, porque a próxima rotina obrigaria a mudar contrato, BFF e tela
de uma vez; assim ela entra acrescentando um código. A lista vai também como claim no token,
para a API poder recusar quando o `[Authorize]` existir.

**A rota está fechada por um layout de servidor** em `app/dre-gerencial/layout.tsx`, e não
pelo `proxy.ts`: o proxy roda num bundle separado e só enxerga se o cookie existe, não o que
há dentro da sessão. Quem não pode abrir é devolvido à tela inicial **em silêncio** — uma
página de "acesso negado" só confirmaria que a rota existe.

Conferido na [dc55](../rotinas/9815-dre-gerencial/validacao/dc55_permissao_nao_barra_o_login.mjs) e testado pelo Gabriel
com dois usuários, um com permissão e um sem, inclusive pela URL digitada à mão.

O **3** veio da tela da rotina 530 em 16/09/2026 — `GUIA 4-DRE`, entre os 43 controles da
9815. Registrado aqui porque o banco não guarda essa descrição: em `PCCONTROI` ele é só o
número 3.

### Quantas pessoas isso dá

Medido pela [dc39](../rotinas/9815-dre-gerencial/validacao/dc39_permissao_da_9815.sql) em 16/09/2026:

| | |
|---|---|
| Podem **abrir a rotina** 9815 (`PCCONTRO`) | 545 de 551 |
| Têm o **controle 3** liberado | **37** — e 126 com ele explicitamente negado |
| Rotina **e** controle | 36 |
| **Entram de fato**, depois de nome de guerra, senha e situação | **28** |

São **28 pessoas no primeiro dia**. É o número a usar para dimensionar qualquer coisa —
sessões simultâneas, cache, carga no Oracle.

A restrição real mora no controle 3, não na rotina: quase todo mundo pode abrir a 9815, e a
guia DRE é de poucos. Reaproveitar essa permissão herda um recorte que alguém já pensou — é o
argumento mais forte a favor da decisão de 16/09/2026, e não tinha como ser previsto antes de
medir.

Das 36, **todas têm nome de guerra e senha**: a regra de `NOME_GUERRA` não custa ninguém aqui.
As 8 que sobram caem **só** pelo filtro de situação — ver a ressalva abaixo.

> **A 9815 é tela Delphi mesmo:** `ROTINAWEB` vazio e `ROTINA = 'epcde9815h'`, com 415.992
> execuções acumuladas. O `DTULTUTILIZACAO` diz 16/05/2023, o que não bate com uma rotina em
> uso diário — o campo parou de ser atualizado em algum momento. Não confie nele para medir
> uso.

**Nada é cadastrado por nós.** Some a rotina 530 do caminho, e some junto o risco de escolher
um `CODCONTROLE` que colidisse com outra coisa.

> **O que esta decisão substituiu.** Até 16/09/2026 o plano era criar os controles 2 e 3 na
> rotina 9995 (`PAINEL WEB GERENCIAL`), com o 3 separando o duplo clique do acesso à tela.
> Aquele desenho dependia de a 9995 ser rotina **web**, sem executável que definisse controles
> — o que a dc31 confirmou. Ele continua sendo o plano B se a 9815 não tiver um controle que
> corresponda à guia DRE.

### O controle 46 fica de fora — decisão, não esquecimento

A mesma tela da 530 mostrou um segundo controle com "DRE" no nome:

> **46 — Permite visualizar Lucratividade no DRE**

**Decisão do Gabriel em 16/09/2026: o login olha só o controle 3.** O 46 não entra.

A consequência, escrita para ninguém precisar deduzi-la: a 9815 esconde alguma coisa de quem
não tem o 46, e **a nossa tela não esconde**. Quem tiver a guia sem a lucratividade vai ver na
web o que não vê no Winthor — se é que a tal lucratividade está na parte que migramos, o que
não sabemos: não há uma única menção a ela no levantamento, no código ou nas planilhas de
conferência.

Por que isso é aceitável aqui: o 46 controla **o que aparece dentro da tela**, não quem entra
nela. Tratá-lo exigiria mapear qual pedaço do nosso DRE corresponde a ele — trabalho que
começa por descobrir o que ele significa — e o acesso à tela, que é o que o login precisa
resolver agora, já está resolvido pelo 3.

**O tamanho medido, depois da decisão:** a dc39 §6 contou. Entre quem tem senha e está ativo,
**25 têm a guia e a lucratividade, e 3 têm a guia sem ela** — `ADILES`, `CELIOPEREIRA` e
`WANDER`. (Outras 10 têm a lucratividade sem a guia, o que não nos afeta: sem o controle 3 não
entram.)

Ou seja: **três pessoas de vinte e oito**, mais de 10% de quem entra no primeiro dia, veriam na
web algo que o Winthor não lhes mostra — supondo que a lucratividade esteja na parte que
migramos, o que continua desconhecido. Não é um caso teórico, como pareceu quando a decisão foi
tomada; é uma lista de três nomes. O registro fica aqui para a decisão poder ser revista com o
número à vista.

### A segunda permissão: reduzir a margem — 22/12/2026

```
PCCONTROI (201, item 17, ACESSO='S')  →  PODE REDUZIR A MARGEM no simulador de preço
```

"Gravar com margem reduzida", item 17 da rotina 201 (o nome é da tela da 530, informado pelo Gabriel). É lida
no login, na mesma consulta da 9815, e muda o que a pessoa faz **dentro** de uma tela, não quais telas ela abre:

- vai em `Permissoes` do usuário e na claim `permissao` do token, com o código **`201/17`**
  (`PermissoesDoWinthor.cs`; no front, `lib/travaDaMargem.ts`). A próxima permissão de item entra nessa lista;
- **só o item é exigido.** A rotina 201 na `PCCONTRO` não entra na conta: "não estamos substituindo a 201,
  apenas complementando" (Gabriel, 22/12/2026). É a diferença para o DRE;
- a falta dela não barra o login nem o simulador;
- cada base tem a sua, e uma mudança no WinThor vale no próximo login;
- a sessão sem o campo continua valendo, com a margem travada. Encerrá-la deu um laço no login no mesmo dia: o
  Next, no ar desde antes da mudança, criava a sessão sem o campo, e a página seguinte a derrubava. Ao subir esta
  versão, reinicie a API **e** o front.

A regra e a conferência na gravação estão na
[spec](../superpowers/specs/2026-12-22-simulador-trava-da-margem-design.md). Testes: `tb4` (login e token), `tb2`
(a troca de base). Quantas pessoas têm: `sp93`.

### O que ainda não sabemos

**Os outros 41 controles.** O filtro da 530 foi a palavra "DRE", e a 9815 tem 43 controles.
Pode haver outro que afete a guia sem ter "DRE" no nome — algo como "permite visualizar custo"
ou "permite exportar". Pela mesma decisão acima, nenhum deles entra no login; isto fica
anotado como o lugar por onde a web pode mostrar mais que o Winthor, não como pendência.

**Se o duplo clique tem controle próprio.** A decisão anterior o separava porque ele mostra
cliente, nota e lançamento individual — outro nível de exposição que o total de uma linha — e
custa de segundos a minutos de Oracle por clique. Reaproveitando a 9815, essa separação só
existe se o Winthor já tiver um controle para isso. Se não tiver, **quem abre o DRE detalha**,
e isso fica registrado aqui como consequência aceita, não como esquecimento.

## O que decidimos NÃO herdar do painel antigo

Três comportamentos do `old-verify-client.sql` que reproduzir seria copiar o defeito junto.

### 1. O login identifica só por `NOME_GUERRA`

O painel antigo aceita `NOME_GUERRA` **ou** `NVL(CODBARRA, MATRICULA)`. Isso produz **44 casos
em que o mesmo texto casa duas pessoas diferentes** — `774` é o nome de guerra de uma e a
matrícula de outra, e `1002915` é o espelho exato do mesmo par. Em muitos desses casos as duas
têm senha.

Aceitar só o nome de guerra elimina a colisão na origem, em vez de desempatá-la.

*Custo:* quem não tem `NOME_GUERRA` preenchido perde o caminho de entrada. Medido pela dc38.

### 2. Nada de `ROWNUM = 1` sem `ORDER BY`

O painel antigo resolve o empate pegando a primeira linha que o Oracle devolver — e sem
`ORDER BY` o Oracle não promete ordem nenhuma: a escolha pode mudar entre execuções, com o
plano ou a estatística.

O detalhe que quase passou: **esse `ROWNUM` roda antes da verificação de senha**. Quando duas
linhas casam e só uma tem senha, o sorteio pode devolver a que não tem — e a pessoa certa,
digitando a senha certa, não entra. O defeito é de indisponibilidade, não de invasão.

Se a dc38 confirmar que entre ativos com senha não há `NOME_GUERRA` repetido, o `ROWNUM` sai
do código **sem substituto**: não há empate para desempatar.

### 3. Só entra quem está com `SITUACAO = 'A'`

**Confirmada pelo Gabriel em 16/09/2026, depois de ver quem seria barrado.** Das 36 pessoas com
a 9815 e o controle 3, **oito ficam de fora, todas e somente por esta regra** — as 36 têm nome
de guerra e senha. São elas:

`ELIAS` · `HAFFES` · `HIAGO` · `LEONARDOVIEIRA` · `MARIACIVIS` · `MENDESS` · `RAYANES` ·
`WEBERTH.FONTES`

Duas ressalvas ficam registradas, porque a decisão foi tomada apesar delas e não por
ignorá-las:

- **`ELIAS` e `HAFFES` têm o Painel Gerencial (9995) liberado hoje** — estão entre as nove
  pessoas com acesso a ele.
- **O cadastro se contradiz.** Nenhuma das oito tem `DTDEMISSAO` ou `OBSINATIVO` preenchido, e
  em três casos (`ELIAS`, `HIAGO`, `WEBERTH.FONTES`) o campo `SITUACAO_CCW` diz `'A'` enquanto
  o `SITUACAO` diz `'I'`.

Se alguma dessas pessoas precisar entrar, o sintoma será **"seu cadastro está inativo"** na tela
de login — a mensagem própria existe justamente para esse diagnóstico ser imediato, em vez de
virar "esqueci minha senha". A correção é no cadastro do `PCEMPR`, não no código.

O assunto foi encerrado a pedido do Gabriel; a dc38 §1 e §1.1 continuam no repositório para
quem precisar reabri-lo.

O painel antigo não filtra nada: a única condição é a senha bater. Hoje **3.072 pessoas
inativas com senha entrariam**. `DTDEMISSAO` não serve de filtro — tem 22 linhas preenchidas na
base inteira.

Quem for barrado vê **"seu cadastro está inativo"**, não "senha incorreta". A distinção não é
gentileza: sem ela a pessoa tenta de novo achando que errou a digitação, e depois liga.

Pelo mesmo motivo, quem não tem senha cadastrada (**2.810 pessoas**, de 8.393) vê *"você não
tem senha cadastrada"*. Sei que isso contraria o conselho de não revelar se o usuário existe;
aqui não vale, porque o sistema é interno, quem digita já é funcionário, e o painel antigo
nunca escondeu isso. O custo de 2.810 pessoas presas numa mensagem que não explica nada é
maior que o de um funcionário descobrir que uma matrícula não tem senha.

## O que está implementado

Back-end, em 16/09/2026. O front ainda não tem tela de login.

| Arquivo | O quê |
|---|---|
| `Infrastructure/Persistence/Queries/AutenticacaoQueries.cs` | as duas consultas, e as constantes `Rotina = 9815` / `ControleGuiaDre = 3` |
| `Domain/Entities/CredenciaisWinthor.cs` | o diagnóstico que o banco devolve |
| `Infrastructure/.../AutenticacaoRepository.cs` | leitura, e a recusa quando há homônimo |
| `Application/Features/Autenticacao/AutenticacaoService.cs` | a regra, na ordem das mensagens |
| `.../MotivoDaRecusa.cs` | os quatro motivos e o que a pessoa lê |
| `.../GeradorDeToken.cs` · `OpcoesDeToken.cs` | emissão do JWT |
| `Configurations/AutenticacaoConfiguration.cs` | validação do token nas requisições |
| `Controllers/AutenticacaoController.cs` | `POST /api/auth/login` · `GET /api/auth/eu` |

**A senha é conferida dentro do Oracle.** O `DECRYPT` devolveria a senha em texto, e trazê-la
para a aplicação a colocaria na memória do processo — num objeto que pode acabar num dump ou
num log de exceção. O que atravessa a fronteira é um `'S'` ou `'N'`.

**Uma consulta só, com diagnóstico.** Senha, situação, rotina e controle vêm juntos em colunas
separadas. É o que permite as quatro mensagens distintas sem quatro idas ao banco.

**Homônimo não é desempatado: é recusado.** Se `NOME_GUERRA` trouxer duas linhas, ninguém
entra. O banco não sabe qual das duas está digitando, e escolher seria entregar a conta de
alguém. Hoje não acontece (dc31), e é por ser raro que precisa estar tratado — quando
acontecer, ninguém vai lembrar desta decisão.

**Configuração:** a seção `Jwt` do appsettings. A chave tem mínimo de 32 caracteres e é
validada **no boot** — chave ausente descoberta no primeiro login vira um 500 numa tela de
login, e ninguém liga isso a uma variável esquecida no deploy. Formato em
`appsettings.example.json`; gere a sua com `openssl rand -base64 48`.

### Conferido contra a API no ar

Em 16/09/2026, com o Gabriel executando o login real (a senha dele nunca passou por aqui):

| Caso | Resposta |
|---|---|
| Login e senha corretos | `200` · token + as **10 filiais**, idênticas às que a dc31 previu |
| `GET /eu` com o token | `200` · matrícula, nome, nome de guerra e as mesmas 10 filiais |
| `GET /eu` sem token | `401` · *"Sessão expirada ou ausente. Entre novamente."* |
| `GET /eu` com o token adulterado num caractere | `401` — a assinatura pega |
| Usuário inexistente | `401` · mensagem de credenciais |
| Usuário real, senha errada | `401` · **a mesma** mensagem, como deve ser |
| Campo em branco | `400` · *"Preencha o usuário e a senha."* |

Os dois casos de credencial devolvem texto idêntico de propósito: distingui-los transformaria
a tela num verificador de quem trabalha na empresa.

**A forma do `NOME_GUERRA`, medida depois (dc38 §5).** Entre 2.510 ativos com senha: nenhuma
minúscula, nenhum caractere fora do ASCII, e **um** com espaço — a matrícula 164, gravada como
`"CAR 108-109  "`, com dois espaços no fim.

Ela não está entre as 28, então não afeta ninguém hoje. Mas comparada com a coluna crua, quem
digitasse esse nome não casaria com nada e leria *"usuário ou senha incorretos"* — o pior
diagnóstico possível, porque manda a pessoa mexer na senha para resolver um problema de
cadastro. A consulta passou a comparar `UPPER(TRIM(NOME_GUERRA))`: o `TRIM` resolve o caso
existente, e o `UPPER` cobre a minúscula que hoje não existe e amanhã alguém cadastra.

*(Este projeto já perdeu meio dia com um espaço não separável num nome de conta do DRE — uma
string que parecia certa em todo log e não casava com nada. Procurar por espaço antes de
confiar numa comparação de texto virou reflexo daquele dia.)*

## O BFF, a tela de login e a tela inicial

Front, em 16/09/2026.

| Arquivo | O quê |
|---|---|
| `lib/servidor/sessoes.ts` | o Map de sessões e o identificador opaco |
| `lib/servidor/limiteDeTentativas.ts` | freio de força bruta |
| `lib/destinoSeguro.ts` | valida o caminho de volta |
| `app/api/sessao/route.ts` | `POST` entra · `GET` quem sou · `DELETE` sai |
| `proxy.ts` | desvia quem chega sem cookie |
| `app/login/` | a tela e o formulário |
| `components/login/CeuDeEstrelas.tsx` · `lib/ceuDeEstrelas.ts` | o fundo |
| `app/page.tsx` | a tela inicial com os atalhos |
| `components/layout/MenuDoUsuario.tsx` · `hooks/useSessao.ts` | quem está logado, no canto superior direito |

**O menu do usuário é um só para as duas telas.** Ele busca a sessão sozinho em vez de
recebê-la por propriedade: assim não existe uma tela dizendo uma coisa e outra dizendo outra,
e a terceira rotina não vai exigir que alguém lembre de passar o usuário por mais um nível de
componentes. O painel mostra **matrícula e filiais** porque é o que decide o que a pessoa
consegue apurar — quando alguém reclama que "a filial 12 não aparece", é o primeiro lugar a
olhar, sem abrir o Winthor.

**O navegador nunca vê o token.** Ele manda usuário e senha para `/api/sessao`, que fala com a
API e guarda o JWT na memória do Next; de volta vai só um identificador de 256 bits em cookie
`HttpOnly`, `SameSite=Lax`. É `randomBytes(32)` e não `randomUUID`: um UUID v4 tem 122 bits e
estrutura conhecida, e esse identificador é a única coisa entre um estranho e a sessão de
alguém.

**Reiniciar o Next derruba as sessões** — aceito em 14/09/2026. Com 28 pessoas e um servidor
só, é um login a mais de vez em quando. Se houver mais de uma instância, `sessoes.ts` é o
arquivo que vira Redis, e é por isso que ele é a única porta de entrada para a sessão.

**O `proxy.ts` é uma verificação otimista.** Ele só olha se o cookie existe: roda antes da
aplicação, num bundle separado, e não enxerga a memória onde as sessões vivem — a própria
documentação do Next diz que ele não serve como gestão de sessão. Quem confere de verdade é o
`/api/sessao` e os componentes de servidor. Um cookie forjado passa pelo desvio e encontra uma
página que o manda de volta.

> **Em Next 16 o arquivo chama-se `proxy.ts`.** O `middleware.ts` está depreciado — mesma
> função, nome novo.

**O caminho pedido volta depois do login.** Quem tenta `/dre-gerencial` sem sessão vai para
`/login?destino=%2Fdre-gerencial` e, ao entrar, cai onde queria. Esse caminho vem da URL, então
é texto de quem chegou: `destinoSeguro` aceita só caminhos internos. Sem isso, um link
`/login?destino=https://sitequalquer.com` transformaria a nossa tela de login num trampolim —
a pessoa digita a senha da Época e é despejada num site estranho já confiando no que vê.

**Freio de tentativas:** 10 por janela de 5 minutos, por IP **e** nome digitado. Só por IP, um
escritório atrás do mesmo NAT se trancaria junto; só por nome, quem conhece vários nomes
contorna trocando de alvo. A contagem sobe antes de consultar o banco, senão quem dispara mil
requisições sem ler as respostas passa livre.

### O fundo de estrelas

O Época Analytics faz isso com Three.js, `UnrealBloomPass` e mais três shaders, carregados de
`unpkg.com` em tempo de execução dentro de um iframe — 404 linhas. Bonito, e com três coisas
que não queremos herdar: um script de terceiro baixado toda vez que alguém abre a tela de
**senha** (quem controlar aquele domínio controla a página), um contexto WebGL com
pós-processamento para desenhar pontos, e código que nenhum teste alcança.

Aqui são pontos num canvas 2D, e nada sai da nossa origem. A aritmética está em
`lib/ceuDeEstrelas.ts`, sem React e sem canvas, e é isso que permite testá-la — a dc40 roda
dez minutos de animação em milissegundos e confere que nenhuma estrela escapou.

**O campo se move sozinho** desde 16/09/2026, a pedido do Gabriel: antes as estrelas só
desciam, e uma da frente levava mais de um minuto para atravessar a tela — sem mexer o mouse,
ela parecia parada. Trocar isso não foi questão de velocidade, e sim de **perspectiva**: cada
estrela tem uma profundidade que diminui com o tempo, e a posição na tela é a projeção dela.
Quanto mais perto, mais longe do ponto de fuga, maior e mais brilhante. Elas nascem no meio,
aceleram para as bordas e passam.

O ponteiro move o **ponto de fuga**, e não as estrelas: a sensação é de virar o rosto enquanto
se atravessa o campo, em vez de empurrar pontos para o lado.

Três calibragens que só apareceram medindo, e estão nos comentários com o número que as
motivou: a semeadura criava estrelas já fora do quadro (treze de quarenta morriam no primeiro
avanço); quem sai pela borda precisa ser reciclada, senão o campo vai ficando ralo; e a
densidade teve de subir, porque com perspectiva boa parte das estrelas está sempre fora da
vista ou tênue demais para contar.

O campo **para** quando a aba sai de foco, e **não se move** para quem pediu
`prefers-reduced-motion` (o parallax continua, porque é movimento que a pessoa provocou com o
próprio mouse). A tela de login é sempre escura, nos dois temas: o campo de estrelas
desapareceria no tema claro, e adaptá-lo seria inventar um segundo efeito para uma tela que se
vê por dez segundos.

### Conferido na tela

`/dre-gerencial` sem sessão desvia para `/login?destino=%2Fdre-gerencial`; a mensagem da API
chega à tela e a senha é limpa; o parallax responde ao ponteiro (medido pelo centro de massa
do canvas, não no olho); a 11ª tentativa seguida recebe `429`; a tela cabe em 375px e continua
escura com o tema claro ligado. Console sem erros.

A [dc40](../rotinas/9815-dre-gerencial/validacao/dc40_login_e_ceu.mjs) cobre as partes que erram em silêncio, com 45
asserções: as formas de escapar do site pelo `destino` e a aritmética do céu — inclusive que
60 Hz e 144 Hz percorrem o mesmo caminho em um segundo.

### A base de dados da sessão

O login pede **base** (`Epoca`, `MinasRural`…), a lista vem de `GET /api/auth/bases`, e o JWT
carrega o claim `base`. A identidade passa a ser o par **(base, matrícula)**: a 144 da Época
e a 144 do Minas Rural são pessoas diferentes. Token sem o claim, ou de uma base que saiu da
configuração, é recusado com *"Sua sessão é anterior a esta atualização. Entre de novo."* — e o
BFF encerra a sessão em memória, para o navegador não ficar com cookie vivo e sessão morta.
Banco da base fora do ar é **503**, nunca "senha incorreta". Trocar para uma base em que a
senha é outra exige novo login; com a mesma senha, ver a seção seguinte.

### Troca de base sem novo login — 26/10/2026

Pedido do Gabriel: quem entra numa base e tem o mesmo usuário e a mesma senha na outra troca
de base pelo menu do usuário, sem digitar a senha de novo. Especificação em
[2026-10-26-troca-de-base-design.md](../superpowers/specs/2026-10-26-troca-de-base-design.md).

**No login.** Depois de a base escolhida aprovar a senha — nunca antes, para quem erra a senha
não gerar tentativa na outra base —, `AutenticacaoService.ConferirOutrasBasesAsync` confere a
MESMA senha, com a mesma consulta, em cada outra base, em paralelo, com teto de 5 s por base.
Para cada base aprovada sai um token próprio, com a matrícula, as filiais e as rotinas DELA:
`LoginResponse.OutrasBases`.

**No BFF.** A sessão guarda um token por base e qual está ativa (`lib/servidor/sessoes.ts`).
`lerSessao` continua devolvendo o token e o usuário da base ativa — o proxy das rotas do DRE
não mudou —, mais a lista `trocas` (base e rotinas, **sem token**), que o `GET /api/sessao`
entrega ao navegador. `POST /api/sessao/base` com `{ base }` troca a base ativa; não chama a
API nem pede senha, e recusa base que não está guardada na sessão.

**Na tela.** Um botão à vista no cabeçalho (`BotaoTrocaDeBase`), no desenho dos interruptores
de tema e de leitura, com o ícone de setas opostas e "Trocar para {base}". Aparece
conforme a rotina aberta (`lib/trocasDeBase.ts`) e, ao trocar, recarrega a página do zero na **raiz da rotina** — não na
subrota: o detalhamento mostra o que ficou guardado no navegador, e recarregá-lo poria números
da base anterior sob a sessão nova. Pelo mesmo motivo a página de detalhamento só exibe o que
foi guardado na base da sessão (`daBaseDaSessao`, falha fechada).

**As outras abas.** A base ativa é da sessão, não da aba. Quem troca avisa as outras abas do
navegador por `BroadcastChannel` (`avisarTroca`/`ouvirTrocas`), e elas recarregam — sem isso, a
outra aba continuaria dizendo "Época" e chamando a API com o token do Minas Rural.

**O teto vale também para o driver síncrono.** A conferência de cada outra base roda em
`Task.Run`: a parte síncrona da abertura de conexão (DNS, TCP para host que descarta pacotes)
prendia o login antes de o teto começar a contar — 10 s num teto de 5, no cenário F2 da `tb1`.

| # | Regra |
|---|---|
| R1 | Uma outra base entra na lista se, **nela**, a senha confere, o cadastro está ativo e há ao menos uma rotina. |
| R2 | A base escolhida segue as regras do login de sempre, inclusive entrar sem rotina (18/09/2026). |
| R3 | Falha de outra base — fora do ar, lenta, erro — tira ela da lista e nunca derruba o login. O log leva só o id da base e o tipo do erro. |
| R4 | Com uma rotina aberta, só aparece a base que tem aquela rotina; na tela inicial, toda base da lista. |
| R5 | A troca só usa token já guardado na sessão; base forjada no corpo é recusada (400). |
| R6 | Os tokens nascem juntos no login; a sessão vale até o primeiro vencer, e trocar não a estende. |
| R7 | "Sair" apaga a sessão com todas as bases. |
| R8 | A senha nunca é guardada nem logada; o token nunca sai do servidor. |
| R9 | Mudança de permissão no Winthor só aparece no próximo login, como antes. |

O log de login diz em quais outras bases o login valeu: `Também vale em: MinasRural` (ou
`nenhuma`).

Provas, todas sem banco, rodadas da raiz:

```bash
dotnet run docs/plataforma/validacao/tb1_outras_bases_no_login.cs -p:BaseOutputPath="$TEMP/tb1/"
```

```bash
node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/tb2_troca_no_bff.mjs
```

```bash
node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/tb3_trocas_na_tela.mjs
```

A `tb1` cobre R1–R3 com um repositório falso (senha diferente, inativo, sem rotina, base fora
do ar, base pendurada que ignora o cancelamento, base que trava antes de devolver a Task, senha
errada na escolhida); a `tb2`, R5–R7 sobre o `sessoes.ts` real; a `tb3`, R4.

### O que ainda não está ligado

**As rotas do DRE exigem sessão desde 07/10/2026** — `[Authorize]` no `DreGerencialController`.
O navegador não manda token (ele não o tem): as chamadas passam pelo BFF, em
`app/api/[...caminho]/route.ts`, que anexa o JWT da sessão. O proxy usa `node:http` e não
`fetch` porque uma apuração leva até 407 s e o `fetch` do Node corta em 300 s; e repassa só
`dre-gerencial/*` e `health/*` — **`/api/auth/*` não passa**, para o navegador não chamar o
login da API pulando o freio de tentativas. Ver [BIFURCACAO_DE_BASES.md §4.1](BIFURCACAO_DE_BASES.md).

**A apuração aceitava qualquer filial** que o corpo da requisição pedisse, até 08/12/2026: a
tela só oferecia as da pessoa, mas a chamada montada à mão alcançava as outras. **Fechado em
08/12/2026:** todo controller de dados leva `[FiliaisDaSessao]`, um filtro de ação que confere
todo pedido que implementa `IPedidoComFiliais` (hoje `DespesasFiltroDto`, `DetalheFiltroDto` e
`LoteFiltroDto`) contra as claims `filial` do token. Filial de fora dá
**403** com o envelope de sempre, nomeando só as filiais recusadas ("Você não tem acesso à filial
25…"). A comparação normaliza como o front (`normalizarCodigo`): `"07"` e `"7"` são a mesma.
Lista vazia passa adiante — quem responde é a validação do serviço, com 400. Uma rota nova com
filiais fica coberta só se o DTO declarar a interface; o `dc118` falha se algum não declarar.

**O bloqueio de permissão era só de TELA até 08/12/2026.** Desde 18/09 quem não tem a 9815 não
alcançava `/dre-gerencial` pelo navegador, mas quem montasse a chamada a
`/api/dre-gerencial/apuracao` à mão alcançava os dados. **Fechado em 08/12/2026:** o
`DreGerencialController` — e todo controller que servir os números da 9815, como o do dashboard
do DRE — leva `[Authorize(Policy = Politicas.DreGerencial)]`, que exige a claim `rotina` = `9815` do token. Sem
ela a API responde **403**, com o envelope de sempre ("Você não tem acesso a esta rotina. Peça a
liberação no Winthor e entre de novo."), e o BFF repassa sem encerrar a sessão — a pessoa
continua logada, só não abre o DRE. A claim nasce no login das mesmas três condições da tela, e
mudança no Winthor vale no próximo login (R9). Prova:
[dc118](validacao/dc118_trava_da_9815_na_api.cs) — a política com a configuração de verdade, o
token emitido pelo `GeradorDeToken` e, por reflexão, **todo** controller fora da lista dos
abertos (`Autenticacao`, `Health`, `Preferencias`) com política, filtro de filiais e nenhuma ação
anônima. Um controller novo que esqueça a trava derruba o dc118.

## Desenho da sessão

Decidido em 14/09/2026, antes do levantamento, e nada no banco o contradisse:

- **JWT próprio**, emitido pela nossa API sobre a senha do `PCEMPR`. Sem provedor externo.
- **O navegador guarda só um ID opaco**, em cookie `HttpOnly`; o token fica no servidor Next,
  que funciona como BFF. Reiniciar o Next derruba as sessões — aceito pelo Gabriel.
- `Microsoft.AspNetCore.Authentication.JwtBearer` aprovado. Toda outra biblioteca ainda passa
  por aprovação.

**`PCLIB` nunca é lida inteira.** São 8,4 milhões de linhas; a leitura é sempre por `CODFUNC`,
com os índices que já existem. As filiais de cada pessoa saem daí, viajam no token e limitam a
apuração — na tela e, desde 08/12/2026, na API.

A função `FNC_CONCATENA_LISTA`, que a 9815 usa para montar a lista de filiais, **não** entra: o
`EDI` não tem `EXECUTE` nela, e a API monta a lista em C#.
