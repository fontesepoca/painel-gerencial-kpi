"use client";

import { use, useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { CorpoDoDetalhe, FiltroDeBaixas } from "@/components/dre-gerencial/ModalDetalhe";
import { FolhaDaImpressao } from "@/components/dre-gerencial/impressao";
import { MenuExportar } from "@/components/dre-gerencial/MenuExportar";
import { useExportarDetalhe } from "@/hooks/useExportarDetalhe";
import { daBaseDaSessao, recuperar, type DetalheAberto } from "@/lib/detalheAberto";
import { useSessao } from "@/hooks/useSessao";
import { definirOcultarBaixas } from "@/hooks/useOcultarBaixas";
import { folhaDoDetalhe } from "@/lib/folhaDoDetalhe";
import { useEscalaDeImpressao } from "@/hooks/useEscalaDeImpressao";
import { dataHoraBr, paraBr } from "@/lib/periodos";

/**
 * O detalhamento numa página inteira, em vez do diálogo.
 *
 * Pedido do Gabriel em 03/09/2026: com 15 mil clientes ou 6 mil lançamentos, o modal
 * empresta uma janela dentro da janela, e quem vai passar meia hora lendo aquilo quer a
 * tela toda — com endereço próprio, botão de voltar do navegador e impressão direta.
 *
 * **Não consulta nada.** O detalhamento chega pela memória do navegador, guardado quando o
 * modal abriu — ver `lib/detalheAberto.ts`. Uma página que refizesse a consulta ao ser
 * aberta cobraria de 8 s a 2 minutos para mostrar exatamente os mesmos números que já
 * estavam na tela anterior.
 *
 * `params` é uma Promise nesta versão do Next, e em componente de cliente se lê com `use`.
 */
export default function DetalhePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  /**
   * `undefined` enquanto ninguém procurou, `null` quando procurou e não achou.
   *
   * **A busca só pode acontecer depois da hidratação.** No servidor não existe `Map` do
   * navegador nem `localStorage`: ler durante o render faz o servidor desenhar "não está
   * mais aqui" e o cliente desenhar a tabela, e o React reclama de HTML divergente. Foi
   * exatamente o que aconteceu na primeira versão disto — mesma armadilha que o
   * `TemaProvider` documenta.
   *
   * <b>`useSyncExternalStore` e não `useState` + efeito.</b> Era assim até 16/09/2026, e o
   * lint do React 19 apontava com razão: `setState` dentro de efeito provoca um segundo
   * render logo depois do primeiro. Aqui isso significava a página piscar "não está mais
   * aqui" antes de mostrar o detalhamento.
   *
   * O snapshot é estável porque `recuperar` guarda o objeto num `Map` — chamadas repetidas
   * devolvem a MESMA referência. Sem isso, `JSON.parse` criaria um objeto novo a cada render
   * e o React entraria em laço infinito achando que o valor mudou.
   */
  const detalhe = useSyncExternalStore<DetalheAberto | null | undefined>(
    // O detalhamento não muda depois de guardado: quem o escreve é a outra aba, antes desta
    // existir. Nada para assinar.
    () => () => {},
    () => recuperar(id),
    () => undefined,
  );

  /**
   * `?imprimir=1` abre o diálogo de impressão sozinho — é assim que o botão Imprimir do
   * modal chega aqui, e sem isto a pessoa clicaria em imprimir e teria que clicar de novo.
   *
   * **Uma vez só.** O `disparado` guarda contra o segundo render: sem ele, cada troca de
   * estado reabriria o diálogo, e imprimir é ação que ninguém quer repetida.
   */
  const disparado = useRef(false);
  const querImprimir = useSearchParams().get("imprimir") === "1";

  /**
   * A seção que carrega a tipografia da impressão. A escala é medida na hora de imprimir —
   * nenhuma escala fixa acerta, porque a largura depende do conteúdo da consulta.
   */
  const folha = detalhe ? folhaDoDetalhe(detalhe.dados.tipo) : "a3-deitada";
  const secao = useRef<HTMLElement | null>(null);
  useEscalaDeImpressao(secao, detalhe != null);

  const { exportar, exportando, erro: erroExportar } = useExportarDetalhe();
  const sessao = useSessao();

  // O checkbox "Ocultar baixas estornadas e da rotina 737" abre como estava na aba de origem
  // (30/10/2026) — senão a soma daqui deixaria de fechar com a célula de lá. Ver
  // `DetalheAberto.ocultarBaixas`.
  useEffect(() => {
    if (detalhe) definirOcultarBaixas(detalhe.ocultarBaixas ?? true);
  }, [detalhe]);

  useEffect(() => {
    if (!querImprimir || disparado.current || !detalhe) return;
    disparado.current = true;
    // Um quadro de espera: sem ele o diálogo abre com a tabela ainda sendo pintada, e
    // o navegador mede a página pelo que existia antes dela.
    const t = setTimeout(() => window.print(), 100);
    return () => clearTimeout(t);
  }, [querImprimir, detalhe]);

  if (detalhe === undefined || sessao.isPending) return <Procurando />;
  if (detalhe === null) return <NaoEstaMaisAqui />;
  // FALHA FECHADA (26/10/2026): o detalhamento guardado tem de ser da base da sessão. Com a
  // troca de base sem novo login, o navegador pode guardar um da Época numa sessão do Minas
  // Rural — e esta página não refaz a consulta. Ver `daBaseDaSessao`.
  if (!daBaseDaSessao(detalhe, sessao.data?.base.id)) return <NaoEstaMaisAqui />;

  // Depois dos dois retornos acima porque só aqui `detalhe` existe — e sem hook nenhum
  // envolvido, calcular depois deles não muda a ordem de nada.
  const apuradoEm = dataHoraBr(detalhe.dados.apuradoEm);

  return (
    <AppShell trilha={["Época Analytics", "DRE Gerencial", detalhe.titulo]}>
      <FolhaDaImpressao folha={folha} />

      <div className="mx-auto flex h-full min-h-0 w-full max-w-[110rem] flex-col gap-3">
        <section
          ref={secao}
          className="flex min-h-0 flex-1 flex-col rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-card)]"
        >
          {/* O cabeçalho SAI no papel, menos o título: a data e o tempo de apuração são
              contexto de quem está na tela, e o título é o que identifica a folha depois
              de impressa. */}
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
            <div className="min-w-0">
              <h2 className="truncate text-[length:var(--fs-titulo)] font-semibold text-[var(--text-primary)]">
                {detalhe.titulo}
              </h2>
              <p className="nao-imprime mt-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {paraBr(detalhe.periodo.dataInicio)} a {paraBr(detalhe.periodo.dataFim)} ·
                apurado em {(detalhe.dados.duracaoMs / 1000).toFixed(1)} s
              </p>
              {/* No papel a data do recorte importa mais que o tempo de consulta, e sem
                  ela a folha não diz de que período é. */}
              <p className="so-no-papel mt-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
                {paraBr(detalhe.periodo.dataInicio)} a {paraBr(detalhe.periodo.dataFim)}
                {/* A hora da apuração acompanha o período, como no DRE: a base é viva, e
                    sem ela duas folhas do mesmo recorte com números diferentes não têm
                    como ser postas em ordem.

                    Fora quando falta — um detalhamento guardado no navegador antes de
                    01/10/2026 não tem o campo, e esta página abre a partir do que foi
                    guardado. Mesmo cuidado que `detalhe.filiais` já tomava. */}
                {apuradoEm !== null && <> · apurado em {apuradoEm}</>}
              </p>

              {/* As filiais aparecem NAS DUAS, tela e papel — ao contrário do DRE, onde a
                  tela normal fica com a contagem. Esta página já é a versão de tela cheia
                  do detalhamento: tem endereço próprio, é aberta para ler com calma e é
                  impressa direto, e em nenhuma dessas situações quem lê tem o filtro à
                  vista.

                  Sem o campo, nada aparece: um detalhamento guardado antes desta mudança
                  não tem o texto, e uma linha vazia com "Filiais:" seria pior do que
                  linha nenhuma. */}
              {detalhe.filiais && (
                <p className="mt-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
                  {detalhe.filiais}
                </p>
              )}
            </div>

            <div className="nao-imprime flex shrink-0 flex-wrap items-center gap-2">
              {/* No cabeçalho, como no modal: fora da área que rola. */}
              {detalhe.dados.tipo === "lancamentos" && detalhe.dados.provisionado !== true && (
                <FiltroDeBaixas />
              )}
              <MenuExportar
                onImprimir={() => window.print()}
                onExcel={() => exportar(detalhe)}
                excelOcupado={exportando}
              />
              <Voltar />
            </div>
          </header>

          {erroExportar && (
            <p
              role="status"
              className="nao-imprime border-b border-[var(--border)] px-5 py-2 text-[length:var(--fs-apoio)] text-[var(--negative)]"
            >
              {erroExportar}
            </p>
          )}

          {/* A mesma área de rolagem da tabela do DRE: cabeçalho e coluna fixos, uma barra
              só, e a altura vindo do que sobra na coluna. */}
          <div className="tabela-rolagem tabela-detalhe">
            <CorpoDoDetalhe dados={detalhe.dados} linha={detalhe.linha} />
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function Voltar() {
  return (
    <Link
      href="/dre-gerencial"
      className="flex shrink-0 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 py-2 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-[1.15em] shrink-0"
      >
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
      </svg>
      Voltar ao DRE
    </Link>
  );
}

/**
 * O instante entre o primeiro desenho e a leitura do armazenamento. Some em milissegundos:
 * não busca nada em rede, só lê memória do navegador. Existe para que o servidor e o
 * cliente desenhem a MESMA coisa no primeiro render.
 */
function Procurando() {
  return (
    <AppShell trilha={["Época Analytics", "DRE Gerencial", "Detalhamento"]}>
      <p className="px-6 py-16 text-center text-[length:var(--fs-base)] text-[var(--text-muted)]">
        Abrindo o detalhamento…
      </p>
    </AppShell>
  );
}

/**
 * O detalhamento não está mais aqui — a aba foi recarregada, ou o endereço foi aberto em outra.
 * Desde 23/12/2026 ele sai do `localStorage` na primeira leitura (ver `lib/detalheAberto.ts`), e o
 * F5 passou a cair aqui: por isso a tela diz o motivo.
 *
 * **Não dispara consulta nenhuma.** Buscar de novo aqui transformaria um link colado em
 * dois minutos de espera que ninguém pediu, e o dado voltaria de outro instante do banco,
 * podendo não ser o mesmo que a pessoa tinha na tela.
 */
function NaoEstaMaisAqui() {
  return (
    <AppShell trilha={["Época Analytics", "DRE Gerencial", "Detalhamento"]}>
      <div className="mx-auto w-full max-w-2xl rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] px-6 py-16 text-center">
        <p className="text-[length:var(--fs-base)] text-[var(--text-primary)]">
          Este detalhamento não está mais aberto.
        </p>
        <p className="mx-auto mt-3 max-w-md text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-muted)]">
          Para não ficar guardado nesta máquina, ele é apagado do navegador assim que abre, e
          recarregar a página o perde. Ela não busca nada sozinha: seria repetir uma consulta de
          minutos e trazer números de outro instante. Abra o detalhamento de novo pela aba do DRE
          ou, se ela foi fechada, apure o período outra vez.
        </p>
        <div className="mt-6 flex justify-center">
          <Voltar />
        </div>
      </div>
    </AppShell>
  );
}
