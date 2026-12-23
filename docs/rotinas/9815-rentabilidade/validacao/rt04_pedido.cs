#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt04 — pedido normalizado e validado. Rode da RAIZ com -p:BaseOutputPath="$TEMP/rt04/".
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }
ApuracaoRentabilidadeDto Base() => new(["7"], new(2026,11,1), new(2026,11,30), "faturamento", [], "nao",
    false, true, false, [], [1,3,5,6,8], ["rca"], new Dictionary<string,string>(), 10);
Dictionary<string,string> Filtro(string k, string v) => new() { [k] = v };

Afirmar(PedidoRentabilidade.De(Base()).Sucesso, "R01 válido");
var semInicio = PedidoRentabilidade.De(Base() with { Inicio = null });
Afirmar(semInicio.Falha && semInicio.Erro!.Contains("Informe o período"), "sem início", semInicio.Erro ?? "");
Afirmar(PedidoRentabilidade.De(Base() with { Fim = null }).Falha, "sem fim");
Afirmar(PedidoRentabilidade.De(Base() with { Fim = new(2026,10,1) }).Falha, "fim antes do início");
Afirmar(PedidoRentabilidade.De(Base() with { Agrupamentos = [] }).Falha, "sem agrupamento");
Afirmar(PedidoRentabilidade.De(Base() with { Agrupamentos = ["xyz"] }).Falha, "fora do catálogo");
var f = PedidoRentabilidade.De(Base() with { Filtros = Filtro("fornecedor", "197, 197,,") });
Afirmar(f.Sucesso && f.Valor!.Filtros["fornecedor"].SequenceEqual(["197"]), "filtro limpo e sem repetição");
var letra = PedidoRentabilidade.De(Base() with { Filtros = Filtro("fornecedor", "19a") });
Afirmar(letra.Falha && letra.Erro!.Contains("só dígitos"), "código com letra", letra.Erro ?? "");
Afirmar(PedidoRentabilidade.De(Base() with { Filtros = Filtro("filial", "7") }).Falha, "filtro em dimensão sem filtro");
Afirmar(PedidoRentabilidade.De(Base() with { Filtros = Filtro("xyz", "7") }).Falha, "filtro de chave desconhecida");
var vazio = PedidoRentabilidade.De(Base() with { Filtros = Filtro("fornecedor", " , ,") });
Afirmar(vazio.Sucesso && !vazio.Valor!.Filtros.ContainsKey("fornecedor"), "filtro só com separadores some");
var icms = PedidoRentabilidade.De(Base() with { Filtros = Filtro("icms", "12,5") });
Afirmar(icms.Sucesso && icms.Valor!.Filtros["icms"].SequenceEqual(["12.5"]), "%ICMS decimal");
var icms2 = PedidoRentabilidade.De(Base() with { Filtros = Filtro("icms", "12,5; 7") });
Afirmar(icms2.Sucesso && icms2.Valor!.Filtros["icms"].SequenceEqual(["12.5", "7"]), "%ICMS dois itens separados por ;");
Afirmar(PedidoRentabilidade.De(Base() with { Filtros = Filtro("icms", "abc") }).Falha, "%ICMS inválido");
var ordem = PedidoRentabilidade.De(Base() with { Agrupamentos = ["rca", "filial"] });
Afirmar(ordem.Valor!.Agrupamentos.Select(d => d.Chave).SequenceEqual(["filial", "rca"]), "ordem fixa (R41)");
var r43 = PedidoRentabilidade.De(Base() with { TipoAnalise = "venda", Agrupamentos = ["cfop"] });
Afirmar(r43.Falha && r43.Erro!.Contains("CFOP"), "VENDA + CFOP recusado (R43)", r43.Erro ?? "");
Afirmar(PedidoRentabilidade.De(Base() with { TipoAnalise = "venda", Agrupamentos = ["icms"] }).Falha, "VENDA + %ICMS recusado");
Afirmar(PedidoRentabilidade.De(Base() with { TipoAnalise = "venda", Agrupamentos = ["tributacao"] }).Falha, "VENDA + Tributação recusado");
var r06 = PedidoRentabilidade.De(Base() with { TipoAnalise = "resultado", DeduzirDevolucao = false, Agrupamentos = ["produto"] });
Afirmar(r06.Falha && r06.Erro!.Contains("estoque"), "RESULTADO + deduzir NÃO + estoque recusado (§10 nº 3)", r06.Erro ?? "");
var r06b = PedidoRentabilidade.De(Base() with { TipoAnalise = "resultado", DeduzirDevolucao = false, Agrupamentos = ["produto"] }, veEstoque: false);
Afirmar(r06b.Sucesso, "mesmo pedido sem o acesso ao estoque é aceito");
Afirmar(PedidoRentabilidade.De(Base() with { TipoAnalise = "resultado", DeduzirDevolucao = false, Agrupamentos = ["rca"] }).Sucesso,
    "RESULTADO + deduzir NÃO + RCA (esconde estoque) aceito");
