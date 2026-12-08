"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { atalhosPeriodo, paraBr, type AtalhoPeriodo } from "@/lib/periodos";
import {
  MAXIMO_DE_ANOS,
  MODOS,
  anosOferecidos,
  estimativaDeTempo,
  impedimento,
  intervalosSugeridos,
  rotuloDoModo,
  usaAnos,
  usaDatas,
  usaSegundoIntervalo,
} from "@/lib/modosDePeriodo";
import { SelecaoDeFornecedores } from "@/components/dre-gerencial/SelecaoDeFornecedores";
import {
  ANALISES,
  REGIMES,
  type Analise,
  type Filial,
  type FiltroApuracao,
  type ModoPeriodo,
  type Regime,
} from "@/types/dre-gerencial";

const ROTULO =
  "text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]";

/**
 * Quantas filiais cabem como NÚMERO no resumo antes de virar contador.
 *
 * <b>Três, medido em 02/10/2026.</b> O botão tem 128px e sobram 82 para o texto; `7, 12, 25`
 * pede 60 e cabe, e a quarta já encosta no limite.
 *
 * <b>O teto existe porque número truncado MENTE.</b> Com oito filiais o resumo pedia 169px
 * e saía `7, 27, 12, 22, 25, 34, 1…` — e aquele `1` final é o começo de `10` ou `13`.
 * Quem lê vê a filial 1, que não está no recorte. Texto cortado é informação incompleta e
 * se percebe; número cortado é informação ERRADA e não se percebe — por isso, passando do
 * teto, a contagem volta, e os códigos ficam no `title`, inteiros.
 */
const MAX_NUMEROS_NO_RESUMO = 3;

const CAMPO =
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-3 text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]";

/**
 * O MESMO CAMPO, com 8px de recuo em vez de 12 — só para os inputs de data.
 *
 * <b>Constante separada, e não `cn(CAMPO, "px-2")`.</b> No Tailwind as duas classes têm a
 * mesma especificidade, e quem vence é a ordem no CSS gerado, não a ordem na string: o
 * `px-2` escrito depois continuava perdendo para o `px-3`. Foi medido na tela — o recuo
 * seguia 12px com o `px-2` aplicado.
 *
 * <b>Os 8px importam porque a data não trunca com reticências: ela corta.</b> Em leitura
 * ampliada, `01/10/2026` pede 186px e o campo dava 173 — o que aparecia era `01/10/2` com
 * o calendário comendo o resto. Oito pixels de cada lado são a diferença entre ler a data e
 * adivinhá-la.
 */
export const CAMPO_DATA =
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-2 text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]";

/**
 * Seta dos campos que abrem lista.
 *
 * Uma só, usada nos dois: no `<select>` de análise — que perde a seta do navegador via
 * `campo-lista` em `globals.css` — e no botão de filial. Cada navegador desenha a seta
 * nativa de um jeito, e o `▾` que o filial usava antes vinha da fonte de texto: os dois
 * campos faziam a mesma coisa e não pareciam a mesma família.
 */
/** Triângulo de "executar", preenchido com a cor do texto do botão — branco quando ativo,
 *  apagado quando desabilitado. */
export function PlayIcone() {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className="size-3.5 shrink-0" fill="currentColor">
      <path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.8-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5Z" />
    </svg>
  );
}

function Seta({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className={cn(
        "size-3 shrink-0 text-[var(--text-muted)] transition-transform duration-[var(--dur-fast)] motion-reduce:transition-none",
        className,
      )}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 4.5 6 8l3.5-3.5" />
    </svg>
  );
}

