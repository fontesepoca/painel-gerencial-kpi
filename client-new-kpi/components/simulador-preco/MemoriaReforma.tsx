"use client";

import { cn } from "@/lib/cn";
import { formatarPercentualLivre, formatarValor, formatarValor3 } from "@/lib/formato";
import { AVISO_REGIME, MENSAGEM_INDISPONIVEL, type ReformaDaLinha } from "@/lib/reformaDaLinha";
import { IconeAviso, IndicadorCarregando, textoDiferenca } from "@/components/simulador-preco/CelulasReforma";

/**
 * A memória de cálculo do preço novo no cenário escolhido (spec 2026-11-27-simulador-calculadora-
 * rtc, seção 3, "No quadro do produto"): o passo a passo de `ResultadoReforma`, na ordem da
 * tabela da spec, como a aba `Simulador_Individual` da v3, com o fundamento legal da calculadora.
 * As letras entre parênteses são as colunas da planilha.
 *
 * Os passos do meio vêm com 10 casas (só para exibir): aqui aparecem com 3, e as 10 no `title`.
 */
export function MemoriaReforma({
  reforma,
  rotuloDoCenario,
  oficial,
}: {
  reforma: ReformaDaLinha | null;
  rotuloDoCenario: string;
  oficial: boolean;
}) {
  return (
    <section aria-label="Memória de cálculo do preço novo" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
          Reforma — {rotuloDoCenario}
        </h3>
        {oficial ? (
          <span className="rounded-[var(--radius-sm)] border border-[var(--positive)] bg-[var(--positive-glow)] px-1.5 py-0.5 text-[length:var(--fs-apoio)] font-semibold text-[var(--positive)]">
            Oficial RFB
          </span>
        ) : (
          <span className="rounded-[var(--radius-sm)] border border-[var(--warning)] bg-[var(--warning-glow)] px-1.5 py-0.5 text-[length:var(--fs-apoio)] font-semibold text-[var(--warning)]">
            Estimativa — não usar para tributação
          </span>
        )}
      </div>
      <Corpo reforma={reforma} />
    </section>
  );
}

