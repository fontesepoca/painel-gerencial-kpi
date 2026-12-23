"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ModalMoverLinha, type MovimentoPendente } from "./ModalMoverLinha";
import { ModalDetalhe } from "./ModalDetalhe";
import {
  ModalConfirmarDetalhe,
  type DetalhePendente,
} from "./ModalConfirmarDetalhe";
import { paraApi, useDetalhe } from "@/hooks/useDreGerencial";
import { useOcultarBaixas } from "@/hooks/useOcultarBaixas";
import { composicaoDaLinha } from "@/lib/composicaoDoTotal";
import {
  caminhosNoZip,
  exportarLinhas,
  nomeDoZipDaLinha,
  nomeDoZipDaSelecao,
  nomesDosArquivos,
  type LinhaParaExportarNoLote,
} from "@/lib/exportarDetalhesDaLinha";
import { MenuDaLinha } from "./MenuDaLinha";
import { useExportarDetalhe } from "@/hooks/useExportarDetalhe";
import { paraBr } from "@/lib/periodos";
import {
  abreBloco,
  mostraVariacao,
  recorteLongo,
  rotuloDaVariacao,
  rotulosDistintos,
  variacao,
} from "@/lib/modosDePeriodo";
import { useOrdemSalva } from "@/hooks/useOrdemSalva";
import { useSessao } from "@/hooks/useSessao";
import { passoDeRolagem } from "@/lib/rolagemAutomatica";
import { filtrarLinhas } from "@/lib/filtrarLinhas";
import { guardar } from "@/lib/detalheAberto";
import { somaDosAh } from "@/lib/ahDoTotal";
import { cn } from "@/lib/cn";
import { descreverVariacao, lerVariacao } from "@/lib/leituraDaVariacao";
import { formatarPercentual, formatarValor } from "@/lib/formato";
import {
  aplicarOrdem,
  fixarLogoAbaixo,
  descreverPosicao,
  mover,
  ordemPersonalizada,
} from "@/lib/ordemLinhas";
import {
  ancoraDoEncaixe,
  contasDeslocadas,
  ehAcumulador,
  informativasQueSomam,
  mesmosValores,
  recalcular,
} from "@/lib/recalculoDoDre";
import { codigoDaLinha } from "@/lib/codigoDaLinha";
import { rotulosDoDinheiro, type RotulosDoDinheiro } from "@/lib/rotulosDoDinheiro";
import { colunasDoDinheiro, partesDaCelula, rotuloDoTotal } from "@/lib/confirmados";
import type { SituacaoDoDetalhe } from "@/lib/colunaDoTotal";
import {
  comPercentuaisRp,
  sentidoDaLinha,
} from "@/lib/percentuaisComProvisionado";
import type {
  FiltroApuracao,
  LinhaDre,
  ModoPeriodo,
  PeriodoDre,
} from "@/types/dre-gerencial";

/**
 * Tamanhos, espaçamento e contraste vêm de tokens definidos em `globals.css`.
 * O modo de leitura ampliada troca os tokens; nenhum componente sabe em que
 * modo está. Ver o bloco MODO DE LEITURA AMPLIADA lá.
 */
const CELULA = "px-[var(--celula-x)] py-[var(--celula-y)]";

/**
 * Um detalhamento pronto para ser disparado.
 *
 * Existe porque o pedido pode ficar esperando: quando o recorte é longo, ele é montado no
 * duplo clique e só sai depois da confirmação. Guardar o pedido inteiro, e não os
 * ingredientes, garante que o que foi confirmado é exatamente o que roda.
 */
interface PedidoDetalhe {
  tipo: NonNullable<LinhaDre["detalhe"]>;
  titulo: string;
  periodo: { dataInicio: string; dataFim: string };
  linha: { descricao: string; valor: number };
  /** Os títulos EM ABERTO da célula de Provisionado, em vez dos pagos. */
  provisionado?: boolean;
  /** A célula de Total (R + P): os pagos e os em aberto juntos (16/10/2026). */
  realizadoEProvisionado?: boolean;
  /** Só os pagos (Vl. Realizado) ou só os confirmados (Vl. Confirmado) — 24/11/2026. */
  parte?: "pagos" | "confirmados";
}

/** Dias de um recorte, inclusive as duas pontas. */
function diasDoRecorte(periodo: {
  dataInicio: string;
  dataFim: string;
}): number {
  const a = Date.parse(`${periodo.dataInicio}T00:00:00`);
  const b = Date.parse(`${periodo.dataFim}T00:00:00`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000) + 1;
}

/**
 * **Arrastar move uma linha, sempre.**
 *
 * Até 09/09/2026 um totalizador levava consigo o bloco que ele encabeça, com um
 * interruptor na barra para desligar isso. Removido por decisão do Gabriel: mover o bloco
 * inteiro num gesto muda a leitura de várias linhas de uma vez, e num relatório onde a
 * posição sugere o que compõe o quê, é efeito grande demais para um arraste.
 */

