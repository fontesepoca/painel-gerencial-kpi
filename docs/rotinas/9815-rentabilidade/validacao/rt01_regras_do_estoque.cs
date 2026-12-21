#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// rt01 — as regras de base do bloco de estoque (UBase.pas:16306-16311, :16424-16428).
// Rode da RAIZ:  dotnet run docs/rotinas/9815-rentabilidade/validacao/rt01_regras_do_estoque.cs -p:BaseOutputPath="$TEMP/rt01/"

using Epoca.Kpi.Api.Domain.Entities;

var falhas = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}

var epoca = new RegrasDaBase { DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };
var minas = new RegrasDaBase { SecaoSemCusto = 1401, DepartamentoForaDoEstoque = 14, FornecedoresForaDoEstoque = [] };

const string Sql = "and PROD.codepto <> @@DEPTO_FORA_DO_ESTOQUE@@ @@FORNECEDORES_FORA_DO_ESTOQUE@@PROD.codfornec@@ x";
Afirmar(epoca.Aplicar(Sql) == "and PROD.codepto <> 16 AND PROD.codfornec <> 3478 x", "Época: um fornecedor vira <> N (como o Delphi)", epoca.Aplicar(Sql));
var duas = new RegrasDaBase { DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478, 99] };
Afirmar(duas.Aplicar(Sql) == "and PROD.codepto <> 16 AND PROD.codfornec NOT IN (3478,99) x", "dois fornecedores viram NOT IN", duas.Aplicar(Sql));
Afirmar(minas.Aplicar(Sql) == "and PROD.codepto <> 14  x", "Minas Rural sem fornecedor", minas.Aplicar(Sql));

try { new RegrasDaBase { DepartamentoForaDoEstoque = 0 }.Validar("X"); Afirmar(false, "depto 0 recusado"); }
catch (InvalidOperationException) { Afirmar(true, "depto 0 recusado"); }

Console.WriteLine(falhas == 0 ? "\nrt01: tudo certo" : $"\nrt01: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
