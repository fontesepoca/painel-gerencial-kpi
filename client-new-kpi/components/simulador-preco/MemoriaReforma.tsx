"use client";

import { cn } from "@/lib/cn";
import { escalaParaCaber, formatarPercentualLivre, formatarValor4, textoDiferenca } from "@/lib/formato";
import { AVISO_REGIME, MENSAGEM_INDISPONIVEL, type ReformaDaLinha } from "@/lib/reformaDaLinha";
import { impostosDaLinha, motivoSemConta } from "@/lib/impostosDaLinha";
import { IconeAviso, IndicadorCarregando } from "@/components/simulador-preco/CelulasReforma";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";
import { FaixaNetGross } from "@/components/simulador-preco/FaixaNetGross";
import type { NaturezaDoCenario } from "@/lib/cenariosReforma";
import type { StEntradaDaCascata } from "@/lib/cascataDoPreco";
import { MOTIVO_SEM_PRECO, dicaSemCbsNaBase, regraDoCst } from "@/lib/precoReforma";
import { verbaPorParte } from "@/lib/verbaTotal";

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
  stEntrada,
}: {
  reforma: ReformaDaLinha | null;
  /** O ST de entrada, como linha informativa logo abaixo do custo de compra (spec 2026-12-10). */
  stEntrada?: StEntradaDaCascata;
  rotuloDoCenario: string;
  natureza: NaturezaDoCenario;
  /**
   * O cenário e o selo já aparecem na barra do título de quem chama (Gabriel, 30/11/2026: quadro
   * sem rolagem): aqui o título fica só para leitor de tela, sem ocupar altura.
   */
  cabecalhoNoTitulo?: boolean;
}) {
  return (
    <section aria-label="Memória de cálculo do preço novo" className="flex min-w-0 flex-col gap-2">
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
      <Corpo reforma={reforma} natureza={natureza} stEntrada={stEntrada} />
    </section>
  );
}

/**
 * O aviso no lugar da conta quando a Reforma não calculou (sem cadastro, carregando, indisponível,
 * sem resposta, inconsistência) — ou nulo quando calculou. Os dois modos do quadro usam o mesmo
 * (quadro simplificado, 02/12/2026).
 */
export function AvisoDaReforma({ reforma }: { reforma: ReformaDaLinha | null }): React.ReactNode {
  const aviso = (texto: React.ReactNode) => (
    <p className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
      {texto}
    </p>
  );

  if (reforma === null) return aviso("Corrija os campos marcados para ver o preço novo.");
  switch (reforma.caso) {
    case "semCadastro":
      return aviso(motivoSemConta(reforma));
    case "carregando":
      return aviso(
        <span className="inline-flex items-center gap-2">
          <IndicadorCarregando /> Consultando a calculadora da Receita…
        </span>,
      );
    case "indisponivel":
      return aviso(MENSAGEM_INDISPONIVEL);
    case "semResposta":
      return aviso(motivoSemConta(reforma));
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
      return null;
  }
}

