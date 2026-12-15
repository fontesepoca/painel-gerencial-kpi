"use client";

import { cn } from "@/lib/cn";
import { formatarPercentual, formatarPercentualLivre, formatarValor4 } from "@/lib/formato";
import { AVISO_REGIME, MENSAGEM_INDISPONIVEL, type ReformaDaLinha } from "@/lib/reformaDaLinha";
import { AVISO_VERBA_PASSA_DO_CUSTO, MOTIVO_SEM_PRECO } from "@/lib/precoReforma";

/**
 * As 6 colunas da Reforma na grade do simulador (spec 2026-11-27-simulador-calculadora-rtc,
 * seção 3, "Na grade"): "Situação RFB", "CBS (R$)", "IBS (R$)", "Preço novo", "Dif. (R$)" e
 * "Dif. (%)". O cálculo é da `reformaDaLinha` (feito uma vez por linha, na `Linha`); aqui é só o
 * desenho de cada caso da tabela "Caso da linha".
 *
 * Mesmas classes de célula da `TabelaSimulador` (`col-bloco` abre o grupo, `col-interna` separa).
 */

/** Quantas colunas o grupo tem — entra no `COLUNAS_DEPOIS_DO_PRODUTO` da tabela. */
export const COLUNAS_DA_REFORMA = 9;

/** A alíquota efetiva em %, com 2 a 4 casas (a CBS de 2026 é 0,9%; reduzida, 0,36%). */
const textoAliquota = (v: number | null | undefined) => (v === null || v === undefined ? null : `${formatarPercentualLivre(v)}%`);
const DICA_ALIQUOTA =
  "Alíquota efetiva da linha: a do cenário (Parâmetros) × (1 − redução da calculadora da Receita para o NCM e a classificação). É a que entra no cálculo.";

const TH =
  "px-[var(--celula-x)] py-1.5 text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] whitespace-nowrap";
// Centralizados, como os da TabelaSimulador (Gabriel, 03/12/2026).
const TH_NUM = cn(TH, "text-center");
const TD = "px-[var(--celula-x)] py-[var(--celula-y)] align-top";
const TD_NUM = cn(TD, "tabular text-right whitespace-nowrap");

/** A segunda linha do cabeçalho: os nomes das 7 colunas (NET entrou em 01/12/2026). */
export function CabecalhoReforma() {
  return (
    <>
      <th className={cn(TH, "col-bloco text-center")} title="O estado da combinação NCM + CST + classe na calculadora da Receita.">
        Situação RFB
      </th>
      <th className={cn(TH_NUM, "col-interna")} title={DICA_ALIQUOTA}>CBS %</th>
      <th className={cn(TH_NUM, "col-interna")} title="CBS por fora, sobre a base de saída, em 4 casas.">CBS (R$)</th>
      <th className={cn(TH_NUM, "col-interna")} title={`${DICA_ALIQUOTA} No IBS, a soma do estadual e do municipal.`}>IBS %</th>
      <th className={cn(TH_NUM, "col-interna")} title="IBS (UF + município) por fora, sobre a base de saída, em 4 casas.">IBS (R$)</th>
      {/* NET e GROSS (Gabriel, 01/12/2026): NET sem tributos (custo líquido + margem = a base de
          saída); GROSS com todos (o preço depois da reforma). Títulos em duas linhas. */}
      <th className={cn(TH_NUM, "col-interna")} title="NET depois da Reforma: sem tributos — custo líquido + margem (a base de saída, AK).">
        NET depois
        <br />
        reforma
      </th>
      {/* Em verde (Gabriel, 07/12/2026): é o preço que o quadro do produto calcula ("Preço de venda"). */}
      <th
        className={cn(TH_NUM, "col-interna col-gross-reforma")}
        title="GROSS depois da Reforma: com todos os tributos — preço base + CBS + IBS + ST × fator do cenário. É o preço de venda que o quadro do produto calcula."
      >
        GROSS depois
        <br />
        reforma
      </th>
      <th className={cn(TH_NUM, "col-interna")} title="Preço depois reforma − preço antes reforma (já com as edições da linha).">Dif. (R$)</th>
      <th className={cn(TH_NUM, "col-interna")} title="(Preço depois reforma − preço antes reforma) ÷ preço antes reforma.">Dif. (%)</th>
    </>
  );
}

/** Triângulo de aviso, na cor do texto (`currentColor`): vale nos dois temas. */
export function IconeAviso({ titulo, className }: { titulo: string; className?: string }) {
  return (
    <svg
      role="img"
      aria-label={titulo}
      viewBox="0 0 16 16"
      className={cn("inline-block size-3.5 shrink-0 align-[-2px] text-[var(--warning)]", className)}
      fill="currentColor"
    >
      <title>{titulo}</title>
      <path d="M8.9 1.6a1 1 0 0 0-1.8 0L.6 13.4A1 1 0 0 0 1.5 15h13a1 1 0 0 0 .9-1.6L8.9 1.6ZM8 5.2c.4 0 .8.3.8.8v3.6a.8.8 0 0 1-1.6 0V6c0-.5.4-.8.8-.8Zm0 8.2a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
    </svg>
  );
}

/** O indicador discreto de "alíquotas a caminho". */
export function IndicadorCarregando({ titulo = "Consultando a calculadora da Receita…" }: { titulo?: string }) {
  return (
    <span role="status" title={titulo} className="inline-flex items-center gap-1.5 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
      <span
        aria-hidden
        className="inline-block size-3 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--primary)] motion-reduce:animate-none"
      />
      <span className="sr-only">{titulo}</span>
    </span>
  );
}

