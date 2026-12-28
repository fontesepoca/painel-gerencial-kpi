using System.Globalization;
using System.Text;
using Epoca.Kpi.Api.Application.Common;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

public enum TipoDeItem { Coluna, Contagem, Numero, Operador, Funcao }

/// <summary>
/// Uma parte da conta: uma coluna da grade (<c>Valor</c> = a chave), uma contagem (o campo), um número (com ponto), um operador
/// (<c>+ - * / ( ) ,</c>) ou uma função (<c>NULLIF</c>, <c>DECODE</c>, <c>TRUNC</c>).
/// </summary>
public sealed record ItemDaConta(TipoDeItem Tipo, string Valor);

/// <summary>
/// A conta de uma coluna calculada, já conferida contra o <see cref="CatalogoDaConta"/>. Só nasce de <see cref="DoTexto"/>, que lê a
/// <c>FORMULA</c> gravada, ou de <see cref="DosItens"/>, que recebe o que a tela montou: ter uma <c>ContaDaColuna</c> na mão é ter
/// uma conta que só usa a lista fechada.
///
/// <para><b>O <see cref="Texto"/> é sempre gerado aqui, nunca repassado.</b> A 9815 cola a <c>FORMULA</c> dentro do SQL dela sem
/// conferir; um texto livre gravado pela web seria executado por ela.</para>
/// </summary>
public sealed class ContaDaColuna
{
    /// <summary>O tamanho da coluna <c>FORMULA</c>.</summary>
    public const int TamanhoMaximoDoTexto = 400;

    /// <summary>Mais partes do que cabem em 400 letras: barra o pedido absurdo antes de o analisar.</summary>
    private const int MaximoDeItens = 200;

    private const string PartesDemais = "A conta tem partes demais. Divida-a em duas colunas.";

    /// <summary>Até onde o número da tela (15 dígitos) representa sem arredondar.</summary>
    private const int MaximoDeDigitos = 15;

    private ContaDaColuna(No raiz)
    {
        var itens = new List<ItemDaConta>();
        raiz.Listar(itens);
        Itens = itens;

        // A contagem sozinha leva UM espaço antes: a 9815 a reconhece por TRIM(SUBSTR(formula,1,6)) = 'COUNT' e tira o campo a
        // partir da posição 17. É o texto que ela mesma grava (R56).
        Texto = raiz is NoContagem ? $" {raiz.Escrever()} " : raiz.Escrever();
        Contagens = [.. itens.Where(i => i.Tipo == TipoDeItem.Contagem).Select(i => i.Valor).Distinct()];
        SoNaWeb = (Contagens.Count > 0 && raiz is not NoContagem) || itens.Any(i => i.Tipo == TipoDeItem.Coluna && CbsEIbs.Colunas.Any(c => c.Chave == i.Valor));
    }

    /// <summary>A conta em partes, como a tela a mostra: a divisão protegida (<c>X / NULLIF(Y, 0)</c>) sai como <c>X / Y</c>.</summary>
    public IReadOnlyList<ItemDaConta> Itens { get; }

    /// <summary>O texto que vai para a <c>FORMULA</c>.</summary>
    public string Texto { get; }

    /// <summary>Os campos contados, sem repetição.</summary>
    public IReadOnlyList<string> Contagens { get; }

    /// <summary>Tem contagem dentro de uma conta, ou usa a CBS ou o IBS, que a 9815 não tem: ela não consegue executá-la.</summary>
    public bool SoNaWeb { get; }

    /// <summary>Lê a <c>FORMULA</c> gravada, ou <c>null</c> se ela tem algo fora da lista.</summary>
    public static ContaDaColuna? DoTexto(string? formula)
    {
        if (string.IsNullOrWhiteSpace(formula) || Separar(formula) is not { Count: > 0 and <= MaximoDeItens } itens) return null;
        var lida = Montar(itens);
        return lida.Sucesso ? lida.Valor : null;
    }

