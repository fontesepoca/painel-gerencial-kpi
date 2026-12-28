"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { EdicaoDasCalculadas } from "@/hooks/useColunasCalculadas";
import { chaveDaCalculada, colunaSemAcesso, contaPorExtenso, nomeDaColuna } from "@/lib/rentabilidade/colunasCalculadas";
import { interpretar } from "@/lib/rentabilidade/conta";
import { FITA_VAZIA, contaFecha, itensDosPassos, mudancaDaColuna, passosDosItens, type Fita } from "@/lib/rentabilidade/contaArmada";
import {
  RASCUNHO_VAZIO,
  exemplo,
  itensDoRascunho,
  nomeAoSalvar,
  rascunhoDe,
  sobraDoCampo,
  type Rascunho,
} from "@/lib/rentabilidade/editorDaConta";
import { ModalDeEdicao } from "@/components/ui/ModalDeEdicao";
import { ContaArmada } from "@/app/rentabilidade/ContaArmada";
import { EditorDeFormula } from "@/app/rentabilidade/EditorDeFormula";
import { Botao, CampoDoNome, FOCO, LinhaDeExemplo, Pergunta, SoNaWeb } from "@/app/rentabilidade/pecasDaJanela";
import type { ColunaCalculada, ColunasCalculadas, ItemDaConta, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * A janela das colunas calculadas (ESPECIFICACAO_COLUNAS_CALCULADAS §7), feita para quem não conhece fórmula: **uma tela por vez**. As
 * colunas da pessoa → a conta armada. A fórmula escrita fica atrás de um link, e é onde abre a coluna que não cabe na conta armada.
 *
 * Cada ação grava na hora: não há Aplicar. O que está sendo montado sobrevive a fechar e abrir a janela.
 */

type Tela = "lista" | "conta" | "formula";

/**
 * Por quanto tempo, em ms, uma tela nova não aceita o mouse. Quem dá duplo clique em tudo acertaria, com o segundo, o botão que surgiu no
 * mesmo lugar: "Criar uma coluna" dava lugar ao "Voltar", e parecia não funcionar.
 */
const DUPLO_CLIQUE = 500;

const mensagemDe = (e: unknown): string => (e instanceof Error ? e.message : "Não foi possível gravar.");

const LINK = `cursor-pointer self-start rounded-[var(--radius-sm)] py-3 text-[length:var(--fs-base)] text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)] ${FOCO}`;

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
  const [tela, setTela] = useState<Tela>("lista");
  /** A coluna que está sendo mudada; `null`: uma nova. */
  const [editando, setEditando] = useState<number | null>(null);
  const [fita, setFita] = useState<Fita>(FITA_VAZIA);
  const [rascunho, setRascunho] = useState<Rascunho>(RASCUNHO_VAZIO);
  /** O nome que a pessoa escreveu; `null`: vale o sugerido. */
  const [nome, setNome] = useState<string | null>(null);
  const [linha, setLinha] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  /** O que acabou de dar certo, em cima da lista. */
  const [feito, setFeito] = useState<string | null>(null);
  const refConteudo = useRef<HTMLDivElement>(null);
  const refPergunta = useRef<HTMLHeadingElement>(null);
  const refCampo = useRef<HTMLInputElement>(null);
  /** Quando a pergunta da vez apareceu (`performance.now`). */
  const refApareceu = useRef(0);
  const idNome = useId();

  // A que estava sendo mudada pode ter sido excluída na 9815: a conta montada vira uma nova.
  const emEdicao = dados.calculadas.find((c) => c.codigo === editando) ?? null;
  const indice = resultado.linhas.length === 0 ? 0 : linha % resultado.linhas.length;
  const naFormula = tela === "formula";
  const itens = naFormula ? itensDoRascunho(rascunho) : itensDosPassos(fita.passos);
  const lida = interpretar(itens, dados);
  /** O que falta para a fórmula escrita fechar. A conta armada não tem o que corrigir. */
  const falta = "erro" in lida ? lida.erro : sobraDoCampo(rascunho);
  const fecha = naFormula ? falta === null : contaFecha(fita, emEdicao !== null);
  const sugerido = nomeAoSalvar(emEdicao, itens, dados);

  // A cada pergunta a janela volta ao alto, onde está a conta, e o foco vai à pergunta; na fórmula, ao campo. Vale também ao abrir: o
  // modal já se mostrou quando este efeito roda.
  useEffect(() => {
    if (!aberta) return;
    refApareceu.current = performance.now();
    refConteudo.current?.scrollIntoView({ block: "start" });
    (tela === "formula" ? refCampo : refPergunta).current?.focus();
  }, [aberta, tela, fita.passos.length, fita.operador]);

  const irPara = (proxima: Tela) => {
    setErro(null);
    setFeito(null);
    setTela(proxima);
  };
  const fechar = () => {
    setFeito(null);
    onFechar();
  };
  const recomecar = (proxima: Tela) => {
    irPara(proxima);
    setEditando(null);
    setFita(FITA_VAZIA);
    setRascunho(RASCUNHO_VAZIO);
    setNome(null);
  };

  const abrir = (coluna: ColunaCalculada, partes: ItemDaConta[]) => {
    const passos = passosDosItens(partes, dados);
    recomecar(passos ? "conta" : "formula");
    setEditando(coluna.codigo);
    if (passos) setFita({ passos, operador: null });
    else setRascunho(rascunhoDe(partes));
  };

  const salvar = async () => {
    if (!fecha || salvando) return;
    const nomeDela = (nome ?? "").trim() || sugerido;
    setSalvando(true);
    setErro(null);
    try {
      if (emEdicao) {
        const mudanca = mudancaDaColuna(emEdicao, itens, nomeDela, dados);
        if (mudanca) await edicao.mudar(emEdicao.codigo, mudanca);
      } else {
        const criada = await edicao.criar({ nome: nomeDela, itens });
        aoReusarCodigo(chaveDaCalculada(criada.codigo));
      }
      recomecar("lista");
      const faltaApurar = exemplo(resultado, indice, itens, dados)?.total === null;
      setFeito(
        emEdicao?.ativa === false
          ? `“${nomeDela}” foi salva, e continua desligada. Marque a caixa dela para vê-la na grade.`
          : faltaApurar
            ? `Pronto: “${nomeDela}” foi salva. Apure de novo para ela aparecer na grade.`
            : `Pronto: “${nomeDela}” está na sua grade.`,
      );
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setSalvando(false);
    }
  };
  /** Enquanto grava, a conta não muda: o que se montasse agora se perderia. */
  const montando =
    <T,>(mudar: (valor: T) => void) =>
    (valor: T) => {
      if (salvando) return;
      setErro(null);
      mudar(valor);
    };

  /** `detail` é 0 no teclado e no leitor de tela, que não dão duplo clique. No `mousedown`, evita que ele leve o foco e marque o texto. */
  const semOSegundoClique = (e: React.MouseEvent) => {
    if (e.detail === 0 || e.timeStamp - refApareceu.current > DUPLO_CLIQUE) return;
    e.preventDefault();
    e.stopPropagation();
  };

  const linhaDeExemplo = (
    <LinhaDeExemplo
      linha={exemplo(resultado, indice, [], dados)?.linha}
      varias={resultado.linhas.length > 1}
      onOutra={() => setLinha(indice + 1)}
    />
  );

  return (
    <div className="contents" onMouseDownCapture={semOSegundoClique} onClickCapture={semOSegundoClique}>
      <ModalDeEdicao
        aberto={aberta}
        titulo="Colunas calculadas"
        largura="54rem"
        alturaFixa
        devolverFocoA={devolverFocoA}
        onCancelar={fechar}
        rodape={
          <>
            <p role="alert" className="mr-auto min-w-0 self-center text-[length:var(--fs-base)] text-[var(--negative)] empty:hidden">
              {erro}
            </p>
            {tela === "lista" ? (
              <>
                <Botao onClick={fechar}>Fechar</Botao>
                <Botao tom="principal" onClick={() => recomecar("conta")}>
                  Criar uma coluna
                </Botao>
              </>
            ) : (
              <>
                <Botao onClick={() => !salvando && recomecar("lista")}>
                  {emEdicao ? "Desistir da mudança" : itens.length === 0 ? "Voltar" : "Desistir desta coluna"}
                </Botao>
                {fecha && (
                  <Botao tom="principal" onClick={() => void salvar()} aria-busy={salvando}>
                    {salvando ? "Gravando…" : emEdicao ? "Salvar a mudança" : "Criar a coluna"}
                  </Botao>
                )}
              </>
            )}
          </>
        }
      >
        {/* `relative`: os avisos só para o leitor de tela são `absolute`, e sem ele esticariam a janela por fora da área que rola. */}
        <div ref={refConteudo} className="relative flex scroll-mt-4 flex-col gap-5">
          {tela === "lista" && (
            <Lista
              dados={dados}
              veCusto={veCusto}
              edicao={edicao}
              feito={feito}
              refPergunta={refPergunta}
              onMudar={abrir}
              aoExcluir={(c) => {
                aoReusarCodigo(chaveDaCalculada(c.codigo));
                setFeito(`“${nomeDaColuna(c, dados)}” foi excluída.`);
                // O botão que tinha o foco sai com a linha.
                refPergunta.current?.focus();
              }}
            />
          )}

          {tela === "conta" && (
            <>
              {linhaDeExemplo}
              <ContaArmada
                fita={fita}
                existente={emEdicao !== null}
                dados={dados}
                resultado={resultado}
                indice={indice}
                veCusto={veCusto}
                nome={nome}
                sugerido={sugerido}
                refPergunta={refPergunta}
                onMudar={montando(setFita)}
                onNome={montando(setNome)}
                onSalvar={() => void salvar()}
              />
              <button
                type="button"
                className={LINK}
                onClick={() => {
                  if (salvando) return;
                  setRascunho(rascunhoDe([...itens, ...(fita.operador ? [{ tipo: "operador" as const, valor: fita.operador }] : [])]));
                  irPara("formula");
                }}
              >
                Prefiro escrever a fórmula
              </button>
            </>
          )}

          {tela === "formula" && (
            <>
              {linhaDeExemplo}
              <EditorDeFormula
                dados={dados}
                resultado={resultado}
                indice={indice}
                veCusto={veCusto}
                rascunho={rascunho}
                itens={itens}
                mensagem={falta}
                refCampo={refCampo}
                onMudar={montando(setRascunho)}
              />
              {fecha && (
                <section className="flex flex-col gap-3 border-t border-[var(--border)] pt-5">
                  <CampoDoNome id={idNome} nome={nome} sugerido={sugerido} onMudar={montando(setNome)} onConfirmar={() => void salvar()} />
                  <SoNaWeb itens={itens} />
                </section>
              )}
              {(itens.length === 0 || passosDosItens(itens, dados)) && (
                <button
                  type="button"
                  className={LINK}
                  onClick={() => {
                    if (salvando) return;
                    setFita({ passos: passosDosItens(itens, dados) ?? [], operador: null });
                    irPara("conta");
                  }}
                >
                  Voltar para a conta passo a passo
                </button>
              )}
            </>
          )}
        </div>
      </ModalDeEdicao>
    </div>
  );
}

