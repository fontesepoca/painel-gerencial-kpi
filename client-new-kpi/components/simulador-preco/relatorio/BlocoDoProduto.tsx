import type { ReactNode } from "react";
import {
  coberturaEmMeses,
  corDaFilial,
  filialDaLinha,
  sinalDaCobertura,
  sinalDaDiferenca,
  sinalDoPreco,
  type LinhaDoRelatorio,
  type ProdutoDoRelatorio,
  type TotalDoProduto,
} from "@/lib/relatorioPreCompra";
import { formatarPercentualLivre, formatarValor4 } from "@/lib/formato";
import { coberturaNoRitmo, textoDaCobertura, textoDoRitmo } from "@/lib/coberturaDoEstoque";
import { textoDiferenca } from "@/components/simulador-preco/CelulasReforma";
import { cn } from "@/lib/cn";
import {
  ETAPAS_DAS_COLUNAS,
  LARGURAS_MM,
  LETRA_DO_PAPEL_PT,
  dataCurta,
  escalaNoPapel,
  num as numero,
  ouTraco,
  qtd as quantidade,
} from "@/components/simulador-preco/relatorio/formatoDoPapel";

// O traço no zero (Gabriel, 21/12/2026): todo número do produto e do TOTAL passa por aqui. O traço sai
// num span próprio, CENTRALIZADO na célula (o CSS em .rpc-traco): alinhado à direita como os números,
// ficava colado na borda.
const TRACO = <span className="rpc-traco">-</span>;
const noPapel = (texto: string): ReactNode => (texto === "-" ? TRACO : texto);
const num = (v: number | null | undefined, casas: number) => noPapel(ouTraco(numero(v, casas)));
const qtd = (v: number | null | undefined) => noPapel(ouTraco(quantidade(v)));
/** Compra e Verba: sem nada digitado também sai o traço (Gabriel, 21/12/2026; antes, em branco). */
const semDado = (texto: string): ReactNode => (texto === "" ? TRACO : noPapel(ouTraco(texto)));
const v4Texto = (v: number | null | undefined) => (v === null || v === undefined ? "" : formatarValor4(v));

/**
 * As colunas da folha (larguras e etapas em `formatoDoPapel`). O fio mais grosso entre etapas fica no
 * `<col>` (Gabriel, 15/12/2026): toda célula da coluna herda, sem marcar uma por uma. A cor do fundo
 * não é mais da coluna: é da filial, na linha (Gabriel, 23/12/2026).
 */
export function ColunasDoRelatorio() {
  return (
    <colgroup>
      {LARGURAS_MM.map((mm, i) => (
        <col
          key={i}
          style={{ width: `${mm}mm` }}
          className={cn(i > 0 && ETAPAS_DAS_COLUNAS[i] !== ETAPAS_DAS_COLUNAS[i - 1] && "rpc-inicio-etapa")}
        />
      ))}
    </colgroup>
  );
}

/**
 * O cabeçalho das colunas, em cada produto: os grupos da 9815 na ordem dela, o "Simulado" depois de
 * PV/MC (D7) e a faixa da Reforma no fim. Desde 23/12/2026 o PV e a MC dividem o grupo com os preços revista e
 * oferta, e a última compra divide o dela com a última entrada ("Últ. compra" não cabia mais sozinha). Os rótulos de cada coluna vão em cada filial, logo acima
 * dos números ({@link RotulosDasColunas}).
 */
function CabecalhoDasColunas({ cenario }: { cenario: string }) {
  return (
    <thead>
      <tr className="rpc-grupos">
        <th>Fil</th>
        <th>ICMS</th>
        <th colSpan={3}>Última compra e entrada</th>
        <th colSpan={4}>Qt. fat. mês</th>
        <th colSpan={3}>Estoque</th>
        <th colSpan={2}>Preço de venda</th>
        <th>Simulado</th>
        <th colSpan={2}>Tributação</th>
        <th colSpan={2}>Compra</th>
        <th>Verba</th>
        <th colSpan={4}>Reforma · {cenario}</th>
      </tr>
    </thead>
  );
}

/**
 * RÓTULO EM CADA FILIAL (Gabriel, 21/12/2026): cada filial tem 4 linhas — os rótulos da linha 1 (cor
 * apagada, no CSS), os números da linha 1, os rótulos da linha 2 e os números da linha 2. O olho lê o
 * rótulo logo acima do número. A Fil (`children`) e, sem Reforma, o motivo ocupam as 4 linhas e
 * nascem aqui, na 1ª. Os rótulos são `<th>`: a Tabela gabarito (sp78) os lê deste lugar.
 *
 * Cla, Verba R$ e GROSS dep. ficam na linha 2 desde 23/12/2026: tinham coluna própria, e a largura
 * delas é o que deixou a letra crescer para 9pt. P.Revista e P.Oferta (Gabriel, 23/12/2026) têm coluna própria,
 * ao lado de PV e MC: os mesmos números da grade, com as 2 casas do PV.
 */