export function FiltrosDre({
  filtro,
  filiais,
  carregandoFiliais,
  apurando,
  onMudar,
  onApurar,
}: {
  filtro: FiltroApuracao;
  filiais: Filial[];
  carregandoFiliais: boolean;
  apurando: boolean;
  onMudar: (filtro: FiltroApuracao) => void;
  onApurar: () => void;
}) {
  // O que impede a apuração, em texto. Aparece sob a grade em vez de ficar só como botão
  // apagado: "escolha ao menos um ano" é a diferença entre corrigir em dois segundos e
  // ficar clicando num botão que não responde.
  // O que impede a apuração, em texto. NÃO aparece aqui: uma linha de aviso sob a grade
  // empurra o botão Apurar e cresce o header — e "escolha ao menos uma filial" é o estado
  // normal de quem acabou de abrir a tela, não um erro. Quem escreve isso é o corpo da
  // página, onde há espaço; aqui ele fica no `title` do botão desabilitado.
  const motivo = impedimento(filtro);
  const podeApurar = motivo === null && !apurando;

  return (
    <>
      {/* O gabarito da grade mora em `globals.css`, na classe `.grade-filtros` —
        os mínimos foram medidos e dependem do modo de leitura. Ver o comentário lá. */}
      <section className="grade-filtros">
        <Campo rotulo="Filial">
          <SeletorFiliais
            filiais={filiais}
            carregando={carregandoFiliais}
            selecionadas={filtro.filiais}
            onMudar={(f) => onMudar({ ...filtro, filiais: f })}
          />
        </Campo>

        {/* Depois da filial e antes do regime: os três dizem QUAL recorte apurar, e o
            fornecedor é o mais novo dos três — quem não usa passa direto por ele, porque o
            campo diz "Todos os fornecedores" e não pede nada. */}
        <Campo rotulo="Fornecedor">
          <SelecaoDeFornecedores
            selecionados={filtro.fornecedores}
            onMudar={(f) => onMudar({ ...filtro, fornecedores: f })}
          />
        </Campo>

        <Campo rotulo="Regime">
          <Segmentado
            opcoes={REGIMES.map((r) => ({
              valor: r.valor,
              rotulo: r.rotulo,
              ativa: true,
            }))}
            valor={filtro.regime}
            onMudar={(v) => onMudar({ ...filtro, regime: v as Regime })}
          />
        </Campo>

        <Campo rotulo="Tipo de análise">
          {/* `appearance-none` apaga a seta que o navegador desenha, e a nossa entra por
            cima — é o que faz este campo e o de filial terminarem iguais. O `pr-9` abre
            o espaço dela, e `pointer-events-none` deixa o clique atravessar para o
            `<select>`, senão clicar na seta não abriria a lista. */}
          <div className="relative">
            <select
              value={filtro.analise}
              onChange={(e) =>
                onMudar({ ...filtro, analise: e.target.value as Analise })
              }
              className={cn(CAMPO, "appearance-none pr-9")}
            >
              {ANALISES.map((a) => (
                <option key={a.valor} value={a.valor} disabled={!a.pronta}>
                  {a.rotulo}
                  {a.pronta ? "" : " — em breve"}
                </option>
              ))}
            </select>
            {/* 13px, não 12: a seta do filial fica dentro do botão, depois do `px-3` E da
              borda de 1px, enquanto esta se posiciona pela caixa externa. Sem o pixel
              extra as duas terminam desalinhadas na vertical de quem compara os campos
              lado a lado. */}
            <Seta className="pointer-events-none absolute top-1/2 right-[13px] -translate-y-1/2" />
          </div>
        </Campo>

        <CampoPeriodo filtro={filtro} onMudar={onMudar} />

        <Campo>
          <button
            type="button"
            onClick={onApurar}
            disabled={!podeApurar}
            title={motivo ?? undefined}
            className={cn(
              "flex h-[var(--altura-controle)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-md)] px-6 text-[length:var(--fs-base)] font-medium whitespace-nowrap xl:w-auto",
              // `h-full` para o botão ocupar a célula inteira da grade — rótulo mais controle
              // —, que é como ele sempre foi e o que o deixa com a presença de ação principal.
              // Nos modos com mais de uma linha de controles ele acompanha a altura; é o preço
              // de preencher a célula, e preferível a um botão flutuando no meio dela.
              "transition-colors duration-[var(--dur-fast)] h-full",
              podeApurar
                ? "bg-[var(--primary)] text-white hover:brightness-110"
                : "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]",
            )}
          >
            {/* O PLAY (26/10/2026, pedido do Gabriel): é o botão que dispara a consulta, e o
                triângulo diz "executar" antes de a palavra ser lida. Some enquanto apura — aí
                não há o que disparar, e o texto já diz o que está acontecendo. */}
            {!apurando && <PlayIcone />}
            {apurando ? "Apurando" : "Apurar"}
          </button>
        </Campo>
      </section>
    </>
  );
}