export function TabelaDre({
  periodos,
  linhas,
  mostrarZeradas,
  mostrarInformativos = true,
  mostrarSelecao = false,
  mostrarPunho = true,
  mostrarCodigos = false,
  mostrarAv,
  mostrarAh: mostrarAhPedido,
  mostrarProvisionado = false,
  mostrarConfirmados = false,
  mostrarTotal = true,
  soTotal = false,
  faixa,
  soPapel = false,
  avisoNoPapel = true,
  filtroDeLinhas,
  onLimparFiltro,
  filtro,
  modo,
  filiaisApuradas,
  comFornecedor,
}: {
  periodos: PeriodoDre[];
  linhas: LinhaDre[];
  mostrarZeradas: boolean;
  /** As linhas informativas (`naoSoma`) aparecem. Desligável desde 29/10/2026. */
  mostrarInformativos?: boolean;
  /**
   * Os checkboxes de seleção das linhas, para exportar o detalhamento de várias num zip só
   * — "Selecionar linhas" no menu Exibição, desligado por padrão (06/11/2026).
   */
  mostrarSelecao?: boolean;
  /**
   * O punho ⠿ de mover linhas e a dica de como arrastar — "Mover linhas" no menu Exibição,
   * ligado por padrão (06/11/2026). Desligado, a coluna da descrição fica só com o nome.
   */
  mostrarPunho?: boolean;
  /**
   * O código de cada linha à esquerda da descrição — "Códigos" no menu Exibição, desligado
   * por padrão (10/11/2026). Calculada mostra o traço (`codigoDaLinha`).
   */
  mostrarCodigos?: boolean;
  /** A coluna `AV %` aparece. Decidido na barra de controles, ligado por padrão. */
  mostrarAv: boolean;
  /**
   * A coluna `AH %` aparece — <b>quando existe</b>. Com uma coluna só não há anterior
   * para comparar, e a tabela ignora este pedido: quem o desabilita na barra é a página.
   */
  mostrarAh: boolean;
  /**
   * As colunas Provisionado e Total (competência, 14/10/2026), nos meses com título em
   * aberto. A página só liga quando existe algum — ver `temProvisionado` lá.
   */
  mostrarProvisionado?: boolean;
  /**
   * O Vl. Realizado dividido em Vl. Realizado (só o pago) e Vl. Confirmado — checkbox
   * "Confirmados", desmarcado por padrão (24/11/2026). Só nos meses com confirmado.
   */
  mostrarConfirmados?: boolean;
  /** O bloco do período no fim da tabela (Total ou variação). Desligável desde 15/10/2026. */
  mostrarTotal?: boolean;
  /**
   * Só o bloco do período, sem os meses (15/10/2026). A página só liga com mais de dois
   * meses e quando o bloco é um total — ver `podeSoTotal` lá.
   */
  soTotal?: boolean;
  /**
   * Só os meses `[inicio, fim)` — uma FAIXA da impressão dividida (23/10/2026). Com mais de três
   * meses o papel sai em faixas de três, uma tabela por faixa; ver `ImpressaoEmFaixas` na
   * página. Ausente: todos os meses.
   */
  faixa?: { inicio: number; fim: number };
  /**
   * A tabela existe só para o papel: sem barra de reordenar, sem modais, sem menu, e as linhas
   * sem `data-chave` — o Excel lê a ordem do DOM por esse atributo, e linhas repetidas das
   * faixas entrariam em dobro no arquivo.
   */
  soPapel?: boolean;
  /** O aviso de totais reordenados no papel. Nas faixas, só a primeira o leva. */
  avisoNoPapel?: boolean;
  /**
   * A apuração foi filtrada por fornecedor.
   *
   * Vem de quem apurou, e não do formulário: mexer no filtro depois de apurar não pode
   * mudar a leitura do que já está na tela. Muda UMA célula — a do %AV das RECEITAS
   * LIQUIDAS, que deixa de marcar 100,000 e passa a contar a participação do fornecedor
   * na receita da filial. Ver `BarraAv`.
   */
  comFornecedor: boolean;
  /**
   * Texto do filtro de linhas. Vazio é o estado normal, e **não** um filtro que casa com
   * nada — ver `filtrarLinhas`.
   */
  filtroDeLinhas: string;
  /** Devolve a tabela inteira a partir da tela vazia, sem passar pelo campo. */
  onLimparFiltro: () => void;
  /** Filiais, período, regime e dimensão da apuração — o detalhamento repete todos. */
  filtro: FiltroApuracao;
  /** O modo que formou as colunas. Decide o bloco final: total ou variação. */
  modo: ModoPeriodo;
  /**
   * As filiais apuradas por extenso, para a página dedicada imprimir. Chega pronta de
   * quem apurou — ver `descreverFiliais`.
   */
  filiaisApuradas: string;
}) {
  // A base da sessão entra na chave da ordem salva. Sem sessão ainda, `""` — e o hook, sem
  // base, não lê nem grava: melhor a ordem do cadastro por um instante que a de outra base.
  const { data: usuario } = useSessao();
  const { ordem, arrastadas, salvar, limpar } = useOrdemSalva(
    usuario?.base.id ?? "",
    filtro.analise,
  );

  // `linhas` é sempre a ordem do cadastro, como veio da API — é a referência contra a
  // qual tudo aqui é medido. `ordenadas` é o que a pessoa vê, **com os totais refeitos
  // pela posição**: desde 15/09/2026 arrastar uma conta a tira de um total e a põe em
  // outro. Ver `lib/recalculoDoDre.ts`.
  const ordenadas = useMemo(
    () => recalcular(aplicarOrdem(linhas, ordem), linhas, arrastadas),
    [linhas, ordem, arrastadas],
  );

  /** A ordem atual mudou algum número em relação ao que a API entregou? */
  const totaisPersonalizados = useMemo(
    () => !mesmosValores(linhas, ordenadas),
    [linhas, ordenadas],
  );

  /** Índice, na lista completa, da linha sendo arrastada. */
  const [arrasto, setArrasto] = useState<number | null>(null);
  const [alvo, setAlvo] = useState<number | null>(null);

  const rolagem = useRef<HTMLDivElement>(null);
  /** Última posição vertical do ponteiro durante o arraste, em coordenadas da janela. */
  const ponteiroY = useRef<number | null>(null);
  const [pendente, setPendente] = useState<
    (MovimentoPendente & { nova: LinhaDre[]; arrastadas: Set<string> }) | null
  >(null);
  /**
   * Falha ao guardar o detalhamento para a outra aba. Raro, mas silêncio seria pior: a
   * pessoa clicaria de novo achando que não pegou o clique.
   */
  const [avisoDaAba, setAvisoDaAba] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState("");

  const { exportar, exportando, erro: erroExcel } = useExportarDetalhe();

  const consultaDetalhe = useDetalhe();

  /**
   * O BOTÃO DIREITO NA DESCRIÇÃO (16/10/2026): um menu de ações da linha, no ponto do
   * clique. A primeira ação é exportar o detalhamento de TODAS as colunas de uma vez — um
   * Excel por mês, num `.zip` (`lib/exportarDetalhesDaLinha.ts`).
   */
  const [menuDaLinha, setMenuDaLinha] = useState<{
    x: number;
    y: number;
    linha: LinhaDre;
  } | null>(null);
  const fecharMenuDaLinha = useCallback(() => setMenuDaLinha(null), []);
  const [ocultarBaixas] = useOcultarBaixas();

  /**
   * A exportação em andamento, e o erro dela. Num aviso próprio e não no menu: o menu fecha
   * ao escolher, e uma exportação de doze meses leva minutos — o andamento precisa continuar
   * à vista enquanto a pessoa segue usando a tela.
   */
  const [exportacao, setExportacao] = useState<{
    conta: string;
    feitos: number;
    total: number;
    /** O que está acontecendo agora: "Consultando o banco…" ou "COMBUSTÍVEL · Março/2025". */
    agora: string | null;
    erro: string | null;
    /** Terminou, mas com arquivos faltando — o LEIA está no zip. */
    aviso: string | null;
    /** Enquanto roda: cancela o pedido, o que derruba a consulta no Oracle. */
    cancelar: (() => void) | null;
  } | null>(null);

  /**
   * O QUE SAI DE UMA LINHA na exportação — a mesma regra para o botão direito e para as
   * linhas selecionadas. A CONTA leva o destino do detalhamento, consultado em LOTE com as
   * outras contas (06/11/2026). O TOTALIZADOR leva a COMPOSIÇÃO (06/11/2026, pedido do
   * Gabriel): as linhas que formam o total e o valor de cada uma, como o duplo clique nele
   * mostra — sem consulta. `null` só para a linha que não tem nenhum dos dois.
   */
  const paraExportar = useCallback(
    (linha: LinhaDre): LinhaParaExportarNoLote | null => {
      const descricao = linha.descricao.trim();
      const colunas = periodos.map((p) => ({
        rotulo: p.rotulo,
        dataInicio: p.dataInicio,
        dataFim: p.dataFim,
        valor: linha.valores.find((v) => v.mesAno === p.mesAno)?.valor,
        mesAno: p.mesAno,
      }));
      const destino = linha.detalhe;
      if (destino) {
        return {
          descricao,
          colunas,
          destino: {
            tipo: destino.tipo,
            bloco: destino.bloco,
            chave: destino.chave,
            sobra: destino.sobra ?? null,
          },
        };
      }
      if ((linha.composicao ?? []).length > 0) {
        return {
          descricao,
          colunas,
          composicao: (coluna: { mesAno?: string }) =>
            composicaoDaLinha(linha, ordenadas, coluna.mesAno ?? null),
        };
      }
      return null;
    },
    [periodos, ordenadas],
  );

  /**
   * Roda uma exportação e mantém o aviso flutuante em dia — a mesma para o botão direito e
   * para as linhas selecionadas. Ver `exportarLinhas`.
   */
  const rodarExportacao = useCallback(
    async (
      linhas: LinhaParaExportarNoLote[],
      caminhos: string[][],
      nomeDoZip: string,
      conta: string,
    ) => {
      const controle = new AbortController();
      const total = linhas.reduce((soma, l) => soma + l.colunas.length, 0);
      setExportacao({
        conta,
        feitos: 0,
        total,
        agora: null,
        erro: null,
        aviso: null,
        cancelar: () => controle.abort(),
      });
      const { filiais, regime, analise, fornecedores } = paraApi(filtro);
      try {
        const { faltando } = await exportarLinhas({
          linhas,
          caminhos,
          nomeDoZip,
          filtro: {
            filiais,
            regime,
            analise,
            ...(fornecedores ? { fornecedores } : {}),
          },
          ocultarBaixas,
          baseDaSessao: usuario?.base.id,
          signal: controle.signal,
          onProgresso: ({ feitos, total: tot, agora }) =>
            setExportacao((e) => (e ? { ...e, feitos, total: tot, agora } : e)),
        });
        setExportacao(
          faltando > 0
            ? {
                conta,
                feitos: total,
                total,
                agora: null,
                erro: null,
                cancelar: null,
                aviso: `Exportado com ${faltando} ${faltando === 1 ? "arquivo faltando" : "arquivos faltando"} — veja o LEIA no zip.`,
              }
            : null,
        );
      } catch (e) {
        if (controle.signal.aborted) {
          setExportacao(null);
          return;
        }
        setExportacao((atual) => ({
          conta,
          feitos: atual?.feitos ?? 0,
          total,
          agora: null,
          aviso: null,
          cancelar: null,
          erro: `Não foi possível exportar: ${e instanceof Error ? e.message : "erro desconhecido"}`,
        }));
      }
    },
    [filtro, ocultarBaixas, usuario],
  );

  const exportarTudo = useCallback(
    async (linha: LinhaDre) => {
      const fonte = paraExportar(linha);
      if (!fonte) return;
      await rodarExportacao(
        [fonte],
        [nomesDosArquivos(fonte.descricao, fonte.colunas)],
        nomeDoZipDaLinha(fonte.descricao, fonte.colunas),
        fonte.descricao,
      );
    },
    [paraExportar, rodarExportacao],
  );

  /**
   * "Exportar detalhamento" das LINHAS SELECIONADAS (06/11/2026, pedido do Gabriel): o mesmo
   * de `exportarTudo`, para cada linha marcada, na ordem da tela, num zip só com a empresa, a
   * filial e o período no nome. Ver `exportarLinhas`.
   */
  const exportarSelecionadas = useCallback(
    async (escolhidas: readonly LinhaDre[]) => {
      const linhasParaExportar = escolhidas.flatMap((linha) => {
        const fonte = paraExportar(linha);
        return fonte ? [fonte] : [];
      });
      if (linhasParaExportar.length === 0) return;

      const rotulo =
        linhasParaExportar.length === 1
          ? linhasParaExportar[0]!.descricao
          : `${linhasParaExportar.length} linhas`;
      await rodarExportacao(
        linhasParaExportar,
        caminhosNoZip(linhasParaExportar),
        nomeDoZipDaSelecao({
          empresa: usuario?.base.rotulo ?? "DRE Gerencial",
          filiais: filtro.filiais,
          dataInicio: filtro.dataInicio,
          dataFim: filtro.dataFim,
        }),
        rotulo,
      );
    },
    [filtro, usuario, paraExportar, rodarExportacao],
  );
  const [detalhe, setDetalhe] = useState<{
    titulo: string;
    periodo: { dataInicio: string; dataFim: string };
    /** A célula clicada, para o resumo do cálculo conferir contra ela. */
    linha: { descricao: string; valor: number };
  } | null>(null);

  /**
   * O nível anterior do detalhamento, quando se desceu um — hoje só de um motivo de
   * devolução para as notas dele.
   *
   * **Guarda o pedido inteiro, e não só um rótulo.** Voltar refaz a consulta do nível de
   * cima com exatamente os mesmos argumentos que a trouxeram; reconstruí-los na hora do
   * clique é onde moram os enganos, porque o filtro da tela pode ter mudado no caminho.
   *
   * É um nível só, e não uma pilha, porque só existe um lugar para descer. Uma pilha
   * genérica aqui seria estrutura para um caso que não existe.
   */
  const [nivelAnterior, setNivelAnterior] = useState<{
    pedido: PedidoDetalhe;
    rotulo: string;
  } | null>(null);

  /**
   * Um detalhamento à espera de confirmação, quando o recorte é longo. Guarda o pedido
   * pronto: o que a confirmação faz é deixá-lo seguir, sem recalcular nada.
   */
  const [detalhePendente, setDetalhePendente] = useState<{
    pedido: PedidoDetalhe;
    aviso: DetalhePendente;
  } | null>(null);

  /** Composição de um totalizador. Vive fora do `detalhe` porque não passa pela API. */
  const [composicao, setComposicao] = useState<{
    titulo: string;
    total: number;
    parcelas: { rotulo: string; valor: number; semMovimento: boolean }[];
  } | null>(null);

  /**
   * As contas que somam num total diferente do que o cadastro lhes deu.
   *
   * O selo `FORA DO BLOCO` chegou a sair em 15/09/2026, junto com o mundo em que arrastar era
   * só leitura — lá ele marcava o *descompasso* entre a tela e a conta, e esse descompasso
   * deixou de existir. Voltou no mesmo dia, a pedido do Gabriel, dizendo outra coisa: que
   * **aquele lugar não é o do cadastro**. Sem ele, uma tabela reordenada e uma da apuração são
   * indistinguíveis linha a linha, e só o aviso no alto separa as duas — o que não sobrevive a
   * um print recortado nem a alguém que entra na tela no meio da conversa.
   */
  const deslocadas = useMemo(() => {
    // A informativa levada de carona por um totalizador está fora do lugar e NÃO soma —
    // só a arrastada à mão soma (10/11/2026, branch de teste). O selo diz "somando num bloco
    // que não é o do cadastro"; nela, ele mentiria.
    const somam = informativasQueSomam(ordenadas, linhas, arrastadas);
    const fora = contasDeslocadas(ordenadas, linhas);
    for (const l of ordenadas)
      if (l.naoSoma && !somam.has(l.chaveOrdem)) fora.delete(l.chaveOrdem);
    return fora;
  }, [ordenadas, linhas, arrastadas]);

  // Esconde a linha ZERADA em todas as colunas, tenha lançamento ou não — `semMovimento` vem
  // assim da API desde 11/11/2026 (divergência 22; a 9815 escondia só a conta sem lançamento).
  //
  // Uma linha só com título EM ABERTO fecha em zero no pago, e aparece só
  // com o Provisionado ligado — é ele que explica por que ela está ali. Desligado, a tela é
  // a de antes (D9 da spec de 14/10/2026).
  //
  // OS INFORMATIVOS SOMEM JUNTO (29/10/2026, pedido do Gabriel): "Informativos" desligado no
  // menu Exibição esconde toda linha que não soma (`naoSoma`, o selo INFO). Nenhum total muda
  // — elas não entram em totalizador nenhum —, e o Excel e o papel seguem a tela, porque
  // leem as linhas daqui.
  const comMovimento = useMemo(
    () =>
      ordenadas.filter(
        (l) =>
          (mostrarInformativos || !l.naoSoma) &&
          (mostrarZeradas ||
            !l.semMovimento ||
            (mostrarProvisionado && l.comAberto === true)),
      ),
    [ordenadas, mostrarZeradas, mostrarProvisionado, mostrarInformativos],
  );

  /**
   * O filtro de texto vem DEPOIS do de zeradas, e a ordem tem consequência: filtrar por
   * `pneus` com `Mostrar zeradas` desmarcado não traz a conta de pneus que não teve
   * movimento no período. É o comportamento certo — os dois controles respondem à mesma
   * pergunta, "o que aparece", e o segundo não deveria desfazer o primeiro.
   */
  const visiveis = useMemo(
    () => filtrarLinhas(comMovimento, filtroDeLinhas),
    [comMovimento, filtroDeLinhas],
  );

  const filtrando = filtroDeLinhas.trim() !== "";

  /**
   * AS LINHAS SELECIONADAS (06/11/2026, pedido do Gabriel), para exportar o detalhamento de
   * todas num zip só. Pela `chaveOrdem`, que é a mesma nas duas versões do DRE (com e sem
   * as baixas estornadas): trocar o checkbox das baixas não desfaz a seleção.
   *
   * **Presa à apuração.** A seleção guarda a assinatura das colunas e do filtro em que foi
   * feita; numa apuração nova a assinatura muda e ela vale como vazia — sem efeito para
   * limpar, e sem marcar por engano uma conta de outro período.
   */
  const assinaturaDaApuracao = `${periodos.map((p) => p.mesAno).join(",")}|${filtro.filiais.join(",")}|${filtro.regime}|${filtro.analise}`;
  const [selecao, setSelecao] = useState<{
    assinatura: string;
    chaves: Set<string>;
  }>({
    assinatura: "",
    chaves: new Set(),
  });
  const selecionadas = useMemo(
    () =>
      selecao.assinatura === assinaturaDaApuracao
        ? selecao.chaves
        : new Set<string>(),
    [selecao, assinaturaDaApuracao],
  );
  // Tem o que exportar a linha com detalhamento (a conta) ou com composição (o totalizador,
  // desde 06/11/2026) — a mesma condição do botão direito, `paraExportar`.
  const selecionaveis = useMemo(() => visiveis.filter(exportavel), [visiveis]);
  const marcadasNaTela = selecionaveis.filter((l) =>
    selecionadas.has(l.chaveOrdem),
  );

  const alternarSelecao = useCallback(
    (chave: string) =>
      setSelecao((atual) => {
        const chaves = new Set(
          atual.assinatura === assinaturaDaApuracao ? atual.chaves : [],
        );
        if (chaves.has(chave)) chaves.delete(chave);
        else chaves.add(chave);
        return { assinatura: assinaturaDaApuracao, chaves };
      }),
    [assinaturaDaApuracao],
  );
  // "Selecionar todas" marca as que estão À VISTA: com o filtro de linhas digitado, são as
  // que sobraram — a pessoa seleciona o que está vendo.
  const selecionarTodas = useCallback(
    (marcar: boolean) =>
      setSelecao({
        assinatura: assinaturaDaApuracao,
        chaves: marcar
          ? new Set(selecionaveis.map((l) => l.chaveOrdem))
          : new Set(),
      }),
    [assinaturaDaApuracao, selecionaveis],
  );

  const indiceCompleto = useCallback(
    (chaveOrdem: string) =>
      ordenadas.findIndex((l) => l.chaveOrdem === chaveOrdem),
    [ordenadas],
  );

  /**
   * Aplica um movimento — ou segura no modal, se ele mudar algum total.
   *
   * **Movimento que não muda número nenhum passa direto.** Reordenar duas despesas dentro
   * do mesmo bloco é rearranjo de leitura, e perguntar sobre isso é o caminho mais curto
   * para a pessoa aprender a confirmar sem ler. Antes de 15/09/2026 o modal abria em quase
   * todo movimento, inclusive nos que não mudavam nada.
   */
  const aplicar = useCallback(
    (indice: number, destino: number) => {
      const linha = ordenadas[indice];
      // TODA LINHA SE MOVE desde 10/11/2026 (branch de teste), as calculadas inclusive — ver
      // `ehAcumulador`. Um totalizador movido passa a somar o que ficar acima dele.
      // A exceção é a linha PRESA a outra (22/12/2026): ela acompanha a de cima.
      if (!linha || linha.logoAbaixoDe) return;

      // A linha presa volta para baixo da dela ANTES de comparar: sem isto, soltar uma conta
      // entre as duas anunciaria um movimento que a tela não mostra.
      const nova = fixarLogoAbaixo(linhas, mover(ordenadas, indice, destino));
      if (!ordemPersonalizada(ordenadas, nova)) return;

      // Quem a pessoa arrastou à mão, esta linha incluída. Ordem salva antes de a lista existir
      // começa pelas informativas que já somavam, para nenhuma parar de somar no próximo arraste.
      const novasArrastadas = new Set([
        ...(arrastadas ?? informativasQueSomam(ordenadas, linhas)),
        linha.chaveOrdem,
      ]);

      // A PARTIR DAS LINHAS DA APURAÇÃO, e não de `nova` (16/10/2026). `nova` sai de
      // `ordenadas`, que JÁ TRAZ o recálculo da ordem atual; recalcular por cima aplicava os
      // deslocamentos duas vezes, e com a ordem já personalizada o aviso prometia mudanças que
      // não aconteciam (o Sub-Total "passando de 21,29 mi para 19,92 mi" quando ficava igual).
      // A tela não tinha o defeito: ela sempre refaz de `linhas`, como aqui.
      const refeita = recalcular(
        aplicarOrdem(
          linhas,
          nova.map((l) => l.chaveOrdem),
        ),
        linhas,
        novasArrastadas,
      );
      const nomeCurto = linha.descricao.trim();
      const novoIndice = nova.findIndex(
        (l) => l.chaveOrdem === linha.chaveOrdem,
      );

      // Quais totalizadores mudam de valor, comparado com o que está na tela agora.
      const totais = refeita
        .filter((l) => l.calculada && l.papel)
        .map((l) => ({
          rotulo: l.descricao.trim(),
          antes:
            ordenadas.find((o) => o.chaveOrdem === l.chaveOrdem)?.total.valor ??
            0,
          depois: l.total.valor,
        }))
        .filter((t) => Math.abs(t.depois - t.antes) > 0.005);

      // Sem âncora acumuladora abaixo, a conta para de entrar em qualquer total. Depois de
      // 15/09/2026 isso só acontece abaixo do LUCRO LIQUIDO: dentro do cabeçalho a conta
      // atravessa ST, PIS e COFINS e cai nas RECEITAS LIQUIDAS.
      // Um ACUMULADOR movido não "soma em" ninguém: ele é quem soma. O que muda com ele está
      // na lista de totais do modal.
      const acumulador = ehAcumulador(linha);
      const ancora = acumulador ? null : ancoraDoEncaixe(nova, novoIndice);
      const saiDaConta = !acumulador && !linha.naoSoma && ancora === null;
      // A informativa só soma quando sai do encaixe do cadastro (10/11/2026, branch de teste —
      // `informativasQueSomam`). Devolvida ao lugar, ou trocada de vizinho, o modal não promete
      // total nenhum a ela, como o selo da própria linha diz.
      const informativaSomando =
        linha.naoSoma &&
        informativasQueSomam(nova, linhas, novasArrastadas).has(
          linha.chaveOrdem,
        );
      const somaEm =
        ancora === null || (linha.naoSoma && !informativaSomando)
          ? null
          : (nova[ancora]?.descricao.trim() ?? null);

      if (totais.length === 0 && !saiDaConta) {
        salvar(
          nova.map((l) => l.chaveOrdem),
          novasArrastadas,
        );
        setAnuncio(`${nomeCurto} movida para a posição ${novoIndice + 1}.`);
        return;
      }

      setPendente({
        nova,
        arrastadas: novasArrastadas,
        conta: nomeCurto,
        deOnde: descreverPosicao(ordenadas, indice),
        paraOnde: descreverPosicao(nova, novoIndice),
        somaEm,
        totais,
        saiDaConta,
      });
    },
    [linhas, ordenadas, arrastadas, salvar],
  );

  /**
   * `Alt+↑` e `Alt+↓`: o mesmo movimento sem arrastar.
   *
   * Não é enfeite de acessibilidade. Arrastar é justamente o gesto que quem tem tremor
   * ou pouca mobilidade não consegue executar — e esta tela abre em leitura ampliada
   * porque é usada por quem costuma ter essa dificuldade.
   *
   * Anda uma linha **visível** por vez: com as zeradas escondidas, pular para um índice
   * da lista completa pareceria que a linha não se mexeu. A linha presa a outra também é
   * pulada: parar entre as duas seria desfeito, e a tecla pareceria travada.
   */
  const moverPorTeclado = useCallback(
    (indice: number, direcao: -1 | 1) => {
      const fora = visiveis
        .filter((v) => !v.logoAbaixoDe)
        .map((v) => indiceCompleto(v.chaveOrdem))
        .filter((i) => i !== indice);

      if (direcao === -1) {
        const acima = fora.filter((i) => i < indice).at(-1);
        if (acima === undefined) return;
        aplicar(indice, acima);
      } else {
        const abaixo = fora.find((i) => i > indice);
        if (abaixo === undefined) return;
        aplicar(indice, abaixo + 1);
      }
    },
    [visiveis, indiceCompleto, aplicar],
  );

  /**
   * Rola sozinho quando o arraste chega perto da borda da tabela.
   *
   * Sem isto, levar a primeira linha para o fim de uma tabela de 140 linhas é
   * impossível sem soltar no meio do caminho, rolar, e pegar de novo.
   *
   * **Por que um laço de animação e não o próprio `dragover`.** O `dragover` só
   * dispara quando o ponteiro se move. Segurar a linha parada na beirada — que é
   * exatamente o gesto que a pessoa faz para esperar a tabela rolar — não gera
   * evento nenhum, e a rolagem morreria depois de um solavanco. O laço lê a última
   * posição conhecida e continua rolando enquanto o botão estiver pressionado.
   *
   * A velocidade é por SEGUNDO, multiplicada pelo tempo real do quadro, e não por
   * quadro: num monitor de 144 Hz a rolagem por quadro andaria ao dobro da
   * velocidade de um de 72 Hz.
   */
  useEffect(() => {
    const cx = rolagem.current;
    if (!arrasto || !cx) return;

    let quadro = 0;
    let anterior = performance.now();

    const passo = (agora: number) => {
      // Teto no delta: se a aba ficou em segundo plano, o primeiro quadro de volta
      // traria segundos de uma vez e a tabela saltaria para o fim.
      const dt = Math.min(agora - anterior, 50) / 1000;
      anterior = agora;

      const r = cx.getBoundingClientRect();
      cx.scrollTop += passoDeRolagem(
        ponteiroY.current,
        { topo: r.top, base: r.bottom },
        dt,
      );

      quadro = requestAnimationFrame(passo);
    };

    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [arrasto]);

  const confirmar = useCallback(() => {
    if (!pendente) return;
    salvar(
      pendente.nova.map((l) => l.chaveOrdem),
      pendente.arrastadas,
    );
    setAnuncio(
      pendente.totais.length === 0
        ? `${pendente.conta} movida. Ela sai dos totais.`
        : `${pendente.conta} movida. ${pendente.totais.length} total(is) recalculado(s).`,
    );
    setPendente(null);
  }, [pendente, salvar]);

  /**
   * Dispara o detalhamento de uma célula já resolvida.
   *
   * Separado de `abrirDetalhe` porque existem dois caminhos até aqui: o duplo clique
   * direto e o mesmo clique depois de confirmado, quando o recorte é longo.
   */
  const consultarDetalhe = useCallback(
    (pedido: PedidoDetalhe) => {
      setDetalhe({
        titulo: pedido.titulo,
        periodo: pedido.periodo,
        linha: pedido.linha,
      });

      // Descarta o resultado anterior ANTES de pedir o novo. Sem isto existe uma janela
      // em que o título já é o da linha nova e os números ainda são os da linha velha —
      // e essa tela existe justamente para alguém acreditar nos números dela.
      consultaDetalhe.reset();
      consultaDetalhe.mutate({
        ...filtro,
        ...pedido.periodo,
        tipo: pedido.tipo.tipo,
        bloco: pedido.tipo.bloco,
        chave: pedido.tipo.chave,
        // Sem isto a linha que sobrou de Manutencao De Veiculos listaria TODOS os
        // lançamentos da conta, inclusive os que já estão na linha ADMINISTRATIVO.
        sobra: pedido.tipo.sobra ?? null,
        provisionado: pedido.provisionado ?? false,
        realizadoEProvisionado: pedido.realizadoEProvisionado ?? false,
        ...(pedido.parte ? { parte: pedido.parte } : {}),
      });
    },
    [filtro, consultaDetalhe],
  );

  /**
   * Duplo clique numa célula de valor.
   *
   * **O recorte vem da coluna, não de uma conta feita aqui.** Cada período traz o próprio
   * `dataInicio`/`dataFim` do servidor — que é o único que sabe recortar uma coluna que
   * não é um mês. Antes o front derivava isso do `mm/yyyy` com `recorteDoMes`, e essa
   * conta só funciona enquanto coluna for sinônimo de mês: numa coluna `2026` ela
   * devolveria janeiro.
   *
   * O recorte continua sendo o da célula, não o da apuração inteira: com 01/08 a 27/08,
   * agosto detalha 01/08 a 27/08 — detalhar o mês calendário mostraria lançamentos que não
   * entraram na célula, e o total deixaria de bater com ela. No bloco final, `mesAno` vem
   * nulo e o recorte é o período todo.
   */
  const abrirDetalhe = useCallback(
    (
      linha: LinhaDre,
      mesAno: string | null,
      // "pagos" e "confirmados": o Vl. Realizado dividido pelo checkbox "Confirmados" (24/11/2026).
      situacao: SituacaoDoDetalhe | "pagos" | "confirmados" = "realizado",
    ) => {
      const provisionado = situacao === "provisionado";
      const ambos = situacao === "ambos";
      const parte = situacao === "pagos" || situacao === "confirmados" ? situacao : undefined;
      if (!linha.detalhe) return;

      const coluna = mesAno
        ? periodos.find((pp) => pp.mesAno === mesAno)
        : null;

      // Coluna que não existe mais na resposta: não inventa recorte. Um intervalo chutado
      // devolveria números que não são os da célula clicada.
      if (mesAno && !coluna) return;

      const periodo = coluna
        ? { dataInicio: coluna.dataInicio, dataFim: coluna.dataFim }
        : { dataInicio: filtro.dataInicio, dataFim: filtro.dataFim };

      // O valor da célula vai junto: é contra ele que o resumo do cálculo se confere.
      // No Provisionado, a célula é o aberto — é contra ELE que o rodapé tem de fechar.
      const celula = mesAno
        ? linha.valores.find((v) => v.mesAno === mesAno)
        : null;
      const realizado = mesAno ? (celula?.valor ?? 0) : linha.total.valor;
      const aberto = (mesAno ? celula?.provisionado : linha.total.provisionado) ?? 0;
      // O confirmado da célula: o `realizado` acima é pago + confirmado (divergência 20).
      const confirmado = (mesAno ? celula?.confirmado : linha.total.confirmado) ?? 0;
      // No Total (R + P) a célula é a soma dos dois lados, e é contra ela que o rodapé fecha.
      // Com o Vl. Realizado dividido, cada parte fecha com a própria célula.
      const valorDaLinha =
        parte === "confirmados"
          ? confirmado
          : parte === "pagos"
            ? Math.round((realizado - confirmado) * 100) / 100
            : ambos
              ? realizado + aberto
              : provisionado
                ? aberto
                : realizado;

      const pedido = {
        tipo: linha.detalhe,
        titulo:
          `${linha.descricao.trim()} · ${coluna?.rotulo ?? "Total do período"}` +
          (provisionado
            ? " · Títulos em aberto"
            : ambos
              ? " · Realizado + Provisionado"
              : parte === "confirmados"
                ? " · Confirmados não pagos"
                : parte === "pagos"
                  ? " · Pagos"
                  : ""),
        periodo,
        linha: { descricao: linha.descricao.trim(), valor: valorDaLinha },
        provisionado,
        realizadoEProvisionado: ambos,
        parte,
      };

      // Recorte longo pergunta antes. Ver `ModalConfirmarDetalhe`: com colunas de ano, um
      // clique a mais passa a iniciar minutos de consulta sem cancelamento.
      if (recorteLongo(periodo)) {
        setDetalhePendente({
          pedido,
          aviso: {
            oQue: pedido.titulo,
            de: paraBr(periodo.dataInicio),
            ate: paraBr(periodo.dataFim),
            dias: diasDoRecorte(periodo),
          },
        });
        return;
      }

      consultarDetalhe(pedido);
    },
    [filtro, periodos, consultarDetalhe],
  );

  /**
   * Detalhamento de um totalizador: de que linhas ele é feito.
   *
   * **Não vai ao banco.** O valor de um totalizador é aritmética sobre linhas que já estão
   * na tela; perguntar ao Oracle de onde ele vem seria refazer lá uma conta já feita aqui,
   * e abrir a porta para os dois números discordarem. As parcelas chegam por referência e
   * o valor de cada uma é lido da própria linha citada — os dois lados leem o mesmo número.
   */
  const abrirComposicao = useCallback(
    (linha: LinhaDre, mesAno: string | null) => {
      // A MESMA conta que a exportação do totalizador usa (06/11/2026): o modal e o Excel
      // não podem discordar. Ver `lib/composicaoDoTotal.ts`.
      const { total, parcelas } = composicaoDaLinha(linha, ordenadas, mesAno);

      const coluna = mesAno
        ? (periodos.find((pp) => pp.mesAno === mesAno)?.rotulo ?? mesAno)
        : "Total do período";

      setComposicao({
        titulo: `${linha.descricao.trim()} · ${coluna}`,
        total,
        parcelas: parcelas.map((p) => ({
          ...p,
          semMovimento: p.semMovimento ?? false,
        })),
      });
    },
    [ordenadas, periodos],
  );

  /**
   * Leva o detalhamento já apurado para uma **nova aba**, deixando esta como está.
   *
   * **Não consulta de novo**, nem aqui nem lá: o objeto vai pelo armazenamento do
   * navegador e a página o recupera pelo id da URL — ver `lib/detalheAberto.ts`. Refazer
   * a consulta custaria de 8 s a 2 minutos para mostrar exatamente os mesmos números.
   *
   * **A aba de origem fica intacta**, com a apuração e o modal — que é o ponto de abrir
   * em aba nova em vez de navegar: reapurar o DRE custa minutos.
   *
   * `noopener` porque a página nova não tem nada a fazer com esta. É o padrão de segurança
   * para abrir aba, e nada aqui depende de `window.opener`.
   */
  const levarParaPagina = useCallback(
    (imprimir: boolean) => {
      if (!detalhe || !consultaDetalhe.data) return;

      const id = guardar({
        titulo: detalhe.titulo,
        periodo: detalhe.periodo,
        linha: detalhe.linha,
        dados: consultaDetalhe.data,
        filiais: filiaisApuradas,
        ocultarBaixas,
      });

      // Sem armazenamento não há como o dado atravessar, e a aba nova abriria vazia.
      // Melhor dizer aqui, com o detalhamento ainda na tela, do que lá com a tela branca.
      if (id === null) {
        setAvisoDaAba(
          "O navegador recusou guardar o detalhamento, provavelmente por falta de espaço. " +
            "Ele continua aberto aqui.",
        );
        return;
      }

      setAvisoDaAba(null);
      const destino = `/dre-gerencial/detalhe/${id}${imprimir ? "?imprimir=1" : ""}`;
      window.open(destino, "_blank", "noopener");
    },
    [detalhe, consultaDetalhe.data, filiaisApuradas, ocultarBaixas],
  );

  const abrirEmNovaAba = useCallback(
    () => levarParaPagina(false),
    [levarParaPagina],
  );

  /**
   * Imprimir **pela página dedicada**, não pelo diálogo.
   *
   * Um `<dialog>` aberto vive na *top layer* do navegador, e conteúdo da top layer **não
   * se fragmenta entre páginas**: `window.print()` daqui sairia com a primeira folha e o
   * resto cortado — numa lista de 15 mil clientes, o pior defeito possível. A página é
   * HTML em fluxo normal, então pagina e repete o cabeçalho.
   */
  const imprimirEmNovaAba = useCallback(
    () => levarParaPagina(true),
    [levarParaPagina],
  );

  /**
   * O Excel sai **daqui**, sem passar pela outra aba.
   *
   * Planilha não tem folha nem paginação, então o `<dialog>` não atrapalha — o que impede
   * a impressão de sair do modal não vale para um arquivo. E os dados já estão carregados.
   */
  const exportarExcel = useCallback(() => {
    if (!detalhe || !consultaDetalhe.data) return;
    exportar({
      titulo: detalhe.titulo,
      periodo: detalhe.periodo,
      linha: detalhe.linha,
      dados: consultaDetalhe.data,
    });
  }, [detalhe, consultaDetalhe.data, exportar]);

  const fecharDetalhe = useCallback(() => {
    setDetalhe(null);
    setComposicao(null);
    setAvisoDaAba(null);
    setNivelAnterior(null);
    consultaDetalhe.reset();
  }, [consultaDetalhe]);

  /**
   * Desce para as notas de um motivo de devolução.
   *
   * O período e as filiais são os do nível de cima, não os do filtro da tela: a pessoa
   * clicou numa coluna, e as notas têm de ser as daquela coluna. É a mesma regra que fez
   * `abrirDetalhe` carregar o recorte da célula em vez de derivá-lo do mês.
   */
  const abrirNotasDoMotivo = useCallback(
    (motivo: {
      codMotivo: number | null;
      motivo: string | null;
      vlDevolucao: number;
    }) => {
      if (!detalhe) return;

      const nome = motivo.motivo?.trim() || "Sem motivo cadastrado";

      setNivelAnterior({
        pedido: {
          tipo: { tipo: "devolucao-por-motivo", bloco: null, chave: null },
          titulo: detalhe.titulo,
          periodo: detalhe.periodo,
          linha: detalhe.linha,
        },
        rotulo: detalhe.titulo,
      });

      consultarDetalhe({
        tipo: {
          tipo: "notas-por-motivo",
          bloco: null,
          // Nulo vira string vazia: é a linha "sem motivo cadastrado", e o servidor a
          // reconhece pela chave ausente. Mandar "null" como texto viraria um código.
          chave: motivo.codMotivo === null ? null : String(motivo.codMotivo),
        },
        titulo: nome,
        periodo: detalhe.periodo,
        linha: { descricao: nome, valor: motivo.vlDevolucao },
      });
    },
    [detalhe, consultarDetalhe],
  );

  /** Sobe de volta, refazendo a consulta que trouxe o nível de cima. */
  const voltarUmNivel = useCallback(() => {
    if (!nivelAnterior) return;
    const { pedido } = nivelAnterior;
    setNivelAnterior(null);
    consultarDetalhe(pedido);
  }, [nivelAnterior, consultarDetalhe]);

  const restaurar = useCallback(() => {
    limpar();
    setAnuncio("Ordem do cadastro restaurada.");
  }, [limpar]);

  // Onde desenhar a linha de destino. `alvo` é índice da lista completa, mas o traço
  // aparece na tabela visível — se o destino cair numa linha escondida, ele sobe para
  // a próxima visível, e `null` significa "depois da última".
  const indicador = useMemo(() => {
    if (alvo === null) return undefined;
    const proxima = visiveis.find((v) => indiceCompleto(v.chaveOrdem) >= alvo);
    return proxima ? proxima.chaveOrdem : null;
  }, [alvo, visiveis, indiceCompleto]);

  const personalizada = ordemPersonalizada(linhas, ordenadas);

  if (visiveis.length === 0) {
    // Duas causas, duas saídas. Dizer "nenhum lançamento no período" quando o que esvaziou
    // a tabela foi o texto digitado manda a pessoa mexer no período — e o período está
    // certo. O botão devolve a tabela sem obrigar a apagar letra por letra.
    return filtrando ? (
      <div className="px-[var(--celula-x)] py-16 text-center">
        <p className="text-[length:var(--fs-base)] text-[var(--text-primary)]">
          Nenhuma linha encontrada para{" "}
          <strong className="font-semibold">“{filtroDeLinhas.trim()}”</strong>.
        </p>
        <p className="mt-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          O filtro procura na descrição e no código da conta.
          {!mostrarZeradas &&
            " Contas sem movimento no período estão ocultas — marque Mostrar zeradas para incluí-las."}
        </p>
        <button
          type="button"
          onClick={onLimparFiltro}
          className="mt-5 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 py-2 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
        >
          Limpar o filtro
        </button>
      </div>
    ) : (
      <p className="px-[var(--celula-x)] py-16 text-center text-[length:var(--fs-base)] text-[var(--text-muted)]">
        Nenhum lançamento no período selecionado.
      </p>
    );
  }

  // Com uma coluna só, o bloco final repetiria a própria coluna — e o %AH seria sempre
  // vazio. O nome fala em mês porque no modo mensal é isso que uma coluna é.
  const multiMes = periodos.length > 1;

  // Nos modos de comparação o bloco final mostra VARIAÇÃO, não total: somar 2025 com 2026,
  // ou janeiro de 2025 com junho de 2026, dá um número que ninguém usa. Ver
  // `mostraVariacao`.
  const variacaoNoFim = mostraVariacao(modo, periodos);
  /**
   * <b>O `%AH` pedido e o `%AH` possível são coisas diferentes.</b> Ele compara uma coluna
   * com a anterior; com uma coluna só, não há anterior — e aí a coluna não existe, esteja
   * o controle marcado ou não.
   */
  const mostrarAh = multiMes && mostrarAhPedido;
  // O recorte das colunas (15/10/2026): os meses somem com "Só o Total"; o bloco do fim, com
  // "Sem a coluna Total". "Só o Total" vence: sem meses e sem total não sobraria tabela.
  const mostrarMeses = !(multiMes && soTotal);
  // A faixa da impressão: só os meses dela. O índice é o da apuração inteira, para a cor de
  // cada mês e a divisão de blocos serem as mesmas da tela.
  const naFaixa = (i: number) => !faixa || (i >= faixa.inicio && i < faixa.fim);
  const blocoNoFim = multiMes && (soTotal || mostrarTotal);

  /**
   * Quantas colunas cada mês ocupa, para o `colSpan` do cabeçalho de período.
   *
   * <b>Calculado, e não a constante 3 de antes.</b> Com as colunas de análise desligáveis,
   * um número fixo faria a faixa colorida do mês cobrir células de outro mês — e o
   * cabeçalho passaria a mentir sobre a que período pertence cada valor.
   */
  // Provisionado e Total entram SÓ nos meses com título em aberto (spec D8): mês todo pago
  // fica como sempre foi. Por isso a largura passou a ser por período.
  const provisionadoNoMes = (p: PeriodoDre) =>
    mostrarProvisionado && p.temProvisionado === true;
  // Vl. Realizado / Provisionado / Total (R + P) em competência; "Valor" em caixa. Os
  // mesmos nomes do Excel — ver `lib/rotulosDoDinheiro.ts`.
  const nomes = rotulosDoDinheiro(filtro.regime);
  // O bloco do período as ganha se algum mês tiver — e não no modo de variação, onde o
  // bloco é Δ entre duas colunas e não uma soma.
  const provisionadoNoFim = !variacaoNoFim && periodos.some(provisionadoNoMes);
  // O Vl. Confirmado (24/11/2026) segue a mesma regra: só nos meses que têm algum.
  const confirmadoNoMes = (p: PeriodoDre) => mostrarConfirmados && p.temConfirmado === true;
  const confirmadoNoFim = !variacaoNoFim && periodos.some(confirmadoNoMes);
  // As colunas de dinheiro além do Valor — Confirmado, Provisionado e o Total do que houver.
  const extrasDoDinheiro = (comC: boolean, comP: boolean) => colunasDoDinheiro(comC, comP).length - 1;
  const colunasPorMes = (p: PeriodoDre) =>
    1 +
    (mostrarAv ? 1 : 0) +
    (mostrarAh ? 1 : 0) +
    extrasDoDinheiro(confirmadoNoMes(p), provisionadoNoMes(p));

  // O bloco final: variação são duas colunas; o total é valor, %AV e média — e a média
  // fica, porque não é análise, é o valor médio das colunas.
  // O bloco final: variação são duas colunas; o total é valor, %AV, média e a soma dos
  // %AH — esta última só quando a coluna existe nos meses, porque ela soma justamente o
  // que está lá. A média fica sempre: não é análise, é o valor médio das colunas.
  const colunasDoFim = variacaoNoFim
    ? 2
    : 2 +
      (mostrarAv ? 1 : 0) +
      (mostrarAh ? 1 : 0) +
      extrasDoDinheiro(confirmadoNoFim, provisionadoNoFim);

  // Dois lados do comparativo podem cair no mesmo mês — 28/08–03/09 contra 05/09–11/09 põe
  // `Setembro/2026` duas vezes no cabeçalho. Aí, e só aí, o rótulo passa a levar os dias.
  const rotulos = rotulosDistintos(periodos);

  // Escala das barras de %AV: a maior proporção abaixo de 100 define a largura cheia.
  // Sem isso, 26% e 73% ficariam quase indistinguíveis perto das Receitas Líquidas.
  const maiorAv = Math.max(
    ...visiveis.flatMap((l) =>
      l.valores
        .map((v) => Math.abs(v.percentualAv ?? 0))
        .filter((n) => n < 100),
    ),
    1,
  );

  return (
    <>
      {!soPapel && (
        <>
          {/* A BARRA DA SELEÇÃO (06/11/2026, pedido do Gabriel). Existe enquanto "Selecionar
          linhas" estiver ligado no menu Exibição, e diz o que fazer em cada momento: sem
          nada marcado, como começar; com contas marcadas, quantas e a ação. Fica fora da
          `barra-reordenar` de propósito — aquela some no toque, e marcar uma caixa funciona
          com o dedo. */}
          {mostrarSelecao && (
            <div className="nao-imprime flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[var(--border)] bg-[var(--surface-2)] px-4 py-2">
              {marcadasNaTela.length === 0 ? (
                <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                  Marque as linhas — ou todas, no cabeçalho — para exportar o
                  detalhamento delas num arquivo só.
                </p>
              ) : (
                <>
                  <p
                    role="status"
                    className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]"
                  >
                    <strong className="font-semibold text-[var(--text-primary)]">
                      {marcadasNaTela.length === 1
                        ? "1 linha selecionada"
                        : `${marcadasNaTela.length} linhas selecionadas`}
                    </strong>{" "}
                    · {marcadasNaTela.length * periodos.length}{" "}
                    {marcadasNaTela.length * periodos.length === 1
                      ? "planilha"
                      : "planilhas"}{" "}
                    no .zip
                    {/* As contas vão em lote (uma consulta por bloco × coluna), mas "Selecionar
                    todas" em doze meses ainda são centenas de planilhas — a pessoa precisa
                    saber antes de clicar. */}
                    {marcadasNaTela.filter((l) => l.detalhe).length *
                      periodos.length >
                      24 && (
                      <span className="text-[var(--warning)]">
                        {" "}
                        — as contas são consultadas em lote: pode levar alguns
                        minutos
                      </span>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => exportarSelecionadas(marcadasNaTela)}
                    disabled={!!exportacao?.cancelar}
                    className="rounded-[var(--radius-md)] bg-[var(--primary)] px-3 py-1.5 text-[length:var(--fs-apoio)] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
                  >
                    Exportar detalhamento (.zip)
                  </button>
                  <button
                    type="button"
                    onClick={() => selecionarTodas(false)}
                    className="text-[length:var(--fs-apoio)] font-medium text-[var(--primary)] underline underline-offset-4 hover:opacity-80"
                  >
                    Limpar seleção
                  </button>
                </>
              )}
            </div>
          )}

          {/* `barra-reordenar` sai em dispositivo de toque: ela explica um gesto de mouse e
          um atalho de teclado, e o celular não tem nenhum dos dois. Com "Mover linhas"
          desligado (06/11/2026) a dica sai junto com o punho, e a barra só existe se ainda
          tiver o que dizer — o aviso de reordenado, o filtro, o restaurar. */}
          {(mostrarPunho ||
            totaisPersonalizados ||
            filtrando ||
            personalizada) && (
            <div className="barra-reordenar nao-imprime flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--border)] px-4 py-2">
              {/* O AVISO OCUPA O LUGAR DA DICA, e não uma faixa própria embaixo dela.

            A faixa separada custava uma linha inteira no alto da tabela — a região mais
            disputada da tela, logo acima dos números. E as duas frases nunca precisam ser
            lidas juntas: quem já reordenou não precisa mais da instrução de como arrastar. */}
              {totaisPersonalizados ? (
                <p
                  role="status"
                  className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]"
                >
                  <span
                    aria-hidden
                    className="mr-2 inline-block rounded-[var(--radius-sm)] bg-[var(--warning-glow)] px-1.5 py-0.5 text-[length:var(--fs-rotulo)] font-semibold tracking-[0.1em] text-[var(--warning)] uppercase"
                  >
                    Reordenado
                  </span>
                  <strong className="font-semibold text-[var(--text-primary)]">
                    Estes totais não são os da apuração
                  </strong>{" "}
                  — eles seguem a ordem desta tela, que fica só neste navegador.
                </p>
              ) : mostrarPunho ? (
                <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                  Arraste uma conta pelo punho{" "}
                  <span aria-hidden className="text-[var(--text-secondary)]">
                    ⠿
                  </span>{" "}
                  para mudá-la de bloco, ou use <kbd className="tecla">Alt</kbd>{" "}
                  + <kbd className="tecla">↑</kbd>{" "}
                  <kbd className="tecla">↓</kbd>. Os totais se refazem.
                </p>
              ) : null}

              {/* ENQUANTO FILTRA, A TABELA NÃO É O DRE.

            As linhas calculadas saem junto com as que não casam — ver `filtrarLinhas` —, e
            este aviso é o que diz por que o `LUCRO BRUTO` sumiu. Sem ele, a tabela
            recortada e uma apuração de poucas contas ficam indistinguíveis.

            `role="status"` porque a contagem muda a cada tecla: quem usa leitor de tela
            precisa ouvir quantas linhas sobraram sem sair do campo. */}
              {filtrando && (
                <p
                  role="status"
                  className="w-full text-[length:var(--fs-apoio)] text-[var(--text-secondary)]"
                >
                  Filtrando por{" "}
                  <strong className="font-semibold text-[var(--text-primary)]">
                    “{filtroDeLinhas.trim()}”
                  </strong>{" "}
                  — {visiveis.length} de{" "}
                  {comMovimento.filter((l) => !l.calculada).length} linhas. Os
                  totalizadores ficam ocultos: eles somam a apuração inteira,
                  não o que está à vista.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {personalizada && (
                  <button
                    type="button"
                    onClick={restaurar}
                    className="text-[length:var(--fs-apoio)] font-medium text-[var(--primary)] underline underline-offset-4 hover:opacity-80"
                  >
                    {totaisPersonalizados
                      ? "Ver os números do cadastro"
                      : "Restaurar ordem do cadastro"}
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* A MARCA QUE VAI PARA O PAPEL.

          Na tela o aviso vive na barra acima, que é `nao-imprime` — ela fala de um gesto de
          mouse, que no papel não existe. Mas a marca de totais personalizados **precisa**
          sair impressa: a ordem mora no `localStorage` de cada um e agora muda número, e um
          print circula sem contexto nenhum. Este parágrafo é o que acompanha o número quando
          ele sai daqui.

          Duas grafias do mesmo aviso, como no `%AH`: quem escolhe é o CSS, não um estado de
          React — `Ctrl+P` não espera re-render.

          Só existe quando algum valor de fato mudou: reordenar dentro do mesmo bloco não
          personaliza total nenhum, e acender o aviso ali o gastaria à toa. */}
      {avisoNoPapel && (totaisPersonalizados || deslocadas.size > 0) && (
        <p className="so-no-papel border-b border-[var(--warning)] bg-[var(--warning-glow)] px-4 py-2 text-[length:var(--fs-apoio)] text-[var(--text-primary)]">
          <strong className="font-semibold">Totais reordenados.</strong> Estes
          números não são os da apuração — eles seguem a ordem em que a tabela
          foi lida.
          {/* A LEGENDA DO ASTERISCO.
              No papel o selo vira `*` ao lado do nome, e um asterisco sem legenda é um
              enfeite: é aqui que ele passa a querer dizer alguma coisa. Fica na mesma faixa
              do aviso de propósito — as duas frases explicam o mesmo relatório, e separá-las
              daria duas tarjas onde cabe uma. */}
          {deslocadas.size > 0 && (
            <>
              {" "}
              <strong className="font-semibold">*</strong> conta movida para
              outro bloco: ela soma no total abaixo dela, e não no que o
              cadastro lhe deu.
            </>
          )}
        </p>
      )}

      <div
        ref={rolagem}
        // No contêiner, e não nas linhas: o ponteiro passa por cabeçalho, rodapé e
        // pelos vãos entre células, e em nenhum desses lugares há linha para ouvir.
        // Aqui a posição continua chegando enquanto o arraste estiver sobre a tabela.
        onDragOver={(e) => {
          ponteiroY.current = e.clientY;
        }}
        className="tabela-rolagem"
      >
        <table
          className={cn(
            "w-full border-collapse text-[length:var(--fs-base)]",
            // Alarga a coluna fixa para o código não comer o espaço do nome — ver globals.css.
            mostrarCodigos && "com-codigos",
          )}
        >
          <thead>
            {multiMes && (
              <tr className="border-b border-[var(--border)]">
                <th className="celula-descricao" />
                {mostrarMeses &&
                  periodos.map(
                    (p, i) =>
                      naFaixa(i) && (
                        <th
                          key={p.mesAno}
                          colSpan={colunasPorMes(p)}
                          className={cn(
                            "px-[var(--celula-x)] pt-3 pb-1 text-center text-[length:var(--fs-rotulo)] font-semibold tracking-[0.14em] text-[var(--text-secondary)] uppercase",
                            // Uma cor por mês, para o olho não perder de vista a que coluna
                            // pertence o número que está lendo — ver o bloco FAIXA DE COR POR
                            // COLUNA em globals.css. O ciclo de quatro recomeça longe o bastante
                            // para duas faixas iguais nunca se compararem na mesma tela.
                            faixaDoMes(i),
                            // Cada mês abre um BLOCO (.col-bloco); a virada de intervalo do
                            // comparativo é a única divisão mais forte que essa — sem ela os dois
                            // lados da comparação se misturam num campo contínuo de colunas. Ver
                            // "As divisões verticais" em globals.css.
                            i > 0 && abreBloco(periodos, i)
                              ? "col-intervalo"
                              : "col-bloco",
                          )}
                        >
                          {rotulos[i]}
                        </th>
                      ),
                  )}
                {blocoNoFim && (
                  <th
                    colSpan={colunasDoFim}
                    className="col-bloco bg-[var(--surface-2)] px-[var(--celula-x)] pt-3 pb-1 text-center text-[length:var(--fs-rotulo)] font-semibold tracking-[0.14em] text-[var(--text-primary)] uppercase"
                  >
                    {/* `Jan–Mar/2025 → Jun–Set/2026` em vez de "Variação": no comparativo os
                      dois lados são intervalos INTEIROS, e sem o rótulo quem olha a coluna Δ
                      supõe que ela compara os dois últimos meses — que é outra conta, a da
                      coluna `AH %`. */}
                    {variacaoNoFim ? rotuloDaVariacao(modo, periodos) : "Total"}
                  </th>
                )}
              </tr>
            )}
            <tr className="border-b border-[var(--border-strong)]">
              {/* Largura suficiente para o maior nome do cadastro MAIS um selo ao lado.
                  Sem isto, só as linhas com selo truncam — e truncar justamente a linha
                  que a tela está sinalizando esconde o que ela quer mostrar. A tabela já
                  rola na horizontal, então a folga aqui não custa nada. */}
              <Th className="celula-descricao largura-da-descricao" aEsquerda>
                {/* SELECIONAR TODAS (06/11/2026): no mesmo lugar dos checkboxes das linhas,
                    para a coluna de caixas começar no cabeçalho, como numa planilha. */}
                <span className="flex items-center gap-2">
                  {/* OS CÓDIGOS (10/11/2026): na mesma célula fixa, e não numa coluna fixa
                      a mais — duas colunas fixas não concordavam no pixel (ver a célula da
                      linha). A faixa tem largura própria e divisória, e se lê como coluna. */}
                  {mostrarCodigos && (
                    <span className="codigo-da-linha">Código</span>
                  )}
                  {mostrarSelecao && !soPapel && selecionaveis.length > 0 && (
                    <SelecionarTodas
                      marcadas={marcadasNaTela.length}
                      total={selecionaveis.length}
                      onMudar={selecionarTodas}
                    />
                  )}
                  Descrição
                </span>
              </Th>
              {mostrarMeses && periodos.map((p, i) => naFaixa(i) && (
                <ColunasCabecalho
                  key={p.mesAno}
                  faixa={faixaDoMes(i)}
                  mostrarAv={mostrarAv}
                  mostrarAh={mostrarAh}
                  provisionado={provisionadoNoMes(p)}
                  confirmado={confirmadoNoMes(p)}
                  nomes={nomes}
                />
              ))}
              {blocoNoFim &&
                (variacaoNoFim ? (
                  <ColunasCabecalhoVariacao />
                ) : (
                  <ColunasCabecalho
                    mostrarAv={mostrarAv}
                    mostrarAh={mostrarAh}
                    provisionado={provisionadoNoFim}
                    confirmado={confirmadoNoFim}
                    nomes={nomes}
                    total
                  />
                ))}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((linha) => {
              const indice = indiceCompleto(linha.chaveOrdem);
              return (
                <Linha
                  comFornecedor={comFornecedor}
                  mostrarAv={mostrarAv}
                  mostrarAh={mostrarAh}
                  key={linha.chaveOrdem}
                  // Com o Provisionado ligado, %AV e %AH da conta são os de R + P (opção 1, 14/10/2026).
                  linha={comPercentuaisRp(linha, mostrarProvisionado)}
                  percentuaisRp={mostrarProvisionado}
                  indice={indice}
                  foraDoBloco={deslocadas.has(linha.chaveOrdem)}
                  maiorAv={maiorAv}
                  multiMes={multiMes}
                  mostrarMeses={mostrarMeses}
                  naFaixa={naFaixa}
                  soPapel={soPapel}
                  blocoNoFim={blocoNoFim}
                  variacaoNoFim={variacaoNoFim}
                  periodos={periodos}
                  modo={modo}
                  arrastando={arrasto === indice}
                  indicadorAcima={indicador === linha.chaveOrdem}
                  indicadorAbaixo={
                    indicador === null && linha === visiveis.at(-1)
                  }
                  onArrastarInicio={() => setArrasto(indice)}
                  onArrastarSobre={(destino) => setAlvo(destino)}
                  onSoltar={(destino) => {
                    if (arrasto !== null) aplicar(arrasto, destino);
                    setArrasto(null);
                    setAlvo(null);
                    ponteiroY.current = null;
                  }}
                  onArrastarFim={() => {
                    setArrasto(null);
                    setAlvo(null);
                    ponteiroY.current = null;
                  }}
                  onTeclado={(direcao) => moverPorTeclado(indice, direcao)}
                  onMenu={(x, y) => setMenuDaLinha({ x, y, linha })}
                  mostrarPunho={mostrarPunho && !soPapel}
                  codigo={mostrarCodigos ? codigoDaLinha(linha) : null}
                  selecao={
                    mostrarSelecao && !soPapel
                      ? {
                          marcada: exportavel(linha)
                            ? selecionadas.has(linha.chaveOrdem)
                            : null,
                          onAlternar: () => alternarSelecao(linha.chaveOrdem),
                        }
                      : null
                  }
                  provisionadoNoMes={provisionadoNoMes}
                  provisionadoNoFim={provisionadoNoFim}
                  confirmadoNoMes={confirmadoNoMes}
                  confirmadoNoFim={confirmadoNoFim}
                  // Só linha de conta se divide em pagos e confirmados — o totalizador segue
                  // abrindo a composição.
                  onDetalheParte={
                    linha.detalhe && !linha.calculada
                      ? (mesAno, parte) => abrirDetalhe(linha, mesAno, parte)
                      : null
                  }
                  // Só linha de conta tem títulos em aberto — totalizador não tem Provisionado.
                  onDetalheProvisionado={
                    linha.detalhe && !linha.calculada
                      ? (mesAno, ambos) =>
                          abrirDetalhe(
                            linha,
                            mesAno,
                            ambos ? "ambos" : "provisionado",
                          )
                      : null
                  }
                  onDetalhe={
                    linha.detalhe
                      ? (mesAno) => abrirDetalhe(linha, mesAno)
                      : // `?? []` de propósito: uma API mais velha que este front não
                        // manda `composicao`, e o que se perde então é o duplo clique no
                        // totalizador — não a tela inteira em branco.
                        (linha.composicao ?? []).length > 0
                        ? (mesAno) => abrirComposicao(linha, mesAno)
                        : null
                  }
                />
              );
            })}
          </tbody>
        </table>
      </div>

      {!soPapel && (
        <>
          <p role="status" aria-live="polite" className="sr-only">
            {anuncio}
          </p>

          <ModalMoverLinha
            pendente={pendente}
            onConfirmar={confirmar}
            onCancelar={() => setPendente(null)}
          />

          {menuDaLinha && (
            <MenuDaLinha
              x={menuDaLinha.x}
              y={menuDaLinha.y}
              titulo={menuDaLinha.linha.descricao.trim()}
              onFechar={fecharMenuDaLinha}
              grupos={[
                {
                  titulo: "Exportar todo o detalhamento",
                  acoes: [
                    {
                      id: "excel-zip",
                      rotulo: "Excel (.zip)",
                      // O totalizador exporta a COMPOSIÇÃO (06/11/2026) — ver `paraExportar`.
                      apoio: menuDaLinha.linha.detalhe
                        ? `Um arquivo por coluna — ${periodos.length} ${periodos.length === 1 ? "arquivo" : "arquivos"}, num .zip`
                        : `A composição do total, um arquivo por coluna — ${periodos.length} ${periodos.length === 1 ? "arquivo" : "arquivos"}, num .zip`,
                      motivo: !exportavel(menuDaLinha.linha)
                        ? "Esta linha não tem detalhamento nem composição para exportar."
                        : exportacao?.cancelar
                          ? "Já há uma exportação em andamento."
                          : null,
                      onEscolher: () => void exportarTudo(menuDaLinha.linha),
                    },
                  ],
                },
              ]}
            />
          )}

          {exportacao && (
            <div
              role="status"
              aria-live="polite"
              className="nao-imprime fixed right-4 bottom-4 z-50 flex max-w-sm items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-4 py-3 text-[length:var(--fs-apoio)] shadow-[var(--shadow-float)]"
            >
              <div
                className={
                  exportacao.erro
                    ? "text-[var(--negative)]"
                    : "text-[var(--text-primary)]"
                }
              >
                {exportacao.erro ?? exportacao.aviso ?? (
                  <>
                    <p>
                      Exportando{" "}
                      <strong className="font-semibold">
                        {exportacao.conta}
                      </strong>
                      :{" "}
                      <span className="tabular">
                        {exportacao.feitos} de {exportacao.total}
                      </span>{" "}
                      {exportacao.total === 1 ? "planilha" : "planilhas"}…
                    </p>
                    {exportacao.agora && (
                      <p className="mt-0.5 text-[var(--text-secondary)]">
                        {exportacao.agora}
                      </p>
                    )}
                  </>
                )}
              </div>
              {exportacao.cancelar ? (
                <button
                  type="button"
                  onClick={exportacao.cancelar}
                  className="shrink-0 cursor-pointer font-medium text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                >
                  Cancelar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setExportacao(null)}
                  className="shrink-0 cursor-pointer font-medium text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                >
                  Fechar
                </button>
              )}
            </div>
          )}

          <ModalConfirmarDetalhe
            pendente={detalhePendente?.aviso ?? null}
            onConfirmar={() => {
              if (detalhePendente) consultarDetalhe(detalhePendente.pedido);
              setDetalhePendente(null);
            }}
            onCancelar={() => setDetalhePendente(null)}
          />

          <ModalDetalhe
            aberto={detalhe !== null || composicao !== null}
            titulo={detalhe?.titulo ?? composicao?.titulo ?? ""}
            periodo={detalhe?.periodo ?? null}
            dados={consultaDetalhe.data}
            linha={detalhe?.linha ?? null}
            composicao={composicao}
            carregando={detalhe !== null && consultaDetalhe.isPending}
            erro={
              consultaDetalhe.error instanceof Error
                ? consultaDetalhe.error.message
                : null
            }
            onFechar={fecharDetalhe}
            // A composição dos totalizadores não vai para página: ela é aritmética sobre
            // linhas que estão na tabela atrás do modal, e fora daqui perde a referência.
            onAbrirEmNovaAba={composicao ? null : abrirEmNovaAba}
            onImprimir={composicao ? null : imprimirEmNovaAba}
            // A composição não tem Excel pelo mesmo motivo de não ter página: ela é aritmética
            // sobre as linhas da tabela atrás do modal, e a tabela inteira já exporta.
            onExcel={
              composicao || !detalhe || !consultaDetalhe.data
                ? null
                : exportarExcel
            }
            excelOcupado={exportando}
            avisoDaAba={avisoDaAba ?? erroExcel}
            // Só a tela de motivos desce um nível. Nas outras a prop não vai, e a tabela
            // deixa de se anunciar como clicável em vez de oferecer um clique morto.
            onAbrirNotas={
              consultaDetalhe.data?.tipo === "devolucao-por-motivo"
                ? abrirNotasDoMotivo
                : undefined
            }
            voltarPara={nivelAnterior?.rotulo ?? null}
            onVoltar={nivelAnterior ? voltarUmNivel : undefined}
          />
        </>
      )}
    </>
  );
}

function ColunasCabecalho({
  faixa,
  mostrarAv,
  mostrarAh,
  provisionado,
  confirmado,
  nomes,
  total,
}: {
  /** A cor do mês, a mesma da linha de cima — ver `faixaDoMes`. */
  faixa?: string;
  mostrarAv: boolean;
  mostrarAh?: boolean;
  /** As colunas Provisionado e Total, logo depois do Valor. */
  provisionado?: boolean;
  /** A coluna Vl. Confirmado, entre o Vl. Realizado e o Provisionado (24/11/2026). */
  confirmado?: boolean;
  /** Os nomes das três colunas de dinheiro, que dependem do regime. */
  nomes: RotulosDoDinheiro;
  total?: boolean;
}) {
  const parcelas = [
    nomes.valor,
    ...(confirmado ? [nomes.confirmado] : []),
    ...(provisionado ? [nomes.provisionado] : []),
  ];

  return (
    <>
      {/* O Valor abre o bloco (linha grossa); as outras colunas, linha fina. Com o Vl.
          Confirmado ao lado, o Vl. Realizado é só o pago — o title diz isso. */}
      <Th
        className={cn("col-bloco", faixa)}
        title={confirmado ? "Só o que já foi pago — o valor da rotina 9815" : undefined}
      >
        {nomes.valor}
      </Th>
      {/* O DINHEIRO JUNTO, e a análise depois — pedido do Gabriel em 14/10/2026:
          Valor / Confirmado / Provisionado / Total / AV % (/ Média) / AH %. Lado a lado, o
          Total se confere sem os olhos saltarem os percentuais. %AV e %AH não mudam com o
          Confirmado (24/11/2026): o title dos cabeçalhos diz o que cada um é. */}
      {confirmado && (
        <Th
          className={cn("col-interna", faixa)}
          title="Títulos confirmados (TIPOLANC = C) ainda não pagos"
        >
          {nomes.confirmado}
        </Th>
      )}
      {provisionado && (
        <Th
          className={cn("col-interna", faixa)}
          title="Títulos do mês ainda não pagos e não confirmados (TIPOLANC diferente de C)"
        >
          {nomes.provisionado}
        </Th>
      )}
      {(confirmado || provisionado) && (
        <Th className={cn("col-interna", faixa)} title={parcelas.join(" + ")}>
          {rotuloDoTotal(!!confirmado, !!provisionado)}
        </Th>
      )}
      {mostrarAv && <Th className={cn("col-interna w-[9rem]", faixa)}>AV %</Th>}
      {/* A coluna some de verdade quando desligada — não fica uma `th` vazia ocupando
          largura. Era assim que o mês único desenhava a casa do `%AH`, e a casa vazia
          custava espaço numa tabela que já rola na horizontal. */}
      {total ? (
        <>
          <Th className="col-interna">Média</Th>
          {/* A SOMA DOS %AH, no fim do bloco de total. Depois da Média e não antes dela:
              a Média acompanha o Valor que está à esquerda — as duas falam de dinheiro —,
              e a análise fecha a linha. */}
          {mostrarAh && <Th className="col-interna">AH %</Th>}
        </>
      ) : mostrarAh ? (
        <Th className={cn("col-interna", faixa)}>AH %</Th>
      ) : null}
    </>
  );
}

/** O cabeçalho do bloco de variação: duas colunas, contra as três do total. */
function ColunasCabecalhoVariacao() {
  return (
    <>
      <Th className="col-bloco">Δ Valor</Th>
      <Th className="col-interna">Δ %</Th>
    </>
  );
}

/**
 * A diferença entre a primeira e a última coluna: em reais e em proporção.
 *
 * **Não abre detalhamento**, ao contrário do bloco de total. Uma variação é a subtração de
 * dois números que já estão na tela — não existe lançamento nenhum "dentro" dela, e abrir
 * uma consulta a partir daqui prometeria uma origem que não há.
 *
 * No comparativo, os dois números são a **soma de cada intervalo**, e não a primeira contra
 * a última coluna: é o que permite os lados terem tamanhos diferentes, três meses de 2025
 * contra quatro de 2026.
 *
 * **A cor julga o efeito no resultado**, como no `%AH` — ver `lerVariacao`. Uma despesa
 * que cresce tem Δ negativo e é má notícia; uma receita que cresce tem Δ positivo e é boa.
 * Colorir pelo sinal faria este bloco contradizer a coluna `AH %` ao lado dele, dizendo o
 * oposto sobre a mesma linha.
 */
function BlocoVariacao({
  valores,
  periodos,
  modo,
  totalDaLinha,
  destaque,
}: {
  valores: { valor: number }[];
  /** Para saber a que bloco cada valor pertence — é o que separa os dois lados. */
  periodos: PeriodoDre[];
  modo: ModoPeriodo;
  /** O total da linha no período: é dele que sai o sentido, receita ou despesa. */
  totalDaLinha: number;
  destaque: boolean;
}) {
  const celula = cn(
    CELULA,
    "whitespace-nowrap tabular bg-[var(--surface-2)] text-right",
    destaque && "font-bold",
  );

  const v = variacao(valores, periodos, modo);

  if (!v) {
    return (
      <>
        <td className={cn(celula, "col-bloco")}>
          <Traco />
        </td>
        <td className={cn(celula, "col-interna")}>
          <Traco />
        </td>
      </>
    );
  }

  // O Δ em reais é julgado pela mesma regra do %AH: favorável quando tem o mesmo sinal do
  // valor da linha. Receita subindo é boa; despesa subindo, que aqui aparece como Δ
  // negativo porque despesa é negativa, é má.
  const leitura = lerVariacao(v.absoluta, totalDaLinha);
  const cor =
    leitura === "favoravel"
      ? "text-[var(--positive)]"
      : leitura === "desfavoravel"
        ? "text-[var(--negative)]"
        : "text-[var(--text-muted)]";

  return (
    <>
      <td
        title={descreverVariacao(leitura)}
        className={cn(celula, "col-bloco", cor)}
      >
        {formatarValor(v.absoluta)}
      </td>
      <td className={cn(celula, "col-interna")}>
        {/* Sem percentual quando a base é zero: uma conta que saiu de nada para alguma
            coisa não tem proporção que a descreva, e o valor ao lado já diz o quanto. */}
        <Variacao percentual={v.percentual} valorDaLinha={totalDaLinha} />
      </td>
    </>
  );
}

/**
 * A classe de cor do cabeçalho de um mês, pela posição na tabela.
 *
 * O ciclo é de quatro, e não uma cor por mês do calendário: o que precisa ser distinto são
 * colunas VIZINHAS na tela, não janeiro em relação a janeiro. Amarrar a cor ao mês faria
 * um recorte de junho a julho sair com duas faixas quase iguais, se os dois meses caíssem
 * perto no ciclo — e não resolveria nada no modo por ano, onde coluna não é mês.
 */
function faixaDoMes(indice: number): string {
  return `faixa-mes-${(indice % 4) + 1}`;
}

/**
 * A célula sem valor: um traço CENTRALIZADO (15/10/2026). Encostado à direita, como o
 * número, ele parecia um sinal de menos solto; no meio da célula lê como "não se aplica".
 * Bloco próprio porque a célula carrega `text-right`, e `cn` não resolve conflito de classe.
 */
function Traco() {
  return <span className="block text-center text-[var(--text-muted)]">—</span>;
}

/**
 * "Selecionar todas" as contas à vista (06/11/2026). Três estados: nenhuma, algumas — o
 * traço do `indeterminate`, que só existe por JavaScript — e todas. Clicar com algumas
 * marcadas marca todas, como numa planilha; com todas, desmarca.
 */
function SelecionarTodas({
  marcadas,
  total,
  onMudar,
}: {
  marcadas: number;
  total: number;
  onMudar: (marcar: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const todas = marcadas > 0 && marcadas === total;

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = marcadas > 0 && !todas;
  }, [marcadas, todas]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={todas}
      onChange={() => onMudar(!todas)}
      aria-label={
        todas
          ? "Desmarcar todas as contas"
          : "Selecionar todas as contas à vista"
      }
      className="selecao-da-linha nao-imprime shrink-0"
    />
  );
}

/**
 * A linha tem o que exportar: detalhamento (a conta) ou composição (o totalizador, desde
 * 06/11/2026). A mesma condição para o checkbox, o "selecionar todas" e o botão direito.
 */
function exportavel(l: LinhaDre): boolean {
  return !!l.detalhe || (l.composicao ?? []).length > 0;
}

function Th({
  className,
  title,
  aEsquerda,
  children,
}: {
  className?: string;
  title?: string;
  /** Só a Descrição. Prop, e não `text-left` na classe: `cn` não resolve conflito. */
  aEsquerda?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <th
      title={title}
      className={cn(
        "px-[var(--celula-x)] py-[var(--celula-y)] text-[length:var(--fs-rotulo)] font-medium tracking-[0.14em] text-[var(--text-muted)] uppercase",
        // Títulos das colunas CENTRALIZADOS (15/10/2026); só a Descrição à esquerda.
        aEsquerda ? "text-left" : "text-center",
        className,
      )}
    >
      {children}
    </th>
  );
}

function Linha({
  comFornecedor,
  linha,
  indice,
  foraDoBloco,
  maiorAv,
  multiMes,
  mostrarMeses,
  naFaixa,
  soPapel,
  blocoNoFim,
  mostrarAv,
  mostrarAh,
  variacaoNoFim,
  periodos,
  modo,
  arrastando,
  indicadorAcima,
  indicadorAbaixo,
  onArrastarInicio,
  onArrastarSobre,
  onSoltar,
  onArrastarFim,
  onTeclado,
  onMenu,
  onDetalhe,
  provisionadoNoMes,
  provisionadoNoFim,
  percentuaisRp,
  onDetalheProvisionado,
  confirmadoNoMes,
  confirmadoNoFim,
  onDetalheParte,
  mostrarPunho,
  codigo,
  selecao,
}: {
  linha: LinhaDre;
  indice: number;
  /** O punho ⠿ de mover aparece — "Mover linhas" no menu Exibição (06/11/2026). */
  mostrarPunho: boolean;
  /** O código da linha, ou o traço — `null` com "Códigos" desligado (10/11/2026). */
  codigo: string | null;
  /**
   * O checkbox de seleção da linha — "Selecionar linhas" no menu Exibição (06/11/2026).
   * `null` com a opção desligada; `marcada: null` numa linha que não abre detalhamento
   * (totalizador), que ganha só o espaço vazio, para os nomes continuarem alinhados.
   */
  selecao: { marcada: boolean | null; onAlternar: () => void } | null;
  /** A conta soma num total diferente do que o cadastro lhe deu. */
  foraDoBloco: boolean;
  maiorAv: number;
  comFornecedor: boolean;
  multiMes: boolean;
  /** Os meses aparecem — some com "Só o Total". */
  mostrarMeses: boolean;
  /** O mês de índice `i` está na faixa desta tabela — ver `TabelaDre.faixa`. */
  naFaixa: (i: number) => boolean;
  /** Tabela só do papel: a linha sai sem `data-chave`. */
  soPapel: boolean;
  /** O bloco do fim aparece — some com "Sem a coluna Total". */
  blocoNoFim: boolean;
  /** As colunas de analise que a barra de controles deixou ligadas. */
  mostrarAv: boolean;
  mostrarAh: boolean;
  /** O bloco final desta linha é variação em vez de total. */
  variacaoNoFim: boolean;
  /** As colunas e o modo, para a variação saber separar os dois lados da comparação. */
  periodos: PeriodoDre[];
  modo: ModoPeriodo;
  arrastando: boolean;
  indicadorAcima: boolean;
  indicadorAbaixo: boolean;
  onArrastarInicio: () => void;
  onArrastarSobre: (destino: number) => void;
  onSoltar: (destino: number) => void;
  onArrastarFim: () => void;
  onTeclado: (direcao: -1 | 1) => void;
  /** Botão direito na descrição: abre o menu de ações da linha nesse ponto da tela. */
  onMenu: (x: number, y: number) => void;
  /** `null` no bloco TOTAL: detalha o periodo inteiro. */
  onDetalhe: ((mesAno: string | null) => void) | null;
  /** O mês ganha Provisionado e Total — decidido na tabela, para cabeçalho e corpo baterem. */
  provisionadoNoMes: (p: PeriodoDre) => boolean;
  provisionadoNoFim: boolean;
  /**
   * %AV e %AH sobre R + P (o Provisionado está ligado): a linha já chega com os percentuais
   * trocados, e a COR do %AH passa a julgar pelo Total (R + P). Ver
   * `lib/percentuaisComProvisionado.ts`.
   */
  percentuaisRp: boolean;
  /** Os títulos em aberto da célula. `null` em totalizador. */
  onDetalheProvisionado: ((mesAno: string | null, ambos?: boolean) => void) | null;
  /** O mês ganha o Vl. Confirmado (checkbox "Confirmados", 24/11/2026). */
  confirmadoNoMes: (p: PeriodoDre) => boolean;
  confirmadoNoFim: boolean;
  /** Só os pagos ou só os confirmados da célula. `null` em totalizador. */
  onDetalheParte: ((mesAno: string | null, parte: "pagos" | "confirmados") => void) | null;
}) {
  // Metade de cima da linha solta antes dela; metade de baixo, depois.
  const destinoDoPonteiro = (e: React.DragEvent<HTMLTableRowElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientY - r.top > r.height / 2 ? indice + 1 : indice;
  };

  const nome = linha.descricao.trim();
  // De onde sai a cor do %AH: o Total (R + P) quando os percentuais são sobre R + P.
  const sentido = sentidoDaLinha(linha, percentuaisRp);

  return (
    <tr
      /**
       * A identidade da linha no DOM, para a exportação saber **a ordem e a seleção que
       * estão na tela** — a pessoa pode ter arrastado linhas e escondido as zeradas.
       *
       * Ler isto do DOM em vez de levantar o estado da ordem para a página é a troca
       * deliberada: a alternativa era mover o `useOrdemSalva` e o cálculo de visíveis para
       * fora deste componente, refatorando o dono de três estados para servir a um botão.
       * O DOM já é a fonte que a impressão usa — ela imprime o que está renderizado —, e
       * assim o Excel e o papel não têm como discordar.
       */
      data-chave={soPapel ? undefined : linha.chaveOrdem}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        onArrastarSobre(destinoDoPonteiro(e));
      }}
      onDrop={(e) => {
        e.preventDefault();
        onSoltar(destinoDoPonteiro(e));
      }}
      className={cn(
        "border-b border-[var(--border)] transition-colors duration-[var(--dur-instant)]",
        // Faixa zebrada: transparente no modo padrão, sutil no ampliado. Serve para
        // o olho não pular de linha ao atravessar uma tabela larga.
        "odd:bg-[var(--zebra)]",
        // O realce do ponteiro mora no CSS, no bloco A LINHA SOB O PONTEIRO: ele precisa
        // alcançar a coluna fixa e o bloco de total, que têm fundo próprio, e um utilitário
        // de `background-color` na linha não chega lá.
        linha.totalizadora && "linha-totalizadora bg-[var(--surface-2)]",
        // RESULTADO OPERACIONAL e LUCRO LIQUIDO são os dois resultados do DRE: borda grossa
        // em cima e embaixo, para se destacarem dos outros totalizadores (15/10/2026).
        (linha.papel === "resultado-operacional" ||
          linha.papel === "lucro-liquido") &&
          "linha-resultado",
        arrastando && "linha-arrastando",
        indicadorAcima && "alvo-acima",
        indicadorAbaixo && "alvo-abaixo",
      )}
    >
      {/* Punho, marcador, nome e selos na MESMA célula: ela é a única coluna fixa.
          Duas colunas fixas teriam que concordar até o pixel sobre onde uma termina
          e a outra começa, e não concordavam. Ver o bloco TABELA COM CABEÇALHO E
          DESCRIÇÃO FIXOS em globals.css. */}
      <td
        className={cn(CELULA, "celula-descricao pl-2")}
        onContextMenu={(e) => {
          e.preventDefault();
          // Pela tecla de menu do teclado o evento vem sem coordenada (0, 0): o menu abre
          // então junto da própria célula.
          if (e.clientX === 0 && e.clientY === 0) {
            const r = e.currentTarget.getBoundingClientRect();
            onMenu(r.left + 24, r.bottom);
          } else {
            onMenu(e.clientX, e.clientY);
          }
        }}
      >
        <div className="flex items-center gap-2">
          {codigo !== null && (
            <span
              className="codigo-da-linha"
              title={
                codigo === "—"
                  ? "Linha calculada: sem código"
                  : `Código ${codigo}`
              }
            >
              {codigo}
            </span>
          )}
          {/* LINHA CALCULADA NÃO SE MOVE — desde 15/09/2026.

              Elas são as âncoras que definem os blocos: onde uma conta está em relação a
              elas é o que decide de que total ela participa. Movê-las redefiniria todos os
              blocos de uma vez, com efeito grande demais para um arraste.

              O espaço continua reservado, e vazio. Sem ele, o nome dessas linhas saltaria
              24px para a esquerda e a coluna fixa perderia o alinhamento — logo nas linhas
              que o olho usa como referência ao descer a tabela.

              A LINHA PRESA A OUTRA também não (22/12/2026): ela acompanha a de cima. */}
          {/* A SELEÇÃO, antes do punho (06/11/2026, pedido do Gabriel): para exportar o
              detalhamento de várias linhas num zip só. Só a linha que abre detalhamento tem
              o que exportar; as outras ganham o espaço vazio, e os nomes não saltam. */}
          {selecao &&
            (selecao.marcada === null ? (
              <span aria-hidden className="selecao-vazia shrink-0" />
            ) : (
              <input
                type="checkbox"
                checked={selecao.marcada}
                onChange={selecao.onAlternar}
                aria-label={`Selecionar ${nome} para exportar o detalhamento`}
                className="selecao-da-linha nao-imprime shrink-0"
              />
            ))}

          {!mostrarPunho ? null : linha.logoAbaixoDe ? (
            <span aria-hidden className="puxador-vazio shrink-0" />
          ) : (
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                // Firefox só inicia o arraste se houver dado no `dataTransfer`.
                e.dataTransfer.setData("text/plain", linha.chaveOrdem);
                const tr = e.currentTarget.closest("tr");
                if (tr) e.dataTransfer.setDragImage(tr, 24, 12);
                onArrastarInicio();
              }}
              onDragEnd={onArrastarFim}
              onKeyDown={(e) => {
                if (!e.altKey) return;
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  onTeclado(-1);
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  onTeclado(1);
                }
              }}
              aria-label={`Mover ${nome}. Alt com seta para cima ou para baixo.`}
              className="puxador shrink-0"
            >
              <span aria-hidden>⠿</span>
            </button>
          )}

          {/* A cor do EPCPARDRE é informação que o contador já reconhece: vira marcador
              fino, não fundo colorido que brigaria com o tema escuro. */}
          <span
            aria-hidden
            className="h-4 w-[3px] shrink-0 rounded-full"
            style={{ background: linha.cor ?? "transparent" }}
          />
          <span
            className={cn(
              // O NOME QUEBRA, NA TELA COMO NO PAPEL (29/10/2026, pedido do Gabriel). Antes
              // a coluna tinha 32rem para o nome caber inteiro numa linha, e o que passasse
              // era cortado com reticências: a descrição comia um terço da tela. Agora ela
              // é estreita (`largura-da-descricao`, globals.css) e o nome longo desce para
              // a linha de baixo. `break-words` só parte uma palavra que sozinha não caiba.
              "descricao-conta min-w-0 break-words",
              linha.totalizadora
                ? "font-bold text-[var(--text-primary)]"
                : "text-[var(--text-secondary)]",
              // Linha informativa recua em vez de desbotar. Reduzir opacidade seria
              // reduzir contraste — o oposto do que a leitura ampliada existe para
              // resolver. O recuo e o selo já distinguem.
              !linha.calculada && linha.naoSoma && "pl-3",
            )}
            title={linha.descricao}
          >
            {nome}
          </span>
          {linha.naoSoma && <SeloInformativo />}
          {foraDoBloco && <SeloForaDoBloco />}
        </div>
      </td>

      {mostrarMeses && linha.valores.map((v, i) => naFaixa(i) && (
        <BlocoMes
          key={v.mesAno}
          faixa={faixaDoMes(i)}
          valor={v.valor}
          av={v.percentualAv}
          // A célula do %AV vira participação na linha das RECEITAS LIQUIDAS, quando há
          // fornecedor filtrado — o P.23,852% da 9815. Ver `BarraAv`.
          participacao={comFornecedor && linha.papel === "receitas-liquidas"}
          ah={v.percentualAh}
          mostrarAv={mostrarAv}
          mostrarAh={mostrarAh}
          totalDaLinha={sentido}
          maiorAv={maiorAv}
          destaque={linha.totalizadora}
          onDetalhe={onDetalhe ? () => onDetalhe(v.mesAno) : null}
          comProvisionado={periodos.some((p) => p.mesAno === v.mesAno && provisionadoNoMes(p))}
          provisionado={v.provisionado}
          onDetalheProvisionado={
            onDetalheProvisionado ? () => onDetalheProvisionado(v.mesAno) : null
          }
          onDetalheRp={
            onDetalheProvisionado ? () => onDetalheProvisionado(v.mesAno, true) : null
          }
          comConfirmado={periodos.some((p) => p.mesAno === v.mesAno && confirmadoNoMes(p))}
          confirmado={v.confirmado}
          onDetalheParte={onDetalheParte ? (parte) => onDetalheParte(v.mesAno, parte) : null}
        />
      ))}

      {blocoNoFim &&
        (variacaoNoFim ? (
          <BlocoVariacao
            valores={linha.valores}
            periodos={periodos}
            modo={modo}
            totalDaLinha={linha.total.valor}
            destaque={linha.totalizadora}
          />
        ) : (
          <BlocoMes
            valor={linha.total.valor}
            av={linha.total.percentualAv}
            participacao={comFornecedor && linha.papel === "receitas-liquidas"}
            mostrarAv={mostrarAv}
            mostrarAh={mostrarAh}
            // A soma dos %AH das colunas desta linha — ver `somaDosAh`. Sai daqui, e não
            // da API, porque é dos valores QUE ESTÃO NA TELA: reordenar linhas refaz os
            // %AH, e a soma tem de acompanhar o que o olho vê.
            ah={somaDosAh(linha.valores)}
            media={linha.total.media}
            maiorAv={maiorAv}
            totalDaLinha={sentido}
            destaque={linha.totalizadora}
            onDetalhe={onDetalhe ? () => onDetalhe(null) : null}
            comProvisionado={provisionadoNoFim}
            provisionado={linha.total.provisionado}
            onDetalheProvisionado={
              onDetalheProvisionado ? () => onDetalheProvisionado(null) : null
            }
            onDetalheRp={
              onDetalheProvisionado
                ? () => onDetalheProvisionado(null, true)
                : null
            }
            comConfirmado={confirmadoNoFim}
            confirmado={linha.total.confirmado}
            onDetalheParte={onDetalheParte ? (parte) => onDetalheParte(null, parte) : null}
            total
          />
        ))}
    </tr>
  );
}