/** Diferença com sinal explícito e cor neutra (como a variação do preço final: sem julgar). */
export function textoDiferenca(valor: number, sufixo = ""): string {
  if (valor === 0) return `0,000${sufixo}`;
  const absoluto = sufixo === "%" ? formatarPercentual(Math.abs(valor), 4) : formatarValor4(Math.abs(valor));
  return `${valor > 0 ? "+" : "−"}${absoluto}${sufixo}`;
}

const TRACO = <span className="text-[var(--text-muted)]">—</span>;

/** As 7 células de uma linha. `null` = produto novo (fora do escopo): "—" em todas. */
export function CelulasReforma({ reforma }: { reforma: ReformaDaLinha | null }) {
  const situacao = reforma === null ? TRACO : <Situacao reforma={reforma} />;
  const calc = reforma?.caso === "calculado" ? reforma : null;
  const titulo =
    reforma?.caso === "indisponivel"
      ? MENSAGEM_INDISPONIVEL
      : reforma?.caso === "semResposta"
        ? "A calculadora não devolveu esta combinação."
        : undefined;
  const r = calc?.resultado;

  return (
    <>
      <td className={cn(TD, "col-bloco text-[length:var(--fs-apoio)]")} title={titulo}>
        {/* `situacao-rfb`: na grade compacta (leitura padrão, 03/12/2026) a largura fixa de 8rem sai e a
            coluna mede o texto ("Calculado"); o "Sem tributação RTC no cadastro" quebra em linhas. */}
        <span className="situacao-rfb block w-32">{situacao}</span>
      </td>
      <td className={cn(TD_NUM, "col-interna")} title={titulo}>{textoAliquota(r?.efetivaCbs) ?? TRACO}</td>
      <td className={cn(TD_NUM, "col-interna")} title={titulo}>{r && r.cbs !== null ? formatarValor4(r.cbs) : TRACO}</td>
      <td
        className={cn(TD_NUM, "col-interna")}
        title={
          titulo ??
          (r && r.efetivaIbsUf !== null && r.efetivaIbsMun !== null
            ? `Estadual ${formatarPercentualLivre(r.efetivaIbsUf)}% + municipal ${formatarPercentualLivre(r.efetivaIbsMun)}%`
            : undefined)
        }
      >
        {textoAliquota(r?.efetivaIbs) ?? TRACO}
      </td>
      <td className={cn(TD_NUM, "col-interna")} title={titulo}>{r && r.ibs !== null ? formatarValor4(r.ibs) : TRACO}</td>
      {/* NET depois da reforma: a base de saída (AK), sem tributos (01/12/2026). */}
      <td className={cn(TD_NUM, "col-interna")} title={titulo}>{r && r.baseSaida !== null ? formatarValor4(r.baseSaida) : TRACO}</td>
      <td className={cn(TD_NUM, "col-interna col-gross-reforma font-semibold")} title={titulo}>
        {r && r.precoNovo !== null ? (
          r.verbaPassaDoCusto ? (
            // A VERBA PODE PASSAR DO CUSTO (Gabriel, 04/12/2026): o preço sai (custo líquido no piso de
            // R$ 0,01) e a célula avisa embaixo dele, com a explicação na dica.
            <span className="inline-flex flex-col items-end" title={AVISO_VERBA_PASSA_DO_CUSTO}>
              {formatarValor4(r.precoNovo)}
              <span className="inline-flex items-center gap-1 text-[length:var(--fs-apoio)] font-medium text-[var(--warning)]">
                <IconeAviso titulo={AVISO_VERBA_PASSA_DO_CUSTO} />
                Verba &gt; custo
              </span>
            </span>
          ) : (
            formatarValor4(r.precoNovo)
          )
        ) : calc ? (
          <span className="text-[var(--warning)]" title={`Sem preço novo: ${MOTIVO_SEM_PRECO[r?.semPrecoPor ?? "indice"]}.`}>—</span>
        ) : (
          TRACO
        )}
      </td>
      <td
        className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")}
        title={calc && calc.prFinal !== null ? `Preço final de hoje: ${formatarValor4(calc.prFinal)}` : titulo}
      >
        {calc && calc.difReais !== null ? textoDiferenca(calc.difReais) : TRACO}
      </td>
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")} title={titulo}>
        {calc && calc.difPct !== null ? textoDiferenca(calc.difPct, "%") : TRACO}
      </td>
    </>
  );
}

function Situacao({ reforma }: { reforma: ReformaDaLinha }) {
  switch (reforma.caso) {
    case "carregando":
      return <IndicadorCarregando />;
    case "semCadastro":
      return <span className="text-[var(--text-muted)]">Sem tributação RTC no cadastro</span>;
    case "indisponivel":
    case "semResposta":
      return TRACO;
    case "inconsistencia":
      return (
        <span className="inline-flex items-start gap-1 text-[var(--warning)]" title={reforma.mensagem}>
          <IconeAviso titulo={reforma.mensagem} className="mt-0.5" />
          <span>Inconsistência</span>
        </span>
      );
    case "calculado":
      return (
        <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
          {reforma.simulado ? "Simulado" : "Calculado"}
          {reforma.resultado.regimeNaoInformado && <IconeAviso titulo={AVISO_REGIME} />}
        </span>
      );
  }
}
