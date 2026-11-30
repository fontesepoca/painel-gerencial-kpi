"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatarValor3 } from "@/lib/formato";
import {
  CAMPOS_PERCENTUAIS,
  calcular,
  lerPercentual,
  lerPreco,
  percentuaisDe,
  percentuaisEfetivos,
  precoEfetivo,
  reformaPadrao,
  stEfetivo,
  type PercentuaisDaLinha,
} from "@/lib/simuladorPreco";
import { reformaDaLinha, type ContextoReforma } from "@/lib/reformaDaLinha";
import { MemoriaReforma } from "@/components/simulador-preco/MemoriaReforma";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";
import type { NaturezaDoCenario } from "@/lib/cenariosReforma";
import type {
  AjusteDaLinha,
  CamposDaReforma,
  CampoPercentual,
  ProdutoNovo,
  ProdutoSimulado,
} from "@/types/simulador-preco";

/**
 * O quadro de um produto (D21): preço e percentuais editáveis, o resultado ao lado,
 * recalculado a cada tecla pelo mesmo `calcular()` da tabela.
 *
 * <b>É um rascunho até o Confirmar.</b> Produto do cadastro: Confirmar leva as alterações à
 * linha da tabela (D24). Produto novo: Confirmar o leva à seção "Produtos novos simulados"
 * (D26). Cancelar, Esc ou o X descartam o que foi digitado aqui.
 *
 * <b>`<dialog>` com `showModal`</b>: o navegador cuida do foco preso dentro do quadro, do Esc e
 * do fundo inerte. É também o que PADROES_DE_TELA §3 chama de "modal não imprime" — aceitável:
 * o quadro é ferramenta de simulação, não relatório.
 */

type Props =
  | {
      modo: "existente";
      produto: ProdutoSimulado;
      ajuste: AjusteDaLinha | undefined;
      onConfirmar: (ajuste: AjusteDaLinha | undefined) => void;
      onFechar: () => void;
      /** O cenário e as alíquotas da página: a memória do preço novo usa os valores do quadro. */
      reforma: ContextoReforma;
      rotuloDoCenario: string;
      natureza: NaturezaDoCenario;
    }
  | {
      modo: "novo";
      /** Ausente: produto novo do zero. Presente: reabrindo um já confirmado. */
      inicial: ProdutoNovo | undefined;
      onConfirmar: (produto: ProdutoNovo) => void;
      onFechar: () => void;
    };

/** Foco de teclado visível nos botões do quadro — o mesmo anel da tabela e da página. */
const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";

/** Número para dentro de um campo: vírgula decimal, sem separador de milhar. */
const paraCampo = (valor: number | null) => (valor === null ? "" : String(valor).replace(".", ","));

