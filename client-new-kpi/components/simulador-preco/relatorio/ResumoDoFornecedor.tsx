import type { PedacoDoResumo } from "@/lib/relatorioPreCompra";
import {
  linhasDoResumoEstoque,
  linhasDoResumoImpostos,
  mesesEmQuantidade,
  mesesEmReais,
  mesesQtdDoTotal,
  type Meses,
} from "@/lib/resumoDoFornecedor";
import type { ResumoDoFornecedor as Resumo } from "@/types/simulador-preco";
import { ColunasDoRelatorio, LinhasDoTotal } from "@/components/simulador-preco/relatorio/BlocoDoProduto";
import {
  escalaNoResumo,
  LARGURAS_DO_FATURAMENTO_MM,
  LARGURAS_DO_IMPOSTO_MM,
  LETRA_DO_RESUMO_PT,
  num,
  rotulosDosMeses,
} from "@/components/simulador-preco/relatorio/formatoDoPapel";

/**
 * Um pedaço do resumo do fornecedor no papel (spec 2026-12-18-simulador-resumo-do-fornecedor): os
 * cinco blocos da 9815, com os títulos dela. Os números vêm prontos do Oracle; o papel só formata,
 * soma os subtotais e divide os meses de estoque em quantidade. Sempre claro, como o resto do papel.
 */

const MESES_POR_EXTENSO = [
  "JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO",
  "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO",
];
/** O nome do mês `atras` meses antes da emissão, como a 9815 imprime ("DEZEMBRO"). */
const mesAtras = (emissao: Date, atras: number): string => MESES_POR_EXTENSO[(emissao.getMonth() - atras + 12) % 12] ?? "";

const INICIO_DO_MES = "rpc-num rpc-resumo-inicio-do-mes";

const inteiro = (v: number | null | undefined) => num(v, 0);
const dinheiro = (v: number | null | undefined) => num(v, 2);
const pct = (v: number | null | undefined, casas = 2) => num(v, casas);
const meses = (m: Meses) => (typeof m === "number" ? num(m, 1) : m);

function Titulo({ texto, continuacao }: { texto: string; continuacao: boolean }) {
  return (
    <div className="rpc-resumo-titulo">
      {texto}
      {continuacao && <span className="rpc-resumo-continuacao"> (continuação)</span>}
    </div>
  );
}

function SemMovimento({ colunas }: { colunas: number }) {
  return (
    <tr>
      <td colSpan={colunas} className="rpc-resumo-vazio">
        Sem movimento no período
      </td>
    </tr>
  );
}

/** As larguras do Faturamento e do Impostos: sem o colgroup, a tabela fixa divide a folha em partes iguais. */
function Colunas({ larguras }: { larguras: number[] }) {
  return (
    <colgroup>
      {larguras.map((mm, i) => (
        <col key={i} style={{ width: `${mm}mm` }} />
      ))}
    </colgroup>
  );
}

/**
 * Uma célula do Faturamento ou do Impostos: o texto que não cabe na coluna diminui
 * (`escalaNoResumo`), em vez de sair cortado. Um total sem o último dígito é um número dez vezes menor.
 */
function Celula({ mm, negrito = false, classe = "rpc-num", children }: { mm: number | undefined; negrito?: boolean; classe?: string; children: string }) {
  const escala = escalaNoResumo(children, mm ?? 0, negrito);
  return (
    <td className={classe || undefined} style={escala < 1 ? { fontSize: `${(LETRA_DO_RESUMO_PT * escala).toFixed(2)}pt` } : undefined}>
      {children}
    </td>
  );
}

export function ResumoDoFornecedor({
  pedaco,
  resumo,
  emissao,
}: {
  pedaco: PedacoDoResumo;
  resumo: Resumo | undefined;
  emissao: Date;
}) {
  if (pedaco.bloco === "total") {
    return pedaco.totalDoFornecedor ? (
      <div className="rpc-produto rpc-total-fornecedor">
        <table className="rpc-colunas">
          <ColunasDoRelatorio />
          <tbody>
            <LinhasDoTotal t={pedaco.totalDoFornecedor} rotulo="TOTAL FORNECEDOR:" meses={rotulosDosMeses(emissao)} />
          </tbody>
        </table>
      </div>
    ) : null;
  }
  if (!resumo) return null;
  switch (pedaco.bloco) {
    case "faturamento":
      return <BlocoFaturamento resumo={resumo} emissao={emissao} />;
    case "verbas":
      return <BlocoVerbas resumo={resumo} />;
    case "estoque":
      return <BlocoEstoque resumo={resumo} pedaco={pedaco} />;
    case "impostos":
      return <BlocoImpostos resumo={resumo} pedaco={pedaco} emissao={emissao} />;
  }
}