function Corpo({ reforma }: { reforma: ReformaDaLinha | null }) {
  const aviso = (texto: React.ReactNode) => (
    <p className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
      {texto}
    </p>
  );

  if (reforma === null) return aviso("Corrija os campos marcados para ver o preço novo.");
  switch (reforma.caso) {
    case "semCadastro":
      return aviso("Sem tributação RTC no cadastro: falta NCM, CST ou classe tributária no produto.");
    case "carregando":
      return aviso(
        <span className="inline-flex items-center gap-2">
          <IndicadorCarregando /> Consultando a calculadora da Receita…
        </span>,
      );
    case "indisponivel":
      return aviso(MENSAGEM_INDISPONIVEL);
    case "semResposta":
      return aviso("A calculadora não devolveu esta combinação; preço novo não calculado.");
    case "inconsistencia":
      return aviso(
        <span className="inline-flex items-start gap-1.5 text-[var(--warning)]">
          <IconeAviso titulo={reforma.mensagem} className="mt-0.5" />
          <span>
            {reforma.mensagem}
            {reforma.aliquota.erro?.codigo && (
              <span className="ml-1 text-[var(--text-muted)]">({reforma.aliquota.erro.codigo})</span>
            )}
          </span>
        </span>,
      );
    case "calculado":
      break;
  }

  const { resultado: r, parametros: c, aliquota: a } = reforma;
  const reducao = (t: { reducao: number } | null) => (t && t.reducao !== 0 ? ` · redução ${formatarPercentualLivre(t.reducao)}%` : "");

  return (
    <div className="flex flex-col gap-2">
      {/* Duas colunas só quando o ESPAÇO do quadro deixa (container query, e não a largura da
          tela): ao lado dos campos, a memória fica numa coluna estreita e vai em uma só. */}
      <div className="grid gap-x-6 gap-y-0.5 text-[length:var(--fs-base)] @2xl:grid-cols-2">
        <div className="flex flex-col gap-0.5">
          <Passo rotulo="Rateio da bonificação (M)" texto={`${formatarPercentualLivre(r.rateio * 100)}%`} apagado />
          <Passo rotulo="Preço médio (N)" valor={r.precoMedio} />
          <Passo rotulo="− Crédito de ICMS (R)" valor={r.creditoIcms} />
          <Passo rotulo="− Crédito de PIS e COFINS" valor={r.creditoPisCofins} />
          <Passo rotulo="Base RTC de entrada (V)" valor={r.baseEntrada} forte />
          <Passo
            rotulo="CBS efetiva"
            texto={r.efetivaCbs === null ? "—" : `${formatarPercentualLivre(r.efetivaCbs)}%`}
            detalhe={`nominal ${formatarPercentualLivre(c.cbs)}%${reducao(a.cbs)}`}
            apagado
          />
          <Passo
            rotulo="IBS efetivo (UF + Mun)"
            texto={r.efetivaIbs === null ? "—" : `${formatarPercentualLivre(r.efetivaIbs)}%`}
            detalhe={`nominal ${formatarPercentualLivre(c.ibsUf)}% + ${formatarPercentualLivre(c.ibsMun)}%${reducao(a.ibsUf)}`}
            apagado
          />
          <Passo rotulo="− Crédito de CBS (W)" valor={r.creditoCbs} />
          <Passo rotulo="− Crédito de IBS (X)" valor={r.creditoIbs} />
          <Passo rotulo="Custo NET (Y)" valor={r.custoNet} forte />
        </div>
        <div className="flex flex-col gap-0.5">
          <Passo rotulo="− Verba (AC)" valor={r.verba} />
          <Passo rotulo="Custo líquido (AD)" valor={r.custoLiquido} forte />
          <Passo rotulo="Índice (AI)" texto={r.indice.toFixed(6).replace(".", ",")} detalhe="sem a CBS: ela vai por fora" apagado />
          <Passo rotulo="Preço base (AJ)" valor={r.precoBase} />
          <Passo rotulo="Base de saída (AK)" valor={r.baseSaida} apagado />
          <Passo rotulo="+ CBS por fora (AM)" texto={r.cbs === null ? "—" : formatarValor(r.cbs)} />
          <Passo rotulo="+ IBS por fora (AO)" texto={r.ibs === null ? "—" : formatarValor(r.ibs)} />
          <Passo
            rotulo="+ ST × fator ICMS/ST"
            texto={`${formatarValor3(reforma.st)} × ${String(c.fatorIcmsSt).replace(".", ",")}`}
            apagado
          />
          <div className="mt-1 rounded-[var(--radius-md)] bg-[var(--positive-glow)] px-3 py-2">
            <div className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
              Preço novo (AR)
            </div>
            {r.precoNovo === null ? (
              <div className="text-[var(--warning)]">— impostos + margem ≥ 100% no cenário</div>
            ) : (
              <div className="flex items-baseline justify-between gap-2">
                <span className="tabular text-[length:var(--fs-titulo)] font-semibold">{formatarValor3(r.precoNovo)}</span>
                {reforma.difReais !== null && (
                  <span
                    className="tabular text-[length:var(--fs-apoio)] text-[var(--text-secondary)]"
                    title={reforma.prFinal === null ? undefined : `Preço final de hoje: ${formatarValor3(reforma.prFinal)}`}
                  >
                    {textoDiferenca(reforma.difReais)}
                    {reforma.difPct !== null && ` (${textoDiferenca(reforma.difPct, "%")})`}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <ul className="flex flex-col gap-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
        <li>
          Situação na calculadora: {reforma.simulado ? "Simulado" : "Calculado"}
          {c.pisCofinsAtivo ? " · PIS/COFINS ativos" : " · sem PIS/COFINS"}
        </li>
        {r.regimeNaoInformado && (
          <li className="inline-flex items-start gap-1 text-[var(--warning)]">
            <IconeAviso titulo={AVISO_REGIME} className="mt-0.5" />
            <span>{AVISO_REGIME.charAt(0).toUpperCase() + AVISO_REGIME.slice(1)}.</span>
          </li>
        )}
        {a.fundamento && (
          <li className="whitespace-pre-line">
            <span className="font-medium text-[var(--text-secondary)]">Fundamento: </span>
            {a.fundamento}
          </li>
        )}
      </ul>
    </div>
  );
}

function Passo({
  rotulo,
  valor,
  texto,
  detalhe,
  forte,
  apagado,
}: {
  rotulo: string;
  valor?: number | null;
  texto?: string;
  detalhe?: string;
  forte?: boolean;
  apagado?: boolean;
}) {
  const mostrado = texto ?? (valor === null || valor === undefined ? "—" : formatarValor3(valor));
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3",
        forte && "border-t border-[var(--border)] pt-1 font-semibold",
        apagado && "text-[var(--text-muted)]",
      )}
    >
      <span>
        {rotulo}
        {detalhe && <span className="ml-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">({detalhe})</span>}
      </span>
      <span className="tabular" title={texto === undefined && valor !== null && valor !== undefined ? String(valor).replace(".", ",") : undefined}>
        {mostrado}
      </span>
    </div>
  );
}
