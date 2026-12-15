"use client";

import { Fragment, useState } from "react";
import { cn } from "@/lib/cn";
import { cascataDoPreco, type StEntradaDaCascata, type EtapaDaCascata, type LinhaDaCascata, type TaxaDaConta, type TipoDaTaxa } from "@/lib/cascataDoPreco";
import type { NaturezaDoCenario } from "@/lib/cenariosReforma";
import type { ReformaDaLinha } from "@/lib/reformaDaLinha";
import { AvisoDaReforma, COR_DA_CATEGORIA, NumeroQueCabe, pctTabela, valorTabela } from "@/components/simulador-preco/MemoriaReforma";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";

/**
 * A visão SIMPLIFICADA do quadro do produto (spec 2026-12-02-simulador-quadro-simplificado; Gabriel,
 * 02/12/2026): do custo de compra ao preço de venda numa tabela só, na ordem da planilha dele —
 * 1. Custo, 2. Formação, 3. Por fora e Resultado. As linhas vêm de `cascataDoPreco` (nenhuma conta
 * nova; o "Modo auditoria" mostra o passo a passo do cálculo inteiro).
 *
 * <b>Base × taxa = valor (Gabriel, 07/12/2026).</b> Cada linha mostra a sua conta: a base (sempre um
 * valor que já apareceu acima — o custo de compra ou um subtotal), as taxas, cada uma com a etiqueta
 * do que é — alíquota (imposto), proporção (quantidade), comercial (margem, verba, frete) ou R$ fixo
 * —, e o valor.
 *
 * <b>Hover em cada célula</b>: o item diz o que a linha é; a base, de que linha ela vem; cada taxa,
 * o que é e de onde vem; o valor, a conta com os números; o % do preço, a divisão. <b>Expandir</b>: a
 * linha com ▸ abre o passo a passo; o título da etapa abre ou fecha todos os passos dela.
 */