/**
 * O campo Período: o seletor de modo, as datas e — no comparativo — o segundo intervalo.
 *
 * **O modo mora num botão com menu, ao lado esquerdo das datas.** A primeira versão punha
 * três abas na linha do rótulo; elas empurravam a grade para baixo, esticavam o botão
 * Apurar e ocupavam espaço permanente para uma escolha que quase nunca muda. Um botão de
 * ícone gasta o mesmo que o relógio dos atalhos, que já estava ali fazendo um trabalho
 * parecido.
 *
 * O botão **diz em que modo está** quando não é o padrão: só o ícone deixaria a tela mudar
 * de significado sem nada visível dizendo por quê.
 */
function CampoPeriodo({
  filtro,
  onMudar,
}: {
  filtro: FiltroApuracao;
  onMudar: (filtro: FiltroApuracao) => void;
}) {
  const rotuloId = useId();

  /**
   * Entrar no comparativo **sugere os dois intervalos**, se ainda não houver segundo. Dois
   * campos vazios obrigariam a digitar duas datas antes de ver qualquer coisa, e "o mesmo
   * período do ano passado" é o que se pede num DRE nove vezes em dez.
   *
   * O período que estava na tela **desce para o segundo intervalo**, e o ano anterior ocupa
   * o primeiro: a comparação se lê da esquerda para a direita, como o eixo do tempo.
   * Continua sendo sugestão — os dois intervalos são livres.
   */
  const trocarModo = (modo: ModoPeriodo) => {
    const base = { ...filtro, modo };

    if (usaSegundoIntervalo(modo)) {
      return onMudar(
        base.comparacaoInicio ? base : { ...base, ...intervalosSugeridos(base) },
      );
    }

    // SAIR do comparativo devolve o segundo intervalo para os campos de data. Sem isso a
    // ida e volta rouba um ano de quem só foi espiar a comparação: o período que ele vê na
    // tela é o primeiro intervalo, que agora é o ANTERIOR. O movimento é o inverso exato do
    // de cima, e é o único que não deixa a pessoa num período que ela nunca digitou.
    if (usaSegundoIntervalo(filtro.modo) && filtro.comparacaoInicio && filtro.comparacaoFim) {
      return onMudar({
        ...base,
        dataInicio: filtro.comparacaoInicio,
        dataFim: filtro.comparacaoFim,
      });
    }

    onMudar(base);
  };

  return (
    <div
      role="group"
      aria-labelledby={rotuloId}
      className="flex min-w-0 flex-col gap-2"
    >
      <span id={rotuloId} className={ROTULO}>
        Período
      </span>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5">
          {/* À esquerda das datas: o botão qualifica o período que vem depois dele, e é
              onde o Gabriel pediu. O menu abre alinhado por aqui, e não pela direita. */}
          <MenuDePeriodo modo={filtro.modo} onModo={trocarModo} />

          {usaDatas(filtro.modo) && (
            <>
              <input
                type="date"
                aria-label={
                  usaSegundoIntervalo(filtro.modo)
                    ? "Data inicial do primeiro intervalo"
                    : "Data inicial"
                }
                value={filtro.dataInicio}
                max={filtro.dataFim}
                onChange={(e) =>
                  onMudar({ ...filtro, dataInicio: e.target.value })
                }
                className={cn(CAMPO_DATA, "tabular")}
              />
              <span aria-hidden className="text-[var(--text-muted)]">
                →
              </span>
              <input
                type="date"
                aria-label={
                  usaSegundoIntervalo(filtro.modo)
                    ? "Data final do primeiro intervalo"
                    : "Data final"
                }
                value={filtro.dataFim}
                min={filtro.dataInicio}
                onChange={(e) =>
                  onMudar({ ...filtro, dataFim: e.target.value })
                }
                className={cn(CAMPO_DATA, "tabular")}
              />
              {/* Os atalhos ficam onde sempre estiveram, à direita da data final — e no
                  comparativo cada intervalo tem o seu, porque os dois são independentes.
                  Um atalho mexe só no par de datas da própria linha. */}
              <AtalhosDePeriodo
                rotulo={
                  usaSegundoIntervalo(filtro.modo)
                    ? "Atalhos de período — primeiro intervalo"
                    : "Atalhos de período"
                }
                onEscolher={(dataInicio, dataFim) =>
                  onMudar({ ...filtro, dataInicio, dataFim })
                }
              />
            </>
          )}

          {usaAnos(filtro.modo) && (
            <ChipsDeAno
              escolhidos={filtro.anos}
              onMudar={(anos) => onMudar({ ...filtro, anos })}
            />
          )}
        </div>

        {/* O segundo intervalo, em linha própria e alinhado com o primeiro. Os dois são
            INDEPENDENTES: mexer num não mexe no outro, que era o defeito da versão
            anterior — lá, trocar o ano de um lado arrastava o outro junto. */}
        {usaSegundoIntervalo(filtro.modo) && (
          <div className="flex items-center gap-1.5">
            <span
              className="grid h-[var(--altura-controle)] w-[var(--altura-controle)] shrink-0 place-items-center text-[length:var(--fs-rotulo)] font-semibold tracking-[0.08em] text-[var(--text-muted)] uppercase"
              aria-hidden
            >
              vs
            </span>
            <input
              type="date"
              aria-label="Data inicial do segundo intervalo"
              value={filtro.comparacaoInicio ?? ""}
              max={filtro.comparacaoFim}
              onChange={(e) =>
                onMudar({ ...filtro, comparacaoInicio: e.target.value })
              }
              className={cn(CAMPO_DATA, "tabular")}
            />
            <span aria-hidden className="text-[var(--text-muted)]">
              →
            </span>
            <input
              type="date"
              aria-label="Data final do segundo intervalo"
              value={filtro.comparacaoFim ?? ""}
              min={filtro.comparacaoInicio}
              onChange={(e) =>
                onMudar({ ...filtro, comparacaoFim: e.target.value })
              }
              className={cn(CAMPO_DATA, "tabular")}
            />
            <AtalhosDePeriodo
              rotulo="Atalhos de período — segundo intervalo"
              onEscolher={(comparacaoInicio, comparacaoFim) =>
                onMudar({ ...filtro, comparacaoInicio, comparacaoFim })
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Um campo do filtro: rótulo em cima, controle embaixo.
 *
 * É um grupo, não um `<label>`. Um rótulo só pode nomear **um** controle, e o campo
 * Período tem dois inputs de data mais o botão do menu — envolvê-los num `<label>`
 * deixaria os dois sem nome para o leitor de tela e, pior, devolveria o foco ao
 * primeiro input a cada clique no botão.
 */
export function Campo({
  rotulo,
  children,
}: {
  rotulo?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div
      role={rotulo ? "group" : undefined}
      aria-labelledby={rotulo ? id : undefined}
      className="flex min-w-0 flex-col gap-2"
    >
      {/* Sem rótulo o espaço é preservado, para o botão alinhar com os campos. */}
      <span id={id} className={ROTULO} aria-hidden={rotulo === undefined}>
        {rotulo ?? " "}
      </span>
      {children}
    </div>
  );
}

/**
 * Como as colunas são formadas, atrás de um botão de ícone à esquerda das datas.
 *
 * **Vizinho do relógio dos atalhos, não fundido com ele.** Os dois chegaram a virar um menu
 * só, por eu supor que não havia espaço para ambos — a medição que sustentava isso era do
 * campo *Tipo de Análise*, e não deste. O campo Período tem 27rem de mínimo e precisa de uns
 * 400px para dois botões de 40px, duas datas e a seta: os dois cabem, e são coisas
 * diferentes. Modo é estrutura da tabela; atalho é um intervalo pronto.
 */
function MenuDePeriodo({
  modo,
  onModo,
}: {
  modo: ModoPeriodo;
  onModo: (modo: ModoPeriodo) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node))
        setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  // Fora do modo padrão o botão fica aceso. É o que impede a tabela de mudar de significado
  // sem nada visível dizendo por quê — e cabe sem crescer, porque é só cor.
  const padrao = modo === "meses";

  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        aria-label={`Período: ${rotuloDoModo(modo)}`}
        title={`Período: ${rotuloDoModo(modo)}`}
        className={cn(
          "grid aspect-square h-[var(--altura-controle)] place-items-center rounded-[var(--radius-md)] border",
          "transition-colors duration-[var(--dur-fast)]",
          padrao
            ? "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            : "border-[var(--primary)] bg-[var(--primary-ring)] text-[var(--text-primary)]",
          aberto && "border-[var(--primary)]",
        )}
      >
        <IconeColunas />
      </button>

      {aberto && (
        <div
          role="menu"
          className="absolute top-full left-0 z-20 mt-1 w-[min(22rem,90vw)] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)]"
        >
          {MODOS.map((m) => (
            <button
              key={m.valor}
              type="button"
              role="menuitemradio"
              aria-checked={m.valor === modo}
              onClick={() => {
                onModo(m.valor);
                setAberto(false);
              }}
              className={cn(
                "flex w-full flex-col gap-0.5 rounded-[var(--radius-sm)] px-3 py-[var(--celula-y)] text-left",
                m.valor === modo
                  ? "bg-[var(--surface-3)]"
                  : "hover:bg-[var(--surface-3)]",
              )}
            >
              <span className="text-[length:var(--fs-base)] text-[var(--text-primary)]">
                {m.rotulo}
              </span>
              <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {m.explicacao}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Três colunas de alturas diferentes — o que este botão decide é como elas se formam. */
function IconeColunas() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      className="size-[1.25em] shrink-0"
    >
      <path d="M5 20V10" />
      <path d="M12 20V4" />
      <path d="M19 20v-7" />
    </svg>
  );
}

export function Segmentado({
  opcoes,
  valor,
  onMudar,
}: {
  opcoes: { valor: string; rotulo: string; ativa: boolean }[];
  valor: string;
  onMudar: (valor: string) => void;
}) {
  return (
    <div className="flex h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-1">
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          onClick={() => onMudar(o.valor)}
          className={cn(
            "flex-1 rounded-[var(--radius-sm)] px-2 text-[length:var(--fs-base)] whitespace-nowrap transition-colors duration-[var(--dur-fast)]",
            o.valor === valor
              ? "bg-[var(--surface-hover)] text-[var(--text-primary)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
          )}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

/**
 * Multisseleção de filiais, em lista corrida. No Winthor essa escolha acontecia numa tela
 * separada, antes de abrir a rotina.
 *
 * <b>A lista já vem recortada pelo que a pessoa logada pode apurar</b> — o cruzamento com o
 * `PCLIB` acontece no `useFiliais`. Aqui não há filtro nenhum: o que chega é o que se mostra.
 *
 * <b>Sem agrupamento por empresa.</b> Os cabeçalhos `EPC`, `FUT` e companhia faziam sentido
 * quando a lista era o cadastro inteiro e passava de vinte linhas. Com o recorte do usuário
 * sobram poucas filiais, e cada título passou a ocupar mais altura que as opções que
 * separava — três deles encabeçavam uma filial só. Pedido pelo Gabriel em 16/09/2026 e
 * outra vez em 17/09, em duas frentes de trabalho que não se enxergavam.
 */
export function SeletorFiliais({
  filiais,
  carregando,
  selecionadas,
  onMudar,
}: {
  filiais: Filial[];
  carregando: boolean;
  selecionadas: string[];
  onMudar: (codigos: string[]) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node))
        setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  const alternar = (codigo: string) =>
    onMudar(
      selecionadas.includes(codigo)
        ? selecionadas.filter((c) => c !== codigo)
        : [...selecionadas, codigo],
    );

  /**
   * O resumo encurtou em 02/10/2026, quando o Fornecedor entrou na grade.
   *
   * <b>A palavra "filial" saiu daqui porque o rótulo do campo já a diz.</b> "Nenhuma filial"
   * pedia 119px e a coluna passou a dar 82 — o campo mostrava "Nenhum…", que é pior do que
   * dizer menos. Com a coluna no osso, o espaço foi todo para as datas do Período, que
   * cortavam o ano.
   *
   * <b>E passou a mostrar os NÚMEROS, não os nomes</b>, a pedido do Gabriel no mesmo dia —
   * como o campo de Fornecedor ao lado. O número é o que identifica a filial para quem
   * trabalha com elas, cabe inteiro onde o nome truncava, e duas filiais passam a caber
   * onde antes só se dizia "2 filiais": `7, 12` informa o recorte, `2 filiais` não.
   *
   * Os nomes continuam na lista aberta e no `title` do botão, que leva a frase inteira.
   */
  const resumo = carregando
    ? "Carregando…"
    : selecionadas.length === 0
      ? "Nenhuma"
      : selecionadas.length === filiais.length
        ? `Todas (${filiais.length})`
        : selecionadas.length <= MAX_NUMEROS_NO_RESUMO
          ? // A ORDEM É A DO CADASTRO, não a dos cliques. `selecionadas` acumula na ordem em
            // que a pessoa marcou, e o mesmo par de filiais apareceria como `12, 7` ou
            // `7, 12` conforme o caminho — duas telas iguais com resumos diferentes.
            filiais
              .filter((f) => selecionadas.includes(f.codFilial))
              .map((f) => f.codFilial)
              .join(", ")
          : `${selecionadas.length} filiais`;

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        disabled={carregando}
        aria-expanded={aberto}
        // O BOTÃO MOSTRA NÚMEROS; O TITLE DIZ DE QUEM SÃO. Sem isto o resumo vira um
        // código sem tradução para quem não decorou o cadastro — e decorar cadastro não
        // pode ser requisito para ler o próprio filtro.
        title={
          selecionadas.length === 0
            ? "Nenhuma filial selecionada"
            : filiais
                .filter((f) => selecionadas.includes(f.codFilial))
                .map((f) => `${f.codFilial} — ${f.label}`)
                .join("\n")
        }
        className={cn(CAMPO, "flex items-center justify-between text-left")}
      >
        <span
          className={cn(
            "truncate",
            selecionadas.length === 0 && "text-[var(--text-muted)]",
          )}
        >
          {resumo}
        </span>
        {/* A mesma seta do `<select>` de análise. Antes era o caractere `▾`, que o
            navegador desenha com a fonte de texto e sai com peso, tamanho e alinhamento
            diferentes da seta nativa ao lado — dois campos que fazem a mesma coisa
            pareciam de famílias diferentes. Aqui ela gira, porque este campo abre e fecha
            e a nativa não tem esse estado para comunicar. */}
        <Seta className={cn("ml-2", aberto && "rotate-180")} />
      </button>

      {aberto && (
        <div className="absolute top-full left-0 z-20 mt-1 max-h-80 w-[min(22rem,90vw)] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)]">
          <div className="mb-2 flex gap-2 border-b border-[var(--border)] pb-2">
            <AcaoRapida
              onClick={() => onMudar(filiais.map((f) => f.codFilial))}
            >
              Todas
            </AcaoRapida>
            <AcaoRapida onClick={() => onMudar([])}>Nenhuma</AcaoRapida>
          </div>

          {filiais.map((f) => (
            <label
              key={f.codFilial}
              className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] px-2 py-[var(--celula-y)] text-[length:var(--fs-base)] hover:bg-[var(--surface-3)]"
            >
              <input
                type="checkbox"
                checked={selecionadas.includes(f.codFilial)}
                onChange={() => alternar(f.codFilial)}
                className="size-4 accent-[var(--primary)]"
              />
              <span className="flex-1 truncate">{f.label}</span>
              <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {f.codFilial}
              </span>
            </label>
          ))}

          {/* Lista vazia com a sessão carregada significa PCLIB sem filial liberada. A tela
              precisa dizer isso, senão o campo parece quebrado. */}
          {!carregando && filiais.length === 0 && (
            <p className="px-2 py-3 text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-muted)]">
              Nenhuma filial liberada para o seu usuário no Winthor.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function AcaoRapida({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-[var(--radius-sm)] px-2 py-1.5 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]"
    >
      {children}
    </button>
  );
}

/**
 * Os anos das colunas.
 *
 * Chips e não lista suspensa: são poucos, a escolha é múltipla, e ver os anos disponíveis
 * de uma vez é mais rápido do que abrir uma lista para marcar dois deles.
 *
 * Ao bater o teto, os não escolhidos ficam **desabilitados e explicados** em vez de apenas
 * recusarem o clique. O limite não é capricho — cada ano é uma varredura da base inteira —,
 * e é essa frase que o faz parecer razoável.
 */
function ChipsDeAno({
  escolhidos,
  onMudar,
}: {
  escolhidos: number[];
  onMudar: (anos: number[]) => void;
}) {
  const cheio = escolhidos.length >= MAXIMO_DE_ANOS;

  const alternar = (ano: number) =>
    onMudar(
      escolhidos.includes(ano)
        ? escolhidos.filter((a) => a !== ano)
        : [...escolhidos, ano].sort((a, b) => a - b),
    );

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {anosOferecidos().map((ano) => {
        const marcado = escolhidos.includes(ano);
        const bloqueado = cheio && !marcado;
        return (
          <button
            key={ano}
            type="button"
            role="checkbox"
            aria-checked={marcado}
            disabled={bloqueado}
            title={
              bloqueado
                ? `No máximo ${MAXIMO_DE_ANOS} anos — cada ano é uma varredura da base.`
                : undefined
            }
            onClick={() => alternar(ano)}
            className={cn(
              "tabular rounded-[var(--radius-md)] border px-2.5 py-1.5 text-[length:var(--fs-base)]",
              "transition-colors duration-[var(--dur-fast)]",
              marcado
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : bloqueado
                  ? "cursor-not-allowed border-[var(--border)] text-[var(--text-muted)] opacity-50"
                  : "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            {ano}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Atalhos de período, atrás de um relógio ao lado das datas.
 *
 * Cada opção **mostra o intervalo que vai aplicar**. "Últimos 3 meses" pode significar
 * três meses completos ou os noventa dias anteriores, e nenhuma das duas leituras é
 * óbvia — exibir `01/05/2026 a 31/07/2026` encerra a dúvida sem precisar de legenda.
 *
 * A lista é calculada a cada abertura, não uma vez na montagem: uma tela deixada
 * aberta durante a virada da meia-noite ofereceria o "ontem" de ontem.
 */
export function AtalhosDePeriodo({
  onEscolher,
  rotulo = "Atalhos de período",
  atalhos = atalhosPeriodo,
}: {
  /** O `id` diz QUAL atalho foi escolhido — o Dashboard trata "período anterior" como regra. */
  onEscolher: (dataInicio: string, dataFim: string, id: string) => void;
  /**
   * Como o botão se anuncia. No comparativo existem DOIS, um por intervalo, e o mesmo
   * rótulo nos dois deixaria quem navega por leitor de tela sem saber qual é qual —
   * "Atalhos de período, botão" duas vezes seguidas não distingue nada.
   */
  rotulo?: string;
  /**
   * Os intervalos oferecidos, calculados a cada abertura. O padrão é o do DRE (mês atual até
   * ontem, mês passado…); o Dashboard passa os dele, que só oferecem meses FECHADOS.
   */
  atalhos?: () => AtalhoPeriodo[];
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node))
        setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        aria-label={rotulo}
        title={rotulo}
        className={cn(
          "grid aspect-square h-[var(--altura-controle)] place-items-center rounded-[var(--radius-md)]",
          "border border-[var(--border-strong)] bg-[var(--surface-2)]",
          "transition-colors duration-[var(--dur-fast)]",
          aberto
            ? "border-[var(--primary)] text-[var(--text-primary)]"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
        )}
      >
        <Relogio />
      </button>

      {aberto && (
        <div
          role="menu"
          className="absolute top-full right-0 z-20 mt-1 w-[min(20rem,90vw)] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)]"
        >
          {atalhos().map((a) => (
            <button
              key={a.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onEscolher(a.dataInicio, a.dataFim, a.id);
                setAberto(false);
              }}
              className="flex w-full flex-col gap-0.5 rounded-[var(--radius-sm)] px-3 py-[var(--celula-y)] text-left hover:bg-[var(--surface-3)]"
            >
              <span className="text-[length:var(--fs-base)] text-[var(--text-primary)]">
                {a.rotulo}
              </span>
              <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {paraBr(a.dataInicio)}
                {a.dataInicio !== a.dataFim && ` a ${paraBr(a.dataFim)}`}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Relógio em traço, herdando a cor e a espessura do botão. */
function Relogio() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.25em]"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}