function RotulosDasColunas({
  linha,
  meses,
  motivo,
  classeDaCor,
  children,
}: {
  linha: 1 | 2;
  meses: string[];
  motivo: string | null;
  /** A classe da cor da filial (`rpc-cor-N`), a mesma nas 4 linhas. */
  classeDaCor: string;
  children?: ReactNode;
}) {
  if (linha === 1) {
    return (
      <tr className={cn("rpc-rotulos rpc-r1", classeDaCor)}>
        {children}
        <th>ICMS</th>
        <th>Ult.Pr</th>
        <th>Valor</th>
        <th>Qde</th>
        {meses.map((m) => (
          <th key={m}>{m}</th>
        ))}
        <th>Res</th>
        <th>Disp</th>
        <th>Cobe</th>
        <th>PV</th>
        <th>P.Revista</th>
        <th>Fut</th>
        <th>%IPI</th>
        <th>%IVA</th>
        <th>Qde</th>
        <th>Preço</th>
        <th>%</th>
        {motivo !== null ? (
          <td colSpan={4} rowSpan={4} className="rpc-reforma rpc-motivo">
            — {motivo}
          </td>
        ) : (
          <>
            <th className="rpc-reforma">CBS %</th>
            <th className="rpc-reforma">IBS %</th>
            <th className="rpc-reforma">NET dep.</th>
            <th className="rpc-reforma">Dif %</th>
          </>
        )}
      </tr>
    );
  }
  return (
    <tr className={cn("rpc-rotulos rpc-r2", classeDaCor)}>
      <th>%CKT</th>
      <th>Cla</th>
      <th>Data</th>
      <th>C.Méd.F</th>
      <th>P.Pend</th>
      <th>Tr:</th>
      <th>G. Mês</th>
      <th />
      <th>Cobe.R</th>
      <th>Avar</th>
      <th>Venc</th>
      <th>MC</th>
      <th>P.Oferta</th>
      <th>Fin</th>
      <th>%ST</th>
      <th>ST ult ent</th>
      <th>Bonif</th>
      <th />
      <th>R$</th>
      {motivo !== null ? null : (
        <>
          <th className="rpc-reforma">CBS R$</th>
          <th className="rpc-reforma">IBS R$</th>
          <th className="rpc-reforma">GROSS dep.</th>
          <th className="rpc-reforma">Dif R$</th>
        </>
      )}
    </tr>
  );
}

/**
 * A COR NO NÚMERO (Gabriel, 15/12/2026; impressora colorida): só o que pede ação do comprador.
 * Cobertura de estoque (falta / parado), o simulado contra o PV (desce / sobe), a diferença da
 * Reforma (barateia / encarece) e o que o comprador digitou (azul). O resto fica preto.
 */
const COR = {
  falta: "rpc-falta",
  parado: "rpc-parado",
  desce: "rpc-desce",
  sobe: "rpc-sobe",
  barateia: "rpc-barateia",
  encarece: "rpc-encarece",
} as const;
const cor = (sinal: keyof typeof COR | null) => (sinal === null ? undefined : COR[sinal]);
const DIGITADO = "rpc-digitado";

/**
 * Uma célula de número do produto ou do TOTAL, na coluna `c` de `LARGURAS_MM`. NENHUM NÚMERO SAI
 * CORTADO (23/12/2026): o texto que não cabe na coluna diminui só o bastante para caber
 * (`escalaNoPapel`), em vez de perder o fim ("114,748", "TRIB-E"). Colorido e TOTAL são em negrito,
 * que é mais largo.
 */
function Cel({ c, cor: classe, negrito = classe !== undefined, children }: { c: number; cor?: string; negrito?: boolean; children?: ReactNode }) {
  const escala = typeof children === "string" ? escalaNoPapel(children, c, negrito) : 1;
  return (
    <td className={cn("rpc-num", classe)} style={escala < 1 ? { fontSize: `${(LETRA_DO_PAPEL_PT * escala).toFixed(2)}pt` } : undefined}>
      {children}
    </td>
  );
}