    /// <summary>A conta que a tela montou, ou a razão da recusa.</summary>
    public static Result<ContaDaColuna> DosItens(IReadOnlyList<ItemDaConta>? itens)
    {
        if (itens is null || itens.Count == 0) return Recusa("Monte a conta da coluna.");
        if (itens.Count > MaximoDeItens) return Recusa(PartesDemais);

        var conferidos = new List<ItemDaConta>(itens.Count);
        foreach (var item in itens)
        {
            // O JSON aceita null na lista.
            var valor = item?.Valor;
            ItemDaConta? conferido = item?.Tipo switch
            {
                TipoDeItem.Coluna => CatalogoDaConta.ColunaPor(valor) is { } c ? new(TipoDeItem.Coluna, c.Chave) : null,
                TipoDeItem.Contagem => CatalogoDaConta.ContagemPor(valor) is { } c ? new(TipoDeItem.Contagem, c.Campo) : null,
                TipoDeItem.Numero => Numero(valor) is { } n ? new(TipoDeItem.Numero, n) : null,
                TipoDeItem.Operador => valor is "+" or "-" or "*" or "/" or "(" or ")" or "," ? item : null,
                TipoDeItem.Funcao => valor is "NULLIF" or "DECODE" or "TRUNC" ? item : null,
                _ => null,
            };
            if (conferido is null) return Recusa($"A conta tem uma parte que não existe: \"{valor}\".");
            conferidos.Add(conferido);
        }

        var montada = Montar(conferidos);
        if (montada.Falha) return montada;
        var texto = montada.Valor!.Texto;
        if (texto.Length > TamanhoMaximoDoTexto)
            return Recusa($"A conta passa de {TamanhoMaximoDoTexto} letras, o que cabe na tabela. Divida-a em duas colunas.");
        // A proteção das divisões acrescenta partes: uma conta no limite viraria um texto que a própria web não lê.
        return DoTexto(texto)?.Texto == texto ? montada : Recusa(PartesDemais);
    }

    private static Result<ContaDaColuna> Recusa(string razao) => Result<ContaDaColuna>.Invalido(razao);

    // ── O texto em partes ───────────────────────────────────────────────────

    /// <summary>As partes do texto, ou <c>null</c> no primeiro pedaço que não é da lista.</summary>
    private static List<ItemDaConta>? Separar(string texto)
    {
        // No Oracle, -- e /* começam comentário: a conta que a 9815 executa não seria a que se lê aqui.
        if (texto.Contains("--", StringComparison.Ordinal) || texto.Contains("/*", StringComparison.Ordinal)) return null;

        var itens = new List<ItemDaConta>();
        var i = 0;

        void PularEspaco() { while (i < texto.Length && char.IsWhiteSpace(texto[i])) i++; }
        string Palavra()
        {
            var inicio = i;
            while (i < texto.Length && (char.IsAsciiLetterOrDigit(texto[i]) || texto[i] == '_')) i++;
            return texto[inicio..i];
        }
        bool Sinal(char esperado)
        {
            PularEspaco();
            if (i >= texto.Length || texto[i] != esperado) return false;
            i++;
            return true;
        }

        while (true)
        {
            PularEspaco();
            if (i >= texto.Length) return itens;

            var letra = texto[i];
            if ("+-*/(),".Contains(letra))
            {
                itens.Add(new(TipoDeItem.Operador, letra.ToString()));
                i++;
            }
            else if (char.IsAsciiDigit(letra) || letra == '.')
            {
                var inicio = i;
                while (i < texto.Length && (char.IsAsciiDigit(texto[i]) || texto[i] == '.')) i++;
                if (Numero(texto[inicio..i]) is not { } numero) return null;
                itens.Add(new(TipoDeItem.Numero, numero));
            }
            else if (char.IsAsciiLetter(letra))
            {
                var nome = Palavra().ToUpperInvariant();
                if (nome == "COUNT")
                {
                    if (!Sinal('(')) return null;
                    PularEspaco();
                    if (!Palavra().Equals("DISTINCT", StringComparison.OrdinalIgnoreCase)) return null;
                    PularEspaco();
                    if (CatalogoDaConta.ContagemPor(Palavra()) is not { } contagem || !Sinal(')')) return null;
                    itens.Add(new(TipoDeItem.Contagem, contagem.Campo));
                }
                else if (nome is "NULLIF" or "DECODE" or "TRUNC") itens.Add(new(TipoDeItem.Funcao, nome));
                else if (CatalogoDaConta.ColunaPor(nome) is { } coluna) itens.Add(new(TipoDeItem.Coluna, coluna.Chave));
                else return null;
            }
            else return null;
        }
    }

