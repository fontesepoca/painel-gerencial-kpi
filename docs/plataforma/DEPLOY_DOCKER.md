# Deploy com Docker

Este roteiro sobe a API .NET 10 e o front Next.js 16 em uma VM Linux de teste.

## Arquivos

- `api-new-kpi/Dockerfile`: publica a API em Release e executa em `:8080` dentro do container.
- `client-new-kpi/Dockerfile`: gera build standalone do Next e executa em `:3000`.
- `docker-compose.yml`: sobe os dois serviços.
- `.env.docker.example`: modelo das variáveis de ambiente da VM, sem credenciais reais.

## Preparar a VM

Na VM, instale Docker Engine e Docker Compose Plugin. Depois envie o projeto para uma pasta do servidor.

No diretório raiz do projeto na VM:

```bash
cp .env.docker.example .env
nano .env
```

Preencha:

- `NEXT_PUBLIC_API_URL`: URL pública da API vista pelo navegador, por exemplo `http://192.168.0.227:5207`.
- `FRONTEND_ORIGIN`: URL pública do front, por exemplo `http://192.168.0.227:3000`.
- `ORACLE_EPOCA`: string de conexão do Oracle. Não commitar este valor. O usuário dela tem de ler as
  tabelas da Rentabilidade — ver "O usuário Oracle e a Rentabilidade", abaixo.
- `ORACLE_MINAS_RURAL`: string de conexão do Oracle do Minas Rural. Opcional: vazia, a base não
  aparece no login. Não commitar este valor.
- `JWT_CHAVE`: a chave que assina os tokens de login. **Obrigatória — sem ela a API não**
  **sobe.** Gere uma sua na VM e guarde só lá:

  ```bash
  openssl rand -base64 48
  ```

  Mínimo 32 caracteres; a API recusa menos que isso no boot. **Trocar a chave derruba todas
  as sessões abertas** — quem estiver logado precisa entrar de novo.

  Ela não tem valor padrão no `docker-compose.yml`, e isso é de propósito: uma chave de
  assinatura com fallback no compose seria uma chave versionada, e qualquer um que lesse o
  repositório poderia forjar um token.

Opcionais, com padrão já definido — só mexa se precisar:

- `GRAU_DE_PARALELISMO` (padrão `4`): processos que o Oracle usa na consulta de faturamento
  do DRE e da Rentabilidade. `0` desliga nos dois. Ver [PARALELISMO.md](./PARALELISMO.md).
- `COMPRESSAO_HABILITADA` (padrão `true`): compressão das respostas da API. Ver
  [COMPRESSAO.md](./COMPRESSAO.md).
- `RENTABILIDADE_PERCENTUAL_EM_PARALELO` (padrão `true`): na Rentabilidade, o %Desp roda junto
  da consulta principal. `false` desliga. Ver [PARALELISMO.md](./PARALELISMO.md).
- `RENTABILIDADE_MESES_PARA_PARALELIZAR` (padrão `3`): a partir de quantos meses o faturamento
  da Rentabilidade usa o paralelismo do Oracle. `0` desliga. Ver [PARALELISMO.md](./PARALELISMO.md).
- `RENTABILIDADE_PERIODOS_EM_PARALELO` (padrão `false`): na comparação de períodos, as consultas dos dois
  períodos rodam juntas. Só ligue depois de medir. Ver [PARALELISMO.md](./PARALELISMO.md).
- `RENTABILIDADE_LIMITE_DE_LINHAS` (padrão `100000`): quantas linhas uma apuração da Rentabilidade
  pode ter. Passou disso, ela para e a tela diz o que fazer (agrupar por menos campos, ou reduzir o
  período ou as filiais); nunca sai resultado cortado. Protege a memória da API e do navegador. `0`
  desliga; negativo impede a API de subir.
