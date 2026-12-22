"use client";

import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AvisoDeApuracao } from "@/app/rentabilidade/AvisoDeApuracao";
import { PainelDeFiltros } from "@/app/rentabilidade/PainelDeFiltros";
import { useApuracaoRentabilidade, useOpcoesRentabilidade } from "@/hooks/useRentabilidade";
import { cn } from "@/lib/cn";
import { destinoDoFoco, impedimento, pedidoParaEnvio, reconciliarTravas } from "@/lib/rentabilidade/painel";
import { pedidoPadrao, pedidoPesado } from "@/lib/rentabilidade/pedido";
import { resumo } from "@/lib/rentabilidade/resumo";
import type { ApuracaoRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * A Rentabilidade (9815, aba 2-Vendas, sub-aba 2.3). ESPECIFICACAO §6.
 *
 * - **Painel de filtros** no topo; recolhe para o resumo ao apurar, e um clique o reabre.
 * - **Durante a apuração:** `AvisoDeApuracao` com o relógio e o Cancelar; a grade anterior fica
 *   esmaecida e com `aria-busy`.
 * - **Erro** (400/403 antes do fluxo ou `falha` dentro dele): a razão fica na tela até a próxima
 *   apuração, sem toast — e a grade anterior continua utilizável.
 *
 * A grade, o gráfico e a exportação são das tarefas 21–23; o lugar deles é `AreaDoResultado`.
 */
export default function RentabilidadePage() {
  const opcoes = useOpcoesRentabilidade();
  const apuracao = useApuracaoRentabilidade();

  /**
   * O pedido do painel. `null` = o padrão do `/opcoes` (sem efeito para copiá-lo ao chegar: o
   * padrão é derivado, e "Limpar filtros" só volta a `null`).
   *
   * Guarda junto os travados de quando foi editado: o `/opcoes` revalida a cada minuto, e se os
   * acessos mudarem `reconciliarTravas` tira do pedido a trava que deixou de existir e põe a nova.
   */
  const [editado, setEditado] = useState<{
    pedido: ApuracaoRentabilidade;
    travados: Record<string, string>;
  } | null>(null);
  const pedido = !opcoes.data
    ? null
    : editado
      ? reconciliarTravas(editado.pedido, editado.travados, opcoes.data.acessos.filtrosTravados)
      : pedidoPadrao(opcoes.data);

  /** O botão que alterna o painel (o resumo, quando recolhido) e o Apurar: destinos do foco. */
  const refAlternar = useRef<HTMLButtonElement>(null);
  const refApurar = useRef<HTMLButtonElement>(null);

  /**
   * O foco quando a apuração termina. O aviso com o Cancelar desmonta ao cancelar, concluir ou
   * falhar; quem estava nele ficaria com o foco no <body>. As regras (só na saída de "apurando",
   * só com o foco perdido) estão em `destinoDoFoco`, provadas no rt20.
   */
  const estadoAnterior = useRef(apuracao.estado);
  useEffect(() => {
    const antes = estadoAnterior.current;
    estadoAnterior.current = apuracao.estado;
    const ativo = document.activeElement;
    const focoPerdido = ativo === null || ativo === document.body;
    const alvo = destinoDoFoco(antes, apuracao.estado, focoPerdido, refAlternar.current !== null);
    if (alvo === "resumo") refAlternar.current?.focus();
    else if (alvo === "apurar") refApurar.current?.focus();
  }, [apuracao.estado]);

  /** O pedido que foi para a API na apuração em curso (para o resumo enquanto apura). */
  const [enviado, setEnviado] = useState<ApuracaoRentabilidade | null>(null);
  const [recolhido, setRecolhido] = useState(false);
  /** O aviso de pedido pesado à espera de confirmação, com o pedido que sairá. */
  const [pesado, setPesado] = useState<{ aviso: string; pedido: ApuracaoRentabilidade } | null>(null);

  const apurando = apuracao.estado === "apurando";
  const exibido: ResultadoRentabilidade | null = apuracao.resultado ?? apuracao.anterior;

  // Sem nada na tela (cancelou ou falhou a primeira), o painel volta aberto para corrigir.
  const aberto = !recolhido || (!apurando && exibido === null);

  if (opcoes.isPending) {
    return (
      <Casca>
        <p role="status" className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
          Carregando as opções da Rentabilidade…
        </p>
      </Casca>
    );
  }

  if (opcoes.isError || !opcoes.data || !pedido) {
    return (
      <Casca>
        <Aviso>
          Não foi possível carregar as opções da Rentabilidade
          {opcoes.error instanceof Error ? `: ${opcoes.error.message}` : "."} Verifique se a API está no ar e
          recarregue a página.
        </Aviso>
      </Casca>
    );
  }

  const dados = opcoes.data;
  const motivo = impedimento(pedido, dados.acessos);

  const executar = (envio: ApuracaoRentabilidade) => {
    setPesado(null);
    setEnviado(envio);
    setRecolhido(true);
    void apuracao.apurar(envio);
  };

  const aoApurar = () => {
    if (motivo !== null || apurando) return;
    const envio = pedidoParaEnvio(pedido, dados.acessos);
    const aviso = pedidoPesado(envio);
    if (aviso) setPesado({ aviso, pedido: envio });
    else executar(envio);
  };

  const textoDoResumo =
    apurando && enviado
      ? resumo(enviado, dados, null, null)
      : exibido
        ? resumo(exibido.filtroAplicado, dados, exibido.percentualDespesas, exibido.estoqueApuradoEm)
        : resumo(pedido, dados, null, null);

  return (
    <Casca>
      <PainelDeFiltros
        opcoes={dados}
        pedido={pedido}
        onMudar={(p) => setEditado({ pedido: p, travados: dados.acessos.filtrosTravados })}
        aberto={aberto}
        onAlternar={() => setRecolhido((r) => !r)}
        podeRecolher={apurando || exibido !== null}
        resumo={textoDoResumo}
        apurando={apurando}
        motivo={motivo}
        onApurar={aoApurar}
        onLimpar={() => setEditado(null)}
        // A exportação é da tarefa 23: até lá o botão fica desabilitado, mesmo com resultado.
        onExportar={undefined}
        motivoExportar={exibido ? "A exportação ainda não está disponível nesta versão." : "Apure para exportar."}
        refAlternar={refAlternar}
        refApurar={refApurar}
      />

      {apurando && <AvisoDeApuracao segundos={apuracao.segundos} onCancelar={apuracao.cancelar} />}

      {apuracao.estado === "falhou" && apuracao.erro && (
        <Aviso>
          <strong className="font-semibold">Não foi possível apurar.</strong> {apuracao.erro}
          {exibido && " A grade abaixo é a da apuração anterior."}
        </Aviso>
      )}

      {exibido ? (
        <AreaDoResultado resultado={exibido} apurando={apurando} />
      ) : (
        !apurando && <Inicial motivo={motivo} />
      )}

      <ConfirmarPedidoPesado
        aviso={pesado?.aviso ?? null}
        onConfirmar={() => pesado && executar(pesado.pedido)}
        onCancelar={() => setPesado(null)}
      />
    </Casca>
  );
}

function Casca({ children }: { children: React.ReactNode }) {
  return (
    <AppShell trilha={["Época Analytics", "Vendas", "Rentabilidade"]}>
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[110rem] flex-col gap-3">{children}</div>
    </AppShell>
  );
}

/** Erro visível e persistente (não toast), como no DRE. */
function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-4 py-3 text-[length:var(--fs-base)] text-[var(--text-primary)]"
    >
      {children}
    </p>
  );
}