function BlocoMes({
  faixa,
  valor,
  av,
  ah,
  media,
  mostrarAv,
  mostrarAh,
  maiorAv,
  destaque,
  total,
  totalDaLinha,
  onDetalhe,
  participacao,
  comProvisionado,
  provisionado,
  onDetalheProvisionado,
  onDetalheRp,
  comConfirmado,
  confirmado,
  onDetalheParte,
}: {
  /** A classe da cor do mês (`faixa-mes-N`), aplicada a todas as células dele. */
  faixa?: string;
  valor: number;
  av: number | null;
  /** Ver `BarraAv`: a célula do %AV vira `P.xx,xxx%` na linha das RECEITAS LIQUIDAS. */
  participacao?: boolean;
  ah?: number | null;
  media?: number;
  /** A coluna `AV %` aparece — a barra com o percentual. */
  mostrarAv: boolean;
  mostrarAh?: boolean;
  maiorAv: number;
  destaque: boolean;
  total?: boolean;
  /**
   * O total da linha no período, de onde sai o sentido do `%AH`.
   *
   * Vem o total, e não o valor desta coluna: uma conta que oscila de sinal entre dois meses
   * trocaria de cor no meio da tabela se cada coluna se julgasse sozinha.
   */
  totalDaLinha: number;
  onDetalhe: (() => void) | null;
  /** Esta coluna desenha Provisionado e Total. */
  comProvisionado?: boolean;
  /** O aberto da célula; `null` deixa as duas células vazias (linha calculada). */
  provisionado?: number | null;
  onDetalheProvisionado?: (() => void) | null;
  /** O Total (R + P) da célula: pagos e em aberto juntos. */
  onDetalheRp?: (() => void) | null;
  /** Esta coluna separa o Vl. Confirmado do Vl. Realizado (checkbox "Confirmados"). */
  comConfirmado?: boolean;
  /** Quanto do `valor` é confirmado não pago; `null` na linha que não tem (receita, CMV). */
  confirmado?: number | null;
  /** Os lançamentos de uma PARTE do realizado: só os pagos, ou só os confirmados. */
  onDetalheParte?: ((parte: "pagos" | "confirmados") => void) | null;
}) {
  // Totalizador em NEGRITO, e não semibold — pedido de 15/10/2026: o resultado tem de saltar
  // da coluna sem precisar ler a descrição.
  const celula = cn(
    CELULA,
    "whitespace-nowrap tabular",
    destaque && "font-bold",
  );
  // O SINAL EM COR, dos dois lados (15/10/2026): negativo vermelho, positivo verde, zero
  // apagado. Antes só o negativo tinha cor, e o positivo saía na cor do texto.
  const corValor = (v: number) =>
    v < 0
      ? "text-[var(--negative)]"
      : v === 0
        ? "text-[var(--text-muted)]"
        : "text-[var(--positive)]";
  // A cor do mês desce pela coluna inteira — ver FAIXA DE COR POR COLUNA em globals.css.
  const f = total ? undefined : faixa;

  // As parcelas da célula — ver `lib/confirmados.ts`. Com "Confirmados" desligado, o
  // `realizado` é o próprio `valor` e o resto é como sempre foi.
  const partes = partesDaCelula(valor, confirmado, provisionado, !!comConfirmado, !!comProvisionado);
  // Com o Vl. Confirmado ao lado, a célula Vl. Realizado é SÓ o pago, e o duplo clique nela
  // tem de listar só os pagos — senão o rodapé não fecharia com ela. O totalizador não tem
  // `onDetalheParte`: a composição dele soma o valor de sempre (pago + confirmado), que aí é o
  // Total (R + C) — é lá que ela abre, e não numa célula com a qual não fecharia.
  const abreValor =
    partes.confirmado === null ? onDetalhe : onDetalheParte ? () => onDetalheParte("pagos") : null;
  const classeInterna = cn(celula, "col-interna text-right", f, total && "bg-[var(--surface-2)]");

  return (
    <>
      {/* Duplo clique, como na 9815. Só nas linhas que abrem detalhamento — o servidor
          é quem diz quais, no campo `detalhe` da linha. */}
      <td
        onDoubleClick={abreValor ?? undefined}
        className={cn(
          celula,
          "text-right",
          corValor(partes.realizado),
          // Toda célula de Valor abre um bloco — de cada mês e do total.
          "col-bloco",
          f,
          total && "bg-[var(--surface-2)]",
          abreValor && "tem-detalhe",
        )}
      >
        {abreValor ? (
          // O botão existe para o teclado: duplo clique não tem equivalente sem mouse, e
          // sem ele a tela inteira ficaria fora de alcance de quem navega por tabulação.
          <button
            type="button"
            onClick={abreValor}
            title={partes.confirmado !== null ? "Ver os lançamentos pagos" : "Ver de onde vem este valor"}
            className="valor-clicavel"
          >
            {formatarValor(partes.realizado)}
          </button>
        ) : (
          formatarValor(partes.realizado)
        )}
      </td>

      {/* Logo depois do Valor, na mesma ordem do cabeçalho (ColunasCabecalho): Vl. Confirmado,
          Provisionado e o Total do que estiver na tela. */}
      {comConfirmado && (
        <CelulaDeDinheiro
          valor={partes.confirmado}
          classe={classeInterna}
          corValor={corValor}
          // Zero confirmado daria uma lista vazia: não abre.
          onDetalhe={
            onDetalheParte && partes.confirmado !== null && partes.confirmado !== 0
              ? () => onDetalheParte("confirmados")
              : null
          }
          titulo="Ver os títulos confirmados ainda não pagos"
        />
      )}
      {comProvisionado && (
        <CelulaDeDinheiro
          valor={partes.provisionado}
          classe={classeInterna}
          corValor={corValor}
          // O detalhe só abre quando há o que listar: zero em aberto daria uma tela vazia.
          onDetalhe={
            onDetalheProvisionado && partes.provisionado !== null && partes.provisionado !== 0
              ? onDetalheProvisionado
              : null
          }
          titulo="Ver os títulos em aberto"
        />
      )}
      {(comConfirmado || comProvisionado) && (
        <CelulaDeDinheiro
          valor={partes.total}
          classe={classeInterna}
          corValor={corValor}
          // O TOTAL ABRE TODOS OS LADOS QUE SOMA (16/10/2026): com o Provisionado, os pagos, os
          // confirmados e os em aberto; só com os Confirmados, o realizado inteiro — pagos e
          // confirmados, a lista de sempre do Vl. Realizado.
          onDetalhe={
            partes.total === null
              ? null
              : comProvisionado
                ? (onDetalheRp ?? null)
                : // Total (R + C) é o valor de sempre: abre o que o Valor abria — a lista de
                  // pagos e confirmados na conta, a composição no totalizador.
                  (onDetalhe ?? null)
          }
          titulo={
            comProvisionado
              ? "Ver os lançamentos pagos e os títulos em aberto"
              : "Ver os lançamentos pagos e os confirmados"
          }
        />
      )}

      {mostrarAv && (
        <td
          className={cn(
            CELULA,
            "col-interna",
            f,
            total && "bg-[var(--surface-2)]",
          )}
        >
          <BarraAv
            percentual={av}
            maior={maiorAv}
            participacao={participacao}
          />
        </td>
      )}

      {total ? (
        <>
          <td
            className={cn(
              celula,
              "col-interna bg-[var(--surface-2)] text-right",
              corValor(media ?? 0),
            )}
          >
            {formatarValor(media ?? 0)}
          </td>
          {mostrarAh && (
            <td
              className={cn(
                celula,
                "col-interna bg-[var(--surface-2)] text-right",
              )}
            >
              {/* O MESMO componente das colunas de mês, e de propósito: a soma é um %AH
                  como os outros, e lê-la com outra cor ou outro sinal faria o olho
                  procurar uma diferença que não existe. */}
              <Variacao percentual={ah ?? null} valorDaLinha={totalDaLinha} />
            </td>
          )}
        </>
      ) : mostrarAh ? (
        <td className={cn(celula, "col-interna text-right", f)}>
          <Variacao percentual={ah ?? null} valorDaLinha={totalDaLinha} />
        </td>
      ) : null}
    </>
  );
}