- `COLUNAS_CALCULADAS_EPOCA` e `COLUNAS_CALCULADAS_MINAS_RURAL` (padrão `false`): mostram as colunas
  calculadas da Rentabilidade naquela base. **Ligadas, gravam na `TAB_GER_FORMULA`, a mesma tabela da
  9815**: num servidor de teste que use o banco de produção, o que se cria ou apaga na web muda na 9815
  também. O usuário do Oracle tem de poder ler e gravar nela. No Minas Rural, confira antes se a tabela
  existe ([BIFURCACAO_DE_BASES.md](./BIFURCACAO_DE_BASES.md)). O padrão do compose ganha do
  `appsettings.json`: para ligar em definitivo, mude os dois (o `bf1` confere).

## Subir

```bash
docker compose up -d --build
```

Conferir logs:

```bash
docker compose logs -f api
docker compose logs -f client
```

Se o build do front falhar no `npm ci`, rode com saída completa:

```bash
docker compose build client --no-cache --progress=plain
```

### `npm ci` acusando lock fora de sincronia

```
npm error `npm ci` can only install packages when your package.json and
npm error package-lock.json are in sync.
npm error Missing: @emnapi/runtime@1.11.3 from lock file
```

**Instalar dependência no Windows poda o lock.** O `npm install` remove as entradas de
dependência opcional que não se aplicam à plataforma onde ele roda — foi o que aconteceu em
10/09/2026 ao instalar o `xlsx`, e as duas entradas de `@emnapi` saíram. No Windows nada
acusa: o `npm ci` local resolve a árvore sem elas. No Linux do Docker, onde
`@img/sharp-wasm32` as exige, ele recusa o lock.

**Como conferir antes de commitar** — a saída do próprio `npm install` avisa, e é a linha que
merece atenção:

```
added 2 packages, removed 2 packages, and audited 365 packages
```

Um `removed` que você não pediu é sinal de poda. Compare com o que estava no lock:

```bash
git diff client-new-kpi/package-lock.json | grep "^-.*node_modules/"
```

**Como validar de verdade.** Reproduzir com `--os=linux --cpu=x64` no npm do Windows **não
serve** — o teste passa com o lock quebrado. Só o Linux acusa:

```bash
docker run --rm -v "C:/caminho/para/client-new-kpi:/app" -w /app node:22-alpine npm ci --no-audit --no-fund
```

No Git Bash, `/app` é convertido para caminho Windows e o Docker recusa; rode isso no
PowerShell, ou com `MSYS_NO_PATHCONV=1`.

**Como corrigir** sem reinstalar tudo: devolver ao lock as entradas podadas, com o conteúdo
idêntico ao do último commit em que ele estava íntegro. É operação aditiva — nada de
sobrescrever o que o npm acrescentou.

Testar a API sem tocar no banco:

```bash
curl http://localhost:5207/api/health
```

Testar a conexão Oracle somente quando a string estiver configurada:

```bash
curl http://localhost:5207/api/health/oracle
```

Abrir o front:

```text
http://SEU_IP_OU_DOMINIO:3000
```

## Atualizar uma nova versão

```bash
git pull
docker compose up -d --build
docker compose logs -f --tail=100
```

## Mudar uma configuração da API em produção

**No container não se edita `appsettings`.** As páginas de [PARALELISMO](./PARALELISMO.md) e
[COMPRESSAO](./COMPRESSAO.md) explicam a reversão pelo arquivo, que é o caminho em
desenvolvimento; aqui o caminho é o `.env`.

O ASP.NET Core lê configuração em camadas, e variável de ambiente sobrepõe o
`appsettings.json` que está dentro da imagem. O separador de seção é **duplo sublinhado**:
`Oracle__GrauDeParalelismo` corresponde a `"Oracle": { "GrauDeParalelismo": ... }`.

Para desligar o paralelismo (no DRE e na Rentabilidade), por exemplo:

```bash
nano .env                      # GRAU_DE_PARALELISMO=0
docker compose up -d api       # recria o container da API com a variável nova
```

**Não precisa rebuild** — a imagem não muda, só o ambiente do container. E não precisa
derrubar o front.

Para conferir o que a API está usando de verdade:

```bash
docker compose exec api printenv | grep -E 'Oracle__|Compressao__|Rentabilidade__|Bases__'
```