function Corpo({
  reforma,
  natureza,
  stEntrada,
}: {
  reforma: ReformaDaLinha | null;
  natureza: NaturezaDoCenario;
  stEntrada?: StEntradaDaCascata;
}) {
  const impostos = impostosDaLinha(reforma);
  if (reforma === null || reforma.caso !== "calculado" || impostos === null) return <AvisoDaReforma reforma={reforma} />;

  const { resultado: r, parametros: c, aliquota: a, linha, percentuais: pc, campos } = reforma;
  const { entrada, custo, saida } = impostos;
  const partes = verbaPorParte(campos, r);
  const pctTexto = (v: number | null | undefined) => (v === null || v === undefined ? "" : `${pctTabela(v)}%`);
  const n = (v: number | null | undefined) => v ?? 0;
  const simNao = (b: boolean) => (b ? "sim" : "não");

  // TODOS os passos à vista (Gabriel, 30/11/2026: "cálculos e impostos, todos visíveis"): nada
  // fica só na dica do mouse. As parcelas da Entrada, do Custo e da Saída vêm do `impostosDaLinha`,
  // o mesmo que a grade lê (28/12/2026): os dois não têm como divergir. Só o IBS separado em UF e
  // Mun é aberto aqui, para exibir.
  const fator = c.fatorIcmsSt;
  const ativo = c.pisCofinsAtivo ? 1 : 0;
  const comprada = n(campos.qtdComprada);
  const bonificada = n(campos.qtdBonificada);
  const fatorBonif = campos.bonifGeraCredito || comprada <= 0 ? 1 : comprada / (comprada + bonificada);
  const simples = reforma.simplesNacional === "S";
  const cst = regraDoCst(a.cst);
  const efetiva = (nominal: number, t: { reducao: number } | null) => (t === null ? null : nominal * (1 - t.reducao / 100));
  const efUf = efetiva(c.ibsUf, a.ibsUf);
  const efMun = efetiva(c.ibsMun, a.ibsMun);
  const parteDoIbs = (ef: number | null) =>
    r.creditoIbs === null || ef === null || !r.efetivaIbs ? null : (r.creditoIbs * ef) / r.efetivaIbs;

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
        // Gabriel, 01/12/2026: sem rolagem lateral — rótulos curtos, de uma linha; a explicação
        // inteira vai na dica (`title`) da linha. Todos os valores continuam à vista.
        { rotulo: "Custo de compra", valor: linha.vlUltPCompra },
        // O ST de entrada (Gabriel, 10/12/2026): já está dentro do custo; só informativo.
        ...(stEntrada
          ? [{ rotulo: "ST entrada (no custo)", dica: "ST de entrada, já dentro do custo de compra: (1 + IVA) × int − ext, do PCEST. Não soma de novo.", aliquota: pctTexto(stEntrada.percentual), valor: stEntrada.valor, apagado: true, semPeso: true }]
          : []),
        { rotulo: "Rateio bonificação (M)", dica: "Rateio da bonificação (M)", aliquota: pctTexto(r.rateio * 100), apagado: true, semPeso: true },
        { rotulo: "= Preço médio (N)", valor: r.precoMedio, forte: true },
        { rotulo: "+ IPI", aliquota: pctTexto(entrada.ipi.pct), valor: entrada.ipi.valor },
        { rotulo: "+ Frete FOB", aliquota: pctTexto(entrada.frete.pct), valor: entrada.frete.valor },
        {
          rotulo: "Fator crédito bonificação",
          dica: `Fator de crédito da bonificação (gera crédito: ${simNao(!!campos.bonifGeraCredito)})`,
          aliquota: pctTexto(fatorBonif * 100),
          apagado: true,
          semPeso: true,
        },
        {
          rotulo: "− Crédito ICMS (R)",
          dica: `− Crédito de ICMS (R)${simples ? " · Simples: zero" : ""}`,
          aliquota: pctTexto(entrada.icms.pct),
          valor: entrada.icms.valor,
        },
        { rotulo: "− Crédito PIS", dica: "− Crédito de PIS", aliquota: pctTexto(entrada.pis.pct), valor: entrada.pis.valor },
        { rotulo: "− Crédito COFINS", dica: "− Crédito de COFINS", aliquota: pctTexto(entrada.cofins.pct), valor: entrada.cofins.valor },
        { rotulo: "= Custo após créditos antigos (V)", dica: "= Custo após os créditos de ICMS e PIS/COFINS (V), com o ST de entrada e o IPI", valor: entrada.total, forte: true },
      ],
    },
    {
      titulo: "Custo",
      cor: "vermelha",
      itens: [
        {
          rotulo: "Base do crédito CBS/IBS",
          dica: `Base do crédito de CBS/IBS, a da nota do fornecedor: NET ${formatarValor4(r.notaDoFornecedor.net)} − ICMS ${formatarValor4(r.notaDoFornecedor.icms)} − PIS/COFINS ${formatarValor4(r.notaDoFornecedor.pisCofins)} + frete ${formatarValor4(r.notaDoFornecedor.frete)}. Sem o ST e sem o IPI. Não soma na conta.`,
          valor: custo.base,
          apagado: true,
          semPeso: true,
        },
        {
          rotulo: "Crédito CBS/IBS aproveitado",
          dica: `Crédito de CBS/IBS aproveitado${!cst.geraCredito ? " · CST não gera crédito" : simples ? " · fornecedor do Simples" : ""}`,
          aliquota: pctTexto(custo.aproveitado),
          apagado: true,
          semPeso: true,
        },
        { rotulo: "− Crédito CBS (W)", dica: "− Crédito de CBS (W)", aliquota: pctTexto(custo.cbs.pct), valor: custo.cbs.valor },
        { rotulo: "− Crédito IBS est.", dica: "− Crédito de IBS estadual", aliquota: pctTexto(efUf), valor: parteDoIbs(efUf) },
        { rotulo: "− Crédito IBS mun.", dica: "− Crédito de IBS municipal", aliquota: pctTexto(efMun), valor: parteDoIbs(efMun) },
        { rotulo: "= Custo NET (Y)", valor: r.custoNet, forte: true },
        {
          // D13 sem padrão (01/12/2026): sem base escolhida, o rótulo não finge NET.
          rotulo: campos.baseVerba ? `− Verba (AC, ${campos.baseVerba})` : "− Verba (AC, base não escolhida)",
          dica: `− Verba (AC, base ${campos.baseVerba ?? "não escolhida"})`,
          aliquota: campos.verbaFixa ? `${pctTexto(n(campos.verbaPct))} + ${formatarValor4(campos.verbaFixa)}` : pctTexto(n(campos.verbaPct)),
          valor: partes.verba,
        },
        // O sell in e o sell out (spec 2026-12-30-simulador-sell-in-e-sell-out): só quando digitados, sempre no NET.
        ...(n(campos.sellInPct) > 0
          ? [{ rotulo: "− Sell in (AC, NET)", dica: "− Sell in (AC, sempre sobre o custo NET)", aliquota: pctTexto(n(campos.sellInPct)), valor: partes.sellIn }]
          : []),
        ...(n(campos.sellOutPct) > 0
          ? [{ rotulo: "− Sell out (AC, NET)", dica: "− Sell out (AC, sempre sobre o custo NET)", aliquota: pctTexto(n(campos.sellOutPct)), valor: partes.sellOut }]
          : []),
        { rotulo: "= Custo líquido (AD)", valor: custo.total, forte: true },
      ],
    },
    {
      titulo: "Saída",
      cor: "azul",
      // Com o ICMS sobre a CBS (lei MG, spec 2026-12-17): o modo 2 do memorial, em subitens.
      itens: r.icmsSobreCbs ? [
        { rotulo: "+ Margem base", dica: "+ Margem base, sem o efeito MG: AD ÷ (1 − M ÷ (1 − T)) − AD", aliquota: pctTexto(n(pc.margem)), valor: r.margemBase },
        { rotulo: "+ Ajuste SEF/MG", dica: "+ Ajuste SEF/MG: o que a margem precisa a mais para seguir exata em % do valor do produto com o ICMS sobre a CBS", valor: r.ajusteMg },
        { rotulo: "= Base de saída (AK)", dica: "= Base de saída (AK): custo líquido ÷ D; a base da CBS e do IBS", aliquota: `D ${pctTexto(Math.round(n(r.denominador) * 1000000) / 10000)}`, valor: r.baseSaida, forte: true },
        { rotulo: "Base do ICMS (com CBS)", dica: cst.tributaSaida ? "Base do ICMS: AK × (1 + CBS) ÷ (1 − ICMS − PIS/COFINS) — a CBS entra na base (lei MG)" : dicaSemCbsNaBase(a.cst), valor: r.baseIcms, apagado: true, semPeso: true },
        { rotulo: "+ ICMS saída", dica: `+ ICMS de saída sobre a base do ICMS (× fator ${String(fator).replace(".", ",")})`, aliquota: pctTexto(saida.icms.pct), valor: saida.icms.valor },
        { rotulo: "+ PIS/COFINS saída", dica: `+ PIS e COFINS de saída sobre a base do ICMS${ativo ? "" : " · inativo no cenário"}`, aliquota: pctTexto(n(saida.pis.pct) + n(saida.cofins.pct)), valor: r.pisCofinsSaida },
        { rotulo: "= Valor do produto", dica: "= Valor do produto na nota (vProd): AK + ICMS + PIS/COFINS; a margem é exata em % dele", valor: saida.cmv, forte: true },
      ] : [
        { rotulo: "+ Margem", aliquota: pctTexto(saida.margem.pct), valor: saida.margem.valor },
        { rotulo: "+ ICMS saída", dica: `+ ICMS de saída (× fator ${String(fator).replace(".", ",")})`, aliquota: pctTexto(saida.icms.pct), valor: saida.icms.valor },
        { rotulo: "+ PIS saída", dica: `+ PIS de saída${ativo ? "" : " · inativo no cenário"}`, aliquota: pctTexto(saida.pis.pct), valor: saida.pis.valor },
        { rotulo: "+ COFINS saída", dica: `+ COFINS de saída${ativo ? "" : " · inativo no cenário"}`, aliquota: pctTexto(saida.cofins.pct), valor: saida.cofins.valor },
        { rotulo: "Índice (AI)", dica: "Índice (AI): 1 − margem − impostos", aliquota: pctTexto(Math.round(r.indice * 1000000) / 10000), apagado: true, semPeso: true },
        { rotulo: "= Preço base (AJ)", dica: "= Preço base (AJ): custo líquido ÷ índice", valor: saida.cmv, forte: true },
        { rotulo: "Base de saída (AK)", dica: "Preço base sem ICMS (Preço CBS, IBS não incidem sobre ICMS)", valor: r.baseSaida, apagado: true, semPeso: true },
      ],
    },
    {
      titulo: "Reforma e preço",
      cor: "preco",
      itens: [
        { rotulo: "CBS nominal", dica: "CBS nominal do cenário", aliquota: pctTexto(c.cbs), apagado: true, semPeso: true },
        { rotulo: "Redução CBS", dica: "Redução da classe (CBS)", aliquota: pctTexto(a.cbs?.reducao), apagado: true, semPeso: true },
        { rotulo: "IBS nominal (est. + mun.)", dica: "IBS nominal (estadual + municipal)", aliquota: `${pctTexto(c.ibsUf)} + ${pctTexto(c.ibsMun)}`, apagado: true, semPeso: true },
        {
          rotulo: "Redução IBS (est. · mun.)",
          dica: "Redução da classe (IBS estadual · municipal)",
          aliquota: `${pctTexto(a.ibsUf?.reducao)} · ${pctTexto(a.ibsMun?.reducao)}`,
          apagado: true,
          semPeso: true,
        },
        {
          rotulo: "+ CBS por fora (AM)",
          dica: `+ CBS por fora (AM)${cst.tributaSaida ? "" : " · CST não tributa a saída"}`,
          aliquota: pctTexto(r.efetivaCbs),
          valor: r.cbs,
        },
        { rotulo: "+ IBS por fora (AO)", dica: "+ IBS por fora (AO), estadual + municipal", aliquota: pctTexto(r.efetivaIbs), valor: r.ibs },
        // O "×" e o fator presos por espaço inseparável: a alíquota quebra só entre as partes.
        r.icmsSobreCbs
          ? { rotulo: "+ ST × fator × (1 + CBS)", dica: cst.tributaSaida ? `+ ST (${formatarValor4(reforma.st)}) × fator ICMS/ST × (1 + CBS): a CBS entra na base do ST (lei MG)` : dicaSemCbsNaBase(a.cst), aliquota: `× ${String(fator).replace(".", ",")} × ${pctTexto(100 + (cst.tributaSaida ? n(r.efetivaCbs) : 0))}`, valor: r.stAjustado }
          : { rotulo: "+ ST × fator", dica: `+ ST (${formatarValor4(reforma.st)}) × fator ICMS/ST`, aliquota: `× ${String(fator).replace(".", ",")}`, valor: reforma.st * fator },
      ],
    },
  ];
  /** A categoria com mais linhas dita a altura de todas (01/12/2026). */
  const maxLinhas = Math.max(...categorias.map((c) => c.itens.length));
  const total = r.precoNovo;
  const peso = (v: number | null | undefined) =>
    total === null || total === 0 || v === null || v === undefined ? "" : `${pctTabela((v / total) * 100, 3)}%`;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {/* As quatro categorias lado a lado, na ordem da conta (Gabriel, 30/11/2026): Entrada, Custo,
          Saída e Reforma e preço. Gabriel, 01/12/2026: sem rolagem lateral — grade `auto-fit`
          (quantas couberem por linha, nunca mais larga que o quadro) e tabelas `table-fixed`,
          com as colunas de número de largura fixa e o item com o resto, cortado com reticências. */}
      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(19rem,100%),1fr))] gap-2">
        {categorias.map((cat) => (
          <table
            key={cat.titulo}
            // Gabriel, 30/11/2026: quadro sem rolagem — linhas com 1px de respiro e entrelinha curta.
            // 01/12/2026: linhas verticais leves entre as colunas, no mesmo `--border` fino das
            // divisórias internas da grade — separam sem competir com os números.
            className="h-full w-full min-w-0 table-fixed border-collapse overflow-hidden rounded-[var(--radius-md)] text-[length:var(--fs-apoio)] leading-tight"
            style={{ backgroundColor: COR_DA_CATEGORIA[cat.cor].leve }}
          >
            <colgroup>
              <col />
              <col className="w-[5rem]" />
              <col className="w-[5rem]" />
              <col className="w-[4.25rem]" />
            </colgroup>
            <thead>
              <tr
                className="text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]"
                style={{ backgroundColor: COR_DA_CATEGORIA[cat.cor].forte }}
              >
                <th className="break-words px-1 py-0.5 text-center" title={cat.titulo}>{cat.titulo}</th>
                <th className="break-words border-l border-[var(--border)] px-1 py-0.5 text-center font-medium text-[var(--text-muted)]" title="O percentual aplicado no item">Alíq.</th>
                <th className="break-words border-l border-[var(--border)] px-1 py-0.5 text-center font-medium text-[var(--text-muted)]" title="O valor do item em R$, dentro do preço final">Valor (R$)</th>
                <th className="break-words border-l border-[var(--border)] px-1 py-0.5 text-center font-medium text-[var(--text-muted)]" title="Quanto o item representa do preço de venda">% do Preço</th>
              </tr>
            </thead>
            <tbody>
              {cat.itens.map((i) => (
                <tr
                  key={i.rotulo}
                  title={i.dica ?? i.rotulo}
                  // Uma linha leve embaixo de cada linha (01/12/2026), no `--border` das divisórias.
                  // Texto que não cabe quebra de linha (01/12/2026), em vez de cortar com reticências; os
                  // números não quebram. As tabelas esticam até a mais alta (`h-full` na grade).
                  className={cn("border-b border-[var(--border)]", i.forte && "border-t font-semibold text-[var(--text-primary)]", i.apagado && "text-[var(--text-muted)]")}
                >
                  <td className="break-words py-px pr-1 pl-2">{i.rotulo}</td>
                  {/* A alíquota composta ("0,1% + 0,9%") pode quebrar ENTRE as partes, nunca dentro de
                      um número: assim nenhum valor some nem invade a coluna vizinha. */}
                  <td className="border-l border-[var(--border)] tabular px-1 py-px text-right">{i.aliquota ?? ""}</td>
                  <td className="border-l border-[var(--border)] tabular px-1 py-px text-right whitespace-nowrap">
                    <NumeroQueCabe texto={i.valor === null || i.valor === undefined ? "" : valorTabela(i.valor, 4)} cabe={9} />
                  </td>
                  <td className="border-l border-[var(--border)] tabular py-px pr-2 pl-1 text-right whitespace-nowrap"><NumeroQueCabe texto={i.semPeso ? "" : peso(i.valor)} cabe={7} /></td>
                </tr>
              ))}
              {/* Linhas vazias até a altura da maior categoria (01/12/2026): as quatro tabelas ficam
                  com a mesma altura e as linhas se alinham de uma tabela para a outra. */}
              {Array.from({ length: maxLinhas - cat.itens.length }, (_, k) => (
                <tr key={`vazia-${k}`} aria-hidden className="border-b border-[var(--border)]">
                  <td className="py-px pl-2">&nbsp;</td>
                  <td className="border-l border-[var(--border)] py-px" />
                  <td className="border-l border-[var(--border)] py-px" />
                  <td className="border-l border-[var(--border)] py-px" />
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
          <span>= Preço de Venda (AR)</span>
          {/* O selo do cenário escolhido (Gabriel, 02/12/2026), discreto, ao lado do rótulo. */}
          <SeloDoCenario natureza={natureza} compacto />
          <span className="tabular text-[length:var(--fs-titulo)] leading-tight">{total === null ? "" : formatarValor4(total)}</span>
          {total !== null && <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">100%</span>}
        </span>
        {total === null ? (
          <span className="text-[var(--warning)]">— {MOTIVO_SEM_PRECO[r.semPrecoPor ?? "indice"]}</span>
        ) : (
          reforma.difReais !== null && (
            <span
              className="tabular text-[length:var(--fs-apoio)] text-[var(--text-secondary)]"
              title={reforma.prFinal === null ? undefined : `Preço antes reforma: ${formatarValor4(reforma.prFinal)}`}
            >
              Contra o preço antes reforma: {textoDiferenca(reforma.difReais)}
              {reforma.difPct !== null && ` (${textoDiferenca(reforma.difPct, "%")})`}
            </span>
          )
        )}
      </div>

      <FaixaNetGross reforma={reforma} />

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
  /** O percentual aplicado no item, já formatado. Ausente = vazio. */
  aliquota?: string;
  valor?: number | null;
  /** A explicação no `title` da linha (ex.: nominal e redução da CBS). */
  dica?: string;
  /** Total parcial: negrito, com traço em cima. */
  forte?: boolean;
  apagado?: boolean;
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
export const COR_DA_CATEGORIA = {
  verde: { forte: "var(--faixa-verde)", leve: "var(--faixa-verde-leve)" },
  vermelha: { forte: "var(--faixa-vermelha)", leve: "var(--faixa-vermelha-leve)" },
  azul: { forte: "var(--faixa-azul)", leve: "var(--faixa-azul-leve)" },
  preco: { forte: "var(--positive-glow)", leve: "transparent" },
} as const;

/**
 * Os números das tabelas do quadro com UMA CASA A MAIS (Gabriel, 01/12/2026): R$ com 4 casas
 * (CBS e IBS com 3 — a Receita arredonda a 2, então a terceira mostra esse arredondamento),
 * alíquotas de 3 a 5 casas e o "% sobre preço final" com 3. Só exibição: a conta continua exata.
 * Negativo entre parênteses, como o resto do simulador.
 */
const FORMATOS_VALOR = new Map<number, Intl.NumberFormat>();
export function valorTabela(valor: number, casas: number): string {
  let f = FORMATOS_VALOR.get(casas);
  if (!f) {
    f = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
    FORMATOS_VALOR.set(casas, f);
  }
  const texto = f.format(Math.abs(valor));
  return valor < 0 ? `(${texto})` : texto;
}

const PCT_LIVRE = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 5 });
export function pctTabela(valor: number, casasFixas?: number): string {
  const texto = casasFixas === undefined ? PCT_LIVRE.format(Math.abs(valor)) : valorTabela(Math.abs(valor), casasFixas);
  return valor < 0 ? `(${texto})` : texto;
}

/**
 * Um número que ENCOLHE para caber na coluna de largura fixa (Gabriel, 02/12/2026: "o % se corta"
 * quando o valor passa de 2 casas antes da vírgula). `cabe` = os caracteres que a coluna mostra no
 * tamanho normal; acima, a fonte diminui na proporção (`escalaParaCaber`). As duas visões do quadro usam.
 */
export function NumeroQueCabe({ texto, cabe }: { texto: string; cabe: number }) {
  const escala = escalaParaCaber(texto, cabe);
  return escala === 1 ? <>{texto}</> : <span style={{ fontSize: `${escala}em` }}>{texto}</span>;
}
