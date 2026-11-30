"use client";

import { cn } from "@/lib/cn";
import { formatarPercentualLivre, formatarValor, formatarValor3 } from "@/lib/formato";
import { AVISO_REGIME, MENSAGEM_INDISPONIVEL, type ReformaDaLinha } from "@/lib/reformaDaLinha";
import { IconeAviso, IndicadorCarregando, textoDiferenca } from "@/components/simulador-preco/CelulasReforma";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";
import type { NaturezaDoCenario } from "@/lib/cenariosReforma";
import { MOTIVO_SEM_PRECO, regraDoCst } from "@/lib/precoReforma";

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
  natureza,
  cabecalhoNoTitulo = false,
}: {
  reforma: ReformaDaLinha | null;
  rotuloDoCenario: string;
  natureza: NaturezaDoCenario;
  /**
   * O cenário e o selo já aparecem na barra do título de quem chama (Gabriel, 30/11/2026: quadro
   * sem rolagem): aqui o título fica só para leitor de tela, sem ocupar altura.
   */
  cabecalhoNoTitulo?: boolean;
}) {
  return (
    <section aria-label="Memória de cálculo do preço novo" className="flex flex-col gap-2">
      {cabecalhoNoTitulo ? (
        <h3 className="sr-only">Reforma — {rotuloDoCenario}</h3>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            Reforma — {rotuloDoCenario}
          </h3>
          <SeloDoCenario natureza={natureza} compacto />
        </div>
      )}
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

  const { resultado: r, parametros: c, aliquota: a, linha, percentuais: pc, campos } = reforma;
  const pctTexto = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${formatarPercentualLivre(v)}%`);
  const n = (v: number | null | undefined) => v ?? 0;
  const simNao = (b: boolean) => (b ? "sim" : "não");

  // TODOS os passos à vista (Gabriel, 30/11/2026: "cálculos e impostos, todos visíveis"): nada
  // fica só na dica do mouse. As parcelas que a conta não guarda à parte (IPI e frete em R$, PIS
  // e COFINS separados, IBS UF e Mun, margem e impostos de saída em R$) são refeitas aqui SÓ
  // PARA EXIBIR — a conta exata é a do `precoReforma.ts` — e somam os totais logo abaixo delas.
  const fator = c.fatorIcmsSt;
  const ativo = c.pisCofinsAtivo ? 1 : 0;
  const comprada = n(campos.qtdComprada);
  const bonificada = n(campos.qtdBonificada);
  const fatorBonif = campos.bonifGeraCredito || comprada <= 0 ? 1 : comprada / (comprada + bonificada);
  const simples = reforma.simplesNacional === "S";
  const cst = regraDoCst(a.cst);
  const fatorCredito = !cst.geraCredito ? 0 : simples ? reforma.creditoSimples : 100;
  const efetiva = (nominal: number, t: { reducao: number } | null) => (t === null ? null : nominal * (1 - t.reducao / 100));
  const efUf = efetiva(c.ibsUf, a.ibsUf);
  const efMun = efetiva(c.ibsMun, a.ibsMun);
  const parteDoIbs = (ef: number | null) =>
    r.creditoIbs === null || ef === null || !r.efetivaIbs ? null : (r.creditoIbs * ef) / r.efetivaIbs;
  const saida = (pct: number) => (r.precoBase === null ? null : (r.precoBase * pct) / 100);
  const pisSaida = n(pc.perPis) * ativo;
  const cofinsSaida = n(pc.perCofins) * ativo;

  // Item · Alíquota · R$ · % no preço, SEPARADOS POR CATEGORIA com as cores da grade (Gabriel,
  // 30/11/2026): Entrada verde, Custo vermelho, Saída azul e o fechamento do preço no verde do
  // grupo Preço. As categorias ficam lado a lado quando o quadro tem espaço — sem rolagem.
  const categorias: CategoriaDaDecomposicao[] = [
    {
      titulo: "Entrada",
      cor: "verde",
      itens: [
        // A linha "Qtd. comprada · bonificada" saiu (Gabriel, 30/11/2026: quadro sem rolagem): os
        // dois campos estão logo acima, no grupo Reforma.
        { rotulo: "Custo de compra", valor: linha.vlUltPCompra },
        { rotulo: "Rateio da bonificação (M)", aliquota: pctTexto(r.rateio * 100), apagado: true, semPeso: true },
        { rotulo: "= Preço médio (N)", valor: r.precoMedio, forte: true },
        { rotulo: "+ IPI", aliquota: pctTexto(n(pc.percIpi)), valor: (r.precoMedio * n(pc.percIpi)) / 100 },
        { rotulo: "+ Frete FOB", aliquota: pctTexto(n(pc.percFreteFob)), valor: (r.precoMedio * n(pc.percFreteFob)) / 100 },
        {
          rotulo: `Fator de crédito da bonificação (gera crédito: ${simNao(!!campos.bonifGeraCredito)})`,
          aliquota: pctTexto(fatorBonif * 100),
          apagado: true,
          semPeso: true,
        },
        {
          rotulo: `− Crédito de ICMS (R)${simples ? " · Simples: zero" : ""}`,
          aliquota: simples ? "0%" : pctTexto(n(linha.percIcmCusto) * fator),
          valor: r.creditoIcms,
        },
        { rotulo: "− Crédito de PIS", aliquota: pctTexto(Math.abs(n(pc.perPis)) * ativo), valor: n(linha.vlPisEnt) * ativo * fatorBonif },
        { rotulo: "− Crédito de COFINS", aliquota: pctTexto(Math.abs(n(pc.perCofins)) * ativo), valor: n(linha.vlCofinsEnt) * ativo * fatorBonif },
        { rotulo: "= Base RTC de entrada (V)", valor: r.baseEntrada, forte: true },
      ],
    },
    {
      titulo: "Custo",
      cor: "vermelha",
      itens: [
        {
          rotulo: `Crédito de CBS/IBS aproveitado${!cst.geraCredito ? " · CST não gera crédito" : simples ? " · fornecedor do Simples" : ""}`,
          aliquota: pctTexto(fatorCredito),
          apagado: true,
          semPeso: true,
        },
        { rotulo: "− Crédito de CBS (W)", aliquota: pctTexto(r.efetivaCbs), valor: r.creditoCbs },
        { rotulo: "− Crédito de IBS estadual", aliquota: pctTexto(efUf), valor: parteDoIbs(efUf) },
        { rotulo: "− Crédito de IBS municipal", aliquota: pctTexto(efMun), valor: parteDoIbs(efMun) },
        { rotulo: "= Custo NET (Y)", valor: r.custoNet, forte: true },
        {
          rotulo: `− Verba (AC, base ${campos.baseVerba === "GROSS" ? "GROSS" : "NET"})`,
          aliquota: campos.verbaFixa ? `${pctTexto(n(campos.verbaPct))} + ${formatarValor3(campos.verbaFixa)}` : pctTexto(n(campos.verbaPct)),
          valor: r.verba,
        },
        { rotulo: "= Custo líquido (AD)", valor: r.custoLiquido, forte: true },
      ],
    },
    {
      titulo: "Saída",
      cor: "azul",
      itens: [
        { rotulo: "+ Margem", aliquota: pctTexto(n(pc.margem)), valor: saida(n(pc.margem)) },
        { rotulo: `+ ICMS de saída (× fator ${String(fator).replace(".", ",")})`, aliquota: pctTexto(n(pc.percIcmsSaid) * fator), valor: saida(n(pc.percIcmsSaid) * fator) },
        { rotulo: `+ PIS de saída${ativo ? "" : " · inativo no cenário"}`, aliquota: pctTexto(pisSaida), valor: saida(pisSaida) },
        { rotulo: `+ COFINS de saída${ativo ? "" : " · inativo no cenário"}`, aliquota: pctTexto(cofinsSaida), valor: saida(cofinsSaida) },
        { rotulo: "Índice (AI): 1 − margem − impostos", aliquota: pctTexto(Math.round(r.indice * 1000000) / 10000), apagado: true, semPeso: true },
        { rotulo: "= Preço base (AJ): custo líquido ÷ índice", valor: r.precoBase, forte: true },
        { rotulo: "Base de saída (AK): preço base − ICMS − PIS/COFINS", valor: r.baseSaida, apagado: true, semPeso: true },
      ],
    },
    {
      titulo: "Reforma e preço",
      cor: "preco",
      itens: [
        { rotulo: "CBS nominal do cenário", aliquota: pctTexto(c.cbs), apagado: true, semPeso: true },
        { rotulo: "Redução da classe (CBS)", aliquota: pctTexto(a.cbs?.reducao), apagado: true, semPeso: true },
        { rotulo: "IBS nominal (estadual + municipal)", aliquota: `${pctTexto(c.ibsUf)} + ${pctTexto(c.ibsMun)}`, apagado: true, semPeso: true },
        {
          rotulo: "Redução da classe (IBS est. · mun.)",
          aliquota: `${pctTexto(a.ibsUf?.reducao)} · ${pctTexto(a.ibsMun?.reducao)}`,
          apagado: true,
          semPeso: true,
        },
        {
          rotulo: `+ CBS por fora (AM)${cst.tributaSaida ? "" : " · CST não tributa a saída"}`,
          aliquota: pctTexto(r.efetivaCbs),
          valor: r.cbs,
          casas: 2,
        },
        { rotulo: "+ IBS por fora (AO), estadual + municipal", aliquota: pctTexto(r.efetivaIbs), valor: r.ibs, casas: 2 },
        { rotulo: `+ ST (${formatarValor3(reforma.st)}) × fator ICMS/ST`, aliquota: `× ${String(fator).replace(".", ",")}`, valor: reforma.st * fator },
      ],
    },
  ];
  const total = r.precoNovo;
  const peso = (v: number | null | undefined) =>
    total === null || total === 0 || v === null || v === undefined ? "—" : `${formatarPercentualLivre(Math.round((v / total) * 10000) / 100)}%`;

  return (
    <div className="flex flex-col gap-1.5">
      {/* As quatro categorias lado a lado, na ordem da conta (Gabriel, 30/11/2026): Entrada, Custo,
          Saída e Reforma e preço. Duas a duas no espaço médio; uma embaixo da outra no estreito. */}
      <div className="grid gap-2 @2xl:grid-cols-2 @6xl:grid-cols-4">
        {categorias.map((cat) => (
          <table
            key={cat.titulo}
            // Gabriel, 30/11/2026: quadro sem rolagem — linhas com 1px de respiro e entrelinha curta.
            className="w-full self-start border-collapse overflow-hidden rounded-[var(--radius-md)] text-[length:var(--fs-apoio)] leading-tight"
            style={{ backgroundColor: COR_DA_CATEGORIA[cat.cor].leve }}
          >
            <thead>
              <tr
                className="text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]"
                style={{ backgroundColor: COR_DA_CATEGORIA[cat.cor].forte }}
              >
                <th className="py-0.5 pr-1 pl-2 text-left">{cat.titulo}</th>
                <th className="px-1 py-0.5 text-right font-medium text-[var(--text-muted)]" title="O percentual aplicado no item">Alíq.</th>
                <th className="px-1 py-0.5 text-right font-medium text-[var(--text-muted)]">R$</th>
                <th className="py-0.5 pr-2 pl-1 text-right font-medium text-[var(--text-muted)]" title="Quanto o item representa do preço depois da reforma">% preço</th>
              </tr>
            </thead>
            <tbody>
              {cat.itens.map((i) => (
                <tr
                  key={i.rotulo}
                  title={i.dica}
                  className={cn(i.forte && "border-t border-[var(--border)] font-semibold text-[var(--text-primary)]", i.apagado && "text-[var(--text-muted)]")}
                >
                  <td className="py-px pr-1 pl-2">{i.rotulo}</td>
                  <td className="tabular px-1 py-px text-right whitespace-nowrap">{i.aliquota ?? "—"}</td>
                  <td className="tabular px-1 py-px text-right whitespace-nowrap">
                    {i.valor === null || i.valor === undefined ? "—" : i.casas === 2 ? formatarValor(i.valor) : formatarValor3(i.valor)}
                  </td>
                  <td className="tabular py-px pr-2 pl-1 text-right whitespace-nowrap">{i.semPeso ? "—" : peso(i.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>

      {/* O preço depois da reforma (AR), em destaque, com 100% e a diferença para o de hoje — numa
          linha só (Gabriel, 30/11/2026: quadro sem rolagem); em tela estreita a diferença quebra. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 rounded-[var(--radius-md)] bg-[var(--positive-glow)] px-3 py-1">
        <span className="flex items-baseline gap-3 font-semibold">
          <span>= Preço depois reforma (AR)</span>
          <span className="tabular text-[length:var(--fs-titulo)] leading-tight">{total === null ? "—" : formatarValor3(total)}</span>
          {total !== null && <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">100%</span>}
        </span>
        {total === null ? (
          <span className="text-[var(--warning)]">— {MOTIVO_SEM_PRECO[r.semPrecoPor ?? "indice"]}</span>
        ) : (
          reforma.difReais !== null && (
            <span
              className="tabular text-[length:var(--fs-apoio)] text-[var(--text-secondary)]"
              title={reforma.prFinal === null ? undefined : `Preço antes reforma: ${formatarValor3(reforma.prFinal)}`}
            >
              Contra o preço antes reforma: {textoDiferenca(reforma.difReais)}
              {reforma.difPct !== null && ` (${textoDiferenca(reforma.difPct, "%")})`}
            </span>
          )
        )}
      </div>

      {/* As notas num parágrafo corrido de texto miúdo (Gabriel, 30/11/2026: quadro sem rolagem):
          situação, regime e a regra do CST lado a lado; o fundamento em até duas linhas, com o
          texto inteiro na dica. */}
      <ul className="flex flex-wrap gap-x-5 gap-y-0.5 text-[length:var(--fs-apoio)] leading-tight text-[var(--text-muted)]">
        <li>
          Situação na calculadora: {reforma.simulado ? "Simulado" : "Calculado"}
          {c.pisCofinsAtivo ? " · PIS/COFINS ativos" : " · sem PIS/COFINS"}
        </li>
        <li>
          Regime do fornecedor:{" "}
          {simples
            ? `Simples Nacional (crédito de CBS/IBS de ${formatarPercentualLivre(reforma.creditoSimples)}%, sem crédito de ICMS)`
            : reforma.simplesNacional === "N"
              ? "Regime Regular"
              : "não informado no cadastro (calculado como Regime Regular)"}
        </li>
        <li>
          CST {a.cst} · classe {a.cClassTrib} · NCM {a.ncm}: gera crédito na entrada {simNao(cst.geraCredito)}; tributa a
          saída {simNao(cst.tributaSaida)}
        </li>
        {r.regimeNaoInformado && (
          <li className="inline-flex items-start gap-1 text-[var(--warning)]">
            <IconeAviso titulo={AVISO_REGIME} className="mt-0.5" />
            <span>{AVISO_REGIME.charAt(0).toUpperCase() + AVISO_REGIME.slice(1)}.</span>
          </li>
        )}
        {a.fundamento && (
          <li className="line-clamp-2 basis-full whitespace-pre-line" title={a.fundamento}>
            <span className="font-medium text-[var(--text-secondary)]">Fundamento: </span>
            {a.fundamento}
          </li>
        )}
      </ul>
    </div>
  );
}

/** Uma linha da decomposição do preço depois da reforma. */
interface ItemDaDecomposicao {
  rotulo: string;
  /** O percentual aplicado no item, já formatado. Ausente = "—". */
  aliquota?: string;
  valor?: number | null;
  /** A explicação no `title` da linha (ex.: nominal e redução da CBS). */
  dica?: string;
  /** Total parcial: negrito, com traço em cima. */
  forte?: boolean;
  apagado?: boolean;
  /** CBS e IBS vêm com 2 casas, como a Receita; o resto com 3. */
  casas?: 2 | 3;
  /** Linha só informativa (a base de saída): sem "% no preço". */
  semPeso?: boolean;
}

/** Uma categoria da decomposição, com a cor da grade. */
interface CategoriaDaDecomposicao {
  titulo: string;
  cor: keyof typeof COR_DA_CATEGORIA;
  itens: ItemDaDecomposicao[];
}

/**
 * As cores das categorias: as da grade (Entrada verde, Custo vermelho, Saída azul — os tokens
 * `--faixa-*` do globals.css, iguais às faixas de mês do DRE) e o verde do grupo Preço. Forte no
 * título, leve nas linhas; cada tema tem os seus valores.
 */
const COR_DA_CATEGORIA = {
  verde: { forte: "var(--faixa-verde)", leve: "var(--faixa-verde-leve)" },
  vermelha: { forte: "var(--faixa-vermelha)", leve: "var(--faixa-vermelha-leve)" },
  azul: { forte: "var(--faixa-azul)", leve: "var(--faixa-azul-leve)" },
  preco: { forte: "var(--positive-glow)", leve: "transparent" },
} as const;