    /// <summary>
    /// O número como vai ao SQL: dígitos e um ponto (<c>1.20</c>, <c>0.5</c>), até 15 dígitos. <c>null</c> se não for isso.
    /// </summary>
    private static string? Numero(string? texto)
    {
        if (string.IsNullOrEmpty(texto) || texto.Any(c => !char.IsAsciiDigit(c) && c != '.')) return null;
        if (texto.Count(char.IsAsciiDigit) is 0 or > MaximoDeDigitos) return null;
        return decimal.TryParse(texto, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var n)
            ? n.ToString(CultureInfo.InvariantCulture)
            : null;
    }

    // ── As partes em conta ──────────────────────────────────────────────────

    private static Result<ContaDaColuna> Montar(IReadOnlyList<ItemDaConta> itens)
    {
        var leitor = new Leitor(itens);
        var raiz = leitor.Expressao();
        if (raiz is not null && leitor.Acabou) return Result<ContaDaColuna>.Ok(new ContaDaColuna(raiz));
        return Recusa("A conta está incompleta: confira os operadores e os parênteses.");
    }

    /// <summary>
    /// Descida recursiva, com a precedência do Oracle: primeiro <c>* /</c>, depois <c>+ -</c>, da esquerda para a direita. Devolve
    /// <c>null</c> no primeiro ponto em que a conta não fecha. A profundidade é limitada pelo <see cref="MaximoDeItens"/>.
    /// </summary>
    private sealed class Leitor(IReadOnlyList<ItemDaConta> itens)
    {
        private int _posicao;

        public bool Acabou => _posicao == itens.Count;

        private bool Se(string operador)
        {
            if (Acabou || itens[_posicao] is not { Tipo: TipoDeItem.Operador } item || item.Valor != operador) return false;
            _posicao++;
            return true;
        }

        public No? Expressao() => Sequencia(Termo, "+", "-");

        private No? Termo() => Sequencia(Fator, "*", "/");

        private No? Sequencia(Func<No?> parte, string um, string outro)
        {
            var esquerda = parte();
            while (esquerda is not null)
            {
                var operador = Se(um) ? um : Se(outro) ? outro : null;
                if (operador is null) return esquerda;
                if (parte() is not { } direita) return null;
                esquerda = new NoOperacao(esquerda, operador, operador == "/" ? NoOperacao.SemProtecao(direita) : direita);
            }
            return null;
        }

        private No? Fator()
        {
            if (Se("-")) return Fator() is { } negado ? new NoSinal("-", negado) : null;
            if (Se("+")) return Fator() is { } mantido ? new NoSinal("+", mantido) : null;
            if (Se("(")) return Expressao() is { } dentro && Se(")") ? new NoGrupo(dentro) : null;
            if (Acabou) return null;

            var item = itens[_posicao++];
            return item.Tipo switch
            {
                TipoDeItem.Contagem => new NoContagem(item.Valor),
                TipoDeItem.Coluna or TipoDeItem.Numero => new NoValor(item),
                TipoDeItem.Funcao => Funcao(item.Valor),
                _ => null,
            };
        }

