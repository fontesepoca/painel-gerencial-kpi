"use client";

import { useState } from "react";
import {
  aoSairDoCampo,
  caixaQueVale,
  caixasDasUnidades,
  dicaDaCaixa,
  fechaCaixa,
  lerCaixa,
  lerCaixasNegociadas,
  lerQuantidade,
  lerUnidades,
  textoDasSugestoes,
} from "@/lib/caixasNegociadas";
import { cn } from "@/lib/cn";

/**
 * Os três campos da caixa na grade (spec 2026-12-28-simulador-caixas-negociadas-design): a Qt unid. cx, que é do
 * produto, e as Caixas e a Qtd. negociada, que são dois jeitos de digitar a MESMA quantidade em unidades. A conta mora
 * em `lib/caixasNegociadas.ts`. Como as outras células da Compra: grava enquanto se digita, vazio e Esc apagam.
 */

const NUMERO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4, useGrouping: false });
const noCampo = (v: number | null) => (v === null ? "" : NUMERO.format(v));

type Tom = "normal" | "alterado" | "aviso" | "erro";
const COR_DO_TOM: Record<Tom, string> = {
  normal: "border-[var(--border-strong)] text-[var(--text-primary)]",
  alterado: "border-[var(--primary)] text-[var(--text-primary)]",
  aviso: "border-[var(--warning)] text-[var(--warning)]",
  erro: "border-[var(--negative)] text-[var(--negative)]",
};

/** O campo que as três usam. `gravado` e o que `ler` devolve estão na mesma unidade; `exibido` é o texto dele. */
function CampoDaCaixa({
  campo,
  rotulo,
  gravado,
  exibido,
  ler,
  tom,
  dica,
  recado,
  largura,
  foraDoTab = false,
  onGravar,
}: {
  /** O `data-campo`, por onde as setas andam. Ausente = fora das setas. */
  campo?: string;
  rotulo: string;
  gravado: number | null;
  exibido: string;
  ler: (texto: string) => number | null;
  /** O tom do que está GRAVADO. Texto recusado é sempre erro. */
  tom: Tom;
  dica: (texto: string | null) => string | undefined;
  /** O texto curto embaixo do campo. */
  recado?: (texto: string | null) => string | undefined;
  largura: string;
  foraDoTab?: boolean;
  onGravar: (valor: number | null) => void;
}) {
  const [edicao, setEdicao] = useState<{ texto: string; textoInicial: string; naEntrada: number | null } | null>(null);
  // O texto de quando a pessoa entrou não é erro dela: "1,33" caixas e 48 com caixa de 36 são só aviso.
  const mexeu = edicao !== null && edicao.texto !== edicao.textoInicial;
  const lido = mexeu ? ler(edicao.texto) : null;
  const recusado = lido !== null && Number.isNaN(lido);
  const digitado = mexeu ? edicao.texto : null;
  const aviso = recado?.(digitado);
  return (
    <>
      <input
        aria-label={rotulo}
        aria-invalid={recusado}
        inputMode="numeric"
        data-campo={campo}
        tabIndex={foraDoTab ? -1 : undefined}
        title={dica(digitado)}
        value={edicao?.texto ?? exibido}
        placeholder="0"
        onFocus={() => setEdicao({ texto: exibido, textoInicial: exibido, naEntrada: gravado })}
        onBlur={() => {
          if (edicao !== null) {
            const volta = aoSairDoCampo(ler(edicao.texto), gravado, edicao.naEntrada);
            if (volta !== undefined) onGravar(volta);
          }
          setEdicao(null);
        }}
        onChange={(e) => {
          const texto = e.target.value;
          setEdicao((ed) => ({ textoInicial: exibido, naEntrada: gravado, ...ed, texto }));
          const valor = ler(texto);
          if (valor === null || !Number.isNaN(valor)) onGravar(valor);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          setEdicao((ed) => (ed === null ? null : { ...ed, texto: "" }));
          onGravar(null);
        }}
        className={cn(
          "tabular h-8 rounded-[var(--radius-sm)] border bg-[var(--surface-1)] px-2 text-right",
          "focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
          largura,
          COR_DO_TOM[recusado ? "erro" : tom],
        )}
      />
      {aviso !== undefined && (
        <span
          role="status"
          className={cn("tabular block text-right text-[length:var(--fs-apoio)] whitespace-nowrap", recusado ? "text-[var(--negative)]" : "text-[var(--warning)]")}
        >
          {aviso}
        </span>
      )}
    </>
  );
}

/** A Qt unid. cx (C3, C5): trocada, vale em todas as filiais do produto, só nesta tela. Fora do Tab (C16). */
export function CelulaDaCaixa({
  codProd,
  doCadastro,
  trocada,
  onGravar,
}: {
  codProd: number;
  doCadastro: number | null;
  trocada: number | undefined;
  onGravar: (caixa: number | null) => void;
}) {
  const cadastro = caixaQueVale(doCadastro, undefined);
  return (
    <CampoDaCaixa
      rotulo={`Unidades por caixa do produto ${codProd}`}
      gravado={trocada ?? null}
      exibido={noCampo(trocada ?? cadastro)}
      ler={lerCaixa}
      tom={trocada === undefined ? "normal" : "alterado"}
      dica={() =>
        trocada === undefined
          ? "Do cadastro. Troque se o vendedor informou outra caixa: vale nas filiais deste produto, só nesta tela."
          : `Cadastro: ${noCampo(cadastro)}. Trocada só nesta tela, em todas as filiais deste produto. Apague para voltar.`
      }
      largura="w-[4.5em]"
      foraDoTab
      onGravar={onGravar}
    />
  );
}

/** As Caixas negociadas (`caixas`) e a Qtd. negociada (`qtdComprada`): gravam a mesma quantidade, em unidades. */
export function CelulaDaQuantidade({
  campo,
  codProd,
  unidades,
  caixa,
  onGravar,
}: {
  campo: "caixas" | "qtdComprada";
  codProd: number;
  unidades: number | null;
  caixa: number;
  onGravar: (unidades: number | null) => void;
}) {
  const emCaixas = campo === "caixas";
  const fecha = unidades === null || fechaCaixa(unidades, caixa);
  /** O que não fecha: o que está sendo digitado (em unidades) ou o que está gravado. */
  const aberta = (texto: string | null): number | null => {
    if (texto === null) return fecha ? null : unidades;
    const v = lerQuantidade(texto);
    return v === null || Number.isNaN(v) || fechaCaixa(v, caixa) ? null : v;
  };
  return (
    <CampoDaCaixa
      campo={campo}
      rotulo={`${emCaixas ? "Caixas negociadas" : "Quantidade negociada"} do produto ${codProd}`}
      gravado={unidades}
      exibido={noCampo(emCaixas ? caixasDasUnidades(unidades, caixa) : unidades)}
      ler={(texto) => (emCaixas ? lerCaixasNegociadas(texto, caixa) : lerUnidades(texto, caixa))}
      tom={!fecha ? "aviso" : unidades ? "alterado" : "normal"}
      dica={(texto) => {
        if (emCaixas && texto !== null) return Number.isNaN(lerCaixasNegociadas(texto, caixa)) ? "Só caixa inteira." : undefined;
        const v = aberta(texto);
        return v === null ? undefined : dicaDaCaixa(v, caixa);
      }}
      recado={
        emCaixas
          ? undefined
          : (texto) => {
              const v = aberta(texto);
              return v === null ? undefined : textoDasSugestoes(v, caixa);
            }
      }
      largura={emCaixas ? "w-[5em]" : "w-[6em]"}
      onGravar={onGravar}
    />
  );
}
