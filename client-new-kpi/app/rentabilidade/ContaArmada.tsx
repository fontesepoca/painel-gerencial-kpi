"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import {
  contaFecha,
  escolherOperador,
  escolherValor,
  itensDosPassos,
  nomePorExtenso,
  pedeSubtotal,
  valoresParaEscolher,
  voltarUmPasso,
  type Fita,
  type Operador,
  type Passo,
  type Valor,
} from "@/lib/rentabilidade/contaArmada";
import { exemplo, numeroDigitado } from "@/lib/rentabilidade/editorDaConta";
import { Botao, CampoDoNome, FOCO, Pergunta, SoNaWeb } from "@/app/rentabilidade/pecasDaJanela";
import type { ColunasCalculadas, ItemDaConta, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * Montar a conta como no papel: um valor embaixo do outro, com a operação à esquerda e o resultado de uma linha da grade no pé. A tela
 * faz **uma pergunta por vez** (qual valor, o que fazer com ele), e por isso não há conta malfeita a corrigir. As regras são as de
 * `lib/rentabilidade/contaArmada.ts`.
 */

const OPERACOES: Record<Operador, { sinal: string; nome: string; pergunta: string }> = {
  "+": { sinal: "+", nome: "Somar", pergunta: "Somar qual valor?" },
  "-": { sinal: "−", nome: "Subtrair", pergunta: "Subtrair qual valor?" },
  "*": { sinal: "×", nome: "Multiplicar", pergunta: "Multiplicar por qual valor?" },
  "/": { sinal: "÷", nome: "Dividir", pergunta: "Dividir por qual valor?" },
};
const ORDEM: Operador[] = ["+", "-", "*", "/"];

export function ContaArmada({
  fita,
  existente,
  dados,
  resultado,
  indice,
  veCusto,
  nome,
  sugerido,
  refPergunta,
  onMudar,
  onNome,
  onSalvar,
}: {
  fita: Fita;
  /** A coluna já existe: está sendo mudada. */
  existente: boolean;
  dados: ColunasCalculadas;
  resultado: ResultadoRentabilidade;
  /** A linha da grade que serve de exemplo. */
  indice: number;
  veCusto: boolean;
  nome: string | null;
  sugerido: string;
  refPergunta: React.RefObject<HTMLHeadingElement | null>;
  onMudar: (fita: Fita) => void;
  onNome: (nome: string | null) => void;
  onSalvar: () => void;
}) {
  const id = useId();
  const { passos, operador } = fita;
  const fecha = contaFecha(fita, existente);
  const escolhendo = passos.length === 0 || operador !== null;
  const voltar = passos.length > 0 && <Botao onClick={() => onMudar(voltarUmPasso(fita))}>Voltar um passo</Botao>;
  const operacoes = (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {ORDEM.map((o) => (
        <Botao key={o} onClick={() => onMudar(escolherOperador(fita, o))} className="flex items-center gap-3">
          <span aria-hidden className="tabular text-[length:calc(var(--fs-base)*1.5)] leading-none">
            {OPERACOES[o].sinal}
          </span>
          {OPERACOES[o].nome}
        </Botao>
      ))}
    </div>
  );

  return (
    <>
      {passos.length > 0 && <Papel fita={fita} dados={dados} resultado={resultado} indice={indice} />}

      {fecha && (
        <section aria-labelledby={`${id}-pronta`} className="flex flex-col gap-3">
          <Topo acao={voltar}>
            <Pergunta id={`${id}-pronta`} ref={refPergunta}>
              Está pronta?
            </Pergunta>
          </Topo>
          <CampoDoNome id={`${id}-nome`} nome={nome} sugerido={sugerido} onMudar={onNome} onConfirmar={onSalvar} />
          <SoNaWeb itens={itensDosPassos(passos)} />
        </section>
      )}

      {escolhendo ? (
        <section aria-labelledby={`${id}-valor`} className="flex flex-col gap-3">
          <Topo acao={voltar}>
            <Pergunta id={`${id}-valor`} ref={refPergunta}>
              {operador === null ? "A conta começa por qual valor?" : OPERACOES[operador].pergunta}
            </Pergunta>
          </Topo>
          <EscolhaDoValor
            // Cada pergunta começa pelos mais usados, sem a busca nem o número da anterior.
            key={`${passos.length} ${operador}`}
            comNumero={operador !== null}
            dados={dados}
            resultado={resultado}
            indice={indice}
            veCusto={veCusto}
            aoVerTodos={() => refPergunta.current?.focus()}
            onEscolher={(valor) => onMudar(escolherValor(fita, valor))}
          />
        </section>
      ) : fecha ? (
        <section aria-labelledby={`${id}-mais`} className="flex flex-col gap-3 border-t border-[var(--border)] pt-5">
          <h3 id={`${id}-mais`} className="text-[length:var(--fs-base)] font-medium text-[var(--text-primary)]">
            Ou continue a conta com esse resultado
          </h3>
          {operacoes}
        </section>
      ) : (
        <section aria-labelledby={`${id}-operacao`} className="flex flex-col gap-3">
          <Topo acao={voltar}>
            <Pergunta id={`${id}-operacao`} ref={refPergunta}>
              O que fazer com esse valor?
            </Pergunta>
          </Topo>
          {operacoes}
        </section>
      )}
    </>
  );
}

function Topo({ acao, children }: { acao: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      {children}
      {acao}
    </div>
  );
}

// ── O papel ──────────────────────────────────────────────────────────────────

function Papel({ fita: { passos, operador }, dados, resultado, indice }: { fita: Fita; dados: ColunasCalculadas; resultado: ResultadoRentabilidade; indice: number }) {
  const deExemplo = (itens: readonly ItemDaConta[]) => exemplo(resultado, indice, itens, dados);
  /** `null`: a contagem não foi feita nesta apuração. */
  const total = (ate: readonly Passo[]) => deExemplo(itensDosPassos(ate))?.total;
  const final = passos.length > 1 && operador === null ? total(passos) : undefined;

  const subtotal = (ate: readonly Passo[]) => (
    <Linha key={`ate-${ate.length}`} tipo="subtotal" sinal="=" nome="Até aqui" valor={total(ate)} />
  );
  return (
    <div>
      <dl className="flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-4 py-4 text-[length:calc(var(--fs-base)*1.15)]">
        {passos.map((p, i) => [
          pedeSubtotal(passos.slice(0, i), p.operador) && subtotal(passos.slice(0, i)),
          <Linha
            key={i}
            sinal={p.operador === null ? "" : OPERACOES[p.operador].sinal}
            lido={p.operador === null ? undefined : OPERACOES[p.operador].nome}
            nome={p.valor.tipo === "numero" ? "Número" : nomePorExtenso(p.valor, dados)}
            valor={p.valor.tipo === "numero" ? nomePorExtenso(p.valor, dados) : deExemplo([p.valor])?.partes[0]}
          />,
        ])}
        {operador !== null && pedeSubtotal(passos, operador) && subtotal(passos)}
        {operador !== null && <Linha tipo="espera" sinal={OPERACOES[operador].sinal} lido={OPERACOES[operador].nome} nome="Escolha abaixo" valor="?" />}
        {final !== undefined && <Linha tipo="resultado" sinal="=" nome="Resultado" valor={final} />}
      </dl>
      <p role="status" className="mt-2 text-[length:var(--fs-base)] text-[var(--text-secondary)] empty:sr-only">
        {final === null && "O número aparece quando você apurar de novo, com a coluna criada."}
        {final === "—" && "Nesta linha não há resultado: a conta divide por zero, ou falta um dos valores."}
        {final !== undefined && final !== null && final !== "—" && <span className="sr-only">Resultado: {final}</span>}
      </p>
    </div>
  );
}

const LINHAS = {
  valor: "",
  espera: "text-[var(--text-secondary)]",
  subtotal: "border-t border-[var(--border-strong)] pt-1.5 text-[var(--text-secondary)]",
  // O traço da soma em cima e o duplo embaixo, como se fecha uma conta no papel.
  resultado:
    "mt-1 border-t-2 border-b-[3px] border-[var(--text-primary)] py-2 text-[length:calc(var(--fs-base)*1.35)] font-semibold [border-bottom-style:double]",
};

function Linha({
  tipo = "valor",
  sinal,
  lido,
  nome,
  valor,
}: {
  tipo?: keyof typeof LINHAS;
  sinal: string;
  /** O sinal, para o leitor de tela. */
  lido?: string;
  nome: string;
  /** `null`: a contagem que esta apuração não fez. `undefined`: a grade não tem linhas. */
  valor: string | null | undefined;
}) {
  return (
    // O número desce de linha quando não cabe ao lado do nome, no celular com leitura ampliada.
    <div className={cn("flex flex-wrap items-baseline justify-between gap-x-4", LINHAS[tipo])}>
      <dt className="flex max-w-full items-baseline gap-x-3">
        <span aria-hidden className="tabular w-[1.25em] shrink-0 text-center">
          {/* Vazio, o sinal desceria a linha de base do nome. */}
          {sinal || "\u00a0"}
        </span>
        <span className="min-w-0">
          {lido && <span className="sr-only">{lido} </span>}
          {nome}
        </span>
      </dt>
      <dd className={cn("tabular ml-auto text-right", tipo === "resultado" && "font-bold")}>{valor === null ? "ainda não apurado" : valor}</dd>
    </div>
  );
}

// ── A escolha do valor ───────────────────────────────────────────────────────

function EscolhaDoValor({
  comNumero,
  dados,
  resultado,
  indice,
  veCusto,
  aoVerTodos,
  onEscolher,
}: {
  comNumero: boolean;
  dados: ColunasCalculadas;
  resultado: ResultadoRentabilidade;
  indice: number;
  veCusto: boolean;
  /** O botão clicado sai da tela: o foco precisa de outro lugar. */
  aoVerTodos: () => void;
  onEscolher: (valor: ItemDaConta) => void;
}) {
  const id = useId();
  const [todos, setTodos] = useState(false);
  const [termo, setTermo] = useState("");
  const { principais, colunas, contagens } = valoresParaEscolher(dados, veCusto, termo);
  const grade = (valores: Valor[]) => (
    <div className="grid gap-2 md:grid-cols-2">
      {valores.map((v) => (
        <Botao key={`${v.item.tipo} ${v.item.valor}`} onClick={() => onEscolher(v.item)} className="flex items-center justify-between gap-4 text-left">
          <span className="min-w-0">
            {v.nome}
            {todos && v.naGrade && <span className="block text-[var(--text-secondary)]">na grade: {v.naGrade}</span>}
          </span>
          <span className="tabular shrink-0 text-[var(--text-secondary)]">{exemplo(resultado, indice, [v.item], dados)?.partes[0]}</span>
        </Botao>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {!todos ? (
        <>
          {grade(principais)}
          <div>
            <Botao
              onClick={() => {
                setTodos(true);
                aoVerTodos();
              }}
            >
              Ver todos os {colunas.length + contagens.length} valores
            </Botao>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1.5 text-[length:var(--fs-base)]">
            <label htmlFor={`${id}-busca`} className="font-medium">
              Procurar pelo nome
            </label>
            <input
              id={`${id}-busca`}
              type="search"
              autoComplete="off"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              onKeyDown={(e) => {
                // O primeiro `Esc` limpa a busca; sem isto ele fecharia a janela.
                if (e.key !== "Escape" || termo === "") return;
                e.preventDefault();
                setTermo("");
              }}
              className={cn(CAMPO, "max-w-[28em]")}
            />
          </div>
          <p role="status" className="text-[length:var(--fs-base)] text-[var(--text-secondary)] empty:sr-only">
            {colunas.length + contagens.length === 0 && `Nenhum valor com “${termo.trim()}” no nome.`}
          </p>
          {colunas.length > 0 && <Grupo titulo="Valores da grade">{grade(colunas)}</Grupo>}
          {contagens.length > 0 && (
            <Grupo titulo="Contagens" dica="Quantos diferentes há em cada linha: o cliente que comprou dez vezes conta uma.">
              {grade(contagens)}
            </Grupo>
          )}
        </>
      )}
      {comNumero && <NumeroDigitado onUsar={onEscolher} />}
    </div>
  );
}

const CAMPO = `h-12 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-[var(--text-primary)] ${FOCO}`;

function Grupo({ titulo, dica, children }: { titulo: string; dica?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2 text-[length:var(--fs-base)]">
      <h4 id={id} className="font-medium text-[var(--text-primary)]">
        {titulo}
      </h4>
      {dica && <p className="text-[var(--text-secondary)]">{dica}</p>}
      {children}
    </div>
  );
}

/** Um número fixo na conta: 100, para um percentual; 1,2, para um acréscimo. */
function NumeroDigitado({ onUsar }: { onUsar: (valor: ItemDaConta) => void }) {
  const id = useId();
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState(false);
  const usar = () => {
    const valor = numeroDigitado(texto);
    if (valor === null) setErro(true);
    else onUsar({ tipo: "numero", valor });
  };
  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--border)] pt-5 text-[length:var(--fs-base)]">
      <label htmlFor={id} className="font-medium">
        Ou digite um número
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="100"
          value={texto}
          aria-invalid={erro}
          aria-describedby={`${id}-erro`}
          onChange={(e) => {
            setTexto(e.target.value);
            setErro(false);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            usar();
          }}
          className={cn(CAMPO, "tabular w-[10em] placeholder:text-[var(--text-muted)]")}
        />
        <Botao onClick={usar}>Usar este número</Botao>
      </div>
      <p id={`${id}-erro`} role="alert" className="text-[var(--negative)] empty:sr-only">
        {erro && "Digite só o número, como 100 ou 1,25."}
      </p>
    </div>
  );
}
