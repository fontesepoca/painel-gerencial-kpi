"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { textoDoItem } from "@/lib/rentabilidade/conta";
import { apagar, buscar, confirmar, digitar, exemplo, inserir, mover, remover, type Opcao, type Rascunho } from "@/lib/rentabilidade/editorDaConta";
import { FOCO, Pergunta } from "@/app/rentabilidade/pecasDaJanela";
import type { ColunasCalculadas, ItemDaConta, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * A conta escrita como fórmula, com parênteses onde se quiser: para quem prefere digitar e para as poucas que não cabem na
 * `ContaArmada` (ESPECIFICACAO_COLUNAS_CALCULADAS §7). As regras são as de `lib/rentabilidade/editorDaConta.ts`.
 */

const BOTAO =
  "cursor-pointer rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-1 " +
  "text-[length:var(--fs-apoio)] text-[var(--text-primary)] hover:border-[var(--primary)] " + FOCO;

const OPERADORES: { valor: string; nome: string }[] = [
  { valor: "+", nome: "mais" },
  { valor: "-", nome: "menos" },
  { valor: "*", nome: "vezes" },
  { valor: "/", nome: "dividido por" },
  { valor: "(", nome: "abre parêntese" },
  { valor: ")", nome: "fecha parêntese" },
];

/** O clique não tira o foco do campo: quem alterna entre digitar e clicar continua digitando. */
const semTirarOFoco = (e: React.MouseEvent) => e.preventDefault();

export function EditorDeFormula({
  dados,
  resultado,
  indice,
  veCusto,
  rascunho,
  itens,
  mensagem,
  refCampo,
  onMudar,
}: {
  dados: ColunasCalculadas;
  resultado: ResultadoRentabilidade;
  /** A linha da grade que serve de exemplo. */
  indice: number;
  veCusto: boolean;
  rascunho: Rascunho;
  /** A conta com o número que ainda está no campo. */
  itens: readonly ItemDaConta[];
  /** O que falta para a conta fechar; `null` quando fecha. */
  mensagem: string | null;
  refCampo: React.RefObject<HTMLInputElement | null>;
  onMudar: (rascunho: Rascunho) => void;
}) {
  const id = useId();
  const daLinha = exemplo(resultado, indice, itens, dados);
  // Os valores embaixo das partes: as do rascunho, sem o número do campo.
  const valores = exemplo(resultado, indice, rascunho.itens, dados)?.partes ?? null;
  const achados = buscar(rascunho.campo, dados, veCusto);
  const nenhum = achados.colunas.length + achados.contagens.length === 0;

  // O campo muda de lugar entre as partes, e o navegador tira o foco de quem é movido.
  const comFoco = useRef(false);
  useLayoutEffect(() => {
    if (comFoco.current) refCampo.current?.focus();
  }, [rascunho.posicao, refCampo]);

  const aoTeclar = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      onMudar(confirmar(rascunho, [...achados.colunas, ...achados.contagens].map((o) => o.item)));
    } else if (e.key === "Escape" && rascunho.campo !== "") {
      e.preventDefault();
      onMudar({ ...rascunho, campo: "" });
    } else if (rascunho.campo === "") {
      const destino = { ArrowLeft: rascunho.posicao - 1, ArrowRight: rascunho.posicao + 1, Home: 0, End: rascunho.itens.length }[e.key];
      if (e.key === "Backspace") onMudar(apagar(rascunho));
      else if (destino !== undefined) onMudar(mover(rascunho, destino));
      else return;
      e.preventDefault();
    }
  };

  const campo = (
    <input
      key="campo"
      ref={refCampo}
      type="text"
      value={rascunho.campo}
      onChange={(e) => onMudar(digitar(rascunho, e.target.value))}
      onKeyDown={aoTeclar}
      onFocus={() => (comFoco.current = true)}
      onBlur={() => (comFoco.current = false)}
      placeholder={rascunho.itens.length === 0 ? "Clique numa coluna ou digite: receita, clientes, 1,2…" : ""}
      aria-label="Número, operador ou nome da coluna"
      aria-describedby={`${id}-resultado`}
      autoComplete="off"
      spellCheck={false}
      className={cn(
        "campo-da-conta bg-transparent text-[length:var(--fs-base)] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]",
        rascunho.posicao === rascunho.itens.length ? "flex-1" : "no-meio",
      )}
    />
  );
  const partes = rascunho.itens.map((item, i) => (
    <Parte
      key={`${i}-${item.tipo}-${item.valor}`}
      texto={textoDoItem(item, dados)}
      item={item}
      valor={valores === null ? "" : (valores[i] ?? null)}
      onTirar={(e) => {
        // Pelo teclado, a parte sai com o foco dela: ele vai para o campo, que fica no lugar.
        if (e.currentTarget === document.activeElement) refCampo.current?.focus();
        onMudar(remover(rascunho, i));
      }}
    />
  ));

  return (
    <section aria-labelledby={`${id}-titulo`} className="flex flex-col gap-3">
      <Pergunta id={`${id}-titulo`}>Escreva a fórmula da coluna</Pergunta>

      {/* A conta e o campo, no mesmo lugar: o que se digita entra onde o campo está. Clicar no vazio leva ao campo. */}
      <div
        onMouseDown={(e) => {
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          refCampo.current?.focus();
        }}
        className="flex min-h-[4.5em] cursor-text flex-wrap items-center gap-x-1.5 gap-y-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--fs-base)] focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary-ring)]"
      >
        {[...partes.slice(0, rascunho.posicao), campo, ...partes.slice(rascunho.posicao)]}
      </div>

      <div id={`${id}-resultado`} role="status" className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="min-w-0 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
          {itens.length === 0 ? "O resultado aparece aqui, com os números da linha." : mensagem}
        </span>
        {mensagem === null &&
          daLinha &&
          (daLinha.total === null ? (
            <span className="text-[length:var(--fs-apoio)] text-[var(--warning)]">Apure de novo para ver o número</span>
          ) : (
            <span className="tabular text-[length:var(--fs-titulo)] leading-none text-[var(--text-primary)]">{daLinha.total}</span>
          ))}
      </div>

      <div role="group" aria-label="Operadores" className="flex flex-wrap gap-1.5">
        {OPERADORES.map((o) => (
          <button
            key={o.valor}
            type="button"
            aria-label={o.nome}
            title={o.nome}
            onMouseDown={semTirarOFoco}
            onClick={() => onMudar(inserir(rascunho, { tipo: "operador", valor: o.valor }))}
            className={cn(BOTAO, "min-w-[2.5em] text-center text-[length:var(--fs-base)]")}
          >
            {textoDoItem({ tipo: "operador", valor: o.valor }, dados)}
          </button>
        ))}
      </div>

      {nenhum && (
        <p role="status" className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
          Nenhuma coluna com “{rascunho.campo.trim()}” no nome.
        </p>
      )}
      <Oferta titulo="Colunas" opcoes={achados.colunas} onEscolher={(item) => onMudar(inserir(rascunho, item))} />
      <Oferta
        titulo="Contagens"
        dica="Quantos diferentes há na linha: o cliente que comprou dez vezes conta uma."
        opcoes={achados.contagens}
        onEscolher={(item) => onMudar(inserir(rascunho, item))}
      />
    </section>
  );
}