/**
 * As DUAS coberturas no papel (spec 2026-12-17-simulador-giro-e-cobertura; Gabriel, 17/12/2026): a
 * dos 3 meses fechados na Cobe (linha 1), a do ritmo do mês na linha 2 da coluna Res, no lugar do
 * Furo, que na 9815 dá sempre 0 ("6,5 m · 4,3 m" não cabia nos 9,8mm da Cobe). Cada uma com a sua
 * cor. O papel não tem hover: a explicação está no RELATORIO_PRE_COMPRA.md, seção 6.
 */
function CelulaDaCobertura({ c, negrito, meses }: { c: number; negrito?: boolean; meses: number | null }) {
  return <Cel c={c} cor={cor(sinalDaCobertura(meses))} negrito={negrito}>{textoDaCobertura(meses)}</Cel>;
}

/** A Cobe.R: a cobertura no ritmo do mês. Produto novo (sem calendário nem venda): em branco. */
function CelulaDoRitmo({ c, negrito, texto, meses }: { c: number; negrito?: boolean; texto: string; meses: number | null }) {
  return <Cel c={c} cor={cor(sinalDaCobertura(meses))} negrito={negrito}>{texto}</Cel>;
}

const pct = (v: number | null | undefined) => (v === null || v === undefined ? "" : noPapel(ouTraco(`${formatarPercentualLivre(v)}%`)));
const v4 = (v: number | null | undefined) => (v === null || v === undefined ? "" : noPapel(ouTraco(formatarValor4(v))));

/**
 * As 4 linhas da filial: rótulos e números da linha 1, rótulos e números da linha 2 (Gabriel,
 * 21/12/2026). O fundo é a cor da FILIAL (Gabriel, 23/12/2026), com a linha 1 mais escura: ver o CSS.
 */
