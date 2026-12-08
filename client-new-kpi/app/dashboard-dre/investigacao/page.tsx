"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { useInvestigacao } from "@/hooks/useDashboardDre";
import { useDetalhe } from "@/hooks/useDreGerencial";
import { EstadoDaApuracao } from "@/components/dashboard-dre/EstadoDaApuracao";
import { Cascata } from "@/components/dashboard-dre/graficos/Cascata";
import { BarrasHorizontais } from "@/components/dashboard-dre/graficos/BarrasHorizontais";
import { TabelaDeLancamentos } from "@/components/dashboard-dre/TabelaDeLancamentos";
import { semBaixasEstornadas } from "@/lib/baixasEstornadas";
import { concentracao } from "@/lib/dashboardDre/desvios";
import { lerFoco } from "@/lib/dashboardDre/foco";
import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import {
  formatarCompacto,
  formatarVariacao,
} from "@/lib/dashboardDre/formatar";
import { filtroDoDetalhe } from "@/lib/dashboardDre/filtroDoDetalhe";
import type { FiltrosDoDashboard } from "@/lib/dashboardDre/filtros";
import type { DetalheDisponivel } from "@/types/dre-gerencial";

const TOTALIZADORES = [
  { id: "lucro-liquido", nome: "Lucro Líquido" },
  { id: "resultado-operacional", nome: "Resultado Operacional" },
] as const;

/**
 * Investigação: do número ao lançamento. A ponte mostra de onde veio a variação; o diagnóstico
 * lista as maiores oscilações (nova × recorrente); clicar numa linha carrega os lançamentos dela,
 * com o desvio contra a média da conta e a concentração por fornecedor. Os lançamentos vêm do
 * MESMO detalhamento do DRE (duplo clique) — não há consulta nova.
 */
export default function Investigacao() {
  const { filtros, pronto } = useFiltrosDoDashboard();
  // A chave pelos filtros: mudar período, filiais, regime ou base recomeça a tela do zero — a
  // seleção e a tabela de lançamentos da apuração anterior não podem ficar valendo.
  return (
    <Corpo key={JSON.stringify(filtros)} filtros={filtros} pronto={pronto} />
  );
}

