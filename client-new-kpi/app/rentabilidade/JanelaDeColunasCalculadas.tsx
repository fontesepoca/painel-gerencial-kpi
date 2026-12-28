"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { EdicaoDasCalculadas } from "@/hooks/useColunasCalculadas";
import { chaveDaCalculada, colunaSemAcesso, contaPorExtenso, nomeDaColuna, temNomeProprio } from "@/lib/rentabilidade/colunasCalculadas";
import { interpretar, textoDoItem } from "@/lib/rentabilidade/conta";
import {
  MAXIMO_DO_NOME,
  RASCUNHO_VAZIO,
  apagar,
  buscar,
  confirmar,
  digitar,
  exemplo,
  inserir,
  itensDoRascunho,
  mover,
  nomeAoSalvar,
  rascunhoDe,
  remover,
  sobraDoCampo,
  type Opcao,
  type Rascunho,
} from "@/lib/rentabilidade/editorDaConta";
import { ModalDeEdicao } from "@/components/ui/ModalDeEdicao";
import type { ColunaCalculada, ColunasCalculadas, ItemDaConta, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * A janela das colunas calculadas (ESPECIFICACAO_COLUNAS_CALCULADAS §7): em cima, as colunas da pessoa, que se ligam, se renomeiam e se
 * excluem na própria linha; embaixo, a conta que se monta **com os números de uma linha da grade**, para conferir antes de salvar.
 *
 * Cada ação grava na hora: não há Aplicar. O rascunho da conta sobrevive a fechar e abrir a janela. As regras são as de
 * `lib/rentabilidade/editorDaConta.ts`.
 */

const FOCO = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

const BOTAO =
  "cursor-pointer rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-1 " +
  "text-[length:var(--fs-apoio)] text-[var(--text-primary)] hover:border-[var(--primary)] " + FOCO;

const TITULO = "text-[length:var(--fs-apoio)] font-semibold text-[var(--text-secondary)]";

const OPERADORES: { valor: string; nome: string }[] = [
  { valor: "+", nome: "mais" },
  { valor: "-", nome: "menos" },
  { valor: "*", nome: "vezes" },
  { valor: "/", nome: "dividido por" },
  { valor: "(", nome: "abre parêntese" },
  { valor: ")", nome: "fecha parêntese" },
];

const mensagemDe = (e: unknown): string => (e instanceof Error ? e.message : "Não foi possível gravar.");

/** O clique não tira o foco do campo: quem alterna entre digitar e clicar continua digitando. */
const semTirarOFoco = (e: React.MouseEvent) => e.preventDefault();

export function JanelaDeColunasCalculadas({
  aberta,
  dados,
  resultado,
  veCusto,
  edicao,
  aoReusarCodigo,
  onFechar,
  devolverFocoA,
}: {
  aberta: boolean;
  dados: ColunasCalculadas;
  /** O resultado da API, com as contagens: é dele a linha de exemplo. */
  resultado: ResultadoRentabilidade;
  veCusto: boolean;
  edicao: EdicaoDasCalculadas;
  /** Uma coluna nasceu ou saiu: a escolha guardada do comparativo esquece o código dela. */
  aoReusarCodigo: (chave: string) => void;
  onFechar: () => void;
  devolverFocoA: React.RefObject<HTMLElement | null>;
}) {
  const [rascunho, setRascunho] = useState<Rascunho>(RASCUNHO_VAZIO);
  /** A coluna cuja conta está em edição; `null`: uma nova. */
  const [editando, setEditando] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const refCampo = useRef<HTMLInputElement>(null);

  // A que estava em edição pode ter sido excluída aqui ou na 9815: a conta montada vira uma nova.
  const emEdicao = dados.calculadas.find((c) => c.codigo === editando) ?? null;
  const itens = itensDoRascunho(rascunho);
  const nome = nomeAoSalvar(emEdicao, itens, dados);
  const lida = interpretar(itens, dados);
  const sobra = sobraDoCampo(rascunho);
  const impedimento = "erro" in lida ? lida.erro || "Monte a conta da coluna." : sobra;

  const mudar = (r: Rascunho) => {
    setErro(null);
    setRascunho(r);
  };
  const limpar = () => {
    mudar(RASCUNHO_VAZIO);
    setEditando(null);
  };

  const salvar = async () => {
    if (salvando || impedimento !== null) return;
    setSalvando(true);
    setErro(null);
    try {
      if (emEdicao) {
        await edicao.mudar(emEdicao.codigo, { itens: [...itens], ...(nome !== emEdicao.nome ? { nome } : {}) });
      } else {
        const criada = await edicao.criar({ nome, itens });
        aoReusarCodigo(chaveDaCalculada(criada.codigo));
      }
      setRascunho(RASCUNHO_VAZIO);
      setEditando(null);
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ModalDeEdicao
      aberto={aberta}
      titulo="Colunas calculadas"
      largura="60rem"
      alturaFixa
      focoInicial={refCampo}
      devolverFocoA={devolverFocoA}
      onCancelar={onFechar}
      rodape={
        <>
          <p role="alert" className="mr-auto min-w-0 self-center text-[length:var(--fs-apoio)] text-[var(--negative)] empty:hidden">
            {erro}
          </p>
          <button
            type="button"
            onClick={limpar}
            aria-disabled={itens.length === 0 && rascunho.campo === "" && !emEdicao}
            className={cn(
              "h-[var(--altura-controle)] cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5",
              "text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              "aria-disabled:cursor-not-allowed aria-disabled:text-[var(--text-muted)]",
              FOCO,
            )}
          >
            {emEdicao ? "Desistir da edição" : "Limpar"}
          </button>
          <button
            type="button"
            onClick={() => void salvar()}
            aria-disabled={impedimento !== null || salvando}
            aria-busy={salvando}
            title={impedimento ?? undefined}
            className={cn(
              "h-[var(--altura-controle)] cursor-pointer rounded-[var(--radius-md)] bg-[var(--primary)] px-5",
              "text-[length:var(--fs-base)] font-semibold text-white hover:opacity-90",
              "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
              FOCO,
            )}
          >
            {salvando ? "Gravando…" : emEdicao ? "Salvar a conta" : "Adicionar coluna"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <section aria-label="Suas colunas" className="flex flex-col gap-2">
          <h3 className={TITULO}>Suas colunas</h3>
          {dados.calculadas.length === 0 ? (
            <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
              Você ainda não tem nenhuma. Monte a primeira abaixo: ela aparece no fim da grade, em toda apuração sua.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)]">
              {dados.calculadas.map((c) => (
                <LinhaDaColuna
                  key={c.codigo}
                  coluna={c}
                  dados={dados}
                  veCusto={veCusto}
                  emEdicao={c.codigo === emEdicao?.codigo}
                  edicao={edicao}
                  onEditar={(partes) => {
                    mudar(rascunhoDe(partes));
                    setEditando(c.codigo);
                    refCampo.current?.focus();
                  }}
                  aoExcluir={() => {
                    if (editando === c.codigo) limpar();
                    aoReusarCodigo(chaveDaCalculada(c.codigo));
                    // O botão que tinha o foco sai com a linha.
                    refCampo.current?.focus();
                  }}
                />
              ))}
            </ul>
          )}
        </section>

        <Montagem
          titulo={emEdicao ? `Conta de "${nomeDaColuna(emEdicao, dados)}"` : "Nova coluna"}
          dados={dados}
          resultado={resultado}
          veCusto={veCusto}
          rascunho={rascunho}
          itens={itens}
          mensagem={"erro" in lida ? lida.erro : sobra}
          nome={nome}
          refCampo={refCampo}
          onMudar={mudar}
        />
      </div>
    </ModalDeEdicao>
  );
}

// ── As colunas da pessoa ─────────────────────────────────────────────────────

function LinhaDaColuna({
  coluna: c,
  dados,
  veCusto,
  emEdicao,
  edicao,
  onEditar,
  aoExcluir,
}: {
  coluna: ColunaCalculada;
  dados: ColunasCalculadas;
  veCusto: boolean;
  emEdicao: boolean;
  edicao: EdicaoDasCalculadas;
  onEditar: (itens: ItemDaConta[]) => void;
  aoExcluir: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const refExcluir = useRef<HTMLButtonElement>(null);
  const nome = nomeDaColuna(c, dados);
  const conta = contaPorExtenso(c, dados);
  const semAcesso = colunaSemAcesso(c.itens, dados, veCusto);

  const gravar = async (acao: () => Promise<unknown>) => {
    setErro(null);
    try {
      await acao();
      return true;
    } catch (e) {
      setErro(mensagemDe(e));
      return false;
    }
  };
  const excluir = async () => {
    if (excluindo) return;
    setExcluindo(true);
    if (await gravar(() => edicao.excluir(c.codigo))) aoExcluir();
    else {
      setExcluindo(false);
      setConfirmando(false);
      refExcluir.current?.focus();
    }
  };

  return (
    <li className={cn("flex flex-col gap-1 px-3 py-2", emEdicao && "bg-[var(--primary-dim)]")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {c.itens === null ? (
          <span className="w-[21.5em] max-w-full truncate pl-[2.375rem] text-[length:var(--fs-base)] text-[var(--text-muted)]" title={nome}>
            {nome}
          </span>
        ) : (
          <div className="flex w-[21.5em] max-w-full items-center gap-3 text-[length:var(--fs-base)]">
            <input
              type="checkbox"
              checked={c.ativa}
              onChange={(e) => void gravar(() => edicao.mudar(c.codigo, { ativa: e.target.checked }))}
              aria-label={`Mostrar "${nome}" na grade`}
              title={c.ativa ? "Tirar da grade, sem excluir" : "Mostrar na grade"}
              className="size-4 shrink-0 cursor-pointer accent-[var(--primary)]"
            />
            <CampoDoNome
              // Outro nome chegou (a 9815, ou a volta de uma gravação que falhou): o campo recomeça dele.
              key={c.nome}
              nome={temNomeProprio(c) ? c.nome : ""}
              rotulo={nome}
              onGravar={(novo) => void gravar(() => edicao.mudar(c.codigo, { nome: novo }))}
            />
          </div>
        )}
        {/* A conta que já é o nome não se repete. */}
        <span className="min-w-0 flex-1 truncate text-[length:var(--fs-apoio)] text-[var(--text-secondary)]" title={conta}>
          {conta !== nome && conta}
        </span>
        {c.soNaWeb && (
          <span
            title="A 9815 não faz conta com contagem: lá esta coluna não aparece."
            className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-1.5 text-[length:var(--fs-rotulo)] text-[var(--text-secondary)]"
          >
            só na web
          </span>
        )}
        <div className="flex shrink-0 gap-1">
          {c.itens !== null && semAcesso === null && (
            <button type="button" onClick={() => onEditar(c.itens!)} className={BOTAO} aria-label={`Editar a conta de "${nome}"`}>
              Editar
            </button>
          )}
          <button
            ref={refExcluir}
            type="button"
            onClick={() => setConfirmando(true)}
            aria-expanded={confirmando}
            className={BOTAO}
            aria-label={`Excluir "${nome}"`}
          >
            Excluir
          </button>
        </div>
      </div>

      {c.itens === null && <Nota>A web não lê esta conta. Ela continua na 9815; aqui, só dá para excluí-la.</Nota>}
      {semAcesso !== null && <Nota>Usa {semAcesso}, que o seu acesso não mostra: não aparece na grade.</Nota>}
      {confirmando && (
        <div className="flex flex-wrap items-center gap-2 pl-7 text-[length:var(--fs-apoio)] text-[var(--text-primary)]">
          <span>{c.soNaWeb ? "Excluir de vez?" : "Excluir de vez? Ela some também da 9815."}</span>
          <button
            type="button"
            autoFocus
            onClick={() => {
              setConfirmando(false);
              refExcluir.current?.focus();
            }}
            className={BOTAO}
          >
            Manter
          </button>
          <button
            type="button"
            onClick={() => void excluir()}
            aria-busy={excluindo}
            className={cn(
              "cursor-pointer rounded-[var(--radius-sm)] border border-[var(--negative)] px-2.5 py-1 font-medium text-[var(--negative)] hover:bg-[var(--negative-glow)]",
              FOCO,
            )}
          >
            {excluindo ? "Excluindo…" : "Excluir"}
          </button>
        </div>
      )}
      <p role="alert" className="pl-7 text-[length:var(--fs-apoio)] text-[var(--negative)] empty:hidden">
        {erro}
      </p>
    </li>
  );
}

function Nota({ children }: { children: React.ReactNode }) {
  return <p className="pl-7 text-[length:var(--fs-apoio)] leading-snug text-[var(--warning)]">{children}</p>;
}

/** O nome, que se troca no lugar: grava no `Enter` ou ao sair do campo; `Esc` desiste. Sem um próprio, mostra o da grade. */
function CampoDoNome({ nome, rotulo, onGravar }: { nome: string; rotulo: string; onGravar: (nome: string) => void }) {
  const [texto, setTexto] = useState(nome);
  const gravar = () => {
    const novo = texto.trim();
    if (novo === "" || novo === nome.trim()) setTexto(nome);
    else onGravar(novo);
  };
  return (
    <input
      type="text"
      value={texto}
      maxLength={MAXIMO_DO_NOME}
      placeholder={rotulo}
      aria-label={`Nome de "${rotulo}"`}
      title="Clique para trocar o nome"
      onChange={(e) => setTexto(e.target.value)}
      onBlur={gravar}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape" && texto !== nome) {
          // Só desfaz o nome: sem isto, o mesmo `Esc` fecharia a janela.
          e.preventDefault();
          setTexto(nome);
        }
      }}
      className={cn(
        "min-w-0 flex-1 text-ellipsis rounded-[var(--radius-sm)] border border-transparent bg-transparent px-2 py-0.5",
        "text-[length:var(--fs-base)] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-primary)] placeholder:opacity-100",
        "hover:border-[var(--border-strong)] focus:border-[var(--primary)] focus:bg-[var(--surface-2)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
      )}
    />
  );
}

// ── A conta ──────────────────────────────────────────────────────────────────

function Montagem({
  titulo,
  dados,
  resultado,
  veCusto,
  rascunho,
  itens,
  mensagem,
  nome,
  refCampo,
  onMudar,
}: {
  titulo: string;
  dados: ColunasCalculadas;
  resultado: ResultadoRentabilidade;
  veCusto: boolean;
  rascunho: Rascunho;
  /** A conta com o número que ainda está no campo. */
  itens: readonly ItemDaConta[];
  /** O que falta para a conta fechar; `null` quando fecha. */
  mensagem: string | null;
  /** O título que a coluna terá na grade. */
  nome: string;
  refCampo: React.RefObject<HTMLInputElement | null>;
  onMudar: (rascunho: Rascunho) => void;
}) {
  const id = useId();
  const [linha, setLinha] = useState(0);
  const total = resultado.linhas.length;
  const indice = Math.min(linha, Math.max(0, total - 1));
  const daLinha = exemplo(resultado, indice, itens, dados);
  // Os valores embaixo das partes: as do rascunho, sem o número do campo.
  const valores = exemplo(resultado, indice, rascunho.itens, dados)?.partes ?? null;
  const achados = buscar(rascunho.campo, dados, veCusto);
  const nenhum = achados.colunas.length + achados.contagens.length === 0;
  const contagemNaConta = itens.length > 1 && itens.some((i) => i.tipo === "contagem");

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
    <section aria-label={titulo} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className={TITULO}>{titulo}</h3>
        {total > 0 && (
          <div className="flex min-w-0 items-center gap-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
            <button type="button" aria-label="Linha anterior" aria-disabled={indice === 0} onClick={() => setLinha(Math.max(0, indice - 1))} className={cn(BOTAO, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}>
              ‹
            </button>
            <span className="min-w-0 truncate" title={`Os números são desta linha da grade: ${daLinha?.linha}`}>
              {daLinha?.linha} <span className="text-[var(--text-muted)]">({indice + 1} de {total.toLocaleString("pt-BR")})</span>
            </span>
            <button type="button" aria-label="Próxima linha" aria-disabled={indice >= total - 1} onClick={() => setLinha(Math.min(total - 1, indice + 1))} className={cn(BOTAO, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}>
              ›
            </button>
          </div>
        )}
      </div>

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
          {itens.length === 0 ? "O resultado aparece aqui, com os números da linha." : (mensagem ?? `Na grade: ${nome}`)}
        </span>
        {mensagem === null &&
          daLinha &&
          (daLinha.total === null ? (
            <span className="text-[length:var(--fs-apoio)] text-[var(--warning)]">Apure de novo para ver o número</span>
          ) : (
            <span className="tabular text-[length:var(--fs-titulo)] leading-none text-[var(--text-primary)]">{daLinha.total}</span>
          ))}
      </div>
      {contagemNaConta && mensagem === null && (
        <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          Esta coluna aparece só na web: a 9815 não faz conta com contagem.
        </p>
      )}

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