// SÓ DEVOLUÇÃO sem deduzir a devolução: a 9815 monta um FROM vazio (Ruling da tarefa 7)
var soDev = PedidoRentabilidade.De(Base() with { TipoAnalise = "so-devolucao", DeduzirDevolucao = false });
Afirmar(soDev.Falha && soDev.Erro == "Com SÓ DEVOLUÇÃO é preciso deduzir a devolução: sem ela não sobra nada a apurar (na 9815 este pedido termina em erro do Oracle).",
    "SÓ DEVOLUÇÃO sem deduzir a devolução recusado", soDev.Erro ?? "");
Afirmar(PedidoRentabilidade.De(Base() with { TipoAnalise = "so-devolucao", DeduzirDevolucao = true }).Sucesso, "SÓ DEVOLUÇÃO deduzindo a devolução aceito");
// Exclusivo do fornecedor principal
Afirmar(PedidoRentabilidade.De(Base() with { Agrupamentos = ["fornecprinc"], FornecedorExclusivo = true }).Valor!.FornecedorExclusivo, "exclusivo com fornecprinc");
var ex = PedidoRentabilidade.De(Base() with { FornecedorExclusivo = true });
Afirmar(ex.Falha && ex.Erro!.Contains("Exclusivo"), "exclusivo sem fornecprinc recusado", ex.Erro ?? "");
// Demais campos
var v = PedidoRentabilidade.De(Base() with { SituacaoVenda = ["faturado"], ClienteEspecial = "apenas", TiposCliente = ["F"], TipoAnalise = "so-devolucao" });
Afirmar(v.Sucesso && v.Valor!.SoFaturado && !v.Valor.SoNaoFaturado && v.Valor.ClienteEspecial == ClienteEspecial.Apenas
    && v.Valor.TipoCliente == "F" && v.Valor.Tipo == TipoAnalise.SoDevolucao, "enums e situação");
var dois = PedidoRentabilidade.De(Base() with { SituacaoVenda = ["faturado", "nao-faturado"], TiposCliente = ["F", "J"] });
Afirmar(dois.Valor!.TipoCliente is null && !dois.Valor.SoFaturado && !dois.Valor.SoNaoFaturado, "os dois = sem restrição");
Afirmar(PedidoRentabilidade.De(Base() with { TipoAnalise = "xyz" }).Falha, "tipo de análise inválido");
Afirmar(PedidoRentabilidade.De(Base() with { ClienteEspecial = "xyz" }).Falha, "cliente especial inválido");
Afirmar(PedidoRentabilidade.De(Base() with { TiposVenda = [16] }).Falha, "tipo de venda fora de 1..15");
Afirmar(PedidoRentabilidade.De(Base() with { Filiais = [] }).Falha, "sem filial");
Afirmar(PedidoRentabilidade.De(Base() with { Filiais = ["7);--"] }).Falha, "filial com SQL recusada");
Afirmar(PedidoRentabilidade.De(Base() with { Filiais = ["+7"] }).Falha, "filial \"+7\" recusada");
var fil = PedidoRentabilidade.De(Base() with { Filiais = [" 7 "] });
Afirmar(fil.Sucesso && fil.Valor!.Filiais.SequenceEqual(["7"]), "filial \" 7 \" vira \"7\"");
var zero = PedidoRentabilidade.De(Base() with { Filiais = ["07", "7", "012"] });
Afirmar(zero.Sucesso && zero.Valor!.Filiais.SequenceEqual(["7", "12"]), "filial \"07\" é a 7: o código do cadastro, sem repetir", string.Join(",", zero.Valor?.Filiais ?? []));