/** Antes da primeira apuração: o que falta preencher, onde o olho vai quando ainda não há grade. */
function Inicial({ motivo }: { motivo: string | null }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
      <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
        {motivo ?? "Tudo pronto: clique em Apurar."}
      </p>
      <p className="mt-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
        Escolha as filiais, o período e ao menos um agrupamento.
      </p>
    </div>
  );
}

/**
 * O lugar da grade (tarefa 21) e do gráfico (tarefa 22). Por ora, só o tamanho do resultado,
 * para conferir a apuração na tela. Enquanto apura, a grade anterior fica esmaecida e
 * `aria-busy`.
 */
function AreaDoResultado({ resultado, apurando }: { resultado: ResultadoRentabilidade; apurando: boolean }) {
  return (
    <section
      aria-label="Resultado da apuração"
      aria-busy={apurando}
      className={cn(
        "area-do-resultado flex min-h-0 flex-1 flex-col rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] transition-opacity duration-[var(--dur-normal)]",
        apurando && "resultado-anterior",
      )}
    >
      <div className="px-4 py-3 text-[length:var(--fs-base)] text-[var(--text-secondary)]">
        <span className="tabular font-semibold text-[var(--text-primary)]">
          {resultado.linhas.length.toLocaleString("pt-BR")}
        </span>{" "}
        {resultado.linhas.length === 1 ? "linha" : "linhas"} ·{" "}
        <span className="tabular">{resultado.colunas.length}</span> colunas · base {resultado.base.rotulo}
      </div>
    </section>
  );
}

/**
 * A confirmação do pedido pesado, num diálogo próprio (não o `confirm()` do navegador, que não
 * segue o tema nem a leitura ampliada). `Esc` e clique no fundo cancelam.
 */
function ConfirmarPedidoPesado({
  aviso,
  onConfirmar,
  onCancelar,
}: {
  aviso: string | null;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aviso && !dialogo.open) dialogo.showModal();
    if (!aviso && dialogo.open) dialogo.close();
  }, [aviso]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="titulo-pedido-pesado"
      onCancel={(e) => {
        e.preventDefault();
        onCancelar();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onCancelar();
      }}
      className="dialogo-mover"
    >
      {aviso && (
        <div className="flex flex-col gap-5 p-6">
          <h2 id="titulo-pedido-pesado" className="text-[length:var(--fs-titulo)] font-semibold text-[var(--text-primary)]">
            Apuração pesada
          </h2>
          <p className="text-[length:var(--fs-base)] leading-relaxed text-[var(--text-secondary)]">{aviso}</p>
          <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            Dá para cancelar no meio; a grade que está na tela continua intacta enquanto isso.
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={onCancelar}
              className="h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={onConfirmar}
              className="h-[var(--altura-controle)] rounded-[var(--radius-md)] bg-[var(--primary)] px-5 text-[length:var(--fs-base)] font-semibold text-white transition-opacity hover:opacity-90"
            >
              Apurar mesmo assim
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