Uma variável que não aparece aí não está valendo, e o container está rodando com o padrão
da imagem — que é o erro mais comum ao mexer nisso: editar o `.env` e esquecer o
`docker compose up -d`.

## O login em HTTP

**O cookie de sessão acompanha a conexão, não o ambiente.** Em http ele sai sem a marca
`Secure`; em https, com ela. Isso é automático e não precisa de configuração.

Vale saber porque o contrário derrubou o login em 18/09/2026: o código marcava `Secure`
sempre que `NODE_ENV` fosse `production`, e no container ele é. Com acesso por http, o
navegador **descartava o cookie sem avisar** — o login dava certo, a sessão era criada no
Next, o cookie sumia, e o proxy devolvia a pessoa para a tela de login. Na tela, parecia que
a página tinha recarregado.

**Quando houver proxy reverso com HTTPS na frente**, ele precisa mandar o cabeçalho
`X-Forwarded-Proto: https` — é por ele que o Next sabe que a conexão externa era segura,
já que a interna continua sendo http. E ele deve **sobrescrever** o cabeçalho, não repassar
o que veio de fora.

## Dois endereços para a mesma API

Isto confunde, e vale ler antes de mexer em URL.

| Variável | Quem usa | O que é |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | o **navegador** | endereço público, ex. `http://192.168.0.227:5207` |
| `API_URL_INTERNA` | o **servidor Next** | `http://api:8080`, o nome do serviço no compose |

As chamadas do DRE saem do navegador direto para a API, e para elas vale o endereço público.
Mas **o login não**: ele passa pelo BFF — o navegador manda usuário e senha para o Next, e é
o Next, de dentro do container, que chama a API. Esse caminho não deve sair para a rede do
host e voltar; os dois containers estão na mesma rede do compose, e `api` resolve direto.

`API_URL_INTERNA` já vem com `http://api:8080` no compose e não precisa entrar no `.env`.
Só mexa se a API deixar de ser um serviço deste mesmo compose.

## Observações

- `NEXT_PUBLIC_API_URL` entra no build do Next. Se trocar IP, domínio ou porta da API, rode `docker compose up -d --build client`.
- `appsettings.Development.json`, `appsettings.Production.json` e `.env*` não entram nas imagens.
- Em produção real, prefira colocar um proxy reverso com HTTPS na frente e não expor a API diretamente.

## As bases (a partir de 07/10/2026)

Cada base tem a sua string de conexão. No `.env` da VM, o compose as repassa à API:

| No `.env` | Chega à API como | Base |
|---|---|---|
| `ORACLE_EPOCA` | `ConnectionStrings__OracleEpoca` | Época Distribuição — obrigatória |
| `ORACLE_MINAS_RURAL` | `ConnectionStrings__OracleMinasRural` | Minas Rural — **sem ela a base não aparece no login** |

Uma base nova precisa das três coisas: a entrada em `Bases` no `appsettings.json`, a linha no
`docker-compose.yml` e a variável no `.env`. O `bf1` falha se o compose não repassar uma
conexão que o `appsettings.json` declara.

### O usuário Oracle e a Rentabilidade

**Pré-requisito do deploy desta tela, a conferir na VM nas duas bases:** o usuário de cada string de
conexão tem de ler as tabelas da consulta principal da Rentabilidade. O `EDI`, que basta para a DRE,
não basta para ela: na Época a apuração deu `ORA-00942`, e desde 22/12/2026 a API local usa o
`EPCTI` ([AUTENTICACAO.md](./AUTENTICACAO.md)). No Minas Rural isso **não foi conferido**. O sintoma é
a DRE apurar e a Rentabilidade falhar; o `ORA-00942` fica no log da API.

**`NEXT_PUBLIC_API_URL` deixou de ser usada pelo navegador.** Ele fala só com o Next; quem
fala com a API é o servidor Next, por `API_URL_INTERNA` (`http://api:8080` em container). Uma
build antiga com `NEXT_PUBLIC_API_URL` definida **não** volta a chamar a API direto: o
`apiClient` usa a própria origem. As regras de cada base (seção sem custo, ICMS, filiais) são
configuração em `appsettings.json` → `Bases`, e não variável de ambiente.