        private NoFuncao? Funcao(string nome)
        {
            if (!Se("(")) return null;
            var argumentos = new List<No>();
            do
            {
                if (Expressao() is not { } argumento) return null;
                argumentos.Add(argumento);
            }
            while (Se(","));
            var certo = nome switch { "TRUNC" => argumentos.Count == 1, "NULLIF" => argumentos.Count == 2, _ => argumentos.Count >= 3 };
            return certo && Se(")") ? new NoFuncao(nome, argumentos) : null;
        }
    }

    // ── A conta em árvore ───────────────────────────────────────────────────

    private abstract class No
    {
        /// <summary>O SQL.</summary>
        public abstract string Escrever();

        /// <summary>As partes, na ordem de leitura.</summary>
        public abstract void Listar(List<ItemDaConta> itens);

        protected static ItemDaConta Operador(string valor) => new(TipoDeItem.Operador, valor);
    }

    private sealed class NoValor(ItemDaConta item) : No
    {
        public bool Zero => item.Tipo == TipoDeItem.Numero && decimal.Parse(item.Valor, CultureInfo.InvariantCulture) == 0;

        // Em maiúsculas, como a janela da 9815 escreve.
        public override string Escrever() => item.Valor.ToUpperInvariant();
        public override void Listar(List<ItemDaConta> itens) => itens.Add(item);
    }

    private sealed class NoContagem(string campo) : No
    {
        public override string Escrever() => $"COUNT(DISTINCT {campo})";
        public override void Listar(List<ItemDaConta> itens) => itens.Add(new(TipoDeItem.Contagem, campo));
    }

    private sealed class NoGrupo(No dentro) : No
    {
        public No Dentro => dentro;
        public override string Escrever() => $"({dentro.Escrever()})";
        public override void Listar(List<ItemDaConta> itens)
        {
            itens.Add(Operador("("));
            dentro.Listar(itens);
            itens.Add(Operador(")"));
        }
    }

    private sealed class NoSinal(string sinal, No valor) : No
    {
        // O espaço impede o "--" de dois sinais seguidos, que no Oracle começa um comentário.
        public override string Escrever() => $"{sinal} {valor.Escrever()}";
        public override void Listar(List<ItemDaConta> itens)
        {
            itens.Add(Operador(sinal));
            valor.Listar(itens);
        }
    }

    private sealed class NoOperacao(No esquerda, string operador, No direita) : No
    {
        /// <summary>
        /// O divisor sem o <c>NULLIF(…, 0)</c>: na web toda divisão por zero já sai vazia, e a proteção volta ao gravar. Um divisor
        /// composto fica entre parênteses, para a conta não mudar de sentido.
        /// </summary>
        public static No SemProtecao(No divisor) =>
            divisor is NoFuncao { Nome: "NULLIF" } f && f.Argumentos[1] is NoValor { Zero: true }
                ? f.Argumentos[0] is NoOperacao or NoSinal ? new NoGrupo(f.Argumentos[0]) : f.Argumentos[0]
                : divisor;

        public override string Escrever() => operador == "/"
            ? $"{esquerda.Escrever()} / NULLIF({(direita is NoGrupo g ? g.Dentro : direita).Escrever()}, 0)"
            : $"{esquerda.Escrever()} {operador} {direita.Escrever()}";

        public override void Listar(List<ItemDaConta> itens)
        {
            esquerda.Listar(itens);
            itens.Add(Operador(operador));
            direita.Listar(itens);
        }
    }

    private sealed class NoFuncao(string nome, IReadOnlyList<No> argumentos) : No
    {
        public string Nome => nome;
        public IReadOnlyList<No> Argumentos => argumentos;

        public override string Escrever() =>
            new StringBuilder(nome).Append('(').AppendJoin(", ", argumentos.Select(a => a.Escrever())).Append(')').ToString();

        public override void Listar(List<ItemDaConta> itens)
        {
            itens.Add(new(TipoDeItem.Funcao, nome));
            itens.Add(Operador("("));
            for (var i = 0; i < argumentos.Count; i++)
            {
                if (i > 0) itens.Add(Operador(","));
                argumentos[i].Listar(itens);
            }
            itens.Add(Operador(")"));
        }
    }
}