// ── As colunas da pessoa ─────────────────────────────────────────────────────

function Lista({
  dados,
  veCusto,
  edicao,
  feito,
  refPergunta,
  onMudar,
  aoExcluir,
}: {
  dados: ColunasCalculadas;
  veCusto: boolean;
  edicao: EdicaoDasCalculadas;
  feito: string | null;
  refPergunta: React.RefObject<HTMLHeadingElement | null>;
  onMudar: (coluna: ColunaCalculada, itens: ItemDaConta[]) => void;
  aoExcluir: (coluna: ColunaCalculada) => void;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <Pergunta id={id} ref={refPergunta}>
        Suas colunas
      </Pergunta>
      <p
        role="status"
        className="rounded-[var(--radius-md)] border border-[var(--positive)] px-4 py-3 text-[length:var(--fs-base)] text-[var(--text-primary)] empty:sr-only"
      >
        {feito}
      </p>
      {dados.calculadas.length === 0 ? (
        <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
          Você ainda não tem nenhuma. A coluna que você criar aparece no fim da grade, em toda apuração sua.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)]">
          {dados.calculadas.map((c) => (
            <LinhaDaColuna key={c.codigo} coluna={c} dados={dados} veCusto={veCusto} edicao={edicao} onMudar={onMudar} aoExcluir={() => aoExcluir(c)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function LinhaDaColuna({
  coluna: c,
  dados,
  veCusto,
  edicao,
  onMudar,
  aoExcluir,
}: {
  coluna: ColunaCalculada;
  dados: ColunasCalculadas;
  veCusto: boolean;
  edicao: EdicaoDasCalculadas;
  onMudar: (coluna: ColunaCalculada, itens: ItemDaConta[]) => void;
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

  const texto = (
    <span className="min-w-0">
      <span className="block font-medium break-words text-[var(--text-primary)]">{nome}</span>
      {/* A conta que já é o nome não se repete. */}
      {conta !== nome && <span className="block break-words">{conta}</span>}
      {c.itens === null ? (
        <span className="block">A web não lê esta conta. Ela continua na 9815; aqui, só dá para excluí-la.</span>
      ) : semAcesso !== null ? (
        <span className="block">Não aparece na grade: usa {semAcesso}, que o seu acesso não mostra.</span>
      ) : (
        <span className="block">
          {c.ativa ? "Aparece na grade" : "Desligada: não aparece na grade"}
          {c.soNaWeb && ". Só na web: a 9815 não mostra esta coluna"}
        </span>
      )}
    </span>
  );

  return (
    <li className="flex flex-col gap-2 px-4 py-2 text-[length:var(--fs-base)] text-[var(--text-secondary)]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {c.itens === null ? (
          <div className="min-w-[14em] flex-1 py-2 pl-10">{texto}</div>
        ) : (
          <label className="flex min-h-12 min-w-[14em] flex-1 cursor-pointer items-center gap-4 py-2">
            <input
              type="checkbox"
              checked={c.ativa}
              onChange={(e) => void gravar(() => edicao.mudar(c.codigo, { ativa: e.target.checked }))}
              aria-label={`Mostrar “${nome}” na grade`}
              className={cn("size-6 shrink-0 cursor-pointer accent-[var(--primary)]", FOCO)}
            />
            {texto}
          </label>
        )}
        <div className="flex shrink-0 gap-2">
          {c.itens !== null && semAcesso === null && (
            <Botao onClick={() => onMudar(c, c.itens!)} aria-label={`Mudar “${nome}”`}>
              Mudar
            </Botao>
          )}
          <Botao ref={refExcluir} onClick={() => setConfirmando(true)} aria-expanded={confirmando} aria-label={`Excluir “${nome}”`}>
            Excluir
          </Botao>
        </div>
      </div>

      {confirmando && (
        <div className="flex flex-wrap items-center gap-2 pb-2 pl-10 text-[var(--text-primary)]">
          <p className="mr-2">
            Excluir “{nome}” de vez?{!c.soNaWeb && " Ela some também da 9815."}
          </p>
          <Botao
            autoFocus
            onClick={() => {
              setConfirmando(false);
              refExcluir.current?.focus();
            }}
          >
            Não, manter
          </Botao>
          <Botao tom="perigo" onClick={() => void excluir()} aria-busy={excluindo}>
            {excluindo ? "Excluindo…" : "Sim, excluir"}
          </Botao>
        </div>
      )}
      <p role="alert" className="pb-2 pl-10 text-[var(--negative)] empty:hidden">
        {erro}
      </p>
    </li>
  );
}
