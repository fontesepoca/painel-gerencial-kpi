"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  contaFecha,
  escolherOperador,
  escolherValor,
  itensDosPassos,
  nomePorExtenso,
  pedeSubtotal,
  valoresParaEscolher,
  type Fita,
  type Operador,
  type Passo,
  type Valor,
} from "@/lib/rentabilidade/contaArmada";
import { aparenciaDoValor, type Aparencia } from "@/lib/rentabilidade/aparenciaDoValor";
import { exemplo, numeroDigitado } from "@/lib/rentabilidade/editorDaConta";
import { Icone, IconeDoTom, Pastilha } from "@/app/rentabilidade/IconesDaConta";
import { Botao, CampoDoNome, FOCO, Pergunta, SoNaWeb, UltimaLinha } from "@/app/rentabilidade/pecasDaJanela";
import type { ColunasCalculadas, ItemDaConta, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * Montar a conta como no papel: um valor embaixo do outro, com a operação à esquerda e o resultado de uma linha da grade no pé. A tela
 * faz **uma pergunta por vez** (qual valor, o que fazer com ele), e por isso não há conta malfeita a corrigir. As regras são as de
 * `lib/rentabilidade/contaArmada.ts`.
 *
 * **A folha fica à esquerda e a pergunta à direita**, para nenhum passo precisar rolar: uma embaixo da outra, elas não cabem na altura de
 * um notebook. Na janela estreita a folha volta para cima.
 */

const OPERACOES: Record<Operador, { sinal: string; nome: string; pergunta: string }> = {
  "+": { sinal: "+", nome: "Somar", pergunta: "Somar qual valor?" },
  "-": { sinal: "−", nome: "Subtrair", pergunta: "Subtrair qual valor?" },
  "*": { sinal: "×", nome: "Multiplicar", pergunta: "Multiplicar por qual valor?" },
  "/": { sinal: "÷", nome: "Dividir", pergunta: "Dividir por qual valor?" },
};
const ORDEM: Operador[] = ["+", "-", "*", "/"];

const ESCREVER = "Prefiro escrever a fórmula";

export function ContaArmada({
  fita,
  existente,
  dados,
  resultado,
  indice,
  veCusto,
  nome,
  sugerido,
  linhaDeExemplo,
  refPergunta,
  onMudar,
  onNome,
  onSalvar,
  onFormula,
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
  linhaDeExemplo: React.ReactNode;
  refPergunta: React.RefObject<HTMLHeadingElement | null>;
  onMudar: (fita: Fita) => void;
  onNome: (nome: string | null) => void;
  onSalvar: () => void;
  /** Trocar para a fórmula escrita. */
  onFormula: () => void;
}) {
  const id = useId();
  const { passos, operador } = fita;
  const fecha = contaFecha(fita, existente);
  const escolhendo = passos.length === 0 || operador !== null;
  const operacoes = (
    <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
      {ORDEM.map((o) => (
        <Botao key={o} onClick={() => onMudar(escolherOperador(fita, o))} className="tecla-de-operacao flex items-center justify-center gap-3 font-semibold">
          <span aria-hidden className="tabular text-[length:calc(var(--fs-base)*1.6)] leading-none">
            {OPERACOES[o].sinal}
          </span>
          {OPERACOES[o].nome}
        </Botao>
      ))}
    </div>
  );

  return (
    <div className="grid flex-1 gap-5 lg:min-h-0 lg:grid-cols-[calc(var(--fs-base)*20)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-6 xl:grid-cols-[calc(var(--fs-base)*21.5)_minmax(0,1fr)]">
      <Papel fita={fita} dados={dados} resultado={resultado} indice={indice} linhaDeExemplo={linhaDeExemplo} />

      {/* Numa janela muito baixa, é este lado que rola. A folga de 4 px é para o contorno do foco não sair cortado. */}
      <div className="relative flex min-w-0 flex-col gap-4 lg:-m-1 lg:min-h-0 lg:overflow-y-auto lg:p-1">
        {fecha && (
          <section aria-labelledby={`${id}-pronta`} className="flex flex-col gap-3">
            <Pergunta id={`${id}-pronta`} ref={refPergunta}>
              Está pronta?
            </Pergunta>
            <CampoDoNome id={`${id}-nome`} nome={nome} sugerido={sugerido} onMudar={onNome} onConfirmar={onSalvar} />
            <SoNaWeb itens={itensDosPassos(passos)} />
          </section>
        )}

        {escolhendo ? (
          <section aria-labelledby={`${id}-valor`} className="flex flex-1 flex-col gap-3 lg:min-h-0">
            <Pergunta id={`${id}-valor`} ref={refPergunta}>
              {operador === null ? "A conta começa por qual valor?" : OPERACOES[operador].pergunta}
            </Pergunta>
            <EscolhaDoValor
              // Cada pergunta começa pelos mais usados, sem a busca nem o número da anterior.
              key={`${passos.length} ${operador}`}
              comNumero={operador !== null}
              dados={dados}
              resultado={resultado}
              indice={indice}
              veCusto={veCusto}
              aoTrocarALista={() => refPergunta.current?.focus()}
              onEscolher={(valor) => onMudar(escolherValor(fita, valor))}
              onFormula={onFormula}
            />
          </section>
        ) : (
          <>
            {fecha ? (
              <section aria-labelledby={`${id}-mais`} className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
                <h3 id={`${id}-mais`} className="text-[length:var(--fs-base)] font-medium text-[var(--text-primary)]">
                  Ou continue a conta com esse resultado
                </h3>
                {operacoes}
              </section>
            ) : (
              <section aria-labelledby={`${id}-operacao`} className="flex flex-col gap-3">
                <Pergunta id={`${id}-operacao`} ref={refPergunta}>
                  O que fazer com esse valor?
                </Pergunta>
                {operacoes}
              </section>
            )}
            <UltimaLinha outraForma={ESCREVER} icone="teclado" onOutraForma={onFormula} />
          </>
        )}
      </div>
    </div>
  );
}

// ── O papel ──────────────────────────────────────────────────────────────────

function Papel({
  fita: { passos, operador },
  dados,
  resultado,
  indice,
  linhaDeExemplo,
}: {
  fita: Fita;
  dados: ColunasCalculadas;
  resultado: ResultadoRentabilidade;
  indice: number;
  /** De qual linha da grade são os números: fica no alto da folha, que é deles. */
  linhaDeExemplo: React.ReactNode;
}) {
  // A conta comprida rola dentro da folha: a cada passo, à vista fica o fim dela.
  const refConta = useRef<HTMLDListElement>(null);
  useEffect(() => {
    refConta.current?.scrollTo({ top: refConta.current.scrollHeight });
  }, [passos.length, operador]);

  const deExemplo = (itens: readonly ItemDaConta[]) => exemplo(resultado, indice, itens, dados);
  /** `null`: a contagem não foi feita nesta apuração. */
  const total = (ate: readonly Passo[]) => deExemplo(itensDosPassos(ate))?.total;
  const final = passos.length > 1 && operador === null ? total(passos) : undefined;

  const subtotal = (ate: readonly Passo[]) => (
    <Linha key={`ate-${ate.length}`} tipo="subtotal" sinal="=" nome="Até aqui" valor={total(ate)} />
  );
  return (
    <div className="flex flex-col rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] text-[length:var(--fs-base)] lg:min-h-0">
      <div className="border-b border-[var(--border)] px-4 py-3 empty:hidden">{linhaDeExemplo}</div>
      {passos.length === 0 && (
        <div className="hidden flex-1 flex-col items-center justify-center gap-3 px-6 py-4 text-center text-[var(--text-secondary)] lg:flex">
          <Icone nome="calculadora" className="size-[3em] text-[var(--text-muted)]" />
          <p>A conta que você montar aparece aqui.</p>
        </div>
      )}
      {/* `relative`, aqui e no outro lado: sem ele, os textos só para o leitor de tela escapam da área que rola e esticam a janela. */}
      <dl ref={refConta} className="relative flex flex-col gap-1.5 px-4 py-3 empty:hidden lg:min-h-0 lg:overflow-y-auto">
        {passos.map((p, i) => [
          pedeSubtotal(passos.slice(0, i), p.operador) && subtotal(passos.slice(0, i)),
          <Linha
            key={i}
            sinal={p.operador === null ? "" : OPERACOES[p.operador].sinal}
            lido={p.operador === null ? undefined : OPERACOES[p.operador].nome}
            aparencia={aparenciaDoValor(p.valor)}
            nome={p.valor.tipo === "numero" ? "Número" : nomePorExtenso(p.valor, dados)}
            valor={p.valor.tipo === "numero" ? nomePorExtenso(p.valor, dados) : deExemplo([p.valor])?.partes[0]}
          />,
        ])}
        {operador !== null && pedeSubtotal(passos, operador) && subtotal(passos)}
        {operador !== null && <Linha tipo="espera" sinal={OPERACOES[operador].sinal} lido={OPERACOES[operador].nome} nome="Falta escolher" valor="?" />}
        {final !== undefined && <Linha tipo="resultado" sinal="=" nome="Resultado" valor={final} />}
      </dl>
      <p role="status" className="px-4 pb-3 text-[var(--text-secondary)] empty:sr-only">
        {final === null && "O número aparece quando você apurar de novo, com a coluna criada."}
        {final === "—" && "Nesta linha não há resultado: a conta divide por zero, ou falta um dos valores."}
        {final !== undefined && final !== null && final !== "—" && <span className="sr-only">Resultado: {final}</span>}
      </p>
    </div>
  );
}

// `shrink-0` em todas: a folha cheia rola, em vez de espremer as linhas.
const LINHAS = {
  valor: "",
  espera: "text-[var(--text-secondary)]",
  subtotal: "border-t border-[var(--border-strong)] pt-1.5 text-[var(--text-secondary)]",
  // O traço da soma em cima e o duplo embaixo, como se fecha uma conta no papel.
  resultado:
    "linha-do-resultado mt-1 -mx-2 border-t-2 border-b-[3px] px-2 py-2 text-[length:calc(var(--fs-base)*1.35)] font-semibold [border-bottom-style:double]",
};

function Linha({
  tipo = "valor",
  sinal,
  lido,
  aparencia,
  nome,
  valor,
}: {
  tipo?: keyof typeof LINHAS;
  sinal: string;
  /** O sinal, para o leitor de tela. */
  lido?: string;
  aparencia?: Aparencia;
  nome: string;
  /** `null`: a contagem que esta apuração não fez. `undefined`: a grade não tem linhas. */
  valor: string | null | undefined;
}) {
  return (
    // O número desce de linha quando não cabe ao lado do nome, no celular com leitura ampliada.
    <div className={cn("linha-da-conta flex shrink-0 flex-wrap items-center justify-between gap-x-4", LINHAS[tipo])}>
      <dt className="flex max-w-full items-center gap-x-2">
        {/* O sinal das operações é a tecla que a pessoa apertou; o "=" é só o sinal. */}
        <span aria-hidden className={cn("tabular shrink-0", lido ? "sinal-da-conta" : "w-[1.5em] text-center")}>
          {sinal}
        </span>
        {aparencia && <IconeDoTom aparencia={aparencia} />}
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
  aoTrocarALista,
  onEscolher,
  onFormula,
}: {
  comNumero: boolean;
  dados: ColunasCalculadas;
  resultado: ResultadoRentabilidade;
  indice: number;
  veCusto: boolean;
  aoTrocarALista: () => void;
  onEscolher: (valor: ItemDaConta) => void;
  onFormula: () => void;
}) {
  const id = useId();
  const [todos, setTodos] = useState(false);
  const [termo, setTermo] = useState("");
  /** Qual dos dois grupos está à vista. Com uma busca, os dois: quem procura não precisa saber em qual está. */
  const [grupo, setGrupo] = useState<"colunas" | "contagens">("colunas");
  const { principais, colunas, contagens } = valoresParaEscolher(dados, veCusto, termo);
  const grade = (valores: Valor[], colunasDela = "sm:grid-cols-2") => (
    <div className={cn("grid gap-2", colunasDela)}>
      {valores.map((v) => (
        <Botao key={`${v.item.tipo} ${v.item.valor}`} onClick={() => onEscolher(v.item)} data-tom={aparenciaDoValor(v.item).tom} className="botao-de-valor flex items-center gap-2 text-left xl:gap-3">
          <Pastilha aparencia={aparenciaDoValor(v.item)} />
          <span className="min-w-0 flex-1 break-words">
            {v.nome}
            {todos && v.naGrade && <span className="text-[var(--text-secondary)]"> {v.naGrade}</span>}
          </span>
          <span className="tabular shrink-0 text-[var(--text-secondary)]">{exemplo(resultado, indice, [v.item], dados)?.partes[0]}</span>
        </Botao>
      ))}
    </div>
  );

  return (
    <>
      {!todos ? (
        <>
          {grade(principais)}
          {comNumero && <NumeroDigitado onUsar={onEscolher} />}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[length:var(--fs-base)]">
            <div role="group" aria-label="O que mostrar" className="mr-auto flex flex-wrap gap-2">
              {GRUPOS.map((g) => (
                <Botao
                  key={g.valor}
                  icone={g.icone}
                  aria-pressed={termo === "" && grupo === g.valor}
                  onClick={() => {
                    setGrupo(g.valor);
                    setTermo("");
                  }}
                  className="aria-pressed:border-[var(--primary)] aria-pressed:font-semibold aria-pressed:ring-1 aria-pressed:ring-[var(--primary)]"
                >
                  {g.nome}
                </Botao>
              ))}
            </div>
            <label htmlFor={`${id}-busca`} className="flex items-center gap-2 font-medium">
              <Icone nome="lupa" />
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
              className={cn(CAMPO, "max-w-[13em]")}
            />
          </div>
          <p role="status" className="text-[length:var(--fs-base)] text-[var(--text-secondary)] empty:sr-only">
            {colunas.length + contagens.length === 0 && `Nenhum valor com “${termo.trim()}” no nome.`}
          </p>
          {/* Só a lista rola: a busca e o caminho de volta ficam à vista. */}
          <div className="flex flex-col gap-4 lg:-mx-1 lg:min-h-48 lg:flex-1 lg:overflow-y-auto lg:px-1">
            {colunas.length > 0 && (termo !== "" || grupo === "colunas") && (
              <Grupo nome="Valores da grade" dica={colunas.some((v) => v.naGrade) ? "Em cinza, como o valor se chama na grade." : null}>
                {grade(colunas)}
              </Grupo>
            )}
            {contagens.length > 0 && (termo !== "" || grupo === "contagens") && (
              <Grupo nome="Contagens" dica="Quantos diferentes há em cada linha: o cliente que comprou dez vezes conta uma.">
                {grade(contagens, "sm:grid-cols-2 xl:grid-cols-3")}
              </Grupo>
            )}
          </div>
        </>
      )}
      <UltimaLinha outraForma={ESCREVER} icone="teclado" onOutraForma={onFormula}>
        <Botao
          icone="lista"
          onClick={(e) => {
            // O segundo clique de um duplo clique desfaria o primeiro.
            if (e.detail > 1) return;
            setTodos(!todos);
            setTermo("");
            aoTrocarALista();
          }}
        >
          {todos ? "Ver só os mais usados" : `Ver todos os ${colunas.length + contagens.length} valores`}
        </Botao>
      </UltimaLinha>
    </>
  );
}

const CAMPO = `h-12 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-[var(--text-primary)] ${FOCO}`;

const GRUPOS = [
  { valor: "colunas", nome: "Valores da grade", icone: "cedula" },
  { valor: "contagens", nome: "Contagens", icone: "pessoas" },
] as const;

function Grupo({ nome, dica, children }: { nome: string; dica: string | null; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={nome} className="flex flex-col gap-2 text-[length:var(--fs-base)]">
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
    <div className="flex flex-col gap-1.5 text-[length:var(--fs-base)]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={id} className="font-medium">
          Ou digite um número
        </label>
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
          className={cn(CAMPO, "tabular max-w-[8em] placeholder:text-[var(--text-muted)]")}
        />
        <Botao onClick={usar}>Usar este número</Botao>
      </div>
      <p id={`${id}-erro`} role="alert" className="text-[var(--negative)] empty:sr-only">
        {erro && "Digite só o número, como 100 ou 1,25."}
      </p>
    </div>
  );
}