export function CascataDoPreco({
  reforma,
  natureza,
  stEntrada,
}: {
  reforma: ReformaDaLinha | null;
  natureza: NaturezaDoCenario;
  /** O ST de entrada, como linha informativa logo abaixo do custo de compra (spec 2026-12-10). */
  stEntrada?: StEntradaDaCascata;
}) {
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set());
  if (reforma === null || reforma.caso !== "calculado") return <AvisoDaReforma reforma={reforma} />;

  const { linhas, precoVenda, motivoSemPreco } = cascataDoPreco(reforma, stEntrada);
  const peso = (v: number | null) =>
    precoVenda === null || precoVenda === 0 || v === null ? "" : `${pctTabela((v / precoVenda) * 100, 2)}%`;
  const pesoDica = (v: number | null) =>
    precoVenda === null || precoVenda === 0 || v === null
      ? undefined
      : `${valorTabela(Math.abs(v), 4)} ÷ ${valorTabela(precoVenda, 4)} (o preço de venda) = ${pctTabela(Math.abs(v / precoVenda) * 100, 2)}% do preço`;
  const etapas = ETAPAS.filter((e) => e.id !== "resultado");
  const alternar = (ids: string[], abrir: boolean) =>
    setAbertas((a) => {
      const novo = new Set(a);
      for (const id of ids) {
        if (abrir) novo.add(id);
        else novo.delete(id);
      }
      return novo;
    });

  return (
    <div className="flex flex-col gap-1.5">
      <LegendaDasTaxas />
      <table
        aria-label="Do custo de compra ao preço de venda: base × taxa = valor"
        className="w-full min-w-0 table-fixed border-collapse overflow-hidden rounded-[var(--radius-md)] text-[length:var(--fs-base)] leading-snug"
      >
        <colgroup>
          <col />
          <col className="w-[9.5rem]" />
          <col className="w-[11rem]" />
          <col className="w-[7rem]" />
          <col className="w-[6.5rem]" />
        </colgroup>
        <thead>
          <tr className="border-b border-[var(--border-strong)] text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
            <th className="px-2 py-0.5 text-left align-middle" title="Passe o mouse em cada célula para ver a conta; clique na linha com ▸ para o passo a passo">
              Item
            </th>
            <th className="border-l border-[var(--border)] px-1 py-0.5 text-right align-middle" title="O valor de onde a linha parte: o custo de compra ou um subtotal acima">
              Base (R$)
            </th>
            <th className="border-l border-[var(--border)] px-1 py-0.5 text-right align-middle" title="O que se aplica sobre a base; a etiqueta diz o que a taxa é">
              × Taxa
            </th>
            <th className="border-l border-[var(--border)] px-1 py-0.5 text-right align-middle" title="Base × taxas; nos subtotais, a soma das linhas desde o subtotal anterior">
              = Valor (R$)
            </th>
            <th className="border-l border-[var(--border)] px-2 py-0.5 text-right align-middle" title="Quanto o item representa do preço de venda">
              % do preço
            </th>
          </tr>
        </thead>
        <tbody>
          {etapas.map((etapa) => {
            const daEtapa = linhas.filter((l) => l.etapa === etapa.id);
            const comPassos = daEtapa.filter((l) => l.passos && l.passos.length > 0).map((l) => l.id);
            const todasAbertas = comPassos.length > 0 && comPassos.every((id) => abertas.has(id));
            return (
              <Fragment key={etapa.id}>
                <tr style={{ backgroundColor: COR_DA_CATEGORIA[etapa.cor].forte }}>
                  <th
                    colSpan={5}
                    scope="colgroup"
                    className="px-2 py-0.5 text-center text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]"
                  >
                    {comPassos.length === 0 ? (
                      etapa.titulo
                    ) : (
                      <button
                        type="button"
                        aria-expanded={todasAbertas}
                        onClick={() => alternar(comPassos, !todasAbertas)}
                        title={`${todasAbertas ? "Fechar" : "Abrir"} o passo a passo de todas as linhas de ${etapa.titulo}. ${etapa.dica}`}
                        className="inline-flex items-center gap-1 uppercase hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]"
                      >
                        <Seta aberta={todasAbertas} />
                        {etapa.titulo}
                      </button>
                    )}
                  </th>
                </tr>
                {daEtapa.map((l) => (
                  <Fragment key={l.id}>
                    <LinhaDaTabela
                      linha={l}
                      peso={peso(l.valor)}
                      pesoDica={pesoDica(l.valor)}
                      fundo={COR_DA_CATEGORIA[etapa.cor].leve}
                      aberta={abertas.has(l.id)}
                      onAlternar={() => alternar([l.id], !abertas.has(l.id))}
                    />
                    {abertas.has(l.id) && l.passos && (
                      <tr className="border-b border-[var(--border)]" style={{ backgroundColor: COR_DA_CATEGORIA[etapa.cor].leve }}>
                        <td colSpan={5} className="py-1 pr-2 pl-9">
                          <ol className="tabular border-l-2 border-[var(--border-strong)] pl-3 text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-secondary)]">
                            {l.passos.map((p, i) => (
                              <li key={i}>{p}</li>
                            ))}
                          </ol>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </Fragment>
            );
          })}
          {/* O resultado, em destaque, com o selo do cenário escolhido (Gabriel, 02/12/2026). */}
          {(() => {
            const venda = linhas.find((l) => l.id === "precoVenda");
            return (
              <tr style={{ backgroundColor: COR_DA_CATEGORIA.preco.forte }} className="font-semibold">
                <td colSpan={3} className="px-2 py-0.5" title={venda?.descricao}>
                  <span className="flex flex-wrap items-center gap-2">
                    <span>(=) Preço de venda</span>
                    <SeloDoCenario natureza={natureza} compacto />
                  </span>
                </td>
                {precoVenda === null ? (
                  <td colSpan={2} className="px-2 py-0.5 text-right text-[var(--warning)]">
                    — {motivoSemPreco}
                  </td>
                ) : (
                  <>
                    <td
                      title={venda?.conta}
                      className="tabular border-l border-[var(--border)] px-1 py-0.5 text-right text-[length:var(--fs-titulo)] leading-tight whitespace-nowrap"
                    >
                      <NumeroQueCabe texto={valorTabela(precoVenda, 4)} cabe={7} />
                    </td>
                    <td className="tabular border-l border-[var(--border)] py-0.5 pr-2 pl-1 text-right">100%</td>
                  </>
                )}
              </tr>
            );
          })()}
        </tbody>
      </table>
      <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
        Passe o mouse em cada célula para ver a conta; clique nas linhas com ▸ para o passo a passo. Valores com 4 casas: a conta usa o
        número exato, então uma soma feita à mão pode diferir em 0,0001.
      </p>
    </div>
  );
}

const ETAPAS: ReadonlyArray<{ id: EtapaDaCascata; titulo: string; dica: string; cor: keyof typeof COR_DA_CATEGORIA }> = [
  { id: "custo", titulo: "Custo", dica: "Do custo de compra ao custo líquido: bonificação, créditos e verba.", cor: "verde" },
  {
    id: "formacao",
    titulo: "Formação",
    dica: "Do custo líquido ao preço base: a margem e os impostos de saída, em % do próprio preço base.",
    cor: "vermelha",
  },
  { id: "porFora", titulo: "Por fora", dica: "Do preço base ao preço de venda: CBS, IBS e ST, somados por fora.", cor: "azul" },
  { id: "resultado", titulo: "Resultado", dica: "", cor: "preco" },
];

/**
 * A cor de cada tipo de taxa. Os tokens já existem nos dois temas (claro e escuro); o fundo é a
 * mesma cor a 14%, como os selos do simulador.
 */
const COR_DA_TAXA: Record<TipoDaTaxa, string> = {
  aliquota: "var(--primary)",
  proporcao: "var(--positive)",
  comercial: "var(--faixa-vermelha-cheia)",
  fixo: "var(--text-muted)",
};
const NOME_DA_TAXA: Record<TipoDaTaxa, string> = {
  aliquota: "alíquota",
  proporcao: "proporção",
  comercial: "comercial",
  fixo: "R$ fixo",
};
const EXPLICACAO_DA_TAXA: Record<TipoDaTaxa, string> = {
  aliquota: "imposto",
  proporcao: "conta de quantidade",
  comercial: "margem, verba e frete",
  fixo: "valor digitado ou da nota",
};

function Seta({ aberta }: { aberta: boolean }) {
  return (
    <span aria-hidden className={cn("inline-block w-3 shrink-0 transition-transform motion-reduce:transition-none", aberta && "rotate-90")}>
      ›
    </span>
  );
}

function Etiqueta({ tipo, texto }: { tipo: TipoDaTaxa; texto?: string }) {
  const cor = COR_DA_TAXA[tipo];
  return (
    <span
      className="ml-1 inline-block rounded-[var(--radius-sm)] px-1 font-sans text-[length:var(--fs-rotulo)] leading-tight font-medium"
      style={{ color: cor, backgroundColor: `color-mix(in srgb, ${cor} 14%, transparent)` }}
    >
      {texto ?? NOME_DA_TAXA[tipo]}
    </span>
  );
}

function LegendaDasTaxas() {
  const tipos: TipoDaTaxa[] = ["aliquota", "proporcao", "comercial", "fixo"];
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
      {tipos.map((t) => (
        <span key={t}>
          <Etiqueta tipo={t} /> {EXPLICACAO_DA_TAXA[t]}
        </span>
      ))}
    </p>
  );
}

/** O texto miúdo embaixo de um número ou rótulo: de onde ele saiu. */
const NOTA = "block font-sans text-[length:var(--fs-rotulo)] font-normal leading-tight whitespace-normal text-[var(--text-muted)]";

function Taxa({ taxa: t }: { taxa: TaxaDaConta }) {
  const numero = t.unidade === "%" ? `${pctTabela(t.valor)}%` : valorTabela(t.valor, 4);
  return (
    <span className="block cursor-help" title={t.dica ?? t.nota}>
      <span className="whitespace-nowrap">
        {t.op && t.op !== "×" ? `${t.op} ` : ""}
        {numero}
        {t.tipo && <Etiqueta tipo={t.tipo} texto={t.etiqueta} />}
      </span>
      {t.nota && <span className={NOTA}>{t.nota}</span>}
    </span>
  );
}

function LinhaDaTabela({
  linha: l,
  peso,
  pesoDica,
  fundo,
  aberta,
  onAlternar,
}: {
  linha: LinhaDaCascata;
  peso: string;
  pesoDica: string | undefined;
  fundo: string;
  aberta: boolean;
  onAlternar: () => void;
}) {
  const subtotal = l.sinal === "=";
  const texto = `${l.sinal ? `(${l.sinal}) ` : ""}${l.rotulo}`;
  const temPassos = (l.passos?.length ?? 0) > 0;
  return (
    <tr
      style={{ backgroundColor: fundo }}
      className={cn("border-b border-[var(--border)] align-top", subtotal && "border-t font-semibold text-[var(--text-primary)]")}
    >
      <td className="py-0.5 pr-1 pl-2 break-words" title={l.descricao}>
        {temPassos ? (
          // O passo a passo abre no clique ou por teclado (Enter/Espaço, é um botão); cada um sozinho.
          <button
            type="button"
            aria-expanded={aberta}
            onClick={onAlternar}
            className="flex w-full items-start gap-1 text-left hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]"
          >
            <Seta aberta={aberta} />
            <span>
              {texto}
              {l.nota && <span className={NOTA}>{l.nota}</span>}
            </span>
          </button>
        ) : (
          <span className="block pl-4">
            {texto}
            {l.nota && <span className={NOTA}>{l.nota}</span>}
          </span>
        )}
      </td>
      <td className="tabular border-l border-[var(--border)] px-1 py-0.5 text-right" title={l.baseDica}>
        {l.base !== null && (
          <>
            <NumeroQueCabe texto={valorTabela(l.base, 4)} cabe={11} />
            {l.baseRotulo && <span className={NOTA}>{l.baseRotulo}</span>}
          </>
        )}
      </td>
      <td className="tabular border-l border-[var(--border)] px-1 py-0.5 text-right">
        {l.taxas.map((t, i) => (
          <Taxa key={i} taxa={t} />
        ))}
      </td>
      <td className="tabular border-l border-[var(--border)] px-1 py-0.5 text-right whitespace-nowrap" title={l.conta}>
        <NumeroQueCabe texto={l.valor === null ? "" : valorTabela(l.valor, 4)} cabe={11} />
      </td>
      <td className="tabular border-l border-[var(--border)] py-0.5 pr-2 pl-1 text-right whitespace-nowrap" title={pesoDica}>
        <NumeroQueCabe texto={peso} cabe={9} />
      </td>
    </tr>
  );
}