/**
 * Uma célula de dinheiro depois do Valor: Vl. Confirmado, Provisionado ou o Total do que
 * estiver na tela (competência — 14/10/2026 o Provisionado, 24/11/2026 o Confirmado).
 *
 * <b>Cada uma abre a própria lista</b> com duplo clique: o Confirmado, os títulos confirmados
 * ainda não pagos; o Provisionado, os em aberto — é por ele que se cobra quem lançou e não
 * pagou —; o Total, todos os lados que ele soma, com a coluna Situação dizendo de onde veio
 * cada um e o rodapé fechando com a célula (16/10/2026).
 *
 * <b>`null` é o traço</b>: receita, deduções, CMV e LUCRO BRUTO não têm conta a pagar. Em
 * branco parecia célula esquecida, e "0,00" afirmaria um zero que não existe — o MESMO traço
 * do %AV e do %AH quando não há valor (pedido de 14/10/2026).
 */
function CelulaDeDinheiro({
  valor,
  classe,
  corValor,
  onDetalhe,
  titulo,
}: {
  valor: number | null;
  classe: string;
  corValor: (v: number) => string;
  onDetalhe: (() => void) | null;
  /** O que o clique mostra — vai no `title` do botão. */
  titulo: string;
}) {
  if (valor === null) {
    return (
      <td className={classe}>
        <Traco />
      </td>
    );
  }

  return (
    <td
      onDoubleClick={onDetalhe ?? undefined}
      className={cn(classe, corValor(valor), onDetalhe && "tem-detalhe")}
    >
      {onDetalhe ? (
        <button type="button" onClick={onDetalhe} title={titulo} className="valor-clicavel">
          {formatarValor(valor)}
        </button>
      ) : (
        formatarValor(valor)
      )}
    </td>
  );
}

