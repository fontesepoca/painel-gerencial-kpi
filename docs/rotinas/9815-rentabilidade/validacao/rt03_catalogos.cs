#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt03 — os catálogos. Rode da RAIZ com -p:BaseOutputPath="$TEMP/rt03/".
using Epoca.Kpi.Api.Application.Features.Rentabilidade;

var falhas = 0;
void Afirmar(bool ok, string oque) { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}"); if (!ok) falhas++; }

var principais = CatalogoDeDimensoes.Todas.Where(d => d.Pai is null).ToList();
Afirmar(principais.Count == 37, $"37 dimensões (achou {principais.Count})");
Afirmar(principais.Select(d => d.Codigo).Distinct().Count() == 37, "códigos únicos");
Afirmar(CatalogoDeDimensoes.Todas.Select(d => d.Posicao).Distinct().Count() == CatalogoDeDimensoes.Todas.Count, "posições únicas");
Afirmar(CatalogoDeDimensoes.Todas.All(d => d.Colunas.Count > 0), "toda dimensão tem coluna");
Afirmar(CatalogoDeDimensoes.Por("rca")!.Colunas.SequenceEqual(["CODRCA", "RCA"]), "RCA = CODRCA, RCA (R01)");
// R41: Filial antes de RCA, mesmo clicando RCA primeiro.
Afirmar(CatalogoDeDimensoes.Por("filial")!.Posicao < CatalogoDeDimensoes.Por("rca")!.Posicao, "Filial antes de RCA");
Afirmar(new[] { "uf", "praca", "regiao", "rota", "cidade", "bairro", "data", "rca", "cliente" }
    .All(k => CatalogoDeDimensoes.Por(k)!.EscondeEstoque), "cliente, geografia, data e RCA escondem o estoque");
Afirmar(!CatalogoDeDimensoes.Por("produto")!.EscondeEstoque, "produto mostra estoque (R22)");
Afirmar(CatalogoDeDimensoes.Por("cnpj")!.Pai == "cliente" && CatalogoDeDimensoes.Por("cpf")!.Pai == "rca", "subopções");
Afirmar(CatalogoDeColunas.Metricas.Count(c => c.Acesso == 15) == 6, "acesso 15: CMV, CMV dev., CMV líq., LB, %LB, %MKP");
Afirmar(CatalogoDeColunas.Metricas.Single(c => c.Chave == "LB_DE").Acesso == 17, "%LB−%DE é do acesso 17");
Afirmar(CatalogoDeColunas.Metricas.Single(c => c.Chave == "PUNIT_MED_CX").Rotulo == "Preço caixa", "Pr.CX mantém \"Preço caixa\"");

Console.WriteLine(falhas == 0 ? "\nrt03: tudo certo" : $"\nrt03: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