/** Uma parte da conta, com o valor dela na linha de exemplo embaixo. Clicar a tira. */
function Parte({
  texto,
  item,
  valor,
  onTirar,
}: {
  texto: string;
  item: ItemDaConta;
  /** `null`: a contagem não foi apurada. */
  valor: string | null;
  onTirar: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const daGrade = item.tipo === "coluna" || item.tipo === "contagem";
  return (
    <button
      type="button"
      onMouseDown={semTirarOFoco}
      onClick={onTirar}
      title={`Tirar ${texto} da conta`}
      aria-label={`${texto}${daGrade && valor ? `, ${valor}` : ""}. Tirar da conta`}
      className={cn(
        "flex cursor-pointer flex-col items-center rounded-[var(--radius-sm)] border hover:border-[var(--negative)] hover:line-through",
        daGrade ? "border-[var(--border-strong)] bg-[var(--surface-1)] px-2.5 py-1" : "border-transparent px-1 py-1",
        FOCO,
      )}
    >
      <span className={cn("text-[length:var(--fs-base)] text-[var(--text-primary)]", item.tipo === "numero" && "tabular")}>{texto}</span>
      {daGrade && (
        <span className={cn("text-[length:var(--fs-apoio)]", valor === null ? "text-[var(--warning)]" : "tabular text-[var(--text-secondary)]")}>
          {valor ?? "apure para ver"}
        </span>
      )}
    </button>
  );
}

function Oferta({
  titulo,
  dica,
  opcoes,
  onEscolher,
}: {
  titulo: string;
  dica?: string;
  opcoes: Opcao[];
  onEscolher: (item: ItemDaConta) => void;
}) {
  if (opcoes.length === 0) return null;
  return (
    <div role="group" aria-label={titulo} className="flex flex-col gap-1.5">
      <h4 className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
        {titulo}
        {dica && <span className="text-[var(--text-muted)]"> · {dica}</span>}
      </h4>
      <div className="flex flex-wrap gap-1.5">
        {opcoes.map((o) => (
          <button key={o.item.valor} type="button" onMouseDown={semTirarOFoco} onClick={() => onEscolher(o.item)} className={BOTAO}>
            {o.rotulo}
          </button>
        ))}
      </div>
    </div>
  );
}