/**
 * `%AV` como número e como proporção.
 *
 * Análise vertical é proporção por definição, e uma coluna de percentuais esconde
 * justamente o que deveria mostrar. A barra devolve a leitura de relevância que a grade
 * do Winthor não dava, sem tirar o número de quem confere.
 */
function BarraAv({
  percentual,
  maior,
  participacao,
}: {
  percentual: number | null;
  maior: number;
  /**
   * <b>Esta célula deixou de ser análise vertical e virou PARTICIPAÇÃO.</b>
   *
   * Só acontece na linha `RECEITAS LIQUIDAS` com fornecedor filtrado. Aquela célula marca
   * 100,000 em todo DRE — é a base de si mesma —, e é por ser previsível que a 9815 a
   * aproveita para contar outra coisa: quanto o fornecedor representa na receita da filial.
   * Ela escreve `P.23,852%`, e nós escrevemos igual.
   *
   * <b>Sem a barra.</b> A barra compara a linha com a maior da coluna, e participação não é
   * isso — desenhá-la aqui convidaria a uma leitura que o número não sustenta.
   */
  participacao?: boolean;
}) {
  if (percentual === null) {
    return <Traco />;
  }

  if (participacao) {
    return (
      <div
        className="flex flex-col items-end gap-0.5"
        title="Participação do fornecedor na receita líquida da filial"
      >
        <span className="tabular text-[length:var(--fs-apoio)] font-semibold text-[var(--primary)]">
          <span className="so-na-tela">P.{formatarPercentual(percentual)}</span>
          <span className="so-no-papel">
            P.{formatarPercentual(percentual, 1)}
          </span>
        </span>
      </div>
    );
  }

  const magnitude = Math.abs(percentual);
  const base = magnitude >= 100 ? 100 : maior;
  const largura = Math.min(100, (magnitude / base) * 100);

  return (
    <div className="flex flex-col items-end gap-0.5">
      {/* Mesmo par do `%AH`: três casas na tela, uma no papel. Ver `Variacao`. */}
      <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
        <span className="so-na-tela">{formatarPercentual(percentual)}</span>
        <span className="so-no-papel">{formatarPercentual(percentual, 1)}</span>
      </span>
      {/* A classe existe para a impressão poder apagar a barra: no papel ela é
          decoração que custa uma linha de altura por célula, e o número está do lado. */}
      <span
        aria-hidden
        className="barra-av w-full overflow-hidden rounded-full bg-[var(--surface-3)]"
        style={{ height: "var(--barra-av-h)" }}
      >
        <span
          className="block h-full rounded-full transition-[width] duration-[var(--dur-normal)]"
          style={{
            width: `${largura}%`,
            background: percentual < 0 ? "var(--negative)" : "var(--primary)",
            opacity: magnitude >= 100 ? 1 : 0.7,
          }}
        />
      </span>
    </div>
  );
}