export function QuadroSimulacao(props: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  // Os valores de referência: os do SQL (produto do cadastro) ou zero (produto novo). São eles
  // que o ↺ de cada campo devolve, e é contra eles que um campo conta como "alterado".
  // Fixa durante a vida do quadro: ele é montado de novo a cada abertura.
  const [referencia] = useState<{ preco: number | null; percentuais: PercentuaisDaLinha; st: number }>(() => {
    if (props.modo === "existente") {
      return {
        preco: props.produto.vlUltPCompra,
        percentuais: percentuaisDe(props.produto),
        st: props.produto.vlSt ?? 0,
      };
    }
    return {
      preco: null,
      percentuais: Object.fromEntries(CAMPOS_PERCENTUAIS.map(({ campo }) => [campo, 0])) as PercentuaisDaLinha,
      st: 0,
    };
  });

  // O ponto de partida: o que já está valendo na tabela (ou no produto novo reaberto).
  const [descricao, setDescricao] = useState(props.modo === "novo" ? (props.inicial?.descricao ?? "") : "");
  const [preco, setPreco] = useState(() => {
    if (props.modo === "existente") return paraCampo(precoEfetivo(props.produto, props.ajuste));
    return props.inicial ? paraCampo(props.inicial.preco) : "";
  });
  // O ST em R$ (SQL v2, decisão V2): do quadro anterior, do ajuste, ou do SQL.
  const [st, setSt] = useState(() =>
    paraCampo(props.modo === "existente" ? stEfetivo(props.produto, props.ajuste) : (props.inicial?.st ?? 0)),
  );
  const [percentuais, setPercentuais] = useState<Record<CampoPercentual, string>>(() => {
    const partida =
      props.modo === "existente"
        ? percentuaisEfetivos(props.produto, props.ajuste)
        : (props.inicial?.percentuais ?? referencia.percentuais);
    return Object.fromEntries(
      CAMPOS_PERCENTUAIS.map(({ campo }) => [campo, paraCampo(partida[campo])]),
    ) as Record<CampoPercentual, string>;
  });

  // Os campos da Reforma (spec RTC, seção 3): só no produto do cadastro — o produto novo não tem
  // NCM nem classe, e fica fora do preço novo. Texto, como os outros campos; partem do ajuste.
  const [reformaTexto, setReformaTexto] = useState<CamposDaReformaEmTexto>(() =>
    paraTextoDaReforma(props.modo === "existente" ? props.ajuste?.reforma : undefined),
  );

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  // ── A leitura do que está digitado ──
  const precoLido = lerPreco(preco);
  const precoInvalido = Number.isNaN(precoLido);
  const lidos = Object.fromEntries(
    CAMPOS_PERCENTUAIS.map(({ campo }) => {
      const v = lerPercentual(percentuais[campo]);
      // Vazio = zero no produto novo; no do cadastro, vazio volta ao SQL.
      return [campo, v === null ? referencia.percentuais[campo] ?? 0 : v];
    }),
  ) as Record<CampoPercentual, number>;
  const invalidos = CAMPOS_PERCENTUAIS.filter(({ campo }) => Number.isNaN(lidos[campo])).map((c) => c.campo);

  const precoUsado = precoLido === null || precoInvalido ? (referencia.preco ?? 0) : precoLido;
  // ST: em reais, nunca negativo (lerPreco). Vazio volta ao do SQL (zero no produto novo).
  const stLido = lerPreco(st);
  const stInvalido = Number.isNaN(stLido);
  const stUsado = stLido === null || stInvalido ? referencia.st : stLido;
  const r = invalidos.length === 0 && !precoInvalido && !stInvalido ? calcular(precoUsado, lidos, stUsado) : null;

  // Os campos da Reforma lidos: vazio = padrão (ausente); inválido = NaN, e trava o Confirmar.
  const camposReforma = lerCamposDaReforma(reformaTexto);
  const reformaInvalida = props.modo === "existente" && camposReforma === null;

  // O preço novo com o que está no quadro AGORA (preço, percentuais, ST e campos da Reforma):
  // a mesma `reformaDaLinha` da grade, com a linha calculada do quadro.
  const reformaDoQuadro =
    props.modo === "existente" && r !== null && camposReforma !== null
      ? reformaDaLinha(
          { produto: props.produto, linha: r, percentuais: lidos, st: stUsado, campos: camposReforma },
          props.reforma,
        )
      : null;

  const faltaDescricao = props.modo === "novo" && descricao.trim() === "";
  const faltaPreco = props.modo === "novo" && precoLido === null;
  const podeConfirmar = r !== null && !faltaDescricao && !faltaPreco && !reformaInvalida;

  const confirmar = () => {
    if (!podeConfirmar) return;
    if (props.modo === "existente") {
      // Só o que difere do SQL vira ajuste: o resto continua seguindo o banco (spec §3.6).
      const trocados = Object.fromEntries(
        CAMPOS_PERCENTUAIS.filter(({ campo }) => lidos[campo] !== (referencia.percentuais[campo] ?? 0)).map(
          ({ campo }) => [campo, lidos[campo]],
        ),
      );
      const ajuste: AjusteDaLinha = {};
      if (precoUsado !== referencia.preco) ajuste.preco = preco;
      if (Object.keys(trocados).length > 0) ajuste.percentuais = trocados;
      if (stUsado !== referencia.st) ajuste.st = stUsado;
      // Só os campos fora do padrão; todos no padrão = sem `reforma` (nunca se guarda uma
      // `reforma` só de padrões — achado adiado da Task 7).
      if (camposReforma !== null && !reformaPadrao(camposReforma)) ajuste.reforma = semPadroes(camposReforma);
      props.onConfirmar(Object.keys(ajuste).length > 0 ? ajuste : undefined);
    } else {
      props.onConfirmar({
        id: props.inicial?.id ?? crypto.randomUUID(),
        descricao: descricao.trim(),
        preco: precoUsado,
        percentuais: lidos,
        st: stUsado,
      });
    }
  };

  const p = props.modo === "existente" ? props.produto : null;
  const semPreco = r !== null && (r.indice <= 0 || r.prFuturo === null);
  // A variação é do PREÇO FINAL (V1): é ele que está em destaque.
  const variacao =
    p && r && !semPreco && p.prFinal !== null && r.prFinal !== null ? r.prFinal - p.prFinal : null;

  // ── Os campos, montados uma vez e distribuídos pelo layout de cada modo ──
  // (Gabriel, 30/11/2026: quadro sem rolagem — no produto do cadastro eles vão em grupos.)
  const campoPreco = (className?: string) => (
    <Campo
      rotulo="Custo de compra (R$)"
      className={className}
      erro={precoInvalido ? "Custo inválido." : faltaPreco ? "Informe o custo." : undefined}
      alterado={p !== null && !precoInvalido && precoUsado !== referencia.preco}
      original={p ? formatarValor3(referencia.preco ?? 0) : undefined}
      onRedefinir={p ? () => setPreco(paraCampo(referencia.preco)) : undefined}
    >
      {(id) => (
        <input
          id={id}
          inputMode="decimal"
          value={preco}
          onChange={(e) => setPreco(e.target.value)}
          className={cn(campo(precoInvalido, false), "tabular bg-[var(--primary-dim)] text-right")}
        />
      )}
    </Campo>
  );

  // O ST ao lado do preço: os dois em R$.
  const campoSt = (className?: string) => (
    <Campo
      rotulo="ST (R$)"
      className={className}
      info="O VLST da tabela de preço. Não depende do custo de compra; entra só no preço final."
      erro={stInvalido ? "Valor inválido." : undefined}
      alterado={p !== null && !stInvalido && stUsado !== referencia.st}
      original={p ? formatarValor3(referencia.st) : undefined}
      onRedefinir={p ? () => setSt(paraCampo(referencia.st)) : undefined}
    >
      {(id) => (
        <input
          id={id}
          inputMode="decimal"
          value={st}
          placeholder="0"
          onChange={(e) => setSt(e.target.value)}
          className={cn(campo(stInvalido, p !== null && stUsado !== referencia.st), "tabular text-right")}
        />
      )}
    </Campo>
  );

  const camposPct = Object.fromEntries(
    CAMPOS_PERCENTUAIS.map(({ campo: c, rotulo, info }) => {
      const invalido = invalidos.includes(c);
      const alterado = !invalido && lidos[c] !== (referencia.percentuais[c] ?? 0);
      return [
        c,
        <Campo
          key={c}
          // No produto novo, três por linha na grade de 6; no do cadastro, cada um numa coluna.
          className={p === null ? "sm:col-span-2" : undefined}
          rotulo={`${rotulo} (%)`}
          // Spec RTC, seção 3: o percCbs é a única edição que NÃO entra no preço novo. A nota
          // fica curta na linha do rótulo; a frase inteira, na dica do rótulo e da nota.
          info={
            c === "percCbs" && p !== null
              ? "Só vale para o preço atual; o novo usa a CBS da Receita ou do cenário"
              : info
          }
          nota={c === "percCbs" && p !== null ? "só no preço atual" : undefined}
          notaDica="Só vale para o preço atual; o novo usa a CBS da Receita ou do cenário"
          erro={invalido ? "Percentual inválido." : undefined}
          alterado={p !== null && alterado}
          original={p ? `${paraCampo(referencia.percentuais[c] ?? 0)}%` : undefined}
          onRedefinir={p ? () => setPercentuais((t) => ({ ...t, [c]: paraCampo(referencia.percentuais[c]) })) : undefined}
        >
          {(id) => (
            <input
              id={id}
              inputMode="decimal"
              value={percentuais[c]}
              placeholder="0"
              onChange={(e) => setPercentuais((t) => ({ ...t, [c]: e.target.value }))}
              className={cn(campo(invalido, p !== null && alterado), "tabular text-right")}
            />
          )}
        </Campo>,
      ];
    }),
  ) as Record<CampoPercentual, React.ReactNode>;

  // Os 4 campos numéricos da Reforma (só no produto do cadastro).
  const camposReformaNum = Object.fromEntries(
    CAMPOS_DA_REFORMA.map(({ campo: c, rotulo, info }) => {
      const lido = lerCampoDaReforma(c, reformaTexto[c]);
      const invalido = Number.isNaN(lido);
      const alterado = !invalido && (lido ?? 0) !== 0;
      return [
        c,
        <Campo
          key={c}
          rotulo={rotulo}
          info={info}
          erro={invalido ? (c === "verbaPct" ? "Percentual entre 0 e 100." : "Valor inválido.") : undefined}
          alterado={alterado}
          original="0"
          textoAlterado="Padrão 0"
          // Bonificada sem comprada: sem rateio (30/11/2026) — o campo pede a comprada.
          nota={c === "qtdComprada" && faltaQtdComprada(reformaTexto) ? "informe p/ ratear" : undefined}
          notaDica="Informe a qtd. comprada para ratear a bonificação."
          onRedefinir={() => setReformaTexto((t) => ({ ...t, [c]: "" }))}
        >
          {(id) => (
            <input
              id={id}
              inputMode="decimal"
              value={reformaTexto[c]}
              placeholder="0"
              onChange={(e) => setReformaTexto((t) => ({ ...t, [c]: e.target.value }))}
              className={cn(campo(invalido, alterado), "tabular text-right")}
            />
          )}
        </Campo>,
      ];
    }),
  ) as Record<CampoNumericoDaReforma, React.ReactNode>;

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        // Esc: o próprio <dialog> fecharia, mas quem decide o que está aberto é a página.
        e.preventDefault();
        props.onFechar();
      }}
      // Sem barra de rolagem sempre que a tela comporta (Gabriel, 27/11/2026): no produto do
      // cadastro o quadro fica mais largo e a memória do preço novo vai para uma 3ª coluna, ao
      // lado, em vez de embaixo. O overflow-auto fica só de reserva para telas pequenas.
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] overflow-auto rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50",
        props.modo === "existente" ? "w-[min(100rem,calc(100vw-2rem))]" : "w-[min(60rem,calc(100vw-2rem))]",
      )}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          confirmar();
        }}
      >
        {/* Gabriel, 30/11/2026: quadro sem rolagem. O título e o NCM numa linha só, o cenário da
            Reforma ao lado (saiu de cima das tabelas), e Cancelar/Confirmar aqui em cima — o
            rodapé deixou de existir. O cabeçalho está DENTRO do <form>: o Confirmar continua
            `type="submit"`, e o Enter num campo continua confirmando. */}
        <header className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 id={idTitulo} className="min-w-0 truncate text-[length:var(--fs-base)] font-semibold">
              {p ? (
                <>
                  <span className="tabular text-[var(--text-muted)]">{p.codProd}</span> · {p.descricao}
                </>
              ) : props.modo === "novo" && props.inicial ? (
                "Produto novo simulado"
              ) : (
                "Simular novo produto"
              )}
            </h2>
            <p className="min-w-0 flex-1 truncate text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              {p
                ? `NCM ${p.ncm ?? "—"}${p.descricaoTributacao ? ` · ${p.descricaoTributacao}` : " · sem tributação de CBS para o NCM"}`
                : "Produto hipotético: percentuais digitados, sem SQL por trás."}
            </p>
            {props.modo === "existente" && (
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
                  Reforma — {props.rotuloDoCenario}
                </span>
                <SeloDoCenario natureza={props.natureza} compacto />
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={props.onFechar}
            className={cn(FOCO, "h-8 shrink-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]")}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!podeConfirmar}
            className={cn(
              FOCO,
              "h-8 shrink-0 rounded-[var(--radius-md)] px-4 font-medium",
              podeConfirmar
                ? "bg-[var(--primary)] text-white hover:brightness-110"
                : "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]",
            )}
          >
            Confirmar
          </button>
          <button
            type="button"
            onClick={props.onFechar}
            aria-label="Fechar sem confirmar"
            className={cn(FOCO, "grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]")}
          >
            ✕
          </button>
        </header>

        <div
          className={
            // Produto do cadastro (Gabriel, 30/11/2026): os campos em cima, como um cabeçalho fixo, e
            // embaixo as categorias da conta lado a lado. Produto novo: campos e resultado em 2
            // colunas, como antes. Os casos no condicional: o `cn` não resolve conflito de classes.
            props.modo === "existente"
              ? "flex flex-col gap-2 px-5 pb-3"
              : "grid gap-4 px-5 py-4 md:grid-cols-[1.3fr_1fr]"
          }
        >
          {props.modo === "existente" ? (
            // ── Os campos do produto do cadastro ── Gabriel, 30/11/2026: quadro sem rolagem. Duas
            // linhas de campos da MESMA largura (9 colunas a partir de 1280px), agrupados pelas
            // cores das tabelas logo abaixo: Compra · Entrada (verde) · Custo (vermelho) na 1ª,
            // Saída (azul) · Reforma na 2ª. Cada grupo é um subgrid das 9 colunas (e das 2 linhas
            // de rótulo e caixa): as caixas ficam alinhadas na linha inteira, mesmo com rótulo em
            // duas linhas. Em tela estreita os grupos quebram e cada um arruma os seus campos.
            // Continua grudado no topo ao rolar (a rolagem só sobra em tela pequena).
            <div className="sticky top-0 z-10 -mx-5 flex flex-wrap gap-1.5 border-b border-[var(--border)] bg-[var(--surface-1)] px-5 py-2 xl:grid xl:grid-cols-9 xl:gap-x-3 xl:gap-y-1.5">
              <Grupo nome="Compra" cor="compra" colunas={2}>
                {campoPreco()}
                {campoSt()}
              </Grupo>
              <Grupo nome="Entrada" cor="entrada" colunas={6}>
                {camposPct.percIpi}
                {camposPct.percIcmsEnt}
                {camposPct.percBaseRedEnt}
                {camposPct.perPis}
                {camposPct.perCofins}
                {camposPct.percFreteFob}
              </Grupo>
              <Grupo nome="Custo" cor="custo" colunas={1}>
                {camposPct.percCbs}
              </Grupo>
              <Grupo nome="Saída" cor="saida" colunas={2}>
                {camposPct.margem}
                {camposPct.percIcmsSaid}
              </Grupo>
              {/* Os campos da Reforma (spec RTC, seção 3), na ordem da grade. */}
              <Grupo nome="Reforma" cor="reforma" colunas={6}>
                {camposReformaNum.qtdComprada}
                {camposReformaNum.qtdBonificada}
                <Campo
                  rotulo="Bonificação gera crédito?"
                  info="D16. Padrão: NÃO."
                  alterado={reformaTexto.bonifGeraCredito}
                  textoAlterado="Padrão NÃO"
                  onRedefinir={() => setReformaTexto((t) => ({ ...t, bonifGeraCredito: false }))}
                >
                  {(id) => (
                    <select
                      id={id}
                      value={reformaTexto.bonifGeraCredito ? "SIM" : "NAO"}
                      onChange={(e) => setReformaTexto((t) => ({ ...t, bonifGeraCredito: e.target.value === "SIM" }))}
                      className={campo(false, reformaTexto.bonifGeraCredito)}
                    >
                      <option value="NAO">NÃO</option>
                      <option value="SIM">SIM</option>
                    </select>
                  )}
                </Campo>
                {camposReformaNum.verbaPct}
                {camposReformaNum.verbaFixa}
                <Campo
                  rotulo="Base da verba"
                  info="D13. NET: sobre o custo NET; GROSS: sobre o preço médio."
                  alterado={reformaTexto.baseVerba === "GROSS"}
                  textoAlterado="Padrão NET"
                  onRedefinir={() => setReformaTexto((t) => ({ ...t, baseVerba: "NET" }))}
                >
                  {(id) => (
                    <select
                      id={id}
                      value={reformaTexto.baseVerba}
                      onChange={(e) => setReformaTexto((t) => ({ ...t, baseVerba: e.target.value === "GROSS" ? "GROSS" : "NET" }))}
                      className={campo(false, reformaTexto.baseVerba === "GROSS")}
                    >
                      <option value="NET">NET</option>
                      <option value="GROSS">GROSS</option>
                    </select>
                  )}
                </Campo>
              </Grupo>
            </div>
          ) : (
            // ── Os campos do produto novo ── Em 6 colunas finas (Gabriel, 25/11/2026): os
            // percentuais ocupam 2 (três por linha), Custo de compra e ST ocupam 3 (lado a lado).
            <div className="grid content-start gap-x-3 gap-y-2 sm:grid-cols-6">
              <Campo rotulo="Descrição" className="sm:col-span-6" erro={faltaDescricao ? "Informe a descrição." : undefined}>
                {(id) => (
                  <input
                    id={id}
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    placeholder="Ex.: Arroz 5 kg marca X"
                    className={campo(false, false)}
                  />
                )}
              </Campo>
              {campoPreco("sm:col-span-3")}
              {campoSt("sm:col-span-3")}
              {CAMPOS_PERCENTUAIS.map(({ campo: c }) => camposPct[c])}
            </div>
          )}

          {/* ── O resultado da conta ATUAL ── só no produto novo (Gabriel, 30/11/2026: no produto do
              cadastro, o quadro mostra apenas o preço novo da Reforma; a conta de hoje está na grade). */}
          {props.modo === "novo" && (
          <div className="flex flex-col gap-1 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-2)] p-4 text-[length:var(--fs-base)]">
            {r === null ? (
              <p className="text-[var(--negative)]">Corrija os campos marcados para ver o resultado.</p>
            ) : (
              <>
                <Resultado rotulo="Custo de compra" valor={r.vlUltPCompra} />
                <Resultado rotulo="+ IPI" valor={r.vlIpi} />
                <Resultado rotulo="− ICMS" valor={r.vlIcmsEnt} detalhe={`${paraCampo(r.percIcmCusto)}% de custo`} />
                <Resultado rotulo="− PIS" valor={r.vlPisEnt} />
                <Resultado rotulo="− COFINS" valor={r.vlCofinsEnt} />
                <Resultado rotulo="+ Frete FOB" valor={r.vlFreteFobEnt} />
                <Resultado rotulo="Custo antes da CBS" valor={r.custoAntesCbs} forte />
                <Resultado rotulo="Base da CBS" valor={r.baseCbs} apagado />
                <Resultado rotulo="− CBS" valor={r.vlCbs} />
                <Resultado rotulo="Custo calculado" valor={r.custoCalc} forte />
                <Resultado rotulo="Índice" texto={r.indice.toFixed(6).replace(".", ",")} apagado />

                <Resultado rotulo="Preço futuro (sem ST)" texto={semPreco ? "—" : formatarValor3(r.prFuturo ?? 0)} forte />
                <Resultado rotulo="+ ST" valor={r.vlSt} />

                <div className="mt-2 rounded-[var(--radius-md)] bg-[var(--positive-glow)] px-3 py-2">
                  <div className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
                    Preço final
                  </div>
                  {semPreco ? (
                    <div className="text-[var(--warning)]">— impostos + margem ≥ 100%</div>
                  ) : (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="tabular text-[length:var(--fs-titulo)] font-semibold">
                        {formatarValor3(r.prFinal ?? 0)}
                      </span>
                      {/* D27: produto novo não tem com que comparar. */}
                      {variacao !== null && variacao !== 0 && (
                        <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-secondary)]" title={`SQL: ${formatarValor3(p?.prFinal ?? 0)}`}>
                          {variacao > 0 ? "▲ +" : "▼ −"}
                          {formatarValor3(Math.abs(variacao))}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          )}

          {/* ── A memória do preço novo, no cenário escolhido, com os valores do quadro ── A 2ª coluna,
              ao lado dos campos (30/11/2026: a conta atual saiu do quadro); embaixo, em tela estreita. */}
          {props.modo === "existente" && (
            <div className="@container">
              {r === null && (
                <p className="mb-2 text-[var(--negative)]">Corrija os campos marcados para ver o resultado.</p>
              )}
              {/* O título do cenário e o selo subiram para a barra do título (quadro sem rolagem). */}
              <MemoriaReforma
                reforma={reformaDoQuadro}
                rotuloDoCenario={props.rotuloDoCenario}
                natureza={props.natureza}
                cabecalhoNoTitulo
              />
            </div>
          )}
        </div>
        {/* Cancelar e Confirmar estão na barra do título (Gabriel, 30/11/2026: quadro sem rolagem). */}
      </form>
    </dialog>
  );
}

/**
 * A caixa do campo. Gabriel, 30/11/2026: quadro sem rolagem — meio rem abaixo da altura de
 * controle: 32px (h-8) no modo padrão, 40px na leitura ampliada, onde a fonte de 18px não
 * caberia em 32. Por isso a conta sobre `--altura-controle`, e não um `h-8` fixo.
 */
function campo(invalido: boolean, alterado: boolean) {
  return cn(
    "h-[calc(var(--altura-controle)-0.5rem)] w-full min-w-0 rounded-[var(--radius-md)] border bg-[var(--surface-2)] px-2 text-[length:var(--fs-base)]",
    "focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
    invalido
      ? "border-[var(--negative)] text-[var(--negative)]"
      : alterado
        ? "border-[var(--primary)] text-[var(--primary)]"
        : "border-[var(--border-strong)] text-[var(--text-primary)]",
  );
}

/**
 * Rótulo e campo. Gabriel, 30/11/2026: quadro sem rolagem — não há mais linha de apoio embaixo
 * da caixa. O estado do campo vai na MESMA linha do rótulo, à direita e pequeno: o erro, ou
 * "SQL x" / "Padrão x" com o ↺ quando alterado, e a nota (sempre visível). A explicação do
 * campo continua na dica do rótulo (ⓘ).
 */
function Campo({
  rotulo,
  info,
  erro,
  alterado,
  original,
  onRedefinir,
  className,
  nota,
  notaDica,
  textoAlterado,
  children,
}: {
  rotulo: string;
  info?: string;
  erro?: string;
  alterado?: boolean;
  original?: string;
  onRedefinir?: () => void;
  className?: string;
  /** Um aviso curto que fica SEMPRE na linha do rótulo, mesmo alterado ou com erro. */
  nota?: string;
  /** A frase inteira da nota, na dica dela. */
  notaDica?: string;
  /** No lugar do "SQL …" quando o valor de referência não é o do SQL (campos da Reforma). */
  textoAlterado?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  const temEstado = !!erro || !!alterado || !!nota;
  return (
    // Subgrid de 2 linhas (rótulo, caixa): na mesma linha da grade, as caixas ficam alinhadas
    // mesmo quando um rótulo quebra em duas linhas. O rótulo encosta embaixo, perto da caixa.
    <div className={cn("row-span-2 grid min-w-0 grid-rows-subgrid gap-y-1", className)}>
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-1.5 self-end leading-tight">
        <label
          htmlFor={id}
          title={info}
          className={cn(
            "text-[length:var(--fs-rotulo)] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase",
            info && "cursor-help",
          )}
        >
          {rotulo}
          {info && (
            <span aria-hidden className="ml-1 normal-case tracking-normal">
              ⓘ
            </span>
          )}
        </label>
        {/* A explicação fica na dica do rótulo (não ocupa altura); aqui só para leitor de tela. */}
        {info && <span className="sr-only">{info}</span>}
        {temEstado && (
          <span className="ml-auto flex flex-wrap items-center justify-end gap-x-1 text-[length:var(--fs-rotulo)]">
            {erro ? (
              <span className="text-[var(--negative)]">{erro}</span>
            ) : (
              alterado && <span className="tabular text-[var(--primary)]">{textoAlterado ?? `SQL ${original}`}</span>
            )}
            {alterado && onRedefinir && (
              <button
                type="button"
                onClick={onRedefinir}
                title={textoAlterado ? "Voltar ao padrão" : "Voltar ao valor do SQL"}
                className={cn(FOCO, "rounded-[var(--radius-sm)] px-0.5 leading-none text-[var(--text-muted)] hover:text-[var(--text-primary)]")}
              >
                ↺
              </button>
            )}
            {nota && (
              <span className="text-[var(--text-secondary)]" title={notaDica}>
                {nota}
              </span>
            )}
          </span>
        )}
      </div>
      {children(id)}
    </div>
  );
}

/**
 * Um grupo de campos com a cor da categoria das tabelas logo abaixo (Gabriel, 30/11/2026:
 * quadro sem rolagem). A partir de `xl` é um subgrid das 9 colunas e das 2 linhas (rótulo e
 * caixa) do bloco de campos; a margem negativa com o mesmo padding faz o fundo passar um pouco
 * da trilha sem estreitar as caixas das pontas. Abaixo de `xl`, grade própria, e os grupos quebram.
 */
function Grupo({
  nome,
  cor,
  colunas,
  children,
}: {
  nome: string;
  cor: keyof typeof COR_DO_GRUPO;
  colunas: 1 | 2 | 6;
  children: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={nome}
      className={cn(
        "grid grow grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-x-3 gap-y-1 rounded-[var(--radius-md)] p-1.5",
        "xl:row-span-2 xl:-mx-1 xl:grid-cols-subgrid xl:grid-rows-subgrid xl:px-1",
        SPAN_DO_GRUPO[colunas],
      )}
      style={{ backgroundColor: COR_DO_GRUPO[cor], flexBasis: `${colunas * 8.5}rem` }}
    >
      {children}
    </div>
  );
}

/** As cores dos grupos: as das tabelas da memória (tokens do globals.css, um valor por tema). */
const COR_DO_GRUPO = {
  compra: "var(--primary-dim)",
  entrada: "var(--faixa-verde-leve)",
  custo: "var(--faixa-vermelha-leve)",
  saida: "var(--faixa-azul-leve)",
  reforma: "var(--surface-2)",
} as const;

/** Classes literais (o Tailwind só gera o que encontra escrito por inteiro). */
const SPAN_DO_GRUPO = { 1: "xl:col-span-1", 2: "xl:col-span-2", 6: "xl:col-span-6" } as const;

function Resultado({
  rotulo,
  valor,
  texto,
  detalhe,
  forte,
  apagado,
}: {
  rotulo: string;
  valor?: number;
  texto?: string;
  detalhe?: string;
  forte?: boolean;
  apagado?: boolean;
}) {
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
      <span className="tabular">{texto ?? formatarValor3(valor ?? 0)}</span>
    </div>
  );
}

// ── Os campos da Reforma no quadro ──────────────────────────────────────────────

type CampoNumericoDaReforma = "qtdComprada" | "qtdBonificada" | "verbaPct" | "verbaFixa";

/** Os campos da Reforma como o quadro os guarda: os números em texto (o que volta ao campo). */
type CamposDaReformaEmTexto = Record<CampoNumericoDaReforma, string> & {
  bonifGeraCredito: boolean;
  baseVerba: "NET" | "GROSS";
};

/** Os 4 campos de número, na ordem do quadro. Padrão de todos: 0 (vazio). */

const CAMPOS_DA_REFORMA: ReadonlyArray<{ campo: CampoNumericoDaReforma; rotulo: string; info?: string }> = [
  { campo: "qtdComprada", rotulo: "Qtd. comprada", info: "Sem quantidades: sem rateio." },
  { campo: "qtdBonificada", rotulo: "Qtd. bonificada" },
  { campo: "verbaPct", rotulo: "Verba (%)" },
  { campo: "verbaFixa", rotulo: "Verba fixa (R$/un)" },
];

function paraTextoDaReforma(r: CamposDaReforma | undefined): CamposDaReformaEmTexto {
  const texto = (v: number | undefined) => (v === undefined || v === 0 ? "" : paraCampo(v));
  return {
    qtdComprada: texto(r?.qtdComprada),
    qtdBonificada: texto(r?.qtdBonificada),
    verbaPct: texto(r?.verbaPct),
    verbaFixa: texto(r?.verbaFixa),
    bonifGeraCredito: r?.bonifGeraCredito ?? false,
    baseVerba: r?.baseVerba ?? "NET",
  };
}

/** Número não negativo no jeito brasileiro (como o preço): vazio = `null`, inválido = `NaN`. */
const lerNaoNegativo = (texto: string): number | null => lerPreco(texto.replace(/%/g, ""));

/**
 * Um campo da Reforma lido: vazio = `null`, inválido = `NaN`. A verba em % vai de 0 a 100 —
 * acima disso a verba passa do custo e o preço novo não existe (sairia negativo).
 */
/** Há qtd. bonificada e não há a comprada: o preço médio fica sem rateio, e o quadro avisa. */
function faltaQtdComprada(t: CamposDaReformaEmTexto): boolean {
  const comprada = lerCampoDaReforma("qtdComprada", t.qtdComprada);
  const bonificada = lerCampoDaReforma("qtdBonificada", t.qtdBonificada);
  return (bonificada ?? 0) > 0 && !((comprada ?? 0) > 0);
}

function lerCampoDaReforma(campo: CampoNumericoDaReforma, texto: string): number | null {
  const v = lerNaoNegativo(texto);
  return campo === "verbaPct" && v !== null && v > 100 ? Number.NaN : v;
}

/** Os campos lidos, ou `null` se algum número estiver inválido. Vazio = ausente (padrão). */
function lerCamposDaReforma(t: CamposDaReformaEmTexto): CamposDaReforma | null {
  const campos: CamposDaReforma = { bonifGeraCredito: t.bonifGeraCredito, baseVerba: t.baseVerba };
  for (const { campo } of CAMPOS_DA_REFORMA) {
    const v = lerCampoDaReforma(campo, t[campo]);
    if (v === null) continue;
    if (Number.isNaN(v)) return null;
    campos[campo] = v;
  }
  return campos;
}

/** Só os campos fora do padrão: é isso que vai ao `AjusteDaLinha.reforma`. */
function semPadroes(r: CamposDaReforma): CamposDaReforma {
  const fora: CamposDaReforma = {};
  if ((r.qtdComprada ?? 0) !== 0) fora.qtdComprada = r.qtdComprada;
  if ((r.qtdBonificada ?? 0) !== 0) fora.qtdBonificada = r.qtdBonificada;
  if (r.bonifGeraCredito === true) fora.bonifGeraCredito = true;
  if ((r.verbaPct ?? 0) !== 0) fora.verbaPct = r.verbaPct;
  if ((r.verbaFixa ?? 0) !== 0) fora.verbaFixa = r.verbaFixa;
  if (r.baseVerba === "GROSS") fora.baseVerba = "GROSS";
  return fora;
}