// ── Resumo Faturamento: 4 meses, do atual para trás ──
function BlocoFaturamento({ resumo, emissao }: { resumo: Resumo; emissao: Date }) {
  const linhas = resumo.faturamento;
  const total = linhas[0];
  const soma = (i: number, campo: "vlVend" | "cmv" | "peso") => linhas.reduce((s, l) => s + (l.meses[i]?.[campo] ?? 0), 0);
  return (
    <div className="rpc-resumo rpc-resumo-faturamento">
      <Titulo texto="RESUMO FATURAMENTO" continuacao={false} />
      <table>
        <Colunas larguras={LARGURAS_DO_FATURAMENTO_MM} />
        <thead>
          <tr>
            <th rowSpan={2} className="rpc-resumo-fil">FIL</th>
            {[0, 1, 2, 3].map((i) => (
              <th key={i} colSpan={6} className="rpc-resumo-mes">{mesAtras(emissao, i)}</th>
            ))}
          </tr>
          <tr>
            {[0, 1, 2, 3].map((i) => (
              <ColunasDoMesDoFaturamento key={i} />
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.length === 0 && <SemMovimento colunas={25} />}
          {linhas.map((l) => (
            <tr key={l.codFilial}>
              <td className="rpc-num">{l.codFilial}</td>
              {l.meses.map((m, i) => (
                <CelulasDoMesDoFaturamento key={i} vlVend={m.vlVend} cmv={m.cmv} percLb={m.percLb} peso={m.peso} rlKg={m.agregado} ckt={m.percCkt} />
              ))}
            </tr>
          ))}
          {total && (
            <tr className="rpc-resumo-total">
              <td />
              {[0, 1, 2, 3].map((i) => (
                <CelulasDoMesDoFaturamento
                  key={i}
                  negrito
                  vlVend={soma(i, "vlVend")}
                  cmv={soma(i, "cmv")}
                  percLb={total.meses[i]?.percLbGer ?? null}
                  peso={soma(i, "peso")}
                  rlKg={total.meses[i]?.agregadoGer ?? null}
                  ckt={null}
                />
              ))}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function ColunasDoMesDoFaturamento() {
  return (
    <>
      <th>RL(Fat)</th>
      <th>CMV</th>
      <th>%LB</th>
      <th>Peso</th>
      <th>RL/Kg</th>
      <th>%CKT</th>
    </>
  );
}

function CelulasDoMesDoFaturamento(v: {
  vlVend: number;
  cmv: number;
  percLb: number | null;
  peso: number;
  rlKg: number | null;
  ckt: number | null;
  negrito?: boolean;
}) {
  // Os 4 meses têm as mesmas larguras: valem as do primeiro.
  const [, rl, cmv, lb, peso, rlKg, ckt] = LARGURAS_DO_FATURAMENTO_MM;
  return (
    <>
      <Celula mm={rl} negrito={v.negrito} classe={INICIO_DO_MES}>{inteiro(v.vlVend)}</Celula>
      <Celula mm={cmv} negrito={v.negrito}>{inteiro(v.cmv)}</Celula>
      <Celula mm={lb} negrito={v.negrito}>{pct(v.percLb, 3)}</Celula>
      <Celula mm={peso} negrito={v.negrito}>{inteiro(v.peso)}</Celula>
      <Celula mm={rlKg} negrito={v.negrito}>{pct(v.rlKg)}</Celula>
      <Celula mm={ckt} negrito={v.negrito}>{pct(v.ckt, 4)}</Celula>
    </>
  );
}

// ── Resumo de Verbas / Estoque, com os meses de estoque (R2, novidade nossa) ──
function BlocoVerbas({ resumo }: { resumo: Resumo }) {
  const linhas = resumo.faturamento;
  const giroDa = (codFilial: string) => resumo.giro.find((g) => g.codFilial === codFilial);
  const soma = (campo: "vlRecebVenc" | "vlRecebAberto" | "vlCustoRep" | "vlPrVenda") => linhas.reduce((s, l) => s + l[campo], 0);
  const fechados = linhas.reduce((s, l) => s + l.meses.slice(1).reduce((x, m) => x + m.vlVend, 0), 0);
  const mesesRsDoTotal = mesesEmReais({
    mesesEst: linhas[0]?.mesesEstGer ?? 0,
    meses: [{ vlVend: 0 }, { vlVend: fechados }],
  });
  return (
    <div className="rpc-resumo rpc-resumo-verbas">
      <Titulo texto="RESUMO DE VERBAS / ESTOQUE" continuacao={false} />
      <table>
        <thead>
          <tr>
            <th rowSpan={2} className="rpc-resumo-fil">FIL</th>
            <th colSpan={2}>VERBAS (*)</th>
            <th colSpan={2}>ESTOQUE</th>
            <th colSpan={2}>MESES DE ESTOQUE</th>
          </tr>
          <tr>
            <th>VENCIDO</th>
            <th>A Vencer</th>
            <th>Custo Rep</th>
            <th>Pr.Venda</th>
            <th>Meses R$</th>
            <th>Meses Qtd</th>
          </tr>
        </thead>
        <tbody>
          {linhas.length === 0 && <SemMovimento colunas={7} />}
          {linhas.map((l) => {
            const g = giroDa(l.codFilial);
            return (
              <tr key={l.codFilial}>
                <td className="rpc-num">{l.codFilial}</td>
                <td className="rpc-num">{dinheiro(l.vlRecebVenc)}</td>
                <td className="rpc-num">{dinheiro(l.vlRecebAberto)}</td>
                <td className="rpc-num">{inteiro(l.vlCustoRep)}</td>
                <td className="rpc-num">{inteiro(l.vlPrVenda)}</td>
                <td className="rpc-num">{meses(mesesEmReais(l))}</td>
                <td className="rpc-num">{meses(mesesEmQuantidade(g?.disp ?? 0, g?.venda3m ?? 0))}</td>
              </tr>
            );
          })}
          {linhas.length > 0 && (
            <tr className="rpc-resumo-total">
              <td />
              <td className="rpc-num">{dinheiro(soma("vlRecebVenc"))}</td>
              <td className="rpc-num">{dinheiro(soma("vlRecebAberto"))}</td>
              <td className="rpc-num">{inteiro(soma("vlCustoRep"))}</td>
              <td className="rpc-num">{inteiro(soma("vlPrVenda"))}</td>
              <td className="rpc-num">{meses(mesesRsDoTotal)}</td>
              <td className="rpc-num">{meses(mesesQtdDoTotal(resumo.giro))}</td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="rpc-resumo-pe">(*) São consideradas as verbas do grupo, conforme fornecedor principal</div>
    </div>
  );
}

// ── Resumo Estoque: filial × ICMS × PIS/COFINS ──
function BlocoEstoque({ resumo, pedaco }: { resumo: Resumo; pedaco: PedacoDoResumo }) {
  const linhas = linhasDoResumoEstoque(resumo.estoque).slice(pedaco.inicio, pedaco.fim);
  return (
    <div className="rpc-resumo rpc-resumo-estoque">
      <Titulo texto="RESUMO ESTOQUE" continuacao={pedaco.continuacao} />
      <table>
        <thead>
          <tr>
            <th className="rpc-resumo-fil">FIL</th>
            <th>ICMS</th>
            <th>PIS/COFINS</th>
            <th>EST (Custo)</th>
            <th>EST (PVenda)</th>
          </tr>
        </thead>
        <tbody>
          {resumo.estoque.length === 0 && <SemMovimento colunas={5} />}
          {linhas.map((l, i) =>
            l.tipo === "linha" ? (
              <tr key={i}>
                <td className="rpc-num">{l.dado.codFilial}</td>
                <td>{l.dado.icms}</td>
                <td>{l.dado.pisCofins}</td>
                <td className="rpc-num">{inteiro(l.dado.vlCustoRep)}</td>
                <td className="rpc-num">{inteiro(l.dado.vlPrVenda)}</td>
              </tr>
            ) : (
              <tr key={i} className={l.tipo === "total" ? "rpc-resumo-total" : "rpc-resumo-subtotal"}>
                <td colSpan={3}>{l.tipo === "total" ? "TOTAL FORNECEDOR =>" : ""}</td>
                <td className="rpc-num">{inteiro(l.somas.vlCustoRep)}</td>
                <td className="rpc-num">{inteiro(l.somas.vlPrVenda)}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

// ── Resumo Impostos: 3 meses, do atual para trás ──
function BlocoImpostos({ resumo, pedaco, emissao }: { resumo: Resumo; pedaco: PedacoDoResumo; emissao: Date }) {
  const linhas = linhasDoResumoImpostos(resumo.impostos).slice(pedaco.inicio, pedaco.fim);
  return (
    <div className="rpc-resumo rpc-resumo-impostos">
      <Titulo texto="RESUMO IMPOSTOS" continuacao={pedaco.continuacao} />
      <table>
        <Colunas larguras={LARGURAS_DO_IMPOSTO_MM} />
        <thead>
          <tr>
            <th rowSpan={2} className="rpc-resumo-fil">FIL</th>
            <th rowSpan={2}>ICMS</th>
            <th rowSpan={2}>PIS/COF</th>
            <th rowSpan={2}>%LB Min</th>
            {[0, 1, 2].map((i) => (
              <th key={i} colSpan={7} className="rpc-resumo-mes">{mesAtras(emissao, i)}</th>
            ))}
          </tr>
          <tr>
            {[0, 1, 2].map((i) => (
              <ColunasDoMesDoImposto key={i} />
            ))}
          </tr>
        </thead>
        <tbody>
          {resumo.impostos.length === 0 && <SemMovimento colunas={25} />}
          {linhas.map((l, i) =>
            l.tipo === "linha" ? (
              <tr key={i}>
                <td className="rpc-num">{l.dado.codFilial}</td>
                <Celula mm={LARGURAS_DO_IMPOSTO_MM[1]} classe="">{l.dado.tipoOp ?? ""}</Celula>
                <Celula mm={LARGURAS_DO_IMPOSTO_MM[2]} classe="">{l.dado.cstPisCof ?? ""}</Celula>
                <Celula mm={LARGURAS_DO_IMPOSTO_MM[3]}>{pct(l.dado.lbIdeal)}</Celula>
                {l.dado.meses.map((m, k) => (
                  <CelulasDoMesDoImposto key={k} vlFat={m.vlFat} cmv={m.vlCustoFin} pLb={m.pLb} st={m.st} pSt={m.pSt} pisCof={m.vlPisCof} pPisCof={m.pPisCof} />
                ))}
              </tr>
            ) : (
              <tr key={i} className={l.tipo === "total" ? "rpc-resumo-total" : "rpc-resumo-subtotal"}>
                <td colSpan={4}>{l.tipo === "total" ? "TOTAL FORNECEDOR =>" : ""}</td>
                {l.somas.map((m, k) => (
                  <CelulasDoMesDoImposto key={k} negrito vlFat={m.vlFat} cmv={m.vlCustoFin} pLb={null} st={m.st} pSt={null} pisCof={m.vlPisCof} pPisCof={null} />
                ))}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

function ColunasDoMesDoImposto() {
  return (
    <>
      <th>Faturado</th>
      <th>CMV</th>
      <th>%LB</th>
      <th>ST</th>
      <th>%ST</th>
      <th>PIS/COF</th>
      <th>%P/C</th>
    </>
  );
}

function CelulasDoMesDoImposto(v: {
  vlFat: number;
  cmv: number;
  pLb: number | null;
  st: number;
  pSt: number | null;
  pisCof: number;
  pPisCof: number | null;
  negrito?: boolean;
}) {
  // Os 3 meses têm as mesmas larguras: valem as do primeiro.
  const [fat, cmv, lb, st, pSt, pisCof, pPisCof] = LARGURAS_DO_IMPOSTO_MM.slice(4);
  return (
    <>
      <Celula mm={fat} negrito={v.negrito} classe={INICIO_DO_MES}>{inteiro(v.vlFat)}</Celula>
      <Celula mm={cmv} negrito={v.negrito}>{inteiro(v.cmv)}</Celula>
      <Celula mm={lb} negrito={v.negrito}>{pct(v.pLb)}</Celula>
      <Celula mm={st} negrito={v.negrito}>{inteiro(v.st)}</Celula>
      <Celula mm={pSt} negrito={v.negrito}>{pct(v.pSt)}</Celula>
      <Celula mm={pisCof} negrito={v.negrito}>{inteiro(v.pisCof)}</Celula>
      <Celula mm={pPisCof} negrito={v.negrito}>{pct(v.pPisCof)}</Celula>
    </>
  );
}