/**
 * `%AH` — variação sobre o mês anterior. Verde sobe, vermelho desce, sem seta:
 * o sinal já diz a direção e a seta só competiria com ele.
 *
 * **Duas grafias do mesmo número, e o CSS escolhe qual sai.** Na tela, três casas como a
 * 9815; no papel, inteiro — `19,474` viram `19`, quatro caracteres a menos numa coluna que
 * se repete a cada mês.
 *
 * Os dois textos vão no DOM em vez de um estado trocado no `beforeprint`. Aquele evento é
 * onde a impressão já nos enganou uma vez, e um `Ctrl+P` direto não espera por re-render:
 * com os dois presentes, o que sai no papel não depende de nada acontecer na hora certa.
 */
/**
 * A variação sobre a coluna anterior.
 *
 * **A cor julga o efeito no resultado, não o sinal do número** — ver `lerVariacao`. Até
 * 11/09/2026 esta célula pintava de vermelho tudo que fosse negativo, e com isso dizia que
 * devolução caindo era má notícia. A 9815 sempre fez o contrário, e é o comportamento dela
 * que vale aqui.
 *
 * O sinal continua no número: a cor diz se é bom, o sinal diz para onde foi. São duas
 * informações diferentes e a célula mostra as duas.
 */
function Variacao({
  percentual,
  valorDaLinha,
}: {
  percentual: number | null;
  /** O total da linha no período — é dele que sai o sentido. */
  valorDaLinha: number;
}) {
  if (percentual === null) {
    return <Traco />;
  }

  const leitura = lerVariacao(percentual, valorDaLinha);

  return (
    <span
      // A frase existe para quem não distingue as cores: o sinal do número mostra a
      // direção, nunca o juízo, e sem ela `(9,778)` lido em cinza diz o oposto do que a
      // célula quer dizer.
      title={descreverVariacao(leitura)}
      className={
        leitura === "favoravel"
          ? "text-[var(--positive)]"
          : leitura === "desfavoravel"
            ? "text-[var(--negative)]"
            : "text-[var(--text-muted)]"
      }
    >
      {percentual > 0 ? "+" : ""}
      <span className="so-na-tela">{formatarPercentual(percentual)}</span>
      <span className="so-no-papel">{formatarPercentual(percentual, 1)}</span>
    </span>
  );
}