// O que não pode virar erro 500 nem erro do Oracle: item nulo, lista maior que a do IN e código que não cabe no cadastro.
Exception? doNulo = null;
var nulo = PedidoRentabilidade.De(Base());
try { nulo = PedidoRentabilidade.De(Base() with { Agrupamentos = [null!] }); } catch (Exception e) { doNulo = e; }
Afirmar(doNulo is null && nulo.Falha && nulo.Erro!.Contains("grupamento"), "agrupamento nulo: recusa com a razão, sem exceção", doNulo?.GetType().Name ?? nulo.Erro ?? "");
string Codigos(int n, string sep = ",") => string.Join(sep, Enumerable.Range(1, n));
var mil = PedidoRentabilidade.De(Base() with { Filtros = Filtro("produto", Codigos(1000)) });
Afirmar(mil.Sucesso && mil.Valor!.Filtros["produto"].Count == 1000, "1.000 códigos num filtro: aceito");
Afirmar(PedidoRentabilidade.De(Base() with { Filtros = Filtro("produto", Codigos(1000) + "," + Codigos(1000)) }).Sucesso, "o limite conta os códigos sem repetição");
var milEUm = PedidoRentabilidade.De(Base() with { Filtros = Filtro("produto", Codigos(1001)) });
Afirmar(milEUm.Falha && milEUm.Erro!.Contains("Produto") && milEUm.Erro.Contains("1.000 códigos"), "1.001 códigos: recusado, com a dimensão e o limite", milEUm.Erro ?? "");
Afirmar(PedidoRentabilidade.De(Base() with { Filtros = Filtro("icms", Codigos(1001, ";")) }).Falha, "o %ICMS tem o mesmo limite");
Afirmar(PedidoRentabilidade.De(Base() with { Filtros = Filtro("produto", new string('9', 18)) }).Sucesso, "código de 18 dígitos: aceito");
var dezenove = PedidoRentabilidade.De(Base() with { Filtros = Filtro("produto", new string('9', 19)) });
Afirmar(dezenove.Falha && dezenove.Erro!.Contains("18 dígitos"), "código de 19 dígitos: recusado, com a razão", dezenove.Erro ?? "");

// A lista do PCLIB (e a da tab_ger_fornec_exclusivo) não passa pelo De: acima de 1.000 o IN sai em blocos, porque o Oracle recusa
// a lista maior (ORA-01795). Até 1.000 o texto é o de sempre.
var hoje = new DateOnly(2026, 12, 21);
string SqlComFornecedores(int n) => MontadorRentabilidade.Montar(PedidoRentabilidade.De(Base() with { Agrupamentos = ["fornecedor"] }).Valor!,
    AcessosDaRentabilidade.Total with { TodosFornecedores = false, FornecedoresLiberados = [.. Enumerable.Range(1, n).Select(i => i.ToString())] },
    0m, hoje).Sql;
var sqlMil = SqlComFornecedores(1000);
Afirmar(sqlMil.Contains($"AND PROD.codfornec IN ({Codigos(1000)})") && !sqlMil.Contains(" OR PROD.codfornec IN"), "PCLIB 3 com 1.000 fornecedores: um IN só, como sempre");
var sql2500 = SqlComFornecedores(2500);
string Bloco(int de, int ate) => "PROD.codfornec IN (" + string.Join(",", Enumerable.Range(de, ate - de + 1)) + ")";
Afirmar(sql2500.Contains($"AND ({Bloco(1, 1000)} OR {Bloco(1001, 2000)} OR {Bloco(2001, 2500)})"), "PCLIB 3 com 2.500: três blocos ligados por OR, entre parênteses");
Afirmar(System.Text.RegularExpressions.Regex.Matches(sql2500, @"IN \(([0-9,]+)\)").All(m => m.Groups[1].Value.Split(',').Length <= 1000), "e nenhum IN passa de 1.000, em ramo nenhum");

// O valor do %ICMS entra por texto: nem uma quebra de linha no fim passa.
Exception? comQuebra = null;
try
{
    MontadorRentabilidade.Montar(PedidoRentabilidade.De(Base()).Valor! with { Filtros = new Dictionary<string, IReadOnlyList<string>> { ["icms"] = ["12.5\n"] } },
        AcessosDaRentabilidade.Total, 0m, hoje);
}
catch (Exception e) { comQuebra = e; }
Afirmar(comQuebra is ArgumentException, "%ICMS terminado em quebra de linha: o montador recusa", comQuebra?.GetType().Name ?? "passou");

Console.WriteLine(falhas == 0 ? "\nrt04: tudo certo" : $"\nrt04: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