function Corpo({
  filtros,
  pronto,
}: {
  filtros: FiltrosDoDashboard;
  pronto: boolean;
}) {
  const foco = lerFoco(useSearchParams().get("foco"));
  const [totalizador, setTotalizador] =
    useState<(typeof TOTALIZADORES)[number]["id"]>("lucro-liquido");
  const [escolhida, setEscolhida] = useState<{
    chave: string;
    descricao: string;
  } | null>(foco ? { chave: foco.chave, descricao: foco.descricao } : null);

  const { data, isFetching, error } = useInvestigacao(filtros, pronto);
  const detalhe = useDetalhe();

  function carregar(d: DetalheDisponivel) {
    detalhe.mutate({
      ...filtroDoDetalhe(filtros),
      tipo: "lancamentos",
      bloco: d.bloco ?? null,
      chave: d.chave ?? null,
      sobra: d.sobra ?? null,
    });
  }

  function abrir(
    chaveOrdem: string,
    descricao: string,
    d: DetalheDisponivel | null,
  ) {
    setEscolhida({ chave: chaveOrdem, descricao });
    if (d && d.tipo === "lancamentos") carregar(d);
    else detalhe.reset(); // linha sem lançamentos (total): não deixa a tabela da anterior na tela
  }

  // Vindo da Matriz ou dos Centros: carrega os lançamentos da linha clicada, uma única vez.
  const carregouOFoco = useRef(false);
  useEffect(() => {
    if (carregouOFoco.current || !pronto || !foco?.detalhe) return;
    carregouOFoco.current = true;
    carregar(foco.detalhe);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto]);

  const ponte = data?.pontes.find((p) => p.totalizador === totalizador) ?? null;
  const { visiveis: lancamentos, ocultos } = semBaixasEstornadas(
    detalhe.data?.lancamentos ?? [],
    filtros.ocultarBaixas,
  );
  const focoForaDoDiagnostico =
    foco !== null &&
    data !== undefined &&
    !data.pontes.some((p) =>
      p.barras.some((b) => b.chaveOrdem === foco.chave),
    ) &&
    !data.oscilacoes.some((o) => o.chaveOrdem === foco.chave);
  const conc = concentracao(
    lancamentos.map((l) => ({ fornecedor: l.fornecedor, valor: l.vPago })),
    5,
  );

  return (
    <EstadoDaApuracao
      pronto={pronto}
      carregando={isFetching && !data}
      erro={error}
    >
      {data && (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
                Ponte de variação
              </h2>
              <div
                role="group"
                aria-label="Totalizador da ponte"
                className="flex gap-1"
              >
                {TOTALIZADORES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={totalizador === t.id}
                    onClick={() => setTotalizador(t.id)}
                    className="rounded-[var(--radius-sm)] px-3 py-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)] aria-pressed:bg-[var(--primary-dim)] aria-pressed:text-[var(--text-primary)]"
                  >
                    {t.nome}
                  </button>
                ))}
              </div>
            </div>

            {ponte ? (
              <Cascata
                rotuloBase="Base"
                valorBase={ponte.valorBase}
                rotuloAtual="Atual"
                valorAtual={ponte.valorAtual}
                barras={ponte.barras.map((b) => ({
                  rotulo: b.rotulo,
                  delta: b.delta,
                  chave: b.chaveOrdem,
                }))}
                selecionada={escolhida?.chave ?? null}
                aoClicar={(chave) => {
                  const b = ponte.barras.find((x) => x.chaveOrdem === chave);
                  if (b) abrir(chave, b.rotulo, b.detalhe);
                }}
              />
            ) : (
              <p className="text-[length:var(--fs-base)] text-[var(--text-muted)]">
                Sem período base para comparar.
              </p>
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
            <h2 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
              Maiores oscilações
            </h2>
            <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              Variações a partir de {formatarCompacto(data.pisoAbsoluto)} e{" "}
              {data.pisoPercentual}%. Recorrente: a conta já existia em metade
              ou mais dos meses da base.
            </p>
            {data.oscilacoes.length === 0 ? (
              <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
                Nenhuma oscilação acima dos pisos.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-[var(--border)]">
                {data.oscilacoes.map((o) => (
                  <li key={o.chaveOrdem}>
                    <button
                      type="button"
                      onClick={() =>
                        abrir(o.chaveOrdem, o.descricao, o.detalhe)
                      }
                      aria-pressed={escolhida?.chave === o.chaveOrdem}
                      className="flex w-full items-center gap-3 px-1 py-2 text-left hover:bg-[var(--surface-hover)] aria-pressed:bg-[var(--primary-dim)]"
                    >
                      <span className="flex-1 truncate text-[length:var(--fs-base)]">
                        {o.descricao}
                      </span>
                      <span className="rounded-full border border-[var(--border-strong)] px-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
                        {o.nova
                          ? "nova"
                          : o.recorrente
                            ? "recorrente"
                            : "pontual"}
                      </span>
                      <span
                        className="w-48 text-right font-[family-name:var(--font-data)] text-[length:var(--fs-base)]"
                        style={{ color: corDoSentido[sentido(o.delta, true)] }}
                      >
                        {formatarVariacao(o.delta, o.deltaPercentual)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {escolhida && (
            <section className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
              <h2 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
                Lançamentos — {escolhida.descricao}
              </h2>
              {focoForaDoDiagnostico && (
                <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                  Esta linha não está entre as maiores variações (abaixo dos
                  pisos), mas os lançamentos dela estão abaixo.
                </p>
              )}
              {ocultos > 0 && (
                <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                  {ocultos} lançamento(s) de baixa estornada ou da rotina 737
                  oculto(s), como no DRE.
                </p>
              )}
              {detalhe.isIdle && (
                <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
                  Clique numa barra da ponte ou numa oscilação para carregar os
                  lançamentos.
                </p>
              )}
              {detalhe.isPending && (
                <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
                  Carregando lançamentos…
                </p>
              )}
              {detalhe.isError && (
                <p role="alert" style={{ color: "var(--negative)" }}>
                  {detalhe.error.message}
                </p>
              )}
              {detalhe.isSuccess && (
                <>
                  <div>
                    <h3 className="mb-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                      Concentração por fornecedor
                    </h3>
                    <BarrasHorizontais
                      itens={[
                        ...conc.top,
                        ...(conc.demais.valor > 0 ? [conc.demais] : []),
                      ].map((f) => ({
                        rotulo: f.fornecedor,
                        valor: f.valor,
                        percentual: f.percentual,
                      }))}
                    />
                  </div>
                  <TabelaDeLancamentos lancamentos={lancamentos} />
                </>
              )}
            </section>
          )}
        </div>
      )}
    </EstadoDaApuracao>
  );
}