/**
 * A 9815 escreve `NÃO SOMA` nestas linhas. Aqui elas são marcadas como **informativo**:
 * diz a mesma coisa pelo lado do que a linha é, e não pelo que ela deixa de fazer.
 * O cadastro e a regra continuam idênticos — muda só a palavra na tela.
 */
/**
 * O selo das linhas que não somam.
 *
 * **Duas grafias, e a tela escolhe.** Em celular a palavra inteira ocupava mais que o nome
 * que ela qualifica: numa coluna de 188px, `(-) ST` era empurrado para duas linhas com o
 * selo no meio. `INFO` diz o mesmo em quatro letras, e o `title` guarda a frase completa
 * para quem passar o ponteiro ou usar leitor de tela.
 *
 * O texto acessível é sempre o longo — quem ouve a tela não deve receber a abreviação.
 */
/**
 * A conta está somando num bloco que não é o do cadastro.
 *
 * **Na tela, a palavra; no papel, um asterisco.** Não é economia de espaço por si — é que no
 * papel a coluna de descrição não tem `title` nem hover, e um selo que ninguém pode
 * interrogar precisa ser explicado em algum lugar. O asterisco com legenda no alto é a
 * convenção que quem lê balanço já conhece, e custa um caractere em vez de doze na coluna
 * mais apertada da folha. `FB` foi considerado e descartado: é uma sigla que só quem
 * escreveu entende, e não tem para onde apontar.
 *
 * A cor é a do `--primary`, não a do aviso: mover uma conta é a funcionalidade da tela, não
 * um deslize. Quem fala em tom de alerta é o `INFORMATIVO`, que marca uma linha que **não
 * soma em lugar nenhum** — as duas podem aparecer juntas, e precisam ser distinguíveis.
 */
