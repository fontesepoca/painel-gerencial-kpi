# Pendências para o Dev

O que foi levantado durante o simulador e depende de uma decisão do Dev. Cada item diz o que foi visto, o que não foi
feito e como retomar.

## 1. O .NET está numa versão com falha de segurança conhecida

**Levantado em** 23/12/2026 · **Situação:** não atualizar por enquanto (decisão do Gabriel, 23/12/2026). Vale para a API
inteira, não só para o simulador.

**Nada foi instalado nem alterado.** Foi feita só a investigação, a partir dos avisos `NU1903` e `NU1902` que aparecem ao
compilar a API. O motivo de não atualizar agora não está registrado aqui.

### O que foi visto

As três falhas gastam CPU até travar a API. Nenhuma vaza nem altera dados, segundo os avisos da Microsoft.

| Onde | Quem traz | Aviso | Corrigido em | Situação |
|---|---|---|---|---|
| Leitura de JSON do .NET | o .NET instalado | [CVE-2026-128145](https://github.com/advisories/GHSA-jhxf-6qff-p2jg), alta | 10.0.16 | **Em uso:** a API roda com a 10.0.9 |
| `Microsoft.Bcl.Cryptography` 10.0.2 | `Microsoft.AspNetCore.Authentication.JwtBearer` | o mesmo, alta | 10.0.16 | Não estava carregado na API em execução |
| `System.Security.Cryptography.Pkcs` 8.0.1 | `Oracle.ManagedDataAccess.Core` | [CVE-2026-84008](https://github.com/advisories/GHSA-846f-f764-76mx), alta, e [CVE-2026-70162](https://github.com/advisories/GHSA-2fmv-rv2c-59x7), moderada | 8.0.2 ou 10.0.13 | Não estava carregado; o nosso código não usa |

- **A primeira pesa mais.** A rota de login recebe JSON de quem ainda não entrou. O aviso não detalha o ataque, então não
  está provado que o login seja atingido.
- **A máquina de desenvolvimento** tem o SDK 10.0.301 com o .NET 10.0.9. Da 10.0.10 à 10.0.16 foram 7 versões, todas com
  correção de segurança.
- **A produção não foi conferida.** O roteiro de deploy usa `docker compose up -d --build`, sem `--pull`, e isso pode
  reaproveitar uma imagem antiga já baixada. A imagem oficial `aspnet:10.0` já é a 10.0.16.

### Como retomar

1. Ver a versão em produção, no servidor: `docker compose exec api dotnet --list-runtimes`.
2. Atualizar o SDK da máquina para o 10.0.405, que traz o .NET 10.0.16, e reiniciar a API.
3. No deploy, baixar a imagem nova: `docker compose build --pull api` e depois `docker compose up -d api`.
4. Fixar os dois pacotes na 10.0.16 no `api-new-kpi.csproj`. Precisa de aprovação, como toda biblioteca.
5. Conferir: `dotnet list package --vulnerable --include-transitive` não pode listar nada.

**Cuidados**

- **Fixar os pacotes sem atualizar o .NET só cala o aviso.** A falha do JSON está no próprio .NET.
- **O pacote do login só se resolve fixando.** Nem o `JwtBearer` 10.0.16 nem o `IdentityModel.Tokens` 8.25.0, os mais novos
  em 23/12/2026, trazem a versão corrigida.
- **No `Pkcs`, usar a 10.0.16, não a 8.0.2.** A API não leva a cópia do pacote: usa a que vem com o .NET, que é mais nova que
  a 8.0.2 e também está na faixa com falha.
- **O driver do Oracle 23.26.401 já pede o `Pkcs` corrigido**, mas trocar o driver mexe em todas as consultas.

### Enquanto não atualiza

A avaliar, sem depender do .NET: limitar o tamanho do JSON aceito no login. Hoje só a rota de preferências tem limite
(64 KB); o login usa o padrão do servidor, de cerca de 30 MB. Isso reduz a exposição, mas não corrige a falha.
