"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { IconeExportar } from "@/components/dre-gerencial/MenuExportar";
import { AvisoDeApuracao } from "@/app/rentabilidade/AvisoDeApuracao";
import { BarraDaCarga } from "@/app/rentabilidade/BarraDaCarga";
import { FatosDaBarra } from "@/app/rentabilidade/FatosDaBarra";
import { FiltrosRentabilidade, OPCOES_CARREGANDO } from "@/app/rentabilidade/FiltrosRentabilidade";
import { GradeVirtual } from "@/app/rentabilidade/GradeVirtual";
import { GraficoDeColunas } from "@/app/rentabilidade/GraficoDeColunas";
import { JanelaDeColunasCalculadas } from "@/app/rentabilidade/JanelaDeColunasCalculadas";
import { MenuDeColunas } from "@/app/rentabilidade/MenuDeColunas";
import { BotaoExpandir } from "@/components/ui/BotaoExpandir";
import { useColunasCalculadas, useEdicaoDasCalculadas } from "@/hooks/useColunasCalculadas";
import { useColunasDoComparativo } from "@/hooks/useColunasDoComparativo";
import { useApuracaoRentabilidade, useOpcoesRentabilidade } from "@/hooks/useRentabilidade";
import { cn } from "@/lib/cn";
import { temPrevia, textoDaCarga, type Carga } from "@/lib/rentabilidade/carga";
import { avisoDeContagem, comColunasCalculadas, contagensDoPedido } from "@/lib/rentabilidade/colunasCalculadas";
import { fatosDoResultado } from "@/lib/rentabilidade/formato";
import { exportarRentabilidade, type ContextoDaExportacao } from "@/lib/rentabilidade/exportar";
import type { Ordem } from "@/lib/rentabilidade/ordenacao";
import {
  avisoDoExclusivo,
  avisoDosPedidosSemImposto,
  destinoDoFoco,
  faseDasOpcoes,
  impedimento,
  mesmoPedido,
  pedidoParaEnvio,
  reconciliarTravas,
} from "@/lib/rentabilidade/painel";
import { pedidoPadrao, pedidoPesado } from "@/lib/rentabilidade/pedido";
import {
  esquecerCalculada,
  linhasEmExibicao,
  metricasDe,
  metricasVisiveis,
  tabelaDaGrade,
} from "@/lib/rentabilidade/tabelaDaGrade";
import type { Escolha } from "@/lib/rentabilidade/colunasDoComparativo";
import type {
  ApuracaoRentabilidade,
  ColunasCalculadas,
  OpcoesRentabilidade,
  ResultadoRentabilidade,
} from "@/types/rentabilidade";

/**
 * A Rentabilidade (9815, aba 2-Vendas, sub-aba 2.3). ESPECIFICACAO §6.
 *
 * - **Cabeçalho no padrão da DRE** (tarefa 20c): o cartão de filtros numa linha, com
 *   "Agrupar e filtrar" e "Opções" abrindo modais (`FiltrosRentabilidade`).
 * - **Barra do resultado**, como a da tabela da DRE: à esquerda o `resumo` do que está na tela,
 *   com o aviso quando os filtros já não são os que o produziram; à direita o Exportar.
 * - **Durante a apuração:** `AvisoDeApuracao`, no desenho da espera da DRE, com o relógio e o
 *   Cancelar — centralizado sobre a grade anterior esmaecida (`aria-busy`), ou no lugar dela.
 * - **Enquanto as linhas chegam:** as primeiras já na grade, com a `BarraDaCarga` em cima, se elas forem
 *   mesmo as primeiras da ordem em uso (`temPrevia`). Senão o aviso continua, com a contagem.
 * - **Erro** (400/403 antes do fluxo ou `falha` dentro dele): a razão fica na tela até a próxima
 *   apuração, sem toast — e a grade anterior continua utilizável.
 * - **A grade** (tarefa 21, `GradeVirtual`) logo abaixo da barra, na altura que sobra da janela.
 * - **O gráfico** (tarefa 22, `GraficoDeColunas`) num painel recolhível abaixo da grade.
 * - **A exportação** (tarefa 23, `lib/rentabilidade/exportar`): o que está na tela, na ordem da grade.
 * - **As colunas calculadas** da pessoa (ESPECIFICACAO_COLUNAS_CALCULADAS): a apuração leva as contagens que elas usam, e a conta é
 *   feita aqui. A leitura delas não segura a tela nem a apuração. Cada pessoa monta as suas na `JanelaDeColunasCalculadas`.
 */
