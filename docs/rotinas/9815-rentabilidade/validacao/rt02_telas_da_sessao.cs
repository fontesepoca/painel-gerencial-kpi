#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt02 — quem abre o quê (UBase.pas:26391-26394). Rode da RAIZ com -p:BaseOutputPath="$TEMP/rt02/".
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Domain.Entities;

var falhas = 0;
void Afirmar(bool ok, string oque) { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}"); if (!ok) falhas++; }
CredenciaisWinthor C(string rotina, string dre, string vendas, string rent) => new()
{ TemRotina = rotina, TemControle = dre, TemVendas = vendas, TemRentabilidade = rent };
string[] filial = ["7"];

Afirmar(TelasDaSessao.De(C("S","S","N","N"), filial).SequenceEqual([RotinasDoWinthor.DreGerencial]), "só DRE");
Afirmar(TelasDaSessao.De(C("S","N","S","S"), filial).SequenceEqual([RotinasDoWinthor.Rentabilidade]), "só Rentabilidade");
Afirmar(TelasDaSessao.De(C("S","S","S","S"), filial).Count == 2, "as duas");
Afirmar(TelasDaSessao.De(C("S","N","S","N"), filial).Count == 0, "aba 2 sem a 2.3: nada");
Afirmar(TelasDaSessao.De(C("S","N","N","S"), filial).Count == 0, "2.3 sem a aba 2: nada");
Afirmar(TelasDaSessao.De(C("N","S","S","S"), filial).Count == 0, "sem a 9815: nada");
Afirmar(TelasDaSessao.De(C("S","S","S","S"), []).Count == 0, "sem filial: nada");

Console.WriteLine(falhas == 0 ? "\nrt02: tudo certo" : $"\nrt02: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
