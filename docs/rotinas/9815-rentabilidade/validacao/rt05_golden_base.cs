#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt05 — o SQL do cenário-base é o da 9815. Rode da RAIZ com -p:BaseOutputPath="$TEMP/rt05/".
using System.Globalization;
using System.Text.RegularExpressions;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Domain.Entities;

var cenarios = Cenarios.Carregar();
var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };
var esperado = Cenarios.ConsultaEsperada("R01");

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

// Foco da revisão nº 1: datas e %Desp saem formatados pelo servidor, não pela cultura da máquina.
// O pt-BR pegaria o %Desp com vírgula (33,516); o de-DE pega a data ("dd/MM/yyyy" vira 01.11.2026),
// que nem o pt-BR nem o en-US mudariam.
// "Hoje" fixo, fora do mês de qualquer cenário com estoque (novembro/2026 ou antes): o estoque é o histórico (pchistest).
var hoje = new DateOnly(2026, 12, 21);
foreach (var cultura in new[] { "pt-BR", "en-US", "de-DE" })
{
    CultureInfo.CurrentCulture = new CultureInfo(cultura);
    var pedido = PedidoRentabilidade.De(cenarios["R01"]).Valor!;
    var sql = epoca.Aplicar(MontadorRentabilidade.Montar(pedido, AcessosDaRentabilidade.Total, 33.516m, hoje).Sql);
    var (igual, relato) = Golden.Comparar(esperado, sql);
    Console.WriteLine($"  {(igual ? "ok   " : "FALHA")} R01 ({cultura}) {relato}");
    if (!igual) falhas++;
}
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;

var r01 = PedidoRentabilidade.De(cenarios["R01"]).Valor!;
var montada = MontadorRentabilidade.Montar(r01, AcessosDaRentabilidade.Total, 33.516m, hoje);

// A seção sem custo é regra de base: o golden passaria com o 1601 escrito no montador, por isso a
// conferência é no SQL ANTES do Aplicar.
Afirmar(Regex.Matches(montada.Sql, Regex.Escape(RegrasDaBase.MarcadorSecaoSemCusto)).Count == 3,
    "seção sem custo nos 3 lugares do R01, como marcador");
Afirmar(!montada.Sql.Contains("1601"), "nenhum 1601 antes do Aplicar");

Afirmar(!montada.TemEstoque, "RCA esconde o estoque");
Afirmar(montada.Colunas.SequenceEqual(CatalogoDeColunas.Metricas), "com o acesso total, todas as métricas",
    string.Join(",", montada.Colunas.Select(c => c.Chave)));

// Nenhum tipo de venda marcado = os 15 (UBase.pas:13429-13445). O R16 tem os 15 marcados um a um.
var (vazioIgual, vazioRelato) = Golden.Comparar(Cenarios.ConsultaEsperada("R16"),
    epoca.Aplicar(MontadorRentabilidade.Montar(r01 with { TiposVenda = [] }, AcessosDaRentabilidade.Total, 33.516m, hoje).Sql));
Afirmar(vazioIgual, "tipo de venda vazio = os 15 (o SQL do R16)", vazioRelato);

// Sem o acesso 17, a 9815 escreve "0 as LB_DE" (UBase.pas:15874-15877); com o 17 e a consulta do %Desp sem linha, o %Desp é o literal '0'
// (sPercDesp := '0', UBase.pas:15293-15294). Os dois casos, com mais detalhe, estão no rt09.
var semDesp = MontadorRentabilidade.Montar(r01, AcessosDaRentabilidade.Total with { VeDespesas = false }, null, hoje).Sql;
Afirmar(!semDesp.Contains("PERC_LB -") && Regex.IsMatch(semDesp, @"\s0 as LB_DE\s"), "sem o acesso 17: 0 as LB_DE");
var semLinhaDeDesp = MontadorRentabilidade.Montar(r01, AcessosDaRentabilidade.Total, null, hoje).Sql;
Afirmar(Regex.IsMatch(semLinhaDeDesp, @"\(PERC_LB - 0\) end as LB_DE"), "com o 17 e sem linha do %Desp: PERC_LB - 0");

Console.WriteLine(falhas == 0 ? "\nrt05: tudo ok" : $"\nrt05: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