function LinhasDaFilial({ l, meses }: { l: LinhaDoRelatorio; meses: string[] }) {
  const p = l.produto;
  const x = l.extra;
  const r = l.reforma;
  const cobertura = coberturaEmMeses(p.estoqueDisponivel, l.giroMes);
  const noRitmo = coberturaNoRitmo(p.estoqueDisponivel, l.ritmo);
  const motivo = "motivo" in r ? r.motivo : null;
  const classeDaCor = `rpc-cor-${corDaFilial(filialDaLinha(l))}`;
  return (
    <>
      <RotulosDasColunas linha={1} meses={meses} motivo={motivo} classeDaCor={classeDaCor}>
        {/* A FIL EM DESTAQUE (Gabriel, 18/12/2026): uma célula para as 4 linhas da filial, número maior
            e em negrito no meio; o "#2" (a mesma filial com outra tributação) embaixo, menor. */}
        <td rowSpan={4} className="rpc-fil">
          {filialDaLinha(l)}
          {p.ocorrencia > 1 ? <small>#{l.produto.ocorrencia}</small> : null}
        </td>
      </RotulosDasColunas>
      <tr className={cn("rpc-l1", classeDaCor)}>
        <Cel c={1}>{x?.icms ?? ""}</Cel>
        <Cel c={2}>{num(p.vlUltPCompra, 2)}</Cel>
        <Cel c={3}>{num(x?.valorUltEnt, 2)}</Cel>
        <Cel c={4}>{qtd(x?.qtUltEnt)}</Cel>
        <Cel c={5}>{qtd(p.qtVendMes)}</Cel>
        <Cel c={6}>{qtd(p.qtVendMes1)}</Cel>
        <Cel c={7}>{qtd(p.qtVendMes2)}</Cel>
        <Cel c={8}>{qtd(p.qtVendMes3)}</Cel>
        <Cel c={9}>{qtd(p.qtReserv)}</Cel>
        <Cel c={10}>{qtd(p.estoqueDisponivel)}</Cel>
        <CelulaDaCobertura c={11} meses={cobertura} />
        <Cel c={12}>{num(x?.prVenda, 2)}</Cel>
        <Cel c={13}>{num(p.precoRevista, 2)}</Cel>
        <Cel c={14} cor={cor(sinalDoPreco(l.simulado.futuro, x?.prVenda))}>{v4(l.simulado.futuro)}</Cel>
        <Cel c={15}>{num(p.percIpi, 2)}</Cel>
        <Cel c={16}>{num(p.percIva, 2)}</Cel>
        <Cel c={17} cor={DIGITADO}>{semDado(quantidade(l.compra.qde))}</Cel>
        <Cel c={18} cor={DIGITADO}>{semDado(v4Texto(l.compra.preco))}</Cel>
        <Cel c={19} cor={DIGITADO}>{semDado(numero(l.verba.pct, 2))}</Cel>
        {"motivo" in r ? null : (
          <>
            <Cel c={20}>{pct(r.cbsPct)}</Cel>
            <Cel c={21}>{pct(r.ibsPct)}</Cel>
            <Cel c={22}>{v4(r.net)}</Cel>
            <Cel c={23} cor={cor(sinalDaDiferenca(r.difPct))}>
              {r.difPct === null ? "" : noPapel(ouTraco(textoDiferenca(r.difPct, "%")))}
            </Cel>
          </>
        )}
      </tr>
      <RotulosDasColunas linha={2} meses={meses} motivo={motivo} classeDaCor={classeDaCor} />
      <tr className={cn("rpc-l2", classeDaCor)}>
        <Cel c={1}>{num(x?.percCkt, 2)}</Cel>
        <Cel c={2}>{x?.classe ?? ""}</Cel>
        <Cel c={3}>{dataCurta(x?.dtUltEnt)}</Cel>
        <Cel c={4}>{num(x?.custoFin, 2)}</Cel>
        <Cel c={5}>{qtd(x?.pendente)}</Cel>
        <Cel c={6}>{qtd(x?.transito)}</Cel>
        <Cel c={7}>{qtd(l.giroMes)}</Cel>
        <td />
        <CelulaDoRitmo c={9} texto={p.diasUteisMes === null ? "" : textoDoRitmo(l.ritmo, noRitmo, "papel")} meses={noRitmo} />
        <Cel c={10}>{qtd(x?.qtAvaria)}</Cel>
        <Cel c={11}>{qtd(x?.qtVencido)}</Cel>
        <Cel c={12}>{num(x?.margem, 2)}</Cel>
        <Cel c={13}>{num(p.precoOferta, 2)}</Cel>
        <Cel c={14} cor={cor(sinalDoPreco(l.simulado.final, x?.prVenda))}>{v4(l.simulado.final)}</Cel>
        <Cel c={15}>{num(l.stEntrada.pct, 2)}</Cel>
        <Cel c={16}>{v4(l.stEntrada.valor)}</Cel>
        <Cel c={17} cor={DIGITADO}>{semDado(quantidade(l.compra.bonif))}</Cel>
        <td />
        <Cel c={19} cor={DIGITADO}>{semDado(v4Texto(l.verba.valor))}</Cel>
        {"motivo" in r ? null : (
          <>
            <Cel c={20}>{v4(r.cbs)}</Cel>
            <Cel c={21}>{v4(r.ibs)}</Cel>
            <Cel c={22}>{v4(r.gross)}</Cel>
            <Cel c={23} cor={cor(sinalDaDiferenca(r.difValor))}>
              {r.difValor === null ? "" : noPapel(ouTraco(textoDiferenca(r.difValor)))}
            </Cel>
          </>
        )}
      </tr>
    </>
  );
}

/**
 * Um produto: o título (código e descrição em destaque e, logo depois, os dados do produto da 9815),
 * o cabeçalho das colunas (em cada produto, para ninguém se perder; Gabriel, 16/12/2026), uma linha
 * dupla por filial e o TOTAL. Uma tabela por produto, com as larguras da folha, para o produto nunca
 * se partir entre folhas (`break-inside: avoid` no bloco).
 */
export function BlocoDoProduto({
  produto,
  meses,
  cenario,
  forte,
}: {
  produto: ProdutoDoRelatorio;
  meses: string[];
  cenario: string;
  /** O tom forte da cor: o segundo produto da folha, para não se confundir com o de cima. */
  forte: boolean;
}) {
  const x = produto.linhas.find((l) => l.extra !== null)?.extra ?? null;
  const t = produto.total;
  return (
    <div className={cn("rpc-produto", forte && "rpc-tom-forte")}>
      <div className="rpc-titulo">
        <strong>
          {produto.codProd} {produto.descricao}
        </strong>
        <span>
          PesoBr {num(x?.pesoBruto, 3)} · Repos {qtd(x?.repos)} · Cx {qtd(x?.qtUnitCx)} · Palet {qtd(x?.qtTotPal)} · Alt{" "}
          {qtd(x?.alturaPal)} · Las {qtd(x?.lastroPal)} · Pick {qtd(x?.capacidadePicking)} · Pis/Cof {x?.pisCofins ?? ""}
        </span>
      </div>
      <table className="rpc-colunas">
        <ColunasDoRelatorio />
        <CabecalhoDasColunas cenario={cenario} />
        <tbody>
          {produto.linhas.map((l, i) => (
            <LinhasDaFilial key={`${l.produto.codFilial}-${l.produto.ocorrencia}-${i}`} l={l} meses={meses} />
          ))}
          <LinhasDoTotal t={t} rotulo="TOTAL" meses={meses} />
        </tbody>
      </table>
    </div>
  );
}

/**
 * OS TÍTULOS DO TOTAL (Gabriel, 21/12/2026): como em cada filial, uma linha de rótulos acima de cada
 * linha de somas — só nas colunas que o TOTAL soma. Os títulos não cabem dentro das células (as colunas
 * são estreitas). O "T." marca o que é soma (Gabriel, 23/12/2026): T.Disp é a soma dos Disp. Cobe e Cobe.R
 * não levam: são uma divisão feita com as somas, não a soma das coberturas. O rótulo TOTAL (`children`) e as duas caixas de Anotações ocupam as 4 linhas e
 * nascem aqui, na 1ª.
 */
function RotulosDoTotal({ linha, meses, children }: { linha: 1 | 2; meses: string[]; children?: ReactNode }) {
  if (linha === 1) {
    return (
      <tr className="rpc-total rpc-rotulos rpc-r1">
        {children}
        {meses.map((m) => (
          <th key={m}>T.{m}</th>
        ))}
        <th>T.Res</th>
        <th>T.Disp</th>
        <th>Cobe</th>
        {/* AS ANOTAÇÕES (Gabriel, 21/12/2026): o que o TOTAL não preenche vira duas caixas para escrever à
            mão — os preços de venda até Tributação e Preço da Compra até o fim da Reforma. A Qde / Bonif da Compra
            fica no meio, com a soma. */}
        <td colSpan={5} rowSpan={4} className="rpc-anotacoes">
          <small>Anotações:</small>
        </td>
        <th>T.Qde</th>
        <td colSpan={6} rowSpan={4} className="rpc-anotacoes">
          <small>Anotações:</small>
        </td>
      </tr>
    );
  }
  return (
    <tr className="rpc-total rpc-rotulos rpc-r2">
      <th>T.P.Pend</th>
      <th>T.Tr:</th>
      <th>T.G.Mês</th>
      <th />
      <th>Cobe.R</th>
      <th>T.Avar</th>
      <th>T.Venc</th>
      <th>T.Bonif</th>
    </tr>
  );
}

/**
 * As linhas de total, no desenho das colunas do produto: o TOTAL de cada produto e, no fim do
 * fornecedor, o TOTAL FORNECEDOR (spec 2026-12-18), que soma os produtos impressos. Rótulos e somas
 * alternados, como nas filiais.
 */
export function LinhasDoTotal({ t, rotulo, meses }: { t: TotalDoProduto; rotulo: string; meses: string[] }) {
  return (
    <>
      <RotulosDoTotal linha={1} meses={meses}>
        <td colSpan={5} rowSpan={4} className="rpc-total-rotulo">{rotulo}</td>
      </RotulosDoTotal>
      <tr className="rpc-total rpc-l1">
        <Cel c={5} negrito>{qtd(t.qtVendMes)}</Cel>
        <Cel c={6} negrito>{qtd(t.qtVendMes1)}</Cel>
        <Cel c={7} negrito>{qtd(t.qtVendMes2)}</Cel>
        <Cel c={8} negrito>{qtd(t.qtVendMes3)}</Cel>
        <Cel c={9} negrito>{qtd(t.qtReserv)}</Cel>
        <Cel c={10} negrito>{qtd(t.qtDisp)}</Cel>
        <CelulaDaCobertura c={11} negrito meses={t.cobertura} />
        <Cel c={17} cor={DIGITADO} negrito>{qtd(t.compraQde)}</Cel>
      </tr>
      <RotulosDoTotal linha={2} meses={meses} />
      <tr className="rpc-total rpc-l2">
        <Cel c={5} negrito>{qtd(t.pendente)}</Cel>
        <Cel c={6} negrito>{qtd(t.transito)}</Cel>
        <Cel c={7} negrito>{qtd(t.giroMes)}</Cel>
        <td />
        <CelulaDoRitmo c={9} negrito texto={t.coberturaRitmo === null ? "—" : textoDaCobertura(t.coberturaRitmo)} meses={t.coberturaRitmo} />
        <Cel c={10} negrito>{qtd(t.qtAvaria)}</Cel>
        <Cel c={11} negrito>{qtd(t.qtVencido)}</Cel>
        <Cel c={17} cor={DIGITADO} negrito>{qtd(t.compraBonif)}</Cel>
      </tr>
    </>
  );
}
