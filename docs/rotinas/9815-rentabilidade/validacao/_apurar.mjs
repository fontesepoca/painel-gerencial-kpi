/**
 * O login e a chamada da apuração para os scripts que falam com a API real (rt24 e rt27).
 *
 * A credencial vem de KPI_LOGIN e KPI_SENHA, nunca de argumento, e nunca é impressa. A chamada vai em `node:http`: o `fetch` do
 * Node desiste sozinho em 300 s. O tempo é o do envio do POST ao pacote `resultado`.
 */
import http from "node:http";

const API = (process.env.API_URL ?? process.env.API ?? "http://localhost:5207").replace(/\/+$/, "");
const LIMITE_MS = 20 * 60 * 1000;

/** Entra uma vez, já: credencial faltando, login recusado ou API fora do ar saem como mensagem curta. */
export async function entrar() {
  if (!process.env.KPI_LOGIN || !process.env.KPI_SENHA) {
    console.error('Faltam KPI_LOGIN e KPI_SENHA no ambiente:\n  $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"');
    process.exit(2);
  }
  process.env.API = API; // é a variável que o _autenticar.mjs lê
  await import("../../9815-dre-gerencial/validacao/_autenticar.mjs");
  try {
    await globalThis.__kpiObterToken();
  } catch (e) {
    console.error(`Login falhou em ${API}: ${e.message}${e.cause?.code ? ` (${e.cause.code})` : ""}`);
    process.exit(2);
  }
}

/**
 * Apura e devolve `{ resultado, segundos }`. Recusa, falha, conexão caída ou 20 minutos sem resultado viram exceção com a razão.
 * Se a sessão venceu no meio da rodada, entra de novo uma vez.
 */
export async function apurar(corpo) {
  try {
    return await pedir(corpo, await globalThis.__kpiObterToken());
  } catch (e) {
    if (e.status !== 401) throw e;
    return pedir(corpo, await globalThis.__kpiRenovarToken());
  }
}

function pedir(corpo, token) {
  const dados = JSON.stringify({ fornecedorExclusivo: false, ...corpo });
  const url = new URL(`${API}/api/rentabilidade/apuracao`);
  const t0 = performance.now();

  return new Promise((resolver, recusar) => {
    const falhar = (razao, status) => { clearTimeout(relogio); recusar(Object.assign(new Error(razao), { status })); };
    const relogio = setTimeout(() => { falhar("20 minutos sem resultado"); req.destroy(); }, LIMITE_MS);

    const req = http.request(
      {
        hostname: url.hostname, port: url.port, path: url.pathname, method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(dados), Authorization: `Bearer ${token}` },
      },
      (res) => {
        res.setEncoding("utf8");
        let resto = "";
        const pacote = (linha) => {
          if (!linha.trim()) return;
          const p = JSON.parse(linha);
          if (p.tipo === "resultado") {
            clearTimeout(relogio);
            resolver({ resultado: p.dados, segundos: (performance.now() - t0) / 1000 });
          } else if (p.tipo === "falha") falhar(p.dados?.mensagem ?? "falha sem mensagem");
        };
        res.on("data", (parte) => {
          resto += parte;
          if (res.statusCode !== 200) return;
          const linhas = resto.split("\n");
          resto = linhas.pop();
          linhas.forEach(pacote);
        });
        res.on("end", () => {
          if (res.statusCode === 200) {
            pacote(resto);
            return falhar("o fluxo terminou sem resultado"); // sem efeito se o resultado já chegou
          }
          let msg = resto.slice(0, 200);
          try { msg = JSON.parse(resto).mensagem ?? msg; } catch { /* fica o texto cru */ }
          falhar(`HTTP ${res.statusCode}: ${msg}`, res.statusCode);
        });
      },
    );
    req.on("error", (e) => falhar(e.code ?? e.message));
    req.end(dados);
  });
}

/** O pedido do R01 (filial 7, faturamento, por RCA) sem as datas: a base dos dois scripts. */
export const PEDIDO_BASE = {
  filiais: ["7"], tipoAnalise: "faturamento", situacaoVenda: [], clienteEspecial: "nao", fCont: false, deduzirDevolucao: true,
  ckt: false, tiposCliente: [], tiposVenda: [1, 3, 5, 6, 8], agrupamentos: ["rca"], filtros: {}, limiteGrafico: 10,
};

export const s1 = (n) => n.toFixed(1).replace(".", ",");
