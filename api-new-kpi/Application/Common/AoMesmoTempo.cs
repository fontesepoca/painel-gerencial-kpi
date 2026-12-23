using System.Runtime.ExceptionServices;

namespace Epoca.Kpi.Api.Application.Common;

/// <summary>
/// Duas consultas ao mesmo tempo, cada uma na própria conexão. A que falhar cancela a outra; as duas terminam antes de o método sair,
/// e o erro que sobe é o da que falhou primeiro — nunca o do nosso cancelamento. Pode ser aninhado: o token de dentro é ligado ao de fora.
/// </summary>
public static class AoMesmoTempo
{
    public static async Task<(TA A, TB B)> ExecutarAsync<TA, TB>(
        Func<CancellationToken, Task<TA>> a, Func<CancellationToken, Task<TB>> b, CancellationToken cancellationToken)
    {
        using var cancelamento = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        ExceptionDispatchInfo? primeiraFalha = null;
        async Task<T> OuCancelarAOutra<T>(Func<CancellationToken, Task<T>> consulta)
        {
            try
            {
                return await consulta(cancelamento.Token);
            }
            catch (Exception e)
            {
                if (Interlocked.CompareExchange(ref primeiraFalha, ExceptionDispatchInfo.Capture(e), null) is null) cancelamento.Cancel();
                throw;
            }
        }

        var tarefaA = OuCancelarAOutra(a);
        var tarefaB = OuCancelarAOutra(b);
        try
        {
            await Task.WhenAll(tarefaA, tarefaB);
        }
        catch
        {
            primeiraFalha!.Throw();
        }
        return (await tarefaA, await tarefaB);
    }
}