function SeloForaDoBloco() {
  return (
    <>
      <span
        title="Esta conta foi movida: ela soma no total abaixo dela, não no que o cadastro lhe deu"
        className="so-na-tela shrink-0 rounded-[var(--radius-sm)] bg-[var(--primary-glow)] px-1.5 py-0.5 text-[length:var(--fs-rotulo)] font-semibold tracking-[0.1em] text-[var(--primary)] uppercase"
      >
        <span className="sr-only">Movida para outro bloco</span>
        <span aria-hidden className="selo-longo">
          Fora do bloco
        </span>
        {/* Numa coluna de 188px, `Fora do bloco` empurra o nome da conta para duas linhas. */}
        <span aria-hidden className="selo-curto">
          Fora
        </span>
      </span>
      <span aria-hidden className="so-no-papel shrink-0 font-semibold">
        *
      </span>
    </>
  );
}

function SeloInformativo() {
  return (
    <span
      title="Informativo — fora dos totalizadores na posição original; movida, soma no total abaixo dela"
      className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--warning-glow)] px-1.5 py-0.5 text-[length:var(--fs-rotulo)] font-semibold tracking-[0.1em] text-[var(--warning)] uppercase"
    >
      <span className="sr-only">Informativo</span>
      <span aria-hidden className="selo-longo">
        Informativo
      </span>
      <span aria-hidden className="selo-curto">
        Info
      </span>
    </span>
  );
}