export default function RentabilidadePage() {
  const opcoes = useOpcoesRentabilidade();
  const apuracao = useApuracaoRentabilidade();
  const calculadas = useColunasCalculadas();

  /**
   * O pedido da barra. `null` = o padrão do `/opcoes` (sem efeito para copiá-lo ao chegar: o
   * padrão é derivado, e "Limpar filtros" só volta a `null`).
   *
   * Guarda junto os travados de quando foi editado: o `/opcoes` recarrega quando a rede volta (depois
   * de vencido, em um minuto), e se os acessos mudarem `reconciliarTravas` tira do pedido a trava que
   * deixou de existir e põe a nova.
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

  /** O Apurar: o destino do foco quando a apuração termina. */
  const refApurar = useRef<HTMLButtonElement>(null);
  /** O texto à vista do que impede apurar, ligado ao Apurar pelo `aria-describedby`. */
  const idMotivo = useId();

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
    if (destinoDoFoco(antes, apuracao.estado, focoPerdido) === "apurar") refApurar.current?.focus();
  }, [apuracao.estado]);

  /** O pedido que foi para a API na apuração em curso (para a legenda enquanto apura). */
  const [enviado, setEnviado] = useState<ApuracaoRentabilidade | null>(null);
  /** O aviso de pedido pesado à espera de confirmação, com o pedido que sairá. */
  const [pesado, setPesado] = useState<{ aviso: string; pedido: ApuracaoRentabilidade } | null>(null);

  /** A ordem escolhida na grade. Mora aqui porque decide se as primeiras linhas a chegar já podem aparecer. */
  const [ordem, setOrdem] = useState<Ordem | null>(null);

  const apurando = apuracao.estado === "apurando";
  /** As linhas chegando, quando são as primeiras da grade. */
  const previa = apuracao.carga && temPrevia(apuracao.carga.previa.colunas, ordem) ? apuracao.carga : null;
  const exibido: ResultadoRentabilidade | null = apuracao.resultado ?? previa?.previa ?? apuracao.anterior;
  /** Sem prévia, a contagem vai no aviso. */
  const contagem = apuracao.carga && textoDaCarga(apuracao.carga);

  /**
   * O ENVIO que produziu o resultado na tela, para o aviso "os filtros mudaram". Não o
   * `filtroAplicado` da API, que pode vir normalizado e acusaria mudança onde não há.
   *
   * Amarrado ao resultado por identidade: quando um resultado novo chega ("pronto" com outro
   * objeto), ele é o do `enviado`. Cancelar ou falhar devolve o resultado anterior — o mesmo
   * objeto —, e o vínculo antigo continua valendo. Ajuste durante o render (o padrão do React
   * para guardar algo da renderização anterior), não num efeito: um efeito desenharia uma vez
   * a tela com o vínculo velho.
   */
  const [origem, setOrigem] = useState<{ resultado: ResultadoRentabilidade; envio: ApuracaoRentabilidade } | null>(null);
  if (apuracao.estado === "pronto" && apuracao.resultado !== null && apuracao.resultado !== origem?.resultado && enviado !== null) {
    setOrigem({ resultado: apuracao.resultado, envio: enviado });
  }
  const envioDoExibido = exibido !== null && origem?.resultado === exibido ? origem.envio : null;

  // Sem o `/opcoes` (carregando ou com erro), o cabeçalho de filtros já aparece, fixo e travado,
  // como o da DRE enquanto as filiais carregam: a tela não pula quando as opções chegam. Uma recarga
  // que falha, com as opções de antes na mão, não passa por aqui (`faseDasOpcoes`).
  const fase = faseDasOpcoes(opcoes);
  if (fase !== "pronta" || !opcoes.data || !pedido) {
    const carregando = fase === "carregando";
    return (
      <Casca>
        <CartaoDeFiltros>
          <FiltrosRentabilidade
            opcoes={OPCOES_CARREGANDO}
            pedido={pedidoPadrao(OPCOES_CARREGANDO)}
            onMudar={() => {}}
            apurando={false}
            motivo={carregando ? "Carregando as opções da Rentabilidade…" : "As opções da Rentabilidade não carregaram."}
            idMotivo={undefined}
            onApurar={() => {}}
            onLimpar={() => {}}
            refApurar={refApurar}
            carregando
          />
        </CartaoDeFiltros>
        {carregando ? (
          <Inicial motivo={null} />
        ) : (
          <Aviso>
            Não foi possível carregar as opções da Rentabilidade
            {opcoes.error instanceof Error ? `: ${opcoes.error.message}` : "."} Verifique se a API está no ar e
            recarregue a página.
          </Aviso>
        )}
      </Casca>
    );
  }

  const dados = opcoes.data;
  const motivo = impedimento(pedido, dados.acessos, dados.dimensoes);

  const executar = (envio: ApuracaoRentabilidade) => {
    setPesado(null);
    setEnviado(envio);
    void apuracao.apurar(envio);
  };

  const aoApurar = () => {
    if (motivo !== null || apurando) return;
    const contagens = contagensDoPedido(calculadas.data, dados.acessos.veCusto);
    const envio = { ...pedidoParaEnvio(pedido, dados.acessos), ...(contagens.length > 0 ? { contagens } : {}) };
    const aviso = pedidoPesado(envio);
    if (aviso) setPesado({ aviso, pedido: envio });
    else executar(envio);
  };

  // O que a apuração devolveu (%Desp, estoque, linhas e duração) — só com o resultado na tela:
  // enquanto apura, seriam os da grade anterior. Fora da apuração, a `duracao` do hook é a do
  // resultado na tela (volta com ele ao cancelar ou falhar).
  const devolvido =
    !apurando && exibido
      ? fatosDoResultado(exibido.linhas.total, apuracao.duracao, exibido.percentualDespesas, exibido.estoqueApuradoEm, exibido.comparacao)
      : [];
  // O envio que a tela representa: o em curso, ou o que produziu o resultado na tela.
  const referencia = apurando ? enviado : envioDoExibido;
  const filtrosMudaram = referencia !== null && !mesmoPedido(pedidoParaEnvio(pedido, dados.acessos), referencia);

  /**
   * O que impede apurar, à vista UMA vez: na barra do resultado quando há resultado, no bloco
   * inicial quando não há (e enquanto a primeira apuração corre, só no `title` do Apurar). O
   * fornecedor sem liberação vai em vermelho: não se resolve na tela, só com a liberação.
   */
  const textoDoMotivo =
    motivo === null || (!exibido && apurando) ? null : (
      <p
        id={idMotivo}
        className={cn(
          "text-[length:var(--fs-apoio)] leading-snug",
          dados.acessos.filtrosTravados.fornecedor?.trim() === "" ? "text-[var(--negative)]" : "text-[var(--warning)]",
        )}
      >
        {motivo}
      </p>
    );

  return (
    <Casca>
      <CartaoDeFiltros>
        <FiltrosRentabilidade
          opcoes={dados}
          pedido={pedido}
          onMudar={(p) => setEditado({ pedido: p, travados: dados.acessos.filtrosTravados })}
          apurando={apurando}
          motivo={motivo}
          idMotivo={textoDoMotivo ? idMotivo : undefined}
          onApurar={aoApurar}
          onLimpar={() => setEditado(null)}
          refApurar={refApurar}
        />
      </CartaoDeFiltros>

      {apuracao.estado === "falhou" && apuracao.erro && (
        <Aviso>
          <strong className="font-semibold">Não foi possível apurar.</strong> {apuracao.erro}
          {exibido && " A grade abaixo é a da apuração anterior."}
        </Aviso>
      )}

      {exibido ? (
        // A espera, no desenho da DRE, flutua centralizada sobre a grade anterior esmaecida: a
        // grade continua montada (ordem, rolagem e gráfico de quem a usava voltam ao cancelar).
        // No celular a página rola e a área é alta: o cartão fica no topo dela, à vista. Com a grade em
        // tela cheia, `espera-da-apuracao` (globals.css) a põe por cima, com o Cancelar à mão.
        <div className="relative flex min-h-0 flex-1 flex-col max-md:flex-none">
          <AreaDoResultado
            resultado={exibido}
            calculadas={calculadas.data}
            onRelerCalculadas={() => void calculadas.refetch()}
            semCalculadas={calculadas.isError && !calculadas.data}
            opcoes={dados}
            apurando={apurando}
            carga={previa}
            onCancelar={apuracao.cancelar}
            ordem={ordem}
            onMudarOrdem={setOrdem}
            devolvido={devolvido}
            filtrosMudaram={filtrosMudaram}
            limiteDoGrafico={pedido.limiteGrafico}
            motivo={textoDoMotivo}
          />
          {apurando && !previa && (
            <div className="espera-da-apuracao pointer-events-none absolute inset-0 z-40 flex items-center-safe justify-center p-4 max-md:items-start max-md:pt-16">
              <AvisoDeApuracao segundos={apuracao.segundos} onCancelar={apuracao.cancelar} sobreAnterior carga={contagem} />
            </div>
          )}
        </div>
      ) : apurando ? (
        <AvisoDeApuracao segundos={apuracao.segundos} onCancelar={apuracao.cancelar} sobreAnterior={false} carga={contagem} />
      ) : (
        <Inicial motivo={textoDoMotivo} />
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

/** O cartão do cabeçalho de filtros — o mesmo com e sem as opções carregadas. */
function CartaoDeFiltros({ children }: { children: React.ReactNode }) {
  return (
    <div className="nao-imprime rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4 shadow-[var(--shadow-card)]">
      {children}
    </div>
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

/**
 * Antes da primeira apuração: a orientação fixa e, se algo impede apurar, o motivo — aqui, e
 * não no cabeçalho, porque é onde a vista está quando a tela abre (uma vez só: com resultado,
 * ele vai à barra do resultado).
 */
function Inicial({ motivo }: { motivo: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
      <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
        Escolha as filiais, o período e ao menos uma dimensão em Agrupar e filtrar, e clique em Apurar.
      </p>
      {motivo}
    </div>
  );
}

/**
 * O resultado, no desenho da seção da tabela da DRE: **uma barra em cima** e o corpo embaixo.
 *
 * - **A barra:** à esquerda o aviso quando os filtros já não são os que produziram o resultado, o do
 *   Exclusivo que não achou fornecedor, o da Venda sem CBS e IBS nos pedidos e o que impede apurar; à direita, discretos, o que a apuração devolveu (`fatosDoResultado`:
 *   %Despesas, estoque, linhas e duração), as **Colunas** (só na comparação de períodos), as **Colunas calculadas**, a
 *   **Tela cheia** (como a da DRE; `Esc` volta) e o Exportar (`BotaoExportar`). O que foi pedido não se repete aqui: está no cabeçalho de filtros.
 * - **O corpo** é a grade (tarefa 21), na altura que sobra, e abaixo o gráfico (tarefa 22).
 *   Enquanto apura ele fica esmaecido e `aria-busy` — e continua rolando e ordenando; a barra
 *   não, porque a legenda já descreve a apuração em curso.
 * - **Com as linhas chegando** (`carga`) o corpo são as primeiras delas, sem esmaecer, e o que depende de todas
 *   fica desligado, com o motivo no `title`: ordenar, o total, o gráfico, o Exportar, as Colunas e as
 *   Colunas calculadas.
 *
 * A região viva de cada aviso existe sempre (`role="status"`), e só o texto entra e sai: um elemento
 * vivo que nasce junto com o texto nem sempre é anunciado. Vazia, ela é `sr-only` (fora do
 * desenho, mas na árvore de acessibilidade), e não `hidden`: `display: none` a tiraria da árvore,
 * e o aviso voltaria a nascer junto com o texto.
 */
function AreaDoResultado({
  resultado,
  calculadas,
  onRelerCalculadas,
  semCalculadas,
  opcoes,
  apurando,
  carga,
  onCancelar,
  ordem,
  onMudarOrdem,
  devolvido,
  filtrosMudaram,
  limiteDoGrafico,
  motivo,
}: {
  resultado: ResultadoRentabilidade;
  calculadas: ColunasCalculadas | undefined;
  /** Ao abrir a janela: a pessoa pode ter mudado as colunas na 9815. */
  onRelerCalculadas: () => void;
  /** A leitura das colunas calculadas falhou: a grade sai sem elas. */
  semCalculadas: boolean;
  opcoes: OpcoesRentabilidade;
  apurando: boolean;
  /** As linhas chegando, quando o `resultado` é a prévia delas. */
  carga: Carga | null;
  onCancelar: () => void;
  ordem: Ordem | null;
  onMudarOrdem: (ordem: Ordem | null) => void;
  /** %Despesas, estoque, linhas e duração (`fatosDoResultado`); vazio enquanto apura. */
  devolvido: { rotulo: string; valor: string }[];
  filtrosMudaram: boolean;
  /** "Colunas no gráfico" de agora: o gráfico o segue sem nova apuração. */
  limiteDoGrafico: number;
  motivo: React.ReactNode;
}) {
  /** A grade em tela cheia, como a tabela da DRE (`.tabela-expandida`). */
  const [expandida, setExpandida] = useState(false);
  /** As métricas da comparação de períodos, lembradas por usuário. */
  const [escolha, mudarEscolha] = useColunasDoComparativo();
  const [janelaAberta, setJanelaAberta] = useState(false);
  const refCalculadas = useRef<HTMLButtonElement>(null);
  const edicao = useEdicaoDasCalculadas();
  // A mesma tabela enquanto nada muda: a página se redesenha a cada segundo da apuração, e a grade é
  // `memo`. Num período só ela não depende da escolha.
  const marcadas = resultado.comparacao ? escolha : null;
  const completo = useMemo(() => comColunasCalculadas(resultado, calculadas), [resultado, calculadas]);
  const tabela = useMemo(() => tabelaDaGrade(completo, marcadas), [completo, marcadas]);
  // As linhas que a grade, o gráfico e a planilha usam. Ordena só quando a ordem ou o resultado mudam, nunca na rolagem.
  const emExibicao = useMemo(() => linhasEmExibicao(tabela, ordem), [tabela, ordem]);

  const aoMudarColunas = (nova: Escolha) => {
    mudarEscolha(nova);
    // Saiu a coluna que dava a ordem: volta a inicial, e marcá-la de novo não traz a ordem de volta.
    const metrica = ordem?.chave.split("|")[0];
    const metricas = metricasDe(completo.colunas);
    if (metricas.some((c) => c.chave === metrica) && !metricasVisiveis(metricas, nova).includes(metrica ?? "")) {
      onMudarOrdem(null);
    }
  };

  // `Esc` sai da tela cheia — só sem modal aberto, como na DRE: o `<dialog>` fecha no `Esc`
  // por conta própria, e um `Esc` não deve fechar os dois de uma vez.
  useEffect(() => {
    if (!expandida) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      setExpandida(false);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [expandida]);

  // No celular a página é que rola: a seção toma a altura do conteúdo (`max-md:flex-none`).
  // Presa à altura que sobra, a grade (mínimo de 65svh) e o gráfico passavam da borda do cartão.
  return (
    <section
      aria-label="Resultado da apuração"
      className={cn(
        "area-do-resultado flex min-h-0 flex-1 flex-col max-md:flex-none rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-card)]",
        expandida && "tabela-expandida",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 border-b border-[var(--border)] px-4 py-3">
        {/* Com aviso, o texto tem largura para uma ou duas linhas: numa janela estreita quem desce são os botões. */}
        <div className="flex min-w-0 flex-1 flex-col gap-2 self-center has-[>:not(:empty)]:basis-[24em]">
          <p role="status" className="text-[length:var(--fs-apoio)] text-[var(--warning)] empty:sr-only">
            {filtrosMudaram && "Os filtros mudaram desde esta apuração. Apure de novo para atualizar."}
          </p>
          <p role="status" className="text-[length:var(--fs-apoio)] text-[var(--warning)] empty:sr-only">
            {!apurando && avisoDoExclusivo(resultado.filtroAplicado)}
          </p>
          <p role="status" className="text-[length:var(--fs-apoio)] text-[var(--warning)] empty:sr-only">
            {!apurando && avisoDosPedidosSemImposto(resultado)}
          </p>
          <p role="status" className="text-[length:var(--fs-apoio)] text-[var(--warning)] empty:sr-only">
            {semCalculadas
              ? "As suas colunas calculadas não carregaram, e a grade está sem elas. Recarregue a página para tentar de novo."
              : !apurando && avisoDeContagem(resultado, calculadas)}
          </p>
          {motivo}
        </div>

        {/* O que a apuração devolveu, ao lado da Tela cheia e do Exportar. */}
        <div className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-2">
          {devolvido.length > 0 && <FatosDaBarra titulo="O que a apuração devolveu" fatos={devolvido} discreto />}
          {resultado.comparacao && (
            <MenuDeColunas
              metricas={metricasDe(completo.colunas)}
              escolha={escolha}
              onMudar={aoMudarColunas}
              espera={carga && "Espere a carga terminar para escolher as colunas."}
            />
          )}
          {calculadas?.disponivel && (
            <BotaoDaBarra
              ref={refCalculadas}
              title="Criar colunas com contagens e contas suas"
              espera={carga && "Espere a carga terminar para criar ou mudar colunas."}
              onClick={() => {
                onRelerCalculadas();
                setJanelaAberta(true);
              }}
            >
              <IconeCalculadas />
              Colunas calculadas
            </BotaoDaBarra>
          )}
          <BotaoExpandir expandida={expandida} onAlternar={() => setExpandida((e) => !e)} oQue="a grade" />
          <BotaoExportar
            resultado={completo}
            contexto={{ opcoes, ordem, emExibicao, metricas: escolha }}
            apurando={apurando}
          />
        </div>
      </div>

      {carga && <BarraDaCarga carga={carga} onCancelar={onCancelar} />}

      <div
        aria-busy={apurando}
        className={cn(
          "flex min-h-0 flex-1 flex-col transition-opacity duration-[var(--dur-normal)] max-md:flex-none",
          apurando && !carga && "resultado-anterior",
        )}
      >
        <GradeVirtual tabela={tabela} emExibicao={emExibicao} ordem={ordem} aoMudarOrdem={onMudarOrdem} carregando={carga !== null} />
        <GraficoDeColunas resultado={resultado} emExibicao={emExibicao} limite={limiteDoGrafico} carregando={carga !== null} />
      </div>

      {calculadas?.disponivel && (
        <JanelaDeColunasCalculadas
          aberta={janelaAberta}
          dados={calculadas}
          resultado={resultado}
          veCusto={opcoes.acessos.veCusto}
          edicao={edicao}
          aoReusarCodigo={(chave) => {
            const nova = esquecerCalculada(escolha, chave);
            if (nova !== escolha) mudarEscolha(nova);
          }}
          onFechar={() => setJanelaAberta(false)}
          devolverFocoA={refCalculadas}
        />
      )}
    </section>
  );
}

/** O botão da barra do resultado, no desenho da Tela cheia. `espera` é o motivo de ele estar desligado. */
function BotaoDaBarra({ espera, title, onClick, ...props }: React.ComponentProps<"button"> & { espera: string | null }) {
  return (
    <button
      type="button"
      {...props}
      title={espera ?? title}
      onClick={espera ? undefined : onClick}
      aria-disabled={espera !== null}
      className={cn(
        "flex shrink-0 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5",
        "text-[length:var(--fs-apoio)] font-medium",
        espera
          ? "cursor-not-allowed text-[var(--text-muted)]"
          : "cursor-pointer text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
      )}
    />
  );
}

/** Uma coluna e os sinais de mais e igual ao lado, em traço. */
function IconeCalculadas() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0"
    >
      <rect x="3" y="4" width="7" height="16" rx="2" />
      <path d="M17.5 5v6M14.5 8h6M14.5 15.5h6M14.5 19h6" />
    </svg>
  );
}

/**
 * Resolve depois de o navegador pintar o que está pendente. O temporizador cobre a aba em segundo
 * plano, onde o `requestAnimationFrame` não roda.
 */
function proximaPintura(): Promise<void> {
  return new Promise((resolver) => {
    requestAnimationFrame(() => setTimeout(resolver, 0));
    setTimeout(resolver, 100);
  });
}

/**
 * O Exportar da barra, no desenho do da DRE, mas direto: aqui só há o Excel (a grade virtual não
 * se imprime), e um menu de um item só seria um clique a mais. Exporta o que está na tela — o
 * resultado exibido, na ordem da grade —, por isso fica desabilitado enquanto apura (a grade é a
 * anterior) e sem linhas. A falha ao gerar fica escrita ao lado, como na DRE.
 *
 * `aria-disabled`, e não `disabled`, como no Limpar: ele se desabilita logo após o clique, e um
 * botão `disabled` jogaria o foco para o `<body>`. Assim o foco fica, e o `title` diz o porquê.
 */
function BotaoExportar({
  resultado,
  contexto,
  apurando,
}: {
  resultado: ResultadoRentabilidade;
  contexto: ContextoDaExportacao;
  apurando: boolean;
}) {
  const [gerando, setGerando] = useState(false);
  /** A mesma marca, lida na hora: dois cliques antes do redesenho ainda veriam `gerando` falso. */
  const emCurso = useRef(false);
  /** A falha, presa ao resultado em que aconteceu: com outro resultado ela não vale mais. */
  const [falha, setFalha] = useState<{ de: ResultadoRentabilidade; mensagem: string } | null>(null);
  const semLinhas = resultado.linhas.total === 0;
  const desabilitado = apurando || gerando || semLinhas;

  const exportar = async () => {
    if (emCurso.current) return;
    emCurso.current = true;
    setGerando(true);
    setFalha(null);
    try {
      // O "Gerando…" tem de ser pintado antes: ordenar e montar a planilha ocupam a linha
      // principal, e da segunda vez em diante não há `import()` no meio para ceder a vez.
      await proximaPintura();
      await exportarRentabilidade(resultado, contexto);
    } catch (e) {
      setFalha({ de: resultado, mensagem: e instanceof Error ? e.message : "erro desconhecido" });
    } finally {
      emCurso.current = false;
      setGerando(false);
    }
  };

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        onClick={desabilitado ? undefined : () => void exportar()}
        aria-disabled={desabilitado}
        aria-busy={gerando}
        title={
          apurando
            ? "Espere a apuração terminar para exportar."
            : semLinhas
              ? "Não há linhas para exportar."
              : "Baixar em Excel (.xlsx) o que está na tela, na ordem da grade"
        }
        className={cn(
          "flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5",
          "text-[length:var(--fs-apoio)] font-medium",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
          desabilitado
            ? "cursor-not-allowed text-[var(--text-muted)]"
            : "cursor-pointer text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
        )}
      >
        <IconeExportar />
        {gerando ? "Gerando…" : "Exportar"}
      </button>
      {falha?.de === resultado && (
        <p role="alert" className="text-[length:var(--fs-apoio)] text-[var(--negative)]">
          Não foi possível exportar: {falha.mensagem}
        </p>
      )}
    </div>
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
